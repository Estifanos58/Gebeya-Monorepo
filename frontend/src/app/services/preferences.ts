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
    tryOnStudio: 'Model View',
    bag: 'Bag',
    shoppingBag: 'Shopping Bag',
    shoppingCart: 'Shopping Cart',
    fullCart: 'Full Cart',
    checkout: 'Checkout',
    savedWishlist: 'Saved Wishlist',
    assetCredits: '3D Asset Credits',
    currencyLabel: 'Currency',
    languageLabel: 'Language',
    signIn: 'Sign In',
    myAccount: 'My Account',
    vendorStudio: 'Vendor Studio',
    sellOnGebeya: 'Sell on Gebeya',
    applicationStatus: 'Application',
    signOut: 'Sign Out',
    demoDataNotice: 'Demonstration showcase · Local catalog & simulated checkout',
    footerSimulationDisclaimer:
      'Vendor verifications, ratings, pricing, and checkout flows are simulated locally for frontend demonstration.',

    // Product cards & detail
    tryOnAvatar: 'Model View',
    tryOnInStudio: 'Open in Model View Studio',
    tryOnAction: 'Model View',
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

    // Model View Studio
    studioEyebrow: 'Gebeya 3D Model View Studio',
    studioHeading: '3D Model View Studio',
    studioSubtitle:
      'Interactive 3D product previews across apparel, footwear, leather goods, fine jewelry, home objects, and timepieces with live colorway finishes and collection curation.',
    modelCollection: '3D Studio Models',
    modelCollectionHint: 'Orbit 360°, switch camera angles, and preview finishes live on every 3D object.',
    wardrobe: 'Catalog',
    outfitBuilder: 'Outfit & Collection',
    modelViewTab: '3D View',
    outfitTab: 'Collection',
    addToOutfit: 'Add to Set',
    inOutfit: 'In Set',
    viewPhotoAction: '3D View',
    inspectIn3dAction: '3D View',
    stage3dMode: '3D Model',
    stagePhotoMode: 'Photo Gallery',
    curatedLookPreset: 'Curated Look',
    inspectProduct3d: 'Product Page',
    descriptionAndMaterials: 'Description & Materials',
    detailView: 'Detail',
    loadingPhotograph: 'Loading photograph...',
    photoLoadError:
      'This photograph could not be loaded right now. Check your connection or try reloading.',
    retryPhoto: 'Retry Photo',
    modelHeightLabel: 'Model height',
    modelWearingSizeLabel: 'Photographed size',
    photoSetLabel: 'Set',
    modelPhotoUnavailableTitle: 'Model photography is unavailable for this item and colorway.',
    modelPhotoUnavailableBody:
      'Displaying the standard product photograph instead. Front and back model views will appear once verified studio photography is supplied for this variant.',
    fullscreenView: 'Fullscreen',
    exitFullscreen: 'Close Fullscreen',
    videoView: 'Video',
    sequence360View: '360° Photos',
    vendorApprovedPhoto: 'Vendor-approved studio photography',
    galleryInteractionHint: 'Scroll or pinch to zoom · Drag to pan · Arrow keys to browse',
    previousMedia: 'Previous view',
    nextMedia: 'Next view',
    videoLoadError: 'This product video could not be loaded right now.',
    drag360Hint: 'Drag across frames or use the scrubber to inspect every angle',
    frameCounterLabel: 'Frame',
    playSequence: 'Play 360°',
    pauseSequence: 'Pause 360°',
    multiProductPhotoNote:
      'Selected pieces are listed individually with their actual photographs rather than combined into a synthetic composite.',
    footwearFocus: 'Footwear Focus',
    fullBodyView: 'Full Body',
    autoRotate: 'Auto-Rotate',
    pauseRotation: 'Pause',
    resetView: 'Reset',
    runway3d: '3D View',
    preview2d: 'Model View',
    wearOnModel: 'Add to Outfit',
    removeFromModel: 'Remove',
    addEntireOutfit: 'Add Entire Outfit to Bag',
    saveLook: 'Save Look',
    saveLookHeading: 'Save Current Outfit Locally',
    savedLooks: 'Saved Looks',
    runwayPreset: 'Curated Look',
    clearAction: 'Clear',
    sizeGuide: 'Size Charts',
    fitEaseDisclaimer:
      'Product photography viewer only — reference size charts do not guarantee personalized physical fit.',
    preparingModel: 'Loading studio...',
    fittingGarment: 'Updating selection...',
    orbitHint: 'Click photograph or use zoom controls to inspect details',
    webglPausedTitle: '3D Graphics Context Paused',
    webglPausedBody:
      'Your browser temporarily paused WebGL rendering. Reload the 3D viewer or continue in 2D photography view.',
    restore3d: 'Restore 3D',
    use2dPreview: 'Use 2D View',
    fallback2dTitle: 'Studio Product Photography',
    currentStyledPieces: 'Selected Outfit Pieces',
    noGarmentsWorn: 'No items in your outfit yet',
    noGarmentsWornHint: 'Select pieces from the Catalog or load the Curated Look to compare items side by side.',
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
    slotAll: 'All 3D Objects',
    slotOuterwear: 'Outerwear',
    slotTop: 'Tops',
    slotBottom: 'Bottoms',
    slotDress: 'Dresses',
    slotFootwear: 'Footwear',
    slotBags: 'Bags & Leather',
    slotJewelry: 'Fine Jewelry',
    slotHome: 'Home & Objects',
    slotTimepiece: 'Timepieces',
    slotAccessory: 'Eyewear',
    myMeasurements: 'Size Reference',
    measurementsHint: 'Compare dimensions against the product size chart.',
    heightCmLabel: 'Height (cm)',
    chestCmLabel: 'Chest (cm)',
    waistCmLabel: 'Waist (cm)',
    hipCmLabel: 'Hip (cm)',
    footCmLabel: 'Foot (cm)',
    fitPreferenceLabel: 'Fit Preference',
    fitTailored: 'Tailored',
    fitRegular: 'Regular',
    fitRelaxed: 'Relaxed',
    recommendedSize: 'Reference',
    applyRecommendedFit: 'Apply Size',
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

    // Viewer & Model View Studio labels
    tryOnHeaderTitle: '3D Model View Studio',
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

    // Comparison, Reviews, Q&A, Discovery Filters & Sharing
    compareAction: 'Compare',
    comparingLabel: 'Comparing',
    compareProductsTitle: 'Side-by-Side Comparison',
    compareEmptyTitle: 'No pieces selected for comparison',
    compareEmptyBody: 'Select up to 4 pieces from any catalog or product page to compare finishes, sizing, stock, and 3D model status side by side.',
    highlightDifferences: 'Highlight Differences',
    shareCollection: 'Share Link',
    collectionLinkCopied: 'Shareable collection link copied to clipboard',
    productLinkCopied: 'Product link copied to clipboard',
    reviewsHeading: 'Collector Reviews',
    qaHeading: 'Atelier Q&A',
    writeReview: 'Write a Review',
    askQuestion: 'Ask the Atelier',
    simulatedReviewBadge: 'Demo Sample',
    sessionEntryBadge: 'Your Session',
    saveForLater: 'Save to Wishlist',
    priceRangeAll: 'All Prices',
    priceRangeUnder250: 'Under $250',
    priceRange250To600: '$250 – $600',
    priceRangeOver600: '$600+',
    inStockOnly: 'In Stock Only',
    searchCollectionPlaceholder: 'Search pieces, materials, or houses...',
    simulatedAnalyticsBadge: 'Simulated Baseline + Live Session Orders',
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
    tryOnStudio: 'የሞዴል እይታ',
    bag: 'ቦርሳ',
    shoppingBag: 'የግዢ ቦርሳ',
    shoppingCart: 'የግዢ ጋሪ',
    fullCart: 'ሙሉ ጋሪ',
    checkout: 'ምሳሌያዊ ክፍያ',
    savedWishlist: 'የተመረጡ ምርቶች',
    assetCredits: 'የ3D ንብረት ምስጋናዎች',
    currencyLabel: 'ምንዛሪ',
    languageLabel: 'ቋንቋ',
    signIn: 'ግባ',
    myAccount: 'መለያዬ',
    vendorStudio: 'የነጋዴ ስቱዲዮ',
    sellOnGebeya: 'በገበያ ይሽጡ',
    applicationStatus: 'ማመልከቻ',
    signOut: 'ውጣ',
    demoDataNotice: 'የማሳያ ገበያ · የአካባቢ ካታሎግ እና ምሳሌያዊ ክፍያ',
    footerSimulationDisclaimer:
      'የነጋዴ ማረጋገጫዎች፣ ደረጃዎች፣ ዋጋዎች እና የክፍያ ሂደቶች ለማሳያ ብቻ በአካባቢ የተመሰሉ ናቸው።',

    // Product cards & detail
    tryOnAvatar: 'የሞዴል እይታ',
    tryOnInStudio: 'በሞዴል እይታ ስቱዲዮ ክፈት',
    tryOnAction: 'ሞዴል እይታ',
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

    // Model View Studio
    studioEyebrow: 'ገበያ የ3D ሞዴል እይታ ስቱዲዮ',
    studioHeading: 'የ3D ሞዴል እይታ ስቱዲዮ',
    studioSubtitle:
      'የልብስ፣ ጫማ፣ የቆዳ ቦርሳ፣ ጌጣጌጥ፣ የቤት ዕቃዎች እና ሰዓቶች ቀጥታ የ3D ሞዴል እይታ ከቀለም ምርጫ እና ስብስብ አዘጋጅ ጋር።',
    modelCollection: 'የ3D ስቱዲዮ ሞዴሎች',
    modelCollectionHint: 'በ360° ያዙሩ፣ የካሜራ አቅጣጫ ይቀይሩ እና ቀለሞችን በቀጥታ በ3D ይመልከቱ።',
    wardrobe: 'ካታሎግ',
    outfitBuilder: 'የስብስብ አዘጋጅ',
    modelViewTab: '3D እይታ',
    outfitTab: 'ስብስብ',
    addToOutfit: 'ወደ ስብስብ ጨምር',
    inOutfit: 'ተመርጧል',
    viewPhotoAction: '3D እይታ',
    inspectIn3dAction: '3D እይታ',
    stage3dMode: '3D ሞዴል',
    stagePhotoMode: 'የፎቶ ማዕከል',
    curatedLookPreset: 'የተመረጠ አለባበስ',
    inspectProduct3d: 'የምርት ገጽ',
    descriptionAndMaterials: 'መግለጫ እና ቁሳቁሶች',
    detailView: 'ዝርዝር',
    loadingPhotograph: 'ፎቶ በመጫን ላይ...',
    photoLoadError: 'ይህ ፎቶ በአሁኑ ጊዜ ሊጫን አልቻለም። እባክዎ እንደገና ይሞክሩ።',
    retryPhoto: 'እንደገና ሞክር',
    modelHeightLabel: 'የሞዴል ቁመት',
    modelWearingSizeLabel: 'የለበሰው መጠን',
    photoSetLabel: 'ስብስብ',
    modelPhotoUnavailableTitle: 'ለዚህ ምርት እና ቀለም የሞዴል ፎቶግራፍ አይገኝም።',
    modelPhotoUnavailableBody:
      'መደበኛው የምርት ፎቶ እየታየ ነው። የተረጋገጠ የስቱዲዮ ሞዴል ፎቶ ሲቀርብ የፊት እና የጀርባ እይታዎች ይታያሉ።',
    fullscreenView: 'ሙሉ ማያ',
    exitFullscreen: 'ሙሉ ማያ ዝጋ',
    videoView: 'ቪዲዮ',
    sequence360View: '360° ፎቶዎች',
    vendorApprovedPhoto: 'በነጋዴ የተረጋገጠ የስቱዲዮ ፎቶግራፍ',
    galleryInteractionHint: 'ለማጉላት ያሸብልሉ · ለማንቀሳቀስ ይጎትቱ · በቀስት ቁልፎች ይቀይሩ',
    previousMedia: 'ቀዳሚ እይታ',
    nextMedia: 'ቀጣይ እይታ',
    videoLoadError: 'ይህ የምርት ቪዲዮ በአሁኑ ጊዜ ሊጫን አልቻለም።',
    drag360Hint: 'ሁሉንም አቅጣጫ ለማየት ፎቶዎቹን ወደ ግራ ወይም ቀኝ ይጎትቱ',
    frameCounterLabel: 'ክፈፍ',
    playSequence: '360° አጫውት',
    pauseSequence: '360° አቁም',
    multiProductPhotoNote:
      'የተመረጡ ምርቶች በተናጠል ከራሳቸው ትክክለኛ ፎቶ ጋር ይታያሉ እንጂ በተቀላቀለ ምስል አይሰሩም።',
    footwearFocus: 'የጫማ እይታ',
    fullBodyView: 'ሙሉ አካል',
    autoRotate: 'ራስ-ሰር ማዞር',
    pauseRotation: 'አቁም',
    resetView: 'ዳግም ጀምር',
    runway3d: '3D እይታ',
    preview2d: 'የሞዴል እይታ',
    wearOnModel: 'ወደ አለባበስ ጨምር',
    removeFromModel: 'አውጣ',
    addEntireOutfit: 'ሙሉ ልብሱን ወደ ቦርሳ ጨምር',
    saveLook: 'አለባበሱን አስቀምጥ',
    saveLookHeading: 'የአሁኑን አለባበስ በአካባቢ አስቀምጥ',
    savedLooks: 'የተቀመጡ አለባበሶች',
    runwayPreset: 'የተመረጠ አለባበስ',
    clearAction: 'አጽዳ',
    sizeGuide: 'የመጠን ሰንጠረዥ',
    fitEaseDisclaimer: 'የምርት ፎቶ እይታ ብቻ — የመጠን ሰንጠረዦች የግል አካል ልኬት ዋስትና አይሰጡም።',
    preparingModel: 'ስቱዲዮ በመዘጋጀት ላይ...',
    fittingGarment: 'ምርጫ በመታደስ ላይ...',
    orbitHint: 'ዝርዝር ለማየት ፎቶውን ይጫኑ ወይም ያጉሉ',
    webglPausedTitle: 'የ3D ግራፊክስ ጊዜያዊ መቋረጥ',
    webglPausedBody:
      'አሳሽዎ የWebGL 3D እይታን ለጊዜው አቁሟል። 3D እይታውን እንደገና ይጫኑ ወይም በ2D እይታ ይቀጥሉ።',
    restore3d: '3D መልስ',
    use2dPreview: '2D እይታ ተጠቀም',
    fallback2dTitle: 'የስቱዲዮ ምርት ፎቶግራፍ',
    currentStyledPieces: 'የተመረጡ ምርቶች',
    noGarmentsWorn: 'እስካሁን የተመረጠ ምርት የለም',
    noGarmentsWornHint: 'ከካታሎግ ምርቶችን ይምረጡ ወይም የተመረጠ አለባበስን ይጫኑ።',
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
    slotAll: 'ሁሉም 3D ዕቃዎች',
    slotOuterwear: 'ካፖርት እና ጃኬት',
    slotTop: 'ሸሚዝ',
    slotBottom: 'ሱሪ',
    slotDress: 'ቀሚስ',
    slotFootwear: 'ጫማ',
    slotBags: 'ቦርሳ እና ቆዳ',
    slotJewelry: 'ጌጣጌጥ',
    slotHome: 'የቤት ዕቃዎች',
    slotTimepiece: 'ሰዓቶች',
    slotAccessory: 'መነጽር',
    myMeasurements: 'የመጠን ማጣቀሻ',
    measurementsHint: 'ልኬቶችን ከምርቱ የመጠን ሰንጠረዥ ጋር ያነጻጽሩ።',
    heightCmLabel: 'ቁመት (ሴ.ሜ)',
    chestCmLabel: 'ደረት (ሴ.ሜ)',
    waistCmLabel: 'ወገብ (ሴ.ሜ)',
    hipCmLabel: 'ዳሌ (ሴ.ሜ)',
    footCmLabel: 'እግር (ሴ.ሜ)',
    fitPreferenceLabel: 'የልብስ ምቾት',
    fitTailored: 'ጠባብ',
    fitRegular: 'መደበኛ',
    fitRelaxed: 'ሰፊ',
    recommendedSize: 'ማጣቀሻ',
    applyRecommendedFit: 'መጠን ተግብር',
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

    // Viewer & Model View Studio labels
    tryOnHeaderTitle: 'የ3D ሞዴል እይታ ስቱዲዮ',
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

    // Comparison, Reviews, Q&A, Discovery Filters & Sharing
    compareAction: 'አወዳድር',
    comparingLabel: 'በንጽጽር ላይ',
    compareProductsTitle: 'የምርቶች ንጽጽር',
    compareEmptyTitle: 'ለንጽጽር የተመረጠ ምርት የለም',
    compareEmptyBody: 'ዋጋ፣ መጠን፣ ክምችት እና የ3D ሞዴል ሁኔታን ለማነጻጸር እስከ 4 ምርቶች ይምረጡ።',
    highlightDifferences: 'ልዩነቶችን አጉላ',
    shareCollection: 'አጋራ',
    collectionLinkCopied: 'የስብስብ መጋሪያ አገናኝ ተቀድቷል',
    productLinkCopied: 'የምርት አገናኝ ተቀድቷል',
    reviewsHeading: 'የደንበኞች አስተያየት',
    qaHeading: 'ጥያቄ እና መልስ',
    writeReview: 'አስተያየት ጻፍ',
    askQuestion: 'ጥያቄ ጠይቅ',
    simulatedReviewBadge: 'የማሳያ ናሙና',
    sessionEntryBadge: 'የእርስዎ ክፍለ ጊዜ',
    saveForLater: 'ወደ ተወዳጆች አስቀምጥ',
    priceRangeAll: 'ሁሉም ዋጋዎች',
    priceRangeUnder250: 'ከ$250 በታች',
    priceRange250To600: '$250 – $600',
    priceRangeOver600: '$600+',
    inStockOnly: 'በክምችት ያሉ ብቻ',
    searchCollectionPlaceholder: 'ምርቶችን፣ ቁሳቁሶችን ወይም ነጋዴዎችን ይፈልጉ...',
    simulatedAnalyticsBadge: 'የማሳያ መሰረት + የቀጥታ ክፍለ ጊዜ ትዕዛዞች',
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
