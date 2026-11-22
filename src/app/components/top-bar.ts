import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ZoneId } from '../models/marketplace';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-top-bar',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="fixed top-0 left-0 right-0 z-30 h-16 bg-[#faf8f5]/95 border-b border-[#171513]/10 px-4 sm:px-8 flex items-center justify-between gap-8"
    >
      <!-- Zone 1: Single-line serif wordmark -->
      <button
        type="button"
        (click)="selectZone('atrium')"
        class="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#171513] hover:text-[#947034] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        aria-label="Gebeya 3D — Return to Grand Atrium"
      >
        Gebeya 3D
      </button>

      <!-- Zone 2: 5 concise single-line showroom zone links -->
      <nav
        aria-label="Showroom zones"
        class="hidden md:flex items-center gap-7 text-sm font-medium text-[#686259]"
      >
        @for (zone of zones; track zone.id) {
          <button
            type="button"
            (click)="selectZone(zone.id)"
            class="relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[#171513]"
            [class.text-[#171513]]="showroom.activeZoneId() === zone.id"
            [class.font-semibold]="showroom.activeZoneId() === zone.id"
          >
            {{ zone.shortLabel }}
            @if (showroom.activeZoneId() === zone.id) {
              <span
                class="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#b08948]"
                aria-hidden="true"
              ></span>
            }
          </button>
        }
      </nav>

      <!-- Zone 3: Single primary action (Shopping Bag) -->
      <div class="flex items-center shrink-0">
        <button
          type="button"
          (click)="showroom.toggleCart()"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#171513] text-[#faf8f5] hover:bg-[#2c2824] transition-colors text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Open shopping bag"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">shopping_bag</mat-icon>
          <span>Bag</span>
          <span class="tabular-nums text-[#d8b46d] font-semibold">
            ({{ cart.totalCount() }})
          </span>
        </button>
      </div>
    </header>
  `,
})
export class TopBar {
  protected readonly showroom = inject(ShowroomStore);
  protected readonly cart = inject(CartStore);
  private readonly catalog = inject(CatalogRepository);

  protected readonly zones = this.catalog.getZones();

  protected selectZone(zoneId: ZoneId): void {
    this.showroom.navigateToZone(zoneId);
  }
}
