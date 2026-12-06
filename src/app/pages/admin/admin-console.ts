import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import {
  ApiEnvelope,
  CategoriesResponse,
  CategoryResponse,
} from '../../models/api-contracts';
import { CategoryDefinition, Vendor } from '../../models/marketplace';
import { AuthUser, VendorApplication } from '../../models/platform';
import { ApiClientService, extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { SeoService } from '../../services/seo.service';
import { ShowroomStore } from '../../services/showroom-store';

type AdminTab = 'applications' | 'users' | 'stores' | 'categories' | 'activities';

interface AdminActivityLog {
  id: string;
  level?: string;
  message: string;
  context?: string;
  actorEmail?: string;
  actorRole?: string;
  createdAt?: string;
}

@Component({
  selector: 'app-admin-console',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main data-testid="admin-console-page" class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
        <div class="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Platform Governance
              </p>
              <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
                Gebeya Admin Console
              </h1>
              <p class="mt-1 text-xs text-[#686259]">
                Review vendor applications, moderate users and storefronts, manage categories, and inspect audit logs.
              </p>
            </div>

            <div class="flex items-center gap-2.5">
              <button
                type="button"
                (click)="refreshAll()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948] cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">refresh</mat-icon>
                <span>Refresh</span>
              </button>
              <a
                routerLink="/account"
                class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
              >
                <span>Account</span>
              </a>
              <button
                type="button"
                (click)="signOut()"
                class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">logout</mat-icon>
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          <div class="mt-7 flex flex-wrap gap-1 border-t border-[#171513]/8 pt-4" role="tablist">
            @for (tab of tabs; track tab.id) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === tab.id"
                (click)="activeTab.set(tab.id)"
                class="inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                [class.bg-[#171513]]="activeTab() === tab.id"
                [class.text-[#FAF8F5]]="activeTab() === tab.id"
                [class.text-[#686259]]="activeTab() !== tab.id"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">{{ tab.icon }}</mat-icon>
                <span>{{ tab.label }}</span>
              </button>
            }
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        @if (errorMessage(); as err) {
          <div role="alert" class="rounded-2xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-4 py-3 text-xs text-[#722323]">
            {{ err }}
          </div>
        }

        <!-- VENDOR APPLICATIONS -->
        @if (activeTab() === 'applications') {
          <div class="space-y-4">
            @if (applications().length === 0) {
              <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-10 text-center text-xs text-[#686259]">
                No vendor applications found.
              </div>
            } @else {
              @for (app of applications(); track app.id) {
                <article class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
                  <div class="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
                        {{ app.status }} · {{ app.origin }}
                      </p>
                      <h2 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
                        {{ app.storeName }}
                      </h2>
                      <p class="text-xs text-[#686259]">
                        {{ app.email }} · {{ app.phone }} · Reg {{ app.businessRegNumber }}
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      @if (app.status !== 'approved') {
                        <button
                          type="button"
                          (click)="reviewApplication(app, 'approved')"
                          class="rounded-xl bg-[#1F5E3B] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] cursor-pointer"
                        >
                          Approve
                        </button>
                      }
                      <button
                        type="button"
                        (click)="reviewApplication(app, 'changes_requested')"
                        class="rounded-xl border border-[#B08948]/50 px-3.5 py-2 text-xs font-semibold text-[#947034] cursor-pointer"
                      >
                        Request Changes
                      </button>
                      @if (app.status !== 'rejected') {
                        <button
                          type="button"
                          (click)="reviewApplication(app, 'rejected')"
                          class="rounded-xl border border-[#8C2F2F]/35 px-3.5 py-2 text-xs font-semibold text-[#8C2F2F] cursor-pointer"
                        >
                          Reject
                        </button>
                      }
                    </div>
                  </div>
                  <p class="text-xs leading-relaxed text-[#524C44]">{{ app.description }}</p>
                </article>
              }
            }
          </div>
        }

        <!-- USERS -->
        @if (activeTab() === 'users') {
          <div class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
            <div class="overflow-x-auto">
              <table class="w-full min-w-[680px] text-left text-xs">
                <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                  <tr>
                    <th class="px-5 py-3">User</th>
                    <th class="px-4 py-3">Role</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-5 py-3 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#171513]/8">
                  @for (u of users(); track u.id) {
                    <tr>
                      <td class="px-5 py-3.5">
                        <p class="font-medium text-[#171513]">{{ u.name }}</p>
                        <p class="text-[11px] text-[#686259]">{{ u.email }}</p>
                      </td>
                      <td class="px-4 py-3.5 uppercase tracking-[0.1em] font-semibold">{{ u.role }}</td>
                      <td class="px-4 py-3.5">
                        <span [class.text-[#8C2F2F]]="u.banned" [class.text-[#1F5E3B]]="!u.banned">
                          {{ u.banned ? 'Banned' : 'Active' }}
                        </span>
                      </td>
                      <td class="px-5 py-3.5 text-right">
                        @if (u.banned) {
                          <button
                            type="button"
                            (click)="toggleUserBan(u, false)"
                            class="rounded-lg border border-[#1F5E3B]/40 px-3 py-1.5 text-[11px] font-semibold text-[#1F5E3B] cursor-pointer"
                          >
                            Unban
                          </button>
                        } @else {
                          <button
                            type="button"
                            (click)="toggleUserBan(u, true)"
                            class="rounded-lg border border-[#8C2F2F]/35 px-3 py-1.5 text-[11px] font-semibold text-[#8C2F2F] cursor-pointer"
                          >
                            Ban
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- STORES -->
        @if (activeTab() === 'stores') {
          <div class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
            <div class="overflow-x-auto">
              <table class="w-full min-w-[680px] text-left text-xs">
                <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                  <tr>
                    <th class="px-5 py-3">Storefront</th>
                    <th class="px-4 py-3">Origin</th>
                    <th class="px-4 py-3">Verified</th>
                    <th class="px-5 py-3 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#171513]/8">
                  @for (s of stores(); track s.id) {
                    <tr>
                      <td class="px-5 py-3.5">
                        <p class="font-medium text-[#171513]">{{ s.name }}</p>
                        <p class="text-[11px] text-[#686259]">/{{ s.slug }}</p>
                      </td>
                      <td class="px-4 py-3.5 text-[#524C44]">{{ s.origin }}</td>
                      <td class="px-4 py-3.5">{{ s.verified ? 'Yes' : 'No' }}</td>
                      <td class="px-5 py-3.5 text-right">
                        @if ($any(s).banned) {
                          <button
                            type="button"
                            (click)="toggleStoreBan(s, false)"
                            class="rounded-lg border border-[#1F5E3B]/40 px-3 py-1.5 text-[11px] font-semibold text-[#1F5E3B] cursor-pointer"
                          >
                            Unban Store
                          </button>
                        } @else {
                          <button
                            type="button"
                            (click)="toggleStoreBan(s, true)"
                            class="rounded-lg border border-[#8C2F2F]/35 px-3 py-1.5 text-[11px] font-semibold text-[#8C2F2F] cursor-pointer"
                          >
                            Ban Store
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- CATEGORIES -->
        @if (activeTab() === 'categories') {
          <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div class="lg:col-span-7 space-y-3">
              @for (cat of categories(); track cat.id) {
                <div class="flex items-center justify-between rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-4 text-xs">
                  <div>
                    <p class="font-semibold text-[#171513]">{{ cat.name }} ({{ cat.shortLabel }})</p>
                    <p class="font-mono text-[11px] text-[#686259]">{{ cat.slug }}</p>
                  </div>
                  <button
                    type="button"
                    (click)="editCategory(cat)"
                    class="rounded-lg border border-[#171513]/15 px-3 py-1.5 text-[11px] font-semibold text-[#171513] cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              }
            </div>
            <form
              [formGroup]="categoryForm"
              (ngSubmit)="saveCategory()"
              class="lg:col-span-5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4 self-start"
            >
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                {{ editingCategoryId() ? 'Edit Category' : 'Create Category' }}
              </h2>
              <div>
                <label for="cat-slug" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Slug</label>
                <input id="cat-slug" type="text" formControlName="slug" class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs" />
              </div>
              <div>
                <label for="cat-name" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Name</label>
                <input id="cat-name" type="text" formControlName="name" class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="cat-short" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Short Label</label>
                  <input id="cat-short" type="text" formControlName="shortLabel" class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs" />
                </div>
                <div>
                  <label for="cat-accent" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Accent Hex</label>
                  <input id="cat-accent" type="color" formControlName="accentHex" class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-1" />
                </div>
              </div>
              <div>
                <label for="cat-tagline" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Tagline</label>
                <input id="cat-tagline" type="text" formControlName="tagline" class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs" />
              </div>
              <div>
                <label for="cat-desc" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Description</label>
                <textarea id="cat-desc" rows="2" formControlName="description" class="mt-1 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3 text-xs"></textarea>
              </div>
              <div class="flex gap-2">
                <button
                  type="submit"
                  [disabled]="categoryForm.invalid"
                  class="flex-1 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] disabled:opacity-45 cursor-pointer"
                >
                  {{ editingCategoryId() ? 'Update Category' : 'Create Category' }}
                </button>
                @if (editingCategoryId()) {
                  <button
                    type="button"
                    (click)="cancelCategoryEdit()"
                    class="rounded-xl border border-[#171513]/15 px-4 py-2.5 text-xs font-semibold text-[#686259] cursor-pointer"
                  >
                    Cancel
                  </button>
                }
              </div>
            </form>
          </div>
        }

        <!-- ACTIVITY LOGS -->
        @if (activeTab() === 'activities') {
          <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] divide-y divide-[#171513]/8">
            @for (log of activities(); track log.id) {
              <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                <div>
                  <p class="font-medium text-[#171513]">{{ log.message }}</p>
                  <p class="text-[11px] text-[#686259]">
                    {{ log.context ?? 'System' }} · {{ log.actorEmail ?? 'anonymous' }}
                  </p>
                </div>
                <span class="font-mono text-[11px] text-[#686259]">{{ log.createdAt ?? '' }}</span>
              </div>
            }
          </div>
        }
      </section>
    </main>
  `,
})
export class AdminConsolePage implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly auth = inject(AuthStore);
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Admin Console',
      description: 'Gebeya 3D platform administration console.',
      canonicalPath: '/admin',
      robots: 'noindex, nofollow',
    });
  }
  private readonly showroom = inject(ShowroomStore);
  private readonly router = inject(Router);

  protected readonly tabs: readonly { id: AdminTab; label: string; icon: string }[] = [
    { id: 'applications', label: 'Applications', icon: 'assignment' },
    { id: 'users', label: 'Users', icon: 'group' },
    { id: 'stores', label: 'Stores', icon: 'storefront' },
    { id: 'categories', label: 'Categories', icon: 'category' },
    { id: 'activities', label: 'Activity Logs', icon: 'history' },
  ];

  protected readonly activeTab = signal<AdminTab>('applications');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly applications = signal<VendorApplication[]>([]);
  protected readonly users = signal<AuthUser[]>([]);
  protected readonly stores = signal<Vendor[]>([]);
  protected readonly categories = signal<CategoryDefinition[]>([]);
  protected readonly activities = signal<AdminActivityLog[]>([]);
  protected readonly editingCategoryId = signal<string | null>(null);

  protected readonly categoryForm = new FormGroup({
    slug: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    shortLabel: new FormControl<string>('', { nonNullable: true }),
    tagline: new FormControl<string>('', { nonNullable: true }),
    description: new FormControl<string>('', { nonNullable: true }),
    accentHex: new FormControl<string>('#B08948', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.refreshAll();
  }

  protected async refreshAll(): Promise<void> {
    if (!this.api.canUseRemoteApi || !this.api.accessToken()) return;
    this.errorMessage.set(null);
    try {
      const [appsRes, usersRes, storesRes, catsRes, actRes] = await Promise.all([
        this.api.get<ApiEnvelope<VendorApplication[]>>('/admin/vendor-applications'),
        this.api.get<ApiEnvelope<AuthUser[]>>('/admin/users'),
        this.api.get<ApiEnvelope<Vendor[]>>('/admin/store'),
        this.api.get<CategoriesResponse>('/categories'),
        this.api.get<ApiEnvelope<AdminActivityLog[]>>('/admin/activities'),
      ]);
      if (Array.isArray(appsRes?.data)) this.applications.set(appsRes.data);
      if (Array.isArray(usersRes?.data)) this.users.set(usersRes.data);
      if (Array.isArray(storesRes?.data)) this.stores.set(storesRes.data);
      if (Array.isArray(catsRes?.data)) this.categories.set(catsRes.data);
      if (Array.isArray(actRes?.data)) this.activities.set(actRes.data);
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async reviewApplication(
    app: VendorApplication,
    status: 'approved' | 'changes_requested' | 'rejected',
  ): Promise<void> {
    try {
      await this.api.post(
        `/admin/vendor-applications/${encodeURIComponent(app.uuid ?? app.id)}/review`,
        { status },
      );
      this.showroom.notify(`Application for ${app.storeName} marked as ${status}.`);
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async toggleUserBan(user: AuthUser, ban: boolean): Promise<void> {
    try {
      const id = encodeURIComponent(user.uuid ?? user.id);
      await this.api.post(`/admin/user/${ban ? 'ban' : 'unban'}/${id}`, {});
      this.showroom.notify(`${user.name} ${ban ? 'banned' : 'unbanned'}.`);
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async toggleStoreBan(store: Vendor, ban: boolean): Promise<void> {
    try {
      const id = encodeURIComponent((store as Vendor & { uuid?: string }).uuid ?? store.id);
      await this.api.post(`/admin/store/${ban ? 'ban' : 'unban'}/${id}`, {});
      this.showroom.notify(`${store.name} ${ban ? 'banned' : 'unbanned'}.`);
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected editCategory(cat: CategoryDefinition): void {
    this.editingCategoryId.set((cat as CategoryDefinition & { uuid?: string }).uuid ?? cat.id);
    this.categoryForm.patchValue({
      slug: cat.slug,
      name: cat.name,
      shortLabel: cat.shortLabel ?? '',
      tagline: cat.tagline,
      description: cat.description ?? '',
      accentHex: cat.accentHex || '#B08948',
    });
  }

  protected cancelCategoryEdit(): void {
    this.editingCategoryId.set(null);
    this.categoryForm.reset({
      slug: '',
      name: '',
      shortLabel: '',
      tagline: '',
      description: '',
      accentHex: '#B08948',
    });
  }

  protected async saveCategory(): Promise<void> {
    if (this.categoryForm.invalid) return;
    const raw = this.categoryForm.getRawValue();
    try {
      const editId = this.editingCategoryId();
      if (editId) {
        await this.api.patch<CategoryResponse>(`/categories/${encodeURIComponent(editId)}`, raw);
        this.showroom.notify('Category updated.');
      } else {
        await this.api.post<CategoryResponse>('/categories', raw);
        this.showroom.notify('Category created.');
      }
      this.cancelCategoryEdit();
      await this.refreshAll();
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOutAsync();
    void this.router.navigate(['/']);
  }
}
