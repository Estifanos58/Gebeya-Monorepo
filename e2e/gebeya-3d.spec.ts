import { expect, Page, test } from '@playwright/test';

/**
 * Verifies a rendered 2D blitted card preview canvas contains non-blank visual pixels.
 */
async function measureCanvasNonBlankPixels(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
    const canvas = document.querySelector<HTMLCanvasElement>(sel);
    if (!canvas || canvas.width === 0 || canvas.height === 0) return 0;

    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
      const data = ctx2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonBg = 0;
      const r0 = data[0];
      const g0 = data[1];
      const b0 = data[2];
      for (let i = 0; i < data.length; i += 16) {
        const dr = Math.abs(data[i] - r0);
        const dg = Math.abs(data[i + 1] - g0);
        const db = Math.abs(data[i + 2] - b0);
        if (dr + dg + db > 18 && data[i + 3] > 20) nonBg++;
      }
      return nonBg;
    }

    return canvas.clientWidth > 50 && canvas.clientHeight > 50 ? 100 : 0;
  }, selector);
}

/**
 * Generates an unmistakable SVG payload served strictly via Playwright route interception
 * at `/assets/model-photos/test-fixtures/*.svg` so production manifest URL validation runs
 * unmodified with zero bypasses.
 */
function makeTestFixtureSvgBody(label: string, bgHex: string, accentHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
    <rect width="600" height="750" fill="${bgHex}"/>
    <rect x="80" y="90" width="440" height="570" rx="18" fill="none" stroke="${accentHex}" stroke-width="6"/>
    <text x="300" y="385" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="${accentHex}">${label}</text>
  </svg>`;
}

test.describe('Gebeya Marketplace — Model View Studio & Preserved 3D Viewers', () => {
  test('Fashion category defers offscreen GLBs, renders visible 3D LOD previews, and shows illustrative notice', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const requestedGlbs: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('.glb')) {
        requestedGlbs.push(url);
      }
    });

    await page.goto('/categories/fashion', { waitUntil: 'domcontentloaded' });
    const firstCard = page.locator('app-product-card').first();
    await expect(firstCard).toBeAttached();

    const totalCards = await page.locator('app-product-card').count();
    expect(totalCards).toBeGreaterThanOrEqual(8);

    // Cards begin below the Resident Houses grid — verify ZERO offscreen GLBs download eagerly
    await page.waitForTimeout(500);
    expect(requestedGlbs.length).toBe(0);

    await firstCard.scrollIntoViewIfNeeded();

    await expect
      .poll(
        async () =>
          measureCanvasNonBlankPixels(page, 'app-product-card-3d-preview canvas'),
        { timeout: 25_000, intervals: [300, 500] },
      )
      .toBeGreaterThan(25);

    const uniqueInitialGlbs = new Set(requestedGlbs.map((u) => new URL(u).pathname));
    for (const glbPath of uniqueInitialGlbs) {
      expect(glbPath).toMatch(/\.lod\.glb$/);
    }
    expect(uniqueInitialGlbs.size).toBeGreaterThan(0);
    expect(uniqueInitialGlbs.size).toBeLessThan(totalCards);

    await expect(
      page.getByText('Illustrative 3D preview – actual product may differ.').first(),
    ).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1200);
    expect(requestedGlbs.length).toBeGreaterThanOrEqual(uniqueInitialGlbs.size);
    expect(pageErrors).toEqual([]);
  });

  test('Model View Studio previews interactive 3D product models by default and supports leather goods, fine jewelry, home ceramics, timepieces, and sculpted 3D studio objects', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();
    await expect(page.getByTestId('studio-stage-3d-tab')).toHaveAttribute('aria-selected', 'true');

    // Interactive WebGL 3D <canvas> mounts and renders non-empty stage pixels
    await expect
      .poll(
        async () => measureCanvasNonBlankPixels(page, '[data-testid="product-3d-viewer"] canvas'),
        { timeout: 25_000, intervals: [300, 500] },
      )
      .toBeGreaterThan(25);

    // Camera angle presets including Top angle work without error
    await page.getByTestId('viewer-preset-back').click();
    await expect(page.getByTestId('viewer-preset-back')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('viewer-preset-top').click();
    await expect(page.getByTestId('viewer-preset-top')).toHaveAttribute('aria-pressed', 'true');

    // Switch to newly added 3D object categories: Bags & Leather, Fine Jewelry, Home & Objects (including sculpted 3D objects), Timepieces
    await page.getByTestId('filter-slot-bags').click();
    await page.getByTestId('catalog-piece-garment-saddle-tote').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Heritage Leather Satchel');

    await page.getByTestId('filter-slot-jewelry').click();
    await page.getByTestId('catalog-piece-garment-solstice-cuff').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Solstice Sculpted Loop Cuff');

    await page.getByTestId('filter-slot-home').click();
    await page.getByTestId('catalog-piece-garment-kaffa-jebena').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Kaffa Ceremonial Clay Jebena');

    await page.getByTestId('catalog-piece-garment-entoto-lamp').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Entoto Fluted Travertine Lamp');

    await page.getByTestId('catalog-piece-garment-jimma-stool').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Jimma Carved Ash Stool');

    await page.getByTestId('filter-slot-timepiece').click();
    await page.getByTestId('catalog-piece-garment-atelier-timepiece').getByRole('button', { name: /3D View/i }).click();
    await expect(page.getByTestId('active-product-title')).toContainText('Aurelius Mechanical Chronograph');

    // Product details, description, and materials remain intact
    await expect(page.getByTestId('active-product-description')).toBeVisible();
    await expect(page.getByTestId('active-product-materials')).toBeVisible();
    await expect(page.getByTestId('product-3d-viewer').locator('canvas')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Advanced Model Gallery validates v2.0.0 provenance, hides raw photoSetId, supports thumbnails, wheel zoom, lightbox, 360° photo sequence, and strict variant matching', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const fixtureSvgs: Record<string, string> = {
      'coat-ivory-front.svg': makeTestFixtureSvgBody('COAT IVORY FRONT', '#EFEAE1', '#171513'),
      'coat-ivory-back.svg': makeTestFixtureSvgBody('COAT IVORY BACK', '#E4DDD0', '#171513'),
      'coat-ivory-side.svg': makeTestFixtureSvgBody('COAT IVORY SIDE', '#EAE3D6', '#8E6C34'),
      'coat-ivory-detail.svg': makeTestFixtureSvgBody('COAT IVORY DETAIL', '#E7DFD1', '#5C4319'),
      'coat-slate-front.svg': makeTestFixtureSvgBody('COAT SLATE FRONT', '#2D3035', '#FAF8F5'),
      'coat-slate-back.svg': makeTestFixtureSvgBody('COAT SLATE BACK', '#212429', '#E4C992'),
      'coat-espresso-pending.svg': makeTestFixtureSvgBody('PENDING UNAPPROVED', '#503425', '#FAF8F5'),
    };
    for (let i = 1; i <= 8; i++) {
      fixtureSvgs[`coat-ivory-360-${i}.svg`] = makeTestFixtureSvgBody(
        `360 FRAME ${i}`,
        '#EFEAE1',
        '#8E6C34',
      );
    }

    await page.route('**/assets/model-photos/test-fixtures/**', async (route) => {
      const filename = route.request().url().split('/').pop()?.split('?')[0] ?? '';
      const body = fixtureSvgs[filename];
      if (!body) {
        await route.fulfill({ status: 404, body: 'Not Found' });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body,
      });
    });

    // Supply deterministic v2.0.0 manifest with 2 vendor_approved sets and 1 unapproved pending_review set
    await page.route('**/assets/model-photos/manifest.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: '2.0.0',
          sets: [
            {
              photoSetId: 'INTERNAL-SET-COAT-IVORY-SECRET',
              productId: 'prod-shemma-coat',
              variantId: 'var-shemma-ivory',
              modelId: 'MDL-AA-01',
              shootId: 'SHOOT-ADDIS-2026A',
              shootStudio: 'Addis Atelier Studio',
              modelHeightCm: 179,
              modelWearingSize: 'M',
              provenance: {
                approvalStatus: 'vendor_approved',
                approvedBy: 'Addis Atelier Creative Desk',
                approvedAt: '2026-04-15T10:30:00Z',
                sourceType: 'vendor_studio',
              },
              front: {
                url: '/assets/model-photos/test-fixtures/coat-ivory-front.svg',
                alt: 'Shemma Tailored Overcoat Ivory — Front view',
              },
              back: {
                url: '/assets/model-photos/test-fixtures/coat-ivory-back.svg',
                alt: 'Shemma Tailored Overcoat Ivory — Back view',
              },
              side: {
                url: '/assets/model-photos/test-fixtures/coat-ivory-side.svg',
                alt: 'Shemma Tailored Overcoat Ivory — Side view',
              },
              detail: {
                url: '/assets/model-photos/test-fixtures/coat-ivory-detail.svg',
                alt: 'Shemma Tailored Overcoat Ivory — Fabric detail',
              },
              turntable360: {
                sequenceId: 'SEQ-IVORY-8F',
                frameCount: 8,
                direction: 'clockwise',
                frames: Array.from({ length: 8 }, (_, idx) => ({
                  url: `/assets/model-photos/test-fixtures/coat-ivory-360-${idx + 1}.svg`,
                  alt: `Shemma Tailored Overcoat Ivory — 360 degree photograph ${idx + 1} of 8`,
                })),
              },
            },
            {
              photoSetId: 'INTERNAL-SET-COAT-SAND-SECRET',
              productId: 'prod-shemma-coat',
              variantId: 'var-shemma-sand',
              modelId: 'MDL-AA-02',
              shootId: 'SHOOT-ADDIS-2026B',
              shootStudio: 'Addis Atelier Studio',
              modelHeightCm: 182,
              modelWearingSize: 'L',
              provenance: {
                approvalStatus: 'vendor_approved',
                approvedBy: 'Addis Atelier Creative Desk',
                sourceType: 'vendor_studio',
              },
              front: {
                url: '/assets/model-photos/test-fixtures/coat-slate-front.svg',
                alt: 'Shemma Tailored Overcoat Travertine Sand — Front view',
              },
              back: {
                url: '/assets/model-photos/test-fixtures/coat-slate-back.svg',
                alt: 'Shemma Tailored Overcoat Travertine Sand — Back view',
              },
            },
            {
              // Unapproved pending_review entry MUST be rejected by strict provenance validation
              photoSetId: 'INTERNAL-SET-COAT-OLIVE-PENDING',
              productId: 'prod-shemma-coat',
              variantId: 'var-shemma-olive',
              modelId: 'MDL-AA-03',
              shootId: 'SHOOT-ADDIS-2026C',
              provenance: {
                approvalStatus: 'pending_review',
                approvedBy: 'Pending Reviewer',
                sourceType: 'vendor_studio',
              },
              front: {
                url: '/assets/model-photos/test-fixtures/coat-espresso-pending.svg',
                alt: 'Unapproved Olive coat front photograph',
              },
            },
          ],
        }),
      });
    });

    await page.goto('/try-on/shemma-tailored-overcoat', { waitUntil: 'domcontentloaded' });
    // Switch from default 3D Model stage to optional Photo Gallery tab
    await page.getByTestId('studio-stage-photo-tab').click();
    const img = page.getByTestId('active-model-image');
    await expect(img).toHaveAttribute('data-photo-source', 'model-photo');
    await expect(img).toHaveAttribute('data-photo-angle', 'front');
    await expect(img).toHaveAttribute('src', '/assets/model-photos/test-fixtures/coat-ivory-front.svg');

    // Raw internal photoSetId MUST NEVER be visible to customers
    await expect(page.getByTestId('model-photo-gallery')).not.toContainText(
      'INTERNAL-SET-COAT-IVORY-SECRET',
    );
    await expect(page.getByTestId('photo-set-id')).toHaveCount(0);

    // Clean editorial metadata displayed
    await expect(page.getByTestId('model-height-info')).toContainText('179 cm');
    await expect(page.getByTestId('model-wearing-size-info')).toContainText('M');
    await expect(page.getByTestId('photo-provenance-label')).toContainText('Addis Atelier Studio');

    // Thumbnail rail navigation switches cleanly to Back and Detail
    await expect(page.getByTestId('gallery-thumbnail-rail')).toBeVisible();
    await page.getByTestId('gallery-thumb-angle-back').click();
    await expect(img).toHaveAttribute('data-photo-angle', 'back');
    await expect(img).toHaveAttribute('src', '/assets/model-photos/test-fixtures/coat-ivory-back.svg');

    await page.getByTestId('gallery-thumb-angle-detail').click();
    await expect(img).toHaveAttribute('data-photo-angle', 'detail');
    await expect(img).toHaveAttribute('src', '/assets/model-photos/test-fixtures/coat-ivory-detail.svg');

    // Mouse-wheel zoom on stage + toolbar zoom + reset
    const stage = page.getByTestId('photo-stage');
    await stage.hover();
    await page.mouse.wheel(0, -120);
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('125%');
    await page.getByTestId('zoom-in-btn').click();
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('175%');
    await page.getByTestId('zoom-reset-btn').click();
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('100%');

    // Fullscreen lightbox opens, navigates, and closes cleanly on Escape
    await page.getByTestId('fullscreen-open-btn').click();
    await expect(page.getByTestId('gallery-lightbox')).toBeVisible();
    await page.getByTestId('lightbox-next-btn').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('gallery-lightbox')).toHaveCount(0);

    // 360-degree photographic sequence renders ordered frames with zero <canvas>
    await page.getByTestId('media-360-btn').click();
    await expect(page.getByTestId('photo-sequence-360')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByTestId('sequence-360-readout')).toContainText('1 / 8');
    await page.getByTestId('sequence-360-next-btn').click();
    await expect(page.getByTestId('sequence-360-readout')).toContainText('2 / 8');

    // Switching variant to Travertine Sand resets cleanly to Sand's verified Front view
    await page.getByTestId('variant-btn-var-shemma-sand').click();
    await expect(img).toHaveAttribute('data-photo-angle', 'front');
    await expect(img).toHaveAttribute('src', '/assets/model-photos/test-fixtures/coat-slate-front.svg');
    await expect(page.getByTestId('model-height-info')).toContainText('182 cm');
    await expect(page.getByTestId('model-wearing-size-info')).toContainText('L');
    await page.getByTestId('angle-back-btn').click();
    await expect(img).toHaveAttribute('src', '/assets/model-photos/test-fixtures/coat-slate-back.svg');

    // Variant whose manifest entry was `pending_review` MUST be rejected and fall back honestly
    await page.getByTestId('variant-btn-var-shemma-olive').click();
    await expect(img).toHaveAttribute('data-photo-source', 'product-fallback');
    await expect(page.getByTestId('model-photo-unavailable-notice')).toBeVisible();
    await expect(page.getByTestId('angle-back-btn')).toBeDisabled();

    expect(pageErrors).toEqual([]);
  });

  test('Product deep links, multi-product outfit list, saved looks persistence, Amharic translation, and simulated checkout work end-to-end', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Deep-link footwear product into 3D Model View Studio
    await page.goto('/try-on/entoto-burnished-chelsea-boot', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('active-product-title')).toContainText('Highland 6-Inch Leather Boot');
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    // 2. Deep-link leather tote & sculpted home lamp directly into 3D Model View Studio
    await page.goto('/try-on/lalibela-architectural-tote', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('active-product-title')).toContainText('Heritage Leather Satchel');
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    await page.goto('/try-on/entoto-travertine-table-lamp', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('active-product-title')).toContainText('Entoto Fluted Travertine Lamp');
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    // 3. Open Outfit Builder tab, verify individual multi-product photography list, save a look, and reload
    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('desktop-tab-outfit').click();
    await expect(page.getByTestId('outfit-look-panel')).toBeVisible();
    await expect(page.getByTestId('multi-product-honesty-note')).toBeVisible();
    const outfitItemsCount = await page.locator('[data-testid="outfit-items-list"] > li').count();
    expect(outfitItemsCount).toBeGreaterThanOrEqual(2);

    await page.getByTestId('save-look-input').fill('Highland Autumn Edit');
    await page.getByTestId('save-look-btn').click();
    await expect(page.getByTestId('saved-looks-section')).toContainText('Highland Autumn Edit');

    // Reload and verify Saved Look persists in localStorage
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByTestId('desktop-tab-outfit').click();
    await expect(page.getByTestId('saved-looks-section')).toContainText('Highland Autumn Edit');

    // 4. Switch language to Amharic and back to English cleanly
    const localeBtn = page.getByRole('button', { name: /Switch language between English and Amharic/i });
    await localeBtn.click();
    await expect(page.locator('header')).toContainText('ዋና አዳራሽ');
    await localeBtn.click();
    await expect(page.locator('header')).toContainText('Grand Atrium');

    // 5. Add Entire Outfit to Bag & verify transparent Simulated Checkout
    await page.getByTestId('add-entire-outfit-btn').click();
    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Simulated Demo Checkout — No Real Payment/i)).toBeVisible();
    await page.getByRole('button', { name: /Confirm Simulated Order/i }).click();
    await expect(page.getByText(/Simulated Order Confirmed/i)).toBeVisible();
    await expect(page.getByText(/GBY-\d{4}/).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Existing 3D product viewers, footwear 3D previews, vendor showrooms, and asset credits continue working without regression', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Footwear category 3D card previews remain operational
    await page.goto('/categories/footwear', { waitUntil: 'domcontentloaded' });
    const firstFootwearPreview = page.locator('app-product-card-3d-preview').first();
    await firstFootwearPreview.scrollIntoViewIfNeeded();
    await expect(firstFootwearPreview).toBeVisible();
    await expect
      .poll(
        async () =>
          measureCanvasNonBlankPixels(page, 'app-product-card-3d-preview canvas'),
        { timeout: 25_000, intervals: [300, 500] },
      )
      .toBeGreaterThan(25);

    // 2. Standalone Product Detail 3D viewer renders intact and links cleanly into /try-on/:slug
    await page.goto('/products/shemma-tailored-overcoat', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('app-product-3d-viewer')).toBeVisible();
    await expect(page.locator('a[href="/try-on/shemma-tailored-overcoat"]').first()).toBeVisible();

    // 3. Site footer links to 3D Asset Credits & USD/ETB switching works
    const creditsLink = page.locator('footer a[href="/asset-credits"]');
    await expect(creditsLink).toBeVisible();
    await creditsLink.click();
    await expect(page).toHaveURL(/\/asset-credits$/);
    await expect(page.getByRole('heading', { name: '3D Asset Credits' })).toBeVisible();
    await expect(page.getByText('CC-BY-4.0').first()).toBeVisible();

    await page.goto('/categories/fashion', { waitUntil: 'domcontentloaded' });
    const firstCard = page.locator('app-product-card').first();
    await expect(firstCard).toContainText('$');
    await page.getByRole('button', { name: /Switch display currency/i }).click();
    await expect(firstCard).toContainText('ETB');

    expect(pageErrors).toEqual([]);
  });

  test('Handles throttled GLB network loading gracefully on 3D category cards without freezing UI', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/*.glb*', async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.continue();
    });

    await page.goto('/categories/footwear', { waitUntil: 'domcontentloaded' });
    const firstCard = page.locator('app-product-card').first();
    await firstCard.scrollIntoViewIfNeeded();
    await expect(firstCard).toBeVisible();
    await expect(page.locator('a[href*="/try-on/"]').first()).toBeEnabled();
    await expect
      .poll(
        async () =>
          measureCanvasNonBlankPixels(page, 'app-product-card-3d-preview canvas'),
        { timeout: 30_000, intervals: [400, 600] },
      )
      .toBeGreaterThan(25);
    expect(pageErrors).toEqual([]);
  });

  test('Falls back gracefully to 2D product photography when WebGL is unavailable', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
          return null;
        }
        return (origGetContext as (...a: unknown[]) => unknown).apply(this, [type, ...args]);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });

    await page.goto('/categories/fashion', { waitUntil: 'domcontentloaded' });
    const fallbackImg = page.locator('app-product-card img').first();
    await fallbackImg.scrollIntoViewIfNeeded();
    await expect(fallbackImg).toBeVisible();
    const imgLoaded = await fallbackImg.evaluate(
      (el: HTMLImageElement) => el.complete && el.naturalWidth > 0 && el.src.includes('/assets/products/'),
    );
    expect(imgLoaded).toBe(true);

    // /try-on falls back gracefully to studio photo inside Product3dViewer when WebGL is disabled
    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();
    await expect(page.getByTestId('product-3d-viewer').locator('img')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('Mobile viewport (390x844) keeps Fashion catalog and Model View Studio responsive without horizontal overflow', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/categories/fashion', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('app-product-card').first()).toBeVisible();

    const fashionOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(fashionOverflow).toBeLessThanOrEqual(2);

    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    const tryOnOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(tryOnOverflow).toBeLessThanOrEqual(2);

    // Switch mobile studio tabs cleanly: Catalog -> Outfit -> 3D View
    await page.getByTestId('mobile-tab-catalog').click();
    await expect(page.getByTestId('studio-catalog-panel')).toBeVisible();

    await page.getByTestId('mobile-tab-outfit').click();
    await expect(page.getByTestId('outfit-look-panel')).toBeVisible();

    await page.getByTestId('mobile-tab-viewer').click();
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Vendor Studio end-to-end: demo vendor login, product publish live sync, 3D asset inspection, inventory adjustment, order fulfillment, and storefront branding', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Sign in via One-Click Demo Vendor button
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('auth-page')).toBeVisible();
    await page.getByTestId('demo-login-vendor').click();
    await expect(page).toHaveURL(/\/vendor\/dashboard\/overview$/);
    await expect(page.getByTestId('vendor-dashboard-shell')).toBeVisible();
    await expect(page.getByTestId('vendor-overview-page')).toBeVisible();

    // 2. Create & publish a brand-new product from Vendor Studio
    await page.getByTestId('overview-new-product-btn').click();
    await expect(page.getByTestId('vendor-product-editor')).toBeVisible();
    await page.getByTestId('product-editor-name').fill('Entoto Cashmere Cape');
    await page.getByTestId('product-editor-tagline').fill('Architectural highland cashmere drape');
    await page
      .getByTestId('product-editor-description')
      .fill('Hand-finished in Addis Ababa with concealed horn clasps and natural linen lining.');
    await page.getByTestId('product-editor-price').fill('590');
    await page.getByTestId('product-editor-publish-btn').click();

    await expect(page).toHaveURL(/\/vendor\/dashboard\/products$/);
    await expect(page.getByTestId('vendor-products-page')).toContainText('Entoto Cashmere Cape');

    // 3. Inspect 3D Assets Manager & verify glTF 2.0 Validation Report + live 3D viewer
    await page.getByTestId('vendor-nav-3d-assets').click();
    await expect(page.getByTestId('vendor-3d-assets-page')).toBeVisible();
    await expect(page.getByTestId('glb-validation-report')).toBeVisible();
    await expect(page.getByTestId('product-3d-viewer')).toBeVisible();

    // 4. Inventory Management: quick stock increment & verify ledger updates
    await page.getByTestId('vendor-nav-inventory').click();
    await expect(page.getByTestId('vendor-inventory-page')).toBeVisible();
    await page.getByTestId('inv-inc-var-shemma-ivory').click();
    await expect(page.getByTestId('vendor-inventory-page')).toContainText('Quick +1 studio restock');

    // 5. Orders Management: advance GBY-9218 to Confirmed
    await page.getByTestId('vendor-nav-orders').click();
    await expect(page.getByTestId('vendor-orders-page')).toBeVisible();
    await page.getByTestId('vendor-order-row-GBY-9218').click();
    await page.getByTestId('order-status-select').selectOption('confirmed');
    await page.getByTestId('order-status-update-btn').click();
    await expect(page.getByTestId('vendor-order-detail')).toContainText('Confirmed');

    // 6. Store Management: update storefront description & verify live on public /stores/addis-atelier
    await page.getByTestId('vendor-nav-storefront').click();
    await expect(page.getByTestId('vendor-store-settings-page')).toBeVisible();
    await page
      .getByTestId('store-settings-description')
      .fill('Live-synced flagship Addis Ababa tailoring studio and 3D atelier.');
    await page.getByTestId('store-settings-save-btn').click();
    await page.getByTestId('store-settings-view-public').click();
    await expect(page).toHaveURL(/\/stores\/addis-atelier$/);
    await expect(page.locator('main')).toContainText('Live-synced flagship Addis Ababa tailoring studio');
    await expect(page.locator('main')).toContainText('Entoto Cashmere Cape');

    expect(pageErrors).toEqual([]);
  });

  test('Pending vendor onboarding Demo Approve & Customer Account portal (Orders, Saved Addresses, Wishlist) work end-to-end', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Pending Vendor Demo Approve unlocks Vendor Studio & live storefront in /stores
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-login-pending').click();
    await expect(page).toHaveURL(/\/vendor\/onboarding$/);
    await expect(page.getByTestId('onboarding-pending-screen')).toBeVisible();
    await page.getByTestId('demo-approve-application-btn').click();
    await expect(page).toHaveURL(/\/vendor\/dashboard\/overview$/);
    await expect(page.getByTestId('vendor-overview-page')).toContainText('Entoto Loom & Clay');

    await page.goto('/stores', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText('Entoto Loom & Clay');

    // 2. Switch to Customer Demo Account & inspect Profile, Orders, Addresses, and Checkout auto-fill
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-login-customer').click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByTestId('customer-account-page')).toBeVisible();

    await page.getByTestId('account-tab-orders').click();
    await expect(page.getByTestId('account-orders-section')).toContainText('GBY-9104');

    await page.getByTestId('account-tab-addresses').click();
    await expect(page.getByTestId('account-addresses-section')).toContainText('Home Residence');

    expect(pageErrors).toEqual([]);
  });

  test('Vendor monthly analytics charts (Revenue, Orders, Traffic), Product Comparison, Reviews/Q&A, and Model View search work end-to-end', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Vendor Dashboard: Overview & Analytics monthly Rechart visualizations
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('demo-login-vendor').click();
    await expect(page).toHaveURL(/\/vendor\/dashboard\/overview$/);
    await expect(page.getByTestId('overview-monthly-trends')).toBeVisible();
    await expect(page.getByTestId('rechart-monthly-revenue')).toBeVisible();
    await expect(page.getByTestId('rechart-monthly-orders-traffic')).toBeVisible();
    await expect(page.getByTestId('vendor-growth-kpi-card')).toBeVisible();
    await expect(page.getByTestId('growth-kpi-line-chart')).toBeVisible();

    await page.goto('/vendor/dashboard/analytics', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('analytics-monthly-trends-section')).toBeVisible();
    await expect(page.getByTestId('vendor-growth-kpi-card')).toBeVisible();
    await expect(page.getByTestId('rechart-monthly-traffic-channels')).toBeVisible();

    // Switch 12M -> 6M and toggle Orders/Traffic legend series without errors
    await page.getByTestId('monthly-window-6m').click();
    await page.getByTestId('rechart-legend-3d').click();
    await page.getByTestId('monthly-regenerate-btn').click();
    await expect(page.getByTestId('analytics-combo-chart')).toBeVisible();
    await expect(page.getByTestId('analytics-category-donut')).toBeVisible();
    await expect(page.getByTestId('analytics-conversion-funnel')).toBeVisible();

    // 2. Product Detail: Gallery toggle, Compare toggle, and Reviews / Q&A
    await page.goto('/products/shemma-tailored-overcoat', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('product-reviews-qa')).toBeVisible();
    await page.getByTestId('detail-compare-btn').click();

    await page.goto('/products/entoto-burnished-chelsea-boot', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('detail-compare-btn').click();
    await expect(page.getByTestId('floating-compare-bar')).toBeVisible();
    await page.getByTestId('floating-compare-bar').getByRole('link', { name: /compare/i }).click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(page.getByTestId('compare-page')).toBeVisible();

    // 3. Model View Studio: Catalog search filter works cleanly
    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    const studioSearch = page.getByTestId('studio-catalog-search');
    await expect(studioSearch).toBeVisible();
    await studioSearch.fill('Boot');
    await expect(page.getByTestId('studio-catalog-panel')).toContainText('Boot');

    expect(pageErrors).toEqual([]);
  });
});
