import { Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { IsEnum, IsIn, IsOptional, IsString } from 'class-validator';
import { Public } from '@/decorator/public.decorator';
import { PaymentGateway } from '@/entities';
import { PaymentService } from './payment.service';

class InitializePaymentBodyDto {
  @IsString()
  orderId: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;
}

class VerifyPaymentBodyDto {
  @IsString()
  tx_ref: string;

  @IsOptional()
  @IsString()
  session_id?: string;
}

class CompleteMockCheckoutDto {
  @IsOptional()
  @IsIn(['success', 'failed', 'timeout'])
  status?: 'success' | 'failed' | 'timeout';
}

@ApiTags('Payments')
@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('initialize')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize payment for a customer order via Chapa (default) or Stripe' })
  async initializeUnifiedPayment(
    @Body() body: InitializePaymentBodyDto,
    @Req() req: Request,
  ) {
    return this.paymentService.initializePayment(req.user!, body);
  }

  @Post('verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify a payment transaction across Chapa or Stripe' })
  async verifyUnifiedPayment(@Body() body: VerifyPaymentBodyDto, @Req() req: Request) {
    return this.paymentService.verifyPayment(
      body.tx_ref,
      req.userId!,
      req.userRole!,
      body.session_id,
    );
  }

  @Post('chapa/initialize')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize payment for a customer order (server-computed amount)' })
  async initializePayment(
    @Body() body: InitializePaymentBodyDto,
    @Req() req: Request,
  ) {
    return this.paymentService.initializePayment(req.user!, {
      ...body,
      gateway: body.gateway ?? PaymentGateway.CHAPA,
    });
  }

  @Post('stripe/initialize')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize a Stripe Checkout Session for a customer order' })
  async initializeStripePayment(
    @Body() body: InitializePaymentBodyDto,
    @Req() req: Request,
  ) {
    return this.paymentService.initializePayment(req.user!, {
      ...body,
      gateway: PaymentGateway.STRIPE,
    });
  }

  @Public()
  @Post('stripe/webhook')
  @ApiOperation({ summary: 'Stripe payment webhook with signature verification and idempotency' })
  async handleStripeWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('stripe-signature') stripeSig?: string,
  ) {
    const rawBody = req.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(req.body ?? {});
    this.paymentService.verifyStripeWebhookSignature(rawBody, stripeSig);
    return this.paymentService.handleStripeWebhook(req.body);
  }

  @Post('stripe/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify a Stripe Checkout Session transaction (owner or admin)' })
  async verifyStripePayment(@Body() body: VerifyPaymentBodyDto, @Req() req: Request) {
    return this.paymentService.verifyPayment(
      body.tx_ref,
      req.userId!,
      req.userRole!,
      body.session_id,
    );
  }

  @Public()
  @Post('chapa/webhook')
  @ApiOperation({ summary: 'Chapa payment webhook with HMAC signature verification and idempotency' })
  async handleWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('chapa-signature') chapaSig?: string,
    @Headers('x-chapa-signature') xChapaSig?: string,
  ) {
    const rawBody = req.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(req.body ?? {});
    this.paymentService.verifyWebhookSignature(rawBody, chapaSig ?? xChapaSig);
    return this.paymentService.handleWebhook(req.body);
  }

  @Post('chapa/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify a Chapa payment transaction (owner or admin)' })
  async verifyPayment(@Body() body: VerifyPaymentBodyDto, @Req() req: Request) {
    return this.paymentService.verifyPayment(
      body.tx_ref,
      req.userId!,
      req.userRole!,
    );
  }

  @Public()
  @Get('mock-checkout/:txRef')
  @ApiOperation({ summary: 'Development mock-checkout page when Chapa secret is not configured' })
  async renderMockCheckout(
    @Param('txRef') txRef: string,
    @Res() res: Response,
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Mock checkout is disabled in production');
    }
    const payment = await this.paymentService.getMockCheckoutDetails(txRef);
    const frontendUrl = (process.env.FRONTEND_URL ?? 'http://localhost:4200').replace(/\/+$/, '');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Gebeya Dev Mock Checkout · ${payment.reference}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #F4F1EC; color: #171513; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { background: #FAF8F5; border: 1px solid rgba(23,21,19,0.12); border-radius: 20px; padding: 32px; max-width: 440px; width: 100%; box-shadow: 0 8px 30px rgba(0,0,0,0.06); }
    h1 { font-size: 22px; margin: 0 0 8px; }
    .meta { font-size: 13px; color: #686259; margin-bottom: 20px; }
    .amount { font-size: 28px; font-weight: 700; margin: 16px 0; }
    .actions { display: flex; gap: 12px; margin-top: 24px; }
    button { flex: 1; padding: 12px 16px; border-radius: 12px; border: none; font-weight: 600; cursor: pointer; font-size: 13px; }
    .pay { background: #171513; color: #FAF8F5; }
    .fail { background: #E7DFD3; color: #8C2F2F; }
  </style>
</head>
<body>
  <div class="card">
    <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.18em;color:#B08948;margin:0 0 6px;">Development Mock Gateway · ${payment.gateway.toUpperCase()}</p>
    <h1>Gebeya Checkout</h1>
    <p class="meta">Reference: <strong>${payment.reference}</strong> · Status: <strong>${payment.status}</strong></p>
    <div class="amount">${payment.currency} ${payment.amount.toFixed(2)}</div>
    <div class="actions">
      <form method="post" action="/payment/mock-checkout/${encodeURIComponent(payment.reference)}/complete?status=success&redirect=${encodeURIComponent(`${frontendUrl}/checkout?tx_ref=${encodeURIComponent(payment.reference)}&status=success`)}" style="flex:1;display:flex;">
        <button type="submit" class="pay">Complete Payment</button>
      </form>
      <form method="post" action="/payment/mock-checkout/${encodeURIComponent(payment.reference)}/complete?status=failed&redirect=${encodeURIComponent(`${frontendUrl}/checkout?tx_ref=${encodeURIComponent(payment.reference)}&status=failed`)}" style="flex:1;display:flex;">
        <button type="submit" class="fail">Simulate Failure</button>
      </form>
    </div>
  </div>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  }

  @Public()
  @Post('mock-checkout/:txRef/complete')
  @ApiOperation({ summary: 'Complete or fail a development mock-checkout payment' })
  async completeMockCheckout(
    @Param('txRef') txRef: string,
    @Body() body: CompleteMockCheckoutDto,
    @Query('status') queryStatus?: 'success' | 'failed' | 'timeout',
    @Query('redirect') redirectUrl?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Mock checkout is disabled in production');
    }
    const status = body?.status ?? queryStatus ?? 'success';
    const result = await this.paymentService.completeMockCheckout(txRef, status);
    if (redirectUrl && res) {
      res.redirect(302, redirectUrl);
      return;
    }
    return result;
  }
}
