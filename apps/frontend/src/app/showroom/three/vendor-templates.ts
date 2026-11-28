import * as THREE from 'three';
import {
  ShowroomDisplaySlot,
  ShowroomTemplateId,
  Vec3Tuple,
  Vendor,
} from '../../models/marketplace';
import { ShowroomMaterials } from './materials';
import { createSignageTexture, ProceduralTextureSet } from './textures';

export interface VendorShowroomArchitectureResult {
  group: THREE.Group;
  slots: ShowroomDisplaySlot[];
  entranceCamera: { position: Vec3Tuple; target: Vec3Tuple };
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

const TEMPLATE_LABELS: Record<ShowroomTemplateId, string> = {
  fashion: 'Atelier Runway Salon',
  leather: 'Saddlery & Leather Gallery',
  jewelry: 'Fine Jewelry Vault',
  footwear: 'Footwear Terrace',
  'general-retail': 'Architectural Design Studio',
};

export function getShowroomTemplateLabel(template: ShowroomTemplateId): string {
  return TEMPLATE_LABELS[template];
}

/**
 * Reusable parameterized 3D showroom template generator supporting:
 * 'fashion', 'leather', 'jewelry', 'footwear', and 'general-retail'.
 * Dynamically applies each vendor's branding, color palette, signage, and fixtures
 * so 50+ vendors share clean, optimized architectural templates.
 */
export function buildVendorShowroomTemplate(
  vendor: Vendor,
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
): VendorShowroomArchitectureResult {
  const root = new THREE.Group();
  root.name = `VendorShowroom_${vendor.slug}`;

  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };

  // Vendor-branded dynamic accent & feature wall materials
  const brandAccentMetal = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: vendor.primaryColor,
      metalness: 0.84,
      roughness: 0.26,
      roughnessMap: textures.brassRoughness,
      clearcoat: 0.22,
      envMapIntensity: 1.2,
    }),
  );

  const brandFeatureWall = trackMat(
    new THREE.MeshStandardMaterial({
      color: vendor.secondaryColor,
      bumpMap: textures.travertineBump,
      bumpScale: 0.014,
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.45,
    }),
  );

  // 1. Boutique Architectural Shell (15m x 13m sunlit private boutique)
  const floor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(18, 16)),
    materials.floorStone,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const roomW = 13.6;
  const roomD = 11.4;
  const wallH = 5.6;

  // Back Feature Wall (Travertine outer + vendor-themed recessed architectural panel)
  const backWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, wallH, 0.42)),
    materials.wallTravertine,
  );
  backWall.position.set(0, wallH / 2, -roomD / 2);
  backWall.receiveShadow = true;
  root.add(backWall);

  const featurePanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.2, 4.4, 0.14)),
    brandFeatureWall,
  );
  featurePanel.position.set(0, 2.3, -roomD / 2 + 0.24);
  featurePanel.receiveShadow = true;
  root.add(featurePanel);

  // Accent Trim Frame around Vendor Feature Panel
  const topTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.32, 0.06, 0.18)),
    brandAccentMetal,
  );
  topTrim.position.set(0, 4.52, -roomD / 2 + 0.25);
  root.add(topTrim);

  // Side Travertine Walls
  const sideWallGeo = trackGeo(new THREE.BoxGeometry(0.42, wallH, roomD));
  const leftWall = new THREE.Mesh(sideWallGeo, materials.wallTravertine);
  leftWall.position.set(-roomW / 2, wallH / 2, 0);
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, materials.wallTravertine);
  rightWall.position.set(roomW / 2, wallH / 2, 0);
  rightWall.receiveShadow = true;
  root.add(rightWall);

  // Perimeter Vendor-Branded Skirting Trim
  const backSkirt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW - 0.4, 0.12, 0.06)),
    brandAccentMetal,
  );
  backSkirt.position.set(0, 0.06, -roomD / 2 + 0.22);
  root.add(backSkirt);

  // Skylight Ceiling Beams & Diffusers
  const beamGeo = trackGeo(new THREE.BoxGeometry(roomW, 0.34, 0.36));
  for (const bz of [-4.0, -1.2, 1.6, 4.4]) {
    const beam = new THREE.Mesh(beamGeo, materials.wallTravertine);
    beam.position.set(0, wallH - 0.15, bz);
    root.add(beam);
  }
  const skyPanelGeo = trackGeo(new THREE.PlaneGeometry(8.4, 2.2));
  for (const sz of [-2.6, 0.2, 3.0]) {
    const panel = new THREE.Mesh(skyPanelGeo, materials.skylightEmissive);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(0, wallH + 0.04, sz);
    root.add(panel);
  }

  // 2. Dynamic Vendor Boutique Signage Plaque
  const subtitle = `${vendor.origin.toUpperCase()} · EST. ${vendor.founded} · ${TEMPLATE_LABELS[vendor.showroomTemplate].toUpperCase()}`;
  const signTex = createSignageTexture(
    vendor.name.toUpperCase(),
    subtitle,
    'dark',
    maxAnisotropy,
  );
  extraTextures.push(signTex);
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.38,
      metalness: 0.16,
    }),
  );

  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 3.65, -roomD / 2 + 0.36);
  const plaqueBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 1.12, 0.06)),
    brandAccentMetal,
  );
  plaqueGroup.add(plaqueBack);
  const plaqueFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.66, 0.98)),
    signMat,
  );
  plaqueFace.position.z = 0.036;
  plaqueGroup.add(plaqueFace);
  root.add(plaqueGroup);

  // 3. Template-Specific Architectural Props & Display Slots
  let slots: ShowroomDisplaySlot[];
  let entranceCamera: { position: Vec3Tuple; target: Vec3Tuple };

  switch (vendor.showroomTemplate) {
    case 'fashion':
      slots = populateFashionSalon(
        root,
        materials,
        brandAccentMetal,
        textures,
        vendor,
        trackGeo,
        trackMat,
      );
      entranceCamera = {
        position: { x: 0, y: 2.65, z: 7.4 },
        target: { x: 0, y: 1.45, z: -1.4 },
      };
      break;

    case 'leather':
      slots = populateLeatherGallery(
        root,
        materials,
        brandAccentMetal,
        trackGeo,
      );
      entranceCamera = {
        position: { x: 0, y: 2.45, z: 6.8 },
        target: { x: 0, y: 1.25, z: -1.4 },
      };
      break;

    case 'jewelry':
      slots = populateJewelryVault(
        root,
        materials,
        brandAccentMetal,
        brandFeatureWall,
        trackGeo,
      );
      entranceCamera = {
        position: { x: 0, y: 2.35, z: 6.4 },
        target: { x: 0, y: 1.32, z: -1.2 },
      };
      break;

    case 'footwear':
      slots = populateFootwearTerrace(
        root,
        materials,
        brandAccentMetal,
        trackGeo,
      );
      entranceCamera = {
        position: { x: 0, y: 2.35, z: 6.8 },
        target: { x: 0, y: 1.15, z: -1.5 },
      };
      break;

    case 'general-retail':
    default:
      slots = populateGeneralStudio(
        root,
        materials,
        brandAccentMetal,
        trackGeo,
      );
      entranceCamera = {
        position: { x: 0, y: 2.5, z: 7.0 },
        target: { x: 0, y: 1.3, z: -1.4 },
      };
      break;
  }

  return {
    group: root,
    slots,
    entranceCamera,
    disposables: {
      geometries,
      materials: extraMaterials,
      textures: extraTextures,
    },
  };
}

function populateFashionSalon(
  root: THREE.Group,
  materials: ShowroomMaterials,
  accentMetal: THREE.Material,
  textures: ProceduralTextureSet,
  vendor: Vendor,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): ShowroomDisplaySlot[] {
  // Elevated central travertine runway strip
  const runway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 0.08, 7.6)),
    materials.plinthTravertine,
  );
  runway.position.set(0, 0.04, -0.4);
  runway.receiveShadow = true;
  root.add(runway);

  // Runway brass edge lines
  const edgeGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.09, 7.64));
  for (const ex of [-1.7, 1.7]) {
    const edge = new THREE.Mesh(edgeGeo, accentMetal);
    edge.position.set(ex, 0.045, -0.4);
    root.add(edge);
  }

  // Twin Side Garment Rails with Draped Fabric Swatches
  const railPostGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 2.05, 14));
  const railTopGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 3.2, 14));
  const garmentGeo = trackGeo(new THREE.BoxGeometry(0.07, 1.1, 0.44));
  const rackSwatches = [vendor.primaryColor, '#E8E1D4', vendor.secondaryColor, '#C8B8A2'];

  for (const side of [-1, 1]) {
    const rack = new THREE.Group();
    rack.position.set(side * 5.2, 0, -0.8);
    rack.rotation.y = side * -Math.PI / 2;

    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.5, 0.12, 0.65)),
      materials.plinthTravertine,
    );
    base.position.y = 0.06;
    base.receiveShadow = true;
    rack.add(base);

    const topBar = new THREE.Mesh(railTopGeo, accentMetal);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 2.08;
    rack.add(topBar);

    for (const px of [-1.55, 1.55]) {
      const post = new THREE.Mesh(railPostGeo, accentMetal);
      post.position.set(px, 1.08, 0);
      rack.add(post);
    }

    rackSwatches.forEach((hex, idx) => {
      const gMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          bumpMap: textures.fabricBump,
          bumpScale: 0.015,
          roughness: 0.86,
        }),
      );
      const item = new THREE.Mesh(garmentGeo, gMat);
      item.position.set(-1.05 + idx * 0.7, 1.44, 0);
      item.castShadow = true;
      rack.add(item);
    });

    root.add(rack);
  }

  return [
    {
      position: { x: -2.4, y: 0, z: -1.8 },
      rotationY: 0.35,
      hotspotOffsetY: 2.34,
      inspectCameraPosition: { x: -1.2, y: 1.72, z: 0.9 },
      inspectCameraTarget: { x: -2.4, y: 1.35, z: -1.8 },
      plinthStyle: 'mannequin',
    },
    {
      position: { x: 2.4, y: 0, z: -1.8 },
      rotationY: -0.35,
      hotspotOffsetY: 2.34,
      inspectCameraPosition: { x: 1.2, y: 1.72, z: 0.9 },
      inspectCameraTarget: { x: 2.4, y: 1.35, z: -1.8 },
      plinthStyle: 'mannequin',
    },
    {
      position: { x: 0, y: 0, z: -3.2 },
      rotationY: 0,
      hotspotOffsetY: 2.34,
      inspectCameraPosition: { x: 0, y: 1.75, z: -0.3 },
      inspectCameraTarget: { x: 0, y: 1.35, z: -3.2 },
      plinthStyle: 'mannequin',
    },
    {
      position: { x: 0, y: 0, z: 1.1 },
      rotationY: 0,
      hotspotOffsetY: 2.34,
      inspectCameraPosition: { x: 0, y: 1.7, z: 3.9 },
      inspectCameraTarget: { x: 0, y: 1.32, z: 1.1 },
      plinthStyle: 'mannequin',
    },
  ];
}

function populateLeatherGallery(
  root: THREE.Group,
  materials: ShowroomMaterials,
  accentMetal: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): ShowroomDisplaySlot[] {
  // Smoked Oak Architectural Floor Inlay Rug
  const oakInlay = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.8, 0.03, 6.2)),
    materials.warmOak,
  );
  oakInlay.position.set(0, 0.015, -1.0);
  oakInlay.receiveShadow = true;
  root.add(oakInlay);

  // Back Wall Oak & Travertine Saddlery Credenza
  const credBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.78, 0.84)),
    materials.warmOak,
  );
  credBody.position.set(0, 0.45, -4.7);
  credBody.castShadow = true;
  credBody.receiveShadow = true;
  root.add(credBody);

  const credTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.95, 0.08, 0.92)),
    materials.plinthTravertine,
  );
  credTop.position.set(0, 0.88, -4.7);
  root.add(credTop);

  // Floating Gallery Wall Shelves
  const shelfGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.07, 0.44));
  for (const sx of [-4.6, 4.6]) {
    const shelf = new THREE.Mesh(shelfGeo, materials.plinthTravertine);
    shelf.position.set(sx, 2.05, -5.2);
    root.add(shelf);
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.22, 0.025, 0.025)),
      accentMetal,
    );
    bar.position.set(sx, 2.05, -4.98);
    root.add(bar);
  }

  return [
    {
      position: { x: -2.6, y: 0, z: -1.4 },
      rotationY: 0.3,
      hotspotOffsetY: 1.85,
      inspectCameraPosition: { x: -1.9, y: 1.6, z: 1.1 },
      inspectCameraTarget: { x: -2.6, y: 1.18, z: -1.4 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 0, y: 0, z: -2.2 },
      rotationY: 0,
      hotspotOffsetY: 1.85,
      inspectCameraPosition: { x: 0, y: 1.58, z: 0.5 },
      inspectCameraTarget: { x: 0, y: 1.18, z: -2.2 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 2.6, y: 0, z: -1.4 },
      rotationY: -0.3,
      hotspotOffsetY: 1.85,
      inspectCameraPosition: { x: 1.9, y: 1.6, z: 1.1 },
      inspectCameraTarget: { x: 2.6, y: 1.18, z: -1.4 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 0, y: 0, z: 1.0 },
      rotationY: 0,
      hotspotOffsetY: 1.85,
      inspectCameraPosition: { x: 0, y: 1.56, z: 3.6 },
      inspectCameraTarget: { x: 0, y: 1.16, z: 1.0 },
      plinthStyle: 'monolith',
    },
  ];
}

function populateJewelryVault(
  root: THREE.Group,
  materials: ShowroomMaterials,
  accentMetal: THREE.Material,
  darkWall: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): ShowroomDisplaySlot[] {
  // Architectural Dark Basalt Rotunda Rug beneath Vitrines
  const vaultDeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(4.2, 4.35, 0.06, 48)),
    darkWall,
  );
  vaultDeck.position.set(0, 0.03, -1.0);
  vaultDeck.receiveShadow = true;
  root.add(vaultDeck);

  const deckRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(4.22, 0.025, 12, 64)),
    accentMetal,
  );
  deckRing.rotation.x = Math.PI / 2;
  deckRing.position.set(0, 0.065, -1.0);
  root.add(deckRing);

  // Suspended Brass Pendant Lights over each Vitrine Position
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1.8, 12));
  const shadeGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.17, 0.24, 24));
  const bulbGeo = trackGeo(new THREE.CircleGeometry(0.13, 18));

  const positions: [number, number][] = [
    [-2.1, -1.2],
    [0, -2.5],
    [2.1, -1.2],
    [0, 0.7],
  ];
  for (const [px, pz] of positions) {
    const rod = new THREE.Mesh(rodGeo, accentMetal);
    rod.position.set(px, 4.5, pz);
    root.add(rod);

    const shade = new THREE.Mesh(shadeGeo, accentMetal);
    shade.position.set(px, 3.55, pz);
    root.add(shade);

    const bulb = new THREE.Mesh(bulbGeo, materials.skylightEmissive);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(px, 3.42, pz);
    root.add(bulb);
  }

  return positions.map(([px, pz]) => ({
    position: { x: px, y: 0, z: pz },
    rotationY: px < 0 ? 0.35 : px > 0 ? -0.35 : 0,
    hotspotOffsetY: 1.9,
    inspectCameraPosition: { x: px * 0.7, y: 1.62, z: pz + 2.2 },
    inspectCameraTarget: { x: px, y: 1.24, z: pz },
    plinthStyle: 'vitrine',
  }));
}

function populateFootwearTerrace(
  root: THREE.Group,
  materials: ShowroomMaterials,
  accentMetal: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): ShowroomDisplaySlot[] {
  // Stepped Amphitheater Travertine Risers along North Wall
  const riser1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 0.28, 1.5)),
    materials.plinthTravertine,
  );
  riser1.position.set(0, 0.14, -4.3);
  riser1.receiveShadow = true;
  root.add(riser1);

  const riser2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.8, 0.62, 0.75)),
    materials.wallTravertine,
  );
  riser2.position.set(0, 0.31, -4.9);
  riser2.castShadow = true;
  root.add(riser2);

  const strip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.64, 0.03, 0.03)),
    accentMetal,
  );
  strip.position.set(0, 0.28, -3.55);
  root.add(strip);

  // Foreground Oak & Leather Try-On Bench
  const benchSeat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.12, 0.62)),
    materials.warmOak,
  );
  benchSeat.position.set(0, 0.44, 2.3);
  benchSeat.castShadow = true;
  root.add(benchSeat);

  const benchPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 0.06, 0.52)),
    materials.darkBasalt,
  );
  benchPad.position.set(0, 0.53, 2.3);
  root.add(benchPad);

  const benchLegGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.38, 0.52));
  for (const bx of [-1.1, 1.1]) {
    const leg = new THREE.Mesh(benchLegGeo, materials.plinthTravertine);
    leg.position.set(bx, 0.19, 2.3);
    root.add(leg);
  }

  return [
    {
      position: { x: -2.8, y: 0, z: -1.4 },
      rotationY: 0.32,
      hotspotOffsetY: 1.68,
      inspectCameraPosition: { x: -2.1, y: 1.5, z: 1.0 },
      inspectCameraTarget: { x: -2.8, y: 1.04, z: -1.4 },
      plinthStyle: 'riser',
    },
    {
      position: { x: 0, y: 0, z: -2.1 },
      rotationY: 0,
      hotspotOffsetY: 1.68,
      inspectCameraPosition: { x: 0, y: 1.5, z: 0.4 },
      inspectCameraTarget: { x: 0, y: 1.04, z: -2.1 },
      plinthStyle: 'riser',
    },
    {
      position: { x: 2.8, y: 0, z: -1.4 },
      rotationY: -0.32,
      hotspotOffsetY: 1.68,
      inspectCameraPosition: { x: 2.1, y: 1.5, z: 1.0 },
      inspectCameraTarget: { x: 2.8, y: 1.04, z: -1.4 },
      plinthStyle: 'riser',
    },
    {
      position: { x: 0, y: 0, z: 0.4 },
      rotationY: 0.15,
      hotspotOffsetY: 1.68,
      inspectCameraPosition: { x: 0.4, y: 1.48, z: 2.8 },
      inspectCameraTarget: { x: 0, y: 1.02, z: 0.4 },
      plinthStyle: 'riser',
    },
  ];
}

function populateGeneralStudio(
  root: THREE.Group,
  materials: ShowroomMaterials,
  accentMetal: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): ShowroomDisplaySlot[] {
  // Architectural Sculptural Wall Console + Botanical Planter
  const consoleBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.4, 0.82, 0.72)),
    materials.plinthTravertine,
  );
  consoleBase.position.set(0, 0.41, -4.85);
  consoleBase.castShadow = true;
  consoleBase.receiveShadow = true;
  root.add(consoleBase);

  const consoleTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.44, 0.03, 0.74)),
    accentMetal,
  );
  consoleTrim.position.set(0, 0.83, -4.85);
  root.add(consoleTrim);

  // Corner ceramic olive planter
  const pot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.28, 0.68, 24)),
    materials.ceramicUrn,
  );
  pot.position.set(-5.1, 0.34, -4.1);
  pot.castShadow = true;
  root.add(pot);

  const bush = new THREE.Mesh(
    trackGeo(new THREE.DodecahedronGeometry(0.42, 1)),
    materials.foliageOlive,
  );
  bush.position.set(-5.1, 1.05, -4.1);
  bush.scale.set(1.0, 1.15, 1.0);
  root.add(bush);

  return [
    {
      position: { x: -2.6, y: 0, z: -1.4 },
      rotationY: 0.35,
      hotspotOffsetY: 1.88,
      inspectCameraPosition: { x: -1.8, y: 1.58, z: 1.0 },
      inspectCameraTarget: { x: -2.6, y: 1.18, z: -1.4 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 0, y: 0, z: -2.3 },
      rotationY: 0,
      hotspotOffsetY: 1.88,
      inspectCameraPosition: { x: 0, y: 1.6, z: 0.3 },
      inspectCameraTarget: { x: 0, y: 1.2, z: -2.3 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 2.6, y: 0, z: -1.4 },
      rotationY: -0.35,
      hotspotOffsetY: 1.88,
      inspectCameraPosition: { x: 1.8, y: 1.58, z: 1.0 },
      inspectCameraTarget: { x: 2.6, y: 1.18, z: -1.4 },
      plinthStyle: 'monolith',
    },
    {
      position: { x: 0, y: 0, z: 0.9 },
      rotationY: 0,
      hotspotOffsetY: 1.88,
      inspectCameraPosition: { x: 0, y: 1.56, z: 3.4 },
      inspectCameraTarget: { x: 0, y: 1.18, z: 0.9 },
      plinthStyle: 'monolith',
    },
  ];
}
