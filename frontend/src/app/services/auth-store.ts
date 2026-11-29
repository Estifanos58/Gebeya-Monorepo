import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { Vendor } from '../models/marketplace';
import {
  AccountRole,
  AuthUser,
  SavedAddress,
  SignupRole,
  StoredCredentialUser,
  VendorApplication,
} from '../models/platform';
import { CatalogRepository } from './catalog';
import { ApiClientService, extractHttpErrorMessage } from './api-client.service';
import { MARKETPLACE_API_CONFIG } from './marketplace-api';
import {
  ApiEnvelope,
  AuthResponse,
  CreateSavedAddressRequest,
  SavedAddressResponse,
  SubmitVendorApplicationRequest,
  VendorApplicationResponse,
} from '../models/api-contracts';

const AUTH_STORAGE_KEY = 'gebeya3d_auth_platform_v1';

export interface AuthResult {
  ok: boolean;
  error?: string;
  user?: AuthUser;
}

export const MIN_PASSWORD_LENGTH = 8;

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  role: SignupRole;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
}

export function splitFullName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export interface AuthApiGateway {
  readonly isRemote: boolean;
  getSeededUsers(): StoredCredentialUser[];
  getSeededApplications(): VendorApplication[];
}

export const DEMO_CUSTOMER_EMAIL = 'selam.customer@gebeya.demo';
export const DEMO_VENDOR_EMAIL = 'atelier.vendor@gebeya.demo';
export const DEMO_PENDING_VENDOR_EMAIL = 'pending.vendor@gebeya.demo';

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function makeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `house-${Date.now().toString(36)}`
  );
}

const SEEDED_USERS: StoredCredentialUser[] = [
  {
    id: 'user-demo-customer',
    name: 'Selamawit Bekele',
    email: DEMO_CUSTOMER_EMAIL,
    password: 'gebeya2026',
    phone: '+251 911 482 190',
    role: 'customer',
    avatarInitials: 'SB',
    isEmailVerified: true,
    isActive: true,
    banned: false,
    isSimulatedDemo: true,
    joinedAt: '2025-09-14T09:30:00Z',
    savedAddresses: [
      {
        id: 'addr-bole-home',
        label: 'Home Residence',
        recipient: 'Selamawit Bekele',
        phone: '+251 911 482 190',
        city: 'Addis Ababa',
        subCity: 'Bole',
        streetAddress: 'Bole Medhanialem Road, Residence 14B',
        postalCode: '1000',
        isDefault: true,
      },
      {
        id: 'addr-kazanchis-studio',
        label: 'Architecture Office',
        recipient: 'Selamawit Bekele',
        phone: '+251 911 482 190',
        city: 'Addis Ababa',
        subCity: 'Kirkos / Kazanchis',
        streetAddress: 'ECA Avenue, Atlas Tower Suite 602',
        postalCode: '1000',
        isDefault: false,
      },
    ],
  },
  {
    id: 'user-demo-vendor',
    name: 'Dawit Haile (Addis Atelier)',
    email: DEMO_VENDOR_EMAIL,
    password: 'gebeya2026',
    phone: '+251 911 820 441',
    role: 'vendor',
    vendorId: 'vendor-addis-atelier',
    avatarInitials: 'AA',
    isEmailVerified: true,
    isActive: true,
    banned: false,
    isSimulatedDemo: true,
    joinedAt: '2025-01-12T08:00:00Z',
    savedAddresses: [
      {
        id: 'addr-addis-atelier-hq',
        label: 'Atelier Dispatch',
        recipient: 'Dawit Haile',
        phone: '+251 911 820 441',
        city: 'Addis Ababa',
        subCity: 'Bole',
        streetAddress: 'Cameroon Street, House 28, Addis Atelier',
        postalCode: '1000',
        isDefault: true,
      },
    ],
  },
  {
    id: 'user-demo-pending',
    name: 'Mekdes Tesfaye',
    email: DEMO_PENDING_VENDOR_EMAIL,
    password: 'gebeya2026',
    phone: '+251 912 339 704',
    role: 'vendor',
    avatarInitials: 'MT',
    isEmailVerified: true,
    isActive: true,
    banned: false,
    isSimulatedDemo: true,
    joinedAt: '2026-04-02T11:15:00Z',
    savedAddresses: [
      {
        id: 'addr-mekdes-studio',
        label: 'Weaving Workshop',
        recipient: 'Mekdes Tesfaye',
        phone: '+251 912 339 704',
        city: 'Addis Ababa',
        subCity: 'Yeka',
        streetAddress: 'Entoto Foothills Craft Compound, Studio 4',
        postalCode: '1000',
        isDefault: true,
      },
    ],
  },
];

const SEEDED_APPLICATIONS: VendorApplication[] = [
  {
    id: 'app-addis-atelier',
    userId: 'user-demo-vendor',
    storeName: 'Addis Atelier',
    storeSlug: 'addis-atelier',
    origin: 'Addis Ababa',
    founded: '2019',
    tagline: 'Architectural Ethiopian tailoring & hand-loomed highland textiles',
    description:
      'Architectural tailoring and contemporary shemma-inspired silhouettes woven in Addis Ababa using highland cotton and silk.',
    categories: ['fashion'],
    email: DEMO_VENDOR_EMAIL,
    phone: '+251 911 820 441',
    businessRegNumber: 'ET-AA-2019-48102',
    leadTimeDays: 3,
    returnPolicy: 'Complimentary 14-day unworn exchange or atelier tailoring adjustment.',
    primaryColor: '#25211E',
    secondaryColor: '#C5A265',
    logoUrl: '/assets/products/shemma-overcoat.jpg',
    bannerUrl: '/assets/products/shemma-overcoat.jpg',
    showroomTemplate: 'fashion',
    status: 'approved',
    submittedAt: '2025-01-10T10:00:00Z',
    reviewedAt: '2025-01-12T08:00:00Z',
    vendorId: 'vendor-addis-atelier',
  },
  {
    id: 'app-entoto-silk-loom',
    userId: 'user-demo-pending',
    storeName: 'Entoto Loom & Clay',
    storeSlug: 'entoto-loom-clay',
    origin: 'Addis Ababa · Entoto',
    founded: '2024',
    tagline: 'Hand-spun cotton resortwear and kiln-fired highland table vessels',
    description:
      'Small-batch textiles and stoneware crafted at the Entoto foothills, uniting natural mineral dyes with architectural homeware.',
    categories: ['fashion', 'home-objects'],
    email: DEMO_PENDING_VENDOR_EMAIL,
    phone: '+251 912 339 704',
    businessRegNumber: 'ET-AA-2024-91044',
    leadTimeDays: 4,
    returnPolicy: '14-day return window for unworn garments and intact ceramic editions.',
    primaryColor: '#2C241E',
    secondaryColor: '#B8874D',
    logoUrl: '/assets/products/ceramic-amphora.jpg',
    bannerUrl: '/assets/products/ceramic-amphora.jpg',
    showroomTemplate: 'general-retail',
    status: 'pending_review',
    submittedAt: '2026-04-02T11:25:00Z',
  },
];

@Injectable({ providedIn: 'root' })
export class LocalMockAuthGateway implements AuthApiGateway {
  readonly isRemote = false;

  getSeededUsers(): StoredCredentialUser[] {
    return SEEDED_USERS.map((u) => ({
      ...u,
      savedAddresses: u.savedAddresses.map((a) => ({ ...a })),
    }));
  }

  getSeededApplications(): VendorApplication[] {
    return SEEDED_APPLICATIONS.map((a) => ({ ...a, categories: [...a.categories] }));
  }
}

export const AUTH_API = new InjectionToken<AuthApiGateway>('AUTH_API', {
  providedIn: 'root',
  factory: () => inject(LocalMockAuthGateway),
});

interface StoredAuthState {
  currentUserId: string | null;
  users: StoredCredentialUser[];
  applications: VendorApplication[];
}

function stripPassword(user: StoredCredentialUser): AuthUser {
  const { password: _ignored, ...safe } = user;
  void _ignored;
  return safe;
}

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authApi = inject(AUTH_API);
  private readonly catalog = inject(CatalogRepository);
  private readonly apiClient = inject(ApiClientService);
  private readonly apiConfig = inject(MARKETPLACE_API_CONFIG);

  private readonly users = signal<StoredCredentialUser[]>(this.authApi.getSeededUsers());
  private readonly currentUserId = signal<string | null>(null);
  readonly applications = signal<VendorApplication[]>(this.authApi.getSeededApplications());

  readonly currentUser = computed<AuthUser | null>(() => {
    const id = this.currentUserId();
    if (!id) return null;
    const found = this.users().find((u) => u.id === id);
    return found ? stripPassword(found) : null;
  });

  readonly isAuthenticated = computed<boolean>(() => this.currentUser() !== null);
  readonly isVendor = computed<boolean>(() => this.currentUser()?.role === 'vendor');
  readonly isCustomer = computed<boolean>(() => this.currentUser()?.role === 'customer');
  readonly isAdmin = computed<boolean>(() => this.currentUser()?.role === 'admin');
  readonly isDelivery = computed<boolean>(() => this.currentUser()?.role === 'delivery');

  readonly currentApplication = computed<VendorApplication | null>(() => {
    const user = this.currentUser();
    if (!user) return null;
    return this.applications().find((app) => app.userId === user.id) ?? null;
  });

  readonly activeVendor = computed<Vendor | null>(() => {
    this.catalog.version();
    const user = this.currentUser();
    if (!user?.vendorId) return null;
    return this.catalog.getVendorById(user.vendorId) ?? null;
  });

  readonly isApprovedVendor = computed<boolean>(() => {
    const user = this.currentUser();
    return Boolean(user && user.role === 'vendor' && user.vendorId && this.activeVendor());
  });

  readonly hasPendingApplication = computed<boolean>(() => {
    const app = this.currentApplication();
    return Boolean(app && app.status !== 'approved');
  });

  readonly defaultAddress = computed<SavedAddress | null>(() => {
    const user = this.currentUser();
    if (!user || user.savedAddresses.length === 0) return null;
    return user.savedAddresses.find((a) => a.isDefault) ?? user.savedAddresses[0];
  });

  constructor() {
    this.hydrate();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.hydrateFromBackend();
    }
  }

  async hydrateFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const meRes = await this.apiClient.get<ApiEnvelope<AuthUser>>('/auth/me');
      if (meRes?.data) {
        this.upsertRemoteUser(meRes.data);
      }
      const appRes = await this.apiClient.get<ApiEnvelope<VendorApplication[]>>(
        '/vendors/applications/me',
      );
      if (Array.isArray(appRes?.data)) {
        this.applications.set(appRes.data);
        this.persist();
      }
    } catch {
      // Token expired and refresh failed -> interceptor cleared session
      if (!this.apiClient.accessToken()) {
        this.currentUserId.set(null);
        this.persist();
      }
    }
  }

  private upsertRemoteUser(user: AuthUser): AuthUser {
    const normalized: StoredCredentialUser = {
      ...user,
      password: '',
      savedAddresses: user.savedAddresses ?? [],
      avatarInitials: user.avatarInitials || makeInitials(user.name),
    };
    this.users.update((list) => {
      const others = list.filter(
        (u) => u.id !== normalized.id && u.email.toLowerCase() !== normalized.email.toLowerCase(),
      );
      return [normalized, ...others];
    });
    this.currentUserId.set(normalized.id);
    this.persist();
    return stripPassword(normalized);
  }

  async signInAsync(email: string, password: string): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi) {
      return this.signIn(email, password);
    }
    try {
      const res = await this.apiClient.post<AuthResponse>('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      if (res.accessToken) {
        this.apiClient.setAccessToken(res.accessToken);
      }
      const user = this.upsertRemoteUser(res.user);
      void this.hydrateFromBackend();
      return { ok: true, user };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async signInAsDemoAsync(preset: 'customer' | 'vendor' | 'pending-vendor'): Promise<AuthResult> {
    const targetEmail =
      preset === 'customer'
        ? DEMO_CUSTOMER_EMAIL
        : preset === 'vendor'
          ? DEMO_VENDOR_EMAIL
          : DEMO_PENDING_VENDOR_EMAIL;
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.signInAsDemo(preset);
    }
    return this.signInAsync(targetEmail, 'gebeya2026');
  }

  async signUpAsync(payload: SignupPayload): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi) {
      return this.signUp(payload);
    }
    try {
      const parts = splitFullName(payload.name);
      const res = await this.apiClient.post<AuthResponse>('/auth/signup', {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        name: payload.name.trim(),
        firstName: payload.firstName?.trim() || parts.firstName,
        lastName: payload.lastName?.trim() || parts.lastName,
        phoneNumber: (payload.phoneNumber ?? payload.phone).trim(),
        role: payload.role,
      });
      if (res.accessToken) {
        this.apiClient.setAccessToken(res.accessToken);
      }
      const rawUser = res.user ?? res.data!;
      const user = this.upsertRemoteUser(rawUser);
      return { ok: true, user };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async signOutAsync(): Promise<void> {
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        await this.apiClient.post('/auth/logout', {});
      } catch {
        // Ignore network errors on sign out
      }
    }
    this.apiClient.clearSession();
    this.signOut();
  }

  async verifyEmailOtpAsync(otp: number): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      if (this.apiConfig.mode === 'remote-api' && this.apiClient.canUseRemoteApi) {
        return { ok: false, error: 'Please sign in to verify your email.' };
      }
      return this.verifyEmailOtp(otp);
    }
    try {
      const res = await this.apiClient.post<ApiEnvelope<AuthUser>>('/auth/verify-otp', { otp });
      const user = this.upsertRemoteUser(res.data);
      return { ok: true, user };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async resendVerificationOtpAsync(): Promise<{ ok: boolean; message?: string; error?: string; demoOtp?: number }> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.resendVerificationOtp();
    }
    if (!this.apiClient.accessToken()) {
      return { ok: false, error: 'Please sign in to request a verification code.' };
    }
    try {
      const res = await this.apiClient.post<{ message?: string }>('/auth/resend-otp', {});
      return { ok: true, message: res?.message ?? 'Verification OTP regenerated.' };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async requestPasswordResetAsync(
    email: string,
  ): Promise<{ ok: boolean; error?: string; resetCode?: string }> {
    if (!this.apiClient.canUseRemoteApi) {
      return this.requestPasswordReset(email);
    }
    try {
      await this.apiClient.post('/auth/forgot-password', {
        email: email.trim().toLowerCase(),
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async completePasswordResetAsync(
    email: string,
    newPassword: string,
    token: string,
  ): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi) {
      return this.completePasswordReset(email, newPassword, token);
    }
    try {
      const q = new URLSearchParams({
        token: token.trim(),
        email: email.trim().toLowerCase(),
      }).toString();
      await this.apiClient.post(`/auth/reset-password?${q}`, { newPassword });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async changePasswordAsync(
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.changePassword(currentPassword, newPassword);
    }
    try {
      await this.apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      return { ok: true, user: this.currentUser() ?? undefined };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async updateProfileAsync(patch: {
    name: string;
    phone: string;
    firstName?: string;
    lastName?: string;
  }): Promise<AuthResult> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.updateProfile(patch);
    }
    try {
      const parts = splitFullName(patch.name);
      const res = await this.apiClient.patch<ApiEnvelope<AuthUser>>('/auth/me', {
        displayName: patch.name.trim(),
        firstName: patch.firstName?.trim() || parts.firstName,
        lastName: patch.lastName?.trim() || parts.lastName,
        phoneNumber: patch.phone.trim(),
      });
      const user = this.upsertRemoteUser(res.data);
      return { ok: true, user };
    } catch (err) {
      return { ok: false, error: extractHttpErrorMessage(err) };
    }
  }

  async saveAddressAsync(
    address: Omit<SavedAddress, 'id'> & { id?: string },
  ): Promise<SavedAddress | null> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.saveAddress(address);
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to save a delivery address.');
    }
    const body: CreateSavedAddressRequest = {
      label: address.label.trim(),
      recipient: address.recipient.trim(),
      phone: address.phone.trim(),
      city: address.city.trim(),
      subCity: address.subCity.trim(),
      streetAddress: address.streetAddress.trim(),
      postalCode: address.postalCode?.trim() || undefined,
      isDefault: address.isDefault,
    };
    const res = address.id
      ? await this.apiClient.patch<SavedAddressResponse>(
          `/auth/addresses/${encodeURIComponent(address.id)}`,
          body,
        )
      : await this.apiClient.post<SavedAddressResponse>('/auth/addresses', body);
    await this.hydrateFromBackend();
    return res.data;
  }

  async setDefaultAddressAsync(addressId: string): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      this.setDefaultAddress(addressId);
      return;
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to update your default address.');
    }
    await this.apiClient.patch(`/auth/addresses/${encodeURIComponent(addressId)}`, {
      isDefault: true,
    });
    await this.hydrateFromBackend();
  }

  async deleteAddressAsync(addressId: string): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      this.deleteAddress(addressId);
      return;
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to delete a saved address.');
    }
    await this.apiClient.delete(`/auth/addresses/${encodeURIComponent(addressId)}`);
    await this.hydrateFromBackend();
  }

  async submitVendorApplicationAsync(
    draft: Omit<VendorApplication, 'id' | 'userId' | 'status' | 'submittedAt' | 'storeSlug'> & {
      storeSlug?: string;
    },
  ): Promise<VendorApplication | null> {
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      return this.submitVendorApplication(draft);
    }
    if (!this.apiClient.accessToken()) {
      throw new Error('Please sign in to submit your vendor application.');
    }
    const body: SubmitVendorApplicationRequest = {
      storeName: draft.storeName,
      storeSlug: draft.storeSlug,
      origin: draft.origin,
      founded: draft.founded,
      tagline: draft.tagline,
      description: draft.description,
      categories: draft.categories,
      email: draft.email,
      phone: draft.phone,
      businessRegNumber: draft.businessRegNumber,
      leadTimeDays: draft.leadTimeDays,
      returnPolicy: draft.returnPolicy,
      primaryColor: draft.primaryColor,
      secondaryColor: draft.secondaryColor,
      logoUrl: draft.logoUrl,
      bannerUrl: draft.bannerUrl,
      showroomTemplate: draft.showroomTemplate,
    };
    const res = await this.apiClient.post<VendorApplicationResponse>(
      '/vendors/applications',
      body,
    );
    if (res?.data) {
      this.applications.update((apps) => [
        res.data,
        ...apps.filter((a) => a.id !== res.data.id),
      ]);
      this.persist();
      return res.data;
    }
    return null;
  }

  private readonly pendingResetCodes = new Map<
    string,
    { code: string; expiresAt: number }
  >();

  signIn(email: string, password: string): AuthResult {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return {
        ok: false,
        error: 'Please enter both your email address and password.',
      };
    }
    const found = this.users().find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.password === password,
    );
    if (!found) {
      return {
        ok: false,
        error: 'Invalid email or password. Use a demo account below or check your credentials.',
      };
    }
    this.currentUserId.set(found.id);
    this.persist();
    return { ok: true, user: stripPassword(found) };
  }

  signInAsDemo(preset: 'customer' | 'vendor' | 'pending-vendor'): AuthResult {
    const targetEmail =
      preset === 'customer'
        ? DEMO_CUSTOMER_EMAIL
        : preset === 'vendor'
          ? DEMO_VENDOR_EMAIL
          : DEMO_PENDING_VENDOR_EMAIL;
    const found = this.users().find((u) => u.email.toLowerCase() === targetEmail);
    if (!found) {
      return { ok: false, error: 'Demo profile unavailable.' };
    }
    this.currentUserId.set(found.id);
    this.persist();
    return { ok: true, user: stripPassword(found) };
  }

  signUp(payload: SignupPayload): AuthResult {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const trimmedName = payload.name.trim();
    if (trimmedName.length < 2) {
      return {
        ok: false,
        error: 'Please provide your full name (at least 2 characters).',
      };
    }
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return {
        ok: false,
        error: 'Please provide a valid email address.',
      };
    }
    if (payload.password.length < MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
      };
    }
    if (this.users().some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please sign in instead.',
      };
    }
    const nameParts = splitFullName(trimmedName);
    const newUser: StoredCredentialUser = {
      id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      firstName: payload.firstName?.trim() || nameParts.firstName,
      lastName: payload.lastName?.trim() || nameParts.lastName,
      email: normalizedEmail,
      password: payload.password,
      phone: (payload.phoneNumber ?? payload.phone).trim() || '+251 911 000 000',
      role: payload.role,
      avatarInitials: makeInitials(trimmedName),
      isEmailVerified: false,
      isActive: true,
      banned: false,
      isSimulatedDemo: false,
      joinedAt: new Date().toISOString(),
      savedAddresses: [],
    };
    this.users.update((list) => [newUser, ...list]);
    this.currentUserId.set(newUser.id);
    this.persist();
    return { ok: true, user: stripPassword(newUser) };
  }

  verifyEmailOtp(otp: number): AuthResult {
    const current = this.currentUser();
    if (!current) return { ok: false, error: 'Not signed in.' };
    if (!Number.isInteger(otp) || otp < 100000 || otp > 999999) {
      return { ok: false, error: 'Please enter a valid 6-digit verification code.' };
    }
    let updated: StoredCredentialUser | null = null;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        updated = { ...u, isEmailVerified: true };
        return updated;
      }),
    );
    this.persist();
    return updated ? { ok: true, user: stripPassword(updated) } : { ok: false };
  }

  resendVerificationOtp(): { ok: boolean; demoOtp?: number } {
    const current = this.currentUser();
    if (!current) return { ok: false };
    return { ok: true, demoOtp: 123456 };
  }

  requestPasswordReset(email: string): { ok: boolean; error?: string; resetCode?: string } {
    const normalized = email.trim().toLowerCase();
    const exists = this.users().some((u) => u.email.toLowerCase() === normalized);
    if (!exists) {
      return {
        ok: false,
        error: 'No Gebeya account was found for this email address.',
      };
    }
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const resetCode = `GBY-${suffix}`;
    this.pendingResetCodes.set(normalized, {
      code: resetCode,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    return { ok: true, resetCode };
  }

  completePasswordReset(email: string, newPassword: string, resetToken?: string): AuthResult {
    const normalized = email.trim().toLowerCase();
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return { ok: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.` };
    }

    const pending = this.pendingResetCodes.get(normalized);
    if (resetToken !== undefined) {
      if (!pending) {
        return { ok: false, error: 'Please request a verification code first.' };
      }
      if (Date.now() > pending.expiresAt) {
        this.pendingResetCodes.delete(normalized);
        return { ok: false, error: 'Verification code expired. Please request a new code.' };
      }
      if (resetToken.trim().toUpperCase() !== pending.code) {
        return { ok: false, error: 'Verification code does not match.' };
      }
    }

    let updatedUser: StoredCredentialUser | null = null;
    this.users.update((list) =>
      list.map((u) => {
        if (u.email.toLowerCase() !== normalized) return u;
        updatedUser = { ...u, password: newPassword };
        return updatedUser;
      }),
    );
    if (!updatedUser) {
      return { ok: false, error: 'Account could not be located.' };
    }
    this.pendingResetCodes.delete(normalized);
    this.persist();
    return { ok: true, user: stripPassword(updatedUser) };
  }

  changePassword(currentPassword: string, newPassword: string): AuthResult {
    const current = this.currentUser();
    if (!current) return { ok: false, error: 'Not signed in.' };
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return { ok: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.` };
    }
    const fullRecord = this.users().find((u) => u.id === current.id);
    if (!fullRecord || fullRecord.password !== currentPassword) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
    let updated: StoredCredentialUser | null = null;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        updated = { ...u, password: newPassword };
        return updated;
      }),
    );
    this.persist();
    return updated ? { ok: true, user: stripPassword(updated) } : { ok: false };
  }

  signOut(): void {
    this.currentUserId.set(null);
    this.persist();
  }

  updateProfile(patch: {
    name: string;
    phone: string;
    firstName?: string;
    lastName?: string;
  }): AuthResult {
    const current = this.currentUser();
    if (!current) return { ok: false, error: 'Not signed in.' };
    const trimmedName = patch.name.trim();
    const parts = splitFullName(trimmedName);
    let updated: StoredCredentialUser | null = null;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        updated = {
          ...u,
          name: trimmedName,
          firstName: patch.firstName?.trim() || parts.firstName,
          lastName: patch.lastName?.trim() || parts.lastName,
          phone: patch.phone.trim(),
          avatarInitials: makeInitials(trimmedName),
        };
        return updated;
      }),
    );
    this.persist();
    return updated ? { ok: true, user: stripPassword(updated) } : { ok: false };
  }

  saveAddress(address: Omit<SavedAddress, 'id'> & { id?: string }): SavedAddress | null {
    const current = this.currentUser();
    if (!current) return null;
    const id = address.id ?? `addr-${Date.now().toString(36)}`;
    let saved: SavedAddress | null = null;

    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        const exists = u.savedAddresses.some((a) => a.id === id);
        const makeDefault = address.isDefault || u.savedAddresses.length === 0;
        const nextEntry: SavedAddress = {
          id,
          label: address.label.trim(),
          recipient: address.recipient.trim(),
          phone: address.phone.trim(),
          city: address.city.trim(),
          subCity: address.subCity.trim(),
          streetAddress: address.streetAddress.trim(),
          postalCode: address.postalCode?.trim() || undefined,
          isDefault: makeDefault,
        };
        saved = nextEntry;
        const base = exists
          ? u.savedAddresses.map((a) => (a.id === id ? nextEntry : a))
          : [...u.savedAddresses, nextEntry];
        const normalized = makeDefault
          ? base.map((a) => ({ ...a, isDefault: a.id === id }))
          : base;
        return { ...u, savedAddresses: normalized };
      }),
    );
    this.persist();
    return saved;
  }

  setDefaultAddress(addressId: string): void {
    const current = this.currentUser();
    if (!current) return;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        return {
          ...u,
          savedAddresses: u.savedAddresses.map((a) => ({
            ...a,
            isDefault: a.id === addressId,
          })),
        };
      }),
    );
    this.persist();
  }

  deleteAddress(addressId: string): void {
    const current = this.currentUser();
    if (!current) return;
    this.users.update((list) =>
      list.map((u) => {
        if (u.id !== current.id) return u;
        const filtered = u.savedAddresses.filter((a) => a.id !== addressId);
        if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
          filtered[0] = { ...filtered[0], isDefault: true };
        }
        return { ...u, savedAddresses: filtered };
      }),
    );
    this.persist();
  }

  /**
   * Submits a new vendor onboarding application (puts user in `pending_review` state).
   */
  submitVendorApplication(
    draft: Omit<VendorApplication, 'id' | 'userId' | 'status' | 'submittedAt' | 'storeSlug'> & {
      storeSlug?: string;
    },
  ): VendorApplication | null {
    const current = this.currentUser();
    if (!current) return null;

    const existing = this.applications().find((a) => a.userId === current.id);
    const storeSlug = makeSlug(draft.storeSlug || draft.storeName);
    const nextApp: VendorApplication = {
      ...draft,
      id: existing?.id ?? `app-${Date.now().toString(36)}`,
      userId: current.id,
      storeSlug,
      status: 'pending_review',
      submittedAt: new Date().toISOString(),
    };

    this.applications.update((apps) => {
      const others = apps.filter((a) => a.userId !== current.id);
      return [nextApp, ...others];
    });

    // Upgrade account role to vendor so onboarding/status navigation reflects application
    this.users.update((list) =>
      list.map((u) => (u.id === current.id ? { ...u, role: 'vendor' } : u)),
    );
    this.persist();
    return nextApp;
  }

  /**
   * Instant Demo Approve action: transitions a pending application to `approved`,
   * provisions a live Vendor storefront in CatalogRepository, and links it to the user.
   */
  approveCurrentApplicationDemo(): Vendor | null {
    const current = this.currentUser();
    const app = this.currentApplication();
    if (!current || !app) return null;

    const existingSlugConflict = this.catalog.getVendorBySlug(app.storeSlug);
    const uniqueSlug =
      existingSlugConflict && existingSlugConflict.id !== app.vendorId
        ? `${app.storeSlug}-${Date.now().toString(36).slice(-3)}`
        : app.storeSlug;
    const vendorId = app.vendorId ?? `vendor-${uniqueSlug}`;

    const liveVendor: Vendor = {
      id: vendorId,
      slug: uniqueSlug,
      name: app.storeName,
      description: app.description,
      tagline: app.tagline,
      origin: app.origin,
      founded: app.founded || '2026',
      logoUrl: app.logoUrl || '/assets/products/shemma-overcoat.jpg',
      bannerUrl: app.bannerUrl || '/assets/products/ceramic-amphora.jpg',
      categories: app.categories.length > 0 ? [...app.categories] : ['fashion'],
      primaryColor: app.primaryColor || '#25211E',
      secondaryColor: app.secondaryColor || '#B08948',
      showroomEnabled: true,
      showroomTemplate: app.showroomTemplate,
      featuredProductIds: [],
      isFeaturedInAtrium: false,
      rating: 4.9,
      verified: true,
      verificationNote: 'Approved locally via Gebeya Demo Onboarding',
      createdAt: new Date().toISOString().slice(0, 10),
      email: app.email,
      phone: app.phone,
      businessRegNumber: app.businessRegNumber,
      leadTimeDays: app.leadTimeDays,
      returnPolicy: app.returnPolicy,
    };

    const created = this.catalog.upsertVendor(liveVendor);

    this.applications.update((apps) =>
      apps.map((a) =>
        a.id === app.id
          ? {
              ...a,
              status: 'approved',
              storeSlug: uniqueSlug,
              vendorId: created.id,
              reviewedAt: new Date().toISOString(),
            }
          : a,
      ),
    );

    this.users.update((list) =>
      list.map((u) =>
        u.id === current.id ? { ...u, role: 'vendor', vendorId: created.id } : u,
      ),
    );
    this.persist();
    return created;
  }

  private hydrate(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredAuthState>;
      if (Array.isArray(parsed.users) && parsed.users.length > 0) {
        // Ensure seeded demo accounts remain available alongside newly signed-up accounts
        const byEmail = new Map<string, StoredCredentialUser>();
        for (const seed of this.authApi.getSeededUsers()) {
          byEmail.set(seed.email.toLowerCase(), seed);
        }
        for (const saved of parsed.users) {
          if (saved && typeof saved.email === 'string') {
            byEmail.set(saved.email.toLowerCase(), saved);
          }
        }
        this.users.set(Array.from(byEmail.values()));
      }
      if (Array.isArray(parsed.applications) && parsed.applications.length > 0) {
        const byId = new Map<string, VendorApplication>();
        for (const seed of this.authApi.getSeededApplications()) {
          byId.set(seed.id, seed);
        }
        for (const saved of parsed.applications) {
          if (saved && typeof saved.id === 'string') {
            byId.set(saved.id, saved);
          }
        }
        this.applications.set(Array.from(byId.values()));
      }
      if (typeof parsed.currentUserId === 'string') {
        this.currentUserId.set(parsed.currentUserId);
      }
    } catch {
      // Ignore malformed auth storage
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const payload: StoredAuthState = {
        currentUserId: this.currentUserId(),
        users: this.users(),
        applications: this.applications(),
      };
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }
}
