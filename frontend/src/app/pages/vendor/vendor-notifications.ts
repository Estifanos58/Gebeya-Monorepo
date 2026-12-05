import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { VendorNotificationType } from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

type NotifFilter = 'all' | 'unread' | VendorNotificationType;

@Component({
  selector: 'app-vendor-notifications',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-notifications-page" class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Studio Alerts
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Notifications
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Order arrivals, low-stock alerts, 3D GLB validation updates, and storefront notices.
          </p>
        </div>

        @if (unreadCount() > 0) {
          <button
            type="button"
            (click)="markAllRead()"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948] cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">done_all</mat-icon>
            <span>Mark All Read ({{ unreadCount() }})</span>
          </button>
        }
      </header>

      <!-- FILTER TABS -->
      <div class="inline-flex flex-wrap gap-1 rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-1 text-xs">
        @for (f of filters; track f.id) {
          <button
            type="button"
            (click)="activeFilter.set(f.id)"
            class="rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer"
            [class.bg-[#171513]]="activeFilter() === f.id"
            [class.text-[#FAF8F5]]="activeFilter() === f.id"
            [class.text-[#686259]]="activeFilter() !== f.id"
          >
            {{ f.label }}
          </button>
        }
      </div>

      <!-- NOTIFICATION LIST -->
      @if (filteredNotifications().length === 0) {
        <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-10 text-center text-xs text-[#686259]">
          You are all caught up. No notifications in this category.
        </div>
      } @else {
        <div class="space-y-3">
          @for (item of filteredNotifications(); track item.id) {
            <article
              class="flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 transition-colors"
              [class.border-[#B08948]/45]="!item.read"
              [class.bg-[#FAF8F5]]="!item.read"
              [class.border-[#171513]/10]="item.read"
              [class.bg-[#FAF8F5]/70]="item.read"
            >
              <div class="flex items-start gap-3.5 min-w-0 flex-1">
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  [class.bg-[#171513]]="!item.read"
                  [class.text-[#E4C992]]="!item.read"
                  [class.bg-[#F4F1EC]]="item.read"
                  [class.text-[#686259]]="item.read"
                >
                  <mat-icon class="!text-[19px] !w-[19px] !h-[19px] !leading-[19px]">
                    {{ iconFor(item.type) }}
                  </mat-icon>
                </div>

                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <h2 class="text-sm font-semibold text-[#171513]">{{ item.title }}</h2>
                    @if (!item.read) {
                      <span class="h-2 w-2 rounded-full bg-[#B08948]" aria-label="Unread"></span>
                    }
                  </div>
                  <p class="mt-1 text-xs leading-relaxed text-[#524C44]">{{ item.message }}</p>
                  <p class="mt-1.5 text-[11px] text-[#686259]">{{ formatDate(item.createdAt) }}</p>
                </div>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                @if (item.routeTarget) {
                  <a
                    [routerLink]="item.routeTarget"
                    class="rounded-lg border border-[#171513]/15 px-3 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948]"
                  >
                    Open
                  </a>
                }
                <button
                  type="button"
                  (click)="toggleRead(item.id)"
                  class="rounded-lg border border-[#171513]/15 px-3 py-1.5 text-[11px] font-medium text-[#686259] hover:text-[#171513] cursor-pointer"
                >
                  {{ item.read ? 'Mark Unread' : 'Mark Read' }}
                </button>
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class VendorNotificationsPage {
  private readonly auth = inject(AuthStore);
  protected readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly filters: readonly { id: NotifFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'unread', label: 'Unread' },
    { id: 'order', label: 'Orders' },
    { id: 'low_stock', label: 'Low Stock' },
    { id: 'asset', label: '3D Assets' },
    { id: 'store', label: 'Storefront' },
  ];

  protected readonly activeFilter = signal<NotifFilter>('all');

  protected readonly allNotifications = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getNotificationsForVendor(v.id) : [];
  });

  protected readonly unreadCount = computed(
    () => this.allNotifications().filter((n) => !n.read).length,
  );

  protected readonly filteredNotifications = computed(() => {
    const f = this.activeFilter();
    return this.allNotifications().filter((n) => {
      if (f === 'all') return true;
      if (f === 'unread') return !n.read;
      return n.type === f;
    });
  });

  protected iconFor(type: VendorNotificationType): string {
    switch (type) {
      case 'order':
        return 'local_shipping';
      case 'low_stock':
        return 'warning_amber';
      case 'asset':
        return 'view_in_ar';
      case 'store':
        return 'storefront';
    }
  }

  protected formatDate(iso: string): string {
    return iso.slice(0, 16).replace('T', ' ');
  }

  protected async toggleRead(id: string): Promise<void> {
    const res = await this.studio.toggleNotificationReadAsync(id);
    if (!res.ok) {
      this.showroom.notify(res.error ?? 'Could not update notification status.');
      return;
    }
    this.showroom.notify(res.read ? 'Notification marked as read.' : 'Notification marked as unread.');
  }

  protected async markAllRead(): Promise<void> {
    const v = this.auth.activeVendor();
    if (!v) return;
    const res = await this.studio.markAllNotificationsReadAsync(v.id);
    if (!res.ok) {
      this.showroom.notify(res.error ?? 'Could not mark notifications as read.');
      return;
    }
    this.showroom.notify('All vendor notifications marked as read.');
  }
}
