import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { ApiClientService } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { SeoService } from '../../services/seo.service';
import { VendorStudioStore } from '../../services/vendor-studio-store';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
  badgeType?: 'orders' | 'lowStock' | 'notifications';
}

const VENDOR_NAV: readonly NavItem[] = [
  { label: 'Overview', route: '/vendor/dashboard/overview', icon: 'dashboard', exact: true },
  { label: 'Products', route: '/vendor/dashboard/products', icon: 'inventory_2' },
  { label: '3D Assets', route: '/vendor/dashboard/assets-3d', icon: 'view_in_ar' },
  { label: 'Inventory', route: '/vendor/dashboard/inventory', icon: 'warehouse', badgeType: 'lowStock' },
  { label: 'Orders', route: '/vendor/dashboard/orders', icon: 'local_shipping', badgeType: 'orders' },
  { label: 'Storefront', route: '/vendor/dashboard/store', icon: 'storefront' },
  { label: 'Analytics', route: '/vendor/dashboard/analytics', icon: 'monitoring' },
  {
    label: 'Notifications',
    route: '/vendor/dashboard/notifications',
    icon: 'notifications',
    badgeType: 'notifications',
  },
];

@Component({
  selector: 'app-vendor-dashboard-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-testid="vendor-dashboard-shell"
      class="min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] lg:overflow-hidden bg-[#F4F1EC] text-[#171513] lg:grid lg:grid-cols-[264px_minmax(0,1fr)]"
    >
      <!-- DESKTOP OBSIDIAN SIDEBAR (INDEPENDENT SMOOTH SCROLL) -->
      <aside
        aria-label="Vendor studio navigation"
        class="hidden lg:flex lg:flex-col lg:justify-between bg-[#171513] text-[#FAF8F5] border-r border-[#FAF8F5]/10 h-full overflow-y-auto overscroll-contain gebeya-scroll-dark"
      >
        <div class="p-5 space-y-6">
          <!-- Vendor Identity Block -->
          @if (vendor(); as v) {
            <div class="flex items-center gap-3 border-b border-[#FAF8F5]/10 pb-5">
              <img
                [src]="v.logoUrl"
                [alt]="v.name"
                referrerpolicy="no-referrer"
                class="h-11 w-11 rounded-xl border border-[#E4C992]/30 object-cover shrink-0"
              />
              <div class="min-w-0">
                <p class="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E4C992]">
                  Vendor Studio
                </p>
                <p class="truncate font-display text-lg font-medium text-[#FAF8F5]">
                  {{ v.name }}
                </p>
                <p class="truncate text-[11px] text-[#B7AFA3]">{{ v.origin }}</p>
              </div>
            </div>
          }

          <!-- Primary Studio Navigation -->
          <nav class="space-y-1">
            @for (item of navItems; track item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive="bg-[#FAF8F5]/12 text-[#FAF8F5]"
                [routerLinkActiveOptions]="{ exact: !!item.exact }"
                [attr.data-testid]="navTestId(item.label)"
                class="group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-[#CFC8BC] hover:bg-[#FAF8F5]/8 hover:text-[#FAF8F5] transition-colors"
              >
                <span class="flex items-center gap-3 min-w-0">
                  <mat-icon class="!text-[19px] !w-[19px] !h-[19px] !leading-[19px] text-[#E4C992]/85 transition-transform duration-200 group-hover:translate-x-0.5">
                    {{ item.icon }}
                  </mat-icon>
                  <span class="truncate">{{ item.label }}</span>
                </span>
                @if (badgeCount(item.badgeType) > 0) {
                  <span
                    class="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                    [class.bg-[#E4C992]]="item.badgeType === 'notifications' || item.badgeType === 'orders'"
                    [class.text-[#171513]]="item.badgeType === 'notifications' || item.badgeType === 'orders'"
                    [class.bg-[#9A3412]]="item.badgeType === 'lowStock'"
                    [class.text-[#FAF8F5]]="item.badgeType === 'lowStock'"
                  >
                    {{ badgeCount(item.badgeType) }}
                  </span>
                }
              </a>
            }
          </nav>
        </div>

        <!-- Bottom Storefront & Sign Out Actions -->
        <div class="sticky bottom-0 border-t border-[#FAF8F5]/10 bg-[#171513]/95 backdrop-blur-sm p-5 space-y-2.5">
          @if (vendor(); as v) {
            <a
              [routerLink]="['/stores', v.slug]"
              data-testid="vendor-view-public-storefront"
              class="flex items-center justify-between rounded-xl border border-[#FAF8F5]/15 px-3.5 py-2.5 text-xs font-medium text-[#E7DFD3] hover:bg-[#FAF8F5]/10 transition-colors"
            >
              <span class="flex items-center gap-2">
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">
                  open_in_new
                </mat-icon>
                <span>View Public Storefront</span>
              </span>
            </a>
          }
          <a
            routerLink="/vendor/dashboard/products/new"
            class="flex items-center justify-center gap-2 rounded-xl bg-[#E4C992] px-3.5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] hover:bg-[#FAF8F5] transition-colors"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
            <span>Add Product</span>
          </a>
          <button
            type="button"
            (click)="signOut()"
            class="flex w-full items-center gap-2 rounded-xl px-3.5 py-2 text-xs text-[#B7AFA3] hover:text-[#FAF8F5] transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">logout</mat-icon>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <!-- MOBILE STUDIO HEADER BAR & DRAWER -->
      <div class="lg:hidden sticky top-16 z-30 flex items-center justify-between border-b border-[#171513]/12 bg-[#171513] px-4 py-3 text-[#FAF8F5]">
        <button
          type="button"
          (click)="mobileNavOpen.set(!mobileNavOpen())"
          aria-label="Toggle vendor studio menu"
          class="inline-flex items-center gap-2 rounded-lg border border-[#FAF8F5]/15 px-3 py-1.5 text-xs font-medium cursor-pointer"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">
            {{ mobileNavOpen() ? 'close' : 'menu' }}
          </mat-icon>
          <span>{{ vendor()?.name ?? 'Vendor Studio' }}</span>
        </button>

        <div class="flex items-center gap-2">
          <a
            routerLink="/vendor/dashboard/products/new"
            class="inline-flex items-center gap-1 rounded-lg bg-[#E4C992] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#171513]"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">add</mat-icon>
            <span>New</span>
          </a>
          @if (vendor(); as v) {
            <a
              [routerLink]="['/stores', v.slug]"
              class="inline-flex items-center justify-center rounded-lg border border-[#FAF8F5]/15 p-1.5 text-[#E4C992]"
              aria-label="Public storefront"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">storefront</mat-icon>
            </a>
          }
        </div>
      </div>

      @if (mobileNavOpen()) {
        <div class="lg:hidden fixed inset-0 top-[7.25rem] z-40 flex">
          <div class="w-72 max-w-[82vw] bg-[#171513] text-[#FAF8F5] p-4 space-y-1 overflow-y-auto gebeya-scroll-dark border-r border-[#FAF8F5]/15">
            @for (item of navItems; track item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive="bg-[#FAF8F5]/14 text-[#FAF8F5]"
                [routerLinkActiveOptions]="{ exact: !!item.exact }"
                (click)="mobileNavOpen.set(false)"
                class="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#CFC8BC]"
              >
                <span class="flex items-center gap-3">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">
                    {{ item.icon }}
                  </mat-icon>
                  <span>{{ item.label }}</span>
                </span>
                @if (badgeCount(item.badgeType) > 0) {
                  <span class="rounded-md bg-[#E4C992] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#171513]">
                    {{ badgeCount(item.badgeType) }}
                  </span>
                }
              </a>
            }
          </div>
          <button
            type="button"
            aria-label="Close menu backdrop"
            (click)="mobileNavOpen.set(false)"
            class="flex-1 bg-[#171513]/50"
          ></button>
        </div>
      }

      <!-- MAIN WARM ALABASTER WORKSPACE (INDEPENDENT SMOOTH SCROLL + SCROLL PROGRESS) -->
      <main
        #workspaceScroll
        data-scroll-container
        class="relative min-w-0 bg-[#F4F1EC] lg:h-full lg:overflow-y-auto overscroll-contain scroll-smooth gebeya-scroll"
      >
        <!-- Sticky Frosted Contextual Studio Bar + Brass Scroll Progress Hairline -->
        <div
          class="sticky top-0 z-20 transition-shadow duration-300"
          [class.bg-[#F4F1EC]/90]="isScrolled()"
          [class.backdrop-blur-md]="isScrolled()"
          [class.border-b]="true"
          [class.border-[#171513]/12]="isScrolled()"
          [class.border-[#171513]/6]="!isScrolled()"
          [class.shadow-[0_10px_24px_-18px_rgba(23,21,19,0.28)]]="isScrolled()"
          [class.bg-[#F4F1EC]]="!isScrolled()"
        >
          <div class="mx-auto flex max-w-[1260px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-9">
            <!-- Contextual Breadcrumb Trail -->
            <div class="flex min-w-0 items-center gap-2 text-xs">
              <span class="hidden sm:inline font-semibold uppercase tracking-[0.18em] text-[#947034]">
                Vendor Studio
              </span>
              <span class="hidden sm:inline text-[#171513]/25">/</span>
              <span class="truncate font-medium text-[#171513]">{{ activeSectionLabel() }}</span>
              @if (vendor(); as v) {
                <span class="hidden md:inline text-[#171513]/25">·</span>
                <span class="hidden md:inline truncate text-[#686259]">{{ v.name }}</span>
              }
            </div>

            <!-- Compact Contextual Actions & Scroll Readout -->
            <div class="flex items-center gap-2 shrink-0">
              @if (isScrolled()) {
                <span class="hidden sm:inline text-[11px] tabular-nums text-[#686259]">
                  {{ scrollPercent() }}% viewed
                </span>
              }
              <a
                routerLink="/vendor/dashboard/analytics"
                class="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#171513]/12 bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium text-[#171513] hover:border-[#B08948] transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#947034]">monitoring</mat-icon>
                <span>Analytics</span>
              </a>
              <a
                routerLink="/vendor/dashboard/products/new"
                class="inline-flex items-center gap-1 rounded-lg bg-[#171513] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#E4C992]">add</mat-icon>
                <span>New Piece</span>
              </a>
            </div>
          </div>

          <!-- Compositor-only Brass Scroll Progress Hairline -->
          <div
            aria-hidden="true"
            class="h-[2px] w-full overflow-hidden bg-[#171513]/5"
          >
            <div
              data-testid="vendor-scroll-progress"
              class="h-full w-full origin-left bg-gradient-to-r from-[#947034] via-[#B08948] to-[#E4C992] transition-transform duration-150 ease-out"
              [style.transform]="'scaleX(' + scrollProgress() + ')'"
            ></div>
          </div>
        </div>

        <!-- Routed Dashboard View -->
        <div class="px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
          <div class="mx-auto max-w-[1260px]">
            <router-outlet />
          </div>
        </div>

        <!-- Smooth Back-to-Top Floating Button (Compositor-only opacity + translateY) -->
        <button
          type="button"
          data-testid="vendor-scroll-top-btn"
          (click)="scrollToTop()"
          aria-label="Scroll dashboard back to top"
          class="fixed bottom-6 right-6 z-30 inline-flex items-center gap-1.5 rounded-xl border border-[#E4C992]/40 bg-[#171513] px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] shadow-md hover:bg-[#2E2A26] transition-all duration-300 cursor-pointer"
          [class.opacity-100]="showBackToTop()"
          [class.translate-y-0]="showBackToTop()"
          [class.pointer-events-auto]="showBackToTop()"
          [class.opacity-0]="!showBackToTop()"
          [class.translate-y-3]="!showBackToTop()"
          [class.pointer-events-none]="!showBackToTop()"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">
            arrow_upward
          </mat-icon>
          <span>Top</span>
        </button>
      </main>
    </div>
  `,
})
export class VendorDashboardShell {
  protected readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);
  private readonly apiClient = inject(ApiClientService);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly studio = inject(VendorStudioStore);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly workspaceScroll = viewChild<ElementRef<HTMLElement>>('workspaceScroll');

  protected readonly navItems = VENDOR_NAV;
  protected readonly mobileNavOpen = signal<boolean>(false);
  protected readonly currentUrl = signal<string>(this.router.url);
  protected readonly scrollTop = signal<number>(0);
  protected readonly scrollProgress = signal<number>(0);

  protected readonly isScrolled = computed(() => this.scrollTop() > 16);
  protected readonly showBackToTop = computed(() => this.scrollTop() > 260);
  protected readonly scrollPercent = computed(() => Math.round(this.scrollProgress() * 100));

  protected readonly vendor = computed(() => this.auth.activeVendor());

  protected readonly activeSectionLabel = computed<string>(() => {
    const url = this.currentUrl();
    if (url.includes('/products/new')) return 'New Product';
    if (url.includes('/products/') && url.includes('/edit')) return 'Edit Product';
    const matched = this.navItems.find((item) => url.startsWith(item.route));
    return matched?.label ?? 'Overview';
  });

  protected readonly pendingOrdersCount = computed<number>(() => {
    const v = this.vendor();
    if (!v) return 0;
    return this.studio
      .getOrdersForVendor(v.id)
      .filter((o) => o.status === 'pending' || o.status === 'confirmed').length;
  });

  protected readonly unreadNotificationsCount = computed<number>(() => {
    const v = this.vendor();
    if (!v) return 0;
    return this.studio.getUnreadNotificationCount(v.id);
  });

  protected readonly lowStockCount = computed<number>(() => {
    this.catalog.version();
    this.inventoryApi.stockVersion?.();
    const v = this.vendor();
    if (!v) return 0;
    const products = this.catalog.getVendorProductsAllStatuses(v.id);
    let count = 0;
    for (const p of products) {
      for (const variant of p.variants) {
        const stock = this.inventoryApi.getVariantStock(p, variant.id);
        if (!stock.inStock || stock.lowStock) count += 1;
      }
    }
    return count;
  });

  constructor() {
    this.seo.setPageMetadata({
      title: 'Vendor Studio',
      description: 'Manage your Gebeya 3D storefront, products, 3D assets, inventory, and orders.',
      robots: 'noindex, nofollow',
    });
    let lastSyncedVendorId: string | null = null;
    effect(() => {
      const v = this.vendor();
      if (!v) {
        lastSyncedVendorId = null;
        return;
      }
      if (v.id === lastSyncedVendorId) return;
      lastSyncedVendorId = v.id;
      if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
        untracked(() => {
          void this.studio.syncVendorStudioFromBackend();
          void this.catalog.refreshVendorProductsFromBackend(v.id);
        });
      }
    });

    this.router.events
      .pipe(
        filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((ev) => {
        this.currentUrl.set(ev.urlAfterRedirects);
        this.mobileNavOpen.set(false);
        this.resetScrollOnRouteChange();
      });

    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      const container = this.workspaceScroll()?.nativeElement;

      let rafId = 0;
      const updateMetrics = () => {
        rafId = 0;
        const useContainer =
          container &&
          window.innerWidth >= 1024 &&
          container.scrollHeight > container.clientHeight + 2;

        if (useContainer && container) {
          const top = container.scrollTop;
          const max = Math.max(1, container.scrollHeight - container.clientHeight);
          this.scrollTop.set(top);
          this.scrollProgress.set(Math.min(1, Math.max(0, top / max)));
        } else {
          const top = window.scrollY || document.documentElement.scrollTop || 0;
          const max = Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight,
          );
          this.scrollTop.set(top);
          this.scrollProgress.set(Math.min(1, Math.max(0, top / max)));
        }
      };

      const scheduleUpdate = () => {
        if (rafId !== 0) return;
        rafId = window.requestAnimationFrame(updateMetrics);
      };

      container?.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', scheduleUpdate, { passive: true });
      updateMetrics();

      this.destroyRef.onDestroy(() => {
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
        container?.removeEventListener('scroll', scheduleUpdate);
        window.removeEventListener('scroll', scheduleUpdate);
        window.removeEventListener('resize', scheduleUpdate);
      });
    });
  }

  protected navTestId(label: string): string {
    return `vendor-nav-${label.toLowerCase().replaceAll(' ', '-')}`;
  }

  protected badgeCount(type?: 'orders' | 'lowStock' | 'notifications'): number {
    if (type === 'orders') return this.pendingOrdersCount();
    if (type === 'lowStock') return this.lowStockCount();
    if (type === 'notifications') return this.unreadNotificationsCount();
    return 0;
  }

  protected scrollToTop(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReduced ? 'auto' : 'smooth';

    const container = this.workspaceScroll()?.nativeElement;
    if (container && container.scrollTop > 0) {
      container.scrollTo({ top: 0, behavior });
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior });
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOutAsync();
    void this.router.navigate(['/']);
  }

  private resetScrollOnRouteChange(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const container = this.workspaceScroll()?.nativeElement;
    if (container) {
      container.scrollTo({ top: 0, behavior: 'auto' });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    this.scrollTop.set(0);
    this.scrollProgress.set(0);
  }
}
