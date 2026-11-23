import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { CartDrawer } from './components/cart-drawer';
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
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly showroom = inject(ShowroomStore);
}
