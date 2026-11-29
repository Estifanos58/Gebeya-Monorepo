import {
  ApplicationConfig,
  ErrorHandler,
  Injectable,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './services/api-client.service';

const EXTENSION_SCHEME_RE = /(?:chrome|moz|safari)-extension:\/\//i;

function isBrowserExtensionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const stack = 'stack' in error && typeof error.stack === 'string' ? error.stack : '';
  const filename =
    'filename' in error && typeof error.filename === 'string' ? error.filename : '';
  return EXTENSION_SCHEME_RE.test(stack) || EXTENSION_SCHEME_RE.test(filename);
}

@Injectable()
class MarketplaceErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    if (isBrowserExtensionError(error)) {
      return;
    }
    super.handleError(error);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: MarketplaceErrorHandler },
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
      }),
    ),
  ],
};
