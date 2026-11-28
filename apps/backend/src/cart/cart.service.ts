import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cart, CartItem, ProductSkus, ProductStatus, User } from '@/entities';

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart) private readonly cartRepo: Repository<Cart>,
    @InjectRepository(CartItem) private readonly cartItemRepo: Repository<CartItem>,
    @InjectRepository(ProductSkus) private readonly skuRepo: Repository<ProductSkus>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {}

  private formatCart(cart: Cart | null) {
    if (!cart) {
      return { id: null, items: [], subtotal: 0, itemCount: 0 };
    }

    const items = (cart.cartItems ?? []).map((item) => {
      const sku = item.productSku;
      const product = sku?.product;
      const store = product?.store;
      const unitPrice = Number(sku?.price ?? 0);
      const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
      return {
        id: item.id,
        productSkuId: sku?.id,
        skuCode: sku?.skuCode,
        productId: product?.externalId ?? product?.id,
        productSlug: product?.slug,
        productName: product?.name,
        vendorId: store?.externalId ?? store?.id,
        vendorName: store?.name,
        variantId: sku?.variant?.externalId ?? sku?.variant?.id,
        variantName: sku?.variant?.name ?? sku?.color,
        size: item.size || sku?.size,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
        imageUrl: product?.cover,
        maxAvailable: Math.max(0, (sku?.quantity ?? 0) - (sku?.reservedQuantity ?? 0)),
      };
    });

    const subtotal = Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
    const itemCount = items.reduce((s, i) => s + i.quantity, 0);

    return {
      id: cart.id,
      items,
      subtotal,
      itemCount,
    };
  }

  async getCart(userId: string) {
    const cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
      relations: [
        'cartItems',
        'cartItems.productSku',
        'cartItems.productSku.product',
        'cartItems.productSku.product.store',
        'cartItems.productSku.variant',
      ],
      order: { createdAt: 'DESC' },
    });
    return { data: this.formatCart(cart) };
  }

  async addItem(
    userId: string,
    productSkuIdOrLookup:
      | string
      | { productSkuId?: string; productId?: string; variantId?: string; size?: string },
    quantity: number,
  ) {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException('Quantity must be a positive integer');
    }

    let sku: ProductSkus | null = null;
    if (typeof productSkuIdOrLookup === 'string') {
      sku = await this.skuRepo.findOne({
        where: { id: productSkuIdOrLookup },
        relations: ['product', 'product.store', 'variant'],
      });
    } else if (productSkuIdOrLookup.productSkuId) {
      sku = await this.skuRepo.findOne({
        where: { id: productSkuIdOrLookup.productSkuId },
        relations: ['product', 'product.store', 'variant'],
      });
    } else if (productSkuIdOrLookup.productId) {
      const qb = this.skuRepo
        .createQueryBuilder('sku')
        .leftJoinAndSelect('sku.product', 'product')
        .leftJoinAndSelect('product.store', 'store')
        .leftJoinAndSelect('sku.variant', 'variant')
        .where('(product.id::text = :pid OR product.externalId = :pid OR product.slug = :pid)', {
          pid: productSkuIdOrLookup.productId,
        });
      if (productSkuIdOrLookup.variantId) {
        qb.andWhere('(variant.id::text = :vid OR variant.externalId = :vid)', {
          vid: productSkuIdOrLookup.variantId,
        });
      }
      if (productSkuIdOrLookup.size) {
        qb.andWhere('sku.size = :sz', { sz: productSkuIdOrLookup.size });
      }
      sku = await qb.getOne();
    }

    if (!sku || !sku.isActive) {
      throw new NotFoundException('Product SKU not found or inactive');
    }

    if (
      !sku.product ||
      sku.product.status !== ProductStatus.PUBLISHED ||
      !sku.product.store ||
      sku.product.store.banned
    ) {
      throw new BadRequestException('This product is not available for purchase');
    }

    const available = sku.quantity - sku.reservedQuantity;
    if (available < quantity) {
      throw new BadRequestException(`Only ${available} units available`);
    }

    let cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
      relations: ['cartItems', 'cartItems.productSku'],
    });

    if (!cart) {
      const user = await this.userRepo.findOneByOrFail({ id: userId });
      cart = await this.cartRepo.save(this.cartRepo.create({ user, cartItems: [] }));
    }

    const existing = (cart.cartItems ?? []).find(
      (i) => i.productSku.id === sku.id,
    );
    if (existing) {
      const nextQty = existing.quantity + quantity;
      if (available < nextQty) {
        throw new BadRequestException(`Only ${available} units available`);
      }
      existing.quantity = nextQty;
      await this.cartItemRepo.save(existing);
    } else {
      await this.cartItemRepo.save(
        this.cartItemRepo.create({
          cart,
          productSku: sku,
          product: sku.product,
          variant: sku.variant ?? null,
          size: sku.size,
          quantity,
        }),
      );
    }

    return this.getCart(userId);
  }

  async updateItem(userId: string, productSkuId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new BadRequestException('Quantity must be a non-negative integer');
    }

    const cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
      relations: [
        'cartItems',
        'cartItems.productSku',
        'cartItems.productSku.product',
        'cartItems.productSku.product.store',
      ],
    });
    if (!cart) throw new NotFoundException('Cart not found');

    const item = (cart.cartItems ?? []).find(
      (i) => i.productSku.id === productSkuId || i.id === productSkuId,
    );
    if (!item) throw new NotFoundException('Cart item not found');

    if (quantity === 0) {
      await this.cartItemRepo.remove(item);
      return this.getCart(userId);
    }

    if (
      !item.productSku.isActive ||
      !item.productSku.product ||
      item.productSku.product.status !== ProductStatus.PUBLISHED ||
      item.productSku.product.store?.banned
    ) {
      throw new BadRequestException('This product is no longer available');
    }

    const available = item.productSku.quantity - item.productSku.reservedQuantity;
    if (available < quantity) {
      throw new BadRequestException(`Only ${available} units available`);
    }

    item.quantity = quantity;
    await this.cartItemRepo.save(item);
    return this.getCart(userId);
  }

  async mergeItems(
    userId: string,
    items: Array<{
      productSkuId?: string;
      productId?: string;
      variantId?: string;
      size?: string;
      quantity: number;
    }>,
  ) {
    for (const entry of items) {
      try {
        await this.addItem(userId, entry, entry.quantity);
      } catch {
        // Skip unavailable or out-of-stock guest items during merge
      }
    }
    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
      relations: ['cartItems', 'cartItems.productSku'],
    });
    if (!cart) throw new NotFoundException('Cart not found');

    const item = (cart.cartItems ?? []).find(
      (i) => i.id === itemId || i.productSku?.id === itemId,
    );
    if (!item) throw new NotFoundException('Cart item not found');

    await this.cartItemRepo.remove(item);
    return this.getCart(userId);
  }

  async clearCart(userId: string) {
    await this.cartRepo.delete({ user: { id: userId } });
    return { message: 'Cart cleared', data: this.formatCart(null) };
  }
}
