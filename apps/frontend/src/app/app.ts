import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { CartDrawer } from './components/cart-drawer';
import { CompareBar } from './components/compare-bar';
import { GlobalSearch } from './components/global-search';
import { ProductDrawer } from './components/product-drawer';
import { SiteFooter } from './components/site-footer';
import { TopBar } from './components/top-bar';
import { WishlistDrawer } from './components/wishlist-drawer';
import { ShowroomStore } from './services/showroom-store';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    MatIconModule,
    TopBar,
    SiteFooter,
    ProductDrawer,
    CartDrawer,
    GlobalSearch,
    WishlistDrawer,
    CompareBar,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly showroom = inject(ShowroomStore);
  private readonly router = inject(Router);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly isVendorDashboardRoute = computed(() =>
    this.currentUrl().startsWith('/vendor/dashboard'),
  );
}
