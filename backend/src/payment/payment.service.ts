import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, Repository } from 'typeorm';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { firstValueFrom } from 'rxjs';
import {
  CustomerOrder,
  CustomerOrderPaymentStatus,
  Payment,
  PaymentGateway,
  PaymentStatus,
  User,
  UserRole,
} from '@/entities';
import { mapPayment } from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

@Injectable()
export class PaymentService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
    @InjectRepository(Payment) private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(CustomerOrder)
    private readonly customerOrderRepo: Repository<CustomerOrder>,
  ) {}

  async initializePayment(
    user: User,
    payload: { orderId: string; idempotencyKey?: string; gateway?: PaymentGateway },
  ) {
    const gateway =
      payload.gateway === PaymentGateway.STRIPE
        ? PaymentGateway.STRIPE
        : PaymentGateway.CHAPA;

    const order = await this.customerOrderRepo.findOne({
      where: isUuid(payload.orderId)
        ? [{ id: payload.orderId }, { orderNumber: payload.orderId }]
        : [{ externalId: payload.orderId }, { orderNumber: payload.orderId }],
      relations: ['user', 'vendorOrders'],
    });

    if (!order) {
      throw new NotFoundException('Customer order not found');
    }

    if (order.user?.id !== user.id) {
      throw new ForbiddenException('You do not own this order');
    }

    if (order.isSimulated || order.paymentStatus === CustomerOrderPaymentStatus.SIMULATED_NO_CHARGE) {
      throw new BadRequestException('Simulated demonstration orders cannot be charged');
    }

    if (order.paymentStatus === CustomerOrderPaymentStatus.PAID) {
      throw new BadRequestException('Order is already paid');
    }

    if (
      Array.isArray(order.vendorOrders) &&
      order.vendorOrders.length > 0 &&
      order.vendorOrders.every((vo) => vo.status === 'cancelled')
    ) {
      throw new BadRequestException('Cannot initialize payment for a cancelled order');
    }

    if (payload.idempotencyKey) {
      const existing = await this.paymentRepo.findOne({
        where: {
          idempotencyKey: payload.idempotencyKey,
          user: { id: user.id },
          customerOrder: { id: order.id },
          gateway,
        },
        relations: ['customerOrder', 'user'],
      });
      if (
        existing &&
        existing.status !== PaymentStatus.FAILED &&
        existing.status !== PaymentStatus.TIMEOUT
      ) {
        return {
          message: 'Payment already initialized',
          idempotent: true,
          data: mapPayment(existing),
        };
      }
    }

    const txRef = `GBY-TX-${randomUUID().slice(0, 12).toUpperCase()}`;
    const amount = Number(order.total);
    const currency = order.currency || 'USD';

    let paymentUrl: string | null = null;
    let gatewayPayload: Record<string, unknown> | null = null;
    const frontendUrl = (process.env.FRONTEND_URL ?? 'http://localhost:4200').replace(
      /\/+$/,
      '',
    );

    if (gateway === PaymentGateway.STRIPE) {
      const stripeSecret = process.env.STRIPE_SECRET_KEY;
      const stripeSessionUrl =
        process.env.STRIPE_CHECKOUT_URL ?? 'https://api.stripe.com/v1/checkout/sessions';

      if (stripeSecret && process.env.NODE_ENV !== 'test') {
        try {
          const params = new URLSearchParams({
            mode: 'payment',
            'payment_method_types[0]': 'card',
            'line_items[0][price_data][currency]': currency.toLowerCase(),
            'line_items[0][price_data][product_data][name]': `Gebeya Order ${order.orderNumber}`,
            'line_items[0][price_data][unit_amount]': Math.round(amount * 100).toString(),
            'line_items[0][quantity]': '1',
            customer_email: user.email,
            client_reference_id: txRef,
            'metadata[tx_ref]': txRef,
            'metadata[order_id]': order.id,
            success_url: `${frontendUrl}/checkout?tx_ref=${encodeURIComponent(txRef)}&gateway=stripe&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${frontendUrl}/checkout?tx_ref=${encodeURIComponent(txRef)}&gateway=stripe&status=cancelled`,
          });

          const res = await firstValueFrom(
            this.httpService.post(stripeSessionUrl, params.toString(), {
              headers: {
                Authorization: `Bearer ${stripeSecret}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
            }),
          );
          paymentUrl = res.data?.url ?? null;
          if (res.data?.id) {
            gatewayPayload = { stripeSessionId: res.data.id };
          }
        } catch (err) {
          throw new BadRequestException(
            `Stripe payment initialization failed: ${String(err)}`,
          );
        }
      } else {
        paymentUrl = `${process.env.PUBLIC_URL ?? 'http://localhost:3000'}/payment/mock-checkout/${txRef}`;
      }
    } else {
      const chapaSecret = process.env.CHAPA_SECRET_KEY;
      const chapaInitUrl =
        process.env.CHAPA_INITIALIZER ?? 'https://api.chapa.co/v1/transaction/initialize';

      if (chapaSecret && process.env.NODE_ENV !== 'test') {
        try {
          const res = await firstValueFrom(
            this.httpService.post(
              chapaInitUrl,
              {
                amount: amount.toString(),
                currency,
                email: user.email,
                first_name: user.firstName || 'Customer',
                last_name: user.lastName || 'User',
                tx_ref: txRef,
                callback_url: `${process.env.PUBLIC_URL ?? 'http://localhost:3000'}/payment/chapa/webhook`,
                return_url: `${frontendUrl}/checkout?tx_ref=${encodeURIComponent(txRef)}`,
              },
              {
                headers: {
                  Authorization: `Bearer ${chapaSecret}`,
                },
              },
            ),
          );
          paymentUrl = res.data?.data?.checkout_url ?? null;
          if (!paymentUrl) {
            throw new BadRequestException('Chapa did not return a checkout_url');
          }
        } catch (err: any) {
          const detail =
            err?.response?.data?.message ??
            (typeof err?.response?.data === 'string'
              ? err.response.data
              : undefined) ??
            err?.message ??
            String(err);
          throw new BadRequestException(
            `Payment gateway initialization failed: ${detail}`,
          );
        }
      } else {
        paymentUrl = `${process.env.PUBLIC_URL ?? 'http://localhost:3000'}/payment/mock-checkout/${txRef}`;
      }
    }

    const payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        amount,
        currency,
        status: PaymentStatus.PENDING,
        gateway,
        reference: txRef,
        idempotencyKey: payload.idempotencyKey ?? null,
        user,
        paymentUrl,
        gatewayPayload,
        customerOrder: order,
      }),
    );

    return {
      message: 'Payment initialized',
      data: mapPayment(payment),
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader?: string): void {
    const secret = process.env.CHAPA_WEBHOOK_SECRET;
    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        throw new UnauthorizedException('Webhook secret is not configured');
      }
      // Require signature in test/dev if header is provided, or reject if missing when secret is set
      throw new UnauthorizedException('CHAPA_WEBHOOK_SECRET is required to verify webhooks');
    }

    if (!signatureHeader) {
      throw new UnauthorizedException('Missing Chapa webhook signature');
    }

    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader.trim(), 'utf8');

    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid Chapa webhook signature');
    }
  }

  async handleWebhook(payload: {
    tx_ref: string;
    status: string;
    amount?: number | string;
    currency?: string;
  }) {
    if (!payload?.tx_ref) {
      throw new BadRequestException('tx_ref is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const txPaymentRepo = manager.getRepository(Payment);
      const txOrderRepo = manager.getRepository(CustomerOrder);

      const payment = await txPaymentRepo
        .createQueryBuilder('payment')
        .setLock('pessimistic_write', undefined, ['payment'])
        .leftJoinAndSelect('payment.customerOrder', 'customerOrder')
        .leftJoinAndSelect('payment.user', 'user')
        .where('payment.reference = :ref', { ref: payload.tx_ref })
        .getOne();

      if (!payment) {
        throw new NotFoundException(`Payment "${payload.tx_ref}" not found`);
      }

      // Idempotency guard: already succeeded
      if (payment.status === PaymentStatus.SUCCESS) {
        return {
          message: 'Webhook already processed',
          idempotent: true,
          data: mapPayment(payment),
        };
      }

      // Validate amount and currency when supplied
      if (payload.amount !== undefined) {
        const incomingAmount = Number(payload.amount);
        if (Math.abs(incomingAmount - Number(payment.amount)) > 0.01) {
          throw new BadRequestException('Payment amount mismatch');
        }
      }
      if (
        payload.currency !== undefined &&
        payload.currency.toUpperCase() !== payment.currency.toUpperCase()
      ) {
        throw new BadRequestException('Payment currency mismatch');
      }

      const normalized = (payload.status ?? '').toLowerCase();
      if (normalized === 'success') {
        payment.status = PaymentStatus.SUCCESS;
        payment.verifiedAt = new Date();
        payment.gatewayPayload = payload as Record<string, unknown>;
        await txPaymentRepo.save(payment);

        await txOrderRepo.update(
          { id: payment.customerOrder.id },
          { paymentStatus: CustomerOrderPaymentStatus.PAID },
        );

        this.eventEmitter.emit('payment.success', {
          paymentId: payment.id,
          orderId: payment.customerOrder.id,
          amount: Number(payment.amount),
          currency: payment.currency,
          userId: payment.user.id,
        });
      } else if (normalized === 'pending') {
        payment.gatewayPayload = payload as Record<string, unknown>;
        await txPaymentRepo.save(payment);
      } else if (normalized === 'timeout') {
        payment.status = PaymentStatus.TIMEOUT;
        payment.gatewayPayload = payload as Record<string, unknown>;
        await txPaymentRepo.save(payment);
      } else {
        payment.status = PaymentStatus.FAILED;
        payment.gatewayPayload = payload as Record<string, unknown>;
        await txPaymentRepo.save(payment);
        await txOrderRepo.update(
          { id: payment.customerOrder.id },
          { paymentStatus: CustomerOrderPaymentStatus.FAILED },
        );
      }

      return {
        message: 'Webhook processed successfully',
        idempotent: false,
        data: mapPayment(payment),
      };
    });
  }

  verifyStripeWebhookSignature(rawBody: string, signatureHeader?: string): void {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      throw new UnauthorizedException('STRIPE_WEBHOOK_SECRET is required to verify Stripe webhooks');
    }
    if (!signatureHeader) {
      throw new UnauthorizedException('Missing Stripe webhook signature');
    }

    const parts = signatureHeader.split(',').reduce<Record<string, string>>((acc, part) => {
      const [k, v] = part.split('=');
      if (k && v) acc[k.trim()] = v.trim();
      return acc;
    }, {});

    const timestamp = parts.t;
    const signature = parts.v1;
    if (!timestamp || !signature) {
      throw new UnauthorizedException('Malformed Stripe webhook signature');
    }

    const expected = createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid Stripe webhook signature');
    }
  }

  async handleStripeWebhook(event: {
    type?: string;
    data?: { object?: Record<string, any> };
  }) {
    const session = event?.data?.object ?? {};
    const txRef =
      (session?.metadata?.tx_ref as string | undefined) ??
      (session?.client_reference_id as string | undefined);

    if (!txRef) {
      throw new BadRequestException('Stripe webhook event missing tx_ref');
    }

    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      return this.handleWebhook({
        tx_ref: txRef,
        status: 'success',
        amount:
          session.amount_total !== undefined
            ? Number(session.amount_total) / 100
            : undefined,
        currency: session.currency ? String(session.currency).toUpperCase() : undefined,
      });
    }

    if (
      event.type === 'checkout.session.expired' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      return this.handleWebhook({
        tx_ref: txRef,
        status: event.type === 'checkout.session.expired' ? 'timeout' : 'failed',
      });
    }

    return {
      message: `Stripe event "${event.type ?? 'unknown'}" ignored`,
      idempotent: true,
    };
  }

  async verifyPayment(
    txRef: string,
    userId: string,
    role: UserRole,
    sessionId?: string,
  ) {
    const payment = await this.paymentRepo.findOne({
      where: { reference: txRef },
      relations: ['user', 'customerOrder'],
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (role !== UserRole.ADMIN && payment.user?.id !== userId) {
      throw new ForbiddenException('You do not own this payment');
    }

    if (payment.status === PaymentStatus.SUCCESS) {
      return {
        message: 'Payment already verified',
        idempotent: true,
        data: mapPayment(payment),
      };
    }

    if (payment.gateway === PaymentGateway.STRIPE) {
      const stripeSecret = process.env.STRIPE_SECRET_KEY;
      const resolvedSessionId =
        sessionId ||
        ((payment.gatewayPayload as Record<string, unknown> | null)?.stripeSessionId as
          | string
          | undefined);

      if (stripeSecret && process.env.NODE_ENV !== 'test' && resolvedSessionId) {
        const stripeSessionUrl =
          process.env.STRIPE_CHECKOUT_URL ?? 'https://api.stripe.com/v1/checkout/sessions';
        const res = await firstValueFrom(
          this.httpService.get(`${stripeSessionUrl}/${encodeURIComponent(resolvedSessionId)}`, {
            headers: { Authorization: `Bearer ${stripeSecret}` },
          }),
        );
        const data = res.data;
        if (data?.payment_status === 'paid') {
          return this.handleWebhook({
            tx_ref: txRef,
            status: 'success',
            amount:
              data.amount_total !== undefined ? Number(data.amount_total) / 100 : undefined,
            currency: data.currency ? String(data.currency).toUpperCase() : undefined,
          });
        }
        if (data?.status === 'expired') {
          return this.handleWebhook({
            tx_ref: txRef,
            status: 'timeout',
          });
        }
      }

      return {
        message: 'Payment status retrieved',
        data: mapPayment(payment),
      };
    }

    const chapaSecret = process.env.CHAPA_SECRET_KEY;
    if (chapaSecret && process.env.NODE_ENV !== 'test') {
      const verifyBase =
        process.env.CHAPA_VERIFY_URL ?? 'https://api.chapa.co/v1/transaction/verify';
      const res = await firstValueFrom(
        this.httpService.get(`${verifyBase}/${txRef}`, {
          headers: { Authorization: `Bearer ${chapaSecret}` },
        }),
      );
      const data = res.data?.data;
      return this.handleWebhook({
        tx_ref: txRef,
        status: data?.status ?? 'failed',
        amount: data?.amount,
        currency: data?.currency,
      });
    }

    return {
      message: 'Payment status retrieved',
      data: mapPayment(payment),
    };
  }

  async getMockCheckoutDetails(txRef: string) {
    const payment = await this.paymentRepo.findOne({
      where: { reference: txRef },
      relations: ['customerOrder'],
    });
    if (!payment) {
      throw new NotFoundException(`Payment "${txRef}" not found`);
    }
    return mapPayment(payment);
  }

  async completeMockCheckout(
    txRef: string,
    status: 'success' | 'failed' | 'timeout' = 'success',
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Mock checkout is disabled in production');
    }
    const payment = await this.paymentRepo.findOne({
      where: { reference: txRef },
      relations: ['customerOrder'],
    });
    if (!payment) {
      throw new NotFoundException(`Payment "${txRef}" not found`);
    }
    return this.handleWebhook({
      tx_ref: txRef,
      status,
      amount: Number(payment.amount),
      currency: payment.currency,
    });
  }
}
