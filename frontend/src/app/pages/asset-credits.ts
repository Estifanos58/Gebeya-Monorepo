import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { SELLER_ASSET_UPLOAD_SPEC } from '../models/asset-management';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';

interface DisplayRegisterAsset {
  filename: string;
  lodFilename?: string | null;
  category: string;
  title: string;
  creator: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  triangles: number;
  lodTriangles?: number | null;
  fullBytes: number;
  lodBytes?: number | null;
  hasLod?: boolean;
  modelRepresentation?: string;
  modifications?: string[];
  sha256?: string;
}

interface DisplayRegisterPayload {
  schemaVersion: string;
  pipeline: string;
  generatedAt: string;
  description: string;
  assets: DisplayRegisterAsset[];
}

interface TryOnAvatarAsset {
  id: string;
  name: string;
  originNote: string;
  file: string;
  lodFile?: string | null;
  hasLod?: boolean;
  fullBytes: number;
  lodBytes?: number | null;
  triangles: number;
  lodTriangles?: number | null;
  boneCount: number;
  skeletonId: string;
  source: string;
  sourceUrl: string;
  creator: string;
  license: string;
  licenseUrl: string;
  modelRepresentation?: string;
  modifications?: string[];
  sha256?: string;
}

interface TryOnGarmentAsset {
  id: string;
  slot: string;
  filename: string;
  lodFilename?: string | null;
  title: string;
  creator: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  triangles: number;
  lodTriangles?: number | null;
  fullBytes: number;
  lodBytes?: number | null;
  hasLod?: boolean;
  skeletonId: string;
  modelRepresentation?: string;
  modifications?: string[];
  sha256?: string;
}

interface TryOnRegisterPayload {
  schemaVersion: string;
  pipeline: string;
  canonicalSkeletonId: string;
  canonicalRigVersion: string;
  generatedAt: string;
  description: string;
  avatars: TryOnAvatarAsset[];
  garments: TryOnGarmentAsset[];
}

type CreditCategory = 'all' | 'avatars' | 'garments' | 'display';

interface CreditEntry {
  key: string;
  group: 'avatars' | 'garments' | 'display';
  groupLabel: string;
  subLabel: string;
  title: string;
  creator: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  representation: string;
  fullBytes: number;
  lodBytes: number | null;
  triangles: number;
  lodTriangles: number | null;
  hasLod: boolean;
  modifications: string[];
  filename: string;
}

@Component({
  selector: 'app-asset-credits',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <!-- Editorial Header -->
        <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-6">
          <div class="max-w-3xl">
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Open-Source 3D Provenance &amp; Licensing
            </p>
            <h1 class="mt-1 font-display text-3xl sm:text-5xl font-medium tracking-tight text-[#171513]">
              {{ prefs.t('assetCredits') }}
            </h1>
            <p class="mt-2.5 text-sm leading-relaxed text-[#524C44]">
              Every third-party 3D human model, wearable garment, footwear asset, and standalone
              display object bundled in Gebeya is documented directly from our verified asset
              manifests, including original creator, source link, individual license, and exact
              modifications performed by our optimization pipeline.
            </p>
          </div>
          <a
            routerLink="/"
            class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948] transition-colors"
          >
            <mat-icon class="!h-4 !w-4 !text-[16px]">arrow_back</mat-icon>
            <span>{{ prefs.t('grandAtrium') }}</span>
          </a>
        </div>

        <!-- Representation Clarity Callout -->
        <div class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div class="lg:col-span-7 rounded-2xl border border-[#B08948]/35 bg-[#FAF8F5] p-5 text-xs leading-relaxed text-[#524C44]">
            <p class="font-semibold uppercase tracking-[0.16em] text-[#8E6C34]">
              Illustrative 3D Previews &amp; Seller Asset Support
            </p>
            <p class="mt-1.5">
              Catalog product previews in this frontend demonstration use open-licensed representative
              3D models (marked <strong class="text-[#171513]">Illustrative 3D preview</strong>) so
              shoppers can inspect silhouettes, materials, and proportions in real time. Actual
              products from independent houses may differ. The catalog schema also supports
              seller-supplied exact 3D scans (<code class="font-mono text-[#171513]">modelRepresentation: 'exact'</code>)
              when verified merchant assets are provided.
            </p>
          </div>

          <div class="lg:col-span-5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 text-xs leading-relaxed text-[#524C44]">
            <p class="font-semibold uppercase tracking-[0.16em] text-[#171513]">
              {{ prefs.t('sellerUploadReadyTitle') }}
            </p>
            <dl class="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <div>
                <dt class="text-[#686259]">Format &amp; Budget</dt>
                <dd class="font-medium text-[#171513]">
                  GLB 2.0 · ≤ {{ (sellerSpec.maxDisplayFileBytes / (1024 * 1024)).toFixed(0) }} MB ·
                  LOD ≤ {{ lodTrianglePct }}% tris
                </dd>
              </div>
              <div>
                <dt class="text-[#686259]">Tint Material</dt>
                <dd class="font-mono font-medium text-[#171513]">{{ sellerSpec.primaryTintMaterialToken }}</dd>
              </div>
              <div>
                <dt class="text-[#686259]">Wearable Rig</dt>
                <dd class="font-medium text-[#171513]">
                  {{ sellerSpec.requiredWearableSkeletonId }} ({{ sellerSpec.requiredWearableBones.length }} bones)
                </dd>
              </div>
              <div>
                <dt class="text-[#686259]">Verification</dt>
                <dd class="font-medium text-[#171513]">Client GLB validator + exact SKU review</dd>
              </div>
            </dl>
          </div>
        </div>

        <!-- Filter Tabs + Summary Counts -->
        <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div
            class="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-1"
            role="tablist"
            aria-label="Filter 3D asset credits by type"
          >
            @for (tab of filterTabs(); track tab.id) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeFilter() === tab.id"
                (click)="activeFilter.set(tab.id)"
                class="whitespace-nowrap shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer"
                [class.bg-[#171513]]="activeFilter() === tab.id"
                [class.text-[#FAF8F5]]="activeFilter() === tab.id"
                [class.text-[#5C554C]]="activeFilter() !== tab.id"
                [class.hover:text-[#171513]]="activeFilter() !== tab.id"
              >
                {{ tab.label }} ({{ tab.count }})
              </button>
            }
          </div>

          @if (schemaVersion()) {
            <p class="tabular-nums text-[11px] uppercase tracking-[0.14em] text-[#686259]">
              Manifest v{{ schemaVersion() }} · {{ entries().length }} Verified 3D Assets
            </p>
          }
        </div>

        <!-- Content States -->
        @if (loading()) {
          <div class="mt-10 flex items-center justify-center gap-3 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] py-16 text-sm text-[#686259]">
            <mat-icon class="!h-5 !w-5 !text-[20px] animate-spin text-[#B08948]">
              progress_activity
            </mat-icon>
            <span>Loading verified asset manifests...</span>
          </div>
        } @else if (loadError()) {
          <div class="mt-10 rounded-2xl border border-red-900/20 bg-[#FAF8F5] p-8 text-center">
            <p class="font-display text-2xl text-[#171513]">Unable to load asset manifests</p>
            <p class="mt-2 text-xs text-[#686259]">{{ loadError() }}</p>
            <button
              type="button"
              (click)="loadManifests()"
              class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
            >
              <mat-icon class="!h-4 !w-4 !text-[16px]">refresh</mat-icon>
              <span>Retry</span>
            </button>
          </div>
        } @else {
          <div class="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            @for (item of filteredEntries(); track item.key) {
              <article class="flex flex-col justify-between rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
                <div>
                  <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.18em]">
                    <span class="text-[#8E6C34]">
                      {{ item.groupLabel }} · {{ item.subLabel }}
                    </span>
                    <span class="text-[#686259]">
                      {{ item.representation }}
                    </span>
                  </div>

                  <h2 class="mt-1.5 font-display text-2xl font-medium leading-snug text-[#171513]">
                    {{ item.title }}
                  </h2>

                  <dl class="mt-3.5 grid grid-cols-1 gap-2.5 border-t border-[#171513]/8 pt-3.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Original Creator
                      </dt>
                      <dd class="mt-0.5 font-medium text-[#171513]">{{ item.creator }}</dd>
                    </div>
                    <div>
                      <dt class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        License
                      </dt>
                      <dd class="mt-0.5">
                        <a
                          [href]="item.licenseUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-1 font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#171513]"
                        >
                          <span>{{ item.license }}</span>
                          <mat-icon class="!h-3.5 !w-3.5 !text-[13px]">open_in_new</mat-icon>
                        </a>
                      </dd>
                    </div>
                    <div class="sm:col-span-2">
                      <dt class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Source Reference
                      </dt>
                      <dd class="mt-0.5 truncate">
                        <a
                          [href]="item.sourceUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex max-w-full items-center gap-1 text-[#171513] underline decoration-[#171513]/30 underline-offset-2 hover:text-[#8E6C34]"
                        >
                          <span class="truncate">{{ item.sourceUrl }}</span>
                          <mat-icon class="!h-3.5 !w-3.5 !text-[13px] shrink-0">open_in_new</mat-icon>
                        </a>
                      </dd>
                    </div>
                  </dl>

                  @if (item.modifications.length > 0) {
                    <div class="mt-3.5 border-t border-[#171513]/8 pt-3">
                      <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Modifications Made by Gebeya
                      </p>
                      <ul class="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#524C44]">
                        @for (mod of item.modifications; track mod) {
                          <li>{{ mod }}</li>
                        }
                      </ul>
                    </div>
                  }
                </div>

                <!-- Tabular Geometry & Optimization Footprint -->
                <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#171513]/8 pt-3 text-[11px] text-[#686259] tabular-nums">
                  <span class="font-mono text-[10px] text-[#524C44]">{{ item.filename }}</span>
                  <span>
                    Full: {{ formatKB(item.fullBytes) }} ({{ item.triangles.toLocaleString() }} tris)
                    @if (item.hasLod && item.lodBytes !== null && item.lodTriangles !== null) {
                      · LOD: {{ formatKB(item.lodBytes) }} ({{ item.lodTriangles.toLocaleString() }} tris)
                    }
                  </span>
                </div>
              </article>
            }
          </div>
        }
      </section>
    </main>
  `,
})
export class AssetCreditsPage implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly seo = inject(SeoService);
  protected readonly prefs = inject(PreferencesService);

  constructor() {
    const origin = this.seo.resolveOrigin();
    this.seo.setPageMetadata({
      title: '3D Asset Credits & Provenance',
      description:
        'Technical provenance, glTF 2.0 specifications, Draco/KTX2 compression details, and texture attribution for Gebeya 3D showroom models.',
      canonicalPath: '/asset-credits',
      robots: 'index, follow',
      jsonLd: [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Asset Credits', item: `${origin}/asset-credits` },
          ],
        },
      ],
    });
  }
  protected readonly sellerSpec = SELLER_ASSET_UPLOAD_SPEC;
  protected readonly lodTrianglePct = Math.round(
    SELLER_ASSET_UPLOAD_SPEC.recommendedLodTriangleRatio * 100,
  );

  protected readonly loading = signal<boolean>(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly activeFilter = signal<CreditCategory>('all');
  protected readonly schemaVersion = signal<string>('');
  protected readonly entries = signal<CreditEntry[]>([]);

  protected readonly filterTabs = computed(() => {
    const all = this.entries();
    const avatars = all.filter((e) => e.group === 'avatars').length;
    const garments = all.filter((e) => e.group === 'garments').length;
    const display = all.filter((e) => e.group === 'display').length;
    return [
      { id: 'all' as const, label: 'All Assets', count: all.length },
      { id: 'avatars' as const, label: 'Digital Humans', count: avatars },
      { id: 'garments' as const, label: 'Wearable Garments', count: garments },
      { id: 'display' as const, label: 'Display 3D Models', count: display },
    ];
  });

  protected readonly filteredEntries = computed(() => {
    const filter = this.activeFilter();
    const all = this.entries();
    return filter === 'all' ? all : all.filter((entry) => entry.group === filter);
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.loading.set(false);
      return;
    }
    void this.loadManifests();
  }

  protected async loadManifests(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);

    try {
      const [displayRes, tryOnRes] = await Promise.all([
        fetch('/assets/models/asset-register.json'),
        fetch('/assets/tryon/tryon-register.json'),
      ]);

      if (!displayRes.ok || !tryOnRes.ok) {
        throw new Error('Could not retrieve 3D asset register manifests.');
      }

      const displayData = (await displayRes.json()) as DisplayRegisterPayload;
      const tryOnData = (await tryOnRes.json()) as TryOnRegisterPayload;

      this.schemaVersion.set(tryOnData.schemaVersion || displayData.schemaVersion || '');

      const mapped: CreditEntry[] = [];

      for (const av of tryOnData.avatars) {
        mapped.push({
          key: `avatar:${av.id}`,
          group: 'avatars',
          groupLabel: 'Digital Human',
          subLabel: `${av.name} · ${av.boneCount} bones`,
          title: `${av.name} (${av.originNote})`,
          creator: av.creator,
          sourceUrl: av.sourceUrl,
          license: av.license,
          licenseUrl: av.licenseUrl,
          representation: 'Digital human model',
          fullBytes: av.fullBytes,
          lodBytes: av.lodBytes ?? null,
          triangles: av.triangles,
          lodTriangles: av.lodTriangles ?? null,
          hasLod: Boolean(av.hasLod && av.lodBytes),
          modifications: av.modifications ?? [],
          filename: av.file,
        });
      }

      for (const g of tryOnData.garments) {
        mapped.push({
          key: `garment:${g.id}`,
          group: 'garments',
          groupLabel: 'Wearable Garment',
          subLabel: g.slot,
          title: g.title,
          creator: g.creator,
          sourceUrl: g.sourceUrl,
          license: g.license,
          licenseUrl: g.licenseUrl,
          representation:
            g.modelRepresentation === 'exact'
              ? 'Exact seller model'
              : 'Illustrative 3D preview',
          fullBytes: g.fullBytes,
          lodBytes: g.lodBytes ?? null,
          triangles: g.triangles,
          lodTriangles: g.lodTriangles ?? null,
          hasLod: Boolean(g.hasLod && g.lodBytes),
          modifications: g.modifications ?? [],
          filename: g.filename,
        });
      }

      for (const asset of displayData.assets) {
        mapped.push({
          key: `display:${asset.filename}`,
          group: 'display',
          groupLabel: 'Display 3D Model',
          subLabel: asset.category,
          title: asset.title,
          creator: asset.creator,
          sourceUrl: asset.sourceUrl,
          license: asset.license,
          licenseUrl: asset.licenseUrl,
          representation:
            asset.modelRepresentation === 'exact'
              ? 'Exact seller model'
              : 'Illustrative 3D preview',
          fullBytes: asset.fullBytes,
          lodBytes: asset.lodBytes ?? null,
          triangles: asset.triangles,
          lodTriangles: asset.lodTriangles ?? null,
          hasLod: Boolean(asset.hasLod && asset.lodBytes),
          modifications: asset.modifications ?? [],
          filename: asset.filename,
        });
      }

      this.entries.set(mapped);
    } catch (err) {
      this.loadError.set(
        err instanceof Error ? err.message : 'Unexpected error reading asset manifests.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected formatKB(bytes: number): string {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
}
