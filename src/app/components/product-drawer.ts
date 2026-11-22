import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-product-drawer',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (product(); as item) {
      <aside
        aria-label="Product details"
        class="fixed top-16 right-0 bottom-0 z-30 w-full sm:w-[440px] max-w-[100vw] bg-[#faf8f5] border-l border-[#171513]/10 shadow-md flex flex-col"
      >
        <!-- Drawer Header -->
        <div
          class="px-6 py-4 border-b border-[#171513]/10 flex items-center justify-between gap-4 shrink-0"
        >
          <div class="text-xs text-[#686259] flex items-center gap-2 min-w-0 truncate">
            <span class="font-medium text-[#171513] truncate">{{ vendor().name }}</span>
            <span aria-hidden="true">·</span>
            <span class="truncate">{{ item.category }}</span>
          </div>
          <button
            type="button"
            (click)="close()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#171513] hover:bg-[#171513]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Close product panel and return to showroom"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
            <span>Return</span>
          </button>
        </div>

        <!-- Scrollable Product Content -->
        <div class="flex-1 overflow-y-auto gebeya-scroll px-6 py-5 space-y-6">
          <!-- Studio Product Photography with Resilient Fallback -->
          <div
            class="relative w-full aspect-[4/3] rounded-xl overflow-hidden border border-[#171513]/8"
            [style.background-color]="item.fallbackTone"
          >
            @if (!imageFailed()) {
              <img
                [src]="item.imageUrl"
                [alt]="item.name + ' by ' + vendor().name"
                referrerpolicy="no-referrer"
                (error)="onImageError()"
                class="w-full h-full object-cover"
              />
            } @else {
              <div
                class="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#ede7dc] to-[#dcd3c4]"
              >
                <mat-icon class="!text-[36px] !w-[36px] !h-[36px] text-[#947034] mb-2">
                  deployed_code
                </mat-icon>
                <p class="font-display text-xl text-[#171513]">{{ item.name }}</p>
                <p class="text-xs text-[#686259] mt-1">{{ vendor().name }}</p>
              </div>
            }
          </div>

          <!-- Title, Price & Zero-Pill Metadata -->
          <div>
            <div class="flex items-start justify-between gap-4">
              <h2 class="font-display text-3xl font-semibold leading-tight text-[#171513] text-balance">
                {{ item.name }}
              </h2>
              <p class="text-xl font-semibold text-[#171513] tabular-nums shrink-0 pt-1">
                \${{ activePrice() }}
              </p>
            </div>
            <p class="text-xs text-[#686259] mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{{ vendor().origin }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ item.editionNote }}</span>
              <span aria-hidden="true">·</span>
              <span class="text-[#785c2b] font-medium">
                {{ activeVariant().inStock ? 'Available in Showroom' : 'Made to Order' }}
              </span>
            </p>
            <p class="text-sm text-[#433e38] leading-relaxed mt-3">
              {{ item.description }}
            </p>
          </div>

          <hr class="border-[#171513]/8" />

          <!-- Interactive Colorway / Finish Selector (Live 3D Material Tinting) -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-[#171513]">Finish / Colorway</span>
              <span class="text-[#686259]">{{ activeVariant().name }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2.5">
              @for (variant of item.variants; track variant.id) {
                <button
                  type="button"
                  (click)="selectVariant(item.id, variant.id)"
                  class="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  [class.border-[#171513]]="activeVariant().id === variant.id"
                  [class.bg-[#171513]]="activeVariant().id === variant.id"
                  [class.text-[#faf8f5]]="activeVariant().id === variant.id"
                  [class.border-[#171513]/15]="activeVariant().id !== variant.id"
                  [class.bg-white]="activeVariant().id !== variant.id"
                  [class.text-[#171513]]="activeVariant().id !== variant.id"
                  [class.hover:border-[#b08948]]="activeVariant().id !== variant.id"
                >
                  <span
                    class="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                    [style.background-color]="variant.swatchHex"
                    aria-hidden="true"
                  ></span>
                  <span>{{ variant.name }}</span>
                </button>
              }
            </div>
          </div>

          <!-- Size Selector -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-[#171513]">Size</span>
              <span class="text-[#686259]">{{ selectedSize() }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              @for (size of item.sizes; track size) {
                <button
                  type="button"
                  (click)="selectedSize.set(size)"
                  class="min-w-[48px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  [class.border-[#171513]]="selectedSize() === size"
                  [class.bg-[#171513]]="selectedSize() === size"
                  [class.text-[#faf8f5]]="selectedSize() === size"
                  [class.border-[#171513]/15]="selectedSize() !== size"
                  [class.bg-white]="selectedSize() !== size"
                  [class.text-[#171513]]="selectedSize() !== size"
                  [class.hover:border-[#b08948]]="selectedSize() !== size"
                >
                  {{ size }}
                </button>
              }
            </div>
          </div>

          <!-- Craftsmanship & Vendor Notes -->
          <div class="space-y-3 pt-2 border-t border-[#171513]/8 text-xs text-[#4f4942]">
            <div>
              <p class="font-semibold text-[#171513] mb-0.5">Materials & Construction</p>
              <p class="leading-relaxed">{{ item.materials }}</p>
            </div>
            <div>
              <p class="font-semibold text-[#171513] mb-0.5">Measurements</p>
              <p class="leading-relaxed">{{ item.dimensions }}</p>
            </div>
            <div>
              <p class="font-semibold text-[#171513] mb-0.5">
                About {{ vendor().name }} (Est. {{ vendor().founded }})
              </p>
              <p class="leading-relaxed">{{ vendor().bio }}</p>
            </div>
          </div>
        </div>

        <!-- Sticky Contiguous Purchase Module -->
        <div
          class="px-6 py-4 border-t border-[#171513]/10 bg-[#f4f1ec] shrink-0 space-y-3"
        >
          <div class="flex items-center gap-3">
            <!-- Quantity Stepper -->
            <div
              class="inline-flex items-center rounded-lg border border-[#171513]/15 bg-[#faf8f5] shrink-0"
            >
              <button
                type="button"
                (click)="adjustQuantity(-1)"
                class="w-10 h-11 flex items-center justify-center text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
                aria-label="Decrease quantity"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">remove</mat-icon>
              </button>
              <span
                class="w-8 text-center text-sm font-semibold tabular-nums text-[#171513]"
              >
                {{ quantity() }}
              </span>
              <button
                type="button"
                (click)="adjustQuantity(1)"
                class="w-10 h-11 flex items-center justify-center text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
                aria-label="Increase quantity"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add</mat-icon>
              </button>
            </div>

            <!-- Primary Add-to-Bag CTA -->
            <button
              type="button"
              (click)="addToBag()"
              class="flex-1 h-11 px-5 rounded-lg bg-[#b08948] hover:bg-[#947034] text-[#faf8f5] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">add_shopping_cart</mat-icon>
              <span>Add to Bag · \${{ activePrice() * quantity() }}</span>
            </button>
          </div>
        </div>
      </aside>
    }
  `,
})
export class ProductDrawer {
  protected readonly showroom = inject(ShowroomStore);
  private readonly cart = inject(CartStore);
  private readonly catalog = inject(CatalogRepository);

  protected readonly product = this.showroom.selectedProduct;
  protected readonly selectedSize = signal<string>('');
  protected readonly quantity = signal<number>(1);
  protected readonly imageFailed = signal<boolean>(false);

  protected readonly vendor = computed(() => {
    const p = this.product();
    return this.catalog.getVendorById(p?.vendorId ?? '');
  });

  protected readonly activeVariant = computed(() => {
    const p = this.product();
    if (!p) {
      return {
        id: '',
        name: '',
        swatchHex: '#eae3d4',
        threeTintHex: '#eae3d4',
        priceDelta: 0,
        inStock: true,
      };
    }
    const chosenId = this.showroom.selectedVariantByProduct()[p.id];
    return p.variants.find((v) => v.id === chosenId) ?? p.variants[0];
  });

  protected readonly activePrice = computed(() => {
    const p = this.product();
    if (!p) return 0;
    return p.price + this.activeVariant().priceDelta;
  });

  constructor() {
    effect(() => {
      const p = this.product();
      if (p) {
        this.selectedSize.set(p.sizes[0] ?? 'Standard');
        this.quantity.set(1);
        this.imageFailed.set(false);
      }
    });
  }

  protected selectVariant(productId: string, variantId: string): void {
    this.showroom.setProductVariant(productId, variantId);
  }

  protected adjustQuantity(delta: number): void {
    this.quantity.update((q) => Math.max(1, Math.min(10, q + delta)));
  }

  protected addToBag(): void {
    const p = this.product();
    if (!p) return;
    const variant = this.activeVariant();
    const size = this.selectedSize() || p.sizes[0] || 'Standard';
    this.cart.addItem(p.id, variant.id, size, this.quantity());
    this.showroom.showToast(`Added ${p.name} (${variant.name}) to your bag`);
  }

  protected onImageError(): void {
    this.imageFailed.set(true);
  }

  protected close(): void {
    this.showroom.closeProductDetail();
  }
}
