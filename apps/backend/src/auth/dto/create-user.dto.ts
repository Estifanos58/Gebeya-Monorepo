import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export enum SignupAccountRole {
  CUSTOMER = 'customer',
  VENDOR = 'vendor',
}

export class CreateUserDto {
  @ApiProperty({
    example: 'selam.customer@gebeya.demo',
    description: 'Valid user email address',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: 'gebeya2026',
    description: 'Account password (minimum 8 characters)',
  })
  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional({
    example: 'Selamawit Bekele',
    description: 'Full name (used if firstName/lastName are not supplied)',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'Selamawit' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Bekele' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({
    example: SignupAccountRole.CUSTOMER,
    description:
      'Self-registration role (customer or vendor only; admin/delivery cannot be self-assigned)',
    enum: SignupAccountRole,
    default: SignupAccountRole.CUSTOMER,
  })
  @IsOptional()
  @IsEnum(SignupAccountRole)
  role?: SignupAccountRole = SignupAccountRole.CUSTOMER;

  @ApiPropertyOptional({ example: '+251 911 482 190' })
  @IsOptional()
  @IsString()
  phoneNumber?: string | null;

  @ApiPropertyOptional({ example: '+251 911 482 190', description: 'Alias for phoneNumber' })
  @IsOptional()
  @IsString()
  phone?: string | null;

  @ApiPropertyOptional({ example: 'Bole Medhanialem Road, Addis Ababa' })
  @IsOptional()
  @IsString()
  address?: string | null;

  @ApiPropertyOptional({ example: 'https://example.com/profile.jpg' })
  @IsOptional()
  @IsString()
  profilePicture?: string | null;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsInt()
  age?: number | null;
}
