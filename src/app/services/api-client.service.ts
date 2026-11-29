import { isPlatformBrowser } from '@angular/common';
import {
  HttpClient,
  HttpErrorResponse,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpParams,
  HttpRequest,
} from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { catchError, firstValueFrom, from, shareReplay, switchMap, throwError } from 'rxjs';
import { MARKETPLACE_API_CONFIG } from './marketplace-api';

const ACCESS_TOKEN_STORAGE_KEY = 'gebeya3d_access_token_v1';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly config = inject(MARKETPLACE_API_CONFIG);
  private readonly http = inject(HttpClient, { optional: true });

  readonly accessToken = signal<string | null>(this.readStoredToken());
  readonly activeRequests = signal<number>(0);
  readonly lastError = signal<string | null>(null);

  private refreshInFlight$: ReturnType<typeof from> | null = null;

  get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  get baseUrl(): string | null {
    if (this.isBrowser) {
      const win = window as unknown as { __GEBEYA_API_URL__?: string };
      if (win.__GEBEYA_API_URL__ && win.__GEBEYA_API_URL__.trim()) {
        return win.__GEBEYA_API_URL__.trim().replace(/\/+$/, '');
      }
      const meta = document
        .querySelector('meta[name="gebeya-api-url"]')
        ?.getAttribute('content')
        ?.trim();
      if (meta) {
        return meta.replace(/\/+$/, '');
      }
    }
    return this.config.apiBaseUrl ? this.config.apiBaseUrl.replace(/\/+$/, '') : null;
  }

  get canUseRemoteApi(): boolean {
    return this.isBrowser && Boolean(this.baseUrl) && Boolean(this.http);
  }

  resolveAssetUrl(url: string | undefined): string {
    if (!url) return '';
    if (
      url.startsWith('http://') ||
      url.startsWith('https://') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return url;
    }
    // Backend-uploaded assets (/uploads/...) resolve against backend baseUrl
    if (url.startsWith('/uploads/') && this.baseUrl) {
      return `${this.baseUrl}${url}`;
    }
    return url;
  }

  setAccessToken(token: string | null): void {
    this.accessToken.set(token);
    if (!this.isBrowser) return;
    try {
      if (token) {
        window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  clearSession(): void {
    this.setAccessToken(null);
  }

  async get<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    if (!this.http || !this.baseUrl) {
      throw new Error('Remote API client unavailable');
    }
    let params = new HttpParams();
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          params = params.set(k, String(v));
        }
      }
    }
    return this.track(() =>
      firstValueFrom(
        this.http!.get<T>(this.buildUrl(path), {
          params,
          withCredentials: true,
        }),
      ),
    );
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    if (!this.http || !this.baseUrl) {
      throw new Error('Remote API client unavailable');
    }
    return this.track(() =>
      firstValueFrom(
        this.http!.post<T>(this.buildUrl(path), body ?? {}, {
          withCredentials: true,
        }),
      ),
    );
  }

  async patch<T>(path: string, body?: unknown): Promise<T> {
    if (!this.http || !this.baseUrl) {
      throw new Error('Remote API client unavailable');
    }
    return this.track(() =>
      firstValueFrom(
        this.http!.patch<T>(this.buildUrl(path), body ?? {}, {
          withCredentials: true,
        }),
      ),
    );
  }

  async delete<T>(path: string): Promise<T> {
    if (!this.http || !this.baseUrl) {
      throw new Error('Remote API client unavailable');
    }
    return this.track(() =>
      firstValueFrom(
        this.http!.delete<T>(this.buildUrl(path), {
          withCredentials: true,
        }),
      ),
    );
  }

  async upload<T>(path: string, formData: FormData): Promise<T> {
    if (!this.http || !this.baseUrl) {
      throw new Error('Remote API client unavailable');
    }
    return this.track(() =>
      firstValueFrom(
        this.http!.post<T>(this.buildUrl(path), formData, {
          withCredentials: true,
        }),
      ),
    );
  }

  refreshAccessTokenSingleFlight(): ReturnType<typeof from> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = from(
        this.post<{ accessToken?: string }>('/auth/refresh-token', {}),
      ).pipe(
        switchMap((res) => {
          if (res?.accessToken) {
            this.setAccessToken(res.accessToken);
          }
          this.refreshInFlight$ = null;
          return from([res?.accessToken ?? null]);
        }),
        catchError((err) => {
          this.refreshInFlight$ = null;
          this.clearSession();
          return throwError(() => err);
        }),
        shareReplay(1),
      );
    }
    return this.refreshInFlight$;
  }

  private buildUrl(path: string): string {
    const clean = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${clean}`;
  }

  private async track<T>(fn: () => Promise<T>): Promise<T> {
    this.activeRequests.update((n) => n + 1);
    this.lastError.set(null);
    try {
      return await fn();
    } catch (err) {
      const msg = extractHttpErrorMessage(err);
      this.lastError.set(msg);
      throw err;
    } finally {
      this.activeRequests.update((n) => Math.max(0, n - 1));
    }
  }

  private readStoredToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}

export function extractHttpErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const payload = err.error as { message?: string | string[] } | string | null;
    if (payload && typeof payload === 'object' && 'message' in payload) {
      if (Array.isArray(payload.message)) {
        return payload.message.join(', ');
      }
      if (typeof payload.message === 'string') {
        return payload.message;
      }
    }
    if (typeof payload === 'string' && payload.trim()) {
      return payload;
    }
    return err.message || `Request failed (HTTP ${err.status})`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'Unexpected API error';
}

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  const apiClient = inject(ApiClientService);
  const baseUrl = apiClient.baseUrl;

  if (!baseUrl || !req.url.startsWith(baseUrl)) {
    return next(req);
  }

  const token = apiClient.accessToken();
  const authedReq = req.clone({
    withCredentials: true,
    ...(token ? { setHeaders: { Authorization: `Bearer ${token}` } } : {}),
  });

  const isAuthBypass =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/signup') ||
    req.url.includes('/auth/refresh-token');

  return next(authedReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isAuthBypass &&
        apiClient.accessToken()
      ) {
        return apiClient.refreshAccessTokenSingleFlight().pipe(
          switchMap((nextToken) => {
            const retried = req.clone({
              withCredentials: true,
              ...(nextToken
                ? { setHeaders: { Authorization: `Bearer ${nextToken as string}` } }
                : {}),
            });
            return next(retried);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
