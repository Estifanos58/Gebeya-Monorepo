import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type CurrencyCode = 'USD' | 'ETB';
export type LocaleCode = 'en' | 'am';

const STORAGE_KEY = 'gebeya3d_preferences_v1';
const USD_TO_ETB_RATE = 128; // Demonstration display conversion rate (frontend-only)

interface StoredPreferences {
  currency?: CurrencyCode;
  locale?: LocaleCode;
}

const TRANSLATIONS: Record<LocaleCode, Record<string, string>> = {
  en: {
    grandAtrium: 'Grand Atrium',
    vendors: 'Vendors',
    catalog: 'Catalog',
    fashion: 'Fashion',
    footwear: 'Footwear',
    search: 'Search',
    tryOnStudio: 'Try-On Studio',
    bag: 'Bag',
    tryOnAvatar: 'Try On Avatar',
    tryOnAction: 'Try On',
    inspectAction: 'Inspect',
    finishes: 'finishes',
    wearOnModel: 'Wear on Model',
    removeFromModel: 'Remove',
    addToBag: 'Add to Bag',
    addEntireOutfit: 'Add Entire Outfit to Bag',
    saveLook: 'Save Look',
    sizeGuide: 'Size Guide',
    modelCollection: 'Model Collection',
    wardrobe: 'Wardrobe',
    outfitBuilder: 'Outfit Builder',
    footwearFocus: 'Footwear Focus',
    fullBodyView: 'Full Body',
    autoRotate: 'Auto-Rotate',
    pauseRotation: 'Pause',
    resetView: 'Reset',
    assetCredits: '3D Asset Credits',
    illustrativePreviewNotice: 'Illustrative 3D preview – actual product may differ.',
    illustrativeShort: 'Illustrative 3D preview',
    fitEaseDisclaimer:
      'Visual proportion ease preview only — not a tailored body-measurement simulation.',
    currencyLabel: 'Currency',
    languageLabel: 'Language',
    demoDataNotice: 'Demonstration showcase · Local catalog & simulated checkout',
  },
  am: {
    grandAtrium: 'ዋና አዳራሽ',
    vendors: 'ነጋዴዎች',
    catalog: 'ካታሎግ',
    fashion: 'ፋሽን',
    footwear: 'ጫማዎች',
    search: 'ፈልግ',
    tryOnStudio: 'የልብስ ሙከራ',
    bag: 'ቦርሳ',
    tryOnAvatar: 'በሞዴል ሞክር',
    tryOnAction: 'ሞክር',
    inspectAction: 'መርምር',
    finishes: 'ቀለሞች',
    wearOnModel: 'በሞዴል አልብስ',
    removeFromModel: 'አውጣ',
    addToBag: 'ወደ ቦርሳ ጨምር',
    addEntireOutfit: 'ሙሉ ልብሱን ወደ ቦርሳ ጨምር',
    saveLook: 'ልብሱን አስቀምጥ',
    sizeGuide: 'የመጠን መመሪያ',
    modelCollection: 'የሞዴሎች ስብስብ',
    wardrobe: 'ልብሶች',
    outfitBuilder: 'የልብስ አዘጋጅ',
    footwearFocus: 'የጫማ እይታ',
    fullBodyView: 'ሙሉ አካል',
    autoRotate: 'ራስ-ሰር ማዞር',
    pauseRotation: 'አቁም',
    resetView: 'ዳግም ጀምር',
    assetCredits: 'የ3D ንብረት ምስጋናዎች',
    illustrativePreviewNotice: 'ምሳሌያዊ የ3D ቅድመ-እይታ — ትክክለኛው ምርት ሊለያይ ይችላል።',
    illustrativeShort: 'ምሳሌያዊ 3D እይታ',
    fitEaseDisclaimer: 'የቅርጽ ቅድመ-እይታ ብቻ — ትክክለኛ የሰውነት ልኬት አይደለም።',
    currencyLabel: 'ምንዛሪ',
    languageLabel: 'ቋንቋ',
    demoDataNotice: 'የማሳያ ገበያ · የአካባቢ ካታሎግ እና ምሳሌያዊ ክፍያ',
  },
};

/**
 * Frontend-only currency (USD / ETB) and localization (English / Amharic) preferences.
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly platformId = inject(PLATFORM_ID);

  readonly currency = signal<CurrencyCode>('USD');
  readonly locale = signal<LocaleCode>('en');

  constructor() {
    this.hydrate();
  }

  setCurrency(next: CurrencyCode): void {
    this.currency.set(next);
    this.persist();
  }

  toggleCurrency(): void {
    this.setCurrency(this.currency() === 'USD' ? 'ETB' : 'USD');
  }

  setLocale(next: LocaleCode): void {
    this.locale.set(next);
    this.persist();
  }

  toggleLocale(): void {
    this.setLocale(this.locale() === 'en' ? 'am' : 'en');
  }

  /**
   * Formats a USD catalog price in the active display currency (USD or ETB).
   */
  formatPrice(usdAmount: number, currencyOverride?: CurrencyCode): string {
    const code = currencyOverride ?? this.currency();
    const safe = Number.isFinite(usdAmount) ? usdAmount : 0;
    if (code === 'ETB') {
      const etb = Math.round(safe * USD_TO_ETB_RATE);
      return `ETB ${etb.toLocaleString('en-US')}`;
    }
    return `$${Math.round(safe).toLocaleString('en-US')}`;
  }

  t(key: string): string {
    const dict = TRANSLATIONS[this.locale()];
    return dict[key] ?? TRANSLATIONS.en[key] ?? key;
  }

  private hydrate(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredPreferences;
      if (parsed.currency === 'USD' || parsed.currency === 'ETB') {
        this.currency.set(parsed.currency);
      }
      if (parsed.locale === 'en' || parsed.locale === 'am') {
        this.locale.set(parsed.locale);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          currency: this.currency(),
          locale: this.locale(),
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }
}
