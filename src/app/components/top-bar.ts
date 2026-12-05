import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../services/auth-store';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { MarketplaceEngagementStore } from '../services/marketplace-engagement';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';
import { VendorStudioStore } from '../services/vendor-studio-store';

@Component({
  selector: 'app-top-bar',
  imports: [MatIconModule, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onGlobalShortcut($event)',
    '(document:click)': 'onDocumentClick($event)',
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
            {{ prefs.t('vendors') }} ({{ vendorCount() }})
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
            class="hidden lg:inline-block whitespace-nowrap shrink-0 border-b-2 border-transparent px-3 py-1.5 text-[12px] font-medium tracking-[0.12em] uppercase text-[#686259] hover:text-[#171513] transition-colors"
          >
            {{ prefs.t('footwear') }}
          </a>
        </nav>

        <!-- Zone 3: Preferences, Search, Role-Aware Account, Wishlist, Bag & Mobile Menu -->
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            (click)="prefs.toggleCurrency()"
            class="hidden xl:inline-flex items-center whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-2 text-[11px] font-semibold tracking-[0.08em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
            aria-label="Switch display currency between USD and ETB"
            title="Switch currency (USD / ETB)"
          >
            {{ prefs.currency() }}
          </button>

          <button
            type="button"
            (click)="prefs.toggleLocale()"
            class="hidden xl:inline-flex items-center whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-2 text-[11px] font-semibold tracking-[0.06em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors cursor-pointer"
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
            <span class="hidden 2xl:inline">{{ prefs.t('search') }}</span>
          </button>

          <!-- Role-Aware Account / Vendor Studio Menu -->
          @if (auth.currentUser(); as user) {
            <div class="relative hidden sm:block" data-account-menu>
              <button
                type="button"
                data-testid="topbar-account-menu-btn"
                (click)="toggleAccountMenu($event)"
                [attr.aria-expanded]="accountMenuOpen()"
                class="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
              >
                <span
                  class="flex h-6 w-6 items-center justify-center rounded-lg bg-[#171513] text-[10px] font-semibold tracking-[0.08em] text-[#E4C992]"
                >
                  {{ user.avatarInitials }}
                </span>
                <span class="hidden lg:inline max-w-[110px] truncate">
                  {{ auth.isApprovedVendor() ? prefs.t('vendorStudio') : auth.hasPendingApplication() ? prefs.t('applicationStatus') : prefs.t('myAccount') }}
                </span>
                @if (vendorUnreadCount() > 0) {
                  <span class="tabular-nums text-[10px] font-bold text-[#B08948]">
                    ({{ vendorUnreadCount() }})
                  </span>
                }
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#686259]">
                  expand_more
                </mat-icon>
              </button>

              @if (accountMenuOpen()) {
                <div
                  data-testid="topbar-account-dropdown"
                  class="absolute right-0 mt-2 w-64 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-2 shadow-xl z-50"
                >
                  <div class="border-b border-[#171513]/10 px-3 py-2.5">
                    <p class="truncate text-xs font-semibold text-[#171513]">{{ user.name }}</p>
                    <p class="truncate text-[11px] text-[#686259]">{{ user.email }}</p>
                    <p class="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#947034]">
                      @if (auth.isApprovedVendor()) {
                        Approved Vendor · {{ auth.activeVendor()?.name }}
                      } @else if (auth.hasPendingApplication()) {
                        Vendor Application Pending
                      } @else {
                        Shopper Account
                      }
                    </p>
                  </div>

                  <div class="py-1 space-y-0.5">
                    @if (auth.isApprovedVendor()) {
                      <a
                        routerLink="/vendor/dashboard"
                        (click)="accountMenuOpen.set(false)"
                        data-testid="dropdown-vendor-studio"
                        class="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[#171513] hover:bg-[#F4F1EC]"
                      >
                        <span class="inline-flex items-center gap-2">
                          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#B08948]">
                            dashboard
                          </mat-icon>
                          <span>{{ prefs.t('vendorStudio') }}</span>
                        </span>
                        @if (vendorUnreadCount() > 0) {
                          <span class="tabular-nums text-[11px] font-semibold text-[#947034]">
                            {{ vendorUnreadCount() }} new
                          </span>
                        }
                      </a>
                      @if (auth.activeVendor(); as liveStore) {
                        <a
                          [routerLink]="['/stores', liveStore.slug]"
                          (click)="accountMenuOpen.set(false)"
                          class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#524C44] hover:bg-[#F4F1EC] hover:text-[#171513]"
                        >
                          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                          <span>View Live Storefront</span>
                        </a>
                      }
                    } @else if (auth.hasPendingApplication()) {
                      <a
                        routerLink="/vendor/onboarding"
                        (click)="accountMenuOpen.set(false)"
                        data-testid="dropdown-vendor-status"
                        class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#947034] hover:bg-[#F4F1EC]"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">pending_actions</mat-icon>
                        <span>Vendor Application Status</span>
                      </a>
                    } @else {
                      <a
                        routerLink="/vendor/onboarding"
                        (click)="accountMenuOpen.set(false)"
                        data-testid="dropdown-sell-on-gebeya"
                        class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#947034] hover:bg-[#F4F1EC]"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">store</mat-icon>
                        <span>{{ prefs.t('sellOnGebeya') }}</span>
                      </a>
                    }

                    <a
                      routerLink="/account"
                      (click)="accountMenuOpen.set(false)"
                      data-testid="dropdown-customer-account"
                      class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#524C44] hover:bg-[#F4F1EC] hover:text-[#171513]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">person_outline</mat-icon>
                      <span>{{ prefs.t('myAccount') }} &amp; Orders</span>
                    </a>
                  </div>

                  <div class="border-t border-[#171513]/10 pt-1">
                    <button
                      type="button"
                      data-testid="dropdown-sign-out"
                      (click)="signOut()"
                      class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#8C2F2F] hover:bg-[#F4F1EC] cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">logout</mat-icon>
                      <span>{{ prefs.t('signOut') }}</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          } @else {
            <a
              routerLink="/auth/login"
              data-testid="topbar-sign-in-link"
              class="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#171513] hover:border-[#B08948] transition-colors"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#B08948]">
                person_outline
              </mat-icon>
              <span>{{ prefs.t('signIn') }}</span>
            </a>
          }

          @if (engagement.compareCount() > 0) {
            <a
              routerLink="/compare"
              data-testid="topbar-compare-link"
              class="hidden sm:inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl border border-[#B08948]/50 bg-[#FBF4E4] px-2.5 py-2 text-[11px] font-semibold text-[#5C4319] hover:border-[#B08948] transition-colors"
              aria-label="Open side-by-side comparison"
              [title]="prefs.t('compareProductsTitle')"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">
                compare_arrows
              </mat-icon>
              <span class="tabular-nums">{{ engagement.compareCount() }}</span>
            </a>
          }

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
            @if (auth.currentUser(); as user) {
              <div class="mb-1 rounded-xl bg-[#F4F1EC] px-3 py-2.5">
                <p class="text-xs font-semibold text-[#171513]">{{ user.name }}</p>
                <p class="text-[11px] text-[#686259]">{{ user.email }}</p>
              </div>
              @if (auth.isApprovedVendor()) {
                <a
                  routerLink="/vendor/dashboard"
                  (click)="mobileMenuOpen.set(false)"
                  class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:bg-[#171513]/5"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">dashboard</mat-icon>
                  <span>{{ prefs.t('vendorStudio') }}</span>
                </a>
              } @else {
                <a
                  routerLink="/vendor/onboarding"
                  (click)="mobileMenuOpen.set(false)"
                  class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:bg-[#171513]/5"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">store</mat-icon>
                  <span>{{ auth.hasPendingApplication() ? 'Vendor Application Status' : prefs.t('sellOnGebeya') }}</span>
                </a>
              }
              <a
                routerLink="/account"
                (click)="mobileMenuOpen.set(false)"
                class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">person_outline</mat-icon>
                <span>{{ prefs.t('myAccount') }}</span>
              </a>
            } @else {
              <div class="grid grid-cols-2 gap-2 py-1">
                <a
                  routerLink="/auth/login"
                  (click)="mobileMenuOpen.set(false)"
                  class="rounded-xl bg-[#171513] px-3 py-2.5 text-center text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5]"
                >
                  {{ prefs.t('signIn') }}
                </a>
                <a
                  routerLink="/auth/signup"
                  [queryParams]="{ role: 'vendor' }"
                  (click)="mobileMenuOpen.set(false)"
                  class="rounded-xl border border-[#171513]/15 bg-white px-3 py-2.5 text-center text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
                >
                  {{ prefs.t('sellOnGebeya') }}
                </a>
              </div>
            }

            <div class="my-1 border-t border-[#171513]/10"></div>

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
              {{ prefs.t('vendorDirectory') }} ({{ vendorCount() }})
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
              routerLink="/compare"
              (click)="mobileMenuOpen.set(false)"
              class="rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
            >
              {{ prefs.t('compareProductsTitle') }} ({{ engagement.compareCount() }})
            </a>
            <a
              routerLink="/cart"
              (click)="mobileMenuOpen.set(false)"
              class="rounded-lg px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:bg-[#171513]/5"
            >
              {{ prefs.t('shoppingCart') }} ({{ cart.totalCount() }})
            </a>
            @if (auth.isAuthenticated()) {
              <button
                type="button"
                (click)="mobileMenuOpen.set(false); signOut()"
                class="rounded-lg px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#8C2F2F] hover:bg-[#171513]/5 cursor-pointer"
              >
                {{ prefs.t('signOut') }}
              </button>
            }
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
  protected readonly engagement = inject(MarketplaceEngagementStore);
  protected readonly prefs = inject(PreferencesService);
  protected readonly auth = inject(AuthStore);
  private readonly studio = inject(VendorStudioStore);
  private readonly router = inject(Router);

  protected readonly categories = this.catalog.getCategories();
  protected readonly vendorCount = computed(() => this.catalog.getVendorCount());
  protected readonly vendorUnreadCount = computed(() => {
    const vendor = this.auth.activeVendor();
    return vendor ? this.studio.getUnreadNotificationCount(vendor.id) : 0;
  });

  protected readonly mobileMenuOpen = signal(false);
  protected readonly accountMenuOpen = signal(false);

  protected toggleAccountMenu(event: Event): void {
    event.stopPropagation();
    this.accountMenuOpen.update((v) => !v);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.accountMenuOpen()) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest('[data-account-menu]')) {
      this.accountMenuOpen.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    this.accountMenuOpen.set(false);
    await this.auth.signOutAsync();
    this.showroom.notify('Signed out of Gebeya.');
    void this.router.navigate(['/']);
  }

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
