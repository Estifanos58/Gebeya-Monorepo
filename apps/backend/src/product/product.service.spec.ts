import { ForbiddenException } from '@nestjs/common';
import { ProductService } from './product.service';
import { InventoryAdjustmentReason } from '@/entities';

describe('ProductService (Ownership & Inventory Safety)', () => {
  it('blocks updating an SKU that does not belong to the target product', async () => {
    const product = {
      id: 'prod-1',
      name: 'Coat',
      store: { id: 'store-1', user: { id: 'vendor-user-1' } },
    };
    const productRepo: any = { findOne: jest.fn().mockResolvedValue(product) };
    const dataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'ProductSkus') {
              return { findOne: jest.fn().mockResolvedValue(null) }; // Not found for this product!
            }
            return {};
          },
        }),
      ),
    };

    const service = new ProductService(
      dataSource,
      productRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.update('prod-1', 'vendor-user-1', {
        skus: [{ id: 'foreign-sku-id', price: 1 }],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('adjusts SKU quantity in-place without deleting SKU and emits low-stock notification', async () => {
    const product = {
      id: 'prod-1',
      name: 'Axum Dress',
      store: { id: 'store-1', user: { id: 'vendor-user-1' } },
    };
    const sku: any = {
      id: 'sku-1',
      skuCode: 'GBY-AXUM-M',
      size: 'M',
      color: 'Ochre',
      quantity: 4,
      lowStockThreshold: 3,
      isActive: true,
      variant: { id: 'var-1', name: 'Ochre', stockQuantity: 4, inStock: true },
    };

    const notifSave = jest.fn(async (n) => n);
    const dataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'Product') {
              return { findOne: jest.fn().mockResolvedValue(product) };
            }
            if (entity.name === 'ProductSkus') {
              return {
                createQueryBuilder: () => ({
                  setLock: () => ({
                    leftJoinAndSelect: () => ({
                      where: () => ({
                        andWhere: () => ({
                          getOne: jest.fn().mockResolvedValue(sku),
                        }),
                      }),
                    }),
                  }),
                }),
                save: jest.fn(async (s) => s),
              };
            }
            if (entity.name === 'VendorNotification') {
              return { create: (d: any) => d, save: notifSave };
            }
            return { create: (d: any) => d, save: jest.fn(async (x) => x) };
          },
        }),
      ),
    };

    const service = new ProductService(
      dataSource,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const res = await service.adjustInventory('prod-1', 'vendor-user-1', {
      skuId: 'sku-1',
      delta: -2,
      reason: InventoryAdjustmentReason.MANUAL_ADJUSTMENT,
      note: 'Audit',
    });

    expect(res.data.quantity).toBe(2);
    expect(notifSave).toHaveBeenCalledTimes(1);
  });
});
