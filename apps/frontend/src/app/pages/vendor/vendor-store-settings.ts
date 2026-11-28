import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import {
  CategorySlug,
  SHOWROOM_TEMPLATE_LABELS,
  ShowroomTemplateId,
} from '../../models/marketplace';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { ShowroomStore } from '../../services/showroom-store';

@Component({
  selector: 'app-vendor-store-settings',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-store-settings-page" class="space-y-6 pb-10">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Brand &amp; Storefront Identity
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Store Management
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Update your storefront description, logo, banner, palette, and 3D showroom style. Edits publish live to your public house page.
          </p>
        </div>

        @if (vendor(); as v) {
          <a
            [routerLink]="['/stores', v.slug]"
            data-testid="store-settings-view-public"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">open_in_new</mat-icon>
            <span>Open Public Storefront</span>
          </a>
        }
      </header>

      <!-- LIVE STOREFRONT HERO PREVIEW -->
      <section
        class="relative overflow-hidden rounded-3xl border border-[#171513]/12 text-[#FAF8F5]"
        [style.backgroundColor]="storeForm.controls.primaryColor.value"
      >
        <img
          [src]="storeForm.controls.bannerUrl.value"
          [alt]="storeForm.controls.name.value + ' banner preview'"
          referrerpolicy="no-referrer"
          class="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div class="relative flex flex-wrap items-center gap-5 px-7 py-8">
          <img
            [src]="storeForm.controls.logoUrl.value"
            [alt]="storeForm.controls.name.value + ' logo'"
            referrerpolicy="no-referrer"
            class="h-18 w-18 rounded-2xl border-2 object-cover shrink-0"
            [style.borderColor]="storeForm.controls.secondaryColor.value"
          />
          <div class="min-w-0 flex-1">
            <p
              class="text-[11px] font-semibold uppercase tracking-[0.22em]"
              [style.color]="storeForm.controls.secondaryColor.value"
            >
              Live Preview · {{ storeForm.controls.origin.value }} · Est. {{ storeForm.controls.founded.value }}
            </p>
            <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium truncate">
              {{ storeForm.controls.name.value || 'Your Atelier Name' }}
            </h2>
            <p class="mt-1 max-w-2xl text-xs text-[#E7DFD3]">
              {{ storeForm.controls.tagline.value || storeForm.controls.description.value }}
            </p>
          </div>
        </div>
      </section>

      <!-- SETTINGS FORM -->
      <form
        [formGroup]="storeForm"
        (ngSubmit)="saveStore()"
        class="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        <div class="xl:col-span-7 space-y-6">
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <h2 class="font-display text-2xl font-medium text-[#171513]">House Profile</h2>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label for="st-name" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Store Name
                </label>
                <input
                  id="st-name"
                  type="text"
                  formControlName="name"
                  data-testid="store-settings-name"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>
              <div>
                <label for="st-origin" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Origin / City
                </label>
                <input
                  id="st-origin"
                  type="text"
                  formControlName="origin"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label for="st-tagline" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Editorial Tagline
              </label>
              <input
                id="st-tagline"
                type="text"
                formControlName="tagline"
                data-testid="store-settings-tagline"
                class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
              />
            </div>

            <div>
              <label for="st-desc" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Storefront Description
              </label>
              <textarea
                id="st-desc"
                rows="3"
                formControlName="description"
                data-testid="store-settings-description"
                class="mt-1.5 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] p-3.5 text-sm"
              ></textarea>
            </div>

            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Craft Categories
              </p>
              <div class="mt-2 flex flex-wrap gap-2">
                @for (cat of categories; track cat.slug) {
                  <button
                    type="button"
                    (click)="toggleCategory(cat.slug)"
                    class="rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                    [class.bg-[#171513]]="selectedCategories().includes(cat.slug)"
                    [class.text-[#FAF8F5]]="selectedCategories().includes(cat.slug)"
                    [class.border-[#171513]]="selectedCategories().includes(cat.slug)"
                    [class.border-[#171513]/15]="!selectedCategories().includes(cat.slug)"
                  >
                    {{ cat.name }}
                  </button>
                }
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <h2 class="font-display text-2xl font-medium text-[#171513]">Operations &amp; Policies</h2>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label for="st-founded" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Founded
                </label>
                <input
                  id="st-founded"
                  type="text"
                  formControlName="founded"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label for="st-lead" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Lead Time (Days)
                </label>
                <input
                  id="st-lead"
                  type="number"
                  min="1"
                  max="30"
                  formControlName="leadTimeDays"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label for="st-phone" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Studio Phone
                </label>
                <input
                  id="st-phone"
                  type="tel"
                  formControlName="phone"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label for="st-return" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Return &amp; Tailoring Policy
              </label>
              <textarea
                id="st-return"
                rows="2"
                formControlName="returnPolicy"
                class="mt-1.5 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] p-3 text-xs"
              ></textarea>
            </div>
          </section>
        </div>

        <!-- BRANDING & MEDIA COLUMN -->
        <div class="xl:col-span-5 space-y-6">
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <h2 class="font-display text-2xl font-medium text-[#171513]">Visual Branding &amp; 3D Showroom</h2>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="st-primary" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Primary Surface
                </label>
                <input
                  id="st-primary"
                  type="color"
                  formControlName="primaryColor"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] p-1 cursor-pointer"
                />
              </div>
              <div>
                <label for="st-secondary" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Accent Brass / Gold
                </label>
                <input
                  id="st-secondary"
                  type="color"
                  formControlName="secondaryColor"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] p-1 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label for="st-template" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                3D Showroom Template
              </label>
              <select
                id="st-template"
                formControlName="showroomTemplate"
                class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              >
                @for (tpl of templateOptions; track tpl.id) {
                  <option [value]="tpl.id">{{ tpl.label }}</option>
                }
              </select>
            </div>

            <div>
              <label for="st-logo-url" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Logo Image URL or Upload
              </label>
              <input
                id="st-logo-url"
                type="text"
                formControlName="logoUrl"
                class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              />
              <input
                type="file"
                accept="image/*"
                (change)="onImageUpload($event, 'logoUrl')"
                class="mt-2 block w-full text-[11px] text-[#686259] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#171513] file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#FAF8F5]"
              />
            </div>

            <div>
              <label for="st-banner-url" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Banner Image URL or Upload
              </label>
              <input
                id="st-banner-url"
                type="text"
                formControlName="bannerUrl"
                class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              />
              <input
                type="file"
                accept="image/*"
                (change)="onImageUpload($event, 'bannerUrl')"
                class="mt-2 block w-full text-[11px] text-[#686259] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#171513] file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#FAF8F5]"
              />
            </div>

            <button
              type="submit"
              data-testid="store-settings-save-btn"
              [disabled]="storeForm.invalid || selectedCategories().length === 0"
              class="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">save</mat-icon>
              <span>Publish Storefront Updates</span>
            </button>
          </section>
        </div>
      </form>
    </div>
  `,
})
export class VendorStoreSettingsPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly showroom = inject(ShowroomStore);

  protected readonly categories = this.catalog.getCategories();
  protected readonly templateOptions = (
    Object.keys(SHOWROOM_TEMPLATE_LABELS) as ShowroomTemplateId[]
  ).map((id) => ({ id, label: SHOWROOM_TEMPLATE_LABELS[id] }));

  protected readonly vendor = computed(() => this.auth.activeVendor());
  protected readonly selectedCategories = signal<CategorySlug[]>(['fashion']);

  protected readonly storeForm = new FormGroup({
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    origin: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    founded: new FormControl<string>('2024', { nonNullable: true }),
    tagline: new FormControl<string>('', { nonNullable: true }),
    description: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    phone: new FormControl<string>('', { nonNullable: true }),
    leadTimeDays: new FormControl<number>(3, { nonNullable: true }),
    returnPolicy: new FormControl<string>('', { nonNullable: true }),
    primaryColor: new FormControl<string>('#25211E', { nonNullable: true }),
    secondaryColor: new FormControl<string>('#B08948', { nonNullable: true }),
    showroomTemplate: new FormControl<ShowroomTemplateId>('fashion', { nonNullable: true }),
    logoUrl: new FormControl<string>('/assets/products/shemma-overcoat.jpg', { nonNullable: true }),
    bannerUrl: new FormControl<string>('/assets/products/shemma-overcoat.jpg', { nonNullable: true }),
  });

  ngOnInit(): void {
    const v = this.vendor();
    if (!v) return;
    this.storeForm.patchValue({
      name: v.name,
      origin: v.origin,
      founded: v.founded,
      tagline: v.tagline ?? '',
      description: v.description,
      phone: v.phone ?? '',
      leadTimeDays: v.leadTimeDays ?? 3,
      returnPolicy:
        v.returnPolicy ??
        '14-day complimentary exchange or refund on unworn pieces in original packaging.',
      primaryColor: v.primaryColor,
      secondaryColor: v.secondaryColor,
      showroomTemplate: v.showroomTemplate,
      logoUrl: v.logoUrl,
      bannerUrl: v.bannerUrl,
    });
    this.selectedCategories.set([...v.categories]);
  }

  protected toggleCategory(slug: CategorySlug): void {
    this.selectedCategories.update((list) =>
      list.includes(slug) ? list.filter((c) => c !== slug) : [...list, slug],
    );
  }

  protected onImageUpload(event: Event, controlName: 'logoUrl' | 'bannerUrl'): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.storeForm.controls[controlName].setValue(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  protected async saveStore(): Promise<void> {
    const current = this.vendor();
    if (!current || this.storeForm.invalid || this.selectedCategories().length === 0) return;
    const raw = this.storeForm.getRawValue();
    try {
      await this.catalog.upsertVendorRemote({
        ...current,
        name: raw.name.trim(),
        origin: raw.origin.trim(),
        founded: raw.founded.trim() || current.founded,
        tagline: raw.tagline.trim(),
        description: raw.description.trim(),
        phone: raw.phone.trim(),
        leadTimeDays: Math.max(1, Number(raw.leadTimeDays) || 3),
        returnPolicy: raw.returnPolicy.trim(),
        primaryColor: raw.primaryColor,
        secondaryColor: raw.secondaryColor,
        showroomTemplate: raw.showroomTemplate,
        logoUrl: raw.logoUrl.trim() || current.logoUrl,
        bannerUrl: raw.bannerUrl.trim() || current.bannerUrl,
        categories: [...this.selectedCategories()],
      });
      this.showroom.notify('Storefront branding published live across Gebeya.');
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }
}
