import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { FocusTrapDirective } from '../directives/focus-trap';
import { CatalogRepository } from '../services/catalog';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-global-search',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, FocusTrapDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (showroom.searchOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24"
        role="dialog"
        aria-modal="true"
        aria-label="Search Gebeya 3D marketplace"
      >
        <button
          type="button"
          class="fixed inset-0 bg-[#171513]/45 cursor-default"
          aria-label="Close search overlay"
          (click)="showroom.closeSearch()"
        ></button>

        <div
          appFocusTrap
          class="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[#171513]/15 bg-[#FAF8F5] shadow-xl"
        >
          <!-- Search Bar -->
          <div class="flex items-center gap-3 border-b border-[#171513]/10 px-4 py-3.5">
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] text-[#B08948]">
              search
            </mat-icon>
            <input
              #searchInput
              type="search"
              [formControl]="queryControl"
              (input)="onQueryInput()"
              placeholder="Search houses, products, materials, or categories..."
              aria-label="Search marketplace"
              class="w-full bg-transparent text-sm text-[#171513] placeholder:text-[#867E74] focus:outline-none"
            />
            @if (queryText()) {
              <button
                type="button"
                (click)="clearQuery()"
                class="rounded-lg px-2 py-1 text-[11px] font-medium text-[#686259] hover:bg-[#171513]/6 hover:text-[#171513] cursor-pointer"
              >
                Clear
              </button>
            }
            <button
              type="button"
              (click)="showroom.closeSearch()"
              class="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#524C44] hover:bg-[#171513]/8 cursor-pointer"
              aria-label="Close search"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Grouped Suggestions Body -->
          <div class="max-h-[68vh] overflow-y-auto p-4 sm:p-5 space-y-5">
            @let res = results();
            @if (
              res.categories.length === 0 &&
              res.vendors.length === 0 &&
              res.products.length === 0
            ) {
              <div class="py-10 text-center">
                <mat-icon class="!text-[32px] !w-[32px] !h-[32px] !leading-[32px] text-[#B08948]/70">
                  search_off
                </mat-icon>
                <p class="mt-2 font-display text-2xl text-[#171513]">No matching entries</p>
                <p class="mt-1 text-xs text-[#686259]">
                  Try searching for "Addis", "leather", "gold", "travertine", or "sneaker".
                </p>
              </div>
            } @else {
              <!-- Categories -->
              @if (res.categories.length > 0) {
                <div>
                  <p class="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8A8277]">
                    Categories
                  </p>
                  <div class="flex flex-wrap gap-2">
                    @for (cat of res.categories; track cat.slug) {
                      <a
                        [routerLink]="['/categories', cat.slug]"
                        (click)="showroom.closeSearch()"
                        class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/12 bg-[#F4F1EC] px-3 py-1.5 text-xs font-medium text-[#171513] hover:border-[#B08948] transition-colors"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#B08948]">
                          category
                        </mat-icon>
                        <span>{{ cat.name }}</span>
                      </a>
                    }
                  </div>
                </div>
              }

              <!-- Vendors -->
              @if (res.vendors.length > 0) {
                <div>
                  <div class="mb-2 flex items-center justify-between">
                    <p class="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8A8277]">
                      Independent Houses ({{ res.vendors.length }})
                    </p>
                    <a
                      routerLink="/stores"
                      (click)="showroom.closeSearch()"
                      class="text-[11px] font-medium text-[#947034] hover:underline"
                    >
                      All {{ totalVendors() }} houses
                    </a>
                  </div>
                  <div class="space-y-1.5">
                    @for (v of res.vendors; track v.id) {
                      <div
                        class="flex items-center justify-between gap-3 rounded-xl border border-transparent bg-[#F4F1EC]/75 px-3 py-2 hover:border-[#171513]/15 transition-colors"
                      >
                        <button
                          type="button"
                          (click)="navigateTo(['/stores', v.slug])"
                          class="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                        >
                          <img
                            [src]="v.logoUrl"
                            [alt]="v.name"
                            class="h-8 w-8 shrink-0 rounded-lg"
                            referrerpolicy="no-referrer"
                          />
                          <div class="min-w-0">
                            <p class="flex items-center gap-1.5 truncate text-xs font-semibold text-[#171513]">
                              <span class="truncate">{{ v.name }}</span>
                              @if (v.verified) {
                                <mat-icon
                                  class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px] shrink-0 text-[#B08948]"
                                  [title]="v.verificationNote"
                                >
                                  verified
                                </mat-icon>
                              }
                            </p>
                            <p class="truncate text-[11px] text-[#686259]">
                              {{ v.origin }} · Est. {{ v.founded }}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          (click)="navigateTo(['/stores', v.slug, 'showroom'])"
                          class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">
                            view_in_ar
                          </mat-icon>
                          <span>3D</span>
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Products -->
              @if (res.products.length > 0) {
                <div>
                  <p class="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8A8277]">
                    Catalog Pieces ({{ res.products.length }})
                  </p>
                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    @for (p of res.products; track p.id) {
                      <button
                        type="button"
                        (click)="navigateTo(['/products', p.slug])"
                        class="flex items-center gap-3 rounded-xl border border-[#171513]/8 bg-[#FAF8F5] p-2 text-left hover:border-[#B08948] transition-colors cursor-pointer"
                      >
                        <img
                          [src]="p.imageUrl"
                          [alt]="p.name"
                          class="h-12 w-12 shrink-0 rounded-lg object-cover"
                          referrerpolicy="no-referrer"
                        />
                        <div class="min-w-0 flex-1">
                          <p class="truncate text-xs font-semibold text-[#171513]">
                            {{ p.name }}
                          </p>
                          <p class="truncate text-[11px] text-[#686259]">
                            {{ vendorName(p.vendorId) }}
                          </p>
                          <p class="mt-0.5 tabular-nums text-[11px] font-semibold text-[#947034]">
                            {{ prefs.formatPrice(p.price) }}
                          </p>
                        </div>
                      </button>
                    }
                  </div>
                </div>
              }
            }
          </div>

          <div
            class="flex items-center justify-between border-t border-[#171513]/10 bg-[#F4F1EC] px-4 py-2 text-[10px] text-[#686259]"
          >
            <span>Local demonstration catalog · Instant indexed search</span>
            <span>ESC to close</span>
          </div>
        </div>
      </div>
    }
  `,
})
export class GlobalSearch {
  private readonly catalog = inject(CatalogRepository);
  protected readonly showroom = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly router = inject(Router);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly queryControl = new FormControl('', { nonNullable: true });
  protected readonly queryText = signal('');
  protected readonly totalVendors = computed(() => this.catalog.getVendorCount());

  protected readonly results = computed(() =>
    this.catalog.searchSuggestions(this.queryText()),
  );

  constructor() {
    effect(() => {
      if (this.showroom.searchOpen()) {
        const inputEl = this.searchInput()?.nativeElement;
        if (inputEl) {
          setTimeout(() => inputEl.focus(), 0);
        }
      }
    });
  }

  protected onQueryInput(): void {
    this.queryText.set(this.queryControl.value);
  }

  protected clearQuery(): void {
    this.queryControl.setValue('');
    this.queryText.set('');
  }

  protected vendorName(vendorId: string): string {
    return this.catalog.getVendorById(vendorId)?.name ?? 'Gebeya House';
  }

  protected navigateTo(commands: string[]): void {
    this.showroom.closeSearch();
    void this.router.navigate(commands);
  }

  protected onEscape(): void {
    if (this.showroom.searchOpen()) {
      this.showroom.closeSearch();
    }
  }
}
