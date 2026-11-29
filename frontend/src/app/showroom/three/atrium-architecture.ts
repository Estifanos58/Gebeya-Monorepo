import * as THREE from 'three';
import {
  CategoryDefinition,
  CategorySlug,
  ShowroomDisplaySlot,
} from '../../models/marketplace';
import { ShowroomMaterials } from './materials';
import { createSignageTexture } from './textures';

export interface GatewayRig {
  category: CategoryDefinition;
  vendorCount: number;
  productCount: number;
  hitProxy: THREE.Mesh;
  labelWorldPos: THREE.Vector3;
}

export interface AtriumArchitectureResult {
  group: THREE.Group;
  gateways: GatewayRig[];
  featuredSlots: ShowroomDisplaySlot[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

function createGatewayArchGeometry(
  width: number,
  height: number,
  depth: number,
  openingWidth: number,
  openingHeight: number,
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const ohw = openingWidth / 2;
  const straightH = openingHeight - ohw;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-ohw, 0);
  hole.lineTo(-ohw, straightH);
  hole.absarc(0, straightH, ohw, Math.PI, 0, true);
  hole.lineTo(ohw, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Builds Level A: Gebeya Grand Atrium.
 * Features clickable architectural Category Gateways + a curated inner rotunda of
 * spotlight plinths rather than crowding every vendor into a single room.
 */
export function buildGrandAtriumArchitecture(
  categories: readonly CategoryDefinition[],
  countsByCategory: Record<CategorySlug, { vendors: number; products: number }>,
  totalVendorCount: number,
  materials: ShowroomMaterials,
  maxAnisotropy: number,
): AtriumArchitectureResult {
  const root = new THREE.Group();
  root.name = 'GebeyaGrandAtrium';

  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  const gateways: GatewayRig[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };

  // 1. Grand Honed Travertine Floor (28m x 28m)
  const floor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(28, 28)),
    materials.floorStone,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Concentric Brushed Brass Compass Inlays
  for (const [inner, outer] of [
    [2.25, 2.33],
    [5.15, 5.22],
    [8.45, 8.52],
  ]) {
    const ring = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(inner, outer, 72)),
      materials.brassInlay,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.008;
    root.add(ring);
  }

  // 2. Central Rotunda Monument (Sculptural Travertine & Brass Arch + Olive Urn)
  const centerpiece = new THREE.Group();
  centerpiece.position.set(0, 0, -0.4);

  const step1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.65, 1.78, 0.16, 48)),
    materials.plinthTravertine,
  );
  step1.position.y = 0.08;
  step1.castShadow = true;
  step1.receiveShadow = true;
  centerpiece.add(step1);

  const stepTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.67, 0.02, 12, 64)),
    materials.brushedBrass,
  );
  stepTrim.rotation.x = Math.PI / 2;
  stepTrim.position.y = 0.16;
  centerpiece.add(stepTrim);

  const coreCol = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.54, 0.62, 0.96, 32)),
    materials.wallTravertine,
  );
  coreCol.position.y = 0.64;
  coreCol.castShadow = true;
  coreCol.receiveShadow = true;
  centerpiece.add(coreCol);

  const urnPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.35, 0.22),
    new THREE.Vector2(0.42, 0.5),
    new THREE.Vector2(0.32, 0.78),
    new THREE.Vector2(0.22, 0.96),
    new THREE.Vector2(0.26, 1.02),
  ];
  const urn = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(urnPts, 36)),
    materials.ceramicUrn,
  );
  urn.position.y = 1.12;
  urn.castShadow = true;
  centerpiece.add(urn);

  const haloArch = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.38, 0.032, 16, 64, Math.PI)),
    materials.brushedBrass,
  );
  haloArch.position.y = 1.56;
  haloArch.castShadow = true;
  centerpiece.add(haloArch);

  const legGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.44, 16));
  for (const lx of [-1.38, 1.38]) {
    const leg = new THREE.Mesh(legGeo, materials.brushedBrass);
    leg.position.set(lx, 0.84, 0);
    centerpiece.add(leg);
  }

  // Olive branches emerging from urn
  const leafGeo = trackGeo(new THREE.DodecahedronGeometry(0.16, 1));
  const stems: THREE.Vector3[][] = [
    [
      new THREE.Vector3(0, 1.98, 0),
      new THREE.Vector3(-0.2, 2.5, 0.14),
      new THREE.Vector3(-0.44, 2.95, 0.2),
    ],
    [
      new THREE.Vector3(0, 1.98, 0),
      new THREE.Vector3(0.24, 2.55, -0.1),
      new THREE.Vector3(0.46, 3.04, -0.15),
    ],
  ];
  for (const pts of stems) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const branch = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 14, 0.018, 8, false)),
      materials.warmOak,
    );
    centerpiece.add(branch);
    const tip = pts[pts.length - 1];
    const leaf = new THREE.Mesh(leafGeo, materials.foliageOlive);
    leaf.position.copy(tip);
    leaf.scale.set(1.2, 0.72, 1.0);
    centerpiece.add(leaf);
  }

  const shadowCenter = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.2, 4.2)),
    materials.contactShadow,
  );
  shadowCenter.rotation.x = -Math.PI / 2;
  shadowCenter.position.y = 0.005;
  centerpiece.add(shadowCenter);

  root.add(centerpiece);

  // 3. Outer Travertine Colonnade & Overhead Skylight Lattice
  const wallHeight = 7.8;
  const colPositions: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    colPositions.push([Math.cos(angle) * 11.4, Math.sin(angle) * 11.4 - 0.5]);
  }
  const colShaftGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.32, wallHeight - 0.4, 24));
  const colMesh = new THREE.InstancedMesh(
    colShaftGeo,
    materials.plinthTravertine,
    colPositions.length,
  );
  colMesh.castShadow = true;
  colMesh.receiveShadow = true;

  const colCapGeo = trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.14, 24));
  const colCapMesh = new THREE.InstancedMesh(
    colCapGeo,
    materials.brushedBrass,
    colPositions.length * 2,
  );

  const dummy = new THREE.Object3D();
  colPositions.forEach(([cx, cz], idx) => {
    dummy.position.set(cx, (wallHeight - 0.4) / 2 + 0.14, cz);
    dummy.updateMatrix();
    colMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(cx, 0.07, cz);
    dummy.updateMatrix();
    colCapMesh.setMatrixAt(idx * 2, dummy.matrix);

    dummy.position.set(cx, wallHeight - 0.28, cz);
    dummy.updateMatrix();
    colCapMesh.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  colMesh.instanceMatrix.needsUpdate = true;
  colMesh.computeBoundingSphere();
  colCapMesh.instanceMatrix.needsUpdate = true;
  colCapMesh.computeBoundingSphere();
  root.add(colMesh, colCapMesh);

  // Circular Overhead Cornice Ring + Coffered Beams
  const cornice = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(11.4, 0.42, 12, 64)),
    materials.wallTravertine,
  );
  cornice.rotation.x = Math.PI / 2;
  cornice.position.set(0, wallHeight - 0.1, -0.5);
  root.add(cornice);

  const beamGeo = trackGeo(new THREE.BoxGeometry(22.4, 0.38, 0.44));
  for (const bz of [-6.5, -2.5, 1.5, 5.5]) {
    const beam = new THREE.Mesh(beamGeo, materials.wallTravertine);
    beam.position.set(0, wallHeight - 0.15, bz);
    root.add(beam);
  }

  // Grand Atrium Dynamic Header Plaque (reflects real vendor count, zero hardcoding)
  const grandSignTex = createSignageTexture(
    'GEBEYA 3D',
    `GRAND ATRIUM · ${totalVendorCount} INDEPENDENT HOUSES`,
    'dark',
    maxAnisotropy,
  );
  extraTextures.push(grandSignTex);
  const grandSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grandSignTex,
      roughness: 0.4,
      metalness: 0.16,
    }),
  );

  const grandSignGroup = new THREE.Group();
  grandSignGroup.position.set(0, 5.55, -10.8);
  const signFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.6, 1.32, 0.08)),
    materials.brushedBrass,
  );
  grandSignGroup.add(signFrame);
  const signFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.44, 1.18)),
    grandSignMat,
  );
  signFace.position.z = 0.045;
  grandSignGroup.add(signFace);
  root.add(grandSignGroup);

  // 4. Clickable Architectural Category Gateways (Generated Dynamically from Categories)
  const archGeo = trackGeo(createGatewayArchGeometry(3.2, 4.15, 0.42, 2.15, 3.35));
  const backingGeo = trackGeo(new THREE.PlaneGeometry(2.15, 3.3));
  const thresholdGeo = trackGeo(new THREE.BoxGeometry(3.26, 0.05, 0.62));
  const signBackGeo = trackGeo(new THREE.BoxGeometry(2.74, 0.66, 0.06));
  const signFaceGeo = trackGeo(new THREE.PlaneGeometry(2.64, 0.56));
  const hitGeo = trackGeo(new THREE.BoxGeometry(3.1, 4.1, 0.9));

  for (const cat of categories) {
    const counts = countsByCategory[cat.slug] ?? { vendors: 0, products: 0 };
    const gateGroup = new THREE.Group();
    gateGroup.name = `Gateway_${cat.slug}`;
    gateGroup.position.set(
      cat.gatewayPosition.x,
      cat.gatewayPosition.y,
      cat.gatewayPosition.z,
    );
    gateGroup.rotation.y = cat.gatewayRotationY;

    // Honed Travertine Gateway Arch
    const archMesh = new THREE.Mesh(archGeo, materials.wallTravertine);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    gateGroup.add(archMesh);

    // Subtle Accent Portal Recess Backdrop
    const portalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cat.accentHex,
        roughness: 0.72,
        metalness: 0.14,
        opacity: 0.22,
        transparent: true,
      }),
    );
    const portalBackdrop = new THREE.Mesh(backingGeo, portalMat);
    portalBackdrop.position.set(0, 1.65, -0.15);
    gateGroup.add(portalBackdrop);

    // Brushed Brass Threshold Plinth
    const threshold = new THREE.Mesh(thresholdGeo, materials.brushedBrass);
    threshold.position.set(0, 0.025, 0);
    gateGroup.add(threshold);

    // Dynamic Category Signage with Real Counts
    const catSignTex = createSignageTexture(
      cat.name.toUpperCase(),
      `${counts.vendors} HOUSES · ${counts.products} PIECES`,
      'dark',
      maxAnisotropy,
    );
    extraTextures.push(catSignTex);
    const catSignMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: catSignTex,
        roughness: 0.42,
        metalness: 0.15,
      }),
    );

    const plaqueFrame = new THREE.Mesh(signBackGeo, materials.brushedBrass);
    plaqueFrame.position.set(0, 3.68, 0.24);
    gateGroup.add(plaqueFrame);

    const plaqueFace = new THREE.Mesh(signFaceGeo, catSignMat);
    plaqueFace.position.set(0, 3.68, 0.275);
    gateGroup.add(plaqueFace);

    // Contact shadow
    const gateShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.8, 1.4)),
      materials.contactShadow,
    );
    gateShadow.rotation.x = -Math.PI / 2;
    gateShadow.position.y = 0.005;
    gateGroup.add(gateShadow);

    // Layer-1 Clickable Gateway Proxy
    const hitProxy = new THREE.Mesh(
      hitGeo,
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    hitProxy.position.set(0, 2.05, 0);
    hitProxy.layers.set(1);
    hitProxy.userData['gatewayCategorySlug'] = cat.slug;
    gateGroup.add(hitProxy);

    root.add(gateGroup);

    gateways.push({
      category: cat,
      vendorCount: counts.vendors,
      productCount: counts.products,
      hitProxy,
      labelWorldPos: new THREE.Vector3(
        cat.gatewayPosition.x,
        4.45,
        cat.gatewayPosition.z,
      ),
    });
  }

  // 5. Curated Inner Rotunda Slots for 6 Featured Atrium Highlights (1 per category)
  const featuredSlots: ShowroomDisplaySlot[] = [
    {
      position: { x: -4.1, y: 0, z: 1.9 },
      rotationY: 0.9,
      hotspotOffsetY: 2.35,
      inspectCameraPosition: { x: -1.8, y: 1.72, z: 3.3 },
      inspectCameraTarget: { x: -4.1, y: 1.32, z: 1.9 },
      plinthStyle: 'mannequin',
    },
    {
      position: { x: -3.2, y: 0, z: -2.9 },
      rotationY: 0.5,
      hotspotOffsetY: 1.84,
      inspectCameraPosition: { x: -1.7, y: 1.56, z: -0.6 },
      inspectCameraTarget: { x: -3.2, y: 1.2, z: -2.9 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: -0.8, y: 0, z: -4.4 },
      rotationY: 0.1,
      hotspotOffsetY: 1.65,
      inspectCameraPosition: { x: -0.4, y: 1.5, z: -1.8 },
      inspectCameraTarget: { x: -0.8, y: 1.06, z: -4.4 },
      plinthStyle: 'riser',
    },
    {
      position: { x: 2.2, y: 0, z: -3.8 },
      rotationY: -0.4,
      hotspotOffsetY: 1.9,
      inspectCameraPosition: { x: 1.1, y: 1.6, z: -1.5 },
      inspectCameraTarget: { x: 2.2, y: 1.22, z: -3.8 },
      plinthStyle: 'vitrine',
    },
    {
      position: { x: 4.1, y: 0, z: -1.1 },
      rotationY: -0.95,
      hotspotOffsetY: 1.82,
      inspectCameraPosition: { x: 1.8, y: 1.58, z: 0.1 },
      inspectCameraTarget: { x: 4.1, y: 1.18, z: -1.1 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 3.7, y: 0, z: 2.4 },
      rotationY: -1.1,
      hotspotOffsetY: 1.9,
      inspectCameraPosition: { x: 1.4, y: 1.6, z: 3.4 },
      inspectCameraTarget: { x: 3.7, y: 1.22, z: 2.4 },
      plinthStyle: 'vitrine',
    },
  ];

  return {
    group: root,
    gateways,
    featuredSlots,
    disposables: {
      geometries,
      materials: extraMaterials,
      textures: extraTextures,
    },
  };
}
