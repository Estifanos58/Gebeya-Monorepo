import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Repository } from 'typeorm';
import {
  Product,
  ProductStatus,
  Store,
  User,
  UserRole,
  VendorApplication,
  VendorApplicationStatus,
} from '@/entities';
import { Public } from '@/decorator/public.decorator';
import { Roles } from '@/decorator/roles.decorator';
import {
  mapProduct,
  mapVendor,
  mapVendorApplication,
} from '@/common/mappers/marketplace.mapper';
import { buildPaginatedResponse } from '@/common/dto/pagination.dto';
import { isUuid } from '@/utils/deterministic-uuid';
import {
  SubmitVendorApplicationDto,
  UpdateVendorStoreDto,
} from './dto/vendor-application.dto';
import { DeleteStoreCommand } from './command/deleteStore.command';

function makeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `house-${Date.now().toString(36)}`
  );
}

@ApiTags('Vendors & Stores')
@Controller(['store', 'vendors'])
export class StoreController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(VendorApplication)
    private readonly appRepo: Repository<VendorApplication>,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List public vendor storefronts with filtering & pagination' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'verified', required: false, type: Boolean })
  @ApiQuery({ name: 'featuredInAtrium', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async findAll(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('verified') verified?: string,
    @Query('featuredInAtrium') featuredInAtrium?: string,
    @Query('page') pageRaw: string = '1',
    @Query('limit') limitRaw: string = '24',
  ) {
    const page = Math.max(1, Number.parseInt(pageRaw, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(limitRaw, 10) || 24));

    const qb = this.storeRepo
      .createQueryBuilder('store')
      .where('store.banned = false');

    if (search?.trim()) {
      const term = `%${search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(store.name) LIKE :term OR LOWER(store.origin) LIKE :term OR LOWER(store.description) LIKE :term)',
        { term },
      );
    }

    if (category?.trim()) {
      qb.andWhere('store.categories @> :cat::jsonb', {
        cat: JSON.stringify([category.trim()]),
      });
    }

    if (verified === 'true' || verified === 'false') {
      qb.andWhere('store.isVerified = :verified', {
        verified: verified === 'true',
      });
    }

    if (featuredInAtrium === 'true' || featuredInAtrium === 'false') {
      qb.andWhere('store.isFeaturedInAtrium = :featured', {
        featured: featuredInAtrium === 'true',
      });
    }

    qb.orderBy('store.isFeaturedInAtrium', 'DESC')
      .addOrderBy('store.rating', 'DESC')
      .addOrderBy('store.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [stores, total] = await qb.getManyAndCount();
    return buildPaginatedResponse(stores.map(mapVendor), total, page, limit);
  }

  @Post('applications')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a vendor onboarding application (requires admin approval)' })
  async submitApplication(
    @Req() req: Request,
    @Body() dto: SubmitVendorApplicationDto,
  ) {
    const user = await this.userRepo.findOne({
      where: { id: req.userId },
      relations: ['store'],
    });
    if (!user) throw new NotFoundException('User not found');

    if (user.store) {
      throw new ConflictException('User already has an approved vendor storefront');
    }

    const existingPending = await this.appRepo.findOne({
      where: {
        user: { id: user.id },
        status: VendorApplicationStatus.PENDING_REVIEW,
      },
    });
    if (existingPending) {
      throw new ConflictException(
        'You already have a vendor application pending review',
      );
    }

    const slug = dto.storeSlug?.trim()
      ? makeSlug(dto.storeSlug)
      : makeSlug(dto.storeName);

    const slugTaken = await this.appRepo.findOne({ where: { storeSlug: slug } });
    const storeSlugTaken = await this.storeRepo.findOne({ where: { slug } });
    if (slugTaken || storeSlugTaken) {
      throw new ConflictException(`Store slug "${slug}" is already taken`);
    }

    const app = await this.appRepo.save(
      this.appRepo.create({
        user,
        storeName: dto.storeName.trim(),
        storeSlug: slug,
        origin: dto.origin.trim(),
        founded: dto.founded.trim(),
        tagline: dto.tagline.trim(),
        description: dto.description.trim(),
        categories: dto.categories,
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        businessRegNumber: dto.businessRegNumber.trim(),
        leadTimeDays: dto.leadTimeDays ?? 3,
        returnPolicy: dto.returnPolicy.trim(),
        primaryColor: dto.primaryColor ?? '#2C241E',
        secondaryColor: dto.secondaryColor ?? '#B8874D',
        logoUrl: dto.logoUrl ?? '/assets/products/shemma-overcoat.jpg',
        bannerUrl: dto.bannerUrl ?? '/assets/products/shemma-overcoat.jpg',
        showroomTemplate: dto.showroomTemplate ?? 'general-retail',
        status: VendorApplicationStatus.PENDING_REVIEW,
      }),
    );

    return {
      message: 'Vendor application submitted for review',
      data: mapVendorApplication(app),
    };
  }

  @Get('applications/me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get vendor applications for the authenticated user' })
  async getMyApplications(@Req() req: Request) {
    const apps = await this.appRepo.find({
      where: { user: { id: req.userId } },
      relations: ['user', 'store'],
      order: { submittedAt: 'DESC' },
    });
    return { data: apps.map(mapVendorApplication) };
  }

  @Patch('my-store')
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update authenticated vendor storefront branding & policies' })
  async updateMyStore(@Req() req: Request, @Body() dto: UpdateVendorStoreDto) {
    const store = await this.storeRepo.findOne({
      where: { user: { id: req.userId } },
    });
    if (!store) {
      throw new NotFoundException('Approved vendor storefront not found for this account');
    }
    if (store.banned) {
      throw new BadRequestException('Storefront is currently suspended');
    }

    Object.assign(store, {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.tagline !== undefined ? { tagline: dto.tagline.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
      ...(dto.origin !== undefined ? { origin: dto.origin.trim(), location: dto.origin.trim() } : {}),
      ...(dto.founded !== undefined ? { founded: dto.founded.trim() } : {}),
      ...(dto.phone !== undefined ? { phoneNumber: dto.phone.trim() } : {}),
      ...(dto.categories !== undefined ? { categories: dto.categories } : {}),
      ...(dto.primaryColor !== undefined ? { primaryColor: dto.primaryColor } : {}),
      ...(dto.secondaryColor !== undefined ? { secondaryColor: dto.secondaryColor } : {}),
      ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
      ...(dto.bannerUrl !== undefined ? { bannerUrl: dto.bannerUrl } : {}),
      ...(dto.showroomTemplate !== undefined ? { showroomTemplate: dto.showroomTemplate } : {}),
      ...(dto.leadTimeDays !== undefined ? { leadTimeDays: dto.leadTimeDays } : {}),
      ...(dto.returnPolicy !== undefined ? { returnPolicy: dto.returnPolicy } : {}),
      ...(dto.featuredProductIds !== undefined
        ? { featuredProductIds: dto.featuredProductIds }
        : {}),
    });

    const saved = await this.storeRepo.save(store);
    return { message: 'Storefront updated', data: mapVendor(saved) };
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get vendor storefront details and published products' })
  async findOne(@Param('idOrSlug') idOrSlug: string) {
    const store = await this.storeRepo.findOne({
      where: isUuid(idOrSlug)
        ? [{ id: idOrSlug }, { slug: idOrSlug }]
        : [{ externalId: idOrSlug }, { slug: idOrSlug }],
    });
    if (!store || store.banned) {
      throw new NotFoundException(`Store "${idOrSlug}" not found`);
    }

    const products = await this.productRepo.find({
      where: { store: { id: store.id }, status: ProductStatus.PUBLISHED },
      relations: ['variants', 'category', 'store'],
      order: { isFeaturedInAtrium: 'DESC', createdAt: 'DESC' },
    });

    return {
      data: {
        ...mapVendor(store),
        products: products.map(mapProduct),
      },
    };
  }

  @Delete(':id')
  @Roles([UserRole.VENDOR, UserRole.ADMIN])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a store (owner or admin)' })
  async deleteStore(@Param('id') id: string, @Req() req: Request) {
    return this.commandBus.execute(new DeleteStoreCommand(id, req.user));
  }
}
