import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Product, QualityProfile } from '../../models/marketplace';
import { AssetLoader, ModelInstanceHandle } from '../../services/asset-loader';
import { applyPhotorealisticVariantTint } from './materials';
import { detectWebGLSupport, resolveQualitySettings } from './render-quality';
import {
  buildStudioProceduralObject,
  StudioProceduralHandle,
  tintStudioProceduralObject,
} from './studio-3d-objects';

export type ProductViewPreset = 'front' | 'back' | 'left' | 'right' | 'top';

export interface ProductViewerCallbacks {
  onLoadingProgress: (loading: boolean, progress: number) => void;
  onWebglError: () => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _zoomVec = new THREE.Vector3();

/**
 * Lightweight standalone Three.js studio turntable engine for inspecting an individual
 * product's display GLB model directly on /products/:productSlug.
 * Completely decoupled from ShowroomEngine (Grand Atrium & vendor showrooms).
 */
export class ProductViewerEngine {
  private readonly container: HTMLElement;
  private readonly assetLoader: AssetLoader;
  private readonly callbacks: ProductViewerCallbacks;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private keyLight: THREE.DirectionalLight | null = null;

  private readonly localGeometries: THREE.BufferGeometry[] = [];
  private readonly localMaterials: THREE.Material[] = [];
  private readonly anchor = new THREE.Group();
  private activeHandle: ModelInstanceHandle | null = null;
  private activeProceduralHandle: StudioProceduralHandle | null = null;
  private activeProduct: Product | null = null;
  private currentTintHex = '#EAE3D4';

  private defaultCamPos = new THREE.Vector3(0, 0.75, 2.2);
  private defaultTarget = new THREE.Vector3(0, 0.45, 0);
  private framingDistance = 2.2;
  private framingCenter = new THREE.Vector3(0, 0.45, 0);

  private qualityProfile: QualityProfile = 'balanced';
  private isSoftwareGl = false;
  private autoRotate = false;
  private transitionActive = false;
  private disposed = false;
  private paused = false;
  private tabHidden = false;
  private viewportVisible = true;
  private contextLostActive = false;

  private frameId = 0;
  private lastTickAt = 0;
  private renderBusy = false;
  private renderDirty = false;
  private inRenderFrame = false;

  private loadToken = 0;
  private loadAbortController: AbortController | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(
    container: HTMLElement,
    assetLoader: AssetLoader,
    callbacks: ProductViewerCallbacks,
    initialQuality: QualityProfile = 'balanced',
  ) {
    this.container = container;
    this.assetLoader = assetLoader;
    this.callbacks = callbacks;
    this.qualityProfile = initialQuality;
  }

  init(product: Product, initialTintHex: string): boolean {
    const probe = detectWebGLSupport();
    if (!probe.supported) {
      this.callbacks.onWebglError();
      return false;
    }
    this.isSoftwareGl = probe.isSoftwareGl;
    this.activeProduct = product;
    this.currentTintHex = initialTintHex;

    const settings = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );

    const width = Math.max(this.container.clientWidth, 280);
    const height = Math.max(this.container.clientHeight, 280);

    const renderer = new THREE.WebGLRenderer({
      antialias: settings.enableAntialias,
      powerPreference: this.qualityProfile === 'lite' ? 'low-power' : 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(settings.dpr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = settings.shadowsEnabled;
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
    scene.background = new THREE.Color(0xefeae2);
    this.scene = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(env, 0.04);
    env.dispose();
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = 0.88;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0xcabaa5, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e4, 1.8);
    key.position.set(2.8, 4.5, 3.2);
    key.castShadow = settings.shadowsEnabled;
    key.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 2.5;
    key.shadow.camera.bottom = -1.5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    this.keyLight = key;

    const rim = new THREE.DirectionalLight(0xdce6f5, 0.7);
    rim.position.set(-3.2, 2.5, -2.8);
    scene.add(rim);

    // Travertine gallery turntable disc
    const discGeo = new THREE.CylinderGeometry(0.72, 0.76, 0.06, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0xe3dbd0,
      roughness: 0.78,
      metalness: 0.02,
    });
    this.localGeometries.push(discGeo);
    this.localMaterials.push(discMat);
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.03;
    disc.receiveShadow = true;
    scene.add(disc);

    const trimGeo = new THREE.TorusGeometry(0.74, 0.008, 10, 56);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xb8934e,
      metalness: 0.85,
      roughness: 0.28,
    });
    this.localGeometries.push(trimGeo);
    this.localMaterials.push(trimMat);
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = -0.002;
    scene.add(trim);

    scene.add(this.anchor);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 35);
    camera.position.copy(this.defaultCamPos);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(this.defaultTarget);
    controls.enablePan = false;
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.minDistance = 0.55;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.addEventListener('start', this.onControlsStart);
    controls.addEventListener('change', this.onControlsChange);
    controls.update();
    this.controls = controls;

    this.bindEvents(renderer.domElement);
    this.tabHidden = typeof document !== 'undefined' && document.hidden;

    void this.loadProduct(product, initialTintHex);
    return true;
  }

  async loadProduct(product: Product, tintHex: string): Promise<void> {
    if (this.disposed || !this.renderer) return;
    this.activeProduct = product;
    this.currentTintHex = tintHex;

    this.loadAbortController?.abort();
    const controller = new AbortController();
    this.loadAbortController = controller;
    const token = ++this.loadToken;

    if (product.proceduralStudioModel) {
      this.callbacks.onLoadingProgress(true, 45);
      this.clearActiveModel();
      const procHandle = buildStudioProceduralObject(product.proceduralStudioModel, tintHex);
      if (this.disposed || controller.signal.aborted || token !== this.loadToken) {
        procHandle.dispose();
        return;
      }
      this.activeProceduralHandle = procHandle;
      this.anchor.rotation.y = 0;
      this.anchor.add(procHandle.scene);
      this.frameCameraToObject(procHandle.scene);
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.callbacks.onLoadingProgress(false, 100);
      this.requestRender();
      return;
    }

    const settings = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );
    const fullUrl = product.displayModelUrl ?? product.modelUrl;
    const lodUrl = product.lodDisplayModelUrl ?? product.lodModelUrl;
    const isLod = settings.preferLodModels && Boolean(lodUrl);
    const url = isLod ? lodUrl : fullUrl;
    if (!url) {
      this.callbacks.onWebglError();
      return;
    }

    this.callbacks.onLoadingProgress(true, 18);

    try {
      const handle = await this.assetLoader.acquireModel(url, {
        signal: controller.signal,
        renderer: this.renderer,
        isLod,
        modelScale: product.modelScale,
        targetDimensionsM: product.targetDimensionsM,
        modelPivot: product.modelPivot,
        modelRotationY: product.modelRotationY,
        onProgress: (pct) => {
          if (!this.disposed && !controller.signal.aborted && token === this.loadToken) {
            this.callbacks.onLoadingProgress(true, Math.max(20, pct));
          }
        },
      });

      if (this.disposed || controller.signal.aborted || token !== this.loadToken) {
        handle.release();
        return;
      }

      this.clearActiveModel();
      this.activeHandle = handle;
      this.anchor.rotation.y = 0;
      this.applySmartTint(handle, this.currentTintHex);
      this.anchor.add(handle.scene);

      this.frameCameraToObject(handle.scene);

      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      this.callbacks.onLoadingProgress(false, 100);
      this.requestRender();
    } catch {
      if (!this.disposed && !controller.signal.aborted && token === this.loadToken) {
        this.callbacks.onLoadingProgress(false, 100);
        this.callbacks.onWebglError();
      }
    }
  }

  private frameCameraToObject(obj: THREE.Object3D): void {
    if (!this.camera || !this.controls) return;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.3);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = Math.max(0.95, (maxDim / (2 * Math.tan(fovRad / 2))) * 1.68);

    this.framingDistance = dist;
    this.framingCenter.copy(center);
    this.defaultTarget.copy(center);
    this.defaultCamPos.set(
      center.x + dist * 0.32,
      center.y + dist * 0.22,
      center.z + dist * 0.96,
    );

    this.controls.minDistance = Math.max(0.55, maxDim * 0.9);
    this.controls.maxDistance = Math.max(2.6, maxDim * 4.2);
    this.resetView();
  }

  setViewPreset(preset: ProductViewPreset): void {
    if (!this.camera || !this.controls) return;
    // Fixed camera angles stop turntable auto-rotation so the selected side stays locked
    this.autoRotate = false;
    this.anchor.rotation.y = 0;
    const d = this.framingDistance;
    const c = this.framingCenter;
    _targetGoal.copy(c);
    switch (preset) {
      case 'front':
        _camGoal.set(c.x, c.y + d * 0.16, c.z + d);
        break;
      case 'back':
        _camGoal.set(c.x, c.y + d * 0.16, c.z - d);
        break;
      case 'left':
        _camGoal.set(c.x - d, c.y + d * 0.16, c.z);
        break;
      case 'right':
        _camGoal.set(c.x + d, c.y + d * 0.16, c.z);
        break;
      case 'top':
        _camGoal.set(c.x, c.y + d * 0.98, c.z + d * 0.28);
        break;
    }
    this.transitionActive = true;
    this.requestRender();
  }

  getStateSnapshot(): {
    autoRotate: boolean;
    transitionActive: boolean;
    hasModel: boolean;
    contextLost: boolean;
  } {
    return {
      autoRotate: this.autoRotate,
      transitionActive: this.transitionActive,
      hasModel: this.activeHandle !== null || this.activeProceduralHandle !== null,
      contextLost: this.contextLostActive,
    };
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled && !this.isSoftwareGl;
    if (this.autoRotate) {
      this.lastTickAt = performance.now();
      this.requestRender();
    }
  }

  zoomBy(factor: number): void {
    if (!this.camera || !this.controls) return;
    this.transitionActive = false;
    _zoomVec.copy(this.camera.position).sub(this.controls.target);
    const currentDist = _zoomVec.length();
    const nextDist = THREE.MathUtils.clamp(
      currentDist * factor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    _zoomVec.normalize().multiplyScalar(nextDist);
    this.camera.position.copy(this.controls.target).add(_zoomVec);
    this.controls.update();
    this.requestRender();
  }

  resetView(): void {
    if (!this.camera || !this.controls) return;
    this.anchor.rotation.y = 0;
    this.transitionActive = false;
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
    this.requestRender();
  }

  setTintHex(hex: string): void {
    this.currentTintHex = hex;
    if (this.activeProceduralHandle) {
      tintStudioProceduralObject(this.activeProceduralHandle, hex);
      this.requestRender();
      return;
    }
    if (this.activeHandle) {
      this.applySmartTint(this.activeHandle, hex);
      this.requestRender();
    }
  }

  private clearActiveModel(): void {
    if (this.activeHandle) {
      this.anchor.remove(this.activeHandle.scene);
      this.activeHandle.release();
      this.activeHandle = null;
    }
    if (this.activeProceduralHandle) {
      this.anchor.remove(this.activeProceduralHandle.scene);
      this.activeProceduralHandle.dispose();
      this.activeProceduralHandle = null;
    }
  }

  private applySmartTint(handle: ModelInstanceHandle, hex: string): void {
    const defaultHex = this.activeProduct?.variants[0]?.threeTintHex;
    const isDefaultVariant =
      typeof defaultHex === 'string' && hex.toLowerCase() === defaultHex.toLowerCase();
    applyPhotorealisticVariantTint(handle.tintMaterials, hex, isDefaultVariant);
  }

  setQualityProfile(profile: QualityProfile): void {
    const prev = this.qualityProfile;
    this.qualityProfile = profile;
    if (!this.renderer || this.disposed) return;

    const settings = resolveQualitySettings(
      profile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );
    this.renderer.setPixelRatio(settings.dpr);
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    if (this.keyLight) {
      this.keyLight.castShadow = settings.shadowsEnabled;
    }
    if (settings.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (prev !== profile && this.activeProduct) {
      const lodUrl = this.activeProduct.lodDisplayModelUrl ?? this.activeProduct.lodModelUrl;
      const wantLod = settings.preferLodModels && Boolean(lodUrl);
      if (this.activeHandle && this.activeHandle.isLod !== wantLod) {
        void this.loadProduct(this.activeProduct, this.currentTintHex);
        return;
      }
    }
    this.requestRender();
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.viewportVisible = entry.isIntersecting;
          this.updatePauseState();
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private updatePauseState(): void {
    const nextPaused = this.tabHidden || !this.viewportVisible || this.contextLostActive;
    if (nextPaused === this.paused) return;
    this.paused = nextPaused;
    if (this.paused) {
      cancelAnimationFrame(this.frameId);
      this.renderBusy = false;
    } else {
      this.lastTickAt = performance.now();
      this.requestRender();
    }
  }

  private readonly onVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    this.updatePauseState();
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLostActive = true;
    this.updatePauseState();
    this.callbacks.onContextLost();
  };

  private readonly onContextRestored = (): void => {
    this.contextLostActive = false;
    if (this.renderer && this.scene) {
      try {
        this.envTarget?.dispose();
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const env = new RoomEnvironment();
        this.envTarget = pmrem.fromScene(env, 0.04);
        env.dispose();
        this.scene.environment = this.envTarget.texture;
        pmrem.dispose();
      } catch {
        this.envTarget = null;
      }
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.callbacks.onContextRestored();
    this.updatePauseState();
  };

  private readonly onControlsStart = (): void => {
    this.transitionActive = false;
  };

  private readonly onControlsChange = (): void => {
    if (!this.inRenderFrame) {
      this.requestRender();
    }
  };

  handleResize(): void {
    if (!this.renderer || !this.camera || this.disposed) return;
    const w = Math.max(this.container.clientWidth, 240);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed || this.paused || !this.renderer || !this.scene || !this.camera) {
      return;
    }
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
      this.paused ||
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.controls
    ) {
      this.renderBusy = false;
      return;
    }

    const dt = this.lastTickAt > 0 ? Math.min(0.06, Math.max(0.001, (now - this.lastTickAt) / 1000)) : 0.016;
    this.lastTickAt = now;

    this.renderDirty = false;
    this.inRenderFrame = true;

    if (this.transitionActive) {
      const alpha = 1 - Math.exp(-7 * dt);
      this.camera.position.lerp(_camGoal, alpha);
      this.controls.target.lerp(_targetGoal, alpha);
      if (
        this.camera.position.distanceToSquared(_camGoal) < 0.0004 &&
        this.controls.target.distanceToSquared(_targetGoal) < 0.0004
      ) {
        this.camera.position.copy(_camGoal);
        this.controls.target.copy(_targetGoal);
        this.transitionActive = false;
      }
    }

    if (this.autoRotate && !this.transitionActive) {
      this.anchor.rotation.y += dt * 0.45;
    }

    const moved = this.controls.update();
    this.inRenderFrame = false;

    this.renderer.render(this.scene, this.camera);

    this.renderBusy = false;
    const keepAnimating =
      this.renderDirty ||
      this.transitionActive ||
      this.autoRotate ||
      (moved && !this.isSoftwareGl);
    if (!this.paused && keepAnimating) {
      this.requestRender();
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadToken++;
    this.loadAbortController?.abort();
    cancelAnimationFrame(this.frameId);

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

    this.clearActiveModel();

    for (const g of this.localGeometries) g.dispose();
    for (const m of this.localMaterials) m.dispose();
    this.localGeometries.length = 0;
    this.localMaterials.length = 0;

    this.envTarget?.dispose();
    this.envTarget = null;

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
      this.renderer.dispose();
      canvas.remove();
      this.renderer = null;
    }

    this.keyLight = null;
    this.scene = null;
    this.camera = null;
  }
}
