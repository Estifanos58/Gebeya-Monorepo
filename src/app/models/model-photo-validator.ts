import {
  PhotoSourceType,
  Product,
  ProductModelPhotoSet,
  ProductModelPhotoView,
  ProductModelVideoAsset,
  ProductPhotoProvenance,
  ProductPhotoSequence360,
} from './marketplace';

export type ModelPhotoValidationSeverity = 'error' | 'warning';

export type ModelPhotoValidationCode =
  | 'INVALID_MANIFEST_STRUCTURE'
  | 'MISSING_SCHEMA_VERSION'
  | 'INVALID_SET_OBJECT'
  | 'MISSING_PHOTO_SET_ID'
  | 'DUPLICATE_PHOTO_SET_ID'
  | 'DUPLICATE_PRODUCT_VARIANT_PAIR'
  | 'MISSING_PRODUCT_ID'
  | 'MISSING_VARIANT_ID'
  | 'UNKNOWN_PRODUCT_ID'
  | 'UNKNOWN_VARIANT_ID'
  | 'MISSING_MODEL_ID'
  | 'MISSING_SHOOT_ID'
  | 'INVALID_SHOOT_DATE'
  | 'MISSING_PROVENANCE'
  | 'UNAPPROVED_PHOTO_SET'
  | 'MISSING_APPROVER'
  | 'INVALID_APPROVED_AT'
  | 'INVALID_SOURCE_TYPE'
  | 'MISSING_FRONT_VIEW'
  | 'INVALID_VIEW_OBJECT'
  | 'INVALID_MEDIA_URL'
  | 'INVALID_ALT_TEXT'
  | 'INVALID_IMAGE_DIMENSIONS'
  | 'INVALID_SRCSET'
  | 'DUPLICATE_FRONT_BACK_URL'
  | 'DUPLICATE_VIEW_URL'
  | 'INVALID_ADDITIONAL_DETAILS'
  | 'INVALID_VIDEO_ASSET'
  | 'INVALID_VIDEO_DURATION'
  | 'INVALID_360_SEQUENCE'
  | 'INSUFFICIENT_360_FRAMES'
  | 'MISMATCHED_360_FRAME_COUNT'
  | 'DUPLICATE_360_FRAME_URL'
  | 'INVALID_MODEL_HEIGHT'
  | 'INVALID_WEARING_SIZE';

export interface ModelPhotoValidationIssue {
  code: ModelPhotoValidationCode;
  severity: ModelPhotoValidationSeverity;
  field: string;
  message: string;
  photoSetId?: string;
}

export interface ModelPhotoSetValidationResult {
  valid: boolean;
  photoSet: ProductModelPhotoSet | null;
  issues: readonly ModelPhotoValidationIssue[];
}

export interface RejectedModelPhotoSet {
  index: number;
  photoSetId?: string;
  productId?: string;
  variantId?: string;
  issues: readonly ModelPhotoValidationIssue[];
}

export interface ManifestValidationReport {
  schemaVersion: string;
  totalCandidates: number;
  validSets: readonly ProductModelPhotoSet[];
  rejectedSets: readonly RejectedModelPhotoSet[];
  issues: readonly ModelPhotoValidationIssue[];
}

export interface ModelPhotoValidationOptions {
  /** Optional catalog lookup map to verify exact product & variant ownership */
  productsById?: ReadonlyMap<string, Product>;
  /**
   * Explicitly allows `data:image/...` URLs (disabled by default in production so
   * only verified `/assets/...` or `https://...` media URLs pass).
   */
  allowDataUrls?: boolean;
}

const VALID_SOURCE_TYPES = new Set<PhotoSourceType>([
  'vendor_studio',
  'marketplace_studio',
  'authorized_brand',
]);

const MIN_ALT_TEXT_LENGTH = 6;
const MIN_360_FRAME_COUNT = 8;
const MIN_MODEL_HEIGHT_CM = 130;
const MAX_MODEL_HEIGHT_CM = 220;
const MAX_VIDEO_DURATION_SEC = 600;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidIsoDateString(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 8) return false;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed);
}

/**
 * Validates that a media URL is well-formed and restricted to safe local asset paths
 * (`/assets/...`), HTTPS URLs, or local development hosts. Rejects `javascript:`,
 * path traversal (`..`), empty strings, and (by default) inline `data:` URLs.
 */
export function isSafeMediaUrl(
  rawUrl: unknown,
  options?: { allowDataUrls?: boolean; mediaType?: 'image' | 'video' | 'captions' },
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const url = rawUrl.trim();
  if (url.length === 0 || /\s/.test(url)) return false;

  const lower = url.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return false;
  }

  if (lower.startsWith('data:')) {
    if (!options?.allowDataUrls) return false;
    if (options.mediaType === 'video') {
      return lower.startsWith('data:video/');
    }
    if (options.mediaType === 'captions') {
      return lower.startsWith('data:text/vtt');
    }
    return lower.startsWith('data:image/');
  }

  if (url.startsWith('/')) {
    if (url.startsWith('//') || url.includes('..') || url.includes('\\')) {
      return false;
    }
    return url.startsWith('/assets/') && url.length > '/assets/'.length;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') {
      return parsed.hostname.length > 0;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function validateSrcSet(srcSet: unknown, allowDataUrls: boolean): boolean {
  if (typeof srcSet !== 'string') return false;
  const candidates = srcSet
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (candidates.length === 0) return false;

  for (const candidate of candidates) {
    const parts = candidate.split(/\s+/);
    const urlPart = parts[0];
    if (!isSafeMediaUrl(urlPart, { allowDataUrls, mediaType: 'image' })) {
      return false;
    }
    if (parts.length > 2) return false;
    if (parts.length === 2 && !/^\d+(\.\d+)?[wx]$/.test(parts[1])) {
      return false;
    }
  }
  return true;
}

function validatePhotoView(
  rawView: unknown,
  fieldPath: string,
  issues: ModelPhotoValidationIssue[],
  photoSetId: string | undefined,
  allowDataUrls: boolean,
): ProductModelPhotoView | null {
  if (!isRecord(rawView)) {
    issues.push({
      code: 'INVALID_VIEW_OBJECT',
      severity: 'error',
      field: fieldPath,
      message: `${fieldPath} must be an object with url and alt text.`,
      photoSetId,
    });
    return null;
  }

  let valid = true;

  if (!isSafeMediaUrl(rawView['url'], { allowDataUrls, mediaType: 'image' })) {
    issues.push({
      code: 'INVALID_MEDIA_URL',
      severity: 'error',
      field: `${fieldPath}.url`,
      message: `${fieldPath}.url must be a verified /assets/... path or HTTPS image URL.`,
      photoSetId,
    });
    valid = false;
  }

  const alt = typeof rawView['alt'] === 'string' ? rawView['alt'].trim() : '';
  if (alt.length < MIN_ALT_TEXT_LENGTH) {
    issues.push({
      code: 'INVALID_ALT_TEXT',
      severity: 'error',
      field: `${fieldPath}.alt`,
      message: `${fieldPath}.alt must be descriptive text of at least ${MIN_ALT_TEXT_LENGTH} characters.`,
      photoSetId,
    });
    valid = false;
  }

  let thumbnailUrl: string | undefined;
  if (rawView['thumbnailUrl'] !== undefined) {
    if (!isSafeMediaUrl(rawView['thumbnailUrl'], { allowDataUrls, mediaType: 'image' })) {
      issues.push({
        code: 'INVALID_MEDIA_URL',
        severity: 'error',
        field: `${fieldPath}.thumbnailUrl`,
        message: `${fieldPath}.thumbnailUrl must be a valid image URL.`,
        photoSetId,
      });
      valid = false;
    } else {
      thumbnailUrl = (rawView['thumbnailUrl'] as string).trim();
    }
  }

  let srcSet: string | undefined;
  if (rawView['srcSet'] !== undefined) {
    if (!validateSrcSet(rawView['srcSet'], allowDataUrls)) {
      issues.push({
        code: 'INVALID_SRCSET',
        severity: 'error',
        field: `${fieldPath}.srcSet`,
        message: `${fieldPath}.srcSet contains an invalid image URL or width/density descriptor.`,
        photoSetId,
      });
      valid = false;
    } else {
      srcSet = (rawView['srcSet'] as string).trim();
    }
  }

  let sizes: string | undefined;
  if (rawView['sizes'] !== undefined) {
    if (!isNonEmptyString(rawView['sizes'])) {
      issues.push({
        code: 'INVALID_SRCSET',
        severity: 'error',
        field: `${fieldPath}.sizes`,
        message: `${fieldPath}.sizes must be a non-empty responsive sizes string.`,
        photoSetId,
      });
      valid = false;
    } else {
      sizes = rawView['sizes'].trim();
    }
  }

  let width: number | undefined;
  let height: number | undefined;
  if (rawView['width'] !== undefined) {
    const w = rawView['width'];
    if (typeof w !== 'number' || !Number.isInteger(w) || w <= 0 || w > 12000) {
      issues.push({
        code: 'INVALID_IMAGE_DIMENSIONS',
        severity: 'error',
        field: `${fieldPath}.width`,
        message: `${fieldPath}.width must be a positive integer pixel dimension.`,
        photoSetId,
      });
      valid = false;
    } else {
      width = w;
    }
  }

  if (rawView['height'] !== undefined) {
    const h = rawView['height'];
    if (typeof h !== 'number' || !Number.isInteger(h) || h <= 0 || h > 12000) {
      issues.push({
        code: 'INVALID_IMAGE_DIMENSIONS',
        severity: 'error',
        field: `${fieldPath}.height`,
        message: `${fieldPath}.height must be a positive integer pixel dimension.`,
        photoSetId,
      });
      valid = false;
    } else {
      height = h;
    }
  }

  if (!valid) return null;

  return {
    url: (rawView['url'] as string).trim(),
    alt,
    ...(srcSet ? { srcSet } : {}),
    ...(sizes ? { sizes } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
  };
}

function validateProvenance(
  rawProvenance: unknown,
  issues: ModelPhotoValidationIssue[],
  photoSetId: string | undefined,
): ProductPhotoProvenance | null {
  if (!isRecord(rawProvenance)) {
    issues.push({
      code: 'MISSING_PROVENANCE',
      severity: 'error',
      field: 'provenance',
      message:
        'Photography set must declare vendor approval and source provenance; URL presence alone is not verification.',
      photoSetId,
    });
    return null;
  }

  let valid = true;

  const status = rawProvenance['approvalStatus'];
  if (status !== 'vendor_approved') {
    issues.push({
      code: 'UNAPPROVED_PHOTO_SET',
      severity: 'error',
      field: 'provenance.approvalStatus',
      message: `Only vendor_approved photography sets may be displayed (received "${String(status ?? 'undefined')}").`,
      photoSetId,
    });
    valid = false;
  }

  const approvedBy = rawProvenance['approvedBy'];
  if (!isNonEmptyString(approvedBy)) {
    issues.push({
      code: 'MISSING_APPROVER',
      severity: 'error',
      field: 'provenance.approvedBy',
      message: 'Vendor-approved photography sets must record who approved the shoot.',
      photoSetId,
    });
    valid = false;
  }

  let approvedAt: string | undefined;
  if (rawProvenance['approvedAt'] !== undefined) {
    if (
      typeof rawProvenance['approvedAt'] !== 'string' ||
      !isValidIsoDateString(rawProvenance['approvedAt'])
    ) {
      issues.push({
        code: 'INVALID_APPROVED_AT',
        severity: 'error',
        field: 'provenance.approvedAt',
        message: 'provenance.approvedAt must be a valid ISO-8601 date/timestamp.',
        photoSetId,
      });
      valid = false;
    } else {
      approvedAt = rawProvenance['approvedAt'].trim();
    }
  }

  const sourceType = rawProvenance['sourceType'];
  if (typeof sourceType !== 'string' || !VALID_SOURCE_TYPES.has(sourceType as PhotoSourceType)) {
    issues.push({
      code: 'INVALID_SOURCE_TYPE',
      severity: 'error',
      field: 'provenance.sourceType',
      message:
        'provenance.sourceType must be vendor_studio, marketplace_studio, or authorized_brand.',
      photoSetId,
    });
    valid = false;
  }

  if (!valid) return null;

  return {
    approvalStatus: 'vendor_approved',
    approvedBy: (approvedBy as string).trim(),
    ...(approvedAt ? { approvedAt } : {}),
    sourceType: sourceType as PhotoSourceType,
    ...(isNonEmptyString(rawProvenance['licenseNote'])
      ? { licenseNote: rawProvenance['licenseNote'].trim() }
      : {}),
    ...(isNonEmptyString(rawProvenance['checksumSha256'])
      ? { checksumSha256: rawProvenance['checksumSha256'].trim() }
      : {}),
  };
}

function validateVideoAsset(
  rawVideo: unknown,
  issues: ModelPhotoValidationIssue[],
  photoSetId: string | undefined,
  allowDataUrls: boolean,
): ProductModelVideoAsset | null {
  if (!isRecord(rawVideo)) {
    issues.push({
      code: 'INVALID_VIDEO_ASSET',
      severity: 'error',
      field: 'video',
      message: 'video must be an object with url, posterUrl, and alt.',
      photoSetId,
    });
    return null;
  }

  let valid = true;

  if (!isSafeMediaUrl(rawVideo['url'], { allowDataUrls, mediaType: 'video' })) {
    issues.push({
      code: 'INVALID_VIDEO_ASSET',
      severity: 'error',
      field: 'video.url',
      message: 'video.url must be a valid /assets/... path or HTTPS video URL.',
      photoSetId,
    });
    valid = false;
  }

  if (!isSafeMediaUrl(rawVideo['posterUrl'], { allowDataUrls, mediaType: 'image' })) {
    issues.push({
      code: 'INVALID_VIDEO_ASSET',
      severity: 'error',
      field: 'video.posterUrl',
      message: 'video.posterUrl must be a valid poster image URL.',
      photoSetId,
    });
    valid = false;
  }

  const alt = typeof rawVideo['alt'] === 'string' ? rawVideo['alt'].trim() : '';
  if (alt.length < MIN_ALT_TEXT_LENGTH) {
    issues.push({
      code: 'INVALID_ALT_TEXT',
      severity: 'error',
      field: 'video.alt',
      message: `video.alt must be descriptive text of at least ${MIN_ALT_TEXT_LENGTH} characters.`,
      photoSetId,
    });
    valid = false;
  }

  let durationSec: number | undefined;
  if (rawVideo['durationSec'] !== undefined) {
    const d = rawVideo['durationSec'];
    if (typeof d !== 'number' || !Number.isFinite(d) || d <= 0 || d > MAX_VIDEO_DURATION_SEC) {
      issues.push({
        code: 'INVALID_VIDEO_DURATION',
        severity: 'error',
        field: 'video.durationSec',
        message: `video.durationSec must be between 1 and ${MAX_VIDEO_DURATION_SEC} seconds.`,
        photoSetId,
      });
      valid = false;
    } else {
      durationSec = d;
    }
  }

  let captionsUrl: string | undefined;
  if (rawVideo['captionsUrl'] !== undefined) {
    if (!isSafeMediaUrl(rawVideo['captionsUrl'], { allowDataUrls, mediaType: 'captions' })) {
      issues.push({
        code: 'INVALID_VIDEO_ASSET',
        severity: 'error',
        field: 'video.captionsUrl',
        message: 'video.captionsUrl must be a valid captions track URL.',
        photoSetId,
      });
      valid = false;
    } else {
      captionsUrl = (rawVideo['captionsUrl'] as string).trim();
    }
  }

  if (!valid) return null;

  return {
    url: (rawVideo['url'] as string).trim(),
    posterUrl: (rawVideo['posterUrl'] as string).trim(),
    alt,
    ...(isNonEmptyString(rawVideo['mimeType']) ? { mimeType: rawVideo['mimeType'].trim() } : {}),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(captionsUrl ? { captionsUrl } : {}),
    ...(typeof rawVideo['mutedByDefault'] === 'boolean'
      ? { mutedByDefault: rawVideo['mutedByDefault'] }
      : {}),
  };
}

function validateTurntable360(
  rawSeq: unknown,
  issues: ModelPhotoValidationIssue[],
  photoSetId: string | undefined,
  allowDataUrls: boolean,
): ProductPhotoSequence360 | null {
  if (!isRecord(rawSeq)) {
    issues.push({
      code: 'INVALID_360_SEQUENCE',
      severity: 'error',
      field: 'turntable360',
      message: 'turntable360 must be an object with sequenceId, frameCount, and frames.',
      photoSetId,
    });
    return null;
  }

  let valid = true;
  if (!isNonEmptyString(rawSeq['sequenceId'])) {
    issues.push({
      code: 'INVALID_360_SEQUENCE',
      severity: 'error',
      field: 'turntable360.sequenceId',
      message: 'turntable360.sequenceId must be a non-empty identifier.',
      photoSetId,
    });
    valid = false;
  }

  const rawFrames = rawSeq['frames'];
  if (!Array.isArray(rawFrames)) {
    issues.push({
      code: 'INVALID_360_SEQUENCE',
      severity: 'error',
      field: 'turntable360.frames',
      message: 'turntable360.frames must be an ordered array of photographic frames.',
      photoSetId,
    });
    return null;
  }

  if (rawFrames.length < MIN_360_FRAME_COUNT) {
    issues.push({
      code: 'INSUFFICIENT_360_FRAMES',
      severity: 'error',
      field: 'turntable360.frames',
      message: `turntable360 requires at least ${MIN_360_FRAME_COUNT} unique photographic frames (received ${rawFrames.length}).`,
      photoSetId,
    });
    valid = false;
  }

  const frameCount = rawSeq['frameCount'];
  if (typeof frameCount !== 'number' || frameCount !== rawFrames.length) {
    issues.push({
      code: 'MISMATCHED_360_FRAME_COUNT',
      severity: 'error',
      field: 'turntable360.frameCount',
      message: `turntable360.frameCount (${String(frameCount)}) must exactly equal frames.length (${rawFrames.length}).`,
      photoSetId,
    });
    valid = false;
  }

  const seenUrls = new Set<string>();
  const validatedFrames: ProductModelPhotoView[] = [];
  for (let i = 0; i < rawFrames.length; i++) {
    const frame = validatePhotoView(
      rawFrames[i],
      `turntable360.frames[${i}]`,
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (!frame) {
      valid = false;
      continue;
    }
    if (seenUrls.has(frame.url)) {
      issues.push({
        code: 'DUPLICATE_360_FRAME_URL',
        severity: 'error',
        field: `turntable360.frames[${i}].url`,
        message: `Duplicate 360-degree frame URL detected at index ${i}.`,
        photoSetId,
      });
      valid = false;
      continue;
    }
    seenUrls.add(frame.url);
    validatedFrames.push(frame);
  }

  const direction = rawSeq['direction'];
  if (
    direction !== undefined &&
    direction !== 'clockwise' &&
    direction !== 'counterclockwise'
  ) {
    issues.push({
      code: 'INVALID_360_SEQUENCE',
      severity: 'error',
      field: 'turntable360.direction',
      message: 'turntable360.direction must be "clockwise" or "counterclockwise".',
      photoSetId,
    });
    valid = false;
  }

  if (!valid) return null;

  return {
    sequenceId: (rawSeq['sequenceId'] as string).trim(),
    frameCount: validatedFrames.length,
    frames: validatedFrames,
    ...(direction === 'clockwise' || direction === 'counterclockwise' ? { direction } : {}),
    ...(isNonEmptyString(rawSeq['altPrefix'])
      ? { altPrefix: rawSeq['altPrefix'].trim() }
      : {}),
  };
}

/**
 * Strictly validates a single `ProductModelPhotoSet` candidate.
 * Never claims an image set is verified merely because a URL exists: requires exact product
 * and variant identity, model & shoot identity, vendor approval provenance, safe URLs,
 * descriptive alt text, distinct front/back URLs, and valid optional video / 360° frames.
 */
export function validateModelPhotoSet(
  candidate: unknown,
  options?: ModelPhotoValidationOptions,
): ModelPhotoSetValidationResult {
  const issues: ModelPhotoValidationIssue[] = [];
  const allowDataUrls = Boolean(options?.allowDataUrls);

  if (!isRecord(candidate)) {
    issues.push({
      code: 'INVALID_SET_OBJECT',
      severity: 'error',
      field: 'set',
      message: 'Photography set entry must be a JSON object.',
    });
    return { valid: false, photoSet: null, issues };
  }

  const photoSetId = isNonEmptyString(candidate['photoSetId'])
    ? candidate['photoSetId'].trim()
    : undefined;
  if (!photoSetId) {
    issues.push({
      code: 'MISSING_PHOTO_SET_ID',
      severity: 'error',
      field: 'photoSetId',
      message: 'photoSetId must be a non-empty string.',
    });
  }

  const productId = isNonEmptyString(candidate['productId'])
    ? candidate['productId'].trim()
    : undefined;
  if (!productId) {
    issues.push({
      code: 'MISSING_PRODUCT_ID',
      severity: 'error',
      field: 'productId',
      message: 'productId must be a non-empty string.',
      photoSetId,
    });
  }

  const variantId = isNonEmptyString(candidate['variantId'])
    ? candidate['variantId'].trim()
    : undefined;
  if (!variantId) {
    issues.push({
      code: 'MISSING_VARIANT_ID',
      severity: 'error',
      field: 'variantId',
      message: 'variantId must be a non-empty string.',
      photoSetId,
    });
  }

  if (options?.productsById && productId) {
    const product = options.productsById.get(productId);
    if (!product) {
      issues.push({
        code: 'UNKNOWN_PRODUCT_ID',
        severity: 'error',
        field: 'productId',
        message: `productId "${productId}" does not exist in the marketplace catalog.`,
        photoSetId,
      });
    } else if (variantId && !product.variants.some((v) => v.id === variantId)) {
      issues.push({
        code: 'UNKNOWN_VARIANT_ID',
        severity: 'error',
        field: 'variantId',
        message: `variantId "${variantId}" does not belong to product "${productId}".`,
        photoSetId,
      });
    }
  }

  const modelId = isNonEmptyString(candidate['modelId']) ? candidate['modelId'].trim() : undefined;
  if (!modelId) {
    issues.push({
      code: 'MISSING_MODEL_ID',
      severity: 'error',
      field: 'modelId',
      message: 'modelId must identify the human model photographed in this set.',
      photoSetId,
    });
  }

  const shootId = isNonEmptyString(candidate['shootId']) ? candidate['shootId'].trim() : undefined;
  if (!shootId) {
    issues.push({
      code: 'MISSING_SHOOT_ID',
      severity: 'error',
      field: 'shootId',
      message: 'shootId must identify the studio photography session for this set.',
      photoSetId,
    });
  }

  let shootDate: string | undefined;
  if (candidate['shootDate'] !== undefined) {
    if (typeof candidate['shootDate'] !== 'string' || !isValidIsoDateString(candidate['shootDate'])) {
      issues.push({
        code: 'INVALID_SHOOT_DATE',
        severity: 'error',
        field: 'shootDate',
        message: 'shootDate must be a valid ISO date string.',
        photoSetId,
      });
    } else {
      shootDate = candidate['shootDate'].trim();
    }
  }

  let modelHeightCm: number | undefined;
  if (candidate['modelHeightCm'] !== undefined) {
    const h = candidate['modelHeightCm'];
    if (
      typeof h !== 'number' ||
      !Number.isFinite(h) ||
      h < MIN_MODEL_HEIGHT_CM ||
      h > MAX_MODEL_HEIGHT_CM
    ) {
      issues.push({
        code: 'INVALID_MODEL_HEIGHT',
        severity: 'error',
        field: 'modelHeightCm',
        message: `modelHeightCm must be between ${MIN_MODEL_HEIGHT_CM} and ${MAX_MODEL_HEIGHT_CM} cm.`,
        photoSetId,
      });
    } else {
      modelHeightCm = Math.round(h);
    }
  }

  let modelWearingSize: string | undefined;
  if (candidate['modelWearingSize'] !== undefined) {
    if (!isNonEmptyString(candidate['modelWearingSize'])) {
      issues.push({
        code: 'INVALID_WEARING_SIZE',
        severity: 'error',
        field: 'modelWearingSize',
        message: 'modelWearingSize must be a non-empty size string when supplied.',
        photoSetId,
      });
    } else {
      modelWearingSize = candidate['modelWearingSize'].trim();
    }
  }

  const provenance = validateProvenance(candidate['provenance'], issues, photoSetId);

  let front: ProductModelPhotoView | null = null;
  if (candidate['front'] === undefined) {
    issues.push({
      code: 'MISSING_FRONT_VIEW',
      severity: 'error',
      field: 'front',
      message: 'A verified front photograph is required for every model photo set.',
      photoSetId,
    });
  } else {
    front = validatePhotoView(candidate['front'], 'front', issues, photoSetId, allowDataUrls);
  }

  const usedStillUrls = new Set<string>();
  if (front) usedStillUrls.add(front.url);

  let back: ProductModelPhotoView | undefined;
  if (candidate['back'] !== undefined) {
    const parsedBack = validatePhotoView(
      candidate['back'],
      'back',
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (parsedBack) {
      if (front && parsedBack.url === front.url) {
        issues.push({
          code: 'DUPLICATE_FRONT_BACK_URL',
          severity: 'error',
          field: 'back.url',
          message: 'back.url must be a distinct photograph from front.url.',
          photoSetId,
        });
      } else {
        back = parsedBack;
        usedStillUrls.add(parsedBack.url);
      }
    }
  }

  let side: ProductModelPhotoView | undefined;
  if (candidate['side'] !== undefined) {
    const parsedSide = validatePhotoView(
      candidate['side'],
      'side',
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (parsedSide) {
      if (usedStillUrls.has(parsedSide.url)) {
        issues.push({
          code: 'DUPLICATE_VIEW_URL',
          severity: 'error',
          field: 'side.url',
          message: 'side.url must not duplicate another viewing angle URL in the same set.',
          photoSetId,
        });
      } else {
        side = parsedSide;
        usedStillUrls.add(parsedSide.url);
      }
    }
  }

  let detail: ProductModelPhotoView | undefined;
  if (candidate['detail'] !== undefined) {
    const parsedDetail = validatePhotoView(
      candidate['detail'],
      'detail',
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (parsedDetail) {
      if (usedStillUrls.has(parsedDetail.url)) {
        issues.push({
          code: 'DUPLICATE_VIEW_URL',
          severity: 'error',
          field: 'detail.url',
          message: 'detail.url must not duplicate another viewing angle URL in the same set.',
          photoSetId,
        });
      } else {
        detail = parsedDetail;
        usedStillUrls.add(parsedDetail.url);
      }
    }
  }

  let additionalDetails: ProductModelPhotoView[] | undefined;
  if (candidate['additionalDetails'] !== undefined) {
    if (!Array.isArray(candidate['additionalDetails'])) {
      issues.push({
        code: 'INVALID_ADDITIONAL_DETAILS',
        severity: 'error',
        field: 'additionalDetails',
        message: 'additionalDetails must be an array of photo views.',
        photoSetId,
      });
    } else {
      additionalDetails = [];
      for (let i = 0; i < candidate['additionalDetails'].length; i++) {
        const extra = validatePhotoView(
          candidate['additionalDetails'][i],
          `additionalDetails[${i}]`,
          issues,
          photoSetId,
          allowDataUrls,
        );
        if (extra) {
          if (usedStillUrls.has(extra.url)) {
            issues.push({
              code: 'DUPLICATE_VIEW_URL',
              severity: 'error',
              field: `additionalDetails[${i}].url`,
              message: `additionalDetails[${i}].url duplicates another still image in this set.`,
              photoSetId,
            });
          } else {
            additionalDetails.push(extra);
            usedStillUrls.add(extra.url);
          }
        }
      }
    }
  }

  let video: ProductModelVideoAsset | undefined;
  if (candidate['video'] !== undefined) {
    const parsedVideo = validateVideoAsset(
      candidate['video'],
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (parsedVideo) {
      video = parsedVideo;
    }
  }

  let turntable360: ProductPhotoSequence360 | undefined;
  if (candidate['turntable360'] !== undefined) {
    const parsed360 = validateTurntable360(
      candidate['turntable360'],
      issues,
      photoSetId,
      allowDataUrls,
    );
    if (parsed360) {
      turntable360 = parsed360;
    }
  }

  const hasErrors = issues.some((issue) => issue.severity === 'error');
  if (hasErrors || !photoSetId || !productId || !variantId || !modelId || !shootId || !provenance || !front) {
    return { valid: false, photoSet: null, issues };
  }

  const normalized: ProductModelPhotoSet = {
    photoSetId,
    productId,
    variantId,
    modelId,
    ...(isNonEmptyString(candidate['modelDisplayName'])
      ? { modelDisplayName: candidate['modelDisplayName'].trim() }
      : {}),
    shootId,
    ...(shootDate ? { shootDate } : {}),
    ...(isNonEmptyString(candidate['shootStudio'])
      ? { shootStudio: candidate['shootStudio'].trim() }
      : {}),
    ...(modelHeightCm !== undefined ? { modelHeightCm } : {}),
    ...(modelWearingSize ? { modelWearingSize } : {}),
    ...(isNonEmptyString(candidate['shootNote'])
      ? { shootNote: candidate['shootNote'].trim() }
      : {}),
    provenance,
    front,
    ...(back ? { back } : {}),
    ...(side ? { side } : {}),
    ...(detail ? { detail } : {}),
    ...(additionalDetails && additionalDetails.length > 0 ? { additionalDetails } : {}),
    ...(video ? { video } : {}),
    ...(turntable360 ? { turntable360 } : {}),
  };

  return { valid: true, photoSet: normalized, issues };
}

/**
 * Validates an entire photography manifest JSON document.
 * Separates fully verified, vendor-approved sets from rejected entries and records
 * structured diagnostic issues for every failure.
 */
export function validateModelPhotoManifest(
  rawManifest: unknown,
  options?: ModelPhotoValidationOptions,
): ManifestValidationReport {
  const issues: ModelPhotoValidationIssue[] = [];

  if (!isRecord(rawManifest)) {
    issues.push({
      code: 'INVALID_MANIFEST_STRUCTURE',
      severity: 'error',
      field: 'manifest',
      message: 'Manifest payload must be a JSON object.',
    });
    return {
      schemaVersion: '',
      totalCandidates: 0,
      validSets: [],
      rejectedSets: [],
      issues,
    };
  }

  const schemaVersion = isNonEmptyString(rawManifest['schemaVersion'])
    ? rawManifest['schemaVersion'].trim()
    : '';
  if (!schemaVersion) {
    issues.push({
      code: 'MISSING_SCHEMA_VERSION',
      severity: 'error',
      field: 'schemaVersion',
      message: 'Manifest must declare a non-empty schemaVersion.',
    });
  }

  const rawSets = rawManifest['sets'];
  if (!Array.isArray(rawSets)) {
    issues.push({
      code: 'INVALID_MANIFEST_STRUCTURE',
      severity: 'error',
      field: 'sets',
      message: 'Manifest sets property must be an array.',
    });
    return {
      schemaVersion,
      totalCandidates: 0,
      validSets: [],
      rejectedSets: [],
      issues,
    };
  }

  const validSets: ProductModelPhotoSet[] = [];
  const rejectedSets: RejectedModelPhotoSet[] = [];
  const seenSetIds = new Set<string>();
  const seenVariantPairs = new Set<string>();

  for (let i = 0; i < rawSets.length; i++) {
    const candidate = rawSets[i];
    const result = validateModelPhotoSet(candidate, options);
    const setIssues = [...result.issues];

    if (result.valid && result.photoSet) {
      const pairKey = `${result.photoSet.productId}::${result.photoSet.variantId}`;
      if (seenSetIds.has(result.photoSet.photoSetId)) {
        setIssues.push({
          code: 'DUPLICATE_PHOTO_SET_ID',
          severity: 'error',
          field: `sets[${i}].photoSetId`,
          message: `Duplicate photoSetId "${result.photoSet.photoSetId}" in manifest.`,
          photoSetId: result.photoSet.photoSetId,
        });
      }
      if (seenVariantPairs.has(pairKey)) {
        setIssues.push({
          code: 'DUPLICATE_PRODUCT_VARIANT_PAIR',
          severity: 'error',
          field: `sets[${i}]`,
          message: `Duplicate photography set for product "${result.photoSet.productId}" variant "${result.photoSet.variantId}".`,
          photoSetId: result.photoSet.photoSetId,
        });
      }

      if (setIssues.some((issue) => issue.severity === 'error')) {
        issues.push(...setIssues);
        rejectedSets.push({
          index: i,
          photoSetId: result.photoSet.photoSetId,
          productId: result.photoSet.productId,
          variantId: result.photoSet.variantId,
          issues: setIssues,
        });
      } else {
        seenSetIds.add(result.photoSet.photoSetId);
        seenVariantPairs.add(pairKey);
        validSets.push(result.photoSet);
      }
    } else {
      issues.push(...setIssues);
      const record = isRecord(candidate) ? candidate : null;
      rejectedSets.push({
        index: i,
        photoSetId:
          record && typeof record['photoSetId'] === 'string' ? record['photoSetId'] : undefined,
        productId:
          record && typeof record['productId'] === 'string' ? record['productId'] : undefined,
        variantId:
          record && typeof record['variantId'] === 'string' ? record['variantId'] : undefined,
        issues: setIssues,
      });
    }
  }

  return {
    schemaVersion,
    totalCandidates: rawSets.length,
    validSets,
    rejectedSets,
    issues,
  };
}
