import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { CartDrawer } from './components/cart-drawer';
import { ProductDrawer } from './components/product-drawer';
import { TopBar } from './components/top-bar';
import { ShowroomStore } from './services/showroom-store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MatIconModule, TopBar, ProductDrawer, CartDrawer],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly showroom = inject(ShowroomStore);
}
