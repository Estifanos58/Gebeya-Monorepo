import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  CategoryDefinition,
  CategorySlug,
  Product,
  ProjectedGateway,
  ProjectedHotspot,
  QualityProfile,
  RenderMetrics,
  ShowroomDisplaySlot,
  Vec3Tuple,
  Vendor,
} from '../../models/marketplace';
import { AssetLoader } from '../../services/asset-loader';
import { buildGrandAtriumArchitecture, GatewayRig } from './atrium-architecture';
import { ShowroomMaterials } from './materials';
import { buildProductDisplayRig, ProductDisplayRig } from './product-displays';
import { sharedRenderResourceCache } from './resource-cache';
import { ProceduralTextureSet } from './textures';
import { buildVendorShowroomTemplate } from './vendor-templates';

export type SceneDescriptor =
  | {
      mode: 'atrium';
      categories: readonly CategoryDefinition[];
      countsByCategory: Record<CategorySlug, { vendors: number; products: number }>;
      totalVendorCount: number;
      featuredProducts: readonly Product[];
    }
  | {
      mode: 'vendor';
      vendor: Vendor;
      featuredProducts: readonly Product[];
    };

export interface ShowroomEngineCallbacks {
  onSelectProduct: (productId: string) => void;
  onSelectCategoryGateway?: (categorySlug: CategorySlug) => void;
  onHoverProduct: (productId: string | null) => void;
  onHotspotsUpdated: (hotspots: ProjectedHotspot[]) => void;
  onGatewaysUpdated?: (gateways: ProjectedGateway[]) => void;
  onLoadingProgress: (loading: boolean, progress: number, label: string) => void;
  onMetricsUpdated?: (metrics: RenderMetrics) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onWebglError: () => void;
}

export interface ResolvedQualitySettings {
  profile: QualityProfile;
  dpr: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  useRectAreaLight: boolean;
  preferLodModels: boolean;
  enableAntialias: boolean;
}

/**
 * Pure quality profile resolver used by ShowroomEngine, ProductViewerEngine, and unit tests.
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

const _projVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ??
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export class ShowroomEngine {
  private readonly container: HTMLElement;
  private readonly vendorNameLookup: (vendorId: string) => string;
  private readonly assetLoader: AssetLoader;
  private readonly callbacks: ShowroomEngineCallbacks;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private skySoftLight: THREE.RectAreaLight | null = null;

  private sharedResourceHandle: {
    textures: ProceduralTextureSet;
    materials: ShowroomMaterials;
    release: () => void;
  } | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private archDisposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } | null = null;

  private readonly displayRigs = new Map<string, ProductDisplayRig>();
  private gatewayRigs: GatewayRig[] = [];
  private readonly hitProxies: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly loadAbortController = new AbortController();

  private defaultCameraPos: Vec3Tuple = { x: 0, y: 4.1, z: 12.2 };
  private defaultCameraTarget: Vec3Tuple = { x: 0, y: 1.5, z: -1.5 };
  private panLimitX = 9.5;
  private panLimitZMin = -8.5;
  private panLimitZMax = 10.5;

  private isSoftwareGl = false;
  private qualityProfile: QualityProfile = 'balanced';
  private activeQuality: ResolvedQualitySettings = resolveQualitySettings(
    'balanced',
    false,
    1,
  );
  private disposed = false;

  private tabHidden = false;
  private viewportVisible = true;
  private contextLostActive = false;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private inRenderFrame = false;
  private lastTickTime = 0;
  private lastMetricsEmitAt = 0;
  private lastFrameDurationMs = 0;
  private cameraTransitionActive = false;

  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastHoverRaycastAt = 0;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private hotspotsEnabled = true;

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(
    container: HTMLElement,
    vendorNameLookup: (vendorId: string) => string,
    assetLoader: AssetLoader,
    callbacks: ShowroomEngineCallbacks,
    initialQuality: QualityProfile = 'balanced',
  ) {
    this.container = container;
    this.vendorNameLookup = vendorNameLookup;
    this.assetLoader = assetLoader;
    this.callbacks = callbacks;
    this.qualityProfile = initialQuality;
    this.raycaster.layers.set(1);
  }

  init(descriptor: SceneDescriptor): boolean {
    const probe = detectSoftwareWebGL();
    if (!probe.supported) {
      this.callbacks.onWebglError();
      return false;
    }
    this.isSoftwareGl = probe.isSoftwareGl;

    const isMobileViewport = window.innerWidth < 768;
    this.activeQuality = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      isMobileViewport,
    );

    const sceneTitle =
      descriptor.mode === 'atrium'
        ? 'Building Gebeya Grand Atrium'
        : `Loading ${descriptor.vendor.name} showroom`;
    this.callbacks.onLoadingProgress(true, 28, sceneTitle);

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    const renderer = new THREE.WebGLRenderer({
      antialias: this.activeQuality.enableAntialias,
      powerPreference: this.qualityProfile === 'lite' ? 'low-power' : 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(this.activeQuality.dpr);
    renderer.setSize(width, height);

    // Static showroom shadow optimization: bake shadows on demand instead of every frame
    renderer.shadowMap.enabled = this.activeQuality.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    this.container.innerHTML = '';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const bgColor =
      descriptor.mode === 'vendor' && descriptor.vendor.showroomTemplate === 'jewelry'
        ? 0xe3dcd2
        : 0xeae4da;
    scene.background = new THREE.Color(bgColor);
    scene.fog = new THREE.Fog(bgColor, 17, 42);
    this.scene = scene;

    // Studio PMREM reflection environment (created once per renderer context)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = 0.78;
    pmremGenerator.dispose();

    // Acquire cached reusable procedural textures & base materials (shared across navigations)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.sharedResourceHandle = sharedRenderResourceCache.acquire(
      maxAniso,
      this.isSoftwareGl,
    );

    this.setupLighting(scene, descriptor.mode);

    this.callbacks.onLoadingProgress(true, 62, 'Assembling architectural displays');

    let slots: ShowroomDisplaySlot[] = [];
    let accentHex = '#C9A259';

    if (descriptor.mode === 'atrium') {
      this.defaultCameraPos = { x: 0, y: 4.15, z: 12.2 };
      this.defaultCameraTarget = { x: 0, y: 1.55, z: -2.0 };
      this.panLimitX = 9.5;
      this.panLimitZMin = -8.5;
      this.panLimitZMax = 10.0;

      const atrium = buildGrandAtriumArchitecture(
        descriptor.categories,
        descriptor.countsByCategory,
        descriptor.totalVendorCount,
        this.sharedResourceHandle.materials,
        maxAniso,
      );
      scene.add(atrium.group);
      this.archDisposables = atrium.disposables;
      this.gatewayRigs = atrium.gateways;
      slots = atrium.featuredSlots;

      for (const gw of this.gatewayRigs) {
        this.hitProxies.push(gw.hitProxy);
      }
    } else {
      accentHex = descriptor.vendor.primaryColor;
      this.panLimitX = 5.4;
      this.panLimitZMin = -4.6;
      this.panLimitZMax = 5.4;

      const vendorArch = buildVendorShowroomTemplate(
        descriptor.vendor,
        this.sharedResourceHandle.materials,
        this.sharedResourceHandle.textures,
        maxAniso,
      );
      scene.add(vendorArch.group);
      this.archDisposables = vendorArch.disposables;
      this.defaultCameraPos = vendorArch.entranceCamera.position;
      this.defaultCameraTarget = vendorArch.entranceCamera.target;
      slots = vendorArch.slots;
    }

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 72);
    camera.position.set(
      this.defaultCameraPos.x,
      this.defaultCameraPos.y,
      this.defaultCameraPos.z,
    );
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(
      this.defaultCameraTarget.x,
      this.defaultCameraTarget.y,
      this.defaultCameraTarget.z,
    );
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 1.7;
    controls.maxDistance = descriptor.mode === 'atrium' ? 16.5 : 10.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.panSpeed = 0.72;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.88;
    controls.addEventListener('start', this.onControlsStart);
    controls.addEventListener('change', this.onControlsChange);
    controls.update();
    this.controls = controls;

    // Instantiate ONLY the curated featured 3D products for this scene
    this.callbacks.onLoadingProgress(true, 84, 'Placing featured 3D pieces');
    const itemsToDisplay = descriptor.featuredProducts.slice(0, slots.length);
    itemsToDisplay.forEach((product, idx) => {
      const slot = slots[idx];
      const rig = buildProductDisplayRig(
        product,
        slot,
        this.sharedResourceHandle!.materials,
        this.sharedResourceHandle!.textures,
        accentHex,
      );
      scene.add(rig.root);
      this.displayRigs.set(product.id, rig);
      this.hitProxies.push(rig.hitProxy);

      this.loadProductModelForRig(rig);
    });

    this.bindEvents(renderer.domElement);

    if (renderer.shadowMap.enabled) {
      renderer.shadowMap.needsUpdate = true;
    }

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    this.tabHidden = typeof document !== 'undefined' && document.hidden;
    this.callbacks.onLoadingProgress(false, 100, 'Showroom ready');
    this.lastTickTime = performance.now();
    this.requestRender();
    return true;
  }

  private setupLighting(scene: THREE.Scene, mode: 'atrium' | 'vendor'): void {
    const hemi = new THREE.HemisphereLight(0xf3f7ff, 0xc7b49b, 0.92);
    hemi.position.set(0, 10, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(5.5, 12.5, 6.8);
    keyLight.castShadow = this.activeQuality.shadowsEnabled;
    keyLight.shadow.mapSize.set(
      this.activeQuality.shadowMapSize,
      this.activeQuality.shadowMapSize,
    );
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    const d = mode === 'atrium' ? 12.5 : 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);
    this.keyLight = keyLight;

    const rimLight = new THREE.DirectionalLight(0xdfe8f7, 0.56);
    rimLight.position.set(-7, 6.5, -8);
    scene.add(rimLight);

    const warmFocus = new THREE.PointLight(0xffecd0, 1.8, 12, 1.8);
    warmFocus.position.set(0, 4.2, -1.5);
    scene.add(warmFocus);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const skySoft = new THREE.RectAreaLight(0xfff8ec, 1.7, 7.5, 4.5);
      skySoft.position.set(0, mode === 'atrium' ? 7.2 : 5.3, -0.8);
      skySoft.lookAt(0, 0, -0.8);
      skySoft.visible = this.activeQuality.useRectAreaLight;
      scene.add(skySoft);
      this.skySoftLight = skySoft;
    }
  }

  /**
   * Dynamically switches adaptive rendering quality without tearing down the scene.
   */
  setQualityProfile(profile: QualityProfile): void {
    this.qualityProfile = profile;
    if (!this.renderer || this.disposed) return;

    const isMobileViewport = window.innerWidth < 768;
    const prevPreferLod = this.activeQuality.preferLodModels;
    const next = resolveQualitySettings(
      profile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      isMobileViewport,
    );
    this.activeQuality = next;

    this.renderer.setPixelRatio(next.dpr);
    this.renderer.shadowMap.enabled = next.shadowsEnabled;

    if (this.keyLight) {
      this.keyLight.castShadow = next.shadowsEnabled;
      if (
        next.shadowsEnabled &&
        this.keyLight.shadow.mapSize.x !== next.shadowMapSize
      ) {
        this.keyLight.shadow.mapSize.set(next.shadowMapSize, next.shadowMapSize);
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
      }
    }

    if (this.skySoftLight) {
      this.skySoftLight.visible = next.useRectAreaLight;
    }

    if (next.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (prevPreferLod !== next.preferLodModels) {
      for (const rig of this.displayRigs.values()) {
        this.loadProductModelForRig(rig);
      }
    }

    this.requestRender();
  }

  private loadProductModelForRig(rig: ProductDisplayRig): void {
    const product = rig.product;
    const isLod = this.activeQuality.preferLodModels && Boolean(product.lodModelUrl);
    const targetUrl = isLod ? product.lodModelUrl : product.modelUrl;
    if (!targetUrl) return;
    if (rig.getLoadedGlbUrl() === targetUrl) return;

    this.assetLoader
      .acquireModel(targetUrl, {
        signal: this.loadAbortController.signal,
        renderer: this.renderer ?? undefined,
        isLod,
        modelScale: product.modelScale,
        targetDimensionsM: product.targetDimensionsM,
        modelPivot: product.modelPivot,
        modelRotationY: product.modelRotationY,
      })
      .then((handle) => {
        if (this.disposed || this.loadAbortController.signal.aborted) {
          handle.release();
          return;
        }
        const activeRig = this.displayRigs.get(product.id);
        if (!activeRig) {
          handle.release();
          return;
        }
        activeRig.setGlbModel(handle);
        if (this.renderer && this.renderer.shadowMap.enabled) {
          this.renderer.shadowMap.needsUpdate = true;
        }
        this.requestRender();
      })
      .catch(() => {
        // Gracefully preserve procedural display on abort or load failure
      });
  }

  flyToDefault(): void {
    this.flyToCamera(this.defaultCameraPos, this.defaultCameraTarget);
  }

  flyToProduct(productId: string): boolean {
    const rig = this.displayRigs.get(productId);
    if (!rig) return false;
    this.flyToCamera(rig.slot.inspectCameraPosition, rig.slot.inspectCameraTarget);
    return true;
  }

  flyToCamera(position: Vec3Tuple, target: Vec3Tuple): void {
    _targetCamPos.set(position.x, position.y, position.z);
    _targetLookAt.set(target.x, target.y, target.z);
    this.cameraTransitionActive = true;
    this.requestRender();
  }

  setSelectedProduct(productId: string | null): void {
    this.selectedId = productId;
    this.updatePlinthHighlights();
    this.requestRender();
  }

  setProductTint(productId: string, hex: string): void {
    const rig = this.displayRigs.get(productId);
    if (!rig) return;
    rig.setTintHex(hex);
    this.requestRender();
  }

  setHotspotsEnabled(enabled: boolean): void {
    this.hotspotsEnabled = enabled;
    this.emitProjections();
  }

  private isPaused(): boolean {
    return this.tabHidden || !this.viewportVisible || this.contextLostActive;
  }

  private updatePlinthHighlights(): void {
    for (const [id, rig] of this.displayRigs) {
      const isSelected = id === this.selectedId;
      const isHovered = id === this.hoveredId;
      if (isSelected) {
        rig.highlightMaterial.emissive.setHex(0xb08948);
        rig.highlightMaterial.emissiveIntensity = 0.85;
      } else if (isHovered) {
        rig.highlightMaterial.emissive.setHex(0xc9a259);
        rig.highlightMaterial.emissiveIntensity = 0.45;
      } else {
        rig.highlightMaterial.emissive.setHex(0x000000);
        rig.highlightMaterial.emissiveIntensity = 0.0;
      }
    }
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const nextVisible = entry.isIntersecting;
          if (nextVisible !== this.viewportVisible) {
            this.viewportVisible = nextVisible;
            if (nextVisible) {
              this.lastTickTime = performance.now();
              this.requestRender();
            } else {
              this.cancelScheduledFrame();
              this.renderBusy = false;
              this.emitMetrics(true);
            }
          }
        },
        { threshold: 0.02 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private readonly onVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    if (this.tabHidden) {
      this.cancelScheduledFrame();
      this.renderBusy = false;
      this.emitMetrics(true);
    } else {
      this.lastTickTime = performance.now();
      this.requestRender();
    }
  };

  private readonly onControlsStart = (): void => {
    this.cameraTransitionActive = false;
  };

  private readonly onControlsChange = (): void => {
    if (this.controls) {
      this.controls.target.x = THREE.MathUtils.clamp(
        this.controls.target.x,
        -this.panLimitX,
        this.panLimitX,
      );
      this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.5, 3.2);
      this.controls.target.z = THREE.MathUtils.clamp(
        this.controls.target.z,
        this.panLimitZMin,
        this.panLimitZMax,
      );
    }
    if (!this.inRenderFrame) {
      this.requestRender();
    }
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycastAt < 45) return;
    this.lastHoverRaycastAt = now;

    const hit = this.raycastInteractiveAt(event.clientX, event.clientY);
    const nextProductId = hit?.productId ?? null;
    if (this.renderer) {
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
    if (nextProductId !== this.hoveredId) {
      this.hoveredId = nextProductId;
      this.updatePlinthHighlights();
      this.callbacks.onHoverProduct(nextProductId);
      this.requestRender();
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const dx = event.clientX - this.pointerDownX;
    const dy = event.clientY - this.pointerDownY;
    if (Math.hypot(dx, dy) > 6) {
      return;
    }

    const hit = this.raycastInteractiveAt(event.clientX, event.clientY);
    if (!hit) return;
    if (hit.productId) {
      this.callbacks.onSelectProduct(hit.productId);
    } else if (hit.gatewayCategorySlug) {
      this.callbacks.onSelectCategoryGateway?.(hit.gatewayCategorySlug);
    }
  };

  private readonly onPointerLeave = (): void => {
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.updatePlinthHighlights();
      this.callbacks.onHoverProduct(null);
      this.requestRender();
    }
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLostActive = true;
    this.cancelScheduledFrame();
    this.renderBusy = false;
    if (this.callbacks.onContextLost) {
      this.callbacks.onContextLost();
    } else {
      this.callbacks.onWebglError();
    }
  };

  private readonly onContextRestored = (): void => {
    this.contextLostActive = false;
    if (this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.callbacks.onContextRestored?.();
    this.requestRender();
  };

  private raycastInteractiveAt(
    clientX: number,
    clientY: number,
  ): { productId?: string; gatewayCategorySlug?: CategorySlug } | null {
    if (!this.renderer || !this.camera) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length === 0) return null;

    const data = hits[0].object.userData;
    if (typeof data['productId'] === 'string') {
      return { productId: data['productId'] };
    }
    if (typeof data['gatewayCategorySlug'] === 'string') {
      return { gatewayCategorySlug: data['gatewayCategorySlug'] as CategorySlug };
    }
    return null;
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed || !this.renderer || !this.scene || !this.camera) return;
    if (this.isPaused()) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(this.renderFrame);
  }

  private readonly renderFrame = (now: number): void => {
    if (
      this.disposed ||
      this.isPaused() ||
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.controls
    ) {
      this.renderBusy = false;
      return;
    }

    this.renderDirty = false;
    const delta = Math.min((now - this.lastTickTime) / 1000, 0.05);
    this.lastTickTime = now;

    let keepAnimating = false;

    if (this.cameraTransitionActive) {
      if (this.isSoftwareGl) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetLookAt);
        this.cameraTransitionActive = false;
      } else {
        const lambda = 5.4;
        this.camera.position.x = THREE.MathUtils.damp(
          this.camera.position.x,
          _targetCamPos.x,
          lambda,
          delta,
        );
        this.camera.position.y = THREE.MathUtils.damp(
          this.camera.position.y,
          _targetCamPos.y,
          lambda,
          delta,
        );
        this.camera.position.z = THREE.MathUtils.damp(
          this.camera.position.z,
          _targetCamPos.z,
          lambda,
          delta,
        );

        this.controls.target.x = THREE.MathUtils.damp(
          this.controls.target.x,
          _targetLookAt.x,
          lambda,
          delta,
        );
        this.controls.target.y = THREE.MathUtils.damp(
          this.controls.target.y,
          _targetLookAt.y,
          lambda,
          delta,
        );
        this.controls.target.z = THREE.MathUtils.damp(
          this.controls.target.z,
          _targetLookAt.z,
          lambda,
          delta,
        );

        if (
          this.camera.position.distanceTo(_targetCamPos) < 0.02 &&
          this.controls.target.distanceTo(_targetLookAt) < 0.02
        ) {
          this.camera.position.copy(_targetCamPos);
          this.controls.target.copy(_targetLookAt);
          this.cameraTransitionActive = false;
        } else {
          keepAnimating = true;
        }
      }
    }

    this.inRenderFrame = true;
    const controlsMoved = this.controls.update();
    this.inRenderFrame = false;
    if (controlsMoved && !this.isSoftwareGl) {
      keepAnimating = true;
    }

    const renderStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.lastFrameDurationMs = Math.round((performance.now() - renderStart) * 100) / 100;

    this.emitProjections();
    this.emitMetrics(false);

    const finish = () => {
      this.renderBusy = false;
      if (!this.isPaused() && (this.renderDirty || keepAnimating)) {
        this.requestRender();
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(finish);
    } else {
      finish();
    }
  };

  private emitMetrics(force: boolean): void {
    if (!this.renderer || !this.callbacks.onMetricsUpdated) return;
    const now = performance.now();
    if (!force && now - this.lastMetricsEmitAt < 250) return;
    this.lastMetricsEmitAt = now;

    const info = this.renderer.info;
    this.callbacks.onMetricsUpdated({
      profile: this.activeQuality.profile,
      dpr: this.renderer.getPixelRatio(),
      frameTimeMs: this.lastFrameDurationMs,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      shadowsEnabled: this.renderer.shadowMap.enabled,
      paused: this.isPaused(),
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  private afterDraw(cb: () => void): void {
    if (!this.renderer || this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private emitProjections(): void {
    if (!this.camera || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    if (!this.hotspotsEnabled) {
      this.callbacks.onHotspotsUpdated([]);
      this.callbacks.onGatewaysUpdated?.([]);
      return;
    }

    const projectedHotspots: ProjectedHotspot[] = [];
    for (const rig of this.displayRigs.values()) {
      _projVec.copy(rig.hotspotWorldPos);
      const distance = this.camera.position.distanceTo(_projVec);
      _projVec.project(this.camera);

      const inFront = _projVec.z >= -1 && _projVec.z <= 1;
      const sx = ((_projVec.x + 1) / 2) * width;
      const sy = ((-_projVec.y + 1) / 2) * height;
      const visible =
        inFront && sx > 44 && sx < width - 44 && sy > 76 && sy < height - 88;

      projectedHotspots.push({
        productId: rig.product.id,
        productSlug: rig.product.slug,
        name: rig.product.name,
        vendorName: this.vendorNameLookup(rig.product.vendorId),
        price: rig.product.price,
        x: Math.round(sx),
        y: Math.round(sy),
        visible,
        distance,
      });
    }
    this.callbacks.onHotspotsUpdated(projectedHotspots);

    if (this.callbacks.onGatewaysUpdated) {
      const projectedGateways: ProjectedGateway[] = [];
      for (const gw of this.gatewayRigs) {
        _projVec.copy(gw.labelWorldPos);
        _projVec.project(this.camera);
        const inFront = _projVec.z >= -1 && _projVec.z <= 1;
        const sx = ((_projVec.x + 1) / 2) * width;
        const sy = ((-_projVec.y + 1) / 2) * height;
        const visible =
          inFront && sx > 56 && sx < width - 56 && sy > 72 && sy < height - 92;

        projectedGateways.push({
          categorySlug: gw.category.slug,
          label: gw.category.name,
          vendorCount: gw.vendorCount,
          productCount: gw.productCount,
          x: Math.round(sx),
          y: Math.round(sy),
          visible,
        });
      }
      this.callbacks.onGatewaysUpdated(projectedGateways);
    }
  }

  private cancelScheduledFrame(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  /**
   * Completely disposes of scene-owned geometries, vendor materials, PMREM target,
   * GLB handles, OrbitControls, observers, and WebGLRenderer while releasing
   * shared reusable textures back to SharedRenderResourceCache safely.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadAbortController.abort();
    this.cancelScheduledFrame();

    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    if (this.controls) {
      this.controls.removeEventListener('start', this.onControlsStart);
      this.controls.removeEventListener('change', this.onControlsChange);
      this.controls.dispose();
      this.controls = null;
    }

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    for (const rig of this.displayRigs.values()) {
      rig.dispose();
    }
    this.displayRigs.clear();
    this.gatewayRigs = [];
    this.hitProxies.length = 0;

    if (this.archDisposables) {
      for (const g of this.archDisposables.geometries) g.dispose();
      for (const m of this.archDisposables.materials) m.dispose();
      for (const t of this.archDisposables.textures) t.dispose();
      this.archDisposables = null;
    }

    this.sharedResourceHandle?.release();
    this.sharedResourceHandle = null;

    this.envTarget?.dispose();
    this.envTarget = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }

    this.keyLight = null;
    this.skySoftLight = null;
    this.scene = null;
    this.camera = null;
  }
}
