import * as THREE from 'three';
import { ProceduralStudioObjectType } from '../../models/marketplace';

export interface StudioProceduralHandle {
  scene: THREE.Group;
  tintMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

/**
 * Applies a colorway hex to all tintable PBR materials on a sculpted studio object.
 */
export function tintStudioProceduralObject(
  handle: StudioProceduralHandle,
  hex: string,
): void {
  const color = new THREE.Color(hex);
  for (const mat of handle.tintMaterials) {
    mat.color.copy(color);
    mat.needsUpdate = true;
  }
}

/**
 * Builds high-craft, multi-part Three.js PBR studio 3D objects resting cleanly on y = 0
 * for the Gebeya Model View Studio and Product 3D Viewer.
 * Every BufferGeometry and Material is tracked and disposed cleanly on switch or teardown.
 */
export function buildStudioProceduralObject(
  type: ProceduralStudioObjectType,
  initialHex: string,
): StudioProceduralHandle {
  const root = new THREE.Group();
  root.name = `StudioObject_${type}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const tintMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  switch (type) {
    case 'jebena-carafe':
      buildJebenaCarafe(root, initialHex, trackGeo, trackMat, tintMaterials);
      break;
    case 'travertine-lamp':
      buildTravertineLamp(root, initialHex, trackGeo, trackMat, tintMaterials);
      break;
    case 'sculpted-stool':
      buildSculptedStool(root, initialHex, trackGeo, trackMat, tintMaterials);
      break;
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Ensure exact ground contact at y = 0 so the object rests cleanly on the travertine turntable
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  if (!bounds.isEmpty()) {
    const centerX = (bounds.min.x + bounds.max.x) * 0.5;
    const centerZ = (bounds.min.z + bounds.max.z) * 0.5;
    root.position.set(-centerX, -bounds.min.y, -centerZ);
    root.updateMatrixWorld(true);
  }

  return {
    scene: root,
    tintMaterials,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      geometries.length = 0;
      materials.length = 0;
      tintMaterials.length = 0;
    },
  };
}

function buildJebenaCarafe(
  root: THREE.Group,
  initialHex: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintMaterials: THREE.MeshStandardMaterial[],
): void {
  const clayMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialHex),
      roughness: 0.42,
      metalness: 0.06,
      clearcoat: 0.28,
      clearcoatRoughness: 0.36,
    }),
  );
  tintMaterials.push(clayMat);

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a259,
      metalness: 0.88,
      roughness: 0.24,
    }),
  );

  const reedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb99a69,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  // Woven reed resting ring (matot)
  const standRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.115, 0.024, 18, 48)),
    reedMat,
  );
  standRing.rotation.x = Math.PI / 2;
  standRing.position.y = 0.024;
  root.add(standRing);

  const standWrap = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.115, 0.026, 12, 36)),
    brassMat,
  );
  standWrap.rotation.x = Math.PI / 2;
  standWrap.scale.set(1, 1, 0.28);
  standWrap.position.y = 0.024;
  root.add(standWrap);

  // Lathe-turned spherical jebena belly, fluted waist collar, slender neck & flared pouring lip
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.085, 0.025),
    new THREE.Vector2(0.145, 0.075),
    new THREE.Vector2(0.175, 0.145),
    new THREE.Vector2(0.172, 0.215),
    new THREE.Vector2(0.135, 0.275),
    new THREE.Vector2(0.075, 0.315),
    new THREE.Vector2(0.056, 0.345),
    new THREE.Vector2(0.048, 0.43),
    new THREE.Vector2(0.044, 0.51),
    new THREE.Vector2(0.056, 0.555),
    new THREE.Vector2(0.068, 0.578),
    new THREE.Vector2(0.055, 0.582),
    new THREE.Vector2(0.036, 0.54),
    new THREE.Vector2(0.032, 0.44),
  ];
  const bodyGeo = trackGeo(new THREE.LatheGeometry(profile, 56));
  const bodyMesh = new THREE.Mesh(bodyGeo, clayMat);
  root.add(bodyMesh);

  // Hand-chased brass neck collar bands
  for (const yPos of [0.335, 0.356]) {
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.057, 0.0055, 12, 40)),
      brassMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = yPos;
    root.add(collar);
  }

  // Graceful curved pouring spout rising from shoulder
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.135, 0.215, 0),
    new THREE.Vector3(0.21, 0.28, 0),
    new THREE.Vector3(0.245, 0.385, 0),
    new THREE.Vector3(0.275, 0.465, 0),
  ]);
  const spoutGeo = trackGeo(new THREE.TubeGeometry(spoutCurve, 32, 0.017, 16, false));
  const spout = new THREE.Mesh(spoutGeo, clayMat);
  root.add(spout);

  const spoutTip = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.016, 0.004, 12, 24)),
    brassMat,
  );
  spoutTip.position.set(0.275, 0.466, 0);
  spoutTip.rotation.z = -0.35;
  spoutTip.rotation.y = Math.PI / 2;
  root.add(spoutTip);

  // Sculpted arched strap handle opposite spout
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.048, 0.48, 0),
    new THREE.Vector3(-0.155, 0.44, 0),
    new THREE.Vector3(-0.215, 0.315, 0),
    new THREE.Vector3(-0.158, 0.185, 0),
  ]);
  const handleGeo = trackGeo(new THREE.TubeGeometry(handleCurve, 36, 0.015, 14, false));
  const handle = new THREE.Mesh(handleGeo, clayMat);
  root.add(handle);

  // Conical ceremonial stopper lid with cast brass finial
  const lidGeo = trackGeo(new THREE.ConeGeometry(0.052, 0.078, 36));
  const lid = new THREE.Mesh(lidGeo, clayMat);
  lid.position.y = 0.608;
  root.add(lid);

  const finial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.016, 20, 16)),
    brassMat,
  );
  finial.position.y = 0.654;
  root.add(finial);
}

function buildTravertineLamp(
  root: THREE.Group,
  initialHex: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintMaterials: THREE.MeshStandardMaterial[],
): void {
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialHex),
      roughness: 0.72,
      metalness: 0.03,
    }),
  );
  tintMaterials.push(stoneMat);

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc59d55,
      metalness: 0.88,
      roughness: 0.24,
    }),
  );

  const shadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4ece0,
      emissive: 0x3a2a16,
      emissiveIntensity: 0.26,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const diffuserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e2,
      emissive: 0xffd79b,
      emissiveIntensity: 0.95,
      roughness: 0.3,
    }),
  );

  // Stepped circular travertine plinth foot
  const foot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.145, 0.158, 0.036, 48)),
    stoneMat,
  );
  foot.position.y = 0.018;
  root.add(foot);

  // Brass reveal ring above foot
  const footBrass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.136, 0.136, 0.012, 48)),
    brassMat,
  );
  footBrass.position.y = 0.042;
  root.add(footBrass);

  // Fluted architectural stone column body
  const coreColumn = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.105, 0.122, 0.29, 44)),
    stoneMat,
  );
  coreColumn.position.y = 0.193;
  root.add(coreColumn);

  const fluteGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.275, 14));
  const fluteCount = 16;
  for (let i = 0; i < fluteCount; i++) {
    const angle = (i / fluteCount) * Math.PI * 2;
    const flute = new THREE.Mesh(fluteGeo, stoneMat);
    flute.position.set(Math.cos(angle) * 0.112, 0.192, Math.sin(angle) * 0.112);
    root.add(flute);
  }

  // Tapered travertine shoulder cap + brushed brass neck stem
  const shoulder = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.114, 0.04, 44)),
    stoneMat,
  );
  shoulder.position.y = 0.355;
  root.add(shoulder);

  const brassStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.16, 28)),
    brassMat,
  );
  brassStem.position.y = 0.445;
  root.add(brassStem);

  // Warm illuminated inner glass diffuser bulb
  const bulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.048, 24, 20)),
    diffuserMat,
  );
  bulb.position.y = 0.49;
  root.add(bulb);

  // Tapered pleated linen drum shade
  const shade = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.168, 0.215, 0.245, 56, 1, true)),
    shadeMat,
  );
  shade.position.y = 0.51;
  root.add(shade);

  // Upper & lower brass trim rims on the shade
  const lowerTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.215, 0.0045, 10, 56)),
    brassMat,
  );
  lowerTrim.rotation.x = Math.PI / 2;
  lowerTrim.position.y = 0.388;
  root.add(lowerTrim);

  const upperTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.168, 0.0045, 10, 56)),
    brassMat,
  );
  upperTrim.rotation.x = Math.PI / 2;
  upperTrim.position.y = 0.632;
  root.add(upperTrim);

  // Cast brass spider spokes + sculptural ball finial
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.165, 8)),
      brassMat,
    );
    const a = (i / 3) * Math.PI * 2;
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = a;
    spoke.position.set(Math.cos(a) * 0.082, 0.62, Math.sin(a) * 0.082);
    root.add(spoke);
  }

  const finial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.017, 20, 16)),
    brassMat,
  );
  finial.position.y = 0.652;
  root.add(finial);
}

function buildSculptedStool(
  root: THREE.Group,
  initialHex: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  tintMaterials: THREE.MeshStandardMaterial[],
): void {
  const woodMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialHex),
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.42,
    }),
  );
  tintMaterials.push(woodMat);

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8a156,
      metalness: 0.88,
      roughness: 0.25,
    }),
  );

  // Lathe-turned concave dished saddle seat (berchuma silhouette)
  const seatProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.39),
    new THREE.Vector2(0.075, 0.394),
    new THREE.Vector2(0.145, 0.41),
    new THREE.Vector2(0.195, 0.432),
    new THREE.Vector2(0.212, 0.436),
    new THREE.Vector2(0.216, 0.412),
    new THREE.Vector2(0.196, 0.382),
    new THREE.Vector2(0.142, 0.365),
    new THREE.Vector2(0.095, 0.345),
    new THREE.Vector2(0.0, 0.34),
  ];
  const seatGeo = trackGeo(new THREE.LatheGeometry(seatProfile, 56));
  const seat = new THREE.Mesh(seatGeo, woodMat);
  root.add(seat);

  // Carved central hub beneath seat with inlaid brushed-brass waist band
  const hub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.092, 0.072, 0.068, 40)),
    woodMat,
  );
  hub.position.y = 0.312;
  root.add(hub);

  const brassInlay = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.086, 0.0055, 12, 44)),
    brassMat,
  );
  brassInlay.rotation.x = Math.PI / 2;
  brassInlay.position.y = 0.318;
  root.add(brassInlay);

  // Three curved splayed sculpted hardwood legs with brass foot ferrules
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cos * 0.072, 0.325, sin * 0.072),
      new THREE.Vector3(cos * 0.135, 0.245, sin * 0.135),
      new THREE.Vector3(cos * 0.178, 0.125, sin * 0.178),
      new THREE.Vector3(cos * 0.198, 0.018, sin * 0.198),
    ]);
    const legGeo = trackGeo(new THREE.TubeGeometry(curve, 28, 0.024, 16, false));
    const leg = new THREE.Mesh(legGeo, woodMat);
    root.add(leg);

    const ferrule = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.025, 0.022, 0.036, 20)),
      brassMat,
    );
    ferrule.position.set(cos * 0.198, 0.018, sin * 0.198);
    root.add(ferrule);
  }

  // Mortised circular hardwood stretcher ring connecting the three legs
  const stretcher = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.158, 0.016, 14, 48)),
    woodMat,
  );
  stretcher.rotation.x = Math.PI / 2;
  stretcher.position.y = 0.155;
  root.add(stretcher);

  const stretcherTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.158, 0.004, 10, 48)),
    brassMat,
  );
  stretcherTrim.rotation.x = Math.PI / 2;
  stretcherTrim.position.y = 0.171;
  root.add(stretcherTrim);
}
