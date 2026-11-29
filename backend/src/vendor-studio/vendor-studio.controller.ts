import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { AssetKind, UserRole } from '@/entities';
import { Roles } from '@/decorator/roles.decorator';
import { VendorStudioService } from './vendor-studio.service';

class Register3dAssetDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  filename: string;

  @IsString()
  @IsNotEmpty()
  assetUrl: string;

  @IsOptional()
  @IsString()
  storageKey?: string;

  @IsEnum(AssetKind)
  kind: AssetKind;

  @IsInt()
  @Min(0)
  byteLength: number;

  @IsOptional()
  @IsObject()
  validationReport?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedProductIds?: string[];
}

class MarkNotificationReadDto {
  @IsOptional()
  @IsBoolean()
  read?: boolean;
}

@ApiTags('Vendor Studio')
@ApiBearerAuth()
@Roles([UserRole.VENDOR])
@Controller('vendor-studio')
export class VendorStudioController {
  constructor(private readonly studioService: VendorStudioService) {}

  @Get('inventory-logs')
  @ApiOperation({ summary: 'Get inventory adjustment logs for the authenticated vendor' })
  async getInventoryLogs(@Req() req: Request) {
    return this.studioService.getInventoryLogs(req.userId!);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Get notifications for the authenticated vendor' })
  async getNotifications(@Req() req: Request) {
    return this.studioService.getNotifications(req.userId!);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Update read state for a vendor notification' })
  async markRead(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body?: MarkNotificationReadDto,
  ) {
    return this.studioService.markNotificationRead(req.userId!, id, body?.read ?? true);
  }

  @Post('notifications/read-all')
  @ApiOperation({ summary: 'Mark all vendor notifications as read' })
  async markAllRead(@Req() req: Request) {
    return this.studioService.markAllNotificationsRead(req.userId!);
  }

  @Get('activity')
  @ApiOperation({ summary: 'Get customer activity feed for the authenticated vendor' })
  async getActivity(@Req() req: Request) {
    return this.studioService.getActivityEvents(req.userId!);
  }

  @Get('assets-3d')
  @ApiOperation({ summary: 'List registered 3D asset metadata for the authenticated vendor' })
  async getAssets(@Req() req: Request) {
    return this.studioService.get3dAssets(req.userId!);
  }

  @Post('assets-3d')
  @ApiOperation({ summary: 'Register validated 3D asset metadata (no raw binary or blob URLs)' })
  async registerAsset(@Body() dto: Register3dAssetDto, @Req() req: Request) {
    return this.studioService.register3dAsset(req.userId!, dto);
  }

  @Post('assets-3d/upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a .glb 3D model file and persist permanent asset metadata' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadAsset(
    @UploadedFile() file: { originalname: string; buffer: Buffer; size: number } | undefined,
    @Body() body: { kind?: AssetKind; name?: string; validationReport?: string },
    @Req() req: Request,
  ) {
    if (!file || !file.originalname.toLowerCase().endsWith('.glb')) {
      throw new BadRequestException('A valid .glb file is required');
    }

    const serverValidation = this.studioService.validateGlbBuffer(file.buffer);
    const uploadsBase = path.resolve(
      process.env.UPLOADS_DIR ?? path.join(process.cwd(), 'uploads'),
    );
    const safeName = `${randomUUID()}.glb`;
    const modelsDir = path.join(uploadsBase, 'models');
    fs.mkdirSync(modelsDir, { recursive: true });
    fs.writeFileSync(path.join(modelsDir, safeName), file.buffer);

    let parsedReport: Record<string, unknown> = serverValidation;
    if (body.validationReport) {
      try {
        const clientReport = JSON.parse(body.validationReport) as Record<string, unknown>;
        parsedReport = {
          ...clientReport,
          serverVerified: true,
          metrics: {
            ...(typeof clientReport.metrics === 'object' && clientReport.metrics
              ? (clientReport.metrics as Record<string, unknown>)
              : {}),
            ...(serverValidation.metrics as Record<string, unknown>),
          },
        };
      } catch {
        parsedReport = serverValidation;
      }
    }

    return this.studioService.register3dAsset(req.userId!, {
      name: body.name?.trim() || file.originalname.replace(/\.glb$/i, ''),
      filename: file.originalname,
      storageKey: `models/${safeName}`,
      assetUrl: `/uploads/models/${safeName}`,
      kind: body.kind ?? AssetKind.DISPLAY,
      byteLength: file.size,
      validationReport: parsedReport,
    });
  }

  @Delete('assets-3d/:id')
  @ApiOperation({ summary: 'Delete a vendor 3D asset metadata record' })
  async deleteAsset(@Param('id') id: string, @Req() req: Request) {
    return this.studioService.delete3dAsset(req.userId!, id);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get order-derived live metrics separated from simulated demo baselines' })
  async getAnalytics(@Req() req: Request) {
    return this.studioService.getAnalytics(req.userId!);
  }

  @Get('analytics/trends')
  @ApiOperation({ summary: 'Get monthly order-derived metrics (6M or 12M)' })
  async getAnalyticsTrends(
    @Req() req: Request,
    @Query('months') monthsRaw: string = '12',
  ) {
    const months = Number.parseInt(monthsRaw, 10) === 6 ? 6 : 12;
    return this.studioService.getMonthlyOrderTrends(req.userId!, months);
  }
}
