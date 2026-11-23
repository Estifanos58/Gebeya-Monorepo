import * as THREE from 'three';
import { Product, ShowroomDisplaySlot } from '../../models/marketplace';
import { ModelInstanceHandle } from '../../services/asset-loader';
import { applyPhotorealisticVariantTint, ShowroomMaterials } from './materials';
import { ProceduralTextureSet } from './textures';

export interface ProductDisplayRig {
  product: Product;
  slot: ShowroomDisplaySlot;
  root: THREE.Group;
  modelAnchor: THREE.Group;
  proceduralGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  highlightRing: THREE.Mesh;
  highlightMaterial: THREE.MeshStandardMaterial;
  tintableMaterials: THREE.MeshStandardMaterial[];
  hotspotWorldPos: THREE.Vector3;
  baseY: number;
  setGlbModel: (handle: ModelInstanceHandle) => void;
  setTintHex: (hex: string) => void;
  hasGlbLoaded: () => boolean;
  getLoadedGlbUrl: () => string | null;
  dispose: () => void;
}

export function buildProductDisplayRig(
  product: Product,
  slot: ShowroomDisplaySlot,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  accentHex = '#C9A259',
): ProductDisplayRig {
  const root = new THREE.Group();
  root.name = `Display_${product.slug}`;
  root.position.set(slot.position.x, slot.position.y, slot.position.z);
  root.rotation.y = slot.rotationY;

  const localGeometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const tintableMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  const highlightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      metalness: 0.86,
      roughness: 0.25,
    }),
  );

  let plinthTopY = 0.86;
  let plinthRadius = 0.56;
  let hitHeight = 1.85;
  let hitRadius = 0.68;

  const isMannequin =
    product.proceduralType === 'overcoat-mannequin' ||
    product.proceduralType === 'blazer-mannequin';
  const isJewelry =
    product.proceduralType === 'sculpted-cuff' ||
    product.proceduralType === 'onyx-signet' ||
    product.proceduralType === 'atelier-timepiece';

  if (isMannequin) {
    plinthTopY = 0.24;
    plinthRadius = 0.68;
    hitHeight = 2.18;
    hitRadius = 0.72;

    const baseDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.66, 0.7, 0.22, 36)),
      materials.plinthTravertine,
    );
    baseDisc.position.y = 0.11;
    baseDisc.castShadow = true;
    baseDisc.receiveShadow = true;
    root.add(baseDisc);
  } else if (isJewelry || slot.plinthStyle === 'vitrine') {
    plinthTopY = 1.04;
    plinthRadius = 0.46;
    hitHeight = 1.82;
    hitRadius = 0.58;

    const column = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 1.02, 32)),
      materials.plinthTravertine,
    );
    column.position.y = 0.51;
    column.castShadow = true;
    column.receiveShadow = true;
    root.add(column);

    const deck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.04, 32)),
      materials.velvetObsidian,
    );
    deck.position.y = 1.03;
    root.add(deck);
  } else {
    plinthTopY = 0.86;
    plinthRadius = 0.58;
    hitHeight = 1.68;
    hitRadius = 0.68;

    const monolith = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.96, 0.84, 0.76)),
      materials.plinthTravertine,
    );
    monolith.position.y = 0.42;
    monolith.castShadow = true;
    monolith.receiveShadow = true;
    root.add(monolith);

    const brassReveal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.98, 0.03, 0.78)),
      materials.brushedBrass,
    );
    brassReveal.position.y = 0.845;
    root.add(brassReveal);
  }

  // Contact shadow beneath plinth
  const shadowGeo = trackGeo(
    new THREE.PlaneGeometry(plinthRadius * 3.1, plinthRadius * 3.1),
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  root.add(shadowPlane);

  // Interactive highlight ring at floor perimeter
  const ringGeo = trackGeo(
    new THREE.TorusGeometry(plinthRadius + 0.08, 0.018, 12, 48),
  );
  const highlightRing = new THREE.Mesh(ringGeo, highlightMaterial);
  highlightRing.rotation.x = Math.PI / 2;
  highlightRing.position.y = 0.025;
  root.add(highlightRing);

  const modelAnchor = new THREE.Group();
  modelAnchor.position.y = plinthTopY;
  root.add(modelAnchor);

  const proceduralGroup = new THREE.Group();
  modelAnchor.add(proceduralGroup);

  const initialHex = product.variants[0]?.threeTintHex ?? '#EAE3D4';

  switch (product.proceduralType) {
    case 'overcoat-mannequin':
      buildMannequinGarment(
        proceduralGroup,
        'overcoat',
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'blazer-mannequin':
      buildMannequinGarment(
        proceduralGroup,
        'blazer',
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'structured-tote':
      buildStructuredTote(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'travel-weekender':
      buildTravelWeekender(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'chelsea-boot':
      buildChelseaBoots(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'lowtop-sneaker':
      buildCourtSneakers(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'sculpted-cuff':
      buildSculptedCuffVitrine(
        proceduralGroup,
        initialHex,
        materials,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'onyx-signet':
      buildSignetRingVitrine(
        proceduralGroup,
        initialHex,
        materials,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'ceramic-vessel':
      buildCeramicVessel(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
    case 'atelier-timepiece':
      buildAtelierTimepieceVitrine(
        proceduralGroup,
        initialHex,
        materials,
        textures,
        trackGeo,
        trackMat,
        tintableMaterials,
      );
      break;
  }

  // Dedicated Layer-1 invisible hit proxy for fast raycasting
  const hitProxyGeo = trackGeo(
    new THREE.CylinderGeometry(hitRadius, hitRadius, hitHeight, 12),
  );
  const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.position.y = hitHeight / 2;
  hitProxy.layers.set(1);
  hitProxy.userData['productId'] = product.id;
  root.add(hitProxy);

  const hotspotWorldPos = new THREE.Vector3(
    slot.position.x,
    slot.position.y + (isMannequin ? 2.34 : slot.hotspotOffsetY),
    slot.position.z,
  );

  let loadedGlbHandle: ModelInstanceHandle | null = null;
  let currentTintHex = initialHex;

  const applyTintToHandle = (handle: ModelInstanceHandle, hex: string): void => {
    const isDefaultVariant = hex.toLowerCase() === initialHex.toLowerCase();
    applyPhotorealisticVariantTint(handle.tintMaterials, hex, isDefaultVariant);
  };

  return {
    product,
    slot,
    root,
    modelAnchor,
    proceduralGroup,
    hitProxy,
    highlightRing,
    highlightMaterial,
    tintableMaterials,
    hotspotWorldPos,
    baseY: plinthTopY,
    setGlbModel: (handle: ModelInstanceHandle) => {
      if (loadedGlbHandle) {
        modelAnchor.remove(loadedGlbHandle.scene);
        loadedGlbHandle.release();
      }
      proceduralGroup.visible = false;
      loadedGlbHandle = handle;
      applyTintToHandle(handle, currentTintHex);
      modelAnchor.add(handle.scene);
    },
    setTintHex: (hex: string) => {
      currentTintHex = hex;
      for (const mat of tintableMaterials) {
        mat.color.set(hex);
      }
      if (loadedGlbHandle) {
        applyTintToHandle(loadedGlbHandle, hex);
      }
    },
    hasGlbLoaded: () => loadedGlbHandle !== null,
    getLoadedGlbUrl: () => loadedGlbHandle?.sourceUrl ?? null,
    dispose: () => {
      if (loadedGlbHandle) {
        modelAnchor.remove(loadedGlbHandle.scene);
        loadedGlbHandle.release();
        loadedGlbHandle = null;
      }
      for (const g of localGeometries) g.dispose();
      for (const m of localMaterials) m.dispose();
      localGeometries.length = 0;
      localMaterials.length = 0;
      tintableMaterials.length = 0;
    },
  };
}

function buildMannequinGarment(
  parent: THREE.Group,
  style: 'overcoat' | 'blazer',
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 1.12, 16)),
    materials.brushedBrass,
  );
  pole.position.y = 0.56;
  pole.castShadow = true;
  parent.add(pole);

  const flange = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.04, 24)),
    materials.brushedBrass,
  );
  flange.position.y = 0.02;
  parent.add(flange);

  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.21, 0.14),
    new THREE.Vector2(0.17, 0.34),
    new THREE.Vector2(0.23, 0.56),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.075, 0.79),
    new THREE.Vector2(0.068, 0.88),
    new THREE.Vector2(0.0, 0.89),
  ];
  const torso = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(torsoPts, 28)),
    materials.linenMannequin,
  );
  torso.position.y = 0.88;
  torso.scale.set(1.06, 1, 0.78);
  torso.castShadow = true;
  torso.receiveShadow = true;
  parent.add(torso);

  const finial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.052, 20, 16)),
    materials.warmOak,
  );
  finial.position.y = 1.81;
  finial.scale.set(1, 1.25, 1);
  parent.add(finial);

  const collarRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.068, 0.012, 10, 24)),
    materials.brushedBrass,
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 1.74;
  parent.add(collarRing);

  const fabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.fabricBump,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.35,
    }),
  );
  tintable.push(fabricMat);

  const garmentPts =
    style === 'overcoat'
      ? [
          new THREE.Vector2(0.28, 0.0),
          new THREE.Vector2(0.24, 0.36),
          new THREE.Vector2(0.195, 0.68),
          new THREE.Vector2(0.255, 0.94),
          new THREE.Vector2(0.235, 1.08),
          new THREE.Vector2(0.11, 1.15),
        ]
      : [
          new THREE.Vector2(0.225, 0.0),
          new THREE.Vector2(0.185, 0.28),
          new THREE.Vector2(0.25, 0.56),
          new THREE.Vector2(0.23, 0.72),
          new THREE.Vector2(0.11, 0.78),
        ];

  const coatMesh = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(garmentPts, 32)),
    fabricMat,
  );
  coatMesh.position.y = style === 'overcoat' ? 0.52 : 0.89;
  coatMesh.scale.set(1.12, 1, 0.84);
  coatMesh.castShadow = true;
  coatMesh.receiveShadow = true;
  parent.add(coatMesh);

  const sleeveGeo = trackGeo(
    new THREE.CylinderGeometry(0.068, 0.056, style === 'overcoat' ? 0.68 : 0.62, 16),
  );
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(sleeveGeo, fabricMat);
    sleeve.position.set(side * 0.28, 1.24, -0.01);
    sleeve.rotation.z = side * 0.14;
    sleeve.castShadow = true;
    parent.add(sleeve);
  }

  const lapelGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.34, 0.03));
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(lapelGeo, fabricMat);
    lapel.position.set(side * 0.075, 1.48, 0.195);
    lapel.rotation.z = side * -0.24;
    lapel.rotation.y = side * 0.18;
    parent.add(lapel);
  }

  if (style === 'overcoat') {
    const hemTrim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.295, 0.014, 10, 40)),
      materials.brushedBrass,
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.12, 0.84, 1);
    hemTrim.position.y = 0.55;
    parent.add(hemTrim);

    const waistBelt = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.205, 0.022, 10, 36)),
      fabricMat,
    );
    waistBelt.rotation.x = Math.PI / 2;
    waistBelt.scale.set(1.12, 0.84, 1);
    waistBelt.position.y = 1.18;
    parent.add(waistBelt);
  } else {
    const buttonGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 14));
    for (let row = 0; row < 3; row++) {
      for (const side of [-1, 1]) {
        const btn = new THREE.Mesh(buttonGeo, materials.brushedBrass);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(side * 0.068, 1.24 - row * 0.1, 0.215);
        parent.add(btn);
      }
    }
  }
}

function buildStructuredTote(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.leatherBump,
      bumpScale: 0.016,
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.65,
    }),
  );
  tintable.push(leatherMat);

  const shape = new THREE.Shape();
  shape.moveTo(-0.24, 0);
  shape.lineTo(0.24, 0);
  shape.lineTo(0.28, 0.38);
  shape.lineTo(-0.28, 0.38);
  shape.closePath();

  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3,
    }),
  );
  bodyGeo.translate(0, 0.025, -0.08);
  const body = new THREE.Mesh(bodyGeo, leatherMat);
  body.castShadow = true;
  body.receiveShadow = true;
  parent.add(body);

  const collar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, 0.045, 0.195)),
    leatherMat,
  );
  collar.position.y = 0.39;
  collar.castShadow = true;
  parent.add(collar);

  for (const zOff of [-0.075, 0.075]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0.38, zOff),
      new THREE.Vector3(-0.11, 0.56, zOff),
      new THREE.Vector3(0, 0.62, zOff),
      new THREE.Vector3(0.11, 0.56, zOff),
      new THREE.Vector3(0.12, 0.38, zOff),
    ]);
    const handle = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 24, 0.014, 10, false)),
      leatherMat,
    );
    handle.castShadow = true;
    parent.add(handle);
  }

  const claspPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.095, 0.058, 0.018)),
    materials.brushedBrass,
  );
  claspPlate.position.set(0, 0.31, 0.105);
  parent.add(claspPlate);

  const turnKnob = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.016, 0.026)),
    materials.brushedBrass,
  );
  turnKnob.position.set(0, 0.31, 0.118);
  parent.add(turnKnob);

  const footGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 12));
  for (const fx of [-0.19, 0.19]) {
    for (const fz of [-0.06, 0.06]) {
      const foot = new THREE.Mesh(footGeo, materials.brushedBrass);
      foot.position.set(fx, 0.01, fz);
      parent.add(foot);
    }
  }
}

function buildTravelWeekender(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.leatherBump,
      bumpScale: 0.018,
      roughness: 0.42,
      metalness: 0.05,
      envMapIntensity: 0.65,
    }),
  );
  tintable.push(leatherMat);

  const mainBody = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.175, 0.38, 12, 24)),
    leatherMat,
  );
  mainBody.rotation.z = Math.PI / 2;
  mainBody.scale.set(1.0, 1.0, 0.88);
  mainBody.position.y = 0.195;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  parent.add(mainBody);

  const basePad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.64, 0.036, 0.27)),
    materials.darkBasalt,
  );
  basePad.position.y = 0.022;
  basePad.castShadow = true;
  parent.add(basePad);

  const strapGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.014, 8, 32));
  const buckleGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.044, 0.022));
  for (const sx of [-0.15, 0.15]) {
    const strap = new THREE.Mesh(strapGeo, leatherMat);
    strap.rotation.y = Math.PI / 2;
    strap.scale.set(0.89, 1.02, 1);
    strap.position.set(sx, 0.195, 0);
    parent.add(strap);

    const buckle = new THREE.Mesh(buckleGeo, materials.brushedBrass);
    buckle.position.set(sx, 0.22, 0.165);
    parent.add(buckle);
  }

  for (const zOff of [-0.07, 0.07]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.34, zOff),
      new THREE.Vector3(-0.11, 0.48, zOff),
      new THREE.Vector3(0, 0.52, zOff),
      new THREE.Vector3(0.11, 0.48, zOff),
      new THREE.Vector3(0.14, 0.34, zOff),
    ]);
    const handle = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 22, 0.015, 10, false)),
      leatherMat,
    );
    handle.castShadow = true;
    parent.add(handle);
  }

  const zipRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.014, 0.022)),
    materials.brushedBrass,
  );
  zipRail.position.y = 0.372;
  parent.add(zipRail);

  const dRingGeo = trackGeo(new THREE.TorusGeometry(0.026, 0.006, 8, 18));
  for (const dx of [-0.36, 0.36]) {
    const ring = new THREE.Mesh(dRingGeo, materials.brushedBrass);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(dx, 0.22, 0);
    parent.add(ring);
  }
}

function buildSingleChelseaBoot(
  leatherMat: THREE.MeshStandardMaterial,
  materials: ShowroomMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const boot = new THREE.Group();

  const heel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, 0.042, 0.092)),
    materials.warmOak,
  );
  heel.position.set(0, 0.021, -0.09);
  heel.castShadow = true;
  boot.add(heel);

  const sole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.098, 0.018, 0.29)),
    materials.darkBasalt,
  );
  sole.position.set(0, 0.046, 0.005);
  sole.castShadow = true;
  boot.add(sole);

  const vamp = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.048, 0.14, 10, 16)),
    leatherMat,
  );
  vamp.rotation.x = Math.PI / 2;
  vamp.scale.set(1.0, 1.0, 0.78);
  vamp.position.set(0, 0.092, 0.045);
  vamp.castShadow = true;
  boot.add(vamp);

  const shaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.052, 0.21, 20)),
    leatherMat,
  );
  shaft.position.set(0, 0.19, -0.06);
  shaft.rotation.x = -0.08;
  shaft.castShadow = true;
  boot.add(shaft);

  const goreGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.13, 0.055));
  for (const side of [-1, 1]) {
    const gore = new THREE.Mesh(goreGeo, materials.darkBasalt);
    gore.position.set(side * 0.051, 0.2, -0.058);
    boot.add(gore);
  }

  const pullTab = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.016, 0.004, 6, 12, Math.PI)),
    leatherMat,
  );
  pullTab.rotation.y = Math.PI / 2;
  pullTab.position.set(0, 0.295, -0.115);
  boot.add(pullTab);

  return boot;
}

function buildChelseaBoots(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.leatherBump,
      bumpScale: 0.01,
      roughness: 0.3,
      metalness: 0.06,
      envMapIntensity: 0.85,
    }),
  );
  tintable.push(leatherMat);

  const stepBlock = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.36)),
    materials.wallTravertine,
  );
  stepBlock.position.set(0.15, 0.045, -0.04);
  stepBlock.castShadow = true;
  stepBlock.receiveShadow = true;
  parent.add(stepBlock);

  const leftBoot = buildSingleChelseaBoot(leatherMat, materials, trackGeo);
  leftBoot.position.set(-0.14, 0, 0.06);
  leftBoot.rotation.y = 0.22;
  parent.add(leftBoot);

  const rightBoot = buildSingleChelseaBoot(leatherMat, materials, trackGeo);
  rightBoot.position.set(0.15, 0.09, -0.03);
  rightBoot.rotation.y = -0.34;
  parent.add(rightBoot);
}

function buildSingleSneaker(
  upperMat: THREE.MeshStandardMaterial,
  soleMat: THREE.MeshStandardMaterial,
  materials: ShowroomMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const shoe = new THREE.Group();

  const sole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.104, 0.032, 0.285)),
    soleMat,
  );
  sole.position.set(0, 0.016, 0);
  sole.castShadow = true;
  shoe.add(sole);

  const upper = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.048, 0.145, 10, 16)),
    upperMat,
  );
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.02, 1.0, 0.75);
  upper.position.set(0, 0.064, 0.015);
  upper.castShadow = true;
  shoe.add(upper);

  const collar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.05, 0.052, 0.075, 18)),
    upperMat,
  );
  collar.position.set(0, 0.09, -0.068);
  collar.castShadow = true;
  shoe.add(collar);

  const tongue = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.058, 0.08, 0.018)),
    upperMat,
  );
  tongue.position.set(0, 0.11, -0.008);
  tongue.rotation.x = 0.42;
  shoe.add(tongue);

  const heelTab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.056, 0.042, 0.018)),
    materials.warmOak,
  );
  heelTab.position.set(0, 0.104, -0.12);
  shoe.add(heelTab);

  const laceGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.008, 0.012));
  for (let i = 0; i < 4; i++) {
    const lace = new THREE.Mesh(laceGeo, materials.linenMannequin);
    lace.position.set(0, 0.095 - i * 0.006, 0.01 + i * 0.024);
    shoe.add(lace);
  }

  return shoe;
}

function buildCourtSneakers(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const upperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.leatherBump,
      bumpScale: 0.008,
      roughness: 0.42,
      metalness: 0.02,
      envMapIntensity: 0.65,
    }),
  );
  tintable.push(upperMat);

  const gumSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29b6b,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  const wedge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.34)),
    materials.wallTravertine,
  );
  wedge.position.set(-0.15, 0.04, -0.05);
  wedge.castShadow = true;
  parent.add(wedge);

  const shoeA = buildSingleSneaker(upperMat, gumSoleMat, materials, trackGeo);
  shoeA.position.set(-0.15, 0.08, -0.05);
  shoeA.rotation.y = 0.35;
  parent.add(shoeA);

  const shoeB = buildSingleSneaker(upperMat, gumSoleMat, materials, trackGeo);
  shoeB.position.set(0.15, 0, 0.06);
  shoeB.rotation.y = -0.25;
  parent.add(shoeB);
}

function buildSculptedCuffVitrine(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: tintHex,
      metalness: 0.94,
      roughness: 0.2,
      clearcoat: 0.35,
      envMapIntensity: 1.45,
    }),
  );
  tintable.push(goldMat);

  const riser = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.13, 0.145, 0.16, 28)),
    materials.plinthTravertine,
  );
  riser.position.y = 0.08;
  riser.castShadow = true;
  parent.add(riser);

  const cushion = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.19, 24)),
    materials.velvetObsidian,
  );
  cushion.rotation.z = Math.PI / 2;
  cushion.position.y = 0.21;
  parent.add(cushion);

  const cuffGroup = new THREE.Group();
  cuffGroup.position.set(0, 0.23, 0);
  cuffGroup.rotation.set(0.32, 0.4, 0.12);

  const cuffArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.095, 0.022, 16, 48, Math.PI * 1.52)),
    goldMat,
  );
  cuffArc.scale.set(1, 1, 1.45);
  cuffArc.castShadow = true;
  cuffGroup.add(cuffArc);

  const capGeo = trackGeo(new THREE.SphereGeometry(0.023, 14, 12));
  const capA = new THREE.Mesh(capGeo, goldMat);
  capA.position.set(0.095, 0, 0);
  cuffGroup.add(capA);

  const endAngle = Math.PI * 1.52;
  const capB = new THREE.Mesh(capGeo, goldMat);
  capB.position.set(Math.cos(endAngle) * 0.095, Math.sin(endAngle) * 0.095, 0);
  cuffGroup.add(capB);

  parent.add(cuffGroup);

  const vitrineCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.014, 10, 48)),
    materials.brushedBrass,
  );
  vitrineCollar.rotation.x = Math.PI / 2;
  vitrineCollar.position.y = 0.015;
  parent.add(vitrineCollar);

  const glassCylinder = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.56, 36, 1, true)),
    materials.vitrineGlass,
  );
  glassCylinder.position.y = 0.295;
  glassCylinder.renderOrder = 5;
  parent.add(glassCylinder);

  const glassTop = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.31, 36)),
    materials.vitrineGlass,
  );
  glassTop.rotation.x = -Math.PI / 2;
  glassTop.position.y = 0.575;
  glassTop.renderOrder = 5;
  parent.add(glassTop);
}

function buildSignetRingVitrine(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const metalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: tintHex,
      metalness: 0.94,
      roughness: 0.22,
      clearcoat: 0.3,
      envMapIntensity: 1.45,
    }),
  );
  tintable.push(metalMat);

  const onyxMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e0d0c,
      metalness: 0.08,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    }),
  );

  const block = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.24)),
    materials.plinthTravertine,
  );
  block.position.y = 0.07;
  block.castShadow = true;
  parent.add(block);

  const cone = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.062, 0.12, 24)),
    materials.velvetObsidian,
  );
  cone.position.y = 0.19;
  parent.add(cone);

  const ringGroup = new THREE.Group();
  ringGroup.position.set(0, 0.27, 0);
  ringGroup.rotation.set(-0.35, 0.45, 0);

  const band = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.068, 0.017, 16, 40)),
    metalMat,
  );
  band.castShadow = true;
  ringGroup.add(band);

  const bezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.086, 0.036, 0.074)),
    metalMat,
  );
  bezel.position.set(0, 0.074, 0);
  bezel.castShadow = true;
  ringGroup.add(bezel);

  const onyxStone = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.014, 0.056)),
    onyxMat,
  );
  onyxStone.position.set(0, 0.092, 0);
  ringGroup.add(onyxStone);

  parent.add(ringGroup);

  const vitrineRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.014, 10, 48)),
    materials.brushedBrass,
  );
  vitrineRing.rotation.x = Math.PI / 2;
  vitrineRing.position.y = 0.015;
  parent.add(vitrineRing);

  const glassCase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.56, 36, 1, true)),
    materials.vitrineGlass,
  );
  glassCase.position.y = 0.295;
  glassCase.renderOrder = 5;
  parent.add(glassCase);

  const glassCap = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.31, 36)),
    materials.vitrineGlass,
  );
  glassCap.rotation.x = -Math.PI / 2;
  glassCap.position.y = 0.575;
  glassCap.renderOrder = 5;
  parent.add(glassCap);
}

function buildCeramicVessel(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const clayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      bumpMap: textures.travertineBump,
      bumpScale: 0.018,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.4,
    }),
  );
  tintable.push(clayMat);

  // 1. Stoneware Exhibition Tray
  const tray = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.3, 0.032, 32)),
    materials.wallTravertine,
  );
  tray.position.y = 0.016;
  tray.receiveShadow = true;
  parent.add(tray);

  // 2. Sculpted Lathed Amphora Body
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.18, 0.12),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.16, 0.42),
    new THREE.Vector2(0.085, 0.52),
    new THREE.Vector2(0.105, 0.58),
    new THREE.Vector2(0.082, 0.58),
  ];
  const amphora = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(profile, 36)),
    clayMat,
  );
  amphora.position.set(-0.04, 0.032, 0);
  amphora.castShadow = true;
  amphora.receiveShadow = true;
  parent.add(amphora);

  // 3. Pale Limestone Dipped Neck Collar
  const neckSlip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.095, 0.13, 0.12, 28)),
    materials.ceramicUrn,
  );
  neckSlip.position.set(-0.04, 0.5, 0);
  parent.add(neckSlip);

  // 4. Dual Sculpted Curved Handles
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04 + side * 0.1, 0.5, 0),
      new THREE.Vector3(-0.04 + side * 0.22, 0.44, 0),
      new THREE.Vector3(-0.04 + side * 0.2, 0.3, 0),
    ]);
    const handle = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 16, 0.015, 8, false)),
      clayMat,
    );
    handle.castShadow = true;
    parent.add(handle);
  }

  // 5. Companion Accent Ceramic Orb
  const orb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.075, 22, 18)),
    materials.ceramicUrn,
  );
  orb.position.set(0.19, 0.105, 0.09);
  orb.castShadow = true;
  parent.add(orb);
}

function buildAtelierTimepieceVitrine(
  parent: THREE.Group,
  tintHex: string,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintable: THREE.MeshStandardMaterial[],
): void {
  const caseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: tintHex,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.3,
      envMapIntensity: 1.4,
    }),
  );
  tintable.push(caseMat);

  const dialMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee2,
      roughness: 0.45,
      metalness: 0.05,
    }),
  );

  const strapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b3e22,
      bumpMap: textures.leatherBump,
      bumpScale: 0.012,
      roughness: 0.48,
      metalness: 0.02,
    }),
  );

  // 1. Stepped Velvet Watch Stand
  const standBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.22)),
    materials.plinthTravertine,
  );
  standBase.position.y = 0.05;
  parent.add(standBase);

  const cushion = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 24)),
    materials.velvetObsidian,
  );
  cushion.rotation.z = Math.PI / 2;
  cushion.position.set(0, 0.2, 0);
  parent.add(cushion);

  // 2. Saddle Leather Strap Ring
  const strap = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.082, 0.016, 10, 32)),
    strapMat,
  );
  strap.rotation.y = Math.PI / 2;
  strap.scale.set(1, 1.04, 1.9);
  strap.position.set(0, 0.2, 0);
  parent.add(strap);

  // 3. Watch Case, Bezel, Ivory Dial & Crown
  const watchGroup = new THREE.Group();
  watchGroup.position.set(0, 0.235, 0.075);
  watchGroup.rotation.x = -0.35;

  const caseBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 32)),
    caseMat,
  );
  caseBody.rotation.x = Math.PI / 2;
  caseBody.castShadow = true;
  watchGroup.add(caseBody);

  const dial = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.058, 32)),
    dialMat,
  );
  dial.position.z = 0.013;
  watchGroup.add(dial);

  const crown = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.018, 12)),
    caseMat,
  );
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.074, 0, 0);
  watchGroup.add(crown);

  // Minute & Hour Hands
  const handA = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.005, 0.036, 0.002)),
    materials.darkBasalt,
  );
  handA.position.set(0.008, 0.012, 0.016);
  handA.rotation.z = -0.5;
  watchGroup.add(handA);

  const handB = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.004, 0.044, 0.002)),
    caseMat,
  );
  handB.position.set(-0.014, 0.01, 0.017);
  handB.rotation.z = 0.85;
  watchGroup.add(handB);

  parent.add(watchGroup);

  // 4. Museum Glass Bell Vitrine
  const vitrineRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.014, 10, 48)),
    materials.brushedBrass,
  );
  vitrineRing.rotation.x = Math.PI / 2;
  vitrineRing.position.y = 0.015;
  parent.add(vitrineRing);

  const glassCase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.56, 36, 1, true)),
    materials.vitrineGlass,
  );
  glassCase.position.y = 0.295;
  glassCase.renderOrder = 5;
  parent.add(glassCase);

  const glassCap = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.31, 36)),
    materials.vitrineGlass,
  );
  glassCap.rotation.x = -Math.PI / 2;
  glassCap.position.y = 0.575;
  glassCap.renderOrder = 5;
  parent.add(glassCap);
}
