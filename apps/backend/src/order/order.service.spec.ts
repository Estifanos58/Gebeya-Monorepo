import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrderService } from './order.service';
import {
  CustomerOrder,
  CustomerOrderPaymentStatus,
  OrderFulfillmentStatus,
  UserRole,
} from '@/entities';

describe('OrderService (Multi-Vendor Checkout & Fulfillment)', () => {
  it('splits a multi-vendor cart into 1 CustomerOrder and N VendorOrder slices with server-computed totals', async () => {
    const storeA = { id: 'store-a', externalId: 'vendor-a', name: 'Addis Atelier', banned: false };
    const storeB = { id: 'store-b', externalId: 'vendor-b', name: 'Lalibela Leather', banned: false };

    const skuA = {
      id: 'sku-a',
      skuCode: 'GBY-A-M',
      size: 'M',
      color: 'Ivory',
      price: 480,
      quantity: 5,
      reservedQuantity: 0,
      isActive: true,
      variant: { id: 'var-a', externalId: 'var-a', name: 'Ivory', stockQuantity: 5, inStock: true },
      product: { id: 'prod-a', externalId: 'prod-a', slug: 'coat', name: 'Coat', cover: '/a.jpg', store: storeA },
    };
    const skuB = {
      id: 'sku-b',
      skuCode: 'GBY-B-STD',
      size: 'Medium',
      color: 'Cognac',
      price: 300,
      quantity: 4,
      reservedQuantity: 0,
      isActive: true,
      variant: { id: 'var-b', externalId: 'var-b', name: 'Cognac', stockQuantity: 4, inStock: true },
      product: { id: 'prod-b', externalId: 'prod-b', slug: 'tote', name: 'Tote', cover: '/b.jpg', store: storeB },
    };

    const cart = {
      id: 'cart-1',
      cartItems: [
        { id: 'ci-1', productSku: skuA, quantity: 1, size: 'M' },
        { id: 'ci-2', productSku: skuB, quantity: 2, size: 'Medium' },
      ],
    };

    let savedCustomerOrder: any = null;
    const savedVendorOrders: any[] = [];

    const dataSource: any = {
      transaction: jest.fn(async (cb) => {
        const manager = {
          getRepository: (entity: any) => {
            if (entity.name === 'Cart') {
              return {
                findOne: jest.fn().mockResolvedValue(cart),
                delete: jest.fn().mockResolvedValue({ affected: 1 }),
              };
            }
            if (entity.name === 'ProductSkus') {
              return {
                createQueryBuilder: () => ({
                  setLock: () => ({
                    leftJoinAndSelect: () => ({
                      leftJoinAndSelect: () => ({
                        leftJoinAndSelect: () => ({
                          whereInIds: () => ({
                            getMany: jest.fn().mockResolvedValue([skuA, skuB]),
                          }),
                        }),
                      }),
                    }),
                  }),
                }),
                save: jest.fn(async (s) => s),
              };
            }
            if (entity.name === 'CustomerOrder') {
              return {
                create: (d: any) => d,
                save: jest.fn(async (o) => {
                  savedCustomerOrder = { id: 'co-1', ...o };
                  return savedCustomerOrder;
                }),
                findOneOrFail: jest.fn(async () => ({
                  ...savedCustomerOrder,
                  vendorOrders: savedVendorOrders,
                })),
              };
            }
            if (entity.name === 'VendorOrder') {
              return {
                create: (d: any) => d,
                save: jest.fn(async (vo) => {
                  const rec = { id: `vo-${savedVendorOrders.length + 1}`, ...vo, items: [] };
                  savedVendorOrders.push(rec);
                  return rec;
                }),
              };
            }
            return {
              create: (d: any) => d,
              save: jest.fn(async (x) => x),
            };
          },
        };
        return cb(manager);
      }),
    };

    const service = new OrderService(dataSource, {} as any, {} as any, {} as any);
    const res = await service.createMultiVendorOrder(
      { id: 'user-1', email: 'c@gebeya.demo', firstName: 'Selam', lastName: 'B' } as any,
      { deliveryAddress: 'Bole Rd', contactInfo: '+251911000000' },
    );

    expect(res.data.subtotal).toBe(1080); // 480 + 2*300
    expect(res.data.vendorCount).toBe(2);
    expect(res.data.shippingFee).toBe(0); // Free shipping over $500
    expect(res.data.total).toBe(1080);
    expect(res.data.paymentStatus).toBe(CustomerOrderPaymentStatus.PENDING);
    expect(savedVendorOrders).toHaveLength(2);
    expect(skuA.quantity).toBe(4);
    expect(skuB.quantity).toBe(2);
  });

  it('rejects fulfillment update from a non-owning vendor', async () => {
    const slice = {
      id: 'vo-1',
      status: OrderFulfillmentStatus.PENDING,
      store: { id: 'store-a', user: { id: 'owner-1' } },
      items: [],
    };
    const dataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: () => ({
            findOne: jest.fn().mockResolvedValue(slice),
          }),
        }),
      ),
    };
    const service = new OrderService(dataSource, {} as any, {} as any, {} as any);

    await expect(
      service.updateVendorOrderStatus('vo-1', 'other-vendor', UserRole.VENDOR, {
        status: OrderFulfillmentStatus.CONFIRMED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects empty cart checkout', async () => {
    const dataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: () => ({
            findOne: jest.fn().mockResolvedValue(null),
          }),
        }),
      ),
    };
    const service = new OrderService(dataSource, {} as any, {} as any, {} as any);
    await expect(
      service.createMultiVendorOrder({ id: 'u1' } as any, {
        deliveryAddress: 'Bole',
        contactInfo: '123',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
