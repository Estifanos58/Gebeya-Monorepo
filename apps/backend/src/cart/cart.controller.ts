import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CreateCartDto } from './dto/create-cart.dto';
import { CartService } from './cart.service';

import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

class AddToCartFlexibleDto {
  @IsOptional()
  @IsString()
  productSkuId?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  size?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}

@ApiTags('Cart')
@ApiBearerAuth()
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Get authenticated user cart' })
  async getCart(@Req() req: Request) {
    return this.cartService.getCart(req.userId!);
  }

  @Post('add')
  @ApiOperation({ summary: 'Add SKU item to cart (by productSkuId or productId+variantId+size)' })
  async addItem(@Body() dto: AddToCartFlexibleDto, @Req() req: Request) {
    return this.cartService.addItem(req.userId!, dto, dto.quantity);
  }

  @Patch('update')
  @ApiOperation({ summary: 'Update SKU item quantity in cart' })
  async updateItem(@Body() dto: CreateCartDto, @Req() req: Request) {
    return this.cartService.updateItem(req.userId!, dto.productSkuId, dto.quantity);
  }

  @Delete('delete')
  @ApiOperation({ summary: 'Clear authenticated user cart' })
  async clearCart(@Req() req: Request) {
    return this.cartService.clearCart(req.userId!);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a specific cart item' })
  async removeItem(@Param('id') id: string, @Req() req: Request) {
    return this.cartService.removeItem(req.userId!, id);
  }
}
