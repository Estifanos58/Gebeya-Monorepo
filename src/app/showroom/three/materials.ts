import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface ShowroomMaterials {
  floorStone: THREE.MeshStandardMaterial;
  wallTravertine: THREE.MeshStandardMaterial;
  plinthTravertine: THREE.MeshStandardMaterial;
  darkBasalt: THREE.MeshStandardMaterial;
  warmOak: THREE.MeshStandardMaterial;
  brushedBrass: THREE.MeshPhysicalMaterial;
  brassInlay: THREE.MeshPhysicalMaterial;
  linenMannequin: THREE.MeshStandardMaterial;
  velvetObsidian: THREE.MeshPhysicalMaterial;
  vitrineGlass: THREE.MeshPhysicalMaterial;
  skylightEmissive: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  foliageOlive: THREE.MeshStandardMaterial;
  ceramicUrn: THREE.MeshStandardMaterial;
  all: THREE.Material[];
  dispose: () => void;
}

export function createShowroomMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): ShowroomMaterials {
  const floorStone = new THREE.MeshStandardMaterial({
    color: 0xf4eee4,
    map: textures.floorTileAlbedo,
    roughnessMap: textures.floorTileRoughness,
    bumpMap: textures.travertineBump,
    bumpScale: 0.008,
    roughness: 0.42,
    metalness: 0.04,
    envMapIntensity: 0.72,
  });

  const wallTravertine = new THREE.MeshStandardMaterial({
    color: 0xf1ebe0,
    map: textures.travertineAlbedo,
    bumpMap: textures.travertineBump,
    bumpScale: 0.015,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.45,
  });

  const plinthTravertine = new THREE.MeshStandardMaterial({
    color: 0xe9e1d4,
    map: textures.travertineAlbedo,
    bumpMap: textures.travertineBump,
    bumpScale: 0.012,
    roughness: 0.62,
    metalness: 0.03,
    envMapIntensity: 0.55,
  });

  const darkBasalt = new THREE.MeshStandardMaterial({
    color: 0x221f1c,
    bumpMap: textures.travertineBump,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.08,
    envMapIntensity: 0.65,
  });

  const warmOak = new THREE.MeshStandardMaterial({
    color: 0xa47b54,
    map: textures.oakAlbedo,
    bumpMap: textures.oakBump,
    bumpScale: 0.012,
    roughness: 0.58,
    metalness: 0.04,
    envMapIntensity: 0.6,
  });

  const brushedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xc9a259,
    metalness: 0.92,
    roughness: 0.24,
    roughnessMap: textures.brassRoughness,
    anisotropy: isSoftwareGl ? 0 : 0.7,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.25,
  });

  const brassInlay = new THREE.MeshPhysicalMaterial({
    color: 0xc69e55,
    metalness: 0.9,
    roughness: 0.28,
    roughnessMap: textures.brassRoughness,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    envMapIntensity: 1.15,
  });

  const linenMannequin = new THREE.MeshStandardMaterial({
    color: 0xe3dacb,
    bumpMap: textures.fabricBump,
    bumpScale: 0.015,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.3,
  });

  const velvetObsidian = new THREE.MeshPhysicalMaterial({
    color: 0x1d1a17,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.75,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0x52483c),
  });

  const vitrineGlass = new THREE.MeshPhysicalMaterial({
    color: 0xfbfaf7,
    metalness: 0.0,
    roughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.24 : 1.0,
    ior: 1.52,
    thickness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    envMapIntensity: 1.3,
  });

  const skylightEmissive = new THREE.MeshBasicMaterial({
    color: 0xfff8ec,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const foliageOlive = new THREE.MeshStandardMaterial({
    color: 0x5c6952,
    roughness: 0.72,
    metalness: 0.02,
  });

  const ceramicUrn = new THREE.MeshStandardMaterial({
    color: 0xd9cfc0,
    bumpMap: textures.travertineBump,
    bumpScale: 0.014,
    roughness: 0.78,
    metalness: 0.02,
  });

  const all: THREE.Material[] = [
    floorStone,
    wallTravertine,
    plinthTravertine,
    darkBasalt,
    warmOak,
    brushedBrass,
    brassInlay,
    linenMannequin,
    velvetObsidian,
    vitrineGlass,
    skylightEmissive,
    contactShadow,
    foliageOlive,
    ceramicUrn,
  ];

  return {
    floorStone,
    wallTravertine,
    plinthTravertine,
    darkBasalt,
    warmOak,
    brushedBrass,
    brassInlay,
    linenMannequin,
    velvetObsidian,
    vitrineGlass,
    skylightEmissive,
    contactShadow,
    foliageOlive,
    ceramicUrn,
    all,
    dispose: () => {
      for (const mat of all) {
        mat.dispose();
      }
    },
  };
}

const _tintTarget = new THREE.Color();
const _tintWhite = new THREE.Color(0xffffff);

/**
 * Applies a colorway variant swatch to cloned PBR materials without crushing or
 * washing out baked photographic/artist diffuse maps on real-world 3D scans.
 * - On textured real-world PBR materials (`mat.map`): preserves natural studio
 *   photographic color (`#FFFFFF` multiplier) for primary/default variants or
 *   bright ivory swatches, and applies a gentle 32% harmonic glaze for secondary swatches.
 * - On untextured solid materials (`!mat.map`): applies the exact swatch hex.
 */
export function applyPhotorealisticVariantTint(
  materials: readonly THREE.MeshStandardMaterial[],
  tintHex: string,
  preserveOriginalColor = false,
): void {
  _tintTarget.set(tintHex);
  const lum =
    _tintTarget.r * 0.299 + _tintTarget.g * 0.587 + _tintTarget.b * 0.114;

  for (const mat of materials) {
    if (mat.map) {
      if (preserveOriginalColor || lum > 0.8) {
        mat.color.copy(_tintWhite);
      } else {
        mat.color.copy(_tintWhite).lerp(_tintTarget, 0.32);
      }
    } else {
      mat.color.copy(_tintTarget);
    }
    mat.needsUpdate = true;
  }
}

