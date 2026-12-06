import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import {
  CategorySlug,
  SHOWROOM_TEMPLATE_LABELS,
  ShowroomTemplateId,
} from '../../models/marketplace';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { SeoService } from '../../services/seo.service';
import { ShowroomStore } from '../../services/showroom-store';

const PRESET_BANNERS: readonly { label: string; url: string }[] = [
  { label: 'Atelier Overcoat', url: '/assets/products/shemma-overcoat.jpg' },
  { label: 'Saddlery Leather', url: '/assets/products/saddle-tote.jpg' },
  { label: 'Highland Ceramics', url: '/assets/products/ceramic-amphora.jpg' },
  { label: 'Gold & Jewelry', url: '/assets/products/solstice-cuff.jpg' },
];

@Component({
  selector: 'app-vendor-onboarding',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="mx-auto max-w-[1040px] px-4 py-10 sm:px-6 lg:px-8">
        <!-- ALREADY APPROVED VENDOR -->
        @if (auth.isApprovedVendor() && auth.activeVendor(); as liveVendor) {
          <div
            data-testid="onboarding-approved-card"
            class="rounded-3xl border border-[#1F5E3B]/25 bg-[#FAF8F5] p-8 sm:p-10"
          >
            <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#171513] text-[#E4C992]">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] !leading-[26px]">verified</mat-icon>
            </div>
            <p class="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1F5E3B]">
              Storefront Live on Gebeya
            </p>
            <h1 class="mt-1 font-display text-4xl font-medium text-[#171513]">
              {{ liveVendor.name }} is Approved
            </h1>
            <p class="mt-2 max-w-xl text-sm leading-relaxed text-[#524C44]">
              Your vendor studio, product catalog, 3D GLB asset manager, inventory ledger, and public storefront are active.
            </p>
            <div class="mt-7 flex flex-wrap gap-3">
              <a
                routerLink="/vendor/dashboard"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">dashboard</mat-icon>
                <span>Open Vendor Studio</span>
              </a>
              <a
                [routerLink]="['/stores', liveVendor.slug]"
                class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>View Public Storefront</span>
              </a>
            </div>
          </div>
        } @else if (visiblePendingApp(); as app) {
          <!-- PENDING REVIEW APPLICATION STATUS SCREEN (Phase 1 Confirmed) -->
          <div
            data-testid="onboarding-pending-screen"
            class="rounded-3xl border border-[#171513]/12 bg-[#FAF8F5] overflow-hidden"
          >
            <!-- Branded Banner Preview -->
            <div
              class="relative px-8 py-8 text-[#FAF8F5]"
              [style.backgroundColor]="app.primaryColor"
            >
              <img
                [src]="app.bannerUrl"
                [alt]="app.storeName"
                referrerpolicy="no-referrer"
                class="absolute inset-0 h-full w-full object-cover opacity-25"
              />
              <div class="relative flex flex-wrap items-center justify-between gap-4">
                <div class="flex items-center gap-4">
                  <img
                    [src]="app.logoUrl"
                    [alt]="app.storeName + ' emblem'"
                    referrerpolicy="no-referrer"
                    class="h-16 w-16 rounded-2xl border border-[#FAF8F5]/30 object-cover"
                  />
                  <div>
                    <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E4C992]">
                      Application Status · Pending Editorial Review
                    </p>
                    <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium">
                      {{ app.storeName }}
                    </h1>
                    <p class="text-xs text-[#E7DFD3]">{{ app.origin }} · {{ app.businessRegNumber }}</p>
                  </div>
                </div>

                <!-- Instant Demo Approve Action -->
                <button
                  type="button"
                  data-testid="demo-approve-application-btn"
                  (click)="approveDemo()"
                  class="inline-flex items-center gap-2 rounded-xl bg-[#E4C992] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">verified</mat-icon>
                  <span>Demo Approve &amp; Open Studio</span>
                </button>
              </div>
            </div>

            <div class="p-8 space-y-8">
              <!-- Timeline Progress -->
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-3 border-b border-[#171513]/10 pb-6">
                <div class="flex items-start gap-3">
                  <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] text-[#1F5E3B]">check_circle</mat-icon>
                  <div>
                    <p class="text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]">01. Application Submitted</p>
                    <p class="mt-0.5 text-xs text-[#686259]">Business details and brand dossier received.</p>
                  </div>
                </div>
                <div class="flex items-start gap-3">
                  <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] text-[#B08948]">hourglass_top</mat-icon>
                  <div>
                    <p class="text-xs font-semibold uppercase tracking-[0.12em] text-[#947034]">02. Under Editorial Review</p>
                    <p class="mt-0.5 text-xs text-[#686259]">Verifying craft categories and showroom template.</p>
                  </div>
                </div>
                <div class="flex items-start gap-3">
                  <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] text-[#A89E90]">storefront</mat-icon>
                  <div>
                    <p class="text-xs font-semibold uppercase tracking-[0.12em] text-[#686259]">03. Storefront Live</p>
                    <p class="mt-0.5 text-xs text-[#686259]">Directory listing, 3D showroom, and dashboard unlock.</p>
                  </div>
                </div>
              </div>

              <!-- Submitted Dossier Summary -->
              <dl class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div>
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">Contact Email</dt>
                  <dd class="mt-1 font-medium text-[#171513]">{{ app.email }}</dd>
                </div>
                <div>
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">Business Registration</dt>
                  <dd class="mt-1 font-mono font-medium text-[#171513]">{{ app.businessRegNumber }}</dd>
                </div>
                <div>
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">3D Showroom Style</dt>
                  <dd class="mt-1 font-medium text-[#171513]">{{ templateLabel(app.showroomTemplate) }}</dd>
                </div>
                <div>
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">Fulfillment Lead Time</dt>
                  <dd class="mt-1 font-medium tabular-nums text-[#171513]">{{ app.leadTimeDays }} business days</dd>
                </div>
                <div class="sm:col-span-2">
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">House Description</dt>
                  <dd class="mt-1 leading-relaxed text-[#524C44]">{{ app.description }}</dd>
                </div>
              </dl>

              <div class="rounded-2xl border border-[#B08948]/30 bg-[#F4F1EC] p-4 flex flex-wrap items-center justify-between gap-3">
                <p class="text-xs text-[#524C44]">
                  Frontend Demo Mode: click <strong>Demo Approve &amp; Open Studio</strong> to activate your live storefront in the public Vendor Directory right away.
                </p>
                <button
                  type="button"
                  (click)="editApplicationAgain()"
                  class="text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513] cursor-pointer"
                >
                  Edit Application
                </button>
              </div>
            </div>
          </div>
        } @else {
          <!-- 3-STEP VENDOR ONBOARDING WIZARD -->
          <div class="border-b border-[#171513]/10 pb-6">
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Vendor Onboarding · House Registration
            </p>
            <h1 class="mt-1 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
              Open Your Atelier on Gebeya
            </h1>
            <p class="mt-2 max-w-2xl text-sm text-[#686259]">
              Register your independent brand, define your fulfillment standards, and configure your public storefront and 3D showroom.
            </p>

            <!-- Step Indicators -->
            <div class="mt-6 flex flex-wrap items-center gap-3 text-xs">
              @for (s of [1, 2, 3]; track s) {
                <button
                  type="button"
                  (click)="step.set(s)"
                  class="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-semibold transition-colors cursor-pointer"
                  [class.bg-[#171513]]="step() === s"
                  [class.text-[#FAF8F5]]="step() === s"
                  [class.border-[#171513]]="step() === s"
                  [class.bg-[#FAF8F5]]="step() !== s"
                  [class.text-[#686259]]="step() !== s"
                  [class.border-[#171513]/14]="step() !== s"
                >
                  <span class="tabular-nums">0{{ s }}.</span>
                  <span>{{ s === 1 ? 'Store Identity' : s === 2 ? 'Business & Operations' : 'Branding & 3D Showroom' }}</span>
                </button>
              }
            </div>
          </div>

          <form
            [formGroup]="onboardingForm"
            (ngSubmit)="submitApplication()"
            data-testid="vendor-onboarding-form"
            class="mt-8 rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-8 space-y-6"
          >
            <!-- STEP 1: Store Identity -->
            @if (step() === 1) {
              <div class="space-y-5">
                <h2 class="font-display text-2xl font-medium text-[#171513]">01. Store Identity &amp; Craftsmanship</h2>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="ob-name" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Store / Atelier Name
                    </label>
                    <input
                      id="ob-name"
                      type="text"
                      formControlName="storeName"
                      placeholder="e.g. Sheba Woven Studio"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label for="ob-origin" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      City / Origin
                    </label>
                    <input
                      id="ob-origin"
                      type="text"
                      formControlName="origin"
                      placeholder="Addis Ababa, Ethiopia"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label for="ob-tagline" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Short Editorial Tagline
                  </label>
                  <input
                    id="ob-tagline"
                    type="text"
                    formControlName="tagline"
                    placeholder="Hand-loomed highland apparel and sculptural leather accessories"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label for="ob-desc" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Atelier Story &amp; Description
                  </label>
                  <textarea
                    id="ob-desc"
                    rows="3"
                    formControlName="description"
                    class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3.5 text-sm"
                  ></textarea>
                </div>

                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Marketplace Categories (Select at least one)
                  </p>
                  <div class="mt-2.5 flex flex-wrap gap-2">
                    @for (cat of categories; track cat.slug) {
                      <button
                        type="button"
                        (click)="toggleCategory(cat.slug)"
                        class="rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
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
              </div>
            }

            <!-- STEP 2: Business & Operations -->
            @if (step() === 2) {
              <div class="space-y-5">
                <h2 class="font-display text-2xl font-medium text-[#171513]">02. Business &amp; Fulfillment Details</h2>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="ob-email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Business Contact Email
                    </label>
                    <input
                      id="ob-email"
                      type="email"
                      formControlName="email"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label for="ob-phone" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Operations Phone
                    </label>
                    <input
                      id="ob-phone"
                      type="tel"
                      formControlName="phone"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label for="ob-reg" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Registration / TIN Number
                    </label>
                    <input
                      id="ob-reg"
                      type="text"
                      formControlName="businessRegNumber"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label for="ob-founded" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Year Founded
                    </label>
                    <input
                      id="ob-founded"
                      type="text"
                      formControlName="founded"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label for="ob-lead" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Dispatch Lead Time (Days)
                    </label>
                    <input
                      id="ob-lead"
                      type="number"
                      min="1"
                      max="30"
                      formControlName="leadTimeDays"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label for="ob-return" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Return &amp; Exchange Policy
                  </label>
                  <textarea
                    id="ob-return"
                    rows="2"
                    formControlName="returnPolicy"
                    class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3.5 text-sm"
                  ></textarea>
                </div>
              </div>
            }

            <!-- STEP 3: Branding & 3D Showroom -->
            @if (step() === 3) {
              <div class="space-y-5">
                <h2 class="font-display text-2xl font-medium text-[#171513]">03. Storefront Branding &amp; 3D Showroom</h2>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="ob-template" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      3D Showroom Architectural Style
                    </label>
                    <select
                      id="ob-template"
                      formControlName="showroomTemplate"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm"
                    >
                      @for (tpl of templateOptions; track tpl.id) {
                        <option [value]="tpl.id">{{ tpl.label }}</option>
                      }
                    </select>
                  </div>

                  <div class="grid grid-cols-2 gap-3">
                    <div>
                      <label for="ob-primary" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Primary Surface
                      </label>
                      <input
                        id="ob-primary"
                        type="color"
                        formControlName="primaryColor"
                        class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-1 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label for="ob-secondary" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Accent Color
                      </label>
                      <input
                        id="ob-secondary"
                        type="color"
                        formControlName="secondaryColor"
                        class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-1 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Select Cover Banner &amp; Emblem Preset (or upload below)
                  </p>
                  <div class="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    @for (preset of presetBanners; track preset.url) {
                      <button
                        type="button"
                        (click)="applyBannerPreset(preset.url)"
                        class="overflow-hidden rounded-xl border text-left transition-all cursor-pointer"
                        [class.border-[#B08948]]="onboardingForm.controls.bannerUrl.value === preset.url"
                        [class.ring-2]="onboardingForm.controls.bannerUrl.value === preset.url"
                        [class.ring-[#B08948]/40]="onboardingForm.controls.bannerUrl.value === preset.url"
                        [class.border-[#171513]/12]="onboardingForm.controls.bannerUrl.value !== preset.url"
                      >
                        <img
                          [src]="preset.url"
                          [alt]="preset.label"
                          referrerpolicy="no-referrer"
                          class="h-16 w-full object-cover"
                        />
                        <p class="px-2 py-1.5 text-[11px] font-medium text-[#171513] truncate">{{ preset.label }}</p>
                      </button>
                    }
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="ob-logo-file" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Upload Custom Logo (Optional)
                    </label>
                    <input
                      id="ob-logo-file"
                      type="file"
                      accept="image/*"
                      (change)="onImageSelected($event, 'logoUrl')"
                      class="mt-1.5 block w-full text-xs text-[#686259] file:mr-3 file:rounded-lg file:border-0 file:bg-[#171513] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#FAF8F5]"
                    />
                  </div>
                  <div>
                    <label for="ob-banner-file" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Upload Custom Banner (Optional)
                    </label>
                    <input
                      id="ob-banner-file"
                      type="file"
                      accept="image/*"
                      (change)="onImageSelected($event, 'bannerUrl')"
                      class="mt-1.5 block w-full text-xs text-[#686259] file:mr-3 file:rounded-lg file:border-0 file:bg-[#171513] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#FAF8F5]"
                    />
                  </div>
                </div>
              </div>
            }

            <!-- Wizard Navigation Footer -->
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#171513]/10 pt-5">
              @if (step() > 1) {
                <button
                  type="button"
                  (click)="step.set(step() - 1)"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">arrow_back</mat-icon>
                  <span>Previous</span>
                </button>
              } @else {
                <span></span>
              }

              @if (step() < 3) {
                <button
                  type="button"
                  data-testid="onboarding-next-btn"
                  (click)="step.set(step() + 1)"
                  class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                >
                  <span>Continue</span>
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">arrow_forward</mat-icon>
                </button>
              } @else {
                <button
                  type="submit"
                  data-testid="onboarding-submit-btn"
                  [disabled]="onboardingForm.invalid || selectedCategories().length === 0"
                  class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">send</mat-icon>
                  <span>Submit Store Application</span>
                </button>
              }
            </div>
          </form>
        }
      </section>
    </main>
  `,
})
export class VendorOnboardingPage {
  protected readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Vendor Onboarding',
      description: 'Apply to open an independent 3D luxury storefront on Gebeya 3D.',
      canonicalPath: '/vendor/onboarding',
      robots: 'noindex, nofollow',
    });
  }
  private readonly showroom = inject(ShowroomStore);
  private readonly router = inject(Router);

  protected readonly categories = this.catalog.getCategories();
  protected readonly presetBanners = PRESET_BANNERS;
  protected readonly templateOptions: readonly { id: ShowroomTemplateId; label: string }[] = (
    Object.keys(SHOWROOM_TEMPLATE_LABELS) as ShowroomTemplateId[]
  ).map((id) => ({ id, label: SHOWROOM_TEMPLATE_LABELS[id] }));

  protected readonly step = signal<number>(1);
  protected readonly selectedCategories = signal<CategorySlug[]>(['fashion']);
  protected readonly forceEditMode = signal<boolean>(false);
  protected readonly visiblePendingApp = computed(() =>
    this.forceEditMode() ? null : this.auth.currentApplication(),
  );

  protected readonly onboardingForm = new FormGroup({
    storeName: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    origin: new FormControl<string>('Addis Ababa', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    founded: new FormControl<string>('2026', { nonNullable: true }),
    tagline: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    description: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(12)],
    }),
    email: new FormControl<string>(this.auth.currentUser()?.email ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    phone: new FormControl<string>(this.auth.currentUser()?.phone ?? '+251 911 000 000', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    businessRegNumber: new FormControl<string>('ET-AA-2026-10482', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    leadTimeDays: new FormControl<number>(3, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    returnPolicy: new FormControl<string>(
      '14-day complimentary exchange or refund on unworn pieces in original packaging.',
      { nonNullable: true },
    ),
    primaryColor: new FormControl<string>('#24201D', { nonNullable: true }),
    secondaryColor: new FormControl<string>('#B08948', { nonNullable: true }),
    logoUrl: new FormControl<string>('/assets/products/shemma-overcoat.jpg', { nonNullable: true }),
    bannerUrl: new FormControl<string>('/assets/products/shemma-overcoat.jpg', { nonNullable: true }),
    showroomTemplate: new FormControl<ShowroomTemplateId>('fashion', { nonNullable: true }),
  });

  protected templateLabel(id: ShowroomTemplateId): string {
    return SHOWROOM_TEMPLATE_LABELS[id];
  }

  protected toggleCategory(slug: CategorySlug): void {
    this.selectedCategories.update((list) =>
      list.includes(slug) ? list.filter((c) => c !== slug) : [...list, slug],
    );
  }

  protected applyBannerPreset(url: string): void {
    this.onboardingForm.controls.bannerUrl.setValue(url);
    this.onboardingForm.controls.logoUrl.setValue(url);
  }

  protected onImageSelected(event: Event, controlName: 'logoUrl' | 'bannerUrl'): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.onboardingForm.controls[controlName].setValue(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  protected async submitApplication(): Promise<void> {
    if (this.onboardingForm.invalid || this.selectedCategories().length === 0) return;
    const raw = this.onboardingForm.getRawValue();
    try {
      const app = await this.auth.submitVendorApplicationAsync({
        ...raw,
        categories: this.selectedCategories(),
      });
      if (!app) {
        this.showroom.notify('Could not submit vendor application.');
        return;
      }
      this.forceEditMode.set(false);
      this.showroom.notify('Vendor application submitted for editorial review.');
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected approveDemo(): void {
    const liveVendor = this.auth.approveCurrentApplicationDemo();
    if (liveVendor) {
      this.showroom.notify(`${liveVendor.name} is now live on Gebeya!`);
      void this.router.navigate(['/vendor/dashboard']);
    }
  }

  protected editApplicationAgain(): void {
    const app = this.auth.currentApplication();
    if (!app) return;
    this.onboardingForm.patchValue({
      storeName: app.storeName,
      origin: app.origin,
      founded: app.founded,
      tagline: app.tagline,
      description: app.description,
      email: app.email,
      phone: app.phone,
      businessRegNumber: app.businessRegNumber,
      leadTimeDays: app.leadTimeDays,
      returnPolicy: app.returnPolicy,
      primaryColor: app.primaryColor,
      secondaryColor: app.secondaryColor,
      logoUrl: app.logoUrl,
      bannerUrl: app.bannerUrl,
      showroomTemplate: app.showroomTemplate,
    });
    this.selectedCategories.set([...app.categories]);
    // Reset to step 1 by clearing current user's pending application temporarily via form view
    this.step.set(1);
    this.forceEditMode.set(true);
  }
}
