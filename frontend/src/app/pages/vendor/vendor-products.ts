import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Product } from '../../models/marketplace';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { ShowroomStore } from '../../services/showroom-store';

type StatusFilter = 'all' | 'published' | 'draft' | 'archived';

@Component({
  selector: 'app-vendor-products',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-products-page" class="space-y-6">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Catalog Studio
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Products &amp; Editions
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Create, edit, duplicate, publish, or archive pieces. Published listings sync live to the public marketplace.
          </p>
        </div>

        <a
          routerLink="/vendor/dashboard/products/new"
          data-testid="vendor-add-product-btn"
          class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26]"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">add</mat-icon>
          <span>Create Product</span>
        </a>
      </header>

      <!-- SEARCH & FILTER TOOLBAR -->
      <section class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-4">
        <div class="relative flex-1 min-w-[220px] max-w-md">
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#686259]">
            search
          </mat-icon>
          <input
            type="search"
            [formControl]="searchControl"
            (input)="searchQuery.set(searchControl.value)"
            placeholder="Search by title, material, or SKU..."
            data-testid="vendor-products-search"
            class="h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] pl-9 pr-3 text-xs text-[#171513]"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <!-- Status filter tabs -->
          <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-xs">
            @for (st of statusOptions; track st) {
              <button
                type="button"
                (click)="statusFilter.set(st)"
                class="rounded-lg px-3 py-1.5 font-medium capitalize transition-colors cursor-pointer"
                [class.bg-[#171513]]="statusFilter() === st"
                [class.text-[#FAF8F5]]="statusFilter() === st"
                [class.text-[#686259]]="statusFilter() !== st"
              >
                {{ st }}
              </button>
            }
          </div>

          <select
            aria-label="Filter by category"
            (change)="categoryFilter.set($any($event.target).value)"
            class="h-9 rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs text-[#171513]"
          >
            <option value="all">All Categories</option>
            @for (cat of categories; track cat.slug) {
              <option [value]="cat.slug">{{ cat.name }}</option>
            }
          </select>
        </div>
      </section>

      <!-- PRODUCT LIST -->
      @if (filteredProducts().length === 0) {
        <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-12 text-center">
          <mat-icon class="!text-[36px] !w-[36px] !h-[36px] !leading-[36px] text-[#B08948]">inventory_2</mat-icon>
          <p class="mt-3 font-display text-2xl text-[#171513]">No matching products</p>
          <p class="mt-1 text-xs text-[#686259]">
            Adjust your filters or create a new listing to showcase in the marketplace and 3D viewer.
          </p>
          <a
            routerLink="/vendor/dashboard/products/new"
            class="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">add</mat-icon>
            <span>Add Product</span>
          </a>
        </div>
      } @else {
        <div class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[760px] text-left text-xs">
              <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                <tr>
                  <th class="px-5 py-3.5">Product</th>
                  <th class="px-4 py-3.5">Status</th>
                  <th class="px-4 py-3.5 text-right">Price</th>
                  <th class="px-4 py-3.5 text-right">Variants / Stock</th>
                  <th class="px-4 py-3.5">3D Asset</th>
                  <th class="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#171513]/8">
                @for (product of filteredProducts(); track product.id) {
                  <tr [attr.data-testid]="'vendor-product-row-' + product.slug" class="hover:bg-[#F4F1EC]/60 transition-colors">
                    <td class="px-5 py-4">
                      <div class="flex items-center gap-3.5">
                        <img
                          [src]="product.imageUrl"
                          [alt]="product.name"
                          referrerpolicy="no-referrer"
                          class="h-14 w-12 rounded-xl object-cover bg-[#EFEAE2] shrink-0"
                        />
                        <div class="min-w-0">
                          <p class="font-medium text-sm text-[#171513] truncate max-w-[260px]">
                            {{ product.name }}
                          </p>
                          <p class="mt-0.5 text-[11px] text-[#686259]">
                            {{ categoryName(product.categorySlug) }} · {{ product.materials }}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td class="px-4 py-4">
                      <span
                        class="text-[11px] font-semibold uppercase tracking-[0.14em]"
                        [class.text-[#1F5E3B]]="productStatus(product) === 'published'"
                        [class.text-[#947034]]="productStatus(product) === 'draft'"
                        [class.text-[#686259]]="productStatus(product) === 'archived'"
                      >
                        {{ productStatus(product) }}
                      </span>
                    </td>

                    <td class="px-4 py-4 text-right font-semibold tabular-nums text-[#171513]">
                      \${{ product.price }}
                    </td>

                    <td class="px-4 py-4 text-right tabular-nums">
                      <p class="font-medium text-[#171513]">{{ totalStock(product) }} units</p>
                      <p class="text-[11px] text-[#686259]">
                        {{ product.variants.length }} colorway{{ product.variants.length === 1 ? '' : 's' }}
                      </p>
                    </td>

                    <td class="px-4 py-4">
                      @if (product.displayModelUrl || product.modelUrl) {
                        <span class="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F5E3B]">
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">view_in_ar</mat-icon>
                          <span>GLB Ready</span>
                        </span>
                      } @else {
                        <span class="text-[11px] text-[#686259]">No 3D Model</span>
                      }
                    </td>

                    <td class="px-5 py-4 text-right">
                      <div class="inline-flex items-center justify-end gap-1.5">
                        <a
                          [routerLink]="['/vendor/dashboard/products', product.id, 'edit']"
                          class="rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948]"
                        >
                          Edit
                        </a>
                        <button
                          type="button"
                          (click)="togglePublish(product)"
                          class="rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                        >
                          {{ productStatus(product) === 'published' ? 'Unpublish' : 'Publish' }}
                        </button>
                        <button
                          type="button"
                          (click)="duplicate(product)"
                          title="Duplicate listing"
                          class="rounded-lg border border-[#171513]/15 p-1.5 text-[#524C44] hover:border-[#B08948] hover:text-[#171513] cursor-pointer"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">content_copy</mat-icon>
                        </button>
                        @if (productStatus(product) === 'published') {
                          <a
                            [routerLink]="['/products', product.slug]"
                            title="View public product page"
                            class="rounded-lg border border-[#171513]/15 p-1.5 text-[#524C44] hover:border-[#B08948] hover:text-[#171513]"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">open_in_new</mat-icon>
                          </a>
                        }
                        @if (confirmDeleteId() === product.id) {
                          <button
                            type="button"
                            (click)="confirmDelete(product)"
                            class="rounded-lg bg-[#9A3412] px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF8F5] cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            (click)="confirmDeleteId.set(null)"
                            class="rounded-lg border border-[#171513]/15 px-2 py-1.5 text-[11px] text-[#686259] cursor-pointer"
                          >
                            Cancel
                          </button>
                        } @else {
                          <button
                            type="button"
                            (click)="confirmDeleteId.set(product.id)"
                            title="Delete product"
                            class="rounded-lg border border-[#171513]/15 p-1.5 text-[#9A3412] hover:border-[#9A3412] cursor-pointer"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">delete_outline</mat-icon>
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class VendorProductsPage {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly showroom = inject(ShowroomStore);

  protected readonly categories = this.catalog.getCategories();
  protected readonly statusOptions: readonly StatusFilter[] = ['all', 'published', 'draft', 'archived'];

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly searchQuery = signal<string>('');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly categoryFilter = signal<string>('all');
  protected readonly confirmDeleteId = signal<string | null>(null);

  protected readonly vendorProducts = computed(() => {
    this.catalog.version();
    const v = this.auth.activeVendor();
    return v ? this.catalog.getVendorProductsAllStatuses(v.id) : [];
  });

  protected readonly filteredProducts = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const st = this.statusFilter();
    const cat = this.categoryFilter();
    return this.vendorProducts().filter((p) => {
      const pStatus = p.status ?? 'published';
      if (st !== 'all' && pStatus !== st) return false;
      if (cat !== 'all' && p.categorySlug !== cat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.materials.toLowerCase().includes(q) ||
        p.variants.some((v) => (v.sku ?? '').toLowerCase().includes(q) || v.name.toLowerCase().includes(q))
      );
    });
  });

  protected productStatus(product: Product): 'published' | 'draft' | 'archived' {
    return product.status ?? 'published';
  }

  protected categoryName(slug: string): string {
    return this.catalog.getCategoryBySlug(slug)?.shortLabel ?? slug;
  }

  protected totalStock(product: Product): number {
    this.inventoryApi.stockVersion?.();
    return product.variants.reduce(
      (sum, v) => sum + this.inventoryApi.getVariantStock(product, v.id).availableQuantity,
      0,
    );
  }

  protected async togglePublish(product: Product): Promise<void> {
    const next = this.productStatus(product) === 'published' ? 'draft' : 'published';
    try {
      await this.catalog.setProductStatusRemote(product.id, next);
      this.showroom.notify(
        next === 'published'
          ? `${product.name} is now live in the marketplace.`
          : `${product.name} moved to Draft.`,
      );
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async duplicate(product: Product): Promise<void> {
    try {
      const copy = await this.catalog.duplicateProductRemote(product.id);
      if (copy) {
        this.showroom.notify(`Duplicated "${product.name}" as Draft.`);
      }
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async confirmDelete(product: Product): Promise<void> {
    try {
      await this.catalog.deleteProductRemote(product.id);
      this.confirmDeleteId.set(null);
      this.showroom.notify(`Removed "${product.name}" from your catalog.`);
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }
}
