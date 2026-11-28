import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Public } from '@/decorator/public.decorator';
import { Roles } from '@/decorator/roles.decorator';
import { UserRole } from '@/entities';
import { EngagementService } from './engagement.service';

class CreateReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  comment: string;
}

class CreateQuestionDto {
  @IsString()
  @IsNotEmpty()
  question: string;
}

class AnswerQuestionDto {
  @IsString()
  @IsNotEmpty()
  answer: string;
}

class SaveOutfitDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsObject()
  wornGarments: Record<string, unknown>;

  @IsOptional()
  @IsString()
  shoeSizeSystem?: string;
}

@ApiTags('Engagement, Wishlist & Try-On')
@Controller('engagement')
export class EngagementController {
  constructor(private readonly engagementService: EngagementService) {}

  @Public()
  @Get('products/:productId/reviews')
  @ApiOperation({ summary: 'Get product reviews and rating summary' })
  async getReviews(@Param('productId') productId: string) {
    return this.engagementService.getProductReviews(productId);
  }

  @Post('products/:productId/reviews')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product review (verifiedPurchase computed from orders)' })
  async createReview(
    @Param('productId') productId: string,
    @Body() dto: CreateReviewDto,
    @Req() req: Request,
  ) {
    return this.engagementService.createReview(productId, req.user!, dto);
  }

  @Public()
  @Get('products/:productId/questions')
  @ApiOperation({ summary: 'Get product Q&A' })
  async getQuestions(@Param('productId') productId: string) {
    return this.engagementService.getProductQuestions(productId);
  }

  @Post('products/:productId/questions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ask a question on a product' })
  async askQuestion(
    @Param('productId') productId: string,
    @Body() dto: CreateQuestionDto,
    @Req() req: Request,
  ) {
    return this.engagementService.askQuestion(productId, req.user!, dto);
  }

  @Post('questions/:questionId/answer')
  @Roles([UserRole.VENDOR])
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Answer a product question (owning vendor only)' })
  async answerQuestion(
    @Param('questionId') questionId: string,
    @Body() dto: AnswerQuestionDto,
    @Req() req: Request,
  ) {
    return this.engagementService.answerQuestion(questionId, req.user!, dto);
  }

  @Get('wishlist')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user wishlist' })
  async getWishlist(@Req() req: Request) {
    return this.engagementService.getWishlist(req.userId!);
  }

  @Post('wishlist/:productId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add product to wishlist' })
  async addToWishlist(
    @Param('productId') productId: string,
    @Req() req: Request,
  ) {
    return this.engagementService.addToWishlist(req.user!, productId);
  }

  @Delete('wishlist/:productId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove product from wishlist' })
  async removeFromWishlist(
    @Param('productId') productId: string,
    @Req() req: Request,
  ) {
    return this.engagementService.removeFromWishlist(req.userId!, productId);
  }

  @Get('recently-viewed')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get recently viewed products' })
  async getRecentlyViewed(@Req() req: Request) {
    return this.engagementService.getRecentlyViewed(req.userId!);
  }

  @Post('recently-viewed/:productId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Record a product view' })
  async recordView(
    @Param('productId') productId: string,
    @Req() req: Request,
  ) {
    return this.engagementService.recordRecentlyViewed(req.user!, productId);
  }

  @Public()
  @Get('wearables')
  @ApiOperation({ summary: 'List curated wearable garments for 3D Model View Studio' })
  async getWearables() {
    return this.engagementService.getWearableGarments();
  }

  @Get('outfits')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get saved try-on outfits for the authenticated user' })
  async getOutfits(@Req() req: Request) {
    return this.engagementService.getSavedOutfits(req.userId!);
  }

  @Post('outfits')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Save a try-on outfit look' })
  async saveOutfit(@Body() dto: SaveOutfitDto, @Req() req: Request) {
    return this.engagementService.saveOutfit(req.user!, dto);
  }

  @Delete('outfits/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a saved try-on outfit' })
  async deleteOutfit(@Param('id') id: string, @Req() req: Request) {
    return this.engagementService.deleteOutfit(req.userId!, id);
  }
}
