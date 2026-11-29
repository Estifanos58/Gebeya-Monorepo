import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductStatus } from '@/entities';

export class UpdateSkuItemDto {
  @ApiPropertyOptional()
  @IsString()
  id: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  color?: string;
}

export class UpsertProductVariantDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  name: string;

  @IsString()
  swatchHex: string;

  @IsString()
  threeTintHex: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  priceDelta?: number = 0;

  @IsOptional()
  @IsBoolean()
  inStock?: boolean = true;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stockQuantity?: number = 8;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number = 3;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  tagline?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  materials?: string;

  @IsOptional()
  @IsString()
  primaryMaterial?: string;

  @IsOptional()
  @IsString()
  colorFamily?: string;

  @IsOptional()
  @IsString()
  dimensions?: string;

  @IsOptional()
  @IsString()
  editionNote?: string;

  @IsOptional()
  @IsString()
  cover?: string;

  @IsOptional()
  @IsString()
  fallbackTone?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryImages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sizes?: string[];

  @IsOptional()
  @IsObject()
  sizeChart?: Record<string, unknown>;

  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @IsOptional()
  @IsString()
  displayModelUrl?: string;

  @IsOptional()
  @IsString()
  lodDisplayModelUrl?: string;

  @IsOptional()
  @IsString()
  wearableModelUrl?: string;

  @IsOptional()
  @IsString()
  lodWearableModelUrl?: string;

  @IsOptional()
  @IsString()
  wearableGarmentId?: string;

  @IsOptional()
  @IsString()
  modelRepresentation?: string;

  @IsOptional()
  @IsObject()
  sellerAssetMetadata?: Record<string, unknown>;

  @IsOptional()
  @IsNumber()
  modelScale?: number;

  @IsOptional()
  @IsObject()
  targetDimensionsM?: { x: number; y: number; z: number };

  @IsOptional()
  @IsObject()
  modelPivot?: { x: number; y: number; z: number };

  @IsOptional()
  @IsNumber()
  modelRotationY?: number;

  @IsOptional()
  @IsBoolean()
  featuredIn3D?: boolean;

  @IsOptional()
  @IsBoolean()
  isNewArrival?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeaturedInAtrium?: boolean;

  @IsOptional()
  @IsString()
  vendorAssetId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertProductVariantDto)
  variants?: UpsertProductVariantDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateSkuItemDto)
  skus?: UpdateSkuItemDto[];
}
