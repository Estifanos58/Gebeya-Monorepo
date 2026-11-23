import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  APPAREL_SIZE_CHART,
  AvatarDefinition,
  GarmentSlot,
  ShoeWidth,
  TryOnViewPreset,
  WearableGarment,
} from '../../models/try-on';
import { QualityProfile } from '../../models/marketplace';
import { AssetLoader, ModelInstanceHandle } from '../../services/asset-loader';
import { resolveQualitySettings } from './render-quality';

export interface TryOnEngineTelemetry {
  avatarReady: boolean;
  loadingSlots: number;
  triangles: number;
  drawCalls: number;
  webglContextLost: boolean;
}

export interface TryOnEngineCallbacks {
  onTelemetry?: (telemetry: TryOnEngineTelemetry) => void;
  onAssetError?: (message: string) => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

export interface TryOnPresetPose {
  /** Camera position in world space (turntable stays aligned so preset shows front/back/side cleanly) */
  cameraPos: [number, number, number];
  target: [number, number, number];
  /** Target turntable Y rotation in radians (0 = facing +Z camera) */
  turntableYaw: number;
  /** Optional sole inspection pose lift (lifts right heel smoothly to expose outsole tread) */
  soleInspectionPose: boolean;
}

/**
 * Pure camera & turntable preset table for both Full-Body Try-On and Footwear Inspection.
 * Exported for deterministic unit testing.
 */
export const TRYON_VIEW_PRESETS: Record<TryOnViewPreset, TryOnPresetPose> = {
  front: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  back: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: Math.PI,
    soleInspectionPose: false,
  },
  left: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: Math.PI / 2,
    soleInspectionPose: false,
  },
  right: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: -Math.PI / 2,
    soleInspectionPose: false,
  },
  threeSixty: {
    cameraPos: [0.25, 1.08, 3.1],
    target: [0, 0.94, 0],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeFront: {
    cameraPos: [0.0, 0.24, 0.96],
    target: [0, 0.12, 0.05],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeBack: {
    cameraPos: [0.0, 0.24, 0.96],
    target: [0, 0.12, 0.0],
    turntableYaw: Math.PI,
    soleInspectionPose: false,
  },
  shoeSide: {
    cameraPos: [0.0, 0.22, 0.98],
    target: [0, 0.12, 0.04],
    turntableYaw: -Math.PI / 2,
    soleInspectionPose: false,
  },
  shoeTop: {
    cameraPos: [0.0, 0.88, 0.48],
    target: [0, 0.08, 0.06],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeSole: {
    cameraPos: [0.18, 0.16, 0.82],
    target: [-0.08, 0.14, 0.02],
    turntableYaw: Math.PI * 0.85,
    soleInspectionPose: true,
  },
};

/**
 * Rebinds every SkinnedMesh inside a cloned wearable garment to the live avatar's
 * cloned skeleton matching bones by exact canonical bone name.
 * Returns the number of bound SkinnedMeshes.
 */
export function bindGarmentToAvatarSkeleton(
  garmentRoot: THREE.Object3D,
  avatarSkeleton: THREE.Skeleton,
): number {
  const avatarBonesByName = new Map<string, THREE.Bone>();
  for (const bone of avatarSkeleton.bones) {
    if (bone.name) {
      avatarBonesByName.set(bone.name, bone);
    }
  }

  let boundCount = 0;
  garmentRoot.traverse((node) => {
    const skinned = node as THREE.SkinnedMesh;
    if (!skinned.isSkinnedMesh || !skinned.skeleton) return;

    const mappedBones = skinned.skeleton.bones.map(
      (garmentBone) => avatarBonesByName.get(garmentBone.name) ?? garmentBone,
    );
    const inverses = skinned.skeleton.boneInverses.map((m) => m.clone());
    const oldSkeleton = skinned.skeleton;
    const remapped = new THREE.Skeleton(mappedBones, inverses);

    // Keep exact bindMatrix from the canonical rest pose
    skinned.bind(remapped, skinned.bindMatrix);
    skinned.frustumCulled = false;
    oldSkeleton.dispose();
    boundCount++;
  });

  return boundCount;
}

export interface WornGarmentRenderSpec {
  slot: GarmentSlot;
  garment: WearableGarment;
  tintHex: string;
  size: string;
  shoeWidth?: ShoeWidth;
}

interface MountedGarment {
  garmentId: string;
  handle: ModelInstanceHandle;
  tintHex: string;
  size: string;
  shoeWidth?: ShoeWidth;
}

/**
 * Interactive 3D Virtual Fashion Studio Engine.
 * Renders a rigged human avatar standing on a honed limestone runway turntable
 * with real-time garment & footwear skeletal binding, unified turntable rotation,
 * smooth camera presets, Footwear Sole Inspection pose, and full GPU disposal.
 */
export class TryOnStudioEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly studioGroup = new THREE.Group();
  /**
   * Unified fashion turntable: holds BOTH the avatar AND all bound wearable garments
   * so manual or automatic 360° rotation turns the entire dressed model together.
   */
  readonly turntableGroup = new THREE.Group();

  private readonly clock = new THREE.Clock();
  private rafId: number | null = null;
  private isDisposed = false;
  private isTabHidden = false;
  private isInViewport = true;
  private contextLost = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  private qualityProfile: QualityProfile;
  private autoRotate = true;
  private soleInspectionActive = false;
  private solePoseBlend = 0;

  // Avatar state & race-condition protection
  private activeAvatarDef: AvatarDefinition | null = null;
  private avatarHandle: ModelInstanceHandle | null = null;
  private avatarSkeleton: THREE.Skeleton | null = null;
  private avatarMixer: THREE.AnimationMixer | null = null;
  private avatarLoadToken = 0;
  private avatarAbortController: AbortController | null = null;

  // Mounted garments per slot + per-slot race-condition protection
  private readonly mountedGarments = new Map<GarmentSlot, MountedGarment>();
  private readonly desiredSpecs = new Map<GarmentSlot, WornGarmentRenderSpec>();
  private readonly slotLoadTokens = new Map<GarmentSlot, number>();
  private readonly slotAbortControllers = new Map<GarmentSlot, AbortController>();
  private pendingSlotLoads = 0;

  // Smooth camera & turntable transition state
  private transitionActive = false;
  private readonly targetCamPos = new THREE.Vector3(0, 1.05, 3.05);
  private readonly targetLookAt = new THREE.Vector3(0, 0.94, 0);
  private targetTurntableYaw: number | null = null;
  private userDragging = false;
  private lastTelemetryAt = 0;

  // Event handler references for clean teardown
  private readonly onVisibilityChangeBound: () => void;
  private readonly onContextLostBound: (ev: Event) => void;
  private readonly onContextRestoredBound: () => void;

  private readonly isSoftwareGl: boolean;

  constructor(
    private readonly container: HTMLElement,
    private readonly assetLoader: AssetLoader,
    qualityProfile: QualityProfile,
    private readonly callbacks: TryOnEngineCallbacks = {},
    isSoftwareGl = false,
  ) {
    this.qualityProfile = qualityProfile;
    this.isSoftwareGl = isSoftwareGl;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    const settings = resolveQualitySettings(
      qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3eee6);
    this.scene.fog = new THREE.Fog(0xf3eee6, 8.5, 19);

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.08, 40);
    this.camera.position.set(0, 1.05, 3.05);

    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.enableAntialias,
      powerPreference: qualityProfile === 'lite' ? 'low-power' : 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(settings.dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 3-point warm architectural fashion studio lighting
    const hemi = new THREE.HemisphereLight(0xfff9f0, 0xd8cec0, 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff5e6, 1.65);
    this.keyLight.position.set(2.4, 4.4, 3.1);
    this.keyLight.castShadow = settings.shadowsEnabled;
    this.keyLight.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 12;
    this.keyLight.shadow.camera.left = -1.6;
    this.keyLight.shadow.camera.right = 1.6;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -0.4;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef2f7, 0.58);
    fillLight.position.set(-2.8, 2.2, 1.6);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffeed4, 0.72);
    rimLight.position.set(0.4, 2.6, -2.8);
    this.scene.add(rimLight);

    this.buildStudioStage();
    this.scene.add(this.studioGroup);
    this.turntableGroup.name = 'GebeyaRunwayTurntable';
    this.scene.add(this.turntableGroup);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.94, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.58;
    this.controls.maxDistance = 5.4;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;
    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.transitionActive = false;
      this.targetTurntableYaw = null;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });
    this.controls.update();

    this.onVisibilityChangeBound = () => {
      this.isTabHidden = document.hidden;
      if (!this.isTabHidden) {
        this.clock.getDelta();
        this.ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    this.onContextLostBound = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.emitTelemetry(true);
      this.callbacks.onWebGLContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.emitTelemetry(true);
      this.callbacks.onWebGLContextRestored?.();
      this.ensureLoop();
    };
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isInViewport = entry ? entry.isIntersecting : true;
          if (this.isInViewport) {
            this.clock.getDelta();
            this.ensureLoop();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(container);
    }

    this.ensureLoop();
  }

  private buildStudioStage(): void {
    // Seamless architectural studio floor
    const floorGeo = new THREE.CircleGeometry(7.5, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xefe9df,
      roughness: 0.88,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.045;
    floor.receiveShadow = true;
    this.studioGroup.add(floor);

    // Honed travertine runway turntable plinth (top sits at y = 0 where avatar feet rest)
    const plinthGeo = new THREE.CylinderGeometry(0.82, 0.88, 0.045, 56);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.62,
      metalness: 0.04,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.0225;
    plinth.receiveShadow = true;
    this.studioGroup.add(plinth);

    // Subtle champagne brass trim ring
    const ringGeo = new THREE.TorusGeometry(0.825, 0.006, 12, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xb99655,
      roughness: 0.3,
      metalness: 0.82,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.002;
    this.studioGroup.add(ring);

    // Subtle curved cyclorama studio wall behind the model
    const cycGeo = new THREE.CylinderGeometry(5.6, 5.6, 5.0, 40, 1, true, Math.PI * 0.68, Math.PI * 0.64);
    const cycMat = new THREE.MeshStandardMaterial({
      color: 0xede6da,
      roughness: 0.94,
      metalness: 0,
      side: THREE.BackSide,
    });
    const cyc = new THREE.Mesh(cycGeo, cycMat);
    cyc.position.set(0, 2.45, 0);
    this.studioGroup.add(cyc);
  }

  /**
   * Loads and mounts a canonical `gebeya-humanoid-v1` avatar on the runway turntable,
   * automatically rebinding all currently worn garments to the newly loaded avatar's skeleton.
   */
  async setAvatar(avatar: AvatarDefinition): Promise<void> {
    if (this.isDisposed) return;
    if (this.activeAvatarDef?.id === avatar.id && this.avatarHandle) return;

    this.activeAvatarDef = avatar;
    const token = ++this.avatarLoadToken;
    this.avatarAbortController?.abort();
    const controller = new AbortController();
    this.avatarAbortController = controller;

    const useLod =
      resolveQualitySettings(
        this.qualityProfile,
        this.isSoftwareGl,
        window.devicePixelRatio || 1,
        window.innerWidth < 768,
      ).preferLodModels;
    const url = useLod && avatar.lodModelUrl ? avatar.lodModelUrl : avatar.modelUrl;

    try {
      const handle = await this.assetLoader.acquireModel(url, {
        preserveRigSpace: true,
        signal: controller.signal,
        renderer: this.renderer,
        isLod: useLod,
      });

      if (this.isDisposed || token !== this.avatarLoadToken) {
        handle.release();
        return;
      }

      // Release previous avatar handle cleanly
      if (this.avatarHandle) {
        this.turntableGroup.remove(this.avatarHandle.scene);
        this.avatarHandle.release();
        this.avatarHandle = null;
      }
      if (this.avatarMixer) {
        this.avatarMixer.stopAllAction();
        this.avatarMixer = null;
      }

      this.avatarHandle = handle;
      handle.scene.scale.setScalar(avatar.defaultScale);
      handle.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      this.turntableGroup.add(handle.scene);

      // Extract primary live skeleton from the cloned avatar
      this.avatarSkeleton = handle.skeletons[0] ?? null;

      // Start gentle runway idle breathing animation clip
      if (handle.animations.length > 0) {
        this.avatarMixer = new THREE.AnimationMixer(handle.scene);
        const idleClip =
          handle.animations.find((c) => c.name === 'idle_runway') ??
          handle.animations[0];
        const action = this.avatarMixer.clipAction(idleClip);
        action.play();
      }

      // Rebind every already-mounted garment onto the new avatar's skeleton & scale
      for (const [slot, mounted] of this.mountedGarments.entries()) {
        mounted.handle.scene.scale.setScalar(avatar.defaultScale);
        if (this.avatarSkeleton) {
          bindGarmentToAvatarSkeleton(mounted.handle.scene, this.avatarSkeleton);
        }
        const spec = this.desiredSpecs.get(slot);
        if (spec) {
          this.applyGarmentStyling(mounted.handle, spec);
        }
      }

      this.emitTelemetry(true);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (token === this.avatarLoadToken && !this.isDisposed) {
        this.callbacks.onAssetError?.(
          `Could not load avatar model ${avatar.name}.`,
        );
      }
    }
  }

  /**
   * Synchronizes the complete set of worn garments on the avatar.
   * Reuses already-mounted garments when only color/size changed; loads new GLBs with
   * per-slot request tokens & AbortController cancellation when garments are swapped.
   */
  syncOutfit(specs: readonly WornGarmentRenderSpec[]): void {
    if (this.isDisposed) return;

    const nextSlots = new Set<GarmentSlot>();
    for (const spec of specs) {
      nextSlots.add(spec.slot);
      this.desiredSpecs.set(spec.slot, spec);
    }

    // Remove slots no longer worn and abort any in-flight downloads for removed slots
    for (const slot of Array.from(this.desiredSpecs.keys())) {
      if (!nextSlots.has(slot)) {
        this.desiredSpecs.delete(slot);
        this.slotLoadTokens.set(slot, (this.slotLoadTokens.get(slot) ?? 0) + 1);
        this.slotAbortControllers.get(slot)?.abort();
        this.slotAbortControllers.delete(slot);
        this.unmountSlot(slot);
      }
    }

    // Mount or update each active slot
    for (const spec of specs) {
      const existing = this.mountedGarments.get(spec.slot);
      if (existing && existing.garmentId === spec.garment.id) {
        existing.tintHex = spec.tintHex;
        existing.size = spec.size;
        existing.shoeWidth = spec.shoeWidth;
        this.applyGarmentStyling(existing.handle, spec);
      } else {
        void this.loadGarmentForSlot(spec);
      }
    }
  }

  private async loadGarmentForSlot(spec: WornGarmentRenderSpec): Promise<void> {
    const slot = spec.slot;
    const token = (this.slotLoadTokens.get(slot) ?? 0) + 1;
    this.slotLoadTokens.set(slot, token);
    this.slotAbortControllers.get(slot)?.abort();
    const controller = new AbortController();
    this.slotAbortControllers.set(slot, controller);

    const useLod =
      resolveQualitySettings(
        this.qualityProfile,
        this.isSoftwareGl,
        window.devicePixelRatio || 1,
        window.innerWidth < 768,
      ).preferLodModels;
    const url =
      useLod && spec.garment.lodWearableModelUrl
        ? spec.garment.lodWearableModelUrl
        : spec.garment.wearableModelUrl;

    this.pendingSlotLoads++;
    this.emitTelemetry(true);

    try {
      const handle = await this.assetLoader.acquireModel(url, {
        preserveRigSpace: true,
        signal: controller.signal,
        renderer: this.renderer,
        isLod: useLod,
      });

      if (this.isDisposed || this.slotLoadTokens.get(slot) !== token) {
        handle.release();
        return;
      }

      // Unmount previous garment in this slot
      this.unmountSlot(slot);

      const scale = this.activeAvatarDef?.defaultScale ?? 1.0;
      handle.scene.scale.setScalar(scale);
      handle.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      // Bind garment SkinnedMesh bones directly onto the live avatar skeleton
      if (this.avatarSkeleton) {
        bindGarmentToAvatarSkeleton(handle.scene, this.avatarSkeleton);
      }

      this.applyGarmentStyling(handle, spec);
      this.turntableGroup.add(handle.scene);

      this.mountedGarments.set(slot, {
        garmentId: spec.garment.id,
        handle,
        tintHex: spec.tintHex,
        size: spec.size,
        shoeWidth: spec.shoeWidth,
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError' && !this.isDisposed) {
        this.callbacks.onAssetError?.(
          `Could not load wearable asset for ${spec.garment.name}.`,
        );
      }
    } finally {
      this.pendingSlotLoads = Math.max(0, this.pendingSlotLoads - 1);
      if (this.slotAbortControllers.get(slot) === controller) {
        this.slotAbortControllers.delete(slot);
      }
      this.emitTelemetry(true);
    }
  }

  private unmountSlot(slot: GarmentSlot): void {
    const mounted = this.mountedGarments.get(slot);
    if (!mounted) return;
    this.turntableGroup.remove(mounted.handle.scene);
    mounted.handle.release();
    this.mountedGarments.delete(slot);
  }

  private applyGarmentStyling(
    handle: ModelInstanceHandle,
    spec: WornGarmentRenderSpec,
  ): void {
    // 1. Apply variant color to primary_tint materials
    const color = new THREE.Color(spec.tintHex);
    for (const mat of handle.tintMaterials) {
      mat.color.copy(color);
      mat.needsUpdate = true;
    }

    // 2. Apply apparel size_ease morph target or footwear width ease
    let ease = 0.25;
    if (spec.slot === 'footwear') {
      ease = spec.shoeWidth === 'wide' ? 0.85 : spec.shoeWidth === 'narrow' ? 0.0 : 0.35;
    } else {
      const sizeRow = APPAREL_SIZE_CHART.find((row) => row.size === spec.size);
      ease = sizeRow ? sizeRow.fitEase : 0.25;
    }

    handle.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
        const idx = mesh.morphTargetDictionary?.['size_ease'] ?? 0;
        if (idx >= 0 && idx < mesh.morphTargetInfluences.length) {
          mesh.morphTargetInfluences[idx] = ease;
        }
      }
    });
  }

  setViewPreset(preset: TryOnViewPreset): void {
    const pose = TRYON_VIEW_PRESETS[preset];
    this.targetCamPos.set(...pose.cameraPos);
    this.targetLookAt.set(...pose.target);
    this.targetTurntableYaw = pose.turntableYaw;
    this.soleInspectionActive = pose.soleInspectionPose;
    this.transitionActive = true;
    if (preset === 'threeSixty') {
      this.autoRotate = true;
      this.targetTurntableYaw = null;
    } else if (preset === 'shoeSole') {
      this.autoRotate = false;
    }
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    if (enabled) {
      this.targetTurntableYaw = null;
    }
  }

  zoomBy(scaleFactor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextDist = THREE.MathUtils.clamp(
      offset.length() * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    offset.setLength(nextDist);
    this.targetCamPos.copy(this.controls.target).add(offset);
    this.targetLookAt.copy(this.controls.target);
    this.transitionActive = true;
  }

  resetView(footwearFocus = false): void {
    this.setViewPreset(footwearFocus ? 'shoeFront' : 'front');
  }

  setQualityProfile(profile: QualityProfile): void {
    if (this.qualityProfile === profile) return;
    this.qualityProfile = profile;
    const settings = resolveQualitySettings(
      profile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );
    this.renderer.setPixelRatio(settings.dpr);
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.keyLight.castShadow = settings.shadowsEnabled;
    this.handleResize();

    // Reload avatar & wearables at matching LOD tier when toggling Lite vs Balanced/High
    if (this.activeAvatarDef) {
      const def = this.activeAvatarDef;
      this.activeAvatarDef = null;
      void this.setAvatar(def);
    }
    for (const spec of this.desiredSpecs.values()) {
      void this.loadGarmentForSlot(spec);
    }
  }

  handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 360);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private ensureLoop(): void {
    if (this.isDisposed || this.rafId !== null) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (): void => {
    this.rafId = null;
    if (this.isDisposed) return;
    if (this.isTabHidden || !this.isInViewport || this.contextLost) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);

    // 1. Update skeletal idle animation
    if (this.avatarMixer) {
      this.avatarMixer.update(dt);
    }

    // 2. Smoothly blend Footwear Sole Inspection pose on RightLowerLeg + RightFoot
    const soleTarget = this.soleInspectionActive ? 1 : 0;
    this.solePoseBlend = THREE.MathUtils.lerp(
      this.solePoseBlend,
      soleTarget,
      1 - Math.exp(-7 * dt),
    );
    if (this.avatarSkeleton && this.solePoseBlend > 0.002) {
      const rightLower = this.avatarSkeleton.bones.find(
        (b) => b.name === 'RightLowerLeg',
      );
      const rightFoot = this.avatarSkeleton.bones.find((b) => b.name === 'RightFoot');
      if (rightLower) {
        rightLower.rotation.x = 0.72 * this.solePoseBlend;
      }
      if (rightFoot) {
        rightFoot.rotation.x = 0.35 * this.solePoseBlend;
      }
    } else if (this.avatarSkeleton) {
      const rightLower = this.avatarSkeleton.bones.find(
        (b) => b.name === 'RightLowerLeg',
      );
      const rightFoot = this.avatarSkeleton.bones.find((b) => b.name === 'RightFoot');
      if (rightLower) rightLower.rotation.x = 0;
      if (rightFoot) rightFoot.rotation.x = 0;
    }

    // 3. Unified turntable rotation (avatar + all worn garments rotate together as one unit)
    if (this.targetTurntableYaw !== null && !this.userDragging) {
      const diff =
        Math.atan2(
          Math.sin(this.targetTurntableYaw - this.turntableGroup.rotation.y),
          Math.cos(this.targetTurntableYaw - this.turntableGroup.rotation.y),
        );
      this.turntableGroup.rotation.y += diff * (1 - Math.exp(-8 * dt));
      if (Math.abs(diff) < 0.005) {
        this.turntableGroup.rotation.y = this.targetTurntableYaw;
        this.targetTurntableYaw = null;
      }
    } else if (this.autoRotate && !this.userDragging && !this.soleInspectionActive) {
      this.turntableGroup.rotation.y += dt * 0.38;
    }

    // 4. Smooth camera transition
    if (this.transitionActive && !this.userDragging) {
      const alpha = 1 - Math.exp(-7.5 * dt);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.008 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.008
      ) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookAt);
        this.transitionActive = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.emitTelemetry(false);

    this.rafId = requestAnimationFrame(this.tick);
  };

  private emitTelemetry(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryAt < 900) return;
    this.lastTelemetryAt = now;
    this.callbacks.onTelemetry?.({
      avatarReady: this.avatarHandle !== null,
      loadingSlots: this.pendingSlotLoads,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      webglContextLost: this.contextLost,
    });
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.avatarAbortController?.abort();
    this.avatarAbortController = null;
    for (const ctrl of this.slotAbortControllers.values()) {
      ctrl.abort();
    }
    this.slotAbortControllers.clear();

    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.avatarMixer) {
      this.avatarMixer.stopAllAction();
      this.avatarMixer = null;
    }

    for (const slot of Array.from(this.mountedGarments.keys())) {
      this.unmountSlot(slot);
    }

    if (this.avatarHandle) {
      this.turntableGroup.remove(this.avatarHandle.scene);
      this.avatarHandle.release();
      this.avatarHandle = null;
    }

    this.studioGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });

    this.envRT.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
