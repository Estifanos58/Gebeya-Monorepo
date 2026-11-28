import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { InventoryAdjustmentReason, ProductStatus, UserRole } from '@/entities';
import { Public } from '@/decorator/public.decorator';
import { Roles } from '@/decorator/roles.decorator';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductService } from './product.service';
import { IsEnum, IsInt, IsOptional, IsString } from 'class-validator';

class AdjustInventoryDto {
  @IsString()
  skuId: string;

  @IsInt()
  delta: number;

  @IsEnum(InventoryAdjustmentReason)
  reason: InventoryAdjustmentReason;

  @IsOptional()
  @IsString()
  note?: string;
}

class UpdateProductStatusDto {
  @IsEnum(ProductStatus)
  status: ProductStatus;
}

@ApiTags('Products & Catalog')
@Controller(['product', 'products'])
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Search and filter public product catalog with pagination' })
  async findAll(@Query() query: QueryProductsDto, @Req() req: Request) {
    return this.productService.findAll(query, {
      userId: req.userId,
      userRole: req.userRole,
    });
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get full product details, variants, SKUs, and 3D metadata' })
  async findOne(@Param('idOrSlug') idOrSlug: string, @Req() req: Request) {
    return this.productService.findOne(idOrSlug, {
      userId: req.userId,
      userRole: req.userRole,
    });
  }

  @Post()
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product with variants and SKUs (Vendor only)' })
  async create(@Body() dto: CreateProductDto, @Req() req: Request) {
    return this.productService.create(req.userId!, dto);
  }

  @Patch(':id')
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update product and owned SKUs (Vendor only)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @Req() req: Request,
  ) {
    return this.productService.update(id, req.userId!, dto);
  }

  @Patch(':id/status')
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publish, draft, or archive a product (Vendor only)' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateProductStatusDto,
    @Req() req: Request,
  ) {
    return this.productService.update(id, req.userId!, { status: dto.status });
  }

  @Post(':id/inventory/adjust')
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Adjust SKU inventory quantity and record audit log' })
  async adjustInventory(
    @Param('id') id: string,
    @Body() dto: AdjustInventoryDto,
    @Req() req: Request,
  ) {
    return this.productService.adjustInventory(id, req.userId!, dto);
  }

  @Delete(':id')
  @Roles([UserRole.VENDOR, UserRole.ADMIN])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a product (Owner or Admin)' })
  async remove(@Param('id') id: string, @Req() req: Request) {
    return this.productService.remove(id, req.userId!, req.userRole!);
  }
}
