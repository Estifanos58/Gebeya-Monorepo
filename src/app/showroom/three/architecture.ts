import * as THREE from 'three';
import { ShowroomMaterials } from './materials';
import { createSignageTexture, ProceduralTextureSet } from './textures';

export interface ShowroomArchitectureResult {
  group: THREE.Group;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

function addContactShadow(
  parent: THREE.Object3D,
  width: number,
  depth: number,
  x: number,
  z: number,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
): void {
  const geo = new THREE.PlaneGeometry(width, depth);
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.004, z);
  parent.add(mesh);
}

function createArchWallGeometry(
  width: number,
  height: number,
  depth: number,
  archWidth: number,
  archHeight: number,
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const ahw = archWidth / 2;
  const straightH = archHeight - ahw;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-ahw, 0);
  hole.lineTo(-ahw, straightH);
  hole.absarc(0, straightH, ahw, Math.PI, 0, true);
  hole.lineTo(ahw, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function buildShowroomArchitecture(
  materials: ShowroomMaterials,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
): ShowroomArchitectureResult {
  const root = new THREE.Group();
  root.name = 'GebeyaShowroomArchitecture';

  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // 1. Honed Travertine Grand Floor (26m x 26m)
  const floorGeo = trackGeo(new THREE.PlaneGeometry(26, 26));
  const floor = new THREE.Mesh(floorGeo, materials.floorStone);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Recessed Brushed Brass Compass & Gallery Guide Inlays on Floor
  const outerRingGeo = trackGeo(new THREE.RingGeometry(2.35, 2.43, 64));
  const outerRing = new THREE.Mesh(outerRingGeo, materials.brassInlay);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.008;
  root.add(outerRing);

  const innerRingGeo = trackGeo(new THREE.RingGeometry(4.9, 4.96, 64));
  const innerRing = new THREE.Mesh(innerRingGeo, materials.brassInlay);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.008;
  root.add(innerRing);

  const aisleBarGeo = trackGeo(new THREE.PlaneGeometry(0.055, 8.2));
  const aislePositions: [number, number, number][] = [
    [0, 6.6, 0],
    [-4.6, 0, Math.PI / 2],
    [4.6, 0, Math.PI / 2],
    [-2.7, -4.4, 0.38],
    [2.7, -4.4, -0.38],
  ];
  for (const [ax, az, rotY] of aislePositions) {
    const bar = new THREE.Mesh(aisleBarGeo, materials.brassInlay);
    bar.rotation.x = -Math.PI / 2;
    bar.rotation.z = rotY;
    bar.position.set(ax, 0.008, az);
    root.add(bar);
  }

  // 2. Central Atrium Sculptural Centerpiece (Composite 10-part monument)
  const centerpiece = new THREE.Group();
  centerpiece.position.set(0, 0, -0.4);

  const step1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.75, 1.85, 0.16, 48)),
    materials.plinthTravertine,
  );
  step1.position.y = 0.08;
  step1.castShadow = true;
  step1.receiveShadow = true;
  centerpiece.add(step1);

  const stepBrassTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.76, 0.02, 12, 64)),
    materials.brushedBrass,
  );
  stepBrassTrim.rotation.x = Math.PI / 2;
  stepBrassTrim.position.y = 0.16;
  centerpiece.add(stepBrassTrim);

  const step2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.15, 1.24, 0.24, 48)),
    materials.wallTravertine,
  );
  step2.position.y = 0.28;
  step2.castShadow = true;
  step2.receiveShadow = true;
  centerpiece.add(step2);

  // Fluted Central Pedestal Column
  const corePedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 0.88, 32)),
    materials.plinthTravertine,
  );
  corePedestal.position.y = 0.84;
  corePedestal.castShadow = true;
  corePedestal.receiveShadow = true;
  centerpiece.add(corePedestal);

  // Sculpted Lathe Amphora Urn
  const urnProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.42, 0.45),
    new THREE.Vector2(0.36, 0.72),
    new THREE.Vector2(0.22, 0.88),
    new THREE.Vector2(0.26, 0.96),
    new THREE.Vector2(0.21, 0.96),
  ];
  const urnMesh = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(urnProfile, 36)),
    materials.ceramicUrn,
  );
  urnMesh.position.y = 1.28;
  urnMesh.castShadow = true;
  urnMesh.receiveShadow = true;
  centerpiece.add(urnMesh);

  // Sculptural Brass Halo Arch framing the Atrium
  const haloArch = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.42, 0.032, 16, 64, Math.PI)),
    materials.brushedBrass,
  );
  haloArch.position.y = 1.65;
  haloArch.castShadow = true;
  centerpiece.add(haloArch);

  const haloLegGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.5, 16));
  const leftLeg = new THREE.Mesh(haloLegGeo, materials.brushedBrass);
  leftLeg.position.set(-1.42, 0.9, 0);
  centerpiece.add(leftLeg);
  const rightLeg = new THREE.Mesh(haloLegGeo, materials.brushedBrass);
  rightLeg.position.set(1.42, 0.9, 0);
  centerpiece.add(rightLeg);

  // Architectural Olive Branches inside Urn (Tube stems + clustered foliage)
  const stemSpecs: THREE.Vector3[][] = [
    [
      new THREE.Vector3(0, 2.1, 0),
      new THREE.Vector3(-0.18, 2.55, 0.12),
      new THREE.Vector3(-0.42, 2.95, 0.18),
    ],
    [
      new THREE.Vector3(0, 2.1, 0),
      new THREE.Vector3(0.22, 2.6, -0.08),
      new THREE.Vector3(0.45, 3.08, -0.14),
    ],
    [
      new THREE.Vector3(0, 2.1, 0),
      new THREE.Vector3(0.05, 2.68, 0.16),
      new THREE.Vector3(0.12, 3.22, 0.24),
    ],
  ];
  const leafClusterGeo = trackGeo(new THREE.DodecahedronGeometry(0.16, 1));
  for (const pts of stemSpecs) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const stem = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 16, 0.018, 8, false)),
      materials.warmOak,
    );
    stem.castShadow = true;
    centerpiece.add(stem);

    const tip = pts[pts.length - 1];
    const mid = pts[1];
    for (const [ox, oy, oz, sc] of [
      [tip.x, tip.y, tip.z, 1.05],
      [tip.x + 0.14, tip.y - 0.1, tip.z + 0.08, 0.85],
      [mid.x - 0.1, mid.y + 0.15, mid.z - 0.08, 0.78],
    ]) {
      const leaf = new THREE.Mesh(leafClusterGeo, materials.foliageOlive);
      leaf.position.set(ox, oy, oz);
      leaf.scale.set(sc * 1.15, sc * 0.72, sc);
      leaf.castShadow = true;
      centerpiece.add(leaf);
    }
  }

  addContactShadow(centerpiece, 4.2, 4.2, 0, 0, materials.contactShadow, geometries);
  root.add(centerpiece);

  // 3. Architectural Perimeter Walls & Travertine Colonnade
  const wallHeight = 7.4;

  // North Main Gallery Wall (behind Leather & Footwear wings)
  const northWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(20.6, wallHeight, 0.55)),
    materials.wallTravertine,
  );
  northWall.position.set(0, wallHeight / 2, -9.2);
  northWall.receiveShadow = true;
  root.add(northWall);

  // West Wing Wall (Apparel Pavilion)
  const westWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, wallHeight, 18.8)),
    materials.wallTravertine,
  );
  westWall.position.set(-10.1, wallHeight / 2, 0);
  westWall.receiveShadow = true;
  root.add(westWall);

  // East Wing Wall (Jewelry Vault)
  const eastWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, wallHeight, 18.8)),
    materials.wallTravertine,
  );
  eastWall.position.set(10.1, wallHeight / 2, 0);
  eastWall.receiveShadow = true;
  root.add(eastWall);

  // Grand Entrance Portal Arch (South backdrop, framing the arrival view)
  const portalGeo = trackGeo(createArchWallGeometry(20.6, wallHeight, 0.55, 7.6, 5.4));
  const southPortal = new THREE.Mesh(portalGeo, materials.wallTravertine);
  southPortal.position.set(0, 0, 14.5);
  southPortal.receiveShadow = true;
  root.add(southPortal);

  // Architectural Brass Skirting Trim along Perimeter Walls
  const skirtNorth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(20.2, 0.14, 0.06)),
    materials.brushedBrass,
  );
  skirtNorth.position.set(0, 0.07, -8.9);
  root.add(skirtNorth);

  const skirtSideGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.14, 18.4));
  const skirtWest = new THREE.Mesh(skirtSideGeo, materials.brushedBrass);
  skirtWest.position.set(-9.8, 0.07, 0);
  root.add(skirtWest);
  const skirtEast = new THREE.Mesh(skirtSideGeo, materials.brushedBrass);
  skirtEast.position.set(9.8, 0.07, 0);
  root.add(skirtEast);

  // Fluted Architectural Pilaster Columns (InstancedMesh for crisp draw-call efficiency)
  const columnPositions: [number, number][] = [
    [-9.5, -6.5],
    [-9.5, -2.5],
    [-9.5, 1.5],
    [-9.5, 5.5],
    [9.5, -6.5],
    [9.5, -2.5],
    [9.5, 1.5],
    [9.5, 5.5],
    [-6.6, -8.7],
    [-2.8, -8.7],
    [0, -8.7],
    [2.8, -8.7],
    [6.6, -8.7],
  ];
  const colShaftGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.31, wallHeight - 0.5, 24));
  const colInstanced = new THREE.InstancedMesh(
    colShaftGeo,
    materials.plinthTravertine,
    columnPositions.length,
  );
  colInstanced.castShadow = true;
  colInstanced.receiveShadow = true;

  const colCapGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 24));
  const colCapInstanced = new THREE.InstancedMesh(
    colCapGeo,
    materials.brushedBrass,
    columnPositions.length * 2,
  );

  const dummy = new THREE.Object3D();
  columnPositions.forEach(([cx, cz], idx) => {
    dummy.position.set(cx, (wallHeight - 0.5) / 2 + 0.18, cz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    colInstanced.setMatrixAt(idx, dummy.matrix);

    // Base brass collar
    dummy.position.set(cx, 0.09, cz);
    dummy.updateMatrix();
    colCapInstanced.setMatrixAt(idx * 2, dummy.matrix);

    // Crown brass collar
    dummy.position.set(cx, wallHeight - 0.35, cz);
    dummy.updateMatrix();
    colCapInstanced.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  colInstanced.instanceMatrix.needsUpdate = true;
  colInstanced.computeBoundingSphere();
  colCapInstanced.instanceMatrix.needsUpdate = true;
  colCapInstanced.computeBoundingSphere();
  root.add(colInstanced, colCapInstanced);

  // 4. Overhead Skylight Coffered Ceiling Beams & Warm Daylight Panels
  const ceilingBeamGeo = trackGeo(new THREE.BoxGeometry(20.4, 0.42, 0.48));
  for (let z = -7.5; z <= 9.5; z += 3.4) {
    const beam = new THREE.Mesh(ceilingBeamGeo, materials.wallTravertine);
    beam.position.set(0, wallHeight - 0.15, z);
    root.add(beam);
  }
  const crossBeamGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.42, 18.0));
  for (const x of [-6.4, 0, 6.4]) {
    const cBeam = new THREE.Mesh(crossBeamGeo, materials.wallTravertine);
    cBeam.position.set(x, wallHeight - 0.15, 0.5);
    root.add(cBeam);
  }

  // Luminous Skylight Diffuser Panels between ceiling beams
  const skylightGeo = trackGeo(new THREE.PlaneGeometry(5.6, 2.7));
  for (const x of [-3.2, 3.2]) {
    for (const z of [-5.8, -2.4, 1.0, 4.4]) {
      const panel = new THREE.Mesh(skylightGeo, materials.skylightEmissive);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(x, wallHeight + 0.08, z);
      root.add(panel);
    }
  }

  // 5. Vendor Pavilion Signage Plaques (Crisp High-Res Canvas Textures)
  const signageSpecs: {
    title: string;
    subtitle: string;
    pos: [number, number, number];
    rotY: number;
    variant: 'light' | 'dark';
    w: number;
    h: number;
  }[] = [
    {
      title: 'GEBEYA 3D',
      subtitle: 'CURATED LUXURY SHOWROOM · FOUR HOUSES',
      pos: [0, 5.2, -8.88],
      rotY: 0,
      variant: 'dark',
      w: 4.8,
      h: 1.15,
    },
    {
      title: 'ADDIS ATELIER',
      subtitle: 'HIGHLAND COTTON & TAILORED APPAREL',
      pos: [-9.76, 4.15, -0.15],
      rotY: Math.PI / 2,
      variant: 'light',
      w: 3.9,
      h: 0.96,
    },
    {
      title: 'LALIBELA LEATHERWORKS',
      subtitle: 'SADDLE LEATHER BAGS & TRAVEL',
      pos: [-3.1, 3.85, -8.88],
      rotY: 0,
      variant: 'light',
      w: 3.6,
      h: 0.9,
    },
    {
      title: 'ENTOTO FOOTWEAR',
      subtitle: 'ARTISANAL BOOTS & COURT SNEAKERS',
      pos: [3.1, 3.85, -8.88],
      rotY: 0,
      variant: 'light',
      w: 3.6,
      h: 0.9,
    },
    {
      title: 'AXUM FINE JEWELRY',
      subtitle: 'SCULPTED 18K GOLD & ONYX',
      pos: [9.76, 4.15, -0.15],
      rotY: -Math.PI / 2,
      variant: 'dark',
      w: 3.9,
      h: 0.96,
    },
  ];

  for (const spec of signageSpecs) {
    const tex = createSignageTexture(spec.title, spec.subtitle, spec.variant, maxAnisotropy);
    extraTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: spec.variant === 'dark' ? 0.16 : 0.06,
    });
    extraMaterials.push(mat);

    const frameGroup = new THREE.Group();
    frameGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    frameGroup.rotation.y = spec.rotY;

    const backing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.w + 0.12, spec.h + 0.12, 0.06)),
      materials.brushedBrass,
    );
    frameGroup.add(backing);

    const face = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(spec.w, spec.h)),
      mat,
    );
    face.position.z = 0.035;
    frameGroup.add(face);
    root.add(frameGroup);
  }

  // 6. Pavilion Architectural Fixtures & Merchandising Props

  // A) Apparel Pavilion (West): Brushed Brass Garment Rack with Sculpted Draped Pieces
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-8.65, 0, -0.15);
  rackGroup.rotation.y = Math.PI / 2;

  const rackBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.2, 0.12, 0.68)),
    materials.plinthTravertine,
  );
  rackBase.position.y = 0.06;
  rackBase.castShadow = true;
  rackBase.receiveShadow = true;
  rackGroup.add(rackBase);

  const railBarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 2.8, 16));
  const railTop = new THREE.Mesh(railBarGeo, materials.brushedBrass);
  railTop.rotation.z = Math.PI / 2;
  railTop.position.y = 2.08;
  rackGroup.add(railTop);

  const railPostGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 2.0, 16));
  for (const px of [-1.4, 1.4]) {
    const post = new THREE.Mesh(railPostGeo, materials.brushedBrass);
    post.position.set(px, 1.08, 0);
    post.castShadow = true;
    rackGroup.add(post);
  }

  // Hanging sculpted garments along the rack
  const garmentSwatches = [0xe8e1d4, 0xcab99f, 0x3b3530, 0x5c6352, 0x22201d];
  const garmentGeo = trackGeo(new THREE.BoxGeometry(0.07, 1.08, 0.44));
  const hangerGeo = trackGeo(new THREE.TorusGeometry(0.045, 0.008, 8, 16, Math.PI));
  garmentSwatches.forEach((hex, idx) => {
    const gx = -0.96 + idx * 0.48;
    const gMat = new THREE.MeshStandardMaterial({
      color: hex,
      bumpMap: textures.fabricBump,
      bumpScale: 0.015,
      roughness: 0.86,
      metalness: 0.0,
    });
    extraMaterials.push(gMat);

    const piece = new THREE.Mesh(garmentGeo, gMat);
    piece.position.set(gx, 1.44, 0);
    piece.castShadow = true;
    rackGroup.add(piece);

    const hook = new THREE.Mesh(hangerGeo, materials.brushedBrass);
    hook.position.set(gx, 2.07, 0);
    rackGroup.add(hook);
  });
  addContactShadow(rackGroup, 3.6, 1.1, 0, 0, materials.contactShadow, geometries);
  root.add(rackGroup);

  // B) Leather Gallery (North-West): Architectural Oak & Travertine Wall Credenza
  const credenza = new THREE.Group();
  credenza.position.set(-3.1, 0, -8.05);
  const credBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.72, 0.78)),
    materials.warmOak,
  );
  credBody.position.y = 0.44;
  credBody.castShadow = true;
  credBody.receiveShadow = true;
  credenza.add(credBody);

  const credTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.5, 0.08, 0.84)),
    materials.plinthTravertine,
  );
  credTop.position.y = 0.84;
  credTop.castShadow = true;
  credTop.receiveShadow = true;
  credenza.add(credTop);

  const credLegGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.14, 0.64));
  for (const lx of [-1.95, 0, 1.95]) {
    const leg = new THREE.Mesh(credLegGeo, materials.brushedBrass);
    leg.position.set(lx, 0.07, 0);
    credenza.add(leg);
  }

  // Wall gallery display shelf above credenza
  const shelfSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.07, 0.42)),
    materials.plinthTravertine,
  );
  shelfSlab.position.set(0, 2.15, -0.35);
  shelfSlab.castShadow = true;
  credenza.add(shelfSlab);

  const shelfTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.82, 0.02, 0.02)),
    materials.brushedBrass,
  );
  shelfTrim.position.set(0, 2.15, -0.14);
  credenza.add(shelfTrim);

  addContactShadow(credenza, 4.8, 1.2, 0, 0, materials.contactShadow, geometries);
  root.add(credenza);

  // C) Footwear Terrace (North-East): Stepped Limestone Risers + Try-On Bench
  const footwearTerrace = new THREE.Group();
  footwearTerrace.position.set(3.1, 0, -8.0);

  const riser1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.6, 0.24, 1.15)),
    materials.plinthTravertine,
  );
  riser1.position.set(0, 0.12, 0.15);
  riser1.receiveShadow = true;
  footwearTerrace.add(riser1);

  const riser2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.56, 0.64)),
    materials.wallTravertine,
  );
  riser2.position.set(0, 0.28, -0.32);
  riser2.castShadow = true;
  riser2.receiveShadow = true;
  footwearTerrace.add(riser2);

  const riserStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.62, 0.025, 0.025)),
    materials.brushedBrass,
  );
  riserStrip.position.set(0, 0.24, 0.725);
  footwearTerrace.add(riserStrip);

  // Minimalist Smoked Oak & Leather Try-On Bench
  const benchGroup = new THREE.Group();
  benchGroup.position.set(3.1, 0, -4.1);
  const benchSeat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.12, 0.56)),
    materials.warmOak,
  );
  benchSeat.position.y = 0.44;
  benchSeat.castShadow = true;
  benchSeat.receiveShadow = true;
  benchGroup.add(benchSeat);

  const benchCushion = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.06, 0.48)),
    materials.darkBasalt,
  );
  benchCushion.position.y = 0.53;
  benchCushion.castShadow = true;
  benchGroup.add(benchCushion);

  const benchLegGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.38, 0.48));
  for (const bx of [-0.82, 0.82]) {
    const leg = new THREE.Mesh(benchLegGeo, materials.plinthTravertine);
    leg.position.set(bx, 0.19, 0);
    leg.castShadow = true;
    benchGroup.add(leg);
  }
  addContactShadow(benchGroup, 2.4, 0.9, 0, 0, materials.contactShadow, geometries);
  root.add(footwearTerrace, benchGroup);

  // D) Jewelry Vault (East): Architectural Brass Pendant Canopies & Wall Niches
  const pendantRodGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 2.7, 12));
  const pendantShadeGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 0.28, 24));
  const pendantBulbGeo = trackGeo(new THREE.CircleGeometry(0.14, 20));
  for (const pz of [1.55, -1.85]) {
    const rod = new THREE.Mesh(pendantRodGeo, materials.brushedBrass);
    rod.position.set(6.3, 5.95, pz);
    root.add(rod);

    const shade = new THREE.Mesh(pendantShadeGeo, materials.brushedBrass);
    shade.position.set(6.3, 4.5, pz);
    root.add(shade);

    const bulb = new THREE.Mesh(pendantBulbGeo, materials.skylightEmissive);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(6.3, 4.355, pz);
    root.add(bulb);
  }

  // Sculptural Travertine Wall Console in Jewelry Vault
  const vaultConsole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.65, 1.05, 4.2)),
    materials.plinthTravertine,
  );
  vaultConsole.position.set(9.2, 0.525, -0.15);
  vaultConsole.castShadow = true;
  vaultConsole.receiveShadow = true;
  root.add(vaultConsole);

  const vaultBrassBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.03, 0.03, 4.22)),
    materials.brushedBrass,
  );
  vaultBrassBar.position.set(8.88, 1.05, -0.15);
  root.add(vaultBrassBar);

  return {
    group: root,
    disposables: {
      geometries,
      materials: extraMaterials,
      textures: extraTextures,
    },
  };
}
