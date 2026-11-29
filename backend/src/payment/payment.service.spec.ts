import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaymentService } from './payment.service';
import {
  CustomerOrderPaymentStatus,
  PaymentStatus,
} from '@/entities';

describe('PaymentService (Verification, Signature & Idempotency)', () => {
  const originalSecret = process.env.CHAPA_WEBHOOK_SECRET;

  beforeEach(() => {
    process.env.CHAPA_WEBHOOK_SECRET = 'test-chapa-webhook-secret-32chars';
  });

  afterAll(() => {
    process.env.CHAPA_WEBHOOK_SECRET = originalSecret;
  });

  it('verifies HMAC-SHA256 webhook signature and rejects invalid signatures', () => {
    const service = new PaymentService(
      {} as any,
      {} as any,
      { emit: jest.fn() } as any,
      {} as any,
      {} as any,
    );
    const body = JSON.stringify({ tx_ref: 'GBY-TX-1', status: 'success' });
    const validSig = createHmac('sha256', process.env.CHAPA_WEBHOOK_SECRET!)
      .update(body)
      .digest('hex');

    expect(() => service.verifyWebhookSignature(body, validSig)).not.toThrow();
    expect(() => service.verifyWebhookSignature(body, 'bad-signature')).toThrow(
      UnauthorizedException,
    );
    expect(() => service.verifyWebhookSignature(body, undefined)).toThrow(
      UnauthorizedException,
    );
  });

  it('processes webhook idempotently and updates CustomerOrder on first success only', async () => {
    const payment: any = {
      id: 'pay-1',
      reference: 'GBY-TX-1',
      amount: 505,
      currency: 'USD',
      status: PaymentStatus.PENDING,
      customerOrder: { id: 'co-1' },
      user: { id: 'user-1' },
    };

    const orderUpdate = jest.fn();
    const emitter = { emit: jest.fn() };
    const dataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'Payment') {
              return {
                createQueryBuilder: () => ({
                  setLock: () => ({
                    leftJoinAndSelect: () => ({
                      leftJoinAndSelect: () => ({
                        where: () => ({
                          getOne: jest.fn().mockResolvedValue(payment),
                        }),
                      }),
                    }),
                  }),
                }),
                save: jest.fn(async (p) => p),
              };
            }
            return { update: orderUpdate };
          },
        }),
      ),
    };

    const service = new PaymentService(
      dataSource,
      {} as any,
      emitter as any,
      {} as any,
      {} as any,
    );

    const first = await service.handleWebhook({
      tx_ref: 'GBY-TX-1',
      status: 'success',
      amount: 505,
      currency: 'USD',
    });
    expect(first.idempotent).toBe(false);
    expect(payment.status).toBe(PaymentStatus.SUCCESS);
    expect(orderUpdate).toHaveBeenCalledTimes(1);
    expect(emitter.emit).toHaveBeenCalledTimes(1);

    // Second duplicate webhook must be idempotent
    const second = await service.handleWebhook({
      tx_ref: 'GBY-TX-1',
      status: 'success',
      amount: 505,
      currency: 'USD',
    });
    expect(second.idempotent).toBe(true);
    expect(orderUpdate).toHaveBeenCalledTimes(1);
    expect(emitter.emit).toHaveBeenCalledTimes(1);
  });

  it('rejects simulated demo orders from payment initialization', async () => {
    const orderRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'co-sim',
        isSimulated: true,
        paymentStatus: CustomerOrderPaymentStatus.SIMULATED_NO_CHARGE,
        user: { id: 'user-1' },
      }),
    };
    const service = new PaymentService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      orderRepo,
    );

    await expect(
      service.initializePayment({ id: 'user-1' } as any, { orderId: 'co-sim' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects payment initialization for an order owned by another user', async () => {
    const orderRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'co-2',
        isSimulated: false,
        paymentStatus: CustomerOrderPaymentStatus.PENDING,
        user: { id: 'owner-user' },
      }),
    };
    const service = new PaymentService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      orderRepo,
    );

    await expect(
      service.initializePayment({ id: 'attacker-user' } as any, { orderId: 'co-2' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
