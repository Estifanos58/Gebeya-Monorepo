import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Product } from '../../models/marketplace';
import {
  buildSku,
  INVENTORY_REASON_LABELS,
  InventoryAdjustmentReason,
} from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

interface VariantStockRow {
  product: Product;
  variantId: string;
  variantName: string;
  skuId?: string;
  size?: string;
  swatchHex: string;
  sku: string;
  quantity: number;
  lowStockThreshold: number;
  status: 'healthy' | 'low' | 'out';
}

type StockFilter = 'all' | 'low' | 'out';

@Component({
  selector: 'app-vendor-inventory',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-inventory-page" class="space-y-6">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Stock Control &amp; Ledger
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Inventory Management
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Adjust variant-level stock quantities and low-stock thresholds. Changes sync immediately to product pages and cart limits.
          </p>
        </div>

        <div class="flex items-center gap-4 text-xs tabular-nums">
          <div class="rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-4 py-2">
            <span class="text-[#686259]">Total SKUs: </span>
            <strong class="text-[#171513]">{{ allRows().length }}</strong>
          </div>
          <div class="rounded-xl border border-[#9A3412]/25 bg-[#FAF8F5] px-4 py-2">
            <span class="text-[#9A3412]">Low / Out: </span>
            <strong class="text-[#9A3412]">{{ alertCount() }}</strong>
          </div>
        </div>
      </header>

      <!-- LOW STOCK BANNER -->
      @if (alertCount() > 0) {
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#9A3412]/25 bg-[#9A3412]/8 px-5 py-3.5 text-xs text-[#9A3412]">
          <div class="flex items-center gap-2.5">
            <mat-icon class="!text-[19px] !w-[19px] !h-[19px] !leading-[19px]">warning_amber</mat-icon>
            <span>
              <strong class="tabular-nums">{{ alertCount() }}</strong> variant SKU{{ alertCount() === 1 ? '' : 's' }}
              at or below restock threshold. Restock directly below to prevent lost sales.
            </span>
          </div>
          <button
            type="button"
            (click)="filterMode.set('low')"
            class="font-semibold uppercase tracking-[0.12em] underline cursor-pointer"
          >
            Show Alerts Only
          </button>
        </div>
      }

      <!-- FILTER BAR -->
      <section class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-4">
        <div class="relative flex-1 min-w-[220px] max-w-md">
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#686259]">
            search
          </mat-icon>
          <input
            type="search"
            [formControl]="searchControl"
            (input)="searchQuery.set(searchControl.value)"
            placeholder="Search by SKU, product, or colorway..."
            class="h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] pl-9 pr-3 text-xs"
          />
        </div>

        <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-xs">
          @for (mode of filterModes; track mode) {
            <button
              type="button"
              (click)="filterMode.set(mode)"
              class="rounded-lg px-3 py-1.5 font-medium capitalize transition-colors cursor-pointer"
              [class.bg-[#171513]]="filterMode() === mode"
              [class.text-[#FAF8F5]]="filterMode() === mode"
              [class.text-[#686259]]="filterMode() !== mode"
            >
              {{ mode === 'all' ? 'All SKUs' : mode === 'low' ? 'Low Stock' : 'Out of Stock' }}
            </button>
          }
        </div>
      </section>

      <!-- VARIANT STOCK TABLE -->
      <section class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[760px] text-left text-xs">
            <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
              <tr>
                <th class="px-5 py-3.5">Product &amp; Colorway</th>
                <th class="px-4 py-3.5">SKU</th>
                <th class="px-4 py-3.5">Health</th>
                <th class="px-4 py-3.5 text-right">Threshold</th>
                <th class="px-4 py-3.5 text-right">On Hand</th>
                <th class="px-5 py-3.5 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#171513]/8">
              @for (row of filteredRows(); track row.product.id + ':' + (row.skuId ?? row.variantId)) {
                <tr [attr.data-testid]="'inv-row-' + (row.skuId ?? row.variantId)" class="hover:bg-[#F4F1EC]/50">
                  <td class="px-5 py-3.5">
                    <div class="flex items-center gap-3">
                      <span
                        class="h-4 w-4 rounded-full border border-[#171513]/20 shrink-0"
                        [style.backgroundColor]="row.swatchHex"
                      ></span>
                      <div>
                        <p class="font-medium text-[#171513]">{{ row.product.name }}</p>
                        <p class="text-[11px] text-[#686259]">
                          {{ row.variantName }}{{ row.size ? ' · Size ' + row.size : '' }}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td class="px-4 py-3.5 font-mono text-[11px] text-[#524C44]">
                    {{ row.sku }}
                  </td>
                  <td class="px-4 py-3.5">
                    <span
                      class="text-[11px] font-semibold uppercase tracking-[0.12em]"
                      [class.text-[#1F5E3B]]="row.status === 'healthy'"
                      [class.text-[#947034]]="row.status === 'low'"
                      [class.text-[#9A3412]]="row.status === 'out'"
                    >
                      {{ row.status === 'healthy' ? 'In Stock' : row.status === 'low' ? 'Low Stock' : 'Out of Stock' }}
                    </span>
                  </td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#686259]">
                    ≤ {{ row.lowStockThreshold }}
                  </td>
                  <td class="px-4 py-3.5 text-right text-sm font-semibold tabular-nums text-[#171513]">
                    {{ row.quantity }}
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="quickDelta(row, -1)"
                        [disabled]="row.quantity === 0"
                        aria-label="Decrease stock by 1"
                        class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#171513]/15 text-[#171513] disabled:opacity-40 cursor-pointer"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        (click)="quickDelta(row, 1)"
                        aria-label="Increase stock by 1"
                        [attr.data-testid]="'inv-inc-' + row.variantId"
                        class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#171513]/15 text-[#171513] cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        (click)="openAdjustmentModal(row)"
                        class="rounded-lg border border-[#171513]/15 px-2.5 py-1 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                      >
                        Adjust
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- INLINE ADJUSTMENT MODAL / PANEL -->
      @if (adjustingRow(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-[#171513]/55 p-4">
          <div class="w-full max-w-md rounded-2xl border border-[#171513]/15 bg-[#FAF8F5] p-6 shadow-xl space-y-5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
                  Stock Adjustment
                </p>
                <h2 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
                  {{ target.product.name }}
                </h2>
                <p class="text-xs text-[#686259]">
                  {{ target.variantName }} · <span class="font-mono">{{ target.sku }}</span>
                </p>
              </div>
              <button
                type="button"
                (click)="adjustingRow.set(null)"
                aria-label="Close adjustment modal"
                class="rounded-lg p-1 text-[#686259] hover:text-[#171513] cursor-pointer"
              >
                <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">close</mat-icon>
              </button>
            </div>

            <form [formGroup]="adjustForm" (ngSubmit)="submitAdjustment()" class="space-y-4">
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="adj-qty" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    New On-Hand Qty
                  </label>
                  <input
                    id="adj-qty"
                    type="number"
                    min="0"
                    formControlName="newQuantity"
                    class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label for="adj-thresh" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Low-Stock Threshold
                  </label>
                  <input
                    id="adj-thresh"
                    type="number"
                    min="1"
                    formControlName="lowStockThreshold"
                    class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label for="adj-reason" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Adjustment Reason
                </label>
                <select
                  id="adj-reason"
                  formControlName="reason"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs"
                >
                  @for (opt of reasonOptions; track opt.key) {
                    <option [value]="opt.key">{{ opt.label }}</option>
                  }
                </select>
              </div>

              <div>
                <label for="adj-note" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Audit Note
                </label>
                <input
                  id="adj-note"
                  type="text"
                  formControlName="note"
                  placeholder="e.g. Received fresh atelier production batch"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs"
                />
              </div>

              <div class="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="adjustingRow.set(null)"
                  class="rounded-xl border border-[#171513]/15 px-4 py-2 text-xs font-semibold text-[#524C44] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">check</mat-icon>
                  <span>Apply Stock Update</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- INVENTORY HISTORY LEDGER -->
      <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
        <div>
          <h2 class="font-display text-2xl font-medium text-[#171513]">Inventory History Ledger</h2>
          <p class="text-xs text-[#686259]">
            Auditable record of every restock, order deduction, and manual count update.
          </p>
        </div>

        @if (logs().length === 0) {
          <p class="text-xs text-[#686259]">No stock movements logged yet.</p>
        } @else {
          <div class="divide-y divide-[#171513]/8">
            @for (entry of logs(); track entry.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p class="font-medium text-[#171513]">
                    {{ entry.productName }} · <span class="text-[#686259]">{{ entry.variantName }}</span>
                  </p>
                  <p class="mt-0.5 text-[11px] text-[#686259]">
                    <span class="font-mono">{{ entry.sku }}</span> · {{ reasonLabel(entry.reason) }} · {{ entry.note }}
                  </p>
                </div>
                <div class="text-right tabular-nums">
                  <p
                    class="font-semibold"
                    [class.text-[#1F5E3B]]="entry.delta > 0"
                    [class.text-[#9A3412]]="entry.delta < 0"
                    [class.text-[#686259]]="entry.delta === 0"
                  >
                    {{ entry.delta > 0 ? '+' + entry.delta : entry.delta }} units
                    <span class="font-normal text-[#686259]">({{ entry.previousQty }} → {{ entry.newQty }})</span>
                  </p>
                  <p class="text-[10px] text-[#686259]">{{ formatDate(entry.timestamp) }}</p>
                </div>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class VendorInventoryPage {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly filterModes: readonly StockFilter[] = ['all', 'low', 'out'];
  protected readonly reasonOptions = (
    Object.keys(INVENTORY_REASON_LABELS) as InventoryAdjustmentReason[]
  ).map((key) => ({ key, label: INVENTORY_REASON_LABELS[key] }));

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly searchQuery = signal<string>('');
  protected readonly filterMode = signal<StockFilter>('all');
  protected readonly adjustingRow = signal<VariantStockRow | null>(null);

  protected readonly adjustForm = new FormGroup({
    newQuantity: new FormControl<number>(0, { nonNullable: true, validators: [Validators.min(0)] }),
    lowStockThreshold: new FormControl<number>(3, { nonNullable: true, validators: [Validators.min(1)] }),
    reason: new FormControl<InventoryAdjustmentReason>('restock', { nonNullable: true }),
    note: new FormControl<string>('', { nonNullable: true }),
  });

  protected readonly allRows = computed<VariantStockRow[]>(() => {
    this.catalog.version();
    this.inventoryApi.stockVersion?.();
    const vendor = this.auth.activeVendor();
    if (!vendor) return [];
    const products = this.catalog.getVendorProductsAllStatuses(vendor.id);
    const rows: VariantStockRow[] = [];
    for (const product of products) {
      for (const variant of product.variants) {
        const variantSkus = (product.skus ?? []).filter(
          (s) => s.variantId === variant.id || s.variantId === variant.uuid,
        );
        if (variantSkus.length > 0) {
          for (const skuItem of variantSkus) {
            const stock = this.inventoryApi.getVariantStock(product, variant.id, skuItem.size);
            const threshold = stock.lowStockThreshold ?? skuItem.lowStockThreshold ?? 3;
            const status: 'healthy' | 'low' | 'out' = !stock.inStock
              ? 'out'
              : stock.lowStock
                ? 'low'
                : 'healthy';
            rows.push({
              product,
              variantId: variant.id,
              variantName: variant.name,
              skuId: skuItem.id,
              size: skuItem.size,
              swatchHex: variant.swatchHex,
              sku: skuItem.skuCode ?? variant.sku ?? buildSku(product.slug, variant.name),
              quantity: stock.availableQuantity,
              lowStockThreshold: threshold,
              status,
            });
          }
          continue;
        }

        const stock = this.inventoryApi.getVariantStock(product, variant.id);
        const threshold = stock.lowStockThreshold ?? variant.lowStockThreshold ?? 3;
        const status: 'healthy' | 'low' | 'out' = !stock.inStock
          ? 'out'
          : stock.lowStock
            ? 'low'
            : 'healthy';
        rows.push({
          product,
          variantId: variant.id,
          variantName: variant.name,
          swatchHex: variant.swatchHex,
          sku: variant.sku ?? buildSku(product.slug, variant.name),
          quantity: stock.availableQuantity,
          lowStockThreshold: threshold,
          status,
        });
      }
    }
    return rows;
  });

  protected readonly alertCount = computed(
    () => this.allRows().filter((r) => r.status === 'low' || r.status === 'out').length,
  );

  protected readonly filteredRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const mode = this.filterMode();
    return this.allRows().filter((r) => {
      if (mode === 'low' && r.status === 'healthy') return false;
      if (mode === 'out' && r.status !== 'out') return false;
      if (!q) return true;
      return (
        r.product.name.toLowerCase().includes(q) ||
        r.variantName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q)
      );
    });
  });

  protected readonly logs = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getInventoryLogsForVendor(v.id) : [];
  });

  protected reasonLabel(reason: InventoryAdjustmentReason): string {
    return INVENTORY_REASON_LABELS[reason];
  }

  protected formatDate(iso: string): string {
    return iso.slice(0, 16).replace('T', ' ');
  }

  protected async quickDelta(row: VariantStockRow, delta: number): Promise<void> {
    const vendor = this.auth.activeVendor();
    if (!vendor) return;
    const nextQty = Math.max(0, row.quantity + delta);
    const saved = await this.studio.adjustVariantStockAsync({
      vendorId: vendor.id,
      product: row.product,
      variantId: row.variantId,
      skuId: row.skuId,
      size: row.size,
      newQuantity: nextQty,
      reason: delta > 0 ? 'restock' : 'manual_adjustment',
      note: delta > 0 ? 'Quick +1 studio restock' : 'Quick -1 stock count update',
    });
    if (!saved) {
      this.showroom.notify(this.studio.studioError() ?? 'Could not update inventory.');
      return;
    }
    this.showroom.notify(`Updated ${row.sku} stock to ${nextQty}.`);
  }

  protected openAdjustmentModal(row: VariantStockRow): void {
    this.adjustingRow.set(row);
    this.adjustForm.reset({
      newQuantity: row.quantity,
      lowStockThreshold: row.lowStockThreshold,
      reason: 'restock',
      note: '',
    });
  }

  protected async submitAdjustment(): Promise<void> {
    const target = this.adjustingRow();
    const vendor = this.auth.activeVendor();
    if (!target || !vendor || this.adjustForm.invalid) return;
    const raw = this.adjustForm.getRawValue();
    const saved = await this.studio.adjustVariantStockAsync({
      vendorId: vendor.id,
      product: target.product,
      variantId: target.variantId,
      skuId: target.skuId,
      size: target.size,
      newQuantity: raw.newQuantity,
      lowStockThreshold: raw.lowStockThreshold,
      reason: raw.reason,
      note: raw.note,
    });
    if (!saved) {
      this.showroom.notify(this.studio.studioError() ?? 'Could not save inventory update.');
      return;
    }
    this.adjustingRow.set(null);
    this.showroom.notify(`Saved inventory update for ${target.sku}.`);
  }
}
