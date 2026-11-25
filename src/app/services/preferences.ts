import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type CurrencyCode = 'USD' | 'ETB';
export type LocaleCode = 'en' | 'am';
export type TranslationKey = string;

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  /** Conversion multiplier relative to USD base catalog prices */
  rateFromUsd: number;
  decimals: number;
  position: 'prefix' | 'suffix';
}

export const DEFAULT_CURRENCY_CONFIGS: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    rateFromUsd: 1,
    decimals: 0,
    position: 'prefix',
  },
  ETB: {
    code: 'ETB',
    name: 'Ethiopian Birr',
    symbol: 'ETB ',
    rateFromUsd: 128,
    decimals: 0,
    position: 'prefix',
  },
};

const STORAGE_KEY = 'gebeya3d_preferences_v1';

interface StoredPreferences {
  currency?: CurrencyCode;
  locale?: LocaleCode;
  rates?: Partial<Record<CurrencyCode, number>>;
}

export const TRANSLATIONS: Record<LocaleCode, Record<string, string>> = {
  en: {
    // Navigation & global chrome
    grandAtrium: 'Grand Atrium',
    vendors: 'Vendors',
    vendorDirectory: 'Vendor Directory',
    catalog: 'Catalog',
    fashion: 'Fashion',
    footwear: 'Footwear',
    search: 'Search',
    tryOnStudio: 'Try-On Studio',
    bag: 'Bag',
    shoppingBag: 'Shopping Bag',
    shoppingCart: 'Shopping Cart',
    fullCart: 'Full Cart',
    checkout: 'Checkout',
    savedWishlist: 'Saved Wishlist',
    assetCredits: '3D Asset Credits',
    currencyLabel: 'Currency',
    languageLabel: 'Language',
    demoDataNotice: 'Demonstration showcase · Local catalog & simulated checkout',
    footerSimulationDisclaimer:
      'Vendor verifications, ratings, pricing, and checkout flows are simulated locally for frontend demonstration.',

    // Product cards & detail
    tryOnAvatar: 'Try On Avatar',
    tryOnInStudio: 'Try On Avatar in 3D Fashion Studio',
    tryOnAction: 'Try On',
    inspectAction: 'Inspect',
    previewAction: 'Preview',
    finishes: 'finishes',
    finishAndColorway: 'Finish & Colorway',
    sizeAndFit: 'Size / Fit',
    addToBag: 'Add to Bag',
    viewBag: 'View Bag',
    materialsLabel: 'Materials',
    dimensionsLabel: 'Dimensions',
    classificationLabel: 'Classification',
    provenanceHeading: 'Atelier Provenance & Specifications',
    relatedWorks: 'Related Works',
    recentlyViewed: 'Recently Viewed',
    continueExploring: 'Continue Exploring',
    browsingTrail: 'Your Browsing Trail',
    inStock: 'In Stock',
    lowStock: 'Low Stock',
    outOfStock: 'Out of Stock',
    availableUnits: 'available',
    demoPricing: 'Demo Pricing',
    frontendDemoCheckoutNote: 'Frontend demonstration · Simulated checkout only',
    illustrativePreviewNotice: 'Illustrative 3D preview – actual product may differ.',
    illustrativeShort: 'Illustrative 3D preview',
    exactModelBadge: 'Verified Exact 3D Model',
    previewStatusLabel: '3D Preview Status',
    illustrativeDetailNote:
      'Illustrative open-licensed model — actual atelier piece may differ. Seller-provided exact 3D scans are supported per listing.',
    exactDetailNote:
      'Seller-verified exact 3D scan of this product SKU.',

    // Virtual Try-On Studio
    studioEyebrow: 'Gebeya Virtual Fashion Studio',
    studioHeading: '3D Avatar Try-On & Outfit Builder',
    modelCollection: 'Model Collection',
    modelCollectionHint: 'All 6 models share the canonical rig; switching preserves your outfit.',
    wardrobe: 'Wardrobe',
    outfitBuilder: 'Outfit Builder',
    footwearFocus: 'Footwear Focus',
    fullBodyView: 'Full Body',
    autoRotate: 'Auto-Rotate',
    pauseRotation: 'Pause',
    resetView: 'Reset',
    runway3d: '3D Runway',
    preview2d: '2D Preview',
    wearOnModel: 'Wear on Model',
    removeFromModel: 'Remove',
    addEntireOutfit: 'Add Entire Outfit to Bag',
    saveLook: 'Save Look',
    saveLookHeading: 'Save Current Look Locally',
    savedLooks: 'Saved Looks',
    runwayPreset: 'Runway Preset',
    clearAction: 'Clear',
    sizeGuide: 'Size Guide',
    fitEaseDisclaimer:
      'Visual proportion ease preview only — not a tailored body-measurement simulation.',
    preparingModel: 'Preparing rigged model...',
    fittingGarment: 'Fitting garment...',
    orbitHint: 'Drag to orbit 360° · Scroll or pinch to zoom',
    webglPausedTitle: '3D Graphics Context Paused',
    webglPausedBody:
      'Your browser temporarily paused WebGL rendering. Reload the 3D runway or continue styling in 2D Preview mode.',
    restore3d: 'Restore 3D',
    use2dPreview: 'Use 2D Preview',
    fallback2dTitle: '2D Studio Lookbook Fallback',
    currentStyledPieces: 'Current Styled Pieces',
    noGarmentsWorn: 'No garments worn yet',
    noGarmentsWornHint: 'Pick pieces from the Wardrobe tab or load the Runway Preset.',
    shoeSizeLabel: 'Shoe Size',
    shoeWidthLabel: 'Width',
    presetFront: 'Front',
    presetBack: 'Back',
    presetLeft: 'Left',
    presetRight: 'Right',
    presetSide: 'Side',
    presetTop: 'Top',
    preset360: '360°',
    presetSole: 'Sole Inspection',
    slotAll: 'All',
    slotOuterwear: 'Outerwear',
    slotTop: 'Tops',
    slotBottom: 'Bottoms',
    slotDress: 'Dresses',
    slotFootwear: 'Footwear',
    slotAccessory: 'Accessories',
    myMeasurements: 'My Measurements',
    measurementsHint: 'Estimate apparel & shoe sizes and preview proportion ease.',
    heightCmLabel: 'Height (cm)',
    chestCmLabel: 'Chest (cm)',
    waistCmLabel: 'Waist (cm)',
    hipCmLabel: 'Hip (cm)',
    footCmLabel: 'Foot (cm)',
    fitPreferenceLabel: 'Fit Preference',
    fitTailored: 'Tailored',
    fitRegular: 'Regular',
    fitRelaxed: 'Relaxed',
    recommendedSize: 'Recommended',
    applyRecommendedFit: 'Apply Recommended Fit',
    resetMeasurements: 'Reset',

    // Cart & Simulated Checkout
    multiVendorBag: 'Multi-Vendor Bag',
    continueExploringVendors: 'Continue Exploring Vendors',
    emptyCartTitle: 'Your shopping cart is empty',
    emptyBagTitle: 'Your bag is empty',
    browseVendors: 'Browse Vendors',
    orderSummary: 'Order Summary',
    subtotal: 'Subtotal',
    courierShipping: 'Courier Shipping',
    complimentary: 'Complimentary',
    estimatedTotal: 'Estimated Total',
    total: 'Total',
    proceedToCheckout: 'Proceed to Simulated Checkout',
    clearShoppingBag: 'Clear Shopping Bag',
    returnToCart: 'Return to Cart',
    simulatedCheckoutEyebrow: 'Frontend Simulation · No Real Payment Processed',
    simulatedCheckoutTitle: 'Simulated Checkout',
    recipientDetailsHeading: 'Recipient & Delivery Details',
    localSessionOnlyHint: 'Stored locally in your browser for this demo session only.',
    fullNameLabel: 'Full Name',
    emailLabel: 'Email Address',
    cityLabel: 'City',
    streetAddressLabel: 'Street Address',
    courierNotesLabel: 'Courier Notes (Optional)',
    demoCheckoutNoticeTitle: 'Simulated Demo Checkout — No Real Payment',
    demoCheckoutNoticeBody:
      'Gebeya 3D is a standalone frontend demonstration. Submitting this form creates a local simulated order confirmation without charging any card, collecting payment details, or calling external payment APIs.',
    confirmSimulatedOrder: 'Confirm Simulated Order',
    orderBreakdown: 'Order Breakdown',
    simulatedOrderConfirmed: 'Simulated Order Confirmed · No Payment Charged',
    thankYou: 'Thank you',
    orderReference: 'Order Reference',
    placedAt: 'Placed At',
    deliveryDestination: 'Delivery Destination',
    orderTotal: 'Order Total',
    returnToGrandAtrium: 'Return to Grand Atrium',
    exploreVendors: 'Explore Vendors',
    noItemsCheckoutTitle: 'No items ready for checkout',
    noItemsCheckoutBody:
      'Add one or more pieces to your shopping bag before proceeding to simulated checkout.',

    // Quality & Viewer controls
    qualityAuto: 'Auto',
    qualityHigh: 'High',
    qualityBalanced: 'Balanced',
    qualityLite: 'Lite',
    view3d: '3D View',
    studioPhoto: 'Studio Photo',
    view2d: '2D View',
    returnTo3dView: 'Return to 3D View',
    retry3dView: 'Retry 3D View',
    switchTo2dView: 'Switch to 2D View',
    sellerUploadReadyTitle: 'Seller 3D Upload Readiness & Validation Spec',

    // Viewer & Try-On Studio labels
    tryOnHeaderTitle: '3D Avatar Try-On & Outfit Builder',
    modelsLabel: 'Models',
    frontView: 'Front',
    backView: 'Back',
    leftView: 'Left',
    rightView: 'Right',
    sideView: 'Side',
    topView: 'Top',
    threeSixtyView: '360°',
    soleInspection: 'Sole Inspection',
    allPieces: 'All',
    outerwear: 'Outerwear',
    tops: 'Tops',
    bottoms: 'Bottoms',
    dresses: 'Dresses',
    eyewear: 'Eyewear',
    heightCm: 'Height (cm)',
    chestCm: 'Chest (cm)',
    waistCm: 'Waist (cm)',
    hipCm: 'Hip (cm)',
    footLengthCm: 'Foot (cm)',
    fitPreference: 'Fit Preference',
    tailoredFit: 'Tailored',
    regularFit: 'Regular',
    relaxedFit: 'Relaxed',
    recommendedFit: 'Recommended Fit',
    recommendedModel: 'Closest Model',
    poseLabel: 'Studio Pose',
    poseEditorial: 'Editorial',
    poseWalk: 'Walk',
    poseTurn: 'Turn',
    poseNeutral: 'Neutral',
    fitAssessmentTitle: 'Zone Fit Comfort',
    zoneChest: 'Chest',
    zoneWaist: 'Waist',
    zoneHips: 'Hips',
    zoneFootwear: 'Footwear',
    fitStatusSnug: 'Snug',
    fitStatusTailored: 'Tailored',
    fitStatusIdeal: 'Ideal',
    fitStatusRelaxed: 'Relaxed',
  },
  am: {
    // Navigation & global chrome
    grandAtrium: 'ዋና አዳራሽ',
    vendors: 'ነጋዴዎች',
    vendorDirectory: 'የነጋዴዎች ማውጫ',
    catalog: 'ካታሎግ',
    fashion: 'ፋሽን',
    footwear: 'ጫማዎች',
    search: 'ፈልግ',
    tryOnStudio: 'የልብስ ሙከራ',
    bag: 'ቦርሳ',
    shoppingBag: 'የግዢ ቦርሳ',
    shoppingCart: 'የግዢ ጋሪ',
    fullCart: 'ሙሉ ጋሪ',
    checkout: 'ምሳሌያዊ ክፍያ',
    savedWishlist: 'የተመረጡ ምርቶች',
    assetCredits: 'የ3D ንብረት ምስጋናዎች',
    currencyLabel: 'ምንዛሪ',
    languageLabel: 'ቋንቋ',
    demoDataNotice: 'የማሳያ ገበያ · የአካባቢ ካታሎግ እና ምሳሌያዊ ክፍያ',
    footerSimulationDisclaimer:
      'የነጋዴ ማረጋገጫዎች፣ ደረጃዎች፣ ዋጋዎች እና የክፍያ ሂደቶች ለማሳያ ብቻ በአካባቢ የተመሰሉ ናቸው።',

    // Product cards & detail
    tryOnAvatar: 'በሞዴል ሞክር',
    tryOnInStudio: 'በ3D ፋሽን ስቱዲዮ በሞዴል ሞክር',
    tryOnAction: 'ሞክር',
    inspectAction: 'መርምር',
    previewAction: 'ቅድመ-እይታ',
    finishes: 'ቀለሞች',
    finishAndColorway: 'ቀለም እና ቅርጽ',
    sizeAndFit: 'መጠን / ልኬት',
    addToBag: 'ወደ ቦርሳ ጨምር',
    viewBag: 'ቦርሳውን ይመልከቱ',
    materialsLabel: 'ቁሳቁሶች',
    dimensionsLabel: 'ልኬቶች',
    classificationLabel: 'ምድብ',
    provenanceHeading: 'የምርት ዝርዝር እና አመጣጥ',
    relatedWorks: 'ተዛማጅ ምርቶች',
    recentlyViewed: 'በቅርቡ የታዩ',
    continueExploring: 'ማሰስዎን ይቀጥሉ',
    browsingTrail: 'የእይታ ታሪክዎ',
    inStock: 'በክምችት አለ',
    lowStock: 'አነስተኛ ክምችት',
    outOfStock: 'ክምችት አልቋል',
    availableUnits: 'ይገኛሉ',
    demoPricing: 'የማሳያ ዋጋ',
    frontendDemoCheckoutNote: 'የማሳያ መድረክ · ምሳሌያዊ ትዕዛዝ ብቻ',
    illustrativePreviewNotice: 'ምሳሌያዊ የ3D ቅድመ-እይታ — ትክክለኛው ምርት ሊለያይ ይችላል።',
    illustrativeShort: 'ምሳሌያዊ 3D እይታ',
    exactModelBadge: 'የተረጋገጠ ትክክለኛ 3D ሞዴል',
    previewStatusLabel: 'የ3D ቅድመ-እይታ ሁኔታ',
    illustrativeDetailNote:
      'ምሳሌያዊ ክፍት-ፈቃድ 3D ሞዴል — ትክክለኛው ምርት ሊለያይ ይችላል። ነጋዴዎች ትክክለኛ 3D ሞዴል ማስገባት ይችላሉ።',
    exactDetailNote: 'በነጋዴው የተረጋገጠ ትክክለኛ የ3D ምርት ሞዴል።',

    // Virtual Try-On Studio
    studioEyebrow: 'ገበያ ምናባዊ ፋሽን ስቱዲዮ',
    studioHeading: 'የ3D ሞዴል ልብስ ሙከራ እና አዘጋጅ',
    modelCollection: 'የሞዴሎች ስብስብ',
    modelCollectionHint: 'ሁሉም 6 ሞዴሎች ተመሳሳይ አጽም ይጋራሉ፤ ሞዴል መቀየር ልብስዎን ይጠብቃል።',
    wardrobe: 'ልብሶች',
    outfitBuilder: 'የልብስ አዘጋጅ',
    footwearFocus: 'የጫማ እይታ',
    fullBodyView: 'ሙሉ አካል',
    autoRotate: 'ራስ-ሰር ማዞር',
    pauseRotation: 'አቁም',
    resetView: 'ዳግም ጀምር',
    runway3d: '3D መድረክ',
    preview2d: '2D እይታ',
    wearOnModel: 'በሞዴል አልብስ',
    removeFromModel: 'አውጣ',
    addEntireOutfit: 'ሙሉ ልብሱን ወደ ቦርሳ ጨምር',
    saveLook: 'ልብሱን አስቀምጥ',
    saveLookHeading: 'የአሁኑን አለባበስ በአካባቢ አስቀምጥ',
    savedLooks: 'የተቀመጡ አለባበሶች',
    runwayPreset: 'መደበኛ አለባበስ',
    clearAction: 'አጽዳ',
    sizeGuide: 'የመጠን መመሪያ',
    fitEaseDisclaimer: 'የቅርጽ ቅድመ-እይታ ብቻ — ትክክለኛ የሰውነት ልኬት አይደለም።',
    preparingModel: '3D ሞዴል በመዘጋጀት ላይ...',
    fittingGarment: 'ልብስ በመግጠም ላይ...',
    orbitHint: 'ለማዞር ይጎትቱ · ለማጉላት ያሽከርክሩ',
    webglPausedTitle: 'የ3D ግራፊክስ ጊዜያዊ መቋረጥ',
    webglPausedBody:
      'አሳሽዎ የWebGL 3D እይታን ለጊዜው አቁሟል። 3D መድረኩን እንደገና ይጫኑ ወይም በ2D እይታ ይቀጥሉ።',
    restore3d: '3D መልስ',
    use2dPreview: '2D እይታ ተጠቀም',
    fallback2dTitle: 'የ2D ስቱዲዮ ቅድመ-እይታ',
    currentStyledPieces: 'የተለበሱ ምርቶች',
    noGarmentsWorn: 'እስካሁን የተለበሰ ልብስ የለም',
    noGarmentsWornHint: 'ከልብሶች ትር ምርቶችን ይምረጡ ወይም መደበኛ አለባበስን ይጫኑ።',
    shoeSizeLabel: 'የጫማ መጠን',
    shoeWidthLabel: 'ስፋት',
    presetFront: 'ፊት',
    presetBack: 'ጀርባ',
    presetLeft: 'ግራ',
    presetRight: 'ቀኝ',
    presetSide: 'ጎን',
    presetTop: 'ከላይ',
    preset360: '360°',
    presetSole: 'የሶል ምርመራ',
    slotAll: 'ሁሉም',
    slotOuterwear: 'ካፖርት እና ጃኬት',
    slotTop: 'ሸሚዝ',
    slotBottom: 'ሱሪ',
    slotDress: 'ቀሚስ',
    slotFootwear: 'ጫማ',
    slotAccessory: 'መነጽር እና ጌጥ',
    myMeasurements: 'የእኔ ልኬቶች',
    measurementsHint: 'የልብስ እና የጫማ መጠን ግምት እና የቅርጽ ቅድመ-እይታ።',
    heightCmLabel: 'ቁመት (ሴ.ሜ)',
    chestCmLabel: 'ደረት (ሴ.ሜ)',
    waistCmLabel: 'ወገብ (ሴ.ሜ)',
    hipCmLabel: 'ዳሌ (ሴ.ሜ)',
    footCmLabel: 'እግር (ሴ.ሜ)',
    fitPreferenceLabel: 'የልብስ ምቾት',
    fitTailored: 'ጠባብ',
    fitRegular: 'መደበኛ',
    fitRelaxed: 'ሰፊ',
    recommendedSize: 'የሚመከር',
    applyRecommendedFit: 'የሚመከረውን መጠን ተግብር',
    resetMeasurements: 'ዳግም ጀምር',

    // Cart & Simulated Checkout
    multiVendorBag: 'የብዙ ነጋዴዎች ቦርሳ',
    continueExploringVendors: 'ነጋዴዎችን ማሰስ ይቀጥሉ',
    emptyCartTitle: 'የግዢ ጋሪዎ ባዶ ነው',
    emptyBagTitle: 'ቦርሳዎ ባዶ ነው',
    browseVendors: 'ነጋዴዎችን ይመልከቱ',
    orderSummary: 'የትዕዛዝ ማጠቃለያ',
    subtotal: 'ንዑስ ድምር',
    courierShipping: 'የመላኪያ ክፍያ',
    complimentary: 'ነጻ',
    estimatedTotal: 'የተገመተ ድምር',
    total: 'ጠቅላላ ድምር',
    proceedToCheckout: 'ወደ ምሳሌያዊ ክፍያ ይቀጥሉ',
    clearShoppingBag: 'ቦርሳውን አጽዳ',
    returnToCart: 'ወደ ጋሪ ተመለስ',
    simulatedCheckoutEyebrow: 'የማሳያ ሂደት · እውነተኛ ክፍያ አይፈጸምም',
    simulatedCheckoutTitle: 'ምሳሌያዊ ክፍያ (ማሳያ)',
    recipientDetailsHeading: 'የተቀባይ እና የአድራሻ መረጃ',
    localSessionOnlyHint: 'ለዚህ የማሳያ ጊዜ ብቻ በአሳሽዎ ውስጥ ይቀመጣል።',
    fullNameLabel: 'ሙሉ ስም',
    emailLabel: 'ኢሜይል',
    cityLabel: 'ከተማ',
    streetAddressLabel: 'አድራሻ',
    courierNotesLabel: 'ተጨማሪ ማስታወሻ (አማራጭ)',
    demoCheckoutNoticeTitle: 'ምሳሌያዊ የማሳያ ትዕዛዝ — እውነተኛ ክፍያ የለም',
    demoCheckoutNoticeBody:
      'ገበያ 3D ለማሳያ ብቻ የተዘጋጀ ገጽ ነው። ይህን ቅጽ መላክ ምንም ካርድ ሳያስከፍል እና የክፍያ መረጃ ሳይሰበስብ የአካባቢ ምሳሌያዊ ደረሰኝ ብቻ ይፈጥራል።',
    confirmSimulatedOrder: 'ምሳሌያዊ ትዕዛዝ አረጋግጥ',
    orderBreakdown: 'የትዕዛዝ ዝርዝር',
    simulatedOrderConfirmed: 'ምሳሌያዊ ትዕዛዝ ተረጋግጧል · ክፍያ አልተከፈለም',
    thankYou: 'እናመሰግናለን',
    orderReference: 'የትዕዛዝ ቁጥር',
    placedAt: 'የተላከበት ሰዓት',
    deliveryDestination: 'የመላኪያ አድራሻ',
    orderTotal: 'ጠቅላላ ዋጋ',
    returnToGrandAtrium: 'ወደ ዋና አዳራሽ ተመለስ',
    exploreVendors: 'ነጋዴዎችን ያስሱ',
    noItemsCheckoutTitle: 'ለምሳሌያዊ ክፍያ ዝግጁ የሆነ ምርት የለም',
    noItemsCheckoutBody: 'ወደ ምሳሌያዊ ክፍያ ከመቀጠልዎ በፊት ምርቶችን ወደ ቦርሳዎ ይጨምሩ።',

    // Quality & Viewer controls
    qualityAuto: 'ራስ-ሰር',
    qualityHigh: 'ከፍተኛ',
    qualityBalanced: 'መካከለኛ',
    qualityLite: 'ቀላል',
    view3d: '3D እይታ',
    studioPhoto: 'የስቱዲዮ ፎቶ',
    view2d: '2D እይታ',
    returnTo3dView: 'ወደ 3D እይታ ተመለስ',
    retry3dView: '3D እንደገና ሞክር',
    switchTo2dView: 'ወደ 2D እይታ ቀይር',
    sellerUploadReadyTitle: 'የነጋዴ 3D ሞዴል መስፈርቶች እና ማረጋገጫ',

    // Viewer & Try-On Studio labels
    tryOnHeaderTitle: 'የ3D ሞዴል ልብስ ሙከራ እና አዘጋጅ',
    modelsLabel: 'ሞዴሎች',
    frontView: 'ፊት',
    backView: 'ጀርባ',
    leftView: 'ግራ',
    rightView: 'ቀኝ',
    sideView: 'ጎን',
    topView: 'ከላይ',
    threeSixtyView: '360°',
    soleInspection: 'የሶል ምርመራ',
    allPieces: 'ሁሉም',
    outerwear: 'ካፖርት እና ጃኬት',
    tops: 'ሸሚዝ',
    bottoms: 'ሱሪ',
    dresses: 'ቀሚስ',
    eyewear: 'መነጽር',
    heightCm: 'ቁመት (ሴ.ሜ)',
    chestCm: 'ደረት (ሴ.ሜ)',
    waistCm: 'ወገብ (ሴ.ሜ)',
    hipCm: 'ዳሌ (ሴ.ሜ)',
    footLengthCm: 'እግር (ሴ.ሜ)',
    fitPreference: 'የልብስ ምቾት',
    tailoredFit: 'ጠባብ',
    regularFit: 'መደበኛ',
    relaxedFit: 'ሰፊ',
    recommendedFit: 'የሚመከር መጠን',
    recommendedModel: 'ተቀራራቢ ሞዴል',
    poseLabel: 'የሞዴል እንቅስቃሴ',
    poseEditorial: 'መደበኛ አቋቋም',
    poseWalk: 'መራመድ',
    poseTurn: 'መዞር',
    poseNeutral: 'ቀጥ ያለ',
    fitAssessmentTitle: 'የሰውነት ክፍል ምቾት',
    zoneChest: 'ደረት',
    zoneWaist: 'ወገብ',
    zoneHips: 'ዳሌ',
    zoneFootwear: 'ጫማ',
    fitStatusSnug: 'ጠበቅ ያለ',
    fitStatusTailored: 'የተስተካከለ',
    fitStatusIdeal: 'ተስማሚ',
    fitStatusRelaxed: 'ሰፊ',
  },
};

/**
 * Frontend-only configurable currency (USD / ETB) and localization (English / Amharic) service.
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly platformId = inject(PLATFORM_ID);

  readonly currency = signal<CurrencyCode>('USD');
  readonly locale = signal<LocaleCode>('en');
  readonly currencyConfigs = signal<Record<CurrencyCode, CurrencyConfig>>({
    USD: { ...DEFAULT_CURRENCY_CONFIGS.USD },
    ETB: { ...DEFAULT_CURRENCY_CONFIGS.ETB },
  });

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

  getCurrencyConfig(code: CurrencyCode = this.currency()): CurrencyConfig {
    return this.currencyConfigs()[code] ?? DEFAULT_CURRENCY_CONFIGS.USD;
  }

  /**
   * Configures the conversion rate relative to USD at runtime (e.g. from backend exchange rates).
   */
  setCurrencyRate(code: CurrencyCode, rateFromUsd: number): void {
    if (!Number.isFinite(rateFromUsd) || rateFromUsd <= 0) return;
    this.currencyConfigs.update((configs) => ({
      ...configs,
      [code]: { ...configs[code], rateFromUsd },
    }));
    this.persist();
  }

  /**
   * Formats a USD catalog price in the active display currency using configurable rates.
   */
  formatPrice(usdAmount: number, currencyOverride?: CurrencyCode): string {
    const code = currencyOverride ?? this.currency();
    const cfg = this.getCurrencyConfig(code);
    const safe = Number.isFinite(usdAmount) ? usdAmount : 0;
    const converted = safe * cfg.rateFromUsd;
    const formatted =
      cfg.decimals > 0
        ? converted.toLocaleString('en-US', {
            minimumFractionDigits: cfg.decimals,
            maximumFractionDigits: cfg.decimals,
          })
        : Math.round(converted).toLocaleString('en-US');

    return cfg.position === 'suffix' ? `${formatted}${cfg.symbol}` : `${cfg.symbol}${formatted}`;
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
      if (parsed.rates) {
        const etbRate = parsed.rates.ETB;
        if (typeof etbRate === 'number' && Number.isFinite(etbRate) && etbRate > 0) {
          this.currencyConfigs.update((configs) => ({
            ...configs,
            ETB: { ...configs.ETB, rateFromUsd: etbRate },
          }));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const etbRate = this.currencyConfigs().ETB.rateFromUsd;
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          currency: this.currency(),
          locale: this.locale(),
          rates: etbRate !== DEFAULT_CURRENCY_CONFIGS.ETB.rateFromUsd ? { ETB: etbRate } : undefined,
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }
}
