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
  handle: ModelInstanceHandle | null;
  scene: THREE.Scene | null;
  abortController: AbortController;
  disposed: boolean;
  renderedOnce: boolean;
  onReady?: () => void;
  onError?: () => void;
}

/**
 * Shared singleton WebGL preview pool for auto-rotating 3D product cards on category pages.
 * Uses ONE offscreen Three.js WebGLRenderer and blits rendered frames onto visible card
 * 2D canvases so browsing dozens of 3D cards never exceeds browser WebGL context limits.
 */
@Injectable({ providedIn: 'root' })
export class Card3dPreviewPool implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly assetLoader = inject(AssetLoader);

  private readonly items = new Map<number, ActivePreviewItem>();
  private nextId = 1;

  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private webglChecked = false;
  private webglSupported = false;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private isTabHidden = false;
  private prefersReducedMotion = false;
  private readonly onVisibilityBound: () => void;

  private readonly renderWidth = 420;
  private readonly renderHeight = 315;

  constructor() {
    this.onVisibilityBound = () => {
      this.isTabHidden = typeof document !== 'undefined' && document.hidden;
      if (!this.isTabHidden) {
        this.lastTimeMs = performance.now();
        this.ensureLoop();
      }
    };

    if (isPlatformBrowser(this.platformId)) {
      document.addEventListener('visibilitychange', this.onVisibilityBound);
      if (typeof window.matchMedia === 'function') {
        this.prefersReducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches;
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
      visible: true,
      hovered: false,
      yaw: (id % 6) * 0.45,
      pitch: 0.16,
      handle: null,
      scene: null,
      abortController: new AbortController(),
      disposed: false,
      renderedOnce: false,
      onReady: config.onReady,
      onError: config.onError,
    };

    this.items.set(id, item);
    void this.loadModelForItem(item);
    this.ensureLoop();
    return id;
  }

  setVisibility(id: number, visible: boolean): void {
    const item = this.items.get(id);
    if (!item) return;
    item.visible = visible;
    if (visible) {
      this.ensureLoop();
    }
  }

  setHovered(id: number, hovered: boolean): void {
    const item = this.items.get(id);
    if (!item) return;
    item.hovered = hovered;
  }

  unregister(id: number): void {
    const item = this.items.get(id);
    if (!item) return;
    item.disposed = true;
    item.abortController.abort();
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
      item.scene = null;
    }
    this.items.delete(id);

    if (this.items.size === 0 && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getActiveCount(): number {
    return this.items.size;
  }

  private async loadModelForItem(item: ActivePreviewItem): Promise<void> {
    if (!this.renderer) return;
    try {
      const handle = await this.assetLoader.acquireModel(item.modelUrl, {
        targetDimensionsM: item.targetDimensionsM ?? { x: 0.7, y: 0.7, z: 0.7 },
        signal: item.abortController.signal,
        renderer: this.renderer,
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

      // Preserve authentic studio photographic PBR textures on real-world 3D card previews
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

      // Subtle architectural limestone plinth shadow disc beneath the piece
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
      this.renderSingleItem(item, 0);
      item.onReady?.();
      this.ensureLoop();
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || item.disposed) return;
      item.onError?.();
    }
  }

  private renderSingleItem(item: ActivePreviewItem, dt: number): void {
    if (!this.renderer || !this.camera || !item.scene || !item.ctx2d) return;

    if (!item.hovered && !this.prefersReducedMotion) {
      item.yaw += dt * 0.68;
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

  private ensureLoop(): void {
    if (this.rafId !== null || this.isTabHidden || this.items.size === 0) return;
    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isTabHidden || this.items.size === 0) return;

    const dt = Math.min(Math.max((nowMs - this.lastTimeMs) / 1000, 0), 0.05);
    this.lastTimeMs = nowMs;

    let anyActive = false;
    for (const item of this.items.values()) {
      if (!item.visible || !item.scene) continue;
      anyActive = true;
      if (!this.prefersReducedMotion || !item.renderedOnce) {
        this.renderSingleItem(item, dt);
      }
    }

    if (anyActive && !this.prefersReducedMotion) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('visibilitychange', this.onVisibilityBound);
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const id of Array.from(this.items.keys())) {
      this.unregister(id);
    }
    this.envRT?.dispose();
    this.envRT = null;
    this.renderer?.dispose();
    this.renderer = null;
  }
}
