import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Product, QualityProfile } from '../../models/marketplace';
import { AssetLoader, ModelInstanceHandle } from '../../services/asset-loader';
import { resolveQualitySettings } from './showroom-engine';

export interface ProductViewerCallbacks {
  onLoadingProgress: (loading: boolean, progress: number) => void;
  onWebglError: () => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function detectWebGLSupport(): { supported: boolean; isSoftwareGl: boolean } {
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
 * Lightweight standalone Three.js studio turntable engine for inspecting an individual
 * product's GLB model directly on /products/:productSlug.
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
  private activeProduct: Product | null = null;
  private currentTintHex = '#EAE3D4';

  private defaultCamPos = new THREE.Vector3(0, 0.75, 2.2);
  private defaultTarget = new THREE.Vector3(0, 0.45, 0);

  private qualityProfile: QualityProfile = 'balanced';
  private isSoftwareGl = false;
  private disposed = false;
  private paused = false;
  private tabHidden = false;
  private viewportVisible = true;
  private contextLostActive = false;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private inRenderFrame = false;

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

    // PMREM gallery reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(env, 0.04);
    env.dispose();
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = 0.88;
    pmrem.dispose();

    // 3-point studio lighting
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

    // Subtle travertine gallery disc plinth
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
    controls.minDistance = 0.65;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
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

    const settings = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );
    const isLod = settings.preferLodModels && Boolean(product.lodModelUrl);
    const url = isLod ? product.lodModelUrl : product.modelUrl;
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
          if (!this.disposed && !controller.signal.aborted) {
            this.callbacks.onLoadingProgress(true, Math.max(20, pct));
          }
        },
      });

      if (this.disposed || controller.signal.aborted) {
        handle.release();
        return;
      }

      if (this.activeHandle) {
        this.anchor.remove(this.activeHandle.scene);
        this.activeHandle.release();
      }
      this.activeHandle = handle;
      for (const mat of handle.tintMaterials) {
        mat.color.set(this.currentTintHex);
      }
      this.anchor.add(handle.scene);

      // Frame camera cleanly around the loaded model's bounding box
      this.frameCameraToObject(handle.scene);

      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      this.callbacks.onLoadingProgress(false, 100);
      this.requestRender();
    } catch {
      if (!this.disposed && !controller.signal.aborted) {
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

    this.defaultTarget.set(center.x, center.y, center.z);
    this.defaultCamPos.set(
      center.x + dist * 0.42,
      center.y + dist * 0.28,
      center.z + dist * 0.94,
    );

    this.controls.minDistance = Math.max(0.55, maxDim * 0.9);
    this.controls.maxDistance = Math.max(2.6, maxDim * 4.2);
    this.resetView();
  }

  resetView(): void {
    if (!this.camera || !this.controls) return;
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
    this.requestRender();
  }

  setTintHex(hex: string): void {
    this.currentTintHex = hex;
    if (this.activeHandle) {
      for (const mat of this.activeHandle.tintMaterials) {
        mat.color.set(hex);
      }
      this.requestRender();
    }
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
      const wantLod = settings.preferLodModels && Boolean(this.activeProduct.lodModelUrl);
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
    if (this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.callbacks.onContextRestored();
    this.updatePauseState();
  };

  private readonly onControlsChange = (): void => {
    if (!this.inRenderFrame) {
      this.requestRender();
    }
  };

  private handleResize(): void {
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

  private readonly renderFrame = (): void => {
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

    this.renderDirty = false;
    this.inRenderFrame = true;
    const moved = this.controls.update();
    this.inRenderFrame = false;

    this.renderer.render(this.scene, this.camera);

    this.renderBusy = false;
    if (!this.paused && (this.renderDirty || (moved && !this.isSoftwareGl))) {
      this.requestRender();
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadAbortController?.abort();
    cancelAnimationFrame(this.frameId);

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    if (this.controls) {
      this.controls.removeEventListener('change', this.onControlsChange);
      this.controls.dispose();
      this.controls = null;
    }

    if (this.activeHandle) {
      this.anchor.remove(this.activeHandle.scene);
      this.activeHandle.release();
      this.activeHandle = null;
    }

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
