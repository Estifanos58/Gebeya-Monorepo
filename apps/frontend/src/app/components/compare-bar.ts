import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { MarketplaceEngagementStore } from '../services/marketplace-engagement';
import { PreferencesService } from '../services/preferences';

@Component({
  selector: 'app-compare-bar',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isVisible()) {
      <aside
        data-testid="floating-compare-bar"
        aria-label="Selected products for comparison"
        class="fixed bottom-4 left-1/2 z-40 w-[min(94vw,760px)] -translate-x-1/2 rounded-2xl border border-[#C9A259]/40 bg-[#171513]/96 px-4 py-3 text-[#FAF8F5] shadow-xl backdrop-blur-md"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B08948]/20 text-[#E4C992]">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">compare_arrows</mat-icon>
            </span>
            <div class="flex items-center gap-2 overflow-x-auto">
              @for (item of engagement.compareProducts(); track item.id) {
                <div class="relative flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 py-1 pl-1 pr-2">
                  <img
                    [src]="item.imageUrl"
                    [alt]="item.name"
                    referrerpolicy="no-referrer"
                    class="h-7 w-7 rounded-lg object-cover shrink-0"
                  />
                  <span class="max-w-[96px] truncate text-[11px] font-medium text-[#FAF8F5]">
                    {{ item.name }}
                  </span>
                  <button
                    type="button"
                    (click)="engagement.removeFromCompare(item.id)"
                    [attr.aria-label]="'Remove ' + item.name + ' from comparison'"
                    class="inline-flex h-4 w-4 items-center justify-center rounded text-[#B8AFA3] hover:text-white cursor-pointer"
                  >
                    <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">close</mat-icon>
                  </button>
                </div>
              }
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="engagement.clearCompare()"
              class="rounded-xl border border-white/15 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#D7CFC3] hover:text-white cursor-pointer"
            >
              {{ prefs.t('clearAction') }}
            </button>
            <a
              routerLink="/compare"
              data-testid="compare-bar-open-btn"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#B08948] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#171513] hover:bg-[#C9A259] transition-colors"
            >
              <span>{{ prefs.t('compareAction') }} ({{ engagement.compareCount() }})</span>
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">arrow_forward</mat-icon>
            </a>
          </div>
        </div>
      </aside>
    }
  `,
})
export class CompareBar {
  protected readonly engagement = inject(MarketplaceEngagementStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly router = inject(Router);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly isVisible = computed(() => {
    const url = this.currentUrl();
    if (url.startsWith('/compare') || url.startsWith('/vendor/dashboard')) {
      return false;
    }
    return this.engagement.compareCount() > 0;
  });
}
