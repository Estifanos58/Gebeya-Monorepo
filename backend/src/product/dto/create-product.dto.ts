import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductStatus } from '@/entities';

export class CreateProductVariantDto {
  @ApiProperty({ example: 'Raw Ivory' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: '#EAE3D2' })
  @IsString()
  @IsNotEmpty()
  swatchHex: string;

  @ApiProperty({ example: '#EAE3D2' })
  @IsString()
  @IsNotEmpty()
  threeTintHex: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  priceDelta?: number = 0;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  inStock?: boolean = true;

  @ApiPropertyOptional({ default: 8 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQuantity?: number = 8;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number = 3;
}

export class CreateProductDto {
  @ApiProperty({ example: 'Shemma Tailored Overcoat' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'shemma-tailored-overcoat' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({
    description: 'Store UUID or externalId (optional if vendor owns a single store)',
  })
  @IsOptional()
  @IsString()
  storeId?: string;

  @ApiProperty({ description: 'Category UUID, externalId, or slug', example: 'fashion' })
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @ApiProperty({ example: 480 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional({ default: 'USD' })
  @IsOptional()
  @IsString()
  currency?: string = 'USD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  materials?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryMaterial?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  colorFamily?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dimensions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  editionNote?: string;

  @ApiProperty({ example: '/assets/products/shemma-overcoat.jpg' })
  @IsString()
  @IsNotEmpty()
  cover: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fallbackTone?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryImages?: string[];

  @ApiPropertyOptional({ type: [String], example: ['XS', 'S', 'M', 'L', 'XL'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sizes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sizeChart?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayModelUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lodDisplayModelUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  wearableModelUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lodWearableModelUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  wearableGarmentId?: string;

  @ApiPropertyOptional({ default: 'illustrative' })
  @IsOptional()
  @IsString()
  modelRepresentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sellerAssetMetadata?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  modelScale?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  targetDimensionsM?: { x: number; y: number; z: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelPivot?: { x: number; y: number; z: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  modelRotationY?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  proceduralType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  proceduralStudioModel?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  featuredIn3D?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isNewArrival?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isFeaturedInAtrium?: boolean;

  @ApiPropertyOptional({ enum: ProductStatus, default: ProductStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus = ProductStatus.PUBLISHED;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorAssetId?: string;

  @ApiPropertyOptional({ type: [CreateProductVariantDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantDto)
  variants?: CreateProductVariantDto[];
}
