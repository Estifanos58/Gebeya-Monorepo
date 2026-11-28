import * as fs from 'fs';
import * as path from 'path';
import { deterministicUuid } from '@/utils/deterministic-uuid';
import { runDemoSeed } from './seed-demo';

describe('Demo Fixtures & Seed Safety', () => {
  it('has complete frontend fixture snapshots matching expected catalog counts', () => {
    const catalogPath = path.resolve(__dirname, 'fixtures', 'catalog-snapshot.json');
    const platformPath = path.resolve(__dirname, 'fixtures', 'platform-demo-snapshot.json');

    expect(fs.existsSync(catalogPath)).toBe(true);
    expect(fs.existsSync(platformPath)).toBe(true);

    const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    const platform = JSON.parse(fs.readFileSync(platformPath, 'utf8'));

    expect(catalog.categories.length).toBe(6);
    expect(catalog.vendors.length).toBe(53);
    expect(catalog.products.length).toBe(130);
    expect(catalog.wearableGarments.length).toBe(28);

    expect(platform.users.length).toBe(3);
    expect(platform.users.some((u: any) => u.role === 'admin')).toBe(false);
    expect(platform.vendorApplications.length).toBe(2);
    expect(platform.reviews.length).toBe(4);
    expect(platform.questions.length).toBe(2);
    expect(platform.customerOrders.length).toBe(4);
    expect(platform.vendorSlices.length).toBe(4);
  });

  it('produces identical deterministic UUIDs across repeated calls', () => {
    const a = deterministicUuid('prod-shemma-coat');
    const b = deterministicUuid('prod-shemma-coat');
    const c = deterministicUuid('prod-chelsea-boot');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('is exported as a callable function for integration/CLI execution', () => {
    expect(typeof runDemoSeed).toBe('function');
  });
});
