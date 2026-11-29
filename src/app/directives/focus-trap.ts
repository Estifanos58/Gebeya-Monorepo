import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Directive,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
} from '@angular/core';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Accessible modal/drawer keyboard focus trap.
 * Captures the previously focused element, focuses the first interactive control inside
 * the host container, loops Tab / Shift+Tab within the container, and restores focus on destroy.
 */
@Directive({
  selector: '[appFocusTrap]',
  host: {
    '(keydown)': 'onKeydown($event)',
  },
})
export class FocusTrapDirective implements AfterViewInit, OnDestroy {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private previouslyFocused: HTMLElement | null = null;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      this.previouslyFocused = active;
    }

    const focusables = this.getFocusableElements();
    if (focusables.length > 0 && !this.hostRef.nativeElement.contains(active)) {
      focusables[0].focus();
    }
  }

  ngOnDestroy(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.previouslyFocused && document.contains(this.previouslyFocused)) {
      this.previouslyFocused.focus();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusables = this.getFocusableElements();
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !this.hostRef.nativeElement.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !this.hostRef.nativeElement.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  private getFocusableElements(): HTMLElement[] {
    const host = this.hostRef.nativeElement as HTMLElement;
    const nodes = host.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    return Array.from(nodes).filter(
      (el) => el.offsetParent !== null || el.getBoundingClientRect().width > 0,
    );
  }
}
