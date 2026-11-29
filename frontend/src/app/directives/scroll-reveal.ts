import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * Lightweight, SSR-safe, compositor-only scroll reveal directive.
 * - Immediately visible on SSR, reduced-motion, or elements already inside the initial viewport
 *   so above-the-fold content never stalls or flickers.
 * - Automatically attaches to the nearest `[data-scroll-container]` ancestor when present
 *   (e.g., independent desktop dashboard workspace scroll) or falls back to the browser viewport.
 */
@Directive({
  selector: '[appScrollReveal]',
  host: {
    class: 'gebeya-reveal',
    '[class.is-revealed]': 'revealed()',
    '[style.transition-delay.ms]': 'revealDelay()',
  },
})
export class ScrollRevealDirective {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly revealDelay = input<number>(0);
  protected readonly revealed = signal<boolean>(true);

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        this.revealed.set(true);
        return;
      }

      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced || typeof IntersectionObserver === 'undefined') {
        this.revealed.set(true);
        return;
      }

      const node = this.el.nativeElement;
      const scrollRoot = node.closest<HTMLElement>('[data-scroll-container]');
      const rootRect = scrollRoot
        ? scrollRoot.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };
      const nodeRect = node.getBoundingClientRect();

      // Zero-latency guarantee: elements already in or near the viewport stay immediately revealed.
      if (nodeRect.top <= rootRect.bottom - 12) {
        this.revealed.set(true);
        return;
      }

      this.revealed.set(false);

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting || entry.boundingClientRect.top <= rootRect.bottom) {
              this.revealed.set(true);
              observer.disconnect();
              break;
            }
          }
        },
        {
          root: scrollRoot && this.isActuallyScrollable(scrollRoot) ? scrollRoot : null,
          rootMargin: '0px 0px -24px 0px',
          threshold: 0.04,
        },
      );

      observer.observe(node);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private isActuallyScrollable(container: HTMLElement): boolean {
    const style = window.getComputedStyle(container);
    return (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      container.scrollHeight > container.clientHeight + 4
    );
  }
}
