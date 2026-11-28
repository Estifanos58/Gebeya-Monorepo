import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { IsOptional, IsString } from 'class-validator';
import { Public } from '@/decorator/public.decorator';
import { PaymentService } from './payment.service';

class InitializePaymentBodyDto {
  @IsString()
  orderId: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

class VerifyPaymentBodyDto {
  @IsString()
  tx_ref: string;
}

@ApiTags('Payments')
@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('chapa/initialize')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize payment for a customer order (server-computed amount)' })
  async initializePayment(
    @Body() body: InitializePaymentBodyDto,
    @Req() req: Request,
  ) {
    return this.paymentService.initializePayment(req.user!, body);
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
}
