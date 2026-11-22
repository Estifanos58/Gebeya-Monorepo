import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  Product,
  ProjectedHotspot,
  ShowroomZone,
  Vec3Tuple,
} from '../../models/marketplace';
import { AssetLoader } from '../../services/asset-loader';
import { buildShowroomArchitecture } from './architecture';
import { createShowroomMaterials, ShowroomMaterials } from './materials';
import { buildProductDisplayRig, ProductDisplayRig } from './product-displays';
import { createProceduralTextureSet, ProceduralTextureSet } from './textures';

export interface ShowroomEngineCallbacks {
  onSelectProduct: (productId: string) => void;
  onHoverProduct: (productId: string | null) => void;
  onHotspotsUpdated: (hotspots: ProjectedHotspot[]) => void;
  onLoadingProgress: (loading: boolean, progress: number, label: string) => void;
  onWebglError: () => void;
}

// Module-scope reusable scratch vectors (zero GC in render loop)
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
  private readonly products: readonly Product[];
  private readonly vendorNameLookup: (vendorId: string) => string;
  private readonly assetLoader: AssetLoader;
  private readonly callbacks: ShowroomEngineCallbacks;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;

  private textures: ProceduralTextureSet | null = null;
  private materials: ShowroomMaterials | null = null;
  private envTexture: THREE.Texture | null = null;
  private archDisposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } | null = null;

  private readonly displayRigs = new Map<string, ProductDisplayRig>();
  private readonly hitProxies: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();

  private isSoftwareGl = false;
  private disposed = false;

  // Frame pacing & on-demand render loop state
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = 0;

  // Smooth exponential camera transition state
  private cameraTransitionActive = false;

  // Pointer interaction state
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastHoverRaycastAt = 0;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private hotspotsEnabled = true;

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    products: readonly Product[],
    vendorNameLookup: (vendorId: string) => string,
    assetLoader: AssetLoader,
    callbacks: ShowroomEngineCallbacks,
  ) {
    this.container = container;
    this.products = products;
    this.vendorNameLookup = vendorNameLookup;
    this.assetLoader = assetLoader;
    this.callbacks = callbacks;
    this.raycaster.layers.set(1);
  }

  init(initialZone: ShowroomZone): boolean {
    const probe = detectSoftwareWebGL();
    if (!probe.supported) {
      this.callbacks.onWebglError();
      return false;
    }
    this.isSoftwareGl = probe.isSoftwareGl;

    this.callbacks.onLoadingProgress(true, 28, 'Crafting travertine & brass surfaces');

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    this.container.innerHTML = '';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Scene & warm daylight atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeae4da);
    scene.fog = new THREE.Fog(0xeae4da, 19, 44);
    this.scene = scene;

    // Mandatory studio environment map via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.envTexture = envTarget.texture;
    scene.environment = this.envTexture;
    scene.environmentIntensity = 0.78;
    pmremGenerator.dispose();

    // Perspective camera
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 75);
    camera.position.set(
      initialZone.cameraPosition.x,
      initialZone.cameraPosition.y,
      initialZone.cameraPosition.z,
    );
    this.camera = camera;

    // OrbitControls with architectural bounds
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(
      initialZone.cameraTarget.x,
      initialZone.cameraTarget.y,
      initialZone.cameraTarget.z,
    );
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 1.8;
    controls.maxDistance = 16.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.panSpeed = 0.75;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.9;
    controls.addEventListener('start', this.onControlsStart);
    controls.addEventListener('change', this.onControlsChange);
    controls.update();
    this.controls = controls;

    // Procedural Textures & PBR Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextureSet(maxAniso);
    this.materials = createShowroomMaterials(this.textures, this.isSoftwareGl);

    this.callbacks.onLoadingProgress(true, 58, 'Assembling architectural colonnade');

    // Studio Lighting Rig (Warm key + cool sky/ground fill + GPU softboxes)
    this.setupLighting(scene);

    // Build Warm Travertine Showroom Architecture
    const arch = buildShowroomArchitecture(this.materials, this.textures, maxAniso);
    scene.add(arch.group);
    this.archDisposables = arch.disposables;

    this.callbacks.onLoadingProgress(true, 82, 'Placing curated vendor displays');

    // Build Interactive Composite Product Displays
    for (const product of this.products) {
      const rig = buildProductDisplayRig(product, this.materials, this.textures);
      scene.add(rig.root);
      this.displayRigs.set(product.id, rig);
      this.hitProxies.push(rig.hitProxy);

      // Optional drop-in GLB lazy loader if product specifies a local modelUrl
      if (product.modelUrl) {
        this.lazyLoadProductGlb(product.id, product.modelUrl);
      }
    }

    // Bind events
    this.bindEvents(renderer.domElement);

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    this.callbacks.onLoadingProgress(false, 100, 'Showroom ready');
    this.lastTickTime = performance.now();
    this.requestRender();
    return true;
  }

  private setupLighting(scene: THREE.Scene): void {
    // Cool sky / warm stone bounce HemisphereLight
    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0xc7b49b, 0.92);
    hemi.position.set(0, 10, 0);
    scene.add(hemi);

    // Warm Sunlight Key Directional Light (tight shadow frustum)
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(6.5, 13.5, 7.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    const d = 12.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    // Cool Rim / Back Fill Directional Light (no shadows)
    const rimLight = new THREE.DirectionalLight(0xdfe8f7, 0.55);
    rimLight.position.set(-8, 7, -9);
    scene.add(rimLight);

    // Subtle warm point accents over Jewelry Vault & Apparel Pavilion
    const jewelryGlow = new THREE.PointLight(0xffe9c7, 2.2, 10, 1.8);
    jewelryGlow.position.set(6.2, 3.8, -0.15);
    scene.add(jewelryGlow);

    const apparelGlow = new THREE.PointLight(0xfff1dd, 1.8, 11, 1.8);
    apparelGlow.position.set(-6.2, 4.1, -0.15);
    scene.add(apparelGlow);

    // Overhead Skylight Studio Softboxes (GPU only)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const skySoftA = new THREE.RectAreaLight(0xfff8ec, 1.8, 6.5, 4.5);
      skySoftA.position.set(-3.2, 7.1, -1.0);
      skySoftA.lookAt(-3.2, 0, -1.0);
      scene.add(skySoftA);

      const skySoftB = new THREE.RectAreaLight(0xfff8ec, 1.8, 6.5, 4.5);
      skySoftB.position.set(3.2, 7.1, -1.0);
      skySoftB.lookAt(3.2, 0, -1.0);
      scene.add(skySoftB);
    }
  }

  private lazyLoadProductGlb(productId: string, modelUrl: string): void {
    this.assetLoader
      .loadGltfModel(modelUrl)
      .then((result) => {
        if (this.disposed) return;
        const rig = this.displayRigs.get(productId);
        if (rig) {
          rig.setGlbModel(result.scene);
          this.requestRender();
        }
      })
      .catch(() => {
        // Keep high-craft procedural model seamlessly if GLB is not present
      });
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
    this.emitProjectedHotspots();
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

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);
  }

  private readonly onControlsStart = (): void => {
    // Immediately yield scripted camera glide when the user takes manual control
    this.cameraTransitionActive = false;
  };

  private readonly onControlsChange = (): void => {
    if (this.controls) {
      // Keep camera target inside the architectural showroom footprint
      this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -8.5, 8.5);
      this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.5, 3.2);
      this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -7.8, 10.5);
    }
    this.requestRender();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycastAt < 45) return;
    this.lastHoverRaycastAt = now;

    const hitId = this.raycastProductAt(event.clientX, event.clientY);
    if (hitId !== this.hoveredId) {
      this.hoveredId = hitId;
      if (this.renderer) {
        this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      }
      this.updatePlinthHighlights();
      this.callbacks.onHoverProduct(hitId);
      this.requestRender();
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const dx = event.clientX - this.pointerDownX;
    const dy = event.clientY - this.pointerDownY;
    if (Math.hypot(dx, dy) > 6) {
      return; // Ignore orbit drag release
    }

    const hitId = this.raycastProductAt(event.clientX, event.clientY);
    if (hitId) {
      this.callbacks.onSelectProduct(hitId);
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
    this.cancelScheduledFrame();
    this.callbacks.onWebglError();
  };

  private readonly onContextRestored = (): void => {
    this.requestRender();
  };

  private raycastProductAt(clientX: number, clientY: number): string | null {
    if (!this.renderer || !this.camera) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData['productId'];
    return typeof id === 'string' ? id : null;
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
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(this.renderFrame);
  }

  private readonly renderFrame = (now: number): void => {
    if (this.disposed || !this.renderer || !this.scene || !this.camera || !this.controls) {
      this.renderBusy = false;
      return;
    }

    this.renderDirty = false;
    const delta = Math.min((now - this.lastTickTime) / 1000, 0.05);
    this.lastTickTime = now;

    let keepAnimating = false;

    // Frame-rate independent exponential camera glide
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

        const posDist = this.camera.position.distanceTo(_targetCamPos);
        const tgtDist = this.controls.target.distanceTo(_targetLookAt);
        if (posDist < 0.02 && tgtDist < 0.02) {
          this.camera.position.copy(_targetCamPos);
          this.controls.target.copy(_targetLookAt);
          this.cameraTransitionActive = false;
        } else {
          keepAnimating = true;
        }
      }
    }

    const controlsMoved = this.controls.update();
    if (controlsMoved && !this.isSoftwareGl) {
      keepAnimating = true;
    }

    this.renderer.render(this.scene, this.camera);
    this.emitProjectedHotspots();

    const finish = () => {
      this.renderBusy = false;
      if (this.renderDirty || keepAnimating) {
        this.requestRender();
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(finish);
    } else {
      finish();
    }
  };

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

  private emitProjectedHotspots(): void {
    if (!this.camera || !this.renderer) return;
    if (!this.hotspotsEnabled) {
      this.callbacks.onHotspotsUpdated([]);
      return;
    }

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const projected: ProjectedHotspot[] = [];
    for (const rig of this.displayRigs.values()) {
      _projVec.copy(rig.hotspotWorldPos);
      const distance = this.camera.position.distanceTo(_projVec);
      _projVec.project(this.camera);

      const inFront = _projVec.z >= -1 && _projVec.z <= 1;
      const sx = ((_projVec.x + 1) / 2) * width;
      const sy = ((-_projVec.y + 1) / 2) * height;
      const insideBounds =
        inFront && sx > 44 && sx < width - 44 && sy > 84 && sy < height - 96;

      projected.push({
        productId: rig.product.id,
        name: rig.product.name,
        vendorName: this.vendorNameLookup(rig.product.vendorId),
        price: rig.product.price,
        zoneId: rig.product.zoneId,
        x: Math.round(sx),
        y: Math.round(sy),
        visible: insideBounds,
        distance,
      });
    }

    this.callbacks.onHotspotsUpdated(projected);
  }

  private cancelScheduledFrame(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  dispose(): void {
    this.disposed = true;
    this.cancelScheduledFrame();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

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

    if (this.archDisposables) {
      for (const g of this.archDisposables.geometries) g.dispose();
      for (const m of this.archDisposables.materials) m.dispose();
      for (const t of this.archDisposables.textures) t.dispose();
      this.archDisposables = null;
    }

    this.materials?.dispose();
    this.materials = null;

    if (this.textures) {
      for (const t of this.textures.all) t.dispose();
      this.textures = null;
    }

    this.envTexture?.dispose();
    this.envTexture = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
  }
}
