/**
 * Reproducible glTF 2.0 binary (.glb) asset library generator for Gebeya 3D.
 * Produces 12 representative full-detail luxury product GLBs (2 per category)
 * plus 12 low-detail LOD GLBs, and writes public/assets/models/asset-register.json
 * and public/assets/models/manifest.json with exact file sizes and triangle budgets.
 *
 * All generated assets are original studio works dedicated to the public domain
 * under CC0 1.0 Universal (SPDX: CC0-1.0) with zero external dependencies.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Node.js minimal FileReader polyfill for Three.js GLTFExporter binary mode
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    result = null;
    onloadend = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onloadend?.({ target: this });
        })
        .catch((err) => {
          this.onerror?.(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onloadend?.({ target: this });
        })
        .catch((err) => {
          this.onerror?.(err);
        });
    }
  };
}

const MODELS_DIR = path.resolve(process.cwd(), 'public/assets/models');

function makePrimaryMat(name, hex, roughness, metalness) {
  return new THREE.MeshStandardMaterial({
    name: `primary_tint_${name}`,
    color: new THREE.Color(hex),
    roughness,
    metalness,
  });
}

function makeAccentMat(name, hex, roughness, metalness) {
  return new THREE.MeshStandardMaterial({
    name,
    color: new THREE.Color(hex),
    roughness,
    metalness,
  });
}

function countSceneStats(root) {
  let triangles = 0;
  let meshes = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshes++;
      const geo = obj.geometry;
      if (geo.index) {
        triangles += Math.floor(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangles += Math.floor(geo.attributes.position.count / 3);
      }
    }
  });
  return { triangles, meshes };
}

function normalizeBottomCenter(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const center = new THREE.Vector3();
  box.getCenter(center);
  group.position.set(-center.x, -box.min.y, -center.z);
  const wrapper = new THREE.Group();
  wrapper.name = group.name;
  wrapper.add(group);
  return wrapper;
}

// ---------- 12 Representative Product Model Builders ----------

function buildOvercoat(lod) {
  const seg = lod ? 12 : 24;
  const g = new THREE.Group();
  g.name = 'ShemmaOvercoat';
  const fabric = makePrimaryMat('fabric', '#EAE3D4', 0.84, 0.02);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.24, 0.9);
  const linen = makeAccentMat('neutral_mannequin', '#DDD4C6', 0.9, 0.0);
  const oak = makeAccentMat('neutral_oak', '#7D5C3E', 0.62, 0.04);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.12, seg), brass);
  pole.position.y = 0.56;
  g.add(pole);

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.04, seg), brass);
  flange.position.y = 0.02;
  g.add(flange);

  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.16, 0.02),
        new THREE.Vector2(0.21, 0.14),
        new THREE.Vector2(0.17, 0.34),
        new THREE.Vector2(0.23, 0.56),
        new THREE.Vector2(0.21, 0.72),
        new THREE.Vector2(0.075, 0.79),
        new THREE.Vector2(0.068, 0.88),
        new THREE.Vector2(0.0, 0.89),
      ],
      seg,
    ),
    linen,
  );
  torso.position.y = 0.88;
  torso.scale.set(1.06, 1, 0.78);
  g.add(torso);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.052, seg, Math.max(8, seg / 2)), oak);
  finial.position.y = 1.81;
  finial.scale.set(1, 1.25, 1);
  g.add(finial);

  const coat = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.28, 0.0),
        new THREE.Vector2(0.24, 0.36),
        new THREE.Vector2(0.195, 0.68),
        new THREE.Vector2(0.255, 0.94),
        new THREE.Vector2(0.235, 1.08),
        new THREE.Vector2(0.11, 1.15),
      ],
      seg,
    ),
    fabric,
  );
  coat.position.y = 0.52;
  coat.scale.set(1.12, 1, 0.84);
  g.add(coat);

  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.68, seg), fabric);
    sleeve.position.set(side * 0.28, 1.24, -0.01);
    sleeve.rotation.z = side * 0.14;
    g.add(sleeve);

    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.34, 0.03), fabric);
    lapel.position.set(side * 0.075, 1.48, 0.195);
    lapel.rotation.z = side * -0.24;
    lapel.rotation.y = side * 0.18;
    g.add(lapel);
  }

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 8, seg), fabric);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.12, 0.84, 1);
  belt.position.y = 1.18;
  g.add(belt);

  const tibebHem = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.014, 8, seg), brass);
  tibebHem.rotation.x = Math.PI / 2;
  tibebHem.scale.set(1.12, 0.84, 1);
  tibebHem.position.y = 0.55;
  g.add(tibebHem);

  return normalizeBottomCenter(g);
}

function buildBlazer(lod) {
  const seg = lod ? 12 : 24;
  const g = new THREE.Group();
  g.name = 'ObsidianBlazer';
  const wool = makePrimaryMat('wool', '#24211E', 0.78, 0.03);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.22, 0.92);
  const linen = makeAccentMat('neutral_mannequin', '#DDD4C6', 0.9, 0.0);
  const oak = makeAccentMat('neutral_oak', '#7D5C3E', 0.62, 0.04);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.12, seg), brass);
  pole.position.y = 0.56;
  g.add(pole);

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.04, seg), brass);
  flange.position.y = 0.02;
  g.add(flange);

  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.16, 0.02),
        new THREE.Vector2(0.2, 0.2),
        new THREE.Vector2(0.18, 0.45),
        new THREE.Vector2(0.23, 0.7),
        new THREE.Vector2(0.075, 0.8),
        new THREE.Vector2(0.068, 0.88),
      ],
      seg,
    ),
    linen,
  );
  torso.position.y = 0.88;
  torso.scale.set(1.06, 1, 0.78);
  g.add(torso);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.052, seg, Math.max(8, seg / 2)), oak);
  finial.position.y = 1.8;
  g.add(finial);

  const jacket = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.225, 0.0),
        new THREE.Vector2(0.185, 0.28),
        new THREE.Vector2(0.25, 0.56),
        new THREE.Vector2(0.23, 0.72),
        new THREE.Vector2(0.11, 0.78),
      ],
      seg,
    ),
    wool,
  );
  jacket.position.y = 0.89;
  jacket.scale.set(1.12, 1, 0.84);
  g.add(jacket);

  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.62, seg), wool);
    sleeve.position.set(side * 0.28, 1.24, -0.01);
    sleeve.rotation.z = side * 0.14;
    g.add(sleeve);

    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.03), wool);
    lapel.position.set(side * 0.078, 1.48, 0.195);
    lapel.rotation.z = side * -0.25;
    lapel.rotation.y = side * 0.18;
    g.add(lapel);
  }

  const btnGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10);
  for (let row = 0; row < 3; row++) {
    for (const side of [-1, 1]) {
      const btn = new THREE.Mesh(btnGeo, brass);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(side * 0.068, 1.24 - row * 0.1, 0.215);
      g.add(btn);
    }
  }

  return normalizeBottomCenter(g);
}

function buildSaddleTote(lod) {
  const seg = lod ? 10 : 20;
  const g = new THREE.Group();
  g.name = 'LalibelaSaddleTote';
  const leather = makePrimaryMat('leather', '#9E6238', 0.44, 0.04);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.22, 0.92);

  const shape = new THREE.Shape();
  shape.moveTo(-0.24, 0);
  shape.lineTo(0.24, 0);
  shape.lineTo(0.28, 0.38);
  shape.lineTo(-0.28, 0.38);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: lod ? 1 : 3,
  });
  bodyGeo.translate(0, 0.025, -0.08);
  g.add(new THREE.Mesh(bodyGeo, leather));

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.045, 0.195), leather);
  collar.position.y = 0.39;
  g.add(collar);

  for (const zOff of [-0.075, 0.075]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0.38, zOff),
      new THREE.Vector3(-0.11, 0.56, zOff),
      new THREE.Vector3(0, 0.62, zOff),
      new THREE.Vector3(0.11, 0.56, zOff),
      new THREE.Vector3(0.12, 0.38, zOff),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, seg, 0.014, 8, false), leather));
  }

  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.058, 0.018), brass);
  clasp.position.set(0, 0.31, 0.105);
  g.add(clasp);

  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.026), brass);
  knob.position.set(0, 0.31, 0.118);
  g.add(knob);

  const footGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.02, 8);
  for (const fx of [-0.19, 0.19]) {
    for (const fz of [-0.06, 0.06]) {
      const foot = new THREE.Mesh(footGeo, brass);
      foot.position.set(fx, 0.01, fz);
      g.add(foot);
    }
  }

  return normalizeBottomCenter(g);
}

function buildWeekender(lod) {
  const seg = lod ? 10 : 20;
  const g = new THREE.Group();
  g.name = 'HeritageWeekender';
  const leather = makePrimaryMat('leather', '#3A241A', 0.42, 0.05);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.22, 0.92);
  const basalt = makeAccentMat('neutral_base', '#262320', 0.72, 0.05);

  const mainBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.38, lod ? 6 : 10, seg), leather);
  mainBody.rotation.z = Math.PI / 2;
  mainBody.scale.set(1.0, 1.0, 0.88);
  mainBody.position.y = 0.195;
  g.add(mainBody);

  const basePad = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.036, 0.27), basalt);
  basePad.position.y = 0.022;
  g.add(basePad);

  for (const sx of [-0.15, 0.15]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 8, seg), leather);
    strap.rotation.y = Math.PI / 2;
    strap.scale.set(0.89, 1.02, 1);
    strap.position.set(sx, 0.195, 0);
    g.add(strap);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.044, 0.022), brass);
    buckle.position.set(sx, 0.22, 0.165);
    g.add(buckle);
  }

  for (const zOff of [-0.07, 0.07]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.34, zOff),
      new THREE.Vector3(-0.11, 0.48, zOff),
      new THREE.Vector3(0, 0.52, zOff),
      new THREE.Vector3(0.11, 0.48, zOff),
      new THREE.Vector3(0.14, 0.34, zOff),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, seg, 0.015, 8, false), leather));
  }

  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.014, 0.022), brass);
  zip.position.y = 0.372;
  g.add(zip);

  return normalizeBottomCenter(g);
}

function buildChelseaBootPair(lod) {
  const seg = lod ? 10 : 18;
  const g = new THREE.Group();
  g.name = 'EntotoChelseaBootPair';
  const leather = makePrimaryMat('calfskin', '#874824', 0.3, 0.06);
  const oak = makeAccentMat('neutral_heel', '#6E4C2F', 0.58, 0.05);
  const soleMat = makeAccentMat('neutral_sole', '#221E1B', 0.65, 0.04);
  const stone = makeAccentMat('neutral_riser', '#E6DFD3', 0.72, 0.02);

  const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.36), stone);
  step.position.set(0.15, 0.045, -0.04);
  g.add(step);

  const makeBoot = () => {
    const b = new THREE.Group();
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.042, 0.092), oak);
    heel.position.set(0, 0.021, -0.09);
    b.add(heel);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.018, 0.29), soleMat);
    sole.position.set(0, 0.046, 0.005);
    b.add(sole);
    const vamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.14, 6, seg), leather);
    vamp.rotation.x = Math.PI / 2;
    vamp.scale.set(1.0, 1.0, 0.78);
    vamp.position.set(0, 0.092, 0.045);
    b.add(vamp);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.21, seg), leather);
    shaft.position.set(0, 0.19, -0.06);
    shaft.rotation.x = -0.08;
    b.add(shaft);
    for (const side of [-1, 1]) {
      const gore = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.055), soleMat);
      gore.position.set(side * 0.051, 0.2, -0.058);
      b.add(gore);
    }
    return b;
  };

  const left = makeBoot();
  left.position.set(-0.14, 0, 0.06);
  left.rotation.y = 0.22;
  g.add(left);

  const right = makeBoot();
  right.position.set(0.15, 0.09, -0.03);
  right.rotation.y = -0.34;
  g.add(right);

  return normalizeBottomCenter(g);
}

function buildCourtSneakerPair(lod) {
  const seg = lod ? 10 : 18;
  const g = new THREE.Group();
  g.name = 'AlabasterCourtSneakerPair';
  const upperMat = makePrimaryMat('upper', '#ECE8DF', 0.42, 0.02);
  const gumMat = makeAccentMat('neutral_gum_sole', '#C29B6B', 0.72, 0.0);
  const oak = makeAccentMat('neutral_heel_tab', '#8B6849', 0.58, 0.04);
  const laceMat = makeAccentMat('neutral_laces', '#F5F1E8', 0.85, 0.0);
  const stone = makeAccentMat('neutral_riser', '#E6DFD3', 0.72, 0.02);

  const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.34), stone);
  wedge.position.set(-0.15, 0.04, -0.05);
  g.add(wedge);

  const makeShoe = () => {
    const s = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.032, 0.285), gumMat);
    sole.position.set(0, 0.016, 0);
    s.add(sole);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.145, 6, seg), upperMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.02, 1.0, 0.75);
    upper.position.set(0, 0.064, 0.015);
    s.add(upper);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.075, seg), upperMat);
    collar.position.set(0, 0.09, -0.068);
    s.add(collar);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.08, 0.018), upperMat);
    tongue.position.set(0, 0.11, -0.008);
    tongue.rotation.x = 0.42;
    s.add(tongue);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.042, 0.018), oak);
    tab.position.set(0, 0.104, -0.12);
    s.add(tab);
    for (let i = 0; i < 4; i++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.008, 0.012), laceMat);
      lace.position.set(0, 0.095 - i * 0.006, 0.01 + i * 0.024);
      s.add(lace);
    }
    return s;
  };

  const shoeA = makeShoe();
  shoeA.position.set(-0.15, 0.08, -0.05);
  shoeA.rotation.y = 0.35;
  g.add(shoeA);

  const shoeB = makeShoe();
  shoeB.position.set(0.15, 0, 0.06);
  shoeB.rotation.y = -0.25;
  g.add(shoeB);

  return normalizeBottomCenter(g);
}

function buildSolsticeCuff(lod) {
  const seg = lod ? 14 : 32;
  const g = new THREE.Group();
  g.name = 'SolsticeGoldCuff';
  const gold = makePrimaryMat('gold', '#CFA657', 0.2, 0.94);
  const stone = makeAccentMat('neutral_riser', '#E6DFD3', 0.72, 0.02);
  const velvet = makeAccentMat('neutral_velvet', '#1B1917', 0.92, 0.02);

  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.16, seg), stone);
  riser.position.y = 0.08;
  g.add(riser);

  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.19, seg), velvet);
  cushion.rotation.z = Math.PI / 2;
  cushion.position.y = 0.21;
  g.add(cushion);

  const cuff = new THREE.Group();
  cuff.position.set(0, 0.23, 0);
  cuff.rotation.set(0.32, 0.4, 0.12);

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 12, seg, Math.PI * 1.52), gold);
  arc.scale.set(1, 1, 1.45);
  cuff.add(arc);

  const capGeo = new THREE.SphereGeometry(0.023, 10, 10);
  const capA = new THREE.Mesh(capGeo, gold);
  capA.position.set(0.095, 0, 0);
  cuff.add(capA);

  const endAngle = Math.PI * 1.52;
  const capB = new THREE.Mesh(capGeo, gold);
  capB.position.set(Math.cos(endAngle) * 0.095, Math.sin(endAngle) * 0.095, 0);
  cuff.add(capB);

  g.add(cuff);
  return normalizeBottomCenter(g);
}

function buildOnyxSignet(lod) {
  const seg = lod ? 14 : 32;
  const g = new THREE.Group();
  g.name = 'AxumOnyxSignetRing';
  const gold = makePrimaryMat('gold', '#C79E4F', 0.22, 0.94);
  const onyx = makeAccentMat('accent_onyx', '#100F0E', 0.08, 0.1);
  const stone = makeAccentMat('neutral_riser', '#E6DFD3', 0.72, 0.02);
  const velvet = makeAccentMat('neutral_velvet', '#1B1917', 0.92, 0.02);

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), stone);
  block.position.y = 0.07;
  g.add(block);

  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.062, 0.12, seg), velvet);
  cone.position.y = 0.19;
  g.add(cone);

  const ring = new THREE.Group();
  ring.position.set(0, 0.27, 0);
  ring.rotation.set(-0.35, 0.45, 0);

  ring.add(new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.017, 12, seg), gold));

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.036, 0.074), gold);
  bezel.position.set(0, 0.074, 0);
  ring.add(bezel);

  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.056), onyx);
  tablet.position.set(0, 0.092, 0);
  ring.add(tablet);

  g.add(ring);
  return normalizeBottomCenter(g);
}

function buildCeramicAmphora(lod) {
  const seg = lod ? 14 : 32;
  const g = new THREE.Group();
  g.name = 'RiftStonewareAmphora';
  const clay = makePrimaryMat('clay', '#B87A52', 0.82, 0.02);
  const slip = makeAccentMat('neutral_slip', '#E9E2D6', 0.76, 0.02);
  const trayMat = makeAccentMat('neutral_tray', '#DFD7CA', 0.74, 0.02);

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.032, seg), trayMat);
  tray.position.y = 0.016;
  g.add(tray);

  const amphora = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.11, 0.0),
        new THREE.Vector2(0.18, 0.12),
        new THREE.Vector2(0.21, 0.28),
        new THREE.Vector2(0.16, 0.42),
        new THREE.Vector2(0.085, 0.52),
        new THREE.Vector2(0.105, 0.58),
        new THREE.Vector2(0.082, 0.58),
      ],
      seg,
    ),
    clay,
  );
  amphora.position.set(-0.04, 0.032, 0);
  g.add(amphora);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.12, seg), slip);
  neck.position.set(-0.04, 0.5, 0);
  g.add(neck);

  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04 + side * 0.1, 0.5, 0),
      new THREE.Vector3(-0.04 + side * 0.22, 0.44, 0),
      new THREE.Vector3(-0.04 + side * 0.2, 0.3, 0),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, lod ? 8 : 16, 0.015, 8, false), clay));
  }

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, seg, Math.max(8, seg / 2)), slip);
  orb.position.set(0.19, 0.105, 0.09);
  g.add(orb);

  return normalizeBottomCenter(g);
}

function buildTravertineBowlSet(lod) {
  const seg = lod ? 14 : 32;
  const g = new THREE.Group();
  g.name = 'TravertineBowlSet';
  const stone = makePrimaryMat('stone', '#DFD5C6', 0.68, 0.03);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.24, 0.9);
  const clay = makeAccentMat('accent_terracotta', '#A46A49', 0.8, 0.02);

  // Footed centerpiece bowl
  const bowl = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.11, 0.0),
        new THREE.Vector2(0.09, 0.08),
        new THREE.Vector2(0.26, 0.14),
        new THREE.Vector2(0.28, 0.21),
        new THREE.Vector2(0.25, 0.21),
        new THREE.Vector2(0.22, 0.14),
        new THREE.Vector2(0.0, 0.1),
      ],
      seg,
    ),
    stone,
  );
  bowl.position.set(-0.05, 0, 0);
  g.add(bowl);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.008, 8, seg), brass);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(-0.05, 0.21, 0);
  g.add(rim);

  // Companion sculptural canister
  const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.24, seg), clay);
  canister.position.set(0.23, 0.12, -0.08);
  g.add(canister);

  const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), brass);
  lidKnob.position.set(0.23, 0.255, -0.08);
  g.add(lidKnob);

  return normalizeBottomCenter(g);
}

function buildAtelierTimepiece(lod) {
  const seg = lod ? 14 : 28;
  const g = new THREE.Group();
  g.name = 'AureliusBrassWatch';
  const caseMat = makePrimaryMat('case', '#C7A15A', 0.22, 0.92);
  const dialMat = makeAccentMat('accent_dial', '#F4EEE2', 0.45, 0.05);
  const strapMat = makeAccentMat('accent_strap', '#6B3E22', 0.48, 0.02);
  const standMat = makeAccentMat('neutral_stand', '#E6DFD3', 0.72, 0.02);
  const velvet = makeAccentMat('neutral_velvet', '#1B1917', 0.92, 0.02);
  const handMat = makeAccentMat('accent_hand', '#23201D', 0.35, 0.5);

  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.22), standMat);
  stand.position.y = 0.05;
  g.add(stand);

  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.09, seg), velvet);
  cushion.rotation.z = Math.PI / 2;
  cushion.position.set(0, 0.2, 0);
  g.add(cushion);

  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 10, seg), strapMat);
  strap.rotation.y = Math.PI / 2;
  strap.scale.set(1, 1.04, 1.9);
  strap.position.set(0, 0.2, 0);
  g.add(strap);

  const watch = new THREE.Group();
  watch.position.set(0, 0.235, 0.075);
  watch.rotation.x = -0.35;

  const caseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, seg), caseMat);
  caseBody.rotation.x = Math.PI / 2;
  watch.add(caseBody);

  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.058, seg), dialMat);
  dial.position.z = 0.013;
  watch.add(dial);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.018, 10), caseMat);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.074, 0, 0);
  watch.add(crown);

  const handA = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.036, 0.002), handMat);
  handA.position.set(0.008, 0.012, 0.016);
  handA.rotation.z = -0.5;
  watch.add(handA);

  const handB = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.044, 0.002), caseMat);
  handB.position.set(-0.014, 0.01, 0.017);
  handB.rotation.z = 0.85;
  watch.add(handB);

  g.add(watch);
  return normalizeBottomCenter(g);
}

function buildHorizonSunglasses(lod) {
  const seg = lod ? 12 : 24;
  const g = new THREE.Group();
  g.name = 'HorizonAcetateSunglasses';
  const frameMat = makePrimaryMat('acetate', '#3A281E', 0.28, 0.08);
  const lensMat = makeAccentMat('accent_lens', '#2A2520', 0.12, 0.25);
  const brass = makeAccentMat('accent_brass', '#C69F59', 0.22, 0.92);
  const standMat = makeAccentMat('neutral_stand', '#E6DFD3', 0.72, 0.02);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.16), standMat);
  plinth.position.y = 0.025;
  g.add(plinth);

  const glasses = new THREE.Group();
  glasses.position.set(0, 0.11, 0.02);
  glasses.rotation.x = -0.12;

  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 10, seg), frameMat);
    rim.position.set(side * 0.056, 0, 0.045);
    rim.scale.set(1.12, 0.92, 1);
    glasses.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, seg), lensMat);
    lens.position.set(side * 0.056, 0, 0.045);
    lens.scale.set(1.1, 0.9, 1);
    glasses.add(lens);

    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.155), frameMat);
    temple.position.set(side * 0.105, 0.01, -0.032);
    glasses.add(temple);

    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.014), brass);
    hinge.position.set(side * 0.104, 0.01, 0.045);
    glasses.add(hinge);
  }

  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.032, 8), brass);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.008, 0.046);
  glasses.add(bridge);

  g.add(glasses);
  return normalizeBottomCenter(g);
}

const MODEL_SPECS = [
  {
    name: 'Shemma Tailored Overcoat',
    slug: 'shemma-overcoat',
    category: 'fashion',
    builder: buildOvercoat,
  },
  {
    name: 'Obsidian Architectural Blazer',
    slug: 'obsidian-blazer',
    category: 'fashion',
    builder: buildBlazer,
  },
  {
    name: 'Lalibela Architectural Tote',
    slug: 'saddle-tote',
    category: 'leather-goods',
    builder: buildSaddleTote,
  },
  {
    name: 'Heritage Leather Weekender',
    slug: 'travel-weekender',
    category: 'leather-goods',
    builder: buildWeekender,
  },
  {
    name: 'Entoto Burnished Chelsea Boot',
    slug: 'chelsea-boot',
    category: 'footwear',
    builder: buildChelseaBootPair,
  },
  {
    name: 'Alabaster Court Sneaker',
    slug: 'court-sneaker',
    category: 'footwear',
    builder: buildCourtSneakerPair,
  },
  {
    name: 'Solstice Sculpted Gold Cuff',
    slug: 'solstice-cuff',
    category: 'fine-jewelry',
    builder: buildSolsticeCuff,
  },
  {
    name: 'Axum Onyx Signet Ring',
    slug: 'onyx-signet-ring',
    category: 'fine-jewelry',
    builder: buildOnyxSignet,
  },
  {
    name: 'Rift Stoneware Amphora',
    slug: 'ceramic-amphora',
    category: 'home-objects',
    builder: buildCeramicAmphora,
  },
  {
    name: 'Sculpted Travertine Bowl Set',
    slug: 'travertine-bowl-set',
    category: 'home-objects',
    builder: buildTravertineBowlSet,
  },
  {
    name: 'Aurelius Brass Automatic Watch',
    slug: 'atelier-timepiece',
    category: 'accessories',
    builder: buildAtelierTimepiece,
  },
  {
    name: 'Horizon Acetate Sunglasses',
    slug: 'horizon-sunglasses',
    category: 'accessories',
    builder: buildHorizonSunglasses,
  },
];

async function exportGlb(scene) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(Buffer.from(result));
        } else {
          reject(new Error('Expected binary ArrayBuffer from GLTFExporter'));
        }
      },
      reject,
      { binary: true, onlyVisible: true, truncateDrawRange: true },
    );
  });
}

async function main() {
  await fs.mkdir(MODELS_DIR, { recursive: true });
  const registerEntries = [];

  for (const spec of MODEL_SPECS) {
    const fullGroup = spec.builder(false);
    const lodGroup = spec.builder(true);

    const fullStats = countSceneStats(fullGroup);
    const lodStats = countSceneStats(lodGroup);

    const fullBuf = await exportGlb(fullGroup);
    const lodBuf = await exportGlb(lodGroup);

    const filename = `${spec.slug}.glb`;
    const lodFilename = `${spec.slug}.lod.glb`;

    await fs.writeFile(path.join(MODELS_DIR, filename), fullBuf);
    await fs.writeFile(path.join(MODELS_DIR, lodFilename), lodBuf);

    registerEntries.push({
      assetName: spec.name,
      filename,
      lodFilename,
      url: `/assets/models/${filename}`,
      lodUrl: `/assets/models/${lodFilename}`,
      category: spec.category,
      sourceUrl: 'local://scripts/generate-glb-library.mjs',
      creator: 'Gebeya 3D Studio (Original Parametric glTF 2.0 Library)',
      license: 'CC0 1.0 Universal (Public Domain Dedication)',
      spdxId: 'CC0-1.0',
      attributionRequirements: 'None required (CC0-1.0 public domain dedication)',
      fileSizeBytes: fullBuf.byteLength,
      lodFileSizeBytes: lodBuf.byteLength,
      triangleCount: fullStats.triangles,
      lodTriangleCount: lodStats.triangles,
      meshCount: fullStats.meshes,
      modelVersion: '1.0.0',
      optimizationStatus:
        'Optimized binary glTF 2.0 with indexed geometry, bottom-center pivot, named primary_tint PBR materials, and companion low-poly LOD variant',
    });
  }

  const registerPayload = {
    schemaVersion: '1.0.0',
    generatedAt: '2026-11-22',
    totalAssets: registerEntries.length,
    decoders: {
      draco: '/assets/decoders/draco/',
      ktx2Basis: '/assets/decoders/basis/',
      meshopt: 'bundled (three/addons/libs/meshopt_decoder.module.js)',
    },
    assets: registerEntries,
  };

  await fs.writeFile(
    path.join(MODELS_DIR, 'asset-register.json'),
    JSON.stringify(registerPayload, null, 2) + '\n',
  );

  const manifestPayload = {
    assetVersion: '2.0.0',
    basePath: '/assets',
    folders: {
      models: '/assets/models',
      decoders: '/assets/decoders',
      products: '/assets/products',
      textures: '/assets/textures',
      environments: '/assets/environments',
    },
    registerUrl: '/assets/models/asset-register.json',
    totalGlbModels: registerEntries.length,
    totalLodModels: registerEntries.length,
    proceduralFallbacksEnabled: true,
    models: registerEntries.map((e) => ({
      name: e.assetName,
      category: e.category,
      url: e.url,
      lodUrl: e.lodUrl,
      spdxId: e.spdxId,
      fileSizeBytes: e.fileSizeBytes,
    })),
  };

  await fs.writeFile(
    path.join(MODELS_DIR, 'manifest.json'),
    JSON.stringify(manifestPayload, null, 2) + '\n',
  );

  console.log(`Generated ${registerEntries.length} full GLB + ${registerEntries.length} LOD GLB assets.`);
  for (const e of registerEntries) {
    console.log(
      `  ${e.category.padEnd(14)} ${e.filename.padEnd(26)} ${(e.fileSizeBytes / 1024).toFixed(1)} KB (${e.triangleCount} tris) | LOD ${(e.lodFileSizeBytes / 1024).toFixed(1)} KB (${e.lodTriangleCount} tris)`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
