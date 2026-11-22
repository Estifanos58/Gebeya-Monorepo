import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BottomDock } from './components/bottom-dock';
import { CartDrawer } from './components/cart-drawer';
import { DirectoryDrawer } from './components/directory-drawer';
import { ProductDrawer } from './components/product-drawer';
import { TopBar } from './components/top-bar';
import { ShowroomStore } from './services/showroom-store';
import { ShowroomViewport } from './showroom/showroom-viewport';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [
    MatIconModule,
    TopBar,
    ShowroomViewport,
    BottomDock,
    ProductDrawer,
    CartDrawer,
    DirectoryDrawer,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly showroom = inject(ShowroomStore);
}
