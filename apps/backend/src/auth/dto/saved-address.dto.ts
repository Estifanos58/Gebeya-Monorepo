import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateSavedAddressDto {
  @ApiProperty({ example: 'Home Residence' })
  @IsString()
  @IsNotEmpty()
  label: string;

  @ApiProperty({ example: 'Selamawit Bekele' })
  @IsString()
  @IsNotEmpty()
  recipient: string;

  @ApiProperty({ example: '+251 911 482 190' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'Addis Ababa' })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiProperty({ example: 'Bole' })
  @IsString()
  @IsNotEmpty()
  subCity: string;

  @ApiProperty({ example: 'Bole Medhanialem Road, Residence 14B' })
  @IsString()
  @IsNotEmpty()
  streetAddress: string;

  @ApiPropertyOptional({ example: '1000' })
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateSavedAddressDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsString()
  recipient?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  subCity?: string;

  @IsOptional()
  @IsString()
  streetAddress?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
