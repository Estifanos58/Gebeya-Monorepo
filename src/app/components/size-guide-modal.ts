import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FocusTrapDirective } from '../directives/focus-trap';
import { APPAREL_SIZE_CHART, SHOE_SIZE_CHART } from '../models/try-on';
import { PreferencesService } from '../services/preferences';

@Component({
  selector: 'app-size-guide-modal',
  imports: [MatIconModule, FocusTrapDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        role="presentation"
        (click)="onBackdropClick($event)"
      >
        <div
          appFocusTrap
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-guide-title"
          class="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#181614]/15 bg-[#FBF9F5] text-[#181614] shadow-xl"
        >
          <div class="flex items-center justify-between border-b border-[#181614]/10 px-6 py-4">
            <div>
              <p class="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8E6C34]">
                Atelier Fit Reference
              </p>
              <h2 id="size-guide-title" class="font-display text-2xl font-medium tracking-tight">
                {{ prefs.t('sizeGuide') }}
              </h2>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Close size guide"
              class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#181614]/12 bg-white text-[#181614] transition-colors hover:bg-[#181614] hover:text-white"
            >
              <mat-icon class="!h-4 !w-4 !text-[16px]">close</mat-icon>
            </button>
          </div>

          <div class="border-b border-[#181614]/10 px-6 pt-3">
            <div class="flex gap-6" role="tablist" aria-label="Size chart category">
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === 'apparel'"
                (click)="activeTab.set('apparel')"
                class="border-b-2 pb-3 text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
                [class.border-[#181614]]="activeTab() === 'apparel'"
                [class.text-[#181614]]="activeTab() === 'apparel'"
                [class.border-transparent]="activeTab() !== 'apparel'"
                [class.text-[#6F665B]]="activeTab() !== 'apparel'"
              >
                Apparel Sizing (XS–XL)
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === 'footwear'"
                (click)="activeTab.set('footwear')"
                class="border-b-2 pb-3 text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
                [class.border-[#181614]]="activeTab() === 'footwear'"
                [class.text-[#181614]]="activeTab() === 'footwear'"
                [class.border-transparent]="activeTab() !== 'footwear'"
                [class.text-[#6F665B]]="activeTab() !== 'footwear'"
              >
                Footwear (EU / UK / US)
              </button>
            </div>
          </div>

          <div class="max-h-[65vh] overflow-y-auto px-6 py-5">
            @if (activeTab() === 'apparel') {
              <p class="mb-4 text-xs leading-relaxed text-[#5C544B]">
                Reference body dimensions are shown in centimeters. Changing apparel size in the
                Virtual Fashion Studio adjusts <strong>illustrative visual proportion ease</strong>
                on the 3D silhouette only — it is not a physical cloth-simulation or tailored
                body-measurement scan.
              </p>
              <div class="overflow-x-auto rounded-xl border border-[#181614]/10 bg-white">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-[#181614]/10 bg-[#F4EFE7] text-[10px] uppercase tracking-[0.16em] text-[#6F665B]">
                    <tr>
                      <th class="px-4 py-3 font-semibold">{{ prefs.t('sizeAndFit') }}</th>
                      <th class="px-4 py-3 font-semibold">{{ prefs.t('chestCmLabel') }}</th>
                      <th class="px-4 py-3 font-semibold">{{ prefs.t('waistCmLabel') }}</th>
                      <th class="px-4 py-3 font-semibold">{{ prefs.t('hipCmLabel') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#181614]/8">
                    @for (row of apparelRows; track row.size) {
                      <tr class="hover:bg-[#FAF7F2]">
                        <td class="px-4 py-2.5 font-semibold text-[#181614]">{{ row.size }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">{{ row.chestCm }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">{{ row.waistCm }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">{{ row.hipCm }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="mb-4 text-xs leading-relaxed text-[#5C544B]">
                Footwear size conversions follow standard EU/UK/US charts. Selecting Narrow (C),
                Standard (D), or Wide (EE) in the Virtual Try-On Studio applies an
                <strong>illustrative visual proportion ease</strong> preview only — actual shoe
                lasts and physical fit vary by maker.
              </p>
              <div class="overflow-x-auto rounded-xl border border-[#181614]/10 bg-white">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-[#181614]/10 bg-[#F4EFE7] text-[10px] uppercase tracking-[0.16em] text-[#6F665B]">
                    <tr>
                      <th class="px-4 py-3 font-semibold">EU</th>
                      <th class="px-4 py-3 font-semibold">UK</th>
                      <th class="px-4 py-3 font-semibold">US</th>
                      <th class="px-4 py-3 font-semibold">Foot Length (cm)</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#181614]/8">
                    @for (row of shoeRows; track row.eu) {
                      <tr class="hover:bg-[#FAF7F2]">
                        <td class="px-4 py-2.5 font-semibold text-[#181614]">EU {{ row.eu }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">UK {{ row.uk }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">US {{ row.us }}</td>
                        <td class="px-4 py-2.5 text-[#4B443D]">{{ row.footLengthCm }} cm</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="mt-4 grid grid-cols-3 gap-3 text-xs">
                <div class="rounded-xl border border-[#181614]/10 bg-white p-3">
                  <p class="font-semibold text-[#181614]">Narrow (C)</p>
                  <p class="mt-1 text-[11px] text-[#6F665B]">Snug midfoot hold for slender lasts.</p>
                </div>
                <div class="rounded-xl border border-[#181614]/10 bg-white p-3">
                  <p class="font-semibold text-[#181614]">Standard (D)</p>
                  <p class="mt-1 text-[11px] text-[#6F665B]">Balanced signature highland fit.</p>
                </div>
                <div class="rounded-xl border border-[#181614]/10 bg-white p-3">
                  <p class="font-semibold text-[#181614]">Wide (EE)</p>
                  <p class="mt-1 text-[11px] text-[#6F665B]">Generous forefoot &amp; instep volume.</p>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class SizeGuideModal {
  readonly open = input<boolean>(false);
  readonly initialTab = input<'apparel' | 'footwear'>('apparel');
  readonly closed = output<void>();

  protected readonly prefs = inject(PreferencesService);
  protected readonly activeTab = signal<'apparel' | 'footwear'>('apparel');
  protected readonly apparelRows = APPAREL_SIZE_CHART;
  protected readonly shoeRows = SHOE_SIZE_CHART;

  constructor() {
    effect(() => {
      if (this.open()) {
        this.activeTab.set(this.initialTab());
      }
    });
  }

  protected onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }
}
