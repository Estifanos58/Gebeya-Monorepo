import * as THREE from 'three';

export interface ProceduralTextureSet {
  travertineAlbedo: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  floorTileAlbedo: THREE.CanvasTexture;
  floorTileRoughness: THREE.CanvasTexture;
  oakAlbedo: THREE.CanvasTexture;
  oakBump: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  all: THREE.Texture[];
}

function configureTexture(
  texture: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createTravertineCanvases(): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  if (!ctx || !bCtx) {
    return { albedo, bump };
  }

  // Base warm limestone tone
  ctx.fillStyle = '#ECE6DC';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle horizontal sedimentary travertine veins
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 160; i++) {
    const y = rand() * size;
    const h = 1.5 + rand() * 8;
    const warm = rand() > 0.45;
    const alpha = 0.04 + rand() * 0.09;
    ctx.fillStyle = warm
      ? `rgba(189, 174, 151, ${alpha.toFixed(3)})`
      : `rgba(255, 252, 246, ${alpha.toFixed(3)})`;

    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      const wave = Math.sin(x * 0.018 + i) * 3.5 + (rand() - 0.5) * 2;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(size, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();

    // Matching subtle porous pockets in bump map
    const bShade = warm ? 112 : 144;
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.14)`;
    bCtx.fillRect(0, y, size, h * 0.7);
  }

  // Natural travertine micro-pores
  for (let i = 0; i < 600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 14;
    const h = 1 + rand() * 2;
    ctx.fillStyle = `rgba(165, 150, 129, ${(0.05 + rand() * 0.08).toFixed(3)})`;
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = 'rgba(72, 72, 72, 0.25)';
    bCtx.fillRect(x, y, w, h);
  }

  return { albedo, bump };
}

function createFloorTileCanvases(baseTravertine: HTMLCanvasElement): {
  albedo: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const roughness = document.createElement('canvas');
  roughness.width = size;
  roughness.height = size;
  const rCtx = roughness.getContext('2d');
  if (!ctx || !rCtx) {
    return { albedo, roughness };
  }
  ctx.drawImage(baseTravertine, 0, 0);
  // Honed semi-matte limestone (~0.34 roughness = #575757)
  rCtx.fillStyle = '#5C5C5C';
  rCtx.fillRect(0, 0, size, size);

  // Subtle variation between large 2x2 architectural stone slabs
  const slabTints = [
    'rgba(255, 252, 247, 0.06)',
    'rgba(182, 168, 146, 0.06)',
    'rgba(195, 181, 160, 0.05)',
    'rgba(250, 245, 238, 0.05)',
  ];
  const roughShades = ['#565656', '#626262', '#5B5B5B', '#525252'];
  const half = size / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const idx = row * 2 + col;
      ctx.fillStyle = slabTints[idx];
      ctx.fillRect(col * half, row * half, half, half);
      rCtx.fillStyle = roughShades[idx];
      rCtx.fillRect(col * half, row * half, half, half);
    }
  }

  // Fine architectural mortar seams
  ctx.strokeStyle = 'rgba(136, 123, 105, 0.36)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(half, 0);
  ctx.lineTo(half, size);
  ctx.moveTo(0, half);
  ctx.lineTo(size, half);
  ctx.stroke();

  // Grout seams are rougher than honed stone
  rCtx.strokeStyle = '#C8C8C8';
  rCtx.lineWidth = 3;
  rCtx.strokeRect(1, 1, size - 2, size - 2);
  rCtx.beginPath();
  rCtx.moveTo(half, 0);
  rCtx.lineTo(half, size);
  rCtx.moveTo(0, half);
  rCtx.lineTo(size, half);
  rCtx.stroke();

  return { albedo, roughness };
}

function createOakCanvases(): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  if (!ctx || !bCtx) {
    return { albedo, bump };
  }

  ctx.fillStyle = '#8A6748';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4201;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const y = rand() * size;
    const h = 1 + rand() * 3.5;
    const dark = rand() > 0.35;
    ctx.fillStyle = dark
      ? `rgba(68, 46, 29, ${(0.06 + rand() * 0.14).toFixed(3)})`
      : `rgba(176, 138, 102, ${(0.05 + rand() * 0.1).toFixed(3)})`;
    ctx.fillRect(0, y, size, h);

    bCtx.fillStyle = dark ? 'rgba(95,95,95,0.22)' : 'rgba(155,155,155,0.18)';
    bCtx.fillRect(0, y, size, h);
  }

  // Plank seams
  ctx.strokeStyle = 'rgba(52, 34, 21, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  return { albedo, bump };
}

function createBrushedBrassRoughness(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#3E3E3E';
  ctx.fillRect(0, 0, size, size);

  let seed = 7711;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 500; i++) {
    const y = rand() * size;
    const shade = Math.floor(45 + rand() * 48);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(0, y, size, 1);
  }
  return canvas;
}

function createMicroGrainCanvas(mode: 'leather' | 'fabric'): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = mode === 'leather' ? 9123 : 5519;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (mode === 'leather') {
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 2.4;
      const shade = Math.floor(96 + rand() * 64);
      ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Crisp cross-woven cotton twill
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const checker = ((x + y) / 4) % 2 === 0;
        const shade = checker ? 148 : 108;
        ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }
  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 12, half, half, half);
  grad.addColorStop(0, 'rgba(28, 22, 16, 0.42)');
  grad.addColorStop(0.55, 'rgba(28, 22, 16, 0.18)');
  grad.addColorStop(1, 'rgba(28, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createSignageTexture(
  title: string,
  subtitle: string,
  variant: 'light' | 'dark',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (variant === 'dark') {
    ctx.fillStyle = '#1B1917';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#C49F5B';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, width - 36, height - 36);
  } else {
    ctx.fillStyle = '#F2ECE2';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#B08948';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, width - 36, height - 36);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = variant === 'dark' ? '#F5EFE6' : '#1E1B18';
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(title, width / 2, height * 0.44);

  ctx.fillStyle = variant === 'dark' ? '#C7A25D' : '#7A6136';
  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, width / 2, height * 0.74);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  const trav = createTravertineCanvases();
  const floor = createFloorTileCanvases(trav.albedo);
  const oak = createOakCanvases();
  const brass = createBrushedBrassRoughness();
  const leather = createMicroGrainCanvas('leather');
  const fabric = createMicroGrainCanvas('fabric');
  const shadow = createContactShadowCanvas();

  const travertineAlbedo = configureTexture(
    new THREE.CanvasTexture(trav.albedo),
    true,
    maxAnisotropy,
    2,
    2,
  );
  const travertineBump = configureTexture(
    new THREE.CanvasTexture(trav.bump),
    false,
    maxAnisotropy,
    2,
    2,
  );
  const floorTileAlbedo = configureTexture(
    new THREE.CanvasTexture(floor.albedo),
    true,
    maxAnisotropy,
    10,
    10,
  );
  const floorTileRoughness = configureTexture(
    new THREE.CanvasTexture(floor.roughness),
    false,
    maxAnisotropy,
    10,
    10,
  );
  const oakAlbedo = configureTexture(
    new THREE.CanvasTexture(oak.albedo),
    true,
    maxAnisotropy,
    2,
    2,
  );
  const oakBump = configureTexture(
    new THREE.CanvasTexture(oak.bump),
    false,
    maxAnisotropy,
    2,
    2,
  );
  const brassRoughness = configureTexture(
    new THREE.CanvasTexture(brass),
    false,
    maxAnisotropy,
    2,
    2,
  );
  const leatherBump = configureTexture(
    new THREE.CanvasTexture(leather),
    false,
    maxAnisotropy,
    3,
    3,
  );
  const fabricBump = configureTexture(
    new THREE.CanvasTexture(fabric),
    false,
    maxAnisotropy,
    4,
    4,
  );
  const contactShadow = new THREE.CanvasTexture(shadow);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    travertineAlbedo,
    travertineBump,
    floorTileAlbedo,
    floorTileRoughness,
    oakAlbedo,
    oakBump,
    brassRoughness,
    leatherBump,
    fabricBump,
    contactShadow,
    all: [
      travertineAlbedo,
      travertineBump,
      floorTileAlbedo,
      floorTileRoughness,
      oakAlbedo,
      oakBump,
      brassRoughness,
      leatherBump,
      fabricBump,
      contactShadow,
    ],
  };
}
