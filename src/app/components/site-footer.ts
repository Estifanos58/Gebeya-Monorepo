import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { PreferencesService } from '../services/preferences';

@Component({
  selector: 'app-site-footer',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer
      class="border-t border-[#171513]/10 bg-[#FAF8F5] text-[#524C44]"
      aria-label="Site footer and 3D asset licensing"
    >
      <div class="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <div class="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <a routerLink="/" class="inline-flex items-baseline gap-2 text-[#171513]">
              <span class="font-display text-xl font-medium tracking-[0.14em] uppercase">
                Gebeya
              </span>
              <span class="text-[10px] font-semibold tracking-[0.24em] uppercase text-[#B08948]">
                3D
              </span>
            </a>
            <p class="mt-1.5 max-w-xl text-xs leading-relaxed text-[#686259]">
              {{ prefs.t('demoDataNotice') }} · {{ prefs.t('illustrativePreviewNotice') }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium">
            <a routerLink="/" class="text-[#524C44] hover:text-[#171513] transition-colors">
              {{ prefs.t('grandAtrium') }}
            </a>
            <a routerLink="/stores" class="text-[#524C44] hover:text-[#171513] transition-colors">
              {{ prefs.t('vendors') }}
            </a>
            <a
              routerLink="/categories/fashion"
              class="text-[#524C44] hover:text-[#171513] transition-colors"
            >
              {{ prefs.t('fashion') }}
            </a>
            <a
              routerLink="/categories/footwear"
              class="text-[#524C44] hover:text-[#171513] transition-colors"
            >
              {{ prefs.t('footwear') }}
            </a>
            <a routerLink="/try-on" class="text-[#524C44] hover:text-[#171513] transition-colors">
              {{ prefs.t('tryOnStudio') }}
            </a>
            <a
              routerLink="/asset-credits"
              class="inline-flex items-center gap-1 font-semibold text-[#8E6C34] underline underline-offset-4 hover:text-[#171513] transition-colors"
            >
              <mat-icon class="!h-3.5 !w-3.5 !text-[14px]">copyright</mat-icon>
              <span>{{ prefs.t('assetCredits') }}</span>
            </a>
          </div>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#171513]/8 pt-4 text-[11px] text-[#686259]">
          <p>
            Vendor verifications, ratings, pricing, and checkout flows are simulated locally for
            frontend demonstration.
          </p>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="prefs.toggleCurrency()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-[#171513]/14 bg-[#F4F1EC] px-2.5 py-1 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
              aria-label="Toggle display currency between USD and ETB"
            >
              <span>{{ prefs.t('currencyLabel') }}:</span>
              <span class="text-[#8E6C34]">{{ prefs.currency() }}</span>
            </button>
            <button
              type="button"
              (click)="prefs.toggleLocale()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-[#171513]/14 bg-[#F4F1EC] px-2.5 py-1 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
              aria-label="Toggle language between English and Amharic"
            >
              <span>{{ prefs.t('languageLabel') }}:</span>
              <span class="text-[#8E6C34]">{{ prefs.locale() === 'en' ? 'English' : 'አማርኛ' }}</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  `,
})
export class SiteFooter {
  protected readonly prefs = inject(PreferencesService);
}
