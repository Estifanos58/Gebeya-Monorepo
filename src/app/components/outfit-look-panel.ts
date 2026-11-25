import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { formatShoeSizeLabel, GARMENT_SLOT_LABELS, GarmentSlot } from '../models/try-on';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { HydratedWornSlot, TryOnStore } from '../services/tryon-store';

@Component({
  selector: 'app-outfit-look-panel',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-5" data-testid="outfit-look-panel">
      <!-- Selected Outfit Header & Quick Actions -->
      <div class="flex items-center justify-between gap-2">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6C34]">
            {{ prefs.t('outfitBuilder') }}
          </p>
          <p class="mt-0.5 tabular-nums text-xs text-[#686259]">
            {{ tryOn.wornCount() }} {{ tryOn.wornCount() === 1 ? 'item' : 'items' }} selected
          </p>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            (click)="loadDefaultLook()"
            class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/14 bg-[#F4F1EC] px-2.5 py-1.5 text-[11px] font-medium text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">auto_awesome</mat-icon>
            <span>{{ prefs.t('curatedLookPreset') }}</span>
          </button>

          @if (tryOn.wornCount() > 0) {
            <button
              type="button"
              (click)="tryOn.clearOutfit()"
              class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/14 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#686259] hover:border-[#171513] hover:text-[#171513] transition-colors cursor-pointer"
            >
              <span>{{ prefs.t('clearAction') }}</span>
            </button>
          }
        </div>
      </div>

      <!-- Honest Multi-Product Photography Clarification -->
      @if (tryOn.wornCount() > 1) {
        <p class="text-[11px] leading-relaxed text-[#686259]" data-testid="multi-product-honesty-note">
          {{ prefs.t('multiProductPhotoNote') }}
        </p>
      }

      <!-- Selected Items List -->
      @let slots = tryOn.hydratedWornSlots();
      @if (slots.length === 0) {
        <div
          class="rounded-2xl border border-dashed border-[#171513]/18 bg-[#F4F1EC]/60 p-6 text-center"
          data-testid="outfit-empty-state"
        >
          <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px] text-[#8E6C34]">
            checkroom
          </mat-icon>
          <p class="mt-2 font-display text-xl text-[#171513]">
            {{ prefs.t('noGarmentsWorn') }}
          </p>
          <p class="mt-1 text-xs leading-relaxed text-[#686259]">
            {{ prefs.t('noGarmentsWornHint') }}
          </p>
          <button
            type="button"
            (click)="loadDefaultLook()"
            class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">style</mat-icon>
            <span>{{ prefs.t('curatedLookPreset') }}</span>
          </button>
        </div>
      } @else {
        <ul class="space-y-2.5" aria-label="Selected outfit pieces" data-testid="outfit-items-list">
          @for (item of slots; track item.slot) {
            <li
              class="rounded-2xl border p-3 transition-colors"
              [class.border-[#171513]]="tryOn.activeGarmentId() === item.garment.id"
              [class.bg-[#FAF8F5]]="tryOn.activeGarmentId() === item.garment.id"
              [class.border-[#171513]/12]="tryOn.activeGarmentId() !== item.garment.id"
              [class.bg-[#F4F1EC]/65]="tryOn.activeGarmentId() !== item.garment.id"
              [attr.data-testid]="'outfit-item-' + item.garment.id"
            >
              <div class="flex gap-3">
                <button
                  type="button"
                  (click)="onFocusPiece(item.garment.id)"
                  class="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-[#171513]/10 bg-[#EDE8DF] cursor-pointer"
                  [attr.aria-label]="'View ' + item.product.name + ' in Model View'"
                >
                  <img
                    [src]="item.thumbnailUrl"
                    [alt]="item.product.name + ' (' + item.variant.name + ')'"
                    referrerpolicy="no-referrer"
                    class="h-full w-full object-cover"
                  />
                </button>

                <div class="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    <div class="flex items-start justify-between gap-2">
                      <p class="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E6C34]">
                        {{ slotLabel(item.slot) }} · {{ item.vendor.name }}
                      </p>
                      <button
                        type="button"
                        (click)="tryOn.removeSlot(item.slot)"
                        class="rounded-md p-0.5 text-[#7A7268] hover:bg-[#171513]/8 hover:text-[#171513] cursor-pointer"
                        [attr.aria-label]="'Remove ' + item.product.name + ' from outfit'"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">close</mat-icon>
                      </button>
                    </div>

                    <button
                      type="button"
                      (click)="onFocusPiece(item.garment.id)"
                      class="mt-0.5 block w-full truncate text-left font-display text-lg leading-snug text-[#171513] hover:text-[#947034] cursor-pointer"
                    >
                      {{ item.product.name }}
                    </button>

                    <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#686259]">
                      <span class="inline-flex items-center gap-1">
                        <span
                          class="h-2.5 w-2.5 rounded-full border border-[#171513]/25"
                          [style.backgroundColor]="item.variant.swatchHex"
                        ></span>
                        <span>{{ item.variant.name }}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span class="tabular-nums">{{ formatItemSize(item) }}</span>
                    </div>
                  </div>

                  <div class="mt-2 flex items-center justify-between gap-2">
                    <span class="tabular-nums text-xs font-semibold text-[#171513]">
                      {{ prefs.formatPrice(item.unitPrice) }}
                    </span>

                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="onFocusPiece(item.garment.id)"
                        class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/14 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
                      >
                        <span>{{ prefs.t('viewPhotoAction') }}</span>
                      </button>
                      <button
                        type="button"
                        (click)="addSinglePiece(item)"
                        class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
                      >
                        <mat-icon class="!text-[12px] !w-[12px] !h-[12px] !leading-[12px]">
                          shopping_bag
                        </mat-icon>
                        <span>{{ prefs.t('addToBag') }}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          }
        </ul>

        <!-- Outfit Subtotal + Add Entire Outfit to Bag -->
        <div class="rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-4">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-xs font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ prefs.t('subtotal') }} ({{ slots.length }})
            </span>
            <span class="tabular-nums text-lg font-semibold text-[#171513]">
              {{ prefs.formatPrice(tryOn.outfitTotalUsd()) }}
            </span>
          </div>

          <button
            type="button"
            (click)="addEntireOutfit()"
            data-testid="add-entire-outfit-btn"
            class="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">
              shopping_bag
            </mat-icon>
            <span>{{ prefs.t('addEntireOutfit') }}</span>
          </button>
        </div>

        <!-- Save Current Look Form -->
        <form
          (submit)="saveLook($event)"
          class="rounded-2xl border border-[#171513]/10 bg-[#F4F1EC]/70 p-4"
        >
          <label
            for="save-look-name-input"
            class="block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#524C44]"
          >
            {{ prefs.t('saveLookHeading') }}
          </label>
          <div class="mt-2 flex gap-2">
            <input
              id="save-look-name-input"
              type="text"
              [formControl]="lookNameControl"
              placeholder="e.g. Addis Evening Linen"
              maxlength="48"
              data-testid="save-look-input"
              class="h-10 min-w-0 flex-1 rounded-xl border border-[#171513]/15 bg-white px-3 text-xs text-[#171513] placeholder:text-[#8A8277] focus:border-[#B08948] focus:outline-none"
            />
            <button
              type="submit"
              data-testid="save-look-btn"
              class="inline-flex h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513] bg-[#171513] px-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] hover:border-[#B08948] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">bookmark_add</mat-icon>
              <span>{{ prefs.t('saveLook') }}</span>
            </button>
          </div>
        </form>
      }

      <!-- Saved Looks History -->
      @let saved = tryOn.savedLooks();
      @if (saved.length > 0) {
        <div class="border-t border-[#171513]/10 pt-4" data-testid="saved-looks-section">
          <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6C34]">
            {{ prefs.t('savedLooks') }} ({{ saved.length }})
          </p>
          <ul class="mt-2.5 space-y-2">
            @for (look of saved; track look.id) {
              <li
                class="flex items-center justify-between gap-2 rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-3 py-2.5"
              >
                <div class="min-w-0">
                  <p class="truncate text-xs font-semibold text-[#171513]">{{ look.name }}</p>
                  <p class="text-[11px] text-[#686259]">
                    Saved {{ look.savedAt }} · {{ countLookItems(look.wornGarments) }} pcs
                  </p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    (click)="applySavedLook(look.id, look.name)"
                    class="whitespace-nowrap rounded-lg border border-[#171513]/15 bg-[#F4F1EC] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    (click)="tryOn.deleteSavedLook(look.id)"
                    aria-label="Delete saved look"
                    class="rounded-lg p-1 text-[#7A7268] hover:bg-[#171513]/8 hover:text-[#171513] cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                      delete_outline
                    </mat-icon>
                  </button>
                </div>
              </li>
            }
          </ul>
        </div>
      }
    </div>
  `,
})
export class OutfitLookPanel {
  protected readonly tryOn = inject(TryOnStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly showroom = inject(ShowroomStore);

  readonly focusPiece = output<string>();

  protected readonly lookNameControl = new FormControl<string>('', { nonNullable: true });

  protected slotLabel(slot: GarmentSlot): string {
    return GARMENT_SLOT_LABELS[slot];
  }

  protected formatItemSize(item: HydratedWornSlot): string {
    if (item.slot === 'footwear') {
      const base = formatShoeSizeLabel(item.entry.size, this.tryOn.shoeSizeSystem());
      return item.entry.shoeWidth && item.entry.shoeWidth !== 'standard'
        ? `${base} (${item.entry.shoeWidth})`
        : base;
    }
    return `Size ${item.entry.size}`;
  }

  protected countLookItems(worn: Partial<Record<GarmentSlot, unknown>>): number {
    return Object.values(worn).filter(Boolean).length;
  }

  protected onFocusPiece(garmentId: string): void {
    this.tryOn.focusGarment(garmentId);
    this.focusPiece.emit(garmentId);
  }

  protected loadDefaultLook(): void {
    this.tryOn.applyDefaultLook();
    this.showroom.showToast('Loaded curated studio look');
  }

  protected addSinglePiece(item: HydratedWornSlot): void {
    const ok = this.tryOn.addGarmentToCart(
      item.garment.id,
      item.entry.variantId,
      item.entry.size,
      item.entry.shoeWidth,
    );
    if (ok) {
      this.showroom.showToast(`Added ${item.product.name} (${item.variant.name}) to bag`);
    }
  }

  protected addEntireOutfit(): void {
    const count = this.tryOn.addEntireOutfitToCart();
    if (count > 0) {
      this.showroom.showToast(`Added ${count} outfit pieces to shopping bag`);
      this.showroom.openCart();
    }
  }

  protected saveLook(event: Event): void {
    event.preventDefault();
    const saved = this.tryOn.saveCurrentLook(this.lookNameControl.value);
    if (saved) {
      this.lookNameControl.setValue('');
      this.showroom.showToast(`Saved "${saved.name}" locally`);
    }
  }

  protected applySavedLook(lookId: string, lookName: string): void {
    if (this.tryOn.applySavedLook(lookId)) {
      this.showroom.showToast(`Loaded "${lookName}"`);
      const activeId = this.tryOn.activeGarmentId();
      if (activeId) {
        this.focusPiece.emit(activeId);
      }
    }
  }
}
