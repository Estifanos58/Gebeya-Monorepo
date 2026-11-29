import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { OrderFulfillmentStatus, UserRole } from '@/entities';
import { Roles } from '@/decorator/roles.decorator';
import { OrderService } from './order.service';

class CheckoutDto {
  @IsOptional()
  @IsString()
  cartId?: string;

  @IsOptional()
  @IsString()
  recipient?: string;

  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  deliveryAddress?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  contactInfo?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  deliveryNotes?: string;
}

class UpdateVendorOrderStatusDto {
  @IsEnum(OrderFulfillmentStatus)
  status: OrderFulfillmentStatus;

  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

class AssignDeliveryDto {
  @IsString()
  deliveryUserId: string;
}

@ApiTags('Orders & Fulfillment')
@ApiBearerAuth()
@Controller(['order', 'orders'])
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Post()
  @ApiOperation({ summary: 'Create a multi-vendor customer order from cart with atomic stock reservation' })
  async createOrder(@Body() body: CheckoutDto, @Req() req: Request) {
    return this.orderService.createMultiVendorOrder(req.user!, {
      cartId: body.cartId,
      recipient: body.recipient ?? body.fullName,
      email: body.email,
      city: body.city,
      deliveryAddress: body.deliveryAddress ?? body.address ?? '',
      contactInfo: body.contactInfo ?? body.phone ?? '',
      deliveryNotes: body.deliveryNotes,
    });
  }

  @Get()
  @ApiOperation({ summary: 'List customer orders for the authenticated user' })
  async getOrders(@Req() req: Request) {
    return this.orderService.getCustomerOrders(req.userId!);
  }

  @Get('vendor/my-orders')
  @Roles([UserRole.VENDOR])
  @ApiOperation({ summary: 'List vendor fulfillment slices for the authenticated vendor' })
  async getMyVendorOrders(
    @Req() req: Request,
    @Query('status') status?: OrderFulfillmentStatus,
  ) {
    return this.orderService.getVendorOrders(req.userId!, status);
  }

  @Get('delivery/personnel')
  @Roles([UserRole.VENDOR, UserRole.ADMIN])
  @ApiOperation({ summary: 'List active delivery personnel for shipment assignment' })
  async getDeliveryPersonnel() {
    return this.orderService.getDeliveryPersonnel();
  }

  @Get('delivery/shipments')
  @Roles([UserRole.DELIVERY, UserRole.ADMIN])
  @ApiOperation({ summary: 'List packed/shipped/delivered slices assigned to the delivery user (or all for admin)' })
  async getDeliveryShipments(
    @Req() req: Request,
    @Query('status') status?: OrderFulfillmentStatus,
  ) {
    return this.orderService.getDeliveryShipments(req.userId!, req.userRole!, status);
  }

  @Patch('vendor/:sliceId/assign-delivery')
  @Roles([UserRole.VENDOR, UserRole.ADMIN])
  @ApiOperation({ summary: 'Assign a delivery user to a vendor order slice' })
  async assignDeliveryUser(
    @Param('sliceId') sliceId: string,
    @Body() body: AssignDeliveryDto,
    @Req() req: Request,
  ) {
    return this.orderService.assignDeliveryUser(
      sliceId,
      req.userId!,
      req.userRole!,
      body.deliveryUserId,
    );
  }

  @Patch('vendor/:sliceId/status')
  @Roles([UserRole.VENDOR, UserRole.DELIVERY, UserRole.ADMIN])
  @ApiOperation({ summary: 'Update vendor order fulfillment status and timeline' })
  async updateVendorOrderStatus(
    @Param('sliceId') sliceId: string,
    @Body() body: UpdateVendorOrderStatusDto,
    @Req() req: Request,
  ) {
    return this.orderService.updateVendorOrderStatus(
      sliceId,
      req.userId!,
      req.userRole!,
      body,
    );
  }

  @Get(':idOrNumber')
  @ApiOperation({ summary: 'Get a single customer order with vendor fulfillment slices' })
  async getOrderOne(
    @Param('idOrNumber') idOrNumber: string,
    @Req() req: Request,
  ) {
    return this.orderService.getCustomerOrderOne(
      idOrNumber,
      req.userId!,
      req.userRole!,
    );
  }
}
