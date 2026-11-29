import * as fs from 'fs';
import * as path from 'path';
import {
  MARKETPLACE_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
} from '../../../../frontend/src/app/data/mock-catalog';
import { buildWearableGarmentCatalog } from '../../../../frontend/src/app/data/tryon-catalog';

const OUTPUT_PATH = path.resolve(__dirname, 'fixtures', 'catalog-snapshot.json');

function main() {
  const wearableGarments = buildWearableGarmentCatalog(MOCK_PRODUCTS);

  const snapshot = {
    generatedAt: new Date().toISOString(),
    sourceFiles: [
      'apps/frontend/src/app/data/mock-catalog.ts',
      'apps/frontend/src/app/data/tryon-catalog.ts',
    ],
    counts: {
      categories: MARKETPLACE_CATEGORIES.length,
      vendors: MOCK_VENDORS.length,
      products: MOCK_PRODUCTS.length,
      wearableGarments: wearableGarments.length,
    },
    categories: MARKETPLACE_CATEGORIES,
    vendors: MOCK_VENDORS,
    products: MOCK_PRODUCTS,
    wearableGarments,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2), 'utf8');

  console.log(
    `Exported catalog snapshot to ${OUTPUT_PATH}: ` +
      `${snapshot.counts.categories} categories, ` +
      `${snapshot.counts.vendors} vendors, ` +
      `${snapshot.counts.products} products, ` +
      `${snapshot.counts.wearableGarments} wearable garments.`,
  );
}

main();
