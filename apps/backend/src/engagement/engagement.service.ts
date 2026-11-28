import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  OrderFulfillmentStatus,
  OrderItem,
  Product,
  ProductQuestion,
  ProductReview,
  RecentlyViewedItem,
  SavedTryOnOutfit,
  User,
  WearableGarment,
  WishlistItem,
} from '@/entities';
import {
  mapProduct,
  mapQuestion,
  mapReview,
  mapSavedOutfit,
  mapWearableGarment,
} from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

@Injectable()
export class EngagementService {
  constructor(
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductReview)
    private readonly reviewRepo: Repository<ProductReview>,
    @InjectRepository(ProductQuestion)
    private readonly questionRepo: Repository<ProductQuestion>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(WishlistItem)
    private readonly wishlistRepo: Repository<WishlistItem>,
    @InjectRepository(RecentlyViewedItem)
    private readonly recentRepo: Repository<RecentlyViewedItem>,
    @InjectRepository(WearableGarment)
    private readonly wearableRepo: Repository<WearableGarment>,
    @InjectRepository(SavedTryOnOutfit)
    private readonly outfitRepo: Repository<SavedTryOnOutfit>,
  ) {}

  private async resolveProduct(idOrSlug: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: isUuid(idOrSlug)
        ? [{ id: idOrSlug }]
        : [{ externalId: idOrSlug }, { slug: idOrSlug }],
      relations: ['store', 'store.user'],
    });
    if (!product) throw new NotFoundException(`Product "${idOrSlug}" not found`);
    return product;
  }

  async getProductReviews(productIdOrSlug: string) {
    const product = await this.resolveProduct(productIdOrSlug);
    const reviews = await this.reviewRepo.find({
      where: { product: { id: product.id } },
      order: { createdAt: 'DESC' },
    });
    const count = reviews.length;
    const average =
      count > 0
        ? Number(
            (reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1),
          )
        : 0;
    return {
      data: reviews.map(mapReview),
      summary: { average, count },
    };
  }

  async createReview(
    productIdOrSlug: string,
    user: User,
    payload: { rating: number; title: string; comment: string },
  ) {
    const product = await this.resolveProduct(productIdOrSlug);
    const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));

    // Compute verifiedPurchase strictly on the server from real non-simulated orders
    const verifiedOrderItem = await this.orderItemRepo
      .createQueryBuilder('item')
      .innerJoin('item.vendorOrder', 'vo')
      .innerJoin('vo.customerOrder', 'co')
      .where('item.product_id = :productId', { productId: product.id })
      .andWhere('co.user_id = :userId', { userId: user.id })
      .andWhere('co.is_simulated = false')
      .andWhere('vo.status != :cancelled', {
        cancelled: OrderFulfillmentStatus.CANCELLED,
      })
      .getOne();

    const review = await this.reviewRepo.save(
      this.reviewRepo.create({
        product,
        user,
        authorName: user.displayName ?? `${user.firstName} ${user.lastName}`.trim(),
        rating: clampedRating,
        title: payload.title.trim(),
        comment: payload.comment.trim(),
        verifiedPurchase: Boolean(verifiedOrderItem),
        isSimulatedDemo: false,
      }),
    );

    return { message: 'Review submitted', data: mapReview(review) };
  }

  async getProductQuestions(productIdOrSlug: string) {
    const product = await this.resolveProduct(productIdOrSlug);
    const questions = await this.questionRepo.find({
      where: { product: { id: product.id } },
      order: { createdAt: 'DESC' },
    });
    return { data: questions.map(mapQuestion) };
  }

  async askQuestion(
    productIdOrSlug: string,
    user: User,
    payload: { question: string },
  ) {
    const product = await this.resolveProduct(productIdOrSlug);
    const created = await this.questionRepo.save(
      this.questionRepo.create({
        product,
        user,
        authorName: user.displayName ?? `${user.firstName} ${user.lastName}`.trim(),
        question: payload.question.trim(),
        isSimulatedDemo: false,
      }),
    );
    return { message: 'Question posted', data: mapQuestion(created) };
  }

  async answerQuestion(
    questionId: string,
    user: User,
    payload: { answer: string },
  ) {
    const question = await this.questionRepo.findOne({
      where: isUuid(questionId) ? [{ id: questionId }] : [{ externalId: questionId }],
      relations: ['product', 'product.store', 'product.store.user'],
    });
    if (!question) throw new NotFoundException('Question not found');
    if (question.product?.store?.user?.id !== user.id) {
      throw new ForbiddenException('Only the owning vendor can answer this question');
    }

    question.answer = payload.answer.trim();
    question.answeredBy = question.product.store.name;
    question.answeredByUserId = user.id;
    question.answeredAt = new Date();

    const saved = await this.questionRepo.save(question);
    return { message: 'Answer published', data: mapQuestion(saved) };
  }

  async getWishlist(userId: string) {
    const items = await this.wishlistRepo.find({
      where: { user: { id: userId } },
      relations: ['product', 'product.store', 'product.category', 'product.variants'],
      order: { createdAt: 'DESC' },
    });
    return { data: items.map((i) => mapProduct(i.product)) };
  }

  async addToWishlist(user: User, productIdOrSlug: string) {
    const product = await this.resolveProduct(productIdOrSlug);
    const existing = await this.wishlistRepo.findOne({
      where: { user: { id: user.id }, product: { id: product.id } },
    });
    if (!existing) {
      await this.wishlistRepo.save(this.wishlistRepo.create({ user, product }));
    }
    return { message: 'Added to wishlist' };
  }

  async removeFromWishlist(userId: string, productIdOrSlug: string) {
    const product = await this.resolveProduct(productIdOrSlug);
    await this.wishlistRepo.delete({
      user: { id: userId },
      product: { id: product.id },
    });
    return { message: 'Removed from wishlist' };
  }

  async getRecentlyViewed(userId: string) {
    const items = await this.recentRepo.find({
      where: { user: { id: userId } },
      relations: ['product', 'product.store', 'product.category', 'product.variants'],
      order: { viewedAt: 'DESC' },
      take: 10,
    });
    return { data: items.map((i) => mapProduct(i.product)) };
  }

  async recordRecentlyViewed(user: User, productIdOrSlug: string) {
    const product = await this.resolveProduct(productIdOrSlug);
    const existing = await this.recentRepo.findOne({
      where: { user: { id: user.id }, product: { id: product.id } },
    });
    if (existing) {
      existing.viewedAt = new Date();
      await this.recentRepo.save(existing);
    } else {
      await this.recentRepo.save(this.recentRepo.create({ user, product }));
    }
    return { message: 'Recorded view' };
  }

  async getWearableGarments() {
    const garments = await this.wearableRepo.find({
      relations: ['product', 'store'],
      order: { createdAt: 'ASC' },
    });
    return { data: garments.map(mapWearableGarment) };
  }

  async getSavedOutfits(userId: string) {
    const outfits = await this.outfitRepo.find({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
    return { data: outfits.map(mapSavedOutfit) };
  }

  async saveOutfit(
    user: User,
    payload: {
      name: string;
      wornGarments: Record<string, unknown>;
      shoeSizeSystem?: string;
    },
  ) {
    const saved = await this.outfitRepo.save(
      this.outfitRepo.create({
        user,
        name: payload.name.trim(),
        wornGarments: payload.wornGarments ?? {},
        shoeSizeSystem: payload.shoeSizeSystem ?? 'EU',
      }),
    );
    return { message: 'Outfit saved', data: mapSavedOutfit(saved) };
  }

  async deleteOutfit(userId: string, id: string) {
    const outfit = await this.outfitRepo.findOne({
      where: isUuid(id)
        ? { id, user: { id: userId } }
        : { externalId: id, user: { id: userId } },
    });
    if (!outfit) throw new NotFoundException('Saved outfit not found');
    await this.outfitRepo.remove(outfit);
    return { message: 'Outfit deleted' };
  }
}
