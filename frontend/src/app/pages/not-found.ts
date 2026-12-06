import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-6 py-20 text-center">
      <p class="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#B08948]">
        404 · Gallery Wing Not Found
      </p>
      <h1 class="mt-3 font-display text-5xl sm:text-6xl font-medium text-[#171513]">
        This showroom wing does not exist
      </h1>
      <p class="mt-4 max-w-md text-sm leading-relaxed text-[#5C554C]">
        The route or catalog piece you requested could not be found in the Gebeya 3D marketplace.
        Return to the Grand Atrium or browse our independent vendor directory.
      </p>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
        <a
          routerLink="/"
          class="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#171513] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
            account_balance
          </mat-icon>
          <span>Grand Atrium</span>
        </a>
        <a
          routerLink="/stores"
          class="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#171513]/20 bg-[#FAF8F5] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] hover:border-[#B08948] transition-colors"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
            storefront
          </mat-icon>
          <span>Vendor Directory</span>
        </a>
        <button
          type="button"
          (click)="showroom.openSearch()"
          class="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
            search
          </mat-icon>
          <span>Search Catalog</span>
        </button>
      </div>
    </div>
  `,
})
export class NotFoundPage {
  private readonly seo = inject(SeoService);
  protected readonly showroom = inject(ShowroomStore);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Page Not Found',
      description: 'The requested page or catalog piece could not be found on Gebeya 3D.',
      robots: 'noindex, nofollow',
    });
  }
}
