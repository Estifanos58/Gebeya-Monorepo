import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-top-bar',
  imports: [MatIconModule, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onGlobalShortcut($event)',
  },
  template: `
    <header
      class="sticky top-0 z-40 h-16 w-full bg-[#FAF8F5] border-b border-[#171513]/10"
      aria-label="Primary marketplace navigation"
    >
      <div class="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <!-- Zone 1: Brand Wordmark -->
        <a
          routerLink="/"
          class="flex items-baseline gap-2.5 text-[#171513] no-underline shrink-0"
          aria-label="Gebeya 3D Grand Atrium Home"
        >
          <span class="font-display text-2xl sm:text-[26px] font-medium tracking-[0.14em] uppercase leading-none">
            Gebeya
          </span>
          <span class="text-[10px] font-semibold tracking-[0.26em] uppercase text-[#B08948]">
            3D
          </span>
        </a>

        <!-- Zone 2: Clean Single-Line Navigation (Desktop) -->
        <nav
          class="hidden md:flex items-center gap-1 lg:gap-2"
          aria-label="Marketplace sections"
        >
          <a
            routerLink="/"
            routerLinkActive="text-[#171513] border-[#B08948]"
            [routerLinkActiveOptions]="{ exact: true }"
            class="whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            {{ prefs.t('grandAtrium') }}
          </a>
          <a
            routerLink="/stores"
            routerLinkActive="text-[#171513] border-[#B08948]"
            class="whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            {{ prefs.t('vendors') }} ({{ vendorCount }})
          </a>
          <a
            routerLink="/try-on"
            routerLinkActive="text-[#171513] border-[#B08948]"
            class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#B08948]">
              checkroom
            </mat-icon>
            <span>{{ prefs.t('tryOnStudio') }}</span>
          </a>
          <a
            routerLink="/categories/fashion"
            routerLinkActive="text-[#171513] border-[#B08948]"
            class="whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            {{ prefs.t('fashion') }}
          </a>
          <a
            routerLink="/categories/footwear"
            routerLinkActive="text-[#171513] border-[#B08948]"
            class="whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            {{ prefs.t('footwear') }}
          </a>
        </nav>

        <!-- Zone 3: Preferences, Search, Wishlist, Bag & Mobile Menu -->
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            (click)="prefs.toggleCurrency()"
            class="hidden lg:inline-flex items-center whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-2 text-[11px] font-semibold tracking-[0.08em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
            aria-label="Switch display currency between USD and ETB"
            title="Switch currency (USD / ETB)"
          >
            {{ prefs.currency() }}
          </button>

          <button
            type="button"
            (click)="prefs.toggleLocale()"
            class="hidden lg:inline-flex items-center whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-2 text-[11px] font-semibold tracking-[0.06em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
            aria-label="Switch language between English and Amharic"
            title="Switch language (EN / አማ)"
          >
            {{ prefs.locale() === 'en' ? 'EN' : 'አማ' }}
          </button>

          <button
            type="button"
            (click)="showroom.openSearch()"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-2.5 sm:px-3 py-2 text-[11px] font-medium text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
            aria-label="Search marketplace"
            title="Search marketplace (/)"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#B08948]">search</mat-icon>
            <span class="hidden xl:inline">{{ prefs.t('search') }}</span>
          </button>

          <button
            type="button"
            (click)="activity.toggleWishlistDrawer()"
            class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-2 text-[11px] font-medium text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
            aria-label="Open saved wishlist"
            title="Saved wishlist"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#B08948]">
              {{ activity.wishlistCount() > 0 ? 'favorite' : 'favorite_border' }}
            </mat-icon>
            <span class="tabular-nums text-[11px] text-[#524C44]">
              {{ activity.wishlistCount() }}
            </span>
          </button>

          <button
            type="button"
            (click)="showroom.toggleCart()"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl bg-[#171513] px-3.5 sm:px-4 py-2 text-[12px] font-medium tracking-[0.1em] uppercase text-[#FAF8F5] hover:bg-[#2C2824] transition-colors cursor-pointer"
            aria-label="Open shopping bag"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px]">shopping_bag</mat-icon>
            <span class="hidden sm:inline">{{ prefs.t('bag') }}</span>
            <span class="tabular-nums text-[#E4C992]">({{ cart.totalCount() }})</span>
          </button>

          <button
            type="button"
            (click)="mobileMenuOpen.set(!mobileMenuOpen())"
            class="inline-flex md:hidden items-center justify-center rounded-xl border border-[#171513]/15 p-2 text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
            [attr.aria-expanded]="mobileMenuOpen()"
            aria-label="Toggle navigation menu"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">
              {{ mobileMenuOpen() ? 'close' : 'menu' }}
            </mat-icon>
          </button>
        </div>
      </div>

      <!-- Mobile Navigation Panel -->
      @if (mobileMenuOpen()) {
        <nav
          class="md:hidden border-b border-[#171513]/10 bg-[#FAF8F5] px-4 py-3 shadow-md"
          aria-label="Mobile marketplace navigation"
        >
          <div class="flex flex-col gap-1">
            <a
              routerLink="/"
              (click)="mobileMenuOpen.set(false)"
              class="rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
            >
              {{ prefs.t('grandAtrium') }}
            </a>
            <a
              routerLink="/stores"
              (click)="mobileMenuOpen.set(false)"
              class="rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
            >
              {{ prefs.t('vendorDirectory') }} ({{ vendorCount }})
            </a>
            <a
              routerLink="/try-on"
              (click)="mobileMenuOpen.set(false)"
              class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:bg-[#171513]/5"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">checkroom</mat-icon>
              <span>{{ prefs.t('tryOnStudio') }}</span>
            </a>
            <div class="my-1 border-t border-[#171513]/10"></div>
            @for (cat of categories; track cat.slug) {
              <a
                [routerLink]="['/categories', cat.slug]"
                (click)="mobileMenuOpen.set(false)"
                class="rounded-lg px-3 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#686259] hover:text-[#171513] hover:bg-[#171513]/5"
              >
                {{ cat.name }}
              </a>
            }
            <div class="my-1 border-t border-[#171513]/10"></div>
            <div class="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                (click)="prefs.toggleCurrency()"
                class="rounded-lg border border-[#171513]/15 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#171513]"
              >
                {{ prefs.t('currencyLabel') }}: {{ prefs.currency() }}
              </button>
              <button
                type="button"
                (click)="prefs.toggleLocale()"
                class="rounded-lg border border-[#171513]/15 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#171513]"
              >
                {{ prefs.t('languageLabel') }}: {{ prefs.locale() === 'en' ? 'English' : 'አማርኛ' }}
              </button>
            </div>
            <button
              type="button"
              (click)="mobileMenuOpen.set(false); activity.openWishlistDrawer()"
              class="rounded-lg px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5 cursor-pointer"
            >
              {{ prefs.t('savedWishlist') }} ({{ activity.wishlistCount() }})
            </button>
            <a
              routerLink="/cart"
              (click)="mobileMenuOpen.set(false)"
              class="rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
            >
              {{ prefs.t('shoppingCart') }} ({{ cart.totalCount() }})
            </a>
          </div>
        </nav>
      }
    </header>
  `,
})
export class TopBar {
  protected readonly catalog = inject(CatalogRepository);
  protected readonly cart = inject(CartStore);
  protected readonly showroom = inject(ShowroomStore);
  protected readonly activity = inject(UserActivityStore);
  protected readonly prefs = inject(PreferencesService);

  protected readonly categories = this.catalog.getCategories();
  protected readonly vendorCount = this.catalog.getVendorCount();
  protected readonly mobileMenuOpen = signal(false);

  protected onGlobalShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }
    if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      this.showroom.openSearch();
    }
  }
}
