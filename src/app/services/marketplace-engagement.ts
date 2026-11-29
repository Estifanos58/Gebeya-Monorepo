import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { Product } from '../models/marketplace';
import { AuthStore } from './auth-store';
import { CatalogRepository } from './catalog';
import { ApiClientService } from './api-client.service';
import { MARKETPLACE_API_CONFIG } from './marketplace-api';
import {
  ApiEnvelope,
  QuestionsResponse,
  ReviewsResponse,
} from '../models/api-contracts';

const COMPARE_STORAGE_PREFIX = 'gebeya3d_compare_v1';
const REVIEWS_STORAGE_KEY = 'gebeya3d_reviews_v1';
const QA_STORAGE_KEY = 'gebeya3d_qa_v1';
const MAX_COMPARE_ITEMS = 4;

export interface ProductReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
  isSimulatedDemo: boolean;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  authorName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt: string;
  isSimulatedDemo: boolean;
}

export interface EngagementApiGateway {
  readonly isRemote: boolean;
  getSeededReviews(): ProductReview[];
  getSeededQuestions(): ProductQuestion[];
}

const SEEDED_REVIEWS: ProductReview[] = [
  {
    id: 'rev-seed-1',
    productId: 'prod-shemma-coat',
    authorName: 'Hanna Girma',
    rating: 5,
    title: 'Architectural drape and crisp highland cotton hand-feel',
    comment:
      'The unlined shoulder falls smoothly over knitwear and the woven border detailing matches the close-up studio finish closely.',
    createdAt: 'Mar 18, 2026',
    verifiedPurchase: true,
    isSimulatedDemo: true,
  },
  {
    id: 'rev-seed-2',
    productId: 'prod-shemma-coat',
    authorName: 'Yonas Tadesse',
    rating: 5,
    title: 'True to size chart measurements',
    comment:
      'Followed the chest and length measurements in the chart and selected L for layering. Arrived neatly pressed in a cloth garment bag.',
    createdAt: 'Apr 02, 2026',
    verifiedPurchase: true,
    isSimulatedDemo: true,
  },
  {
    id: 'rev-seed-3',
    productId: 'prod-chelsea-boot',
    authorName: 'Bereket Alemayehu',
    rating: 5,
    title: 'Supple full-grain leather out of the box',
    comment:
      'Minimal break-in required. The stacked sole feels substantial on Addis cobblestones and the cognac patina warms nicely.',
    createdAt: 'Mar 29, 2026',
    verifiedPurchase: true,
    isSimulatedDemo: true,
  },
  {
    id: 'rev-seed-4',
    productId: 'prod-rift-vessel',
    authorName: 'Meron Kebede',
    rating: 5,
    title: 'Sculptural centerpiece with raw mineral texture',
    comment:
      'Inspecting the 3D proportions beforehand helped us plan the plinth placement. Hand-thrown ridges catch morning light beautifully.',
    createdAt: 'Apr 06, 2026',
    verifiedPurchase: true,
    isSimulatedDemo: true,
  },
];

const SEEDED_QUESTIONS: ProductQuestion[] = [
  {
    id: 'qa-seed-1',
    productId: 'prod-shemma-coat',
    authorName: 'Rahel M.',
    question: 'Is the hand-loomed cotton mid-weight enough for Addis Ababa evenings?',
    answer:
      'Yes — we weave this coat at 340 gsm highland cotton, structured enough for crisp evening temperatures while breathable indoors.',
    answeredBy: 'Addis Atelier',
    createdAt: 'Mar 24, 2026',
    isSimulatedDemo: true,
  },
  {
    id: 'qa-seed-2',
    productId: 'prod-chelsea-boot',
    authorName: 'Daniel S.',
    question: 'Should I choose Standard (D) or Wide (EE) if I wear thick wool socks?',
    answer:
      'Our Standard (D) last runs true to EU sizing; if you prefer heavier socks or have a wider forefoot, we recommend Wide (EE).',
    answeredBy: 'Zema Footwear',
    createdAt: 'Apr 01, 2026',
    isSimulatedDemo: true,
  },
];

@Injectable({ providedIn: 'root' })
export class LocalMockEngagementGateway implements EngagementApiGateway {
  readonly isRemote = false;

  getSeededReviews(): ProductReview[] {
    return SEEDED_REVIEWS.map((r) => ({ ...r }));
  }

  getSeededQuestions(): ProductQuestion[] {
    return SEEDED_QUESTIONS.map((q) => ({ ...q }));
  }
}

export const ENGAGEMENT_API = new InjectionToken<EngagementApiGateway>('ENGAGEMENT_API', {
  providedIn: 'root',
  factory: () => inject(LocalMockEngagementGateway),
});

/**
 * Manages product comparison lists (account-scoped) as well as product reviews and Q&A
 * with clear separation between simulated seeded entries and live user submissions.
 */
@Injectable({ providedIn: 'root' })
export class MarketplaceEngagementStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);
  private readonly auth = inject(AuthStore);
  private readonly api = inject(ENGAGEMENT_API);
  private readonly apiClient = inject(ApiClientService);
  private readonly apiConfig = inject(MARKETPLACE_API_CONFIG);

  readonly compareIds = signal<string[]>([]);
  readonly reviews = signal<ProductReview[]>(this.api.getSeededReviews());
  readonly questions = signal<ProductQuestion[]>(this.api.getSeededQuestions());

  readonly compareProducts = computed<Product[]>(() => {
    this.catalog.version();
    const list: Product[] = [];
    for (const id of this.compareIds()) {
      const product = this.catalog.getProductById(id);
      if (product) list.push(product);
    }
    return list;
  });

  readonly compareCount = computed<number>(() => this.compareProducts().length);
  readonly maxCompareItems = MAX_COMPARE_ITEMS;

  constructor() {
    this.hydrateReviewsAndQa();

    effect(() => {
      const accountScope = this.auth.currentUser()?.id ?? 'guest';
      this.hydrateCompareForScope(accountScope);
    });
  }

  isComparing(productId: string): boolean {
    return this.compareIds().includes(productId);
  }

  toggleCompare(productId: string): { added: boolean; limitReached?: boolean } {
    if (!this.catalog.getProductById(productId)) {
      return { added: false };
    }

    const current = this.compareIds();
    if (current.includes(productId)) {
      this.compareIds.set(current.filter((id) => id !== productId));
      this.persistCompare();
      return { added: false };
    }

    if (current.length >= MAX_COMPARE_ITEMS) {
      return { added: false, limitReached: true };
    }

    this.compareIds.set([...current, productId]);
    this.persistCompare();
    return { added: true };
  }

  removeFromCompare(productId: string): void {
    this.compareIds.update((ids) => ids.filter((id) => id !== productId));
    this.persistCompare();
  }

  clearCompare(): void {
    this.compareIds.set([]);
    this.persistCompare();
  }

  async loadProductEngagement(productId: string): Promise<void> {
    if (!this.apiClient.canUseRemoteApi) return;
    try {
      const [revRes, qaRes] = await Promise.all([
        this.apiClient.get<ReviewsResponse>(
          `/engagement/products/${encodeURIComponent(productId)}/reviews`,
        ),
        this.apiClient.get<QuestionsResponse>(
          `/engagement/products/${encodeURIComponent(productId)}/questions`,
        ),
      ]);
      if (Array.isArray(revRes?.data)) {
        this.reviews.update((list) => [
          ...revRes.data,
          ...list.filter((r) => r.productId !== productId),
        ]);
      }
      if (Array.isArray(qaRes?.data)) {
        this.questions.update((list) => [
          ...qaRes.data,
          ...list.filter((q) => q.productId !== productId),
        ]);
      }
    } catch {
      // Fallback to local seeded engagement
    }
  }

  getReviewsForProduct(productId: string): ProductReview[] {
    return this.reviews().filter((r) => r.productId === productId);
  }

  getAverageRating(productId: string): { average: number; count: number } {
    const items = this.getReviewsForProduct(productId);
    if (items.length === 0) return { average: 0, count: 0 };
    const total = items.reduce((sum, r) => sum + r.rating, 0);
    return {
      average: Number((total / items.length).toFixed(1)),
      count: items.length,
    };
  }

  async addReviewAsync(payload: {
    productId: string;
    authorName: string;
    rating: number;
    title: string;
    comment: string;
  }): Promise<ProductReview> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.addReview(payload);
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to publish a review.');
    }
    const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
    const res = await this.apiClient.post<ApiEnvelope<ProductReview>>(
      `/engagement/products/${encodeURIComponent(payload.productId)}/reviews`,
      {
        rating: clampedRating,
        title: payload.title.trim(),
        comment: payload.comment.trim(),
      },
    );
    if (res?.data) {
      this.reviews.update((list) => [
        res.data,
        ...list.filter((r) => r.id !== res.data.id),
      ]);
      this.persistReviews();
      return res.data;
    }
    throw new Error('Failed to publish review');
  }

  addReview(payload: {
    productId: string;
    authorName: string;
    rating: number;
    title: string;
    comment: string;
  }): ProductReview {
    const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
    const entry: ProductReview = {
      id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      productId: payload.productId,
      authorName: payload.authorName.trim() || 'Gebeya Shopper',
      rating: clampedRating,
      title: payload.title.trim(),
      comment: payload.comment.trim(),
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      verifiedPurchase: Boolean(this.auth.currentUser()),
      isSimulatedDemo: false,
    };
    this.reviews.update((list) => [entry, ...list]);
    this.persistReviews();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post<ApiEnvelope<ProductReview>>(
          `/engagement/products/${encodeURIComponent(payload.productId)}/reviews`,
          {
            rating: clampedRating,
            title: payload.title.trim(),
            comment: payload.comment.trim(),
          },
        )
        .then((res) => {
          if (res?.data) {
            this.reviews.update((list) => [
              res.data,
              ...list.filter((r) => r.id !== entry.id && r.id !== res.data.id),
            ]);
          }
        })
        .catch(() => undefined);
    }
    return entry;
  }

  getQuestionsForProduct(productId: string): ProductQuestion[] {
    return this.questions().filter((q) => q.productId === productId);
  }

  async addQuestionAsync(payload: {
    productId: string;
    authorName: string;
    question: string;
  }): Promise<ProductQuestion> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.addQuestion(payload);
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to submit a question.');
    }
    const res = await this.apiClient.post<ApiEnvelope<ProductQuestion>>(
      `/engagement/products/${encodeURIComponent(payload.productId)}/questions`,
      { question: payload.question.trim() },
    );
    if (res?.data) {
      this.questions.update((list) => [
        res.data,
        ...list.filter((q) => q.id !== res.data.id),
      ]);
      this.persistQuestions();
      return res.data;
    }
    throw new Error('Failed to submit question');
  }

  addQuestion(payload: {
    productId: string;
    authorName: string;
    question: string;
  }): ProductQuestion {
    const entry: ProductQuestion = {
      id: `qa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      productId: payload.productId,
      authorName: payload.authorName.trim() || 'Gebeya Visitor',
      question: payload.question.trim(),
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      isSimulatedDemo: false,
    };
    this.questions.update((list) => [entry, ...list]);
    this.persistQuestions();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post<ApiEnvelope<ProductQuestion>>(
          `/engagement/products/${encodeURIComponent(payload.productId)}/questions`,
          { question: payload.question.trim() },
        )
        .then((res) => {
          if (res?.data) {
            this.questions.update((list) => [
              res.data,
              ...list.filter((q) => q.id !== entry.id && q.id !== res.data.id),
            ]);
          }
        })
        .catch(() => undefined);
    }
    return entry;
  }

  async answerQuestionAsync(
    questionId: string,
    answer: string,
    answeredBy: string,
  ): Promise<void> {
    const trimmed = answer.trim();
    if (!trimmed) return;
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      this.answerQuestion(questionId, trimmed, answeredBy);
      return;
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in as the owning vendor to answer questions.');
    }
    const res = await this.apiClient.post<ApiEnvelope<ProductQuestion>>(
      `/engagement/questions/${encodeURIComponent(questionId)}/answer`,
      { answer: trimmed },
    );
    if (res?.data) {
      this.questions.update((list) =>
        list.map((q) => (q.id === questionId ? res.data : q)),
      );
      this.persistQuestions();
    }
  }

  answerQuestion(questionId: string, answer: string, answeredBy: string): void {
    const trimmed = answer.trim();
    if (!trimmed) return;
    this.questions.update((list) =>
      list.map((q) =>
        q.id === questionId ? { ...q, answer: trimmed, answeredBy: answeredBy.trim() } : q,
      ),
    );
    this.persistQuestions();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post(`/engagement/questions/${encodeURIComponent(questionId)}/answer`, {
          answer: trimmed,
        })
        .catch(() => undefined);
    }
  }

  private storageKeyForCompare(scope: string): string {
    return `${COMPARE_STORAGE_PREFIX}::${scope}`;
  }

  private hydrateCompareForScope(scope: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(this.storageKeyForCompare(scope));
      if (!raw) {
        this.compareIds.set([]);
        return;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        this.compareIds.set(
          parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_COMPARE_ITEMS),
        );
      } else {
        this.compareIds.set([]);
      }
    } catch {
      this.compareIds.set([]);
    }
  }

  private persistCompare(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const scope = this.auth.currentUser()?.id ?? 'guest';
    try {
      window.localStorage.setItem(
        this.storageKeyForCompare(scope),
        JSON.stringify(this.compareIds()),
      );
    } catch {
      // Ignore quota errors
    }
  }

  private hydrateReviewsAndQa(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const rawReviews = window.localStorage.getItem(REVIEWS_STORAGE_KEY);
      if (rawReviews) {
        const parsed = JSON.parse(rawReviews) as ProductReview[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.reviews.set(parsed);
        }
      }
      const rawQa = window.localStorage.getItem(QA_STORAGE_KEY);
      if (rawQa) {
        const parsed = JSON.parse(rawQa) as ProductQuestion[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.questions.set(parsed);
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private persistReviews(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(this.reviews()));
    } catch {
      // Ignore quota errors
    }
  }

  private persistQuestions(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(QA_STORAGE_KEY, JSON.stringify(this.questions()));
    } catch {
      // Ignore quota errors
    }
  }
}
