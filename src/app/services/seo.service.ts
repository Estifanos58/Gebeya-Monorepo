import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export type RobotsDirective = 'index, follow' | 'noindex, follow' | 'noindex, nofollow';

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  robots?: RobotsDirective;
  ogType?: 'website' | 'product' | 'profile';
  image?: string;
  jsonLd?: Record<string, unknown>[];
  rawTitle?: boolean;
}

const DEFAULT_ORIGIN = 'https://gebeya-3d.vercel.app';
const DEFAULT_IMAGE_PATH = '/og-image.png';
const SITE_NAME = 'Gebeya 3D';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  setPageMetadata(config: SeoConfig): void {
    const fullTitle = config.rawTitle
      ? config.title
      : config.title.includes(SITE_NAME)
        ? config.title
        : `${config.title} | ${SITE_NAME}`;

    const origin = this.resolveOrigin();
    const cleanPath = this.normalizePath(config.canonicalPath ?? this.currentPathname());
    const canonicalUrl = `${origin}${cleanPath}`;
    const robots = config.robots ?? 'index, follow';
    const ogType = config.ogType ?? 'website';
    const imageUrl = this.resolveAbsoluteUrl(config.image || DEFAULT_IMAGE_PATH, origin);

    this.title.setTitle(fullTitle);

    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ name: 'robots', content: robots });

    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:type', content: ogType });
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: config.description });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
    this.meta.updateTag({ name: 'twitter:description', content: config.description });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });

    this.updateCanonicalLink(canonicalUrl);
    this.updateJsonLd(config.jsonLd ?? []);
  }

  resolveOrigin(): string {
    const loc = this.document.location;
    if (
      loc &&
      loc.origin &&
      loc.origin !== 'null' &&
      loc.hostname !== 'localhost' &&
      loc.hostname !== '127.0.0.1'
    ) {
      return loc.origin.replace(/\/+$/, '');
    }
    return DEFAULT_ORIGIN;
  }

  private currentPathname(): string {
    const pathname = this.document.location?.pathname || '/';
    return this.normalizePath(pathname);
  }

  private normalizePath(path: string): string {
    const withoutQuery = path.split('?')[0]?.split('#')[0] || '/';
    if (!withoutQuery.startsWith('/')) {
      return `/${withoutQuery}`;
    }
    return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : '/';
  }

  private resolveAbsoluteUrl(urlOrPath: string, origin: string): string {
    if (/^https?:\/\//i.test(urlOrPath)) {
      return urlOrPath;
    }
    const normalized = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
    return `${origin}${normalized}`;
  }

  private updateCanonicalLink(href: string): void {
    const head = this.document.head;
    if (!head) return;
    let link = head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private updateJsonLd(schemas: Record<string, unknown>[]): void {
    const head = this.document.head;
    if (!head) return;

    const existing = head.querySelectorAll('script[data-gebeya-seo="true"]');
    existing.forEach((node) => node.parentNode?.removeChild(node));

    for (const schema of schemas) {
      const script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-gebeya-seo', 'true');
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        ...schema,
      });
      head.appendChild(script);
    }
  }
}
