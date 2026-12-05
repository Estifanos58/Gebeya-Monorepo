import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Product } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { MarketplaceEngagementStore } from '../services/marketplace-engagement';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';
import { ProductCard3dPreview } from './product-card-3d-preview';

@Component({
  selector: 'app-product-card',
  imports: [MatIconModule, RouterLink, ProductCard3dPreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="group flex flex-col overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] transition-all duration-300 hover:border-[#B08948]/50 hover:shadow-md"
    >
      <div
        class="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE5DD]"
        [style.backgroundColor]="product().fallbackTone"
      >
        <a
          [routerLink]="primaryRoute()"
          class="block h-full w-full"
          [attr.aria-label]="
            preferTryOnNavigation() && isWearable()
              ? 'Open ' + product().name + ' in Model View Studio'
              : 'Inspect ' + product().name + ' in 3D'
          "
        >
          @if (enable3dPreview() && previewModelUrl()) {
            <app-product-card-3d-preview
              [modelUrl]="previewModelUrl()!"
              [tintHex]="defaultSwatchHex()"
              [targetDimensionsM]="product().targetDimensionsM"
              [fallbackImageUrl]="product().imageUrl"
              [altText]="product().name"
            />
          } @else if (!imgFailed()) {
            <img
              [src]="product().imageUrl"
              [alt]="product().name"
              referrerpolicy="no-referrer"
              loading="lazy"
              (error)="imgFailed.set(true)"
              class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          } @else {
            <div class="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#FAF8F5]">
              <span class="font-display text-xl tracking-[0.06em]">{{ product().name }}</span>
              <span class="mt-1 text-[10px] uppercase tracking-[0.2em] opacity-75">
                {{ vendorName() }}
              </span>
            </div>
          }
        </a>

        <!-- Wishlist & Compare Toggles -->
        <div class="absolute top-2.5 right-2.5 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            (click)="toggleSave($event)"
            class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#171513]/12 bg-[#FAF8F5]/95 text-[#171513] shadow-xs transition-colors hover:border-[#B08948] cursor-pointer"
            [attr.aria-label]="isWishlisted() ? 'Remove from wishlist' : 'Save to wishlist'"
            [attr.aria-pressed]="isWishlisted()"
          >
            <mat-icon
              class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]"
              [class.text-[#B08948]]="isWishlisted()"
              [class.text-[#524C44]]="!isWishlisted()"
            >
              {{ isWishlisted() ? 'favorite' : 'favorite_border' }}
            </mat-icon>
          </button>

          <button
            type="button"
            (click)="toggleCompare($event)"
            data-testid="card-compare-btn"
            class="inline-flex h-8 w-8 items-center justify-center rounded-xl border shadow-xs transition-colors cursor-pointer"
            [class.border-[#B08948]]="isCompared()"
            [class.bg-[#171513]]="isCompared()"
            [class.text-[#E4C992]]="isCompared()"
            [class.border-[#171513]/12]="!isCompared()"
            [class.bg-[#FAF8F5]/95]="!isCompared()"
            [class.text-[#524C44]]="!isCompared()"
            [attr.aria-label]="isCompared() ? 'Remove from comparison' : 'Add to comparison'"
            [attr.aria-pressed]="isCompared()"
            [title]="prefs.t('compareAction')"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
              compare_arrows
            </mat-icon>
          </button>
        </div>
      </div>

      <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <!-- Unboxed subtle metadata line -->
          <div class="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#686259]">
            <a
              [routerLink]="['/stores', vendorSlug()]"
              class="truncate hover:text-[#B08948] transition-colors"
            >
              {{ vendorName() }}
            </a>
            <span class="shrink-0 text-[#B08948]">
              {{ categoryShortLabel() }}@if (isWearable()) { · Model View } @else if (product().modelUrl) { · 3D }
            </span>
          </div>

          <a
            [routerLink]="primaryRoute()"
            class="mt-1.5 block font-display text-xl font-medium leading-snug text-[#171513] group-hover:text-[#947034] transition-colors"
          >
            {{ product().name }}
          </a>

          <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-[#686259]">
            {{ product().tagline }}
          </p>

          @if (enable3dPreview() && isIllustrativePreview()) {
            <p class="mt-2 text-[10px] leading-snug text-[#7A7268]">
              {{ prefs.t('illustrativePreviewNotice') }}
            </p>
          }
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#171513]/8 pt-3.5">
          <div class="flex items-baseline gap-2">
            <span class="tabular-nums text-sm font-semibold text-[#171513]">
              {{ prefs.formatPrice(product().price) }}
            </span>
            <span class="text-[11px] text-[#686259]">
              {{ product().variants.length }} {{ prefs.t('finishes') }}
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            @if (isWearable()) {
              <a
                [routerLink]="['/try-on', product().slug]"
                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
                [attr.aria-label]="'View ' + product().name + ' 3D model in Model View Studio'"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">view_in_ar</mat-icon>
                <span>{{ prefs.t('tryOnAction') }}</span>
              </a>
              <a
                [routerLink]="['/products', product().slug]"
                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#171513] hover:border-[#B08948] hover:text-[#947034] transition-colors"
                [attr.aria-label]="'Inspect ' + product().name + ' standalone 3D model'"
              >
                <span>{{ prefs.t('inspectAction') }}</span>
              </a>
            } @else {
              @if (allowQuickInspect()) {
                <button
                  type="button"
                  (click)="quickInspect.emit(product().id)"
                  class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#171513] hover:border-[#B08948] hover:text-[#947034] transition-colors cursor-pointer"
                  aria-label="Quick preview product"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">visibility</mat-icon>
                  <span>{{ prefs.t('previewAction') }}</span>
                </button>
              }
              <a
                [routerLink]="['/products', product().slug]"
                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
              >
                <span>{{ prefs.t('inspectAction') }}</span>
              </a>
            }
          </div>
        </div>
      </div>
    </article>
  `,
})
export class ProductCard {
  private readonly catalog = inject(CatalogRepository);
  private readonly activity = inject(UserActivityStore);
  private readonly engagement = inject(MarketplaceEngagementStore);
  private readonly showroom = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);

  readonly product = input.required<Product>();
  readonly allowQuickInspect = input<boolean>(false);
  /** Enables live auto-rotating 3D GLB previews (used on Fashion & Footwear category pages) */
  readonly enable3dPreview = input<boolean>(false);
  /** Routes card clicks on supported wearable items straight into Virtual Fashion Studio */
  readonly preferTryOnNavigation = input<boolean>(false);
  readonly quickInspect = output<string>();

  protected readonly imgFailed = signal(false);

  protected readonly vendor = computed(() =>
    this.catalog.getVendorById(this.product().vendorId),
  );

  protected readonly vendorName = computed(() => this.vendor()?.name ?? 'Gebeya House');
  protected readonly vendorSlug = computed(() => this.vendor()?.slug ?? '');
  protected readonly isWishlisted = computed(() =>
    this.activity.wishlistIds().includes(this.product().id),
  );
  protected readonly isCompared = computed(() =>
    this.engagement.isComparing(this.product().id),
  );
  protected readonly isWearable = computed(() => {
    const p = this.product();
    return Boolean(
      p.wearableModelUrl || p.displayModelUrl || p.modelUrl || p.proceduralStudioModel,
    );
  });
  protected readonly previewModelUrl = computed(() => {
    const p = this.product();
    return p.lodDisplayModelUrl || p.lodModelUrl || p.displayModelUrl || p.modelUrl || null;
  });
  protected readonly isIllustrativePreview = computed(
    () => this.product().modelRepresentation !== 'exact',
  );
  protected readonly defaultSwatchHex = computed(
    () => this.product().variants[0]?.swatchHex ?? '#D8CFC2',
  );
  protected readonly primaryRoute = computed(() =>
    this.preferTryOnNavigation() && this.isWearable()
      ? ['/try-on', this.product().slug]
      : ['/products', this.product().slug],
  );

  protected readonly categoryShortLabel = computed(() => {
    const cat = this.catalog.getCategoryBySlug(this.product().categorySlug);
    return cat?.shortLabel ?? this.product().categorySlug;
  });

  protected async toggleSave(event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    const res = await this.activity.toggleWishlistAsync(this.product().id);
    if (!res.ok) {
      this.showroom.showToast(res.error ?? 'Could not update wishlist.');
      return;
    }
    this.showroom.showToast(
      res.added ? `Saved ${this.product().name} to wishlist` : `Removed from wishlist`,
    );
  }

  protected toggleCompare(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const res = this.engagement.toggleCompare(this.product().id);
    if (res.limitReached) {
      this.showroom.showToast('You can compare up to 4 pieces at once.');
      return;
    }
    this.showroom.showToast(
      res.added
        ? `Added ${this.product().name} to comparison`
        : `Removed ${this.product().name} from comparison`,
    );
  }
}
