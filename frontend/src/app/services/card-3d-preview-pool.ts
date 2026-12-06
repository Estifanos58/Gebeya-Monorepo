import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, OnDestroy, PLATFORM_ID } from '@angular/core';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Vec3Tuple } from '../models/marketplace';
import { applyPhotorealisticVariantTint } from '../showroom/three/materials';
import { AssetLoader, ModelInstanceHandle } from './asset-loader';

export interface Card3dPreviewRegistration {
  canvas: HTMLCanvasElement;
  modelUrl: string;
  tintHex: string;
  targetDimensionsM?: Vec3Tuple;
  onReady?: () => void;
  onError?: () => void;
}

type PreviewLoadState = 'idle' | 'queued' | 'loading' | 'loaded' | 'error';

interface ActivePreviewItem {
  id: number;
  canvas: HTMLCanvasElement;
  ctx2d: CanvasRenderingContext2D | null;
  modelUrl: string;
  tintHex: string;
  targetDimensionsM?: Vec3Tuple;
  visible: boolean;
  hovered: boolean;
  yaw: number;
  pitch: number;
  loadState: PreviewLoadState;
  handle: ModelInstanceHandle | null;
  scene: THREE.Scene | null;
  abortController: AbortController | null;
  disposed: boolean;
  renderedOnce: boolean;
  onReady?: () => void;
  onError?: () => void;
}

export interface Card3dPreviewPoolStats {
  registered: number;
  visible: number;
  loaded: number;
  queued: number;
  inFlight: number;
  prefersReducedMotion: boolean;
  webglSupported: boolean;
}

const DESKTOP_MAX_CONCURRENT_LOADS = 3;
const MOBILE_MAX_CONCURRENT_LOADS = 2;
const DESKTOP_MAX_RENDERS_PER_FRAME = 2;
const MOBILE_MAX_RENDERS_PER_FRAME = 1;
const BASE_FRAME_INTERVAL_MS = 1000 / 18;
const SLOW_FRAME_THRESHOLD_MS = 28;
const SLOW_FRAME_INTERVAL_MS = 220;

/**
 * Shared singleton WebGL preview pool for auto-rotating 3D product cards on category pages.
 * Uses ONE offscreen Three.js WebGLRenderer and blits frames onto visible card 2D canvases:
 * - Strictly defers GLB network downloads until IntersectionObserver marks a card visible.
 * - Caps concurrent downloads/decodes and cancels queued loads if cards scroll offscreen.
 * - Pauses RAF when all cards are offscreen, tab is hidden, or prefers-reduced-motion is active.
 * - Disposes geometries, cloned materials, and stage resources cleanly on unregister/destroy.
 */
@Injectable({ providedIn: 'root' })
export class Card3dPreviewPool implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly assetLoader = inject(AssetLoader);

  private readonly items = new Map<number, ActivePreviewItem>();
  private readonly loadQueue: number[] = [];
  private inFlightLoads = 0;
  private nextId = 1;
  private renderCursor = 0;

  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private webglChecked = false;
  private webglSupported = false;

  private rafId: number | null = null;
  private lastTickMs = 0;
  private lastRenderMs = 0;
  private adaptiveFrameIntervalMs = BASE_FRAME_INTERVAL_MS;
  private isTabHidden = false;
  private contextLost = false;
  private prefersReducedMotion = false;
  private reducedMotionMql: MediaQueryList | null = null;
  private readonly onVisibilityBound: () => void;
  private readonly onReducedMotionBound: (e: MediaQueryListEvent) => void;
  private readonly onContextLostBound: (e: Event) => void;
  private readonly onContextRestoredBound: () => void;

  private readonly renderWidth = 320;
  private readonly renderHeight = 240;

  constructor() {
    this.onVisibilityBound = () => {
      this.isTabHidden = typeof document !== 'undefined' && document.hidden;
      if (this.isTabHidden) {
        this.stopLoop();
      } else {
        this.lastTickMs = performance.now();
        this.lastRenderMs = 0;
        this.ensureLoop();
      }
    };

    this.onReducedMotionBound = (event: MediaQueryListEvent) => {
      this.prefersReducedMotion = event.matches;
      if (this.prefersReducedMotion) {
        this.stopLoop();
        // Ensure every visible loaded preview shows at least one crisp static frame
        for (const item of this.items.values()) {
          if (item.visible && item.scene && !item.renderedOnce) {
            this.renderSingleItem(item, 0);
          }
        }
      } else {
        this.lastTickMs = performance.now();
        this.ensureLoop();
      }
    };

    this.onContextLostBound = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.stopLoop();
    };

    this.onContextRestoredBound = () => {
      this.contextLost = false;
      if (this.renderer) {
        try {
          this.envRT?.dispose();
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          const roomEnv = new RoomEnvironment();
          this.envRT = pmrem.fromScene(roomEnv, 0.04);
          roomEnv.dispose();
          pmrem.dispose();
        } catch {
          this.envRT = null;
        }
        for (const item of this.items.values()) {
          if (item.scene) {
            item.scene.environment = this.envRT ? this.envRT.texture : null;
            if (item.visible) {
              this.renderSingleItem(item, 0);
            }
          }
        }
      }
      this.ensureLoop();
    };

    if (isPlatformBrowser(this.platformId)) {
      document.addEventListener('visibilitychange', this.onVisibilityBound);
      if (typeof window.matchMedia === 'function') {
        this.reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.prefersReducedMotion = this.reducedMotionMql.matches;
        if (typeof this.reducedMotionMql.addEventListener === 'function') {
          this.reducedMotionMql.addEventListener('change', this.onReducedMotionBound);
        }
      }
    }
  }

  /**
   * Lazily probes WebGL availability and initializes the single shared offscreen renderer.
   */
  private ensureRenderer(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    if (this.webglChecked) return this.webglSupported;
    this.webglChecked = true;

    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        probeCanvas.getContext('webgl2', { antialias: true, alpha: true }) ||
        probeCanvas.getContext('webgl', { antialias: true, alpha: true });
      if (!gl) {
        this.webglSupported = false;
        return false;
      }

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
        preserveDrawingBuffer: true,
      });
      renderer.setSize(this.renderWidth, this.renderHeight, false);
      renderer.setPixelRatio(1);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      pmrem.dispose();

      renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
      renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

      this.camera = new THREE.PerspectiveCamera(
        34,
        this.renderWidth / this.renderHeight,
        0.05,
        30,
      );
      this.renderer = renderer;
      this.webglSupported = true;
      return true;
    } catch {
      this.webglSupported = false;
      return false;
    }
  }

  /**
   * Registers a card preview slot WITHOUT starting any network download or GPU work.
   * Model loading is deferred until `setVisibility(id, true)` is reported by IntersectionObserver.
   */
  register(config: Card3dPreviewRegistration): number {
    if (!this.ensureRenderer()) {
      config.onError?.();
      return -1;
    }

    const id = this.nextId++;
    const ctx2d = config.canvas.getContext('2d');
    const item: ActivePreviewItem = {
      id,
      canvas: config.canvas,
      ctx2d,
      modelUrl: config.modelUrl,
      tintHex: config.tintHex,
      targetDimensionsM: config.targetDimensionsM,
      visible: false,
      hovered: false,
      yaw: (id % 6) * 0.45,
      pitch: 0.16,
      loadState: 'idle',
      handle: null,
      scene: null,
      abortController: null,
      disposed: false,
      renderedOnce: false,
      onReady: config.onReady,
      onError: config.onError,
    };

    this.items.set(id, item);
    return id;
  }

  setVisibility(id: number, visible: boolean): void {
    const item = this.items.get(id);
    if (!item || item.disposed) return;

    item.visible = visible;

    if (visible) {
      if (item.loadState === 'idle') {
        this.enqueueLoad(item);
      } else if (item.loadState === 'loaded' && item.scene) {
        if (!item.renderedOnce) {
          this.renderSingleItem(item, 0);
        }
        if (item.hovered) {
          this.ensureLoop();
        }
      }
    } else {
      // Cancel queued (not yet started) loads when a card scrolls away before starting
      if (item.loadState === 'queued') {
        this.removeFromQueue(item.id);
        item.loadState = 'idle';
      }
      if (!this.hasActiveAnimatingItems()) {
        this.stopLoop();
      }
    }
  }

  setHovered(id: number, hovered: boolean): void {
    const item = this.items.get(id);
    if (!item) return;
    item.hovered = hovered;
    if (hovered && item.visible && item.scene) {
      this.ensureLoop();
    } else if (!this.hasActiveAnimatingItems()) {
      this.stopLoop();
    }
  }

  unregister(id: number): void {
    const item = this.items.get(id);
    if (!item) return;

    item.disposed = true;
    item.visible = false;
    this.removeFromQueue(id);
    item.abortController?.abort();
    item.abortController = null;

    if (item.handle) {
      item.scene?.remove(item.handle.scene);
      item.handle.release();
      item.handle = null;
    }
    if (item.scene) {
      item.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.userData['cardStage']) {
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m?.dispose());
        }
      });
      item.scene.clear();
      item.scene = null;
    }

    this.items.delete(id);

    if (this.items.size === 0) {
      this.stopLoop();
      // Release unused cached geometries/textures when leaving a category grid
      this.assetLoader.evictUnused(false);
    } else if (!this.hasActiveAnimatingItems()) {
      this.stopLoop();
    }
  }

  getActiveCount(): number {
    return this.items.size;
  }

  getStats(): Card3dPreviewPoolStats {
    let visible = 0;
    let loaded = 0;
    for (const item of this.items.values()) {
      if (item.visible) visible++;
      if (item.loadState === 'loaded') loaded++;
    }
    return {
      registered: this.items.size,
      visible,
      loaded,
      queued: this.loadQueue.length,
      inFlight: this.inFlightLoads,
      prefersReducedMotion: this.prefersReducedMotion,
      webglSupported: this.webglSupported,
    };
  }

  private enqueueLoad(item: ActivePreviewItem): void {
    if (item.loadState !== 'idle' || item.disposed) return;
    item.loadState = 'queued';
    if (!this.loadQueue.includes(item.id)) {
      this.loadQueue.push(item.id);
    }
    this.pumpLoadQueue();
  }

  private removeFromQueue(id: number): void {
    const idx = this.loadQueue.indexOf(id);
    if (idx !== -1) {
      this.loadQueue.splice(idx, 1);
    }
  }

  private maxConcurrentLoads(): number {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return MOBILE_MAX_CONCURRENT_LOADS;
    }
    return DESKTOP_MAX_CONCURRENT_LOADS;
  }

  private maxRendersPerFrame(): number {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return MOBILE_MAX_RENDERS_PER_FRAME;
    }
    return DESKTOP_MAX_RENDERS_PER_FRAME;
  }

  private pumpLoadQueue(): void {
    const cap = this.maxConcurrentLoads();
    while (this.inFlightLoads < cap && this.loadQueue.length > 0) {
      const nextId = this.loadQueue.shift();
      if (nextId === undefined) break;
      const item = this.items.get(nextId);
      if (!item || item.disposed) continue;
      if (!item.visible) {
        item.loadState = 'idle';
        continue;
      }
      item.loadState = 'loading';
      this.inFlightLoads++;
      void this.loadModelForItem(item).finally(() => {
        this.inFlightLoads = Math.max(0, this.inFlightLoads - 1);
        this.pumpLoadQueue();
      });
    }
  }

  private async loadModelForItem(item: ActivePreviewItem): Promise<void> {
    if (!this.renderer || item.disposed) return;

    const controller = new AbortController();
    item.abortController = controller;

    try {
      const handle = await this.assetLoader.acquireModel(item.modelUrl, {
        targetDimensionsM: item.targetDimensionsM ?? { x: 0.7, y: 0.7, z: 0.7 },
        signal: controller.signal,
        renderer: this.renderer,
        isLod: item.modelUrl.includes('.lod.'),
      });

      if (item.disposed) {
        handle.release();
        return;
      }

      // Normalize the instance into a clean centered 1-unit display box for uniform framing
      const root = handle.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z, 0.01);
      const normScale = 1.05 / maxDim;
      root.scale.multiplyScalar(normScale);
      root.position.set(
        -center.x * normScale,
        -center.y * normScale,
        -center.z * normScale,
      );

      applyPhotorealisticVariantTint(handle.tintMaterials, item.tintHex, true);

      const scene = new THREE.Scene();
      if (this.envRT) {
        scene.environment = this.envRT.texture;
      }

      const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8cfc2, 0.95);
      const key = new THREE.DirectionalLight(0xfff5e8, 1.75);
      key.position.set(2.2, 3.2, 2.8);
      const rim = new THREE.DirectionalLight(0xeef3fa, 0.75);
      rim.position.set(-2.4, 1.8, -2.0);
      scene.add(hemi, key, rim);

      const pivot = new THREE.Group();
      pivot.name = 'CardTurntablePivot';
      pivot.add(root);
      scene.add(pivot);

      const discGeo = new THREE.CircleGeometry(0.62, 32);
      const discMat = new THREE.MeshBasicMaterial({
        color: 0x171513,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = -(size.y * normScale) * 0.5 - 0.04;
      disc.userData['cardStage'] = true;
      scene.add(disc);

      item.handle = handle;
      item.scene = scene;
      item.loadState = 'loaded';
      item.abortController = null;

      if (item.visible) {
        this.renderSingleItem(item, 0);
      }
      item.onReady?.();
      if (item.hovered) {
        this.ensureLoop();
      }
    } catch (err) {
      item.abortController = null;
      if ((err as Error)?.name === 'AbortError' || item.disposed) {
        if (!item.disposed) {
          item.loadState = 'idle';
        }
        return;
      }
      item.loadState = 'error';
      item.onError?.();
    }
  }

  private renderSingleItem(item: ActivePreviewItem, dt: number): void {
    if (!this.renderer || !this.camera || !item.scene || !item.ctx2d) return;

    if (item.hovered && !this.prefersReducedMotion) {
      item.yaw += dt * 0.9;
    }

    const pivot = item.scene.getObjectByName('CardTurntablePivot');
    if (pivot) {
      pivot.rotation.y = item.yaw;
      pivot.rotation.x = item.pitch;
    }

    const cw = Math.max(1, item.canvas.width);
    const ch = Math.max(1, item.canvas.height);
    this.camera.aspect = this.renderWidth / this.renderHeight;
    this.camera.position.set(0, 0.28, 2.18);
    this.camera.lookAt(0, -0.02, 0);
    this.camera.updateProjectionMatrix();

    this.renderer.render(item.scene, this.camera);

    item.ctx2d.clearRect(0, 0, cw, ch);
    item.ctx2d.drawImage(this.renderer.domElement, 0, 0, cw, ch);
    item.renderedOnce = true;
  }

  private hasActiveAnimatingItems(): boolean {
    for (const item of this.items.values()) {
      if (item.visible && item.scene && item.hovered) return true;
    }
    return false;
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private ensureLoop(): void {
    if (
      this.rafId !== null ||
      this.isTabHidden ||
      this.contextLost ||
      this.prefersReducedMotion ||
      !this.hasActiveAnimatingItems()
    ) {
      return;
    }
    this.lastTickMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isTabHidden || this.contextLost || this.items.size === 0) return;

    // Throttle card turntables and adaptively back off if WebGL->2D readback is slow
    if (this.lastRenderMs > 0 && nowMs - this.lastRenderMs < this.adaptiveFrameIntervalMs) {
      if (!this.prefersReducedMotion && this.hasActiveAnimatingItems()) {
        this.rafId = requestAnimationFrame(this.tick);
      }
      return;
    }

    const dt = Math.min(Math.max((nowMs - this.lastTickMs) / 1000, 0), 0.15);
    this.lastTickMs = nowMs;
    this.lastRenderMs = nowMs;

    const animatingItems: ActivePreviewItem[] = [];
    for (const item of this.items.values()) {
      if (item.visible && item.scene && item.hovered) {
        animatingItems.push(item);
      }
    }

    if (animatingItems.length === 0) return;

    const renderStart = performance.now();
    const maxBudget = this.adaptiveFrameIntervalMs > BASE_FRAME_INTERVAL_MS ? 1 : this.maxRendersPerFrame();
    const budget = Math.min(animatingItems.length, maxBudget);
    for (let i = 0; i < budget; i++) {
      const idx = (this.renderCursor + i) % animatingItems.length;
      const item = animatingItems[idx];
      if (!this.prefersReducedMotion || !item.renderedOnce) {
        this.renderSingleItem(item, dt);
      }
    }
    this.renderCursor = (this.renderCursor + budget) % animatingItems.length;

    const renderElapsed = performance.now() - renderStart;
    this.adaptiveFrameIntervalMs =
      renderElapsed > SLOW_FRAME_THRESHOLD_MS ? SLOW_FRAME_INTERVAL_MS : BASE_FRAME_INTERVAL_MS;

    if (!this.prefersReducedMotion && this.hasActiveAnimatingItems()) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('visibilitychange', this.onVisibilityBound);
      if (
        this.reducedMotionMql &&
        typeof this.reducedMotionMql.removeEventListener === 'function'
      ) {
        this.reducedMotionMql.removeEventListener('change', this.onReducedMotionBound);
      }
    }
    this.stopLoop();
    this.loadQueue.length = 0;
    for (const id of Array.from(this.items.keys())) {
      this.unregister(id);
    }
    this.envRT?.dispose();
    this.envRT = null;
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.onContextRestoredBound,
      );
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
