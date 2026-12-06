import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  Cart,
  CustomerActivityAction,
  CustomerActivityEvent,
  CustomerOrder,
  CustomerOrderPaymentStatus,
  InventoryAdjustmentReason,
  InventoryLog,
  OrderFulfillmentStatus,
  OrderItem,
  ProductSkus,
  ProductStatus,
  ProductVariant,
  Store,
  User,
  UserRole,
  VendorNotification,
  VendorNotificationType,
  VendorOrder,
} from '@/entities';
import {
  mapCustomerOrder,
  mapVendorOrderSlice,
} from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

export interface CreateCheckoutOrderInput {
  cartId?: string;
  recipient?: string;
  email?: string;
  city?: string;
  deliveryAddress: string;
  contactInfo: string;
  deliveryNotes?: string;
}

@Injectable()
export class OrderService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CustomerOrder)
    private readonly customerOrderRepo: Repository<CustomerOrder>,
    @InjectRepository(VendorOrder)
    private readonly vendorOrderRepo: Repository<VendorOrder>,
    @InjectRepository(Store)
    private readonly storeRepo: Repository<Store>,
  ) {}

  async createMultiVendorOrder(user: User, input: CreateCheckoutOrderInput) {
    const resolvedAddress = input.deliveryAddress?.trim();
    const resolvedContact =
      input.contactInfo?.trim() || user.phoneNumber || user.email;
    if (!resolvedAddress || !resolvedContact) {
      throw new BadRequestException('Delivery address and contact info are required');
    }

    const createdOrder = await this.dataSource.transaction(async (manager) => {
      const txCartRepo = manager.getRepository(Cart);
      const txSkuRepo = manager.getRepository(ProductSkus);
      const txVariantRepo = manager.getRepository(ProductVariant);
      const txCustOrderRepo = manager.getRepository(CustomerOrder);
      const txVendorOrderRepo = manager.getRepository(VendorOrder);
      const txOrderItemRepo = manager.getRepository(OrderItem);
      const txInvLogRepo = manager.getRepository(InventoryLog);
      const txNotifRepo = manager.getRepository(VendorNotification);
      const txActRepo = manager.getRepository(CustomerActivityEvent);

      const cart = input.cartId
        ? await txCartRepo.findOne({
            where: { id: input.cartId, user: { id: user.id } },
            relations: ['cartItems', 'cartItems.productSku'],
          })
        : await txCartRepo.findOne({
            where: { user: { id: user.id } },
            relations: ['cartItems', 'cartItems.productSku'],
            order: { createdAt: 'DESC' },
          });

      if (!cart || !cart.cartItems || cart.cartItems.length === 0) {
        throw new BadRequestException('Cart is empty or not found');
      }

      // Lock all SKUs in deterministic order to avoid deadlocks and race conditions
      const skuIds = [...new Set(cart.cartItems.map((i) => i.productSku.id))].sort();
      const lockedSkus = await txSkuRepo
        .createQueryBuilder('sku')
        .setLock('pessimistic_write', undefined, ['sku'])
        .leftJoinAndSelect('sku.product', 'product')
        .leftJoinAndSelect('product.store', 'store')
        .leftJoinAndSelect('sku.variant', 'variant')
        .whereInIds(skuIds)
        .getMany();

      const skuMap = new Map(lockedSkus.map((s) => [s.id, s]));

      interface GroupedVendorLine {
        store: Store;
        sku: ProductSkus;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        size: string;
      }

      const byVendor = new Map<string, GroupedVendorLine[]>();
      let subtotal = 0;
      let itemCount = 0;

      for (const cartItem of cart.cartItems) {
        const sku = skuMap.get(cartItem.productSku.id);
        if (!sku || !sku.isActive) {
          throw new BadRequestException('One or more cart items are no longer available');
        }
        const product = sku.product;
        const store = product?.store;
        if (
          !product ||
          (product.status && product.status !== ProductStatus.PUBLISHED) ||
          !store ||
          store.banned
        ) {
          throw new BadRequestException(`Product "${product?.name ?? 'Unknown'}" is unavailable`);
        }

        const available = sku.quantity - sku.reservedQuantity;
        if (available < cartItem.quantity) {
          throw new BadRequestException(
            `Insufficient stock for "${product.name}" (${sku.color} / ${cartItem.size}): requested ${cartItem.quantity}, available ${available}`,
          );
        }

        const unitPrice = Number(sku.price);
        const lineTotal = Number((unitPrice * cartItem.quantity).toFixed(2));
        subtotal = Number((subtotal + lineTotal).toFixed(2));
        itemCount += cartItem.quantity;

        // Deduct inventory atomically
        const prevQty = sku.quantity;
        const newQty = prevQty - cartItem.quantity;
        sku.quantity = newQty;
        sku.isActive = newQty > 0;
        await txSkuRepo.save(sku);

        if (sku.variant) {
          const variantSkus =
            typeof txSkuRepo.find === 'function'
              ? await txSkuRepo.find({ where: { variant: { id: sku.variant.id } } })
              : [];
          const totalVariantQty =
            variantSkus.length > 0
              ? variantSkus.reduce(
                  (sum, s) => sum + (s.id === sku.id ? newQty : s.quantity),
                  0,
                )
              : newQty;
          sku.variant.stockQuantity = totalVariantQty;
          sku.variant.inStock = totalVariantQty > 0;
          await txVariantRepo.save(sku.variant);
        }

        await txInvLogRepo.save(
          txInvLogRepo.create({
            store,
            product,
            variant: sku.variant ?? null,
            productSku: sku,
            productName: product.name,
            variantName: sku.variant?.name ?? sku.color,
            skuCode: sku.skuCode ?? sku.id,
            previousQty: prevQty,
            delta: -cartItem.quantity,
            newQty,
            reason: InventoryAdjustmentReason.ORDER_PLACED,
            note: 'Checkout order reservation',
            actorUserId: user.id,
            isSimulatedDemo: false,
          }),
        );

        const group = byVendor.get(store.id) ?? [];
        group.push({
          store,
          sku,
          quantity: cartItem.quantity,
          unitPrice,
          lineTotal,
          size: cartItem.size || sku.size,
        });
        byVendor.set(store.id, group);
      }

      const vendorCount = byVendor.size;
      const shippingFee = subtotal === 0 || subtotal >= 500 ? 0 : 25;
      const total = Number((subtotal + shippingFee).toFixed(2));
      const orderNumber = `GBY-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date();
      const nowIso = now.toISOString();

      const recipient =
        input.recipient?.trim() ||
        user.displayName ||
        `${user.firstName} ${user.lastName}`.trim();
      const customerEmail = input.email?.trim() || user.email;
      const city = input.city?.trim() || 'Addis Ababa';

      const customerOrder = await txCustOrderRepo.save(
        txCustOrderRepo.create({
          orderNumber,
          user,
          recipient,
          email: customerEmail,
          contactInfo: resolvedContact,
          city,
          address: input.deliveryAddress.trim(),
          deliveryNotes: input.deliveryNotes?.trim() ?? null,
          subtotal,
          shippingFee,
          total,
          currency: 'USD',
          itemCount,
          vendorCount,
          paymentStatus: CustomerOrderPaymentStatus.PENDING,
          isSimulated: false,
          placedAt: now,
        }),
      );

      for (const [, lines] of byVendor.entries()) {
        const store = lines[0].store;
        const vendorSubtotal = Number(
          lines.reduce((sum, l) => sum + l.lineTotal, 0).toFixed(2),
        );

        const vendorOrder = await txVendorOrderRepo.save(
          txVendorOrderRepo.create({
            customerOrder,
            orderNumber,
            store,
            vendorName: store.name,
            customer: user,
            customerExternalId: user.externalId ?? user.id,
            customerName: recipient,
            customerEmail,
            contactInfo: resolvedContact,
            city,
            address: input.deliveryAddress.trim(),
            deliveryNotes: input.deliveryNotes?.trim() ?? null,
            subtotal: vendorSubtotal,
            status: OrderFulfillmentStatus.PENDING,
            timeline: [
              {
                status: OrderFulfillmentStatus.PENDING,
                at: nowIso,
                note: 'Order received via Gebeya Checkout.',
              },
            ],
            isSimulated: false,
            placedAt: now,
          }),
        );

        for (const line of lines) {
          const p = line.sku.product;
          await txOrderItemRepo.save(
            txOrderItemRepo.create({
              vendorOrder,
              product: p,
              productSku: line.sku,
              productExternalId: p.externalId ?? p.id,
              productSlug: p.slug,
              productName: p.name,
              vendorExternalId: store.externalId ?? store.id,
              vendorName: store.name,
              variantExternalId: line.sku.variant?.externalId ?? line.sku.variant?.id ?? null,
              variantName: line.sku.variant?.name ?? line.sku.color,
              skuCode: line.sku.skuCode ?? line.sku.id,
              size: line.size,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              lineTotal: line.lineTotal,
              imageUrl: p.cover,
            }),
          );
        }

        await txNotifRepo.save(
          txNotifRepo.create({
            store,
            type: VendorNotificationType.ORDER,
            title: `New Order #${orderNumber}`,
            message: `${recipient} placed an order totaling $${vendorSubtotal}.`,
            read: false,
            routeTarget: '/vendor/dashboard/orders',
            isSimulatedDemo: false,
          }),
        );

        await txActRepo.save(
          txActRepo.create({
            store,
            customerName: recipient,
            action: CustomerActivityAction.PURCHASED,
            productName: lines[0].sku.product.name,
            amount: vendorSubtotal,
            isSimulatedDemo: false,
          }),
        );
      }

      // Clear cart inside the same transaction
      await txCartRepo.delete({ id: cart.id });

      return txCustOrderRepo.findOneOrFail({
        where: { id: customerOrder.id },
        relations: ['user', 'vendorOrders', 'vendorOrders.store', 'vendorOrders.items'],
      });
    });

    return {
      message: 'Order created successfully',
      data: mapCustomerOrder(createdOrder),
    };
  }

  async getCustomerOrders(userId: string) {
    const orders = await this.customerOrderRepo.find({
      where: { user: { id: userId } },
      relations: ['user', 'vendorOrders', 'vendorOrders.store', 'vendorOrders.items'],
      order: { placedAt: 'DESC' },
    });
    return { data: orders.map(mapCustomerOrder) };
  }

  async getCustomerOrderOne(orderIdOrNumber: string, userId: string, role: UserRole) {
    const order = await this.customerOrderRepo.findOne({
      where: isUuid(orderIdOrNumber)
        ? [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }]
        : [{ externalId: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      relations: ['user', 'vendorOrders', 'vendorOrders.store', 'vendorOrders.items'],
    });
    if (!order) throw new NotFoundException('Order not found');
    if (role !== UserRole.ADMIN && order.user?.id !== userId) {
      throw new ForbiddenException('You do not have access to this order');
    }
    return { data: mapCustomerOrder(order) };
  }

  async getVendorOrders(userId: string, status?: OrderFulfillmentStatus) {
    const store = await this.storeRepo.findOne({ where: { user: { id: userId } } });
    if (!store) {
      throw new NotFoundException('Approved vendor storefront not found');
    }

    const slices = await this.vendorOrderRepo.find({
      where: status ? { store: { id: store.id }, status } : { store: { id: store.id } },
      relations: ['store', 'customer', 'items', 'assignedDeliveryUser'],
      order: { placedAt: 'DESC' },
    });

    return { data: slices.map(mapVendorOrderSlice) };
  }

  async getDeliveryPersonnel() {
    const users = await this.dataSource.getRepository(User).find({
      where: { role: UserRole.DELIVERY, isActive: true, banned: false },
      order: { firstName: 'ASC' },
    });
    return {
      data: users.map((u) => ({
        id: u.externalId ?? u.id,
        uuid: u.id,
        name: u.displayName ?? `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        phone: u.phoneNumber ?? '',
      })),
    };
  }

  async getDeliveryShipments(
    userId: string,
    role: UserRole,
    status?: OrderFulfillmentStatus,
  ) {
    const targetStatuses = status
      ? [status]
      : [
          OrderFulfillmentStatus.PACKED,
          OrderFulfillmentStatus.SHIPPED,
          OrderFulfillmentStatus.DELIVERED,
        ];
    const qb = this.vendorOrderRepo
      .createQueryBuilder('vo')
      .leftJoinAndSelect('vo.store', 'store')
      .leftJoinAndSelect('vo.customer', 'customer')
      .leftJoinAndSelect('vo.items', 'items')
      .leftJoinAndSelect('vo.assignedDeliveryUser', 'assignedDeliveryUser')
      .where('vo.status IN (:...statuses)', { statuses: targetStatuses });

    if (role !== UserRole.ADMIN) {
      qb.andWhere('assignedDeliveryUser.id = :userId', { userId });
    }

    const slices = await qb.orderBy('vo.placedAt', 'DESC').getMany();
    return { data: slices.map(mapVendorOrderSlice) };
  }

  async assignDeliveryUser(
    sliceId: string,
    callerUserId: string,
    callerRole: UserRole,
    deliveryUserId: string,
  ) {
    const updated = await this.dataSource.transaction(async (manager) => {
      const txVoRepo = manager.getRepository(VendorOrder);
      const txUserRepo = manager.getRepository(User);

      const slice = await txVoRepo.findOne({
        where: isUuid(sliceId) ? [{ id: sliceId }] : [{ externalId: sliceId }],
        relations: ['store', 'store.user', 'items', 'customer', 'assignedDeliveryUser'],
      });
      if (!slice) throw new NotFoundException('Vendor order slice not found');

      if (callerRole !== UserRole.ADMIN && slice.store?.user?.id !== callerUserId) {
        throw new ForbiddenException('You do not own this vendor order');
      }

      if (
        slice.status === OrderFulfillmentStatus.CANCELLED ||
        slice.status === OrderFulfillmentStatus.DELIVERED
      ) {
        throw new BadRequestException(
          `Cannot assign delivery personnel to a ${slice.status} order`,
        );
      }

      const deliveryUser = await txUserRepo.findOne({
        where: isUuid(deliveryUserId)
          ? [{ id: deliveryUserId }]
          : [{ externalId: deliveryUserId }, { email: deliveryUserId.toLowerCase() }],
      });
      if (!deliveryUser || deliveryUser.role !== UserRole.DELIVERY) {
        throw new BadRequestException('Valid delivery personnel account is required');
      }
      if (!deliveryUser.isActive || deliveryUser.banned) {
        throw new BadRequestException('Selected delivery user is inactive or suspended');
      }

      slice.assignedDeliveryUser = deliveryUser;
      const assigneeName =
        deliveryUser.displayName ??
        `${deliveryUser.firstName} ${deliveryUser.lastName}`.trim();
      const timeline = Array.isArray(slice.timeline) ? [...slice.timeline] : [];
      timeline.push({
        status: slice.status,
        at: new Date().toISOString(),
        note: `Assigned to delivery courier: ${assigneeName}.`,
      });
      slice.timeline = timeline;

      return txVoRepo.save(slice);
    });

    return {
      message: 'Delivery personnel assigned',
      data: mapVendorOrderSlice(updated),
    };
  }

  async updateVendorOrderStatus(
    sliceId: string,
    userId: string,
    role: UserRole,
    payload: {
      status: OrderFulfillmentStatus;
      trackingNumber?: string;
      note?: string;
    },
  ) {
    const ALLOWED_TRANSITIONS: Record<
      OrderFulfillmentStatus,
      OrderFulfillmentStatus[]
    > = {
      [OrderFulfillmentStatus.PENDING]: [
        OrderFulfillmentStatus.CONFIRMED,
        OrderFulfillmentStatus.CANCELLED,
      ],
      [OrderFulfillmentStatus.CONFIRMED]: [
        OrderFulfillmentStatus.PACKED,
        OrderFulfillmentStatus.CANCELLED,
      ],
      [OrderFulfillmentStatus.PACKED]: [
        OrderFulfillmentStatus.SHIPPED,
        OrderFulfillmentStatus.CANCELLED,
      ],
      [OrderFulfillmentStatus.SHIPPED]: [OrderFulfillmentStatus.DELIVERED],
      [OrderFulfillmentStatus.DELIVERED]: [],
      [OrderFulfillmentStatus.CANCELLED]: [],
    };

    const updated = await this.dataSource.transaction(async (manager) => {
      const txVoRepo = manager.getRepository(VendorOrder);
      const slice = await txVoRepo.findOne({
        where: isUuid(sliceId) ? [{ id: sliceId }] : [{ externalId: sliceId }],
        relations: [
          'store',
          'store.user',
          'items',
          'items.productSku',
          'items.productSku.variant',
          'items.product',
          'customer',
          'assignedDeliveryUser',
        ],
      });
      if (!slice) throw new NotFoundException('Vendor order slice not found');

      if (
        role !== UserRole.ADMIN &&
        role !== UserRole.DELIVERY &&
        slice.store?.user?.id !== userId
      ) {
        throw new ForbiddenException('You do not own this vendor order');
      }

      if (role === UserRole.DELIVERY) {
        if (!slice.assignedDeliveryUser || slice.assignedDeliveryUser.id !== userId) {
          throw new ForbiddenException('You are not assigned to this shipment');
        }
        if (
          payload.status !== OrderFulfillmentStatus.SHIPPED &&
          payload.status !== OrderFulfillmentStatus.DELIVERED
        ) {
          throw new ForbiddenException(
            'Delivery personnel may only update orders to shipped or delivered',
          );
        }
      }

      const allowed = ALLOWED_TRANSITIONS[slice.status] ?? [];
      if (!allowed.includes(payload.status)) {
        throw new BadRequestException(
          `Invalid status transition from "${slice.status}" to "${payload.status}"`,
        );
      }

      slice.status = payload.status;
      if (payload.trackingNumber !== undefined) {
        slice.trackingNumber = payload.trackingNumber;
      }
      const timeline = Array.isArray(slice.timeline) ? [...slice.timeline] : [];
      timeline.push({
        status: payload.status,
        at: new Date().toISOString(),
        note: payload.note ?? `Order status updated to ${payload.status}`,
      });
      slice.timeline = timeline;

      // Restore stock on cancellation
      if (payload.status === OrderFulfillmentStatus.CANCELLED) {
        const txSkuRepo = manager.getRepository(ProductSkus);
        const txVariantRepo = manager.getRepository(ProductVariant);
        const txInvLogRepo = manager.getRepository(InventoryLog);
        for (const item of slice.items ?? []) {
          if (!item.productSku) continue;
          const sku = await txSkuRepo.findOne({
            where: { id: item.productSku.id },
            relations: ['variant', 'product'],
          });
          if (sku) {
            const prevQty = sku.quantity;
            const newQty = prevQty + item.quantity;
            sku.quantity = newQty;
            sku.isActive = true;
            await txSkuRepo.save(sku);

            if (sku.variant && txVariantRepo) {
              const variantSkus =
                typeof txSkuRepo.find === 'function'
                  ? await txSkuRepo.find({ where: { variant: { id: sku.variant.id } } })
                  : [];
              const totalVariantQty =
                variantSkus.length > 0
                  ? variantSkus.reduce(
                      (sum, s) => sum + (s.id === sku.id ? newQty : s.quantity),
                      0,
                    )
                  : newQty;
              sku.variant.stockQuantity = totalVariantQty;
              sku.variant.inStock = totalVariantQty > 0;
              await txVariantRepo.save(sku.variant);
            }

            if (txInvLogRepo && slice.store) {
              await txInvLogRepo.save(
                txInvLogRepo.create({
                  store: slice.store,
                  product: sku.product ?? item.product,
                  variant: sku.variant ?? null,
                  productSku: sku,
                  productName: item.productName,
                  variantName: item.variantName ?? sku.color,
                  skuCode: sku.skuCode ?? sku.id,
                  previousQty: prevQty,
                  delta: item.quantity,
                  newQty,
                  reason: InventoryAdjustmentReason.RETURN,
                  note: `Order ${slice.orderNumber} cancelled`,
                  actorUserId: userId,
                  isSimulatedDemo: false,
                }),
              );
            }
          }
        }
      }

      return txVoRepo.save(slice);
    });

    return {
      message: 'Fulfillment status updated',
      data: mapVendorOrderSlice(updated),
    };
  }
}
