import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AccountRole, SignupRole } from '../../models/platform';
import { AuthStore, DEMO_CUSTOMER_EMAIL, DEMO_PENDING_VENDOR_EMAIL, DEMO_VENDOR_EMAIL } from '../../services/auth-store';
import { SeoService } from '../../services/seo.service';
import { ShowroomStore } from '../../services/showroom-store';

type AuthMode = 'login' | 'signup' | 'forgot';

@Component({
  selector: 'app-auth-page',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main data-testid="auth-page" class="min-h-[calc(100vh-4rem)] bg-[#F4F1EC] text-[#171513]">
      <section class="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:py-14 lg:px-8">
        <div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          <!-- Left: Editorial Identity & One-Click Demo Access -->
          <div class="flex flex-col justify-between rounded-3xl bg-[#171513] p-8 sm:p-10 text-[#FAF8F5] lg:col-span-5">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E4C992]">
                Gebeya Multi-Vendor Platform
              </p>
              <h1 class="mt-3 font-display text-4xl sm:text-5xl font-medium leading-[1.08] text-balance text-[#FAF8F5]">
                @if (mode() === 'signup') {
                  Join Addis Ababa's Curated 3D Marketplace
                } @else if (mode() === 'forgot') {
                  Restore Access to Your Account
                } @else {
                  Welcome Back to the Grand Atrium
                }
              </h1>
              <p class="mt-4 text-sm leading-relaxed text-[#D8CFC2]">
                Manage personal collections, saved delivery addresses, and live order tracking—or open your own atelier storefront with interactive 3D GLB product previews.
              </p>

              <dl class="mt-8 grid grid-cols-2 gap-4 border-t border-[#FAF8F5]/12 pt-6 text-xs">
                <div>
                  <dt class="text-[11px] uppercase tracking-[0.14em] text-[#A89E90]">Resident Houses</dt>
                  <dd class="mt-1 font-display text-2xl text-[#FAF8F5] tabular-nums">52+ Ateliers</dd>
                </div>
                <div>
                  <dt class="text-[11px] uppercase tracking-[0.14em] text-[#A89E90]">3D Commerce</dt>
                  <dd class="mt-1 font-display text-2xl text-[#FAF8F5]">glTF 2.0 Ready</dd>
                </div>
              </dl>
            </div>

            <!-- One-Click Demo Accounts Panel -->
            <div class="mt-10 border-t border-[#FAF8F5]/12 pt-6">
              <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E4C992]">
                One-Click Demo Accounts
              </p>
              <p class="mt-1 text-xs text-[#BFB5A7]">
                Explore every customer and vendor role immediately without creating credentials.
              </p>

              <div class="mt-4 space-y-2.5">
                <button
                  type="button"
                  data-testid="demo-login-customer"
                  (click)="loginDemo('customer')"
                  class="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#FAF8F5]/15 bg-[#FAF8F5]/6 px-4 py-3 text-left transition-colors hover:border-[#E4C992]/70 hover:bg-[#FAF8F5]/10 cursor-pointer"
                >
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-[#FAF8F5]">Shopper Demo · Selamawit Bekele</p>
                    <p class="truncate text-[11px] text-[#BFB5A7]">{{ demoCustomerEmail }} · Orders, Wishlist &amp; Addresses</p>
                  </div>
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] shrink-0 text-[#E4C992]">
                    arrow_forward
                  </mat-icon>
                </button>

                <button
                  type="button"
                  data-testid="demo-login-vendor"
                  (click)="loginDemo('vendor')"
                  class="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E4C992]/35 bg-[#E4C992]/10 px-4 py-3 text-left transition-colors hover:border-[#E4C992] hover:bg-[#E4C992]/16 cursor-pointer"
                >
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-[#FAF8F5]">Flagship Vendor · Addis Atelier</p>
                    <p class="truncate text-[11px] text-[#E7DFD3]">{{ demoVendorEmail }} · Full Vendor Studio &amp; 3D Assets</p>
                  </div>
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] shrink-0 text-[#E4C992]">
                    dashboard
                  </mat-icon>
                </button>

                <button
                  type="button"
                  data-testid="demo-login-pending"
                  (click)="loginDemo('pending-vendor')"
                  class="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#FAF8F5]/15 bg-[#FAF8F5]/6 px-4 py-3 text-left transition-colors hover:border-[#E4C992]/70 hover:bg-[#FAF8F5]/10 cursor-pointer"
                >
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-[#FAF8F5]">Pending Vendor · Entoto Loom &amp; Clay</p>
                    <p class="truncate text-[11px] text-[#BFB5A7]">{{ demoPendingEmail }} · Review Status &amp; Demo Approve</p>
                  </div>
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] shrink-0 text-[#E4C992]">
                    pending_actions
                  </mat-icon>
                </button>
              </div>
            </div>
          </div>

          <!-- Right: Interactive Reactive Auth Forms -->
          <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-8 sm:p-10 lg:col-span-7 flex flex-col justify-center">
            <!-- Mode Switcher Tabs -->
            <div class="inline-flex self-start items-center gap-1 rounded-xl bg-[#F4F1EC] p-1 border border-[#171513]/8">
              <a
                routerLink="/auth/login"
                data-testid="auth-tab-login"
                class="whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                [class.bg-[#171513]]="mode() === 'login'"
                [class.text-[#FAF8F5]]="mode() === 'login'"
                [class.text-[#686259]]="mode() !== 'login'"
              >
                Sign In
              </a>
              <a
                routerLink="/auth/signup"
                data-testid="auth-tab-signup"
                class="whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                [class.bg-[#171513]]="mode() === 'signup'"
                [class.text-[#FAF8F5]]="mode() === 'signup'"
                [class.text-[#686259]]="mode() !== 'signup'"
              >
                Create Account
              </a>
              <a
                routerLink="/auth/forgot-password"
                data-testid="auth-tab-forgot"
                class="whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                [class.bg-[#171513]]="mode() === 'forgot'"
                [class.text-[#FAF8F5]]="mode() === 'forgot'"
                [class.text-[#686259]]="mode() !== 'forgot'"
              >
                Reset Password
              </a>
            </div>

            @if (errorMessage(); as err) {
              <div
                role="alert"
                data-testid="auth-error-banner"
                class="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-4 py-3 text-xs text-[#722323]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] shrink-0">error_outline</mat-icon>
                <span>{{ err }}</span>
              </div>
            }

            @if (successMessage(); as msg) {
              <div
                role="status"
                data-testid="auth-success-banner"
                class="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#1F5E3B]/30 bg-[#1F5E3B]/8 px-4 py-3 text-xs text-[#194D30]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] shrink-0">check_circle</mat-icon>
                <span>{{ msg }}</span>
              </div>
            }

            <!-- SIGN IN FORM -->
            @if (mode() === 'login') {
              <form
                [formGroup]="loginForm"
                (ngSubmit)="submitLogin()"
                class="mt-7 space-y-5"
                data-testid="login-form"
              >
                <div>
                  <h2 class="font-display text-3xl font-medium text-[#171513]">Sign in to Gebeya</h2>
                  <p class="mt-1 text-xs text-[#686259]">
                    Enter your customer or vendor credentials to continue.
                  </p>
                </div>

                <div>
                  <label for="login-email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    formControlName="email"
                    placeholder="you@domain.com"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                  />
                </div>

                <div>
                  <div class="flex items-center justify-between">
                    <label for="login-password" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Password
                    </label>
                    <a
                      routerLink="/auth/forgot-password"
                      class="text-xs font-medium text-[#947034] hover:text-[#171513]"
                    >
                      Forgot password?
                    </a>
                  </div>
                  <div class="relative mt-1.5">
                    <input
                      id="login-password"
                      [type]="showPassword() ? 'text' : 'password'"
                      formControlName="password"
                      placeholder="Enter password"
                      class="h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] pl-3.5 pr-11 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                    />
                    <button
                      type="button"
                      (click)="showPassword.set(!showPassword())"
                      [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                      class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#686259] hover:text-[#171513] cursor-pointer"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">
                        {{ showPassword() ? 'visibility_off' : 'visibility' }}
                      </mat-icon>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="login-submit-btn"
                  [disabled]="loginForm.invalid"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">login</mat-icon>
                  <span>Sign In</span>
                </button>
              </form>
            }

            <!-- SIGN UP FORM (Customer or Vendor) -->
            @if (mode() === 'signup') {
              <form
                [formGroup]="signupForm"
                (ngSubmit)="submitSignup()"
                class="mt-7 space-y-5"
                data-testid="signup-form"
              >
                <div>
                  <h2 class="font-display text-3xl font-medium text-[#171513]">Create Your Account</h2>
                  <p class="mt-1 text-xs text-[#686259]">
                    Choose a shopper account or register as an independent vendor house.
                  </p>
                </div>

                <!-- Role Selector -->
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Account role">
                  <button
                    type="button"
                    data-testid="signup-role-customer"
                    (click)="selectSignupRole('customer')"
                    class="flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors cursor-pointer"
                    [class.border-[#171513]]="signupForm.controls.role.value === 'customer'"
                    [class.bg-[#F4F1EC]]="signupForm.controls.role.value === 'customer'"
                    [class.border-[#171513]/14]="signupForm.controls.role.value !== 'customer'"
                  >
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] mt-0.5 text-[#B08948]">
                      shopping_bag
                    </mat-icon>
                    <div>
                      <p class="text-xs font-semibold uppercase tracking-[0.1em] text-[#171513]">Shopper Account</p>
                      <p class="mt-0.5 text-[11px] text-[#686259]">
                        Track orders, save wishlists, and store delivery addresses.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="signup-role-vendor"
                    (click)="selectSignupRole('vendor')"
                    class="flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors cursor-pointer"
                    [class.border-[#171513]]="signupForm.controls.role.value === 'vendor'"
                    [class.bg-[#F4F1EC]]="signupForm.controls.role.value === 'vendor'"
                    [class.border-[#171513]/14]="signupForm.controls.role.value !== 'vendor'"
                  >
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] mt-0.5 text-[#B08948]">
                      storefront
                    </mat-icon>
                    <div>
                      <p class="text-xs font-semibold uppercase tracking-[0.1em] text-[#171513]">Vendor House</p>
                      <p class="mt-0.5 text-[11px] text-[#686259]">
                        Register your brand, upload 3D GLB assets, and sell on Gebeya.
                      </p>
                    </div>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="signup-name" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Full Name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      formControlName="name"
                      placeholder="e.g. Tigist Abebe"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                    />
                  </div>
                  <div>
                    <label for="signup-phone" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Phone Number
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      formControlName="phone"
                      placeholder="+251 911 234 567"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="signup-email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Email Address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      formControlName="email"
                      placeholder="name@atelier.com"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                    />
                  </div>
                  <div>
                    <label for="signup-password" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Password (min 8 chars)
                    </label>
                    <div class="relative mt-1.5">
                      <input
                        id="signup-password"
                        [type]="showPassword() ? 'text' : 'password'"
                        formControlName="password"
                        placeholder="Create a password"
                        class="h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] pl-3.5 pr-11 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                      />
                      <button
                        type="button"
                        (click)="showPassword.set(!showPassword())"
                        [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                        class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#686259] hover:text-[#171513] cursor-pointer"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">
                          {{ showPassword() ? 'visibility_off' : 'visibility' }}
                        </mat-icon>
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="signup-submit-btn"
                  [disabled]="signupForm.invalid"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">
                    person_add
                  </mat-icon>
                  <span>
                    {{ signupForm.controls.role.value === 'vendor' ? 'Continue to Vendor Onboarding' : 'Create Shopper Account' }}
                  </span>
                </button>
              </form>
            }

            <!-- FORGOT PASSWORD FORM -->
            @if (mode() === 'forgot') {
              <div class="mt-7 space-y-5" data-testid="forgot-form">
                <div>
                  <h2 class="font-display text-3xl font-medium text-[#171513]">Password Recovery</h2>
                  <p class="mt-1 text-xs text-[#686259]">
                    Enter your registered email to verify your account and set a new password locally.
                  </p>
                </div>

                @if (!resetCodeSent()) {
                  <form [formGroup]="forgotEmailForm" (ngSubmit)="submitForgotEmail()" class="space-y-4">
                    <div>
                      <label for="forgot-email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Account Email
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        formControlName="email"
                        placeholder="selam.customer@gebeya.demo"
                        class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                      />
                    </div>
                    <button
                      type="submit"
                      data-testid="forgot-request-btn"
                      [disabled]="forgotEmailForm.invalid"
                      class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">mail</mat-icon>
                      <span>Send Verification Code</span>
                    </button>
                  </form>
                } @else {
                  <form [formGroup]="resetPasswordForm" (ngSubmit)="submitNewPassword()" class="space-y-4">
                    <div class="rounded-2xl border border-[#B08948]/35 bg-[#F4F1EC] p-4 text-xs text-[#524C44]">
                      Demo verification code generated for <strong>{{ forgotEmailForm.controls.email.value }}</strong>:
                      <span class="ml-1 font-mono font-semibold text-[#171513]">{{ demoResetCode() }}</span>
                    </div>
                    <div>
                      <label for="reset-code" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Verification Code
                      </label>
                      <input
                        id="reset-code"
                        type="text"
                        formControlName="code"
                        class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm font-mono text-[#171513]"
                      />
                    </div>
                    <div>
                      <label for="new-password" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        New Password (min 8 chars)
                      </label>
                      <input
                        id="new-password"
                        type="password"
                        formControlName="newPassword"
                        class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513]"
                      />
                    </div>
                    <button
                      type="submit"
                      data-testid="forgot-confirm-btn"
                      [disabled]="resetPasswordForm.invalid"
                      class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">lock_reset</mat-icon>
                      <span>Update Password</span>
                    </button>
                  </form>
                }
              </div>
            }
          </div>
        </div>
      </section>
    </main>
  `,
})
export class AuthPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly demoCustomerEmail = DEMO_CUSTOMER_EMAIL;
  protected readonly demoVendorEmail = DEMO_VENDOR_EMAIL;
  protected readonly demoPendingEmail = DEMO_PENDING_VENDOR_EMAIL;

  private readonly routeMode = toSignal(
    this.route.data.pipe(map((d) => (d['authMode'] as AuthMode) ?? 'login')),
    { initialValue: 'login' as AuthMode },
  );

  private readonly returnUrl = toSignal(
    this.route.queryParamMap.pipe(map((p) => p.get('returnUrl'))),
    { initialValue: null },
  );

  protected readonly mode = computed<AuthMode>(() => this.routeMode());
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly resetCodeSent = signal<boolean>(false);
  protected readonly demoResetCode = signal<string>('');
  protected readonly showPassword = signal<boolean>(false);

  constructor() {
    effect(() => {
      const m = this.mode();
      const title =
        m === 'signup' ? 'Create Account' : m === 'forgot' ? 'Reset Password' : 'Sign In';
      this.seo.setPageMetadata({
        title,
        description: 'Sign in or create a Gebeya 3D customer or vendor account.',
        robots: 'noindex, nofollow',
      });
    });

    effect(() => {
      this.mode();
      this.errorMessage.set(null);
      this.showPassword.set(false);
    });
  }

  protected readonly loginForm = new FormGroup({
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(4)],
    }),
  });

  protected readonly signupForm = new FormGroup({
    role: new FormControl<SignupRole>(
      this.route.snapshot.queryParamMap.get('role') === 'vendor' ? 'vendor' : 'customer',
      { nonNullable: true },
    ),
    name: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    phone: new FormControl<string>('+251 911 ', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });

  protected readonly forgotEmailForm = new FormGroup({
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  protected readonly resetPasswordForm = new FormGroup({
    code: new FormControl<string>('GBY-8492', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    newPassword: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });

  protected selectSignupRole(role: SignupRole): void {
    this.signupForm.controls.role.setValue(role);
  }

  protected async loginDemo(preset: 'customer' | 'vendor' | 'pending-vendor'): Promise<void> {
    this.errorMessage.set(null);
    const res = await this.auth.signInAsDemoAsync(preset);
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Could not sign in.');
      return;
    }
    this.showroom.notify(`Signed in as ${res.user?.name}`);
    this.navigateAfterAuth();
  }

  protected async submitLogin(): Promise<void> {
    if (this.loginForm.invalid) return;
    this.errorMessage.set(null);
    const { email, password } = this.loginForm.getRawValue();
    const res = await this.auth.signInAsync(email, password);
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Sign in failed.');
      return;
    }
    this.showroom.notify(`Welcome back, ${res.user?.name}`);
    this.navigateAfterAuth();
  }

  protected async submitSignup(): Promise<void> {
    if (this.signupForm.invalid) return;
    this.errorMessage.set(null);
    const raw = this.signupForm.getRawValue();
    const res = await this.auth.signUpAsync(raw);
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Could not create account.');
      return;
    }
    this.showroom.notify(`Account created for ${res.user?.name}`);
    if (raw.role === 'vendor') {
      void this.router.navigate(['/vendor/onboarding']);
    } else {
      this.navigateAfterAuth();
    }
  }

  protected async submitForgotEmail(): Promise<void> {
    if (this.forgotEmailForm.invalid) return;
    this.errorMessage.set(null);
    const res = await this.auth.requestPasswordResetAsync(
      this.forgotEmailForm.controls.email.value,
    );
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Account not found.');
      return;
    }
    this.demoResetCode.set(res.resetCode ?? '');
    if (res.resetCode) {
      this.resetPasswordForm.controls.code.setValue(res.resetCode);
    } else {
      this.resetPasswordForm.controls.code.setValue('');
    }
    this.resetCodeSent.set(true);
    this.successMessage.set(
      res.resetCode
        ? 'Verification code generated. Enter your new password below.'
        : 'Password reset instructions sent to your email. Enter your reset token and new password below.',
    );
  }

  protected async submitNewPassword(): Promise<void> {
    if (this.resetPasswordForm.invalid) return;
    this.errorMessage.set(null);
    const { code, newPassword } = this.resetPasswordForm.getRawValue();
    const email = this.forgotEmailForm.controls.email.value;
    const res = await this.auth.completePasswordResetAsync(email, newPassword, code);
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Could not update password.');
      return;
    }
    this.resetCodeSent.set(false);
    this.successMessage.set('Password updated successfully. You may now sign in.');
    this.loginForm.controls.email.setValue(email);
    this.loginForm.controls.password.setValue('');
    void this.router.navigate(['/auth/login']);
  }

  private navigateAfterAuth(): void {
    const ret = this.returnUrl();
    if (ret && ret.startsWith('/')) {
      void this.router.navigateByUrl(ret);
      return;
    }
    if (this.auth.isAdmin()) {
      void this.router.navigate(['/admin']);
    } else if (this.auth.isDelivery()) {
      void this.router.navigate(['/delivery']);
    } else if (this.auth.isApprovedVendor()) {
      void this.router.navigate(['/vendor/dashboard']);
    } else if (this.auth.hasPendingApplication()) {
      void this.router.navigate(['/vendor/onboarding']);
    } else {
      void this.router.navigate(['/account']);
    }
  }
}
