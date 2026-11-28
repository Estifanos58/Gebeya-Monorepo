import { ForbiddenException } from '@nestjs/common';
import { EngagementService } from './engagement.service';

describe('EngagementService (Verified Purchase & Vendor Q&A)', () => {
  it('sets verifiedPurchase=true only when user has a real non-simulated order for the product', async () => {
    const product = { id: 'prod-1', externalId: 'prod-shemma-coat', slug: 'shemma', store: {} };
    const productRepo: any = { findOne: jest.fn().mockResolvedValue(product) };

    const reviewRepo: any = {
      create: (d: any) => d,
      save: jest.fn(async (r) => ({ id: 'rev-1', ...r })),
    };

    const getOneMock = jest
      .fn()
      .mockResolvedValueOnce({ id: 'oi-1' })
      .mockResolvedValueOnce(null);

    const orderItemRepo: any = {
      createQueryBuilder: () => ({
        innerJoin: () => ({
          innerJoin: () => ({
            where: () => ({
              andWhere: () => ({
                andWhere: () => ({
                  andWhere: () => ({
                    getOne: getOneMock,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    };

    const service = new EngagementService(
      productRepo,
      reviewRepo,
      {} as any,
      orderItemRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const verified = await service.createReview(
      'prod-1',
      { id: 'u1', firstName: 'Selam', lastName: 'B' } as any,
      { rating: 5, title: 'Great', comment: 'Loved it' },
    );
    expect(verified.data.verifiedPurchase).toBe(true);
    expect(verified.data.isSimulatedDemo).toBe(false);

    const unverified = await service.createReview(
      'prod-1',
      { id: 'u2', firstName: 'Other', lastName: 'User' } as any,
      { rating: 4, title: 'Nice', comment: 'Looks good' },
    );
    expect(unverified.data.verifiedPurchase).toBe(false);
  });

  it('rejects answering a product question by a non-owning vendor', async () => {
    const questionRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'qa-1',
        product: { store: { name: 'Addis Atelier', user: { id: 'owner-1' } } },
      }),
    };
    const service = new EngagementService(
      {} as any,
      {} as any,
      questionRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.answerQuestion('qa-1', { id: 'other-vendor' } as any, { answer: 'Hi' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
