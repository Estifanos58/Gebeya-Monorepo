import { QualityProfile } from '../../models/marketplace';

export interface ResolvedQualitySettings {
  profile: QualityProfile;
  dpr: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  useRectAreaLight: boolean;
  preferLodModels: boolean;
  enableAntialias: boolean;
}

export interface WebGLSupportInfo {
  supported: boolean;
  isSoftwareGl: boolean;
}

/**
 * Probes WebGL2/WebGL availability and detects software renderers (SwiftShader, llvmpipe, WARP)
 * from the GPU renderer string so rendering cost adapts cleanly without altering scene logic.
 */
export function detectWebGLSupport(): WebGLSupportInfo {
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2') ??
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      supported: true,
      isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

/**
 * Pure adaptive rendering quality resolver shared across ShowroomEngine,
 * ProductViewerEngine, TryOnStudioEngine, and unit tests without coupling bundles.
 */
export function resolveQualitySettings(
  profile: QualityProfile,
  isSoftwareGl: boolean,
  devicePixelRatio: number,
  isMobileViewport = false,
): ResolvedQualitySettings {
  const safeDpr = Math.max(1, devicePixelRatio || 1);
  if (isSoftwareGl) {
    return {
      profile: 'lite',
      dpr: 1,
      shadowsEnabled: false,
      shadowMapSize: 512,
      useRectAreaLight: false,
      preferLodModels: true,
      enableAntialias: false,
    };
  }

  switch (profile) {
    case 'high':
      return {
        profile: 'high',
        dpr: Math.min(safeDpr, isMobileViewport ? 1.5 : 2),
        shadowsEnabled: true,
        shadowMapSize: isMobileViewport ? 1024 : 2048,
        useRectAreaLight: !isMobileViewport,
        preferLodModels: false,
        enableAntialias: true,
      };
    case 'lite':
      return {
        profile: 'lite',
        dpr: 1,
        shadowsEnabled: false,
        shadowMapSize: 512,
        useRectAreaLight: false,
        preferLodModels: true,
        enableAntialias: false,
      };
    case 'balanced':
    default:
      return {
        profile: 'balanced',
        dpr: Math.min(safeDpr, isMobileViewport ? 1.25 : 1.5),
        shadowsEnabled: !isMobileViewport,
        shadowMapSize: 1024,
        useRectAreaLight: !isMobileViewport,
        preferLodModels: isMobileViewport,
        enableAntialias: true,
      };
  }
}

export interface DeviceCapabilitySnapshot {
  isSoftwareGl: boolean;
  isMobileViewport: boolean;
  isTouchMobileUa: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number;
  devicePixelRatio: number;
  saveData: boolean;
  effectiveConnectionType?: string;
}

/**
 * Pure automatic graphics quality selector inspecting GPU mode, viewport,
 * CPU/RAM budget, and network data-saver hints.
 */
export function recommendQualityProfile(
  caps: DeviceCapabilitySnapshot,
): QualityProfile {
  if (
    caps.isSoftwareGl ||
    caps.saveData ||
    caps.effectiveConnectionType === 'slow-2g' ||
    caps.effectiveConnectionType === '2g' ||
    caps.hardwareConcurrency <= 2 ||
    caps.deviceMemoryGb <= 2
  ) {
    return 'lite';
  }

  if (caps.isMobileViewport || caps.isTouchMobileUa) {
    // High-end modern phones (>=6 cores, >=6 GB RAM) can run balanced (which uses mobile LODs);
    // modest mobile devices default straight to lite.
    return caps.hardwareConcurrency >= 6 && caps.deviceMemoryGb >= 6
      ? 'balanced'
      : 'lite';
  }

  if (
    caps.hardwareConcurrency >= 8 &&
    caps.deviceMemoryGb >= 8 &&
    caps.devicePixelRatio >= 1.5
  ) {
    return 'high';
  }

  return 'balanced';
}

interface NavigatorConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Probes browser hardware/network hints once for automatic initial quality selection.
 */
export function detectDeviceCapabilities(isSoftwareGl = false): DeviceCapabilitySnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isSoftwareGl,
      isMobileViewport: false,
      isTouchMobileUa: false,
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
      devicePixelRatio: 1,
      saveData: false,
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: NavigatorConnectionHint;
  };

  return {
    isSoftwareGl,
    isMobileViewport: window.innerWidth < 768,
    isTouchMobileUa: /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
    hardwareConcurrency: navigator.hardwareConcurrency ?? 4,
    deviceMemoryGb: nav.deviceMemory ?? 4,
    devicePixelRatio: window.devicePixelRatio || 1,
    saveData: Boolean(nav.connection?.saveData),
    effectiveConnectionType: nav.connection?.effectiveType,
  };
}

