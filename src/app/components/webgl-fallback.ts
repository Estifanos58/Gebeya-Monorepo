import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductCategory } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-webgl-fallback',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="w-full h-full pt-16 overflow-y-auto gebeya-scroll bg-[#f4f1ec] text-[#171513]"
    >
      <div class="max-w-6xl mx-auto px-6 py-10 space-y-10">
        <!-- Editorial Header -->
        <section
          class="rounded-2xl border border-[#171513]/10 bg-[#faf8f5] p-8 flex flex-col md:flex-row md:items-end justify-between gap-6"
        >
          <div class="space-y-2 max-w-2xl">
            <p class="text-xs font-medium text-[#785c2b]">
              2D Showroom Gallery · WebGL Unavailable on This Device
            </p>
            <h1 class="font-display text-4xl sm:text-5xl font-semibold text-[#171513] text-balance">
              Gebeya Curated Atrium
            </h1>
            <p class="text-sm text-[#686259] leading-relaxed">
              Your browser could not initialize hardware-accelerated 3D rendering. Explore all
              four resident vendor houses, inspect finishes, and shop seamlessly in our editorial
              gallery view.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              (click)="selectedCategory.set('All')"
              class="px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              [class.bg-[#171513]]="selectedCategory() === 'All'"
              [class.text-[#faf8f5]]="selectedCategory() === 'All'"
              [class.bg-[#f4f1ec]]="selectedCategory() !== 'All'"
              [class.text-[#686259]]="selectedCategory() !== 'All'"
            >
              All Houses
            </button>
            @for (cat of categories; track cat) {
              <button
                type="button"
                (click)="selectedCategory.set(cat)"
                class="px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                [class.bg-[#171513]]="selectedCategory() === cat"
                [class.text-[#faf8f5]]="selectedCategory() === cat"
                [class.bg-[#f4f1ec]]="selectedCategory() !== cat"
                [class.text-[#686259]]="selectedCategory() !== cat"
              >
                {{ cat }}
              </button>
            }
          </div>
        </section>

        <!-- 3-Column Luxury Product Grid -->
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 pb-12">
          @for (item of products(); track item.id) {
            <article
              class="rounded-xl border border-[#171513]/10 bg-[#faf8f5] overflow-hidden flex flex-col hover:-translate-y-0.5 transition-transform duration-200"
            >
              <button
                type="button"
                (click)="showroom.selectProduct(item.id)"
                class="w-full aspect-[4/3] overflow-hidden cursor-pointer block"
                [style.background-color]="item.fallbackTone"
              >
                <img
                  [src]="item.imageUrl"
                  [alt]="item.name"
                  referrerpolicy="no-referrer"
                  class="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                />
              </button>

              <div class="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p class="text-xs text-[#686259]">
                    {{ vendorName(item.vendorId) }} · {{ item.category }}
                  </p>
                  <h2 class="font-display text-2xl font-semibold text-[#171513] mt-1">
                    {{ item.name }}
                  </h2>
                  <p class="text-xs text-[#686259] mt-1.5 leading-relaxed">
                    {{ item.tagline }}
                  </p>
                </div>

                <div class="flex items-center justify-between pt-3 border-t border-[#171513]/8">
                  <span class="text-base font-semibold tabular-nums text-[#171513]">
                    \${{ item.price }}
                  </span>
                  <button
                    type="button"
                    (click)="showroom.selectProduct(item.id)"
                    class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#171513] text-[#faf8f5] hover:bg-[#b08948] text-xs font-medium transition-colors cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">visibility</mat-icon>
                    <span>Inspect</span>
                  </button>
                </div>
              </div>
            </article>
          }
        </section>
      </div>
    </div>
  `,
})
export class WebglFallback {
  protected readonly showroom = inject(ShowroomStore);
  private readonly catalog = inject(CatalogRepository);

  protected readonly categories = this.catalog.getCategories();
  protected readonly selectedCategory = signal<ProductCategory | 'All'>('All');

  protected readonly products = computed(() => {
    const cat = this.selectedCategory();
    const all = this.catalog.getProducts();
    return cat === 'All' ? all : all.filter((p) => p.category === cat);
  });

  protected vendorName(vendorId: string): string {
    return this.catalog.getVendorById(vendorId).name;
  }
}
