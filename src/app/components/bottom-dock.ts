import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ZoneId } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-bottom-dock',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onKeydown($event)',
  },
  template: `
    <div
      class="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(900px,94vw)] pointer-events-none"
    >
      <!-- Collapse / Expand Toggle Tab -->
      <button
        type="button"
        (click)="showroom.toggleDockCollapsed()"
        class="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#171513]/92 text-[#dfd9cf] hover:text-white border border-b-0 border-white/10 text-[11px] font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        [attr.aria-expanded]="!showroom.dockCollapsed()"
        aria-label="Toggle showroom controls"
      >
        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
          {{ showroom.dockCollapsed() ? 'expand_less' : 'expand_more' }}
        </mat-icon>
        <span>{{ showroom.dockCollapsed() ? 'Show Controls' : 'Hide Controls' }}</span>
      </button>

      <!-- Main Unified Horizontal Dock -->
      <div
        class="pointer-events-auto w-full rounded-xl bg-[#171513]/94 border border-white/10 shadow-md transition-all duration-200 overflow-hidden"
        [class.max-h-0]="showroom.dockCollapsed()"
        [class.opacity-0]="showroom.dockCollapsed()"
        [class.border-transparent]="showroom.dockCollapsed()"
        [class.pointer-events-none]="showroom.dockCollapsed()"
        [class.max-h-32]="!showroom.dockCollapsed()"
        [class.opacity-100]="!showroom.dockCollapsed()"
      >
        <div
          class="px-2.5 py-2 flex items-center gap-2 overflow-x-auto gebeya-scroll"
        >
          <!-- Zone Teleport Segmented Controls -->
          <div
            class="flex items-center gap-1 bg-white/5 p-1 rounded-lg shrink-0"
            role="group"
            aria-label="Showroom zone camera presets"
          >
            @for (zone of zones; track zone.id) {
              <button
                type="button"
                (click)="goToZone(zone.id)"
                class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                [class.bg-[#b08948]]="showroom.activeZoneId() === zone.id"
                [class.text-[#171513]]="showroom.activeZoneId() === zone.id"
                [class.font-semibold]="showroom.activeZoneId() === zone.id"
                [class.text-[#dfd9cf]]="showroom.activeZoneId() !== zone.id"
                [class.hover:text-white]="showroom.activeZoneId() !== zone.id"
              >
                {{ zone.shortLabel }}
              </button>
            }
          </div>

          <span class="w-px h-6 bg-white/10 shrink-0" aria-hidden="true"></span>

          <!-- Showroom Utility Actions -->
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              (click)="showroom.resetCameraView()"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#dfd9cf] hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset camera to Grand Atrium entrance"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">center_focus_strong</mat-icon>
              <span>Reset View</span>
            </button>

            <button
              type="button"
              (click)="showroom.toggleHotspots()"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              [class.bg-white/12]="showroom.showHotspots()"
              [class.text-[#e2be79]]="showroom.showHotspots()"
              [class.text-[#a69f95]]="!showroom.showHotspots()"
              [class.hover:text-white]="!showroom.showHotspots()"
              [attr.aria-pressed]="showroom.showHotspots()"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">
                {{ showroom.showHotspots() ? 'visibility' : 'visibility_off' }}
              </mat-icon>
              <span>Labels</span>
            </button>

            <button
              type="button"
              (click)="showroom.toggleDirectory()"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              [class.bg-[#faf8f5]]="showroom.directoryOpen()"
              [class.text-[#171513]]="showroom.directoryOpen()"
              [class.bg-white/10]="!showroom.directoryOpen()"
              [class.text-[#faf8f5]]="!showroom.directoryOpen()"
              [class.hover:bg-white/20]="!showroom.directoryOpen()"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">storefront</mat-icon>
              <span>Directory</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class BottomDock {
  protected readonly showroom = inject(ShowroomStore);
  private readonly catalog = inject(CatalogRepository);

  protected readonly zones = this.catalog.getZones();

  protected goToZone(zoneId: ZoneId): void {
    this.showroom.navigateToZone(zoneId);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    if (event.key === 'h' || event.key === 'H') {
      this.showroom.toggleDockCollapsed();
    } else if (event.key === 'Escape') {
      if (this.showroom.selectedProductId()) {
        this.showroom.closeProductDetail();
      } else if (this.showroom.cartOpen()) {
        this.showroom.closeCart();
      } else if (this.showroom.directoryOpen()) {
        this.showroom.closeDirectory();
      }
    }
  }
}
