import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class SubmitVendorApplicationDto {
  @ApiProperty({ example: 'Entoto Loom & Clay' })
  @IsString()
  @IsNotEmpty()
  storeName: string;

  @ApiPropertyOptional({ example: 'entoto-loom-clay' })
  @IsOptional()
  @IsString()
  storeSlug?: string;

  @ApiProperty({ example: 'Addis Ababa · Entoto' })
  @IsString()
  @IsNotEmpty()
  origin: string;

  @ApiProperty({ example: '2024' })
  @IsString()
  @IsNotEmpty()
  founded: string;

  @ApiProperty({ example: 'Hand-spun cotton resortwear and kiln-fired highland table vessels' })
  @IsString()
  @IsNotEmpty()
  tagline: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ example: ['fashion', 'home-objects'] })
  @IsArray()
  @IsString({ each: true })
  categories: string[];

  @ApiProperty({ example: 'pending.vendor@gebeya.demo' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '+251 912 339 704' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'ET-AA-2024-91044' })
  @IsString()
  @IsNotEmpty()
  businessRegNumber: string;

  @ApiPropertyOptional({ example: 4, default: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  leadTimeDays?: number = 3;

  @ApiProperty({ example: '14-day return window for unworn garments.' })
  @IsString()
  @IsNotEmpty()
  returnPolicy: string;

  @ApiPropertyOptional({ example: '#2C241E' })
  @IsOptional()
  @IsString()
  primaryColor?: string = '#2C241E';

  @ApiPropertyOptional({ example: '#B8874D' })
  @IsOptional()
  @IsString()
  secondaryColor?: string = '#B8874D';

  @ApiPropertyOptional({ example: '/assets/products/ceramic-amphora.jpg' })
  @IsOptional()
  @IsString()
  logoUrl?: string = '/assets/products/ceramic-amphora.jpg';

  @ApiPropertyOptional({ example: '/assets/products/ceramic-amphora.jpg' })
  @IsOptional()
  @IsString()
  bannerUrl?: string = '/assets/products/ceramic-amphora.jpg';

  @ApiPropertyOptional({ example: 'general-retail' })
  @IsOptional()
  @IsString()
  showroomTemplate?: string = 'general-retail';
}

export class UpdateVendorStoreDto {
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
  origin?: string;

  @IsOptional()
  @IsString()
  founded?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categories?: string[];

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsString()
  showroomTemplate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  leadTimeDays?: number;

  @IsOptional()
  @IsString()
  returnPolicy?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  featuredProductIds?: string[];
}
