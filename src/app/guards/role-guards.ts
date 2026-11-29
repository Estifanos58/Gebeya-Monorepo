import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../services/auth-store';

/**
 * Requires any signed-in user (customer or vendor). Redirects guests to /auth/login
 * with returnUrl preserved so post-login routing returns cleanly.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/auth/login'], {
    queryParams: { returnUrl: state.url },
  });
};

/**
 * Requires an approved vendor storefront to enter /vendor/dashboard/*.
 * Guests redirect to /auth/login; customers or pending vendors redirect to /vendor/onboarding.
 */
export const vendorApprovedGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { returnUrl: state.url },
    });
  }
  if (auth.isApprovedVendor()) {
    return true;
  }
  return router.createUrlTree(['/vendor/onboarding']);
};

/**
 * Allows signed-in shoppers or pending vendors to submit/track their store application.
 * Guests are sent to vendor signup first.
 */
export const vendorOnboardingGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/auth/signup'], {
      queryParams: { role: 'vendor', returnUrl: state.url },
    });
  }
  return true;
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { returnUrl: state.url },
    });
  }
  if (auth.currentUser()?.role === 'admin') {
    return true;
  }
  return router.createUrlTree(['/account']);
};

export const deliveryGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { returnUrl: state.url },
    });
  }
  const role = auth.currentUser()?.role;
  if (role === 'delivery' || role === 'admin') {
    return true;
  }
  return router.createUrlTree(['/account']);
};
