import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource, Repository } from 'typeorm';
import { Request } from 'express';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import {
  ActivityLog,
  Store,
  User,
  UserRole,
  VendorApplication,
  VendorApplicationStatus,
} from '@/entities';
import { Roles } from '@/decorator/roles.decorator';
import {
  mapAuthUser,
  mapVendor,
  mapVendorApplication,
} from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

class ReviewVendorApplicationDto {
  @IsEnum(VendorApplicationStatus)
  status: VendorApplicationStatus;

  @IsOptional()
  @IsString()
  reviewNotes?: string;
}

class BanReasonDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles([UserRole.ADMIN])
@Controller('admin')
export class AdminController {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(VendorApplication)
    private readonly appRepo: Repository<VendorApplication>,
    @InjectRepository(ActivityLog)
    private readonly logRepo: Repository<ActivityLog>,
  ) {}

  @Get('vendor-applications')
  @ApiOperation({ summary: 'List vendor onboarding applications (Admin only)' })
  async listApplications(@Query('status') status?: VendorApplicationStatus) {
    const apps = await this.appRepo.find({
      where: status ? { status } : undefined,
      relations: ['user', 'store'],
      order: { submittedAt: 'DESC' },
    });
    return { data: apps.map(mapVendorApplication) };
  }

  @Post('vendor-applications/:id/review')
  @ApiOperation({ summary: 'Approve or reject a vendor application (Admin only)' })
  async reviewApplication(
    @Param('id') id: string,
    @Body() dto: ReviewVendorApplicationDto,
    @Req() req: Request,
  ) {
    if (
      dto.status !== VendorApplicationStatus.APPROVED &&
      dto.status !== VendorApplicationStatus.CHANGES_REQUESTED &&
      dto.status !== VendorApplicationStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Review status must be approved, changes_requested, or rejected',
      );
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const txAppRepo = manager.getRepository(VendorApplication);
      const txStoreRepo = manager.getRepository(Store);
      const txUserRepo = manager.getRepository(User);

      const app = await txAppRepo.findOne({
        where: isUuid(id) ? [{ id }] : [{ externalId: id }],
        relations: ['user', 'store'],
      });
      if (!app) throw new NotFoundException('Vendor application not found');

      app.status = dto.status;
      app.reviewNotes = dto.reviewNotes ?? null;
      app.reviewedByUserId = req.userId ?? null;
      app.reviewedAt = new Date();

      if (dto.status === VendorApplicationStatus.APPROVED) {
        let store = app.store;
        if (!store) {
          store = await txStoreRepo.save(
            txStoreRepo.create({
              slug: app.storeSlug,
              name: app.storeName,
              tagline: app.tagline,
              description: app.description,
              origin: app.origin,
              location: app.origin,
              founded: app.founded,
              logoUrl: app.logoUrl,
              bannerUrl: app.bannerUrl,
              categories: app.categories,
              primaryColor: app.primaryColor,
              secondaryColor: app.secondaryColor,
              showroomEnabled: true,
              showroomTemplate: app.showroomTemplate,
              isVerified: true,
              verificationNote: 'Approved by Gebeya administration',
              email: app.email,
              phoneNumber: app.phone,
              businessRegNumber: app.businessRegNumber,
              leadTimeDays: app.leadTimeDays,
              returnPolicy: app.returnPolicy,
              user: app.user,
            }),
          );
        } else {
          store.isVerified = true;
          await txStoreRepo.save(store);
        }

        app.store = store;
        if (app.user.role !== UserRole.ADMIN) {
          app.user.role = UserRole.VENDOR;
          await txUserRepo.save(app.user);
        }
      }

      const savedApp = await txAppRepo.save(app);
      return savedApp;
    });

    return {
      message: `Vendor application marked as ${result.status}`,
      data: mapVendorApplication(result),
    };
  }

  @Get('users')
  @ApiOperation({ summary: 'List users (Admin only)' })
  async getUsers(@Query('role') role?: UserRole) {
    const users = await this.userRepo.find({
      where: role ? { role } : undefined,
      relations: ['store', 'savedAddresses'],
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return { data: users.map(mapAuthUser) };
  }

  @Post('user/ban/:userId')
  @ApiOperation({ summary: 'Suspend a user account (Admin only)' })
  async banUser(@Param('userId') userId: string) {
    const user = await this.userRepo.findOne({
      where: isUuid(userId) ? { id: userId } : { externalId: userId },
    });
    if (!user) throw new NotFoundException('User not found');
    user.banned = true;
    await this.userRepo.save(user);
    return { message: 'User banned', data: mapAuthUser(user) };
  }

  @Post('user/unban/:userId')
  @ApiOperation({ summary: 'Restore a suspended user account (Admin only)' })
  async unbanUser(@Param('userId') userId: string) {
    const user = await this.userRepo.findOne({
      where: isUuid(userId) ? { id: userId } : { externalId: userId },
    });
    if (!user) throw new NotFoundException('User not found');
    user.banned = false;
    await this.userRepo.save(user);
    return { message: 'User unbanned', data: mapAuthUser(user) };
  }

  @Get('store')
  @ApiOperation({ summary: 'List all stores including unverified/banned (Admin only)' })
  async getStores() {
    const stores = await this.storeRepo.find({
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return { data: stores.map(mapVendor) };
  }

  @Post('store/ban/:storeId')
  @ApiOperation({ summary: 'Ban a vendor storefront (Admin only)' })
  async banStore(@Param('storeId') storeId: string, @Body() dto: BanReasonDto) {
    const store = await this.storeRepo.findOne({
      where: isUuid(storeId) ? [{ id: storeId }] : [{ externalId: storeId }, { slug: storeId }],
    });
    if (!store) throw new NotFoundException('Store not found');
    store.banned = true;
    store.banReason = dto.reason ?? null;
    await this.storeRepo.save(store);
    return { message: 'Store banned', data: mapVendor(store) };
  }

  @Post('store/unban/:storeId')
  @ApiOperation({ summary: 'Unban a vendor storefront (Admin only)' })
  async unbanStore(@Param('storeId') storeId: string) {
    const store = await this.storeRepo.findOne({
      where: isUuid(storeId) ? [{ id: storeId }] : [{ externalId: storeId }, { slug: storeId }],
    });
    if (!store) throw new NotFoundException('Store not found');
    store.banned = false;
    store.banReason = null;
    await this.storeRepo.save(store);
    return { message: 'Store unbanned', data: mapVendor(store) };
  }

  @Get('activities')
  @ApiOperation({ summary: 'List system activity logs (Admin only)' })
  async getActivities() {
    const logs = await this.logRepo.find({
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return { data: logs };
  }
}
