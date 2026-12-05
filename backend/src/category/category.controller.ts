import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Repository } from 'typeorm';
import { Category, UserRole } from '@/entities';
import { Public } from '@/decorator/public.decorator';
import { Roles } from '@/decorator/roles.decorator';
import { mapCategory } from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';
import { PartialType } from '@nestjs/mapped-types';
import { IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class UpsertCategoryDto {
  @IsString()
  slug: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  shortLabel?: string;

  @IsOptional()
  @IsString()
  tagline?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  accentHex?: string;

  @IsOptional()
  @IsString()
  bannerImage?: string;

  @IsOptional()
  @IsObject()
  gatewayPosition?: { x: number; y: number; z: number };

  @IsOptional()
  @IsNumber()
  gatewayRotationY?: number;

  @IsOptional()
  @IsObject()
  gatewayCameraPosition?: { x: number; y: number; z: number };

  @IsOptional()
  @IsObject()
  gatewayCameraTarget?: { x: number; y: number; z: number };
}

export class UpdateCategoryDto extends PartialType(UpsertCategoryDto) {}

@ApiTags('Categories')
@Controller('categories')
export class CategoryController {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all marketplace categories with 3D atrium gateway metadata' })
  async findAll() {
    const categories = await this.categoryRepo.find({
      order: { createdAt: 'ASC' },
    });
    return { data: categories.map(mapCategory) };
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get category by UUID, external ID, or slug' })
  async findOne(@Param('idOrSlug') idOrSlug: string) {
    const category = await this.categoryRepo.findOne({
      where: isUuid(idOrSlug)
        ? [{ id: idOrSlug }, { slug: idOrSlug }]
        : [{ externalId: idOrSlug }, { slug: idOrSlug }],
    });
    if (!category) {
      throw new NotFoundException(`Category "${idOrSlug}" not found`);
    }
    return { data: mapCategory(category) };
  }

  @Post()
  @Roles([UserRole.ADMIN])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a marketplace category (Admin only)' })
  async create(@Body() dto: UpsertCategoryDto) {
    const created = await this.categoryRepo.save(
      this.categoryRepo.create({
        slug: dto.slug,
        name: dto.name,
        shortLabel: dto.shortLabel ?? dto.name,
        tagline: dto.tagline ?? null,
        description: dto.description ?? null,
        accentHex: dto.accentHex ?? null,
        bannerImage: dto.bannerImage ?? null,
        gatewayPosition: dto.gatewayPosition ?? null,
        gatewayRotationY: dto.gatewayRotationY ?? 0,
        gatewayCameraPosition: dto.gatewayCameraPosition ?? null,
        gatewayCameraTarget: dto.gatewayCameraTarget ?? null,
      }),
    );
    return { message: 'Category created', data: mapCategory(created) };
  }

  @Patch(':id')
  @Roles([UserRole.ADMIN])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a marketplace category (Admin only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    const category = await this.categoryRepo.findOne({
      where: isUuid(id) ? [{ id }] : [{ externalId: id }, { slug: id }],
    });
    if (!category) throw new NotFoundException('Category not found');
    Object.assign(category, dto);
    const saved = await this.categoryRepo.save(category);
    return { message: 'Category updated', data: mapCategory(saved) };
  }
}
