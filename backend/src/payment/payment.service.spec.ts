import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaymentService } from './payment.service';
import {
  CustomerOrderPaymentStatus,
  PaymentGateway,
  PaymentStatus,
} from '@/entities';

describe('PaymentService (Verification, Signature & Idempotency)', () => {
  const originalSecret = process.env.CHAPA_WEBHOOK_SECRET;
  const originalStripeSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeEach(() => {
    process.env.CHAPA_WEBHOOK_SECRET = 'test-chapa-webhook-secret-32chars';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_stripe_secret_32chars';
  });

  afterAll(() => {
    process.env.CHAPA_WEBHOOK_SECRET = originalSecret;
    process.env.STRIPE_WEBHOOK_SECRET = originalStripeSecret;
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

  it('initializes Stripe payment when gateway is stripe', async () => {
    const orderRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'co-stripe',
        orderNumber: 'GBY-STRIPE-1',
        total: 120,
        currency: 'USD',
        isSimulated: false,
        paymentStatus: CustomerOrderPaymentStatus.PENDING,
        user: { id: 'user-1' },
        vendorOrders: [],
      }),
    };
    const paymentRepo: any = {
      create: (d: any) => d,
      save: jest.fn(async (p) => ({ id: 'pay-stripe-1', ...p })),
    };

    const service = new PaymentService(
      {} as any,
      {} as any,
      {} as any,
      paymentRepo,
      orderRepo,
    );

    const res = await service.initializePayment(
      { id: 'user-1', email: 'c@gebeya.demo' } as any,
      { orderId: 'co-stripe', gateway: PaymentGateway.STRIPE },
    );

    expect(res.data.gateway).toBe(PaymentGateway.STRIPE);
    expect(res.data.paymentUrl).toContain('/payment/mock-checkout/');
  });

  it('verifies Stripe webhook signature and processes checkout.session.completed', async () => {
    const rawBody = JSON.stringify({
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { tx_ref: 'GBY-TX-STRIPE-1' },
          amount_total: 12000,
          currency: 'usd',
        },
      },
    });
    const timestamp = '1700000000';
    const v1 = createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET!)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');

    const payment: any = {
      id: 'pay-stripe-1',
      reference: 'GBY-TX-STRIPE-1',
      amount: 120,
      currency: 'USD',
      gateway: PaymentGateway.STRIPE,
      status: PaymentStatus.PENDING,
      customerOrder: { id: 'co-stripe' },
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

    expect(() =>
      service.verifyStripeWebhookSignature(rawBody, `t=${timestamp},v1=${v1}`),
    ).not.toThrow();
    expect(() =>
      service.verifyStripeWebhookSignature(rawBody, `t=${timestamp},v1=bad_sig`),
    ).toThrow(UnauthorizedException);

    const res = await service.handleStripeWebhook(JSON.parse(rawBody));
    expect(res.idempotent).toBe(false);
    expect(orderUpdate).toHaveBeenCalledWith(
      { id: 'co-stripe' },
      { paymentStatus: CustomerOrderPaymentStatus.PAID },
    );
  });
});
