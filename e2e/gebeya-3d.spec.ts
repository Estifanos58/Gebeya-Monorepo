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
 * Generates an unmistakable SVG data-URL test fixture for E2E manifest interception
 * (strictly test-only — never used as production photography).
 */
function makeTestFixtureSvg(label: string, bgHex: string, accentHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
    <rect width="600" height="750" fill="${bgHex}"/>
    <rect x="80" y="90" width="440" height="570" rx="18" fill="none" stroke="${accentHex}" stroke-width="6"/>
    <text x="300" y="385" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="${accentHex}">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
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

  test('Model View Studio initializes ZERO WebGL contexts, renders honest fallback when model photos are unavailable, and omits misleading avatar/fit UI', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Spy on every WebGL context request before navigation
    await page.addInitScript(() => {
      const w = window as unknown as { __webglRequests?: string[] };
      w.__webglRequests = [];
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
          w.__webglRequests?.push(type);
        }
        return (orig as (...a: unknown[]) => unknown).apply(this, [type, ...args]);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });

    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('model-photo-gallery')).toBeVisible();

    // Zero <canvas> elements & zero WebGL context calls on /try-on
    expect(await page.locator('canvas').count()).toBe(0);
    const webglCalls = await page.evaluate(
      () => (window as unknown as { __webglRequests?: string[] }).__webglRequests ?? [],
    );
    expect(webglCalls).toEqual([]);

    // Honest missing-model-photography fallback displays standard product image + clear notice
    const img = page.getByTestId('active-model-image');
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute('data-photo-source', 'product-fallback');
    const imgOk = await img.evaluate(
      (el: HTMLImageElement) => el.complete && el.naturalWidth > 0 && el.src.includes('/assets/products/'),
    );
    expect(imgOk).toBe(true);
    await expect(page.getByTestId('model-photo-unavailable-notice')).toBeVisible();
    await expect(page.getByTestId('angle-back-btn')).toBeDisabled();

    // Product details, description, materials, and expandable size chart are present
    await expect(page.getByTestId('active-product-title')).toBeVisible();
    await expect(page.getByTestId('active-product-description')).toBeVisible();
    await expect(page.getByTestId('active-product-materials')).toBeVisible();
    await expect(page.getByTestId('product-size-chart')).toBeVisible();

    // Misleading retired 3D try-on controls must NOT exist
    await expect(page.getByText('Zone Fit Comfort')).toHaveCount(0);
    await expect(page.getByText('Apply Recommended Fit')).toHaveCount(0);
    await expect(page.getByText('3D Avatar Try-On')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^360°$/ })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('Model View Studio switches Front/Back photographs within the same set, matches variant photos strictly, displays model height & wearing size, and zooms', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const ivoryFront = makeTestFixtureSvg('COAT IVORY FRONT', '#EFEAE1', '#171513');
    const ivoryBack = makeTestFixtureSvg('COAT IVORY BACK', '#E4DDD0', '#171513');
    const ivorySide = makeTestFixtureSvg('COAT IVORY SIDE', '#EAE3D6', '#8E6C34');
    const slateFront = makeTestFixtureSvg('COAT SLATE FRONT', '#2D3035', '#FAF8F5');
    const slateBack = makeTestFixtureSvg('COAT SLATE BACK', '#212429', '#E4C992');

    // Supply deterministic verified-format test manifest strictly inside this E2E test
    await page.route('**/assets/model-photos/manifest.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: '1.0.0',
          sets: [
            {
              photoSetId: 'TEST-SET-COAT-IVORY',
              productId: 'prod-shemma-coat',
              variantId: 'var-coat-ivory',
              modelHeightCm: 179,
              modelWearingSize: 'M',
              front: { url: ivoryFront, alt: 'Shemma Tailored Overcoat Ivory — Front view' },
              back: { url: ivoryBack, alt: 'Shemma Tailored Overcoat Ivory — Back view' },
              side: { url: ivorySide, alt: 'Shemma Tailored Overcoat Ivory — Side view' },
            },
            {
              photoSetId: 'TEST-SET-COAT-SLATE',
              productId: 'prod-shemma-coat',
              variantId: 'var-coat-slate',
              modelHeightCm: 182,
              modelWearingSize: 'L',
              front: { url: slateFront, alt: 'Shemma Tailored Overcoat Slate — Front view' },
              back: { url: slateBack, alt: 'Shemma Tailored Overcoat Slate — Back view' },
            },
          ],
        }),
      });
    });

    await page.goto('/try-on/shemma-tailored-overcoat', { waitUntil: 'domcontentloaded' });
    const img = page.getByTestId('active-model-image');
    await expect(img).toHaveAttribute('data-photo-source', 'model-photo');
    await expect(img).toHaveAttribute('data-photo-set-id', 'TEST-SET-COAT-IVORY');
    await expect(img).toHaveAttribute('data-photo-angle', 'front');
    await expect(img).toHaveAttribute('src', ivoryFront);

    // Model height & photographed wearing size displayed cleanly from set metadata
    await expect(page.getByTestId('model-height-info')).toContainText('179 cm');
    await expect(page.getByTestId('model-wearing-size-info')).toContainText('M');

    // Switch to Back view within the exact same set
    await page.getByTestId('angle-back-btn').click();
    await expect(img).toHaveAttribute('data-photo-angle', 'back');
    await expect(img).toHaveAttribute('data-photo-set-id', 'TEST-SET-COAT-IVORY');
    await expect(img).toHaveAttribute('src', ivoryBack);

    // Optional Side view from same set
    await page.getByTestId('angle-side-btn').click();
    await expect(img).toHaveAttribute('data-photo-angle', 'side');
    await expect(img).toHaveAttribute('src', ivorySide);

    // Interactive zoom in, readout check, and reset
    await page.getByTestId('zoom-in-btn').click();
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('175%');
    await page.getByTestId('zoom-in-btn').click();
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('250%');
    await page.getByTestId('zoom-reset-btn').click();
    await expect(page.getByTestId('zoom-level-readout')).toHaveText('100%');

    // Switching variant to Slate switches strictly to Slate's own set and resets angle to Front
    await page.getByTestId('variant-btn-var-coat-slate').click();
    await expect(img).toHaveAttribute('data-photo-set-id', 'TEST-SET-COAT-SLATE');
    await expect(img).toHaveAttribute('data-photo-angle', 'front');
    await expect(img).toHaveAttribute('src', slateFront);
    await expect(page.getByTestId('model-height-info')).toContainText('182 cm');
    await expect(page.getByTestId('model-wearing-size-info')).toContainText('L');

    // Slate's Back view belongs strictly to Slate's set
    await page.getByTestId('angle-back-btn').click();
    await expect(img).toHaveAttribute('src', slateBack);

    // Variant without model photography (var-coat-espresso) falls back honestly to standard product photo
    await page.getByTestId('variant-btn-var-coat-espresso').click();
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

    // 1. Deep-link footwear product into Model View Studio
    await page.goto('/try-on/entoto-burnished-chelsea-boot', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('active-product-title')).toContainText('Chelsea Boot');
    await expect(page.locator('canvas')).toHaveCount(0);

    // 2. Non-apparel deep-link shows clear notice linking to standalone product page
    await page.goto('/try-on/lalibela-architectural-tote', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('non-wearable-notice')).toBeVisible();
    await expect(page.locator('a[href="/products/lalibela-architectural-tote"]').first()).toBeVisible();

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

    // /try-on works seamlessly with zero WebGL dependency
    await page.goto('/try-on', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('model-photo-gallery')).toBeVisible();
    await expect(page.getByTestId('active-model-image')).toBeVisible();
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
    await expect(page.getByTestId('model-photo-gallery')).toBeVisible();

    const tryOnOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(tryOnOverflow).toBeLessThanOrEqual(2);

    // Switch mobile studio tabs cleanly: Catalog -> Outfit -> Model View
    await page.getByTestId('mobile-tab-catalog').click();
    await expect(page.getByTestId('studio-catalog-panel')).toBeVisible();

    await page.getByTestId('mobile-tab-outfit').click();
    await expect(page.getByTestId('outfit-look-panel')).toBeVisible();

    await page.getByTestId('mobile-tab-viewer').click();
    await expect(page.getByTestId('model-photo-gallery')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
