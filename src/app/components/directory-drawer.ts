import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ProductCategory } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-directory-drawer',
  imports: [MatIconModule, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showroom.directoryOpen()) {
      <div
        (click)="showroom.closeDirectory()"
        class="fixed inset-0 top-16 z-30 bg-[#171513]/30"
        aria-hidden="true"
      ></div>

      <aside
        aria-label="Showroom directory"
        class="fixed top-16 left-0 bottom-0 z-40 w-full sm:w-[420px] max-w-[100vw] bg-[#faf8f5] border-r border-[#171513]/10 shadow-md flex flex-col"
      >
        <!-- Header -->
        <div
          class="px-6 py-4 border-b border-[#171513]/10 flex items-center justify-between gap-4 shrink-0"
        >
          <div>
            <h2 class="font-display text-2xl font-semibold text-[#171513]">
              Showroom Directory
            </h2>
            <p class="text-xs text-[#686259]">
              4 Curated Houses · {{ filteredProducts().length }} Displayed Pieces
            </p>
          </div>
          <button
            type="button"
            (click)="showroom.closeDirectory()"
            class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
            aria-label="Close showroom directory"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
            <span>Close</span>
          </button>
        </div>

        <!-- Search & Interactive Category Filters -->
        <div class="px-6 py-4 border-b border-[#171513]/10 space-y-3 shrink-0 bg-[#f4f1ec]">
          <div class="relative">
            <mat-icon
              class="!text-[18px] !w-[18px] !h-[18px] text-[#686259] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            >
              search
            </mat-icon>
            <input
              type="text"
              [formControl]="searchControl"
              (input)="onSearchInput()"
              placeholder="Search piece, vendor, or material..."
              aria-label="Search showroom catalog"
              class="w-full h-10 pl-9 pr-3 rounded-lg bg-[#faf8f5] border border-[#171513]/15 text-sm text-[#171513] placeholder:text-[#867f75]"
            />
          </div>

          <div class="flex items-center gap-1.5 overflow-x-auto gebeya-scroll pb-0.5">
            <button
              type="button"
              (click)="activeCategory.set('All')"
              class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              [class.bg-[#171513]]="activeCategory() === 'All'"
              [class.text-[#faf8f5]]="activeCategory() === 'All'"
              [class.bg-white]="activeCategory() !== 'All'"
              [class.text-[#686259]]="activeCategory() !== 'All'"
              [class.hover:text-[#171513]]="activeCategory() !== 'All'"
            >
              All
            </button>
            @for (cat of categories; track cat) {
              <button
                type="button"
                (click)="activeCategory.set(cat)"
                class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                [class.bg-[#171513]]="activeCategory() === cat"
                [class.text-[#faf8f5]]="activeCategory() === cat"
                [class.bg-white]="activeCategory() !== cat"
                [class.text-[#686259]]="activeCategory() !== cat"
                [class.hover:text-[#171513]]="activeCategory() !== cat"
              >
                {{ cat }}
              </button>
            }
          </div>
        </div>

        <!-- Product List -->
        <div class="flex-1 overflow-y-auto gebeya-scroll px-6 py-4 space-y-3">
          @if (filteredProducts().length === 0) {
            <div class="py-12 text-center space-y-2">
              <p class="font-display text-xl text-[#171513]">No matching pieces</p>
              <p class="text-xs text-[#686259]">
                Try clearing your filter or searching another craft category.
              </p>
            </div>
          } @else {
            @for (item of filteredProducts(); track item.id) {
              <button
                type="button"
                (click)="focusInShowroom(item.id)"
                class="w-full text-left p-3 rounded-xl border border-[#171513]/10 bg-white hover:border-[#b08948] transition-all flex items-center gap-3.5 cursor-pointer group"
              >
                <div
                  class="w-20 h-16 rounded-lg overflow-hidden shrink-0 border border-[#171513]/8"
                  [style.background-color]="item.fallbackTone"
                >
                  <img
                    [src]="item.imageUrl"
                    [alt]="item.name"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-[11px] text-[#686259] truncate">
                    {{ vendorName(item.vendorId) }} · {{ item.category }}
                  </p>
                  <p class="text-sm font-semibold text-[#171513] truncate mt-0.5">
                    {{ item.name }}
                  </p>
                  <p class="text-xs font-semibold text-[#947034] tabular-nums mt-1">
                    \${{ item.price }}
                  </p>
                </div>
                <mat-icon
                  class="!text-[18px] !w-[18px] !h-[18px] text-[#a69f95] group-hover:text-[#171513] shrink-0"
                >
                  arrow_forward
                </mat-icon>
              </button>
            }
          }
        </div>
      </aside>
    }
  `,
})
export class DirectoryDrawer {
  protected readonly showroom = inject(ShowroomStore);
  private readonly catalog = inject(CatalogRepository);

  protected readonly searchControl = new FormControl('', { nonNullable: true });
  protected readonly searchQuery = signal<string>('');
  protected readonly activeCategory = signal<ProductCategory | 'All'>('All');
  protected readonly categories = this.catalog.getCategories();

  protected readonly filteredProducts = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const category = this.activeCategory();
    return this.catalog.getProducts().filter((product) => {
      if (category !== 'All' && product.category !== category) {
        return false;
      }
      if (!query) return true;
      const vendor = this.catalog.getVendorById(product.vendorId);
      return (
        product.name.toLowerCase().includes(query) ||
        product.materials.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query) ||
        vendor.name.toLowerCase().includes(query)
      );
    });
  });

  protected onSearchInput(): void {
    this.searchQuery.set(this.searchControl.value);
  }

  protected vendorName(vendorId: string): string {
    return this.catalog.getVendorById(vendorId).name;
  }

  protected focusInShowroom(productId: string): void {
    this.showroom.selectProduct(productId);
  }
}
