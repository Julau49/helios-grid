import * as THREE from 'three';

export interface PBRTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  emissive?: THREE.CanvasTexture;
}

export interface ProceduralTextureAtlas {
  steel: PBRTextureSet;
  solar: PBRTextureSet;
  industrialGrid: PBRTextureSet;
  planetSurface: PBRTextureSet;
  dispose: () => void;
}

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2D(xi, yi, seed);
  const b = hash2D(xi + 1, yi, seed);
  const c = hash2D(xi, yi + 1, seed);
  const d = hash2D(xi + 1, yi + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq, seed + i * 19);
    freq *= 2;
    amp *= 0.5;
  }
  return val;
}

function heightToNormalCanvas(height: Float32Array, size: number, strength = 2.4): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const idx = (x: number, y: number) => ((y + size) % size) * size + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Filtre de Sobel 3x3
      const tl = height[idx(x - 1, y - 1)];
      const t = height[idx(x, y - 1)];
      const tr = height[idx(x + 1, y - 1)];
      const l = height[idx(x - 1, y)];
      const r = height[idx(x + 1, y)];
      const bl = height[idx(x - 1, y + 1)];
      const b = height[idx(x, y + 1)];
      const br = height[idx(x + 1, y + 1)];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const o = (y * size + x) * 4;
      img.data[o] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      img.data[o + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      img.data[o + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function makeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSteelSet(size = 256): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cRough.width = size;
  cAlbedo.height = cRough.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const h = new Float32Array(size * size);

  ctxA.fillStyle = '#232934';
  ctxA.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#8a8a8a';
  ctxR.fillRect(0, 0, size, size);

  // Micro grain métallique & plaques chanfreinées
  const imgA = ctxA.getImageData(0, 0, size, size);
  const imgR = ctxR.getImageData(0, 0, size, size);
  const plate = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x % plate;
      const py = y % plate;
      const border = Math.min(px, plate - px, py, plate - py);
      const n = fbm(x * 0.06, y * 0.06, 11, 3);
      const scratch = hash2D(x * 0.25, y * 2.1, 7) * 0.08;
      const seam = border < 3 ? -0.35 : border < 7 ? 0.12 : 0;
      h[y * size + x] = 0.5 + n * 0.22 + seam;

      const base = 42 + n * 28 + scratch * 40 + (seam < 0 ? -18 : seam > 0 ? 10 : 0);
      const o = (y * size + x) * 4;
      imgA.data[o] = Math.min(255, Math.max(0, Math.round(base * 0.92)));
      imgA.data[o + 1] = Math.min(255, Math.max(0, Math.round(base * 1.02)));
      imgA.data[o + 2] = Math.min(255, Math.max(0, Math.round(base * 1.18)));
      imgA.data[o + 3] = 255;

      const rVal = Math.min(255, Math.max(60, Math.round(135 + (1 - n) * 55 + (seam < 0 ? 60 : 0))));
      imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = rVal;
      imgR.data[o + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Rivets et bande de sécurité industrielle discrète
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const ox = px * plate;
      const oy = py * plate;
      const pts = [
        [10, 10], [plate - 10, 10], [10, plate - 10], [plate - 10, plate - 10],
        [plate / 2, 10], [plate / 2, plate - 10],
      ];
      for (const [rx, ry] of pts) {
        ctxA.fillStyle = '#3b4555';
        ctxA.beginPath();
        ctxA.arc(ox + rx, oy + ry, 2.4, 0, Math.PI * 2);
        ctxA.fill();
        const cx = Math.floor(ox + rx);
        const cy = Math.floor(oy + ry);
        if (cx >= 1 && cy >= 1 && cx < size - 1 && cy < size - 1) {
          h[cy * size + cx] += 0.35;
        }
      }
    }
  }

  // Bande de sécurité jaune/noir en bas
  ctxA.save();
  ctxA.beginPath();
  ctxA.rect(0, size - 14, size, 10);
  ctxA.clip();
  ctxA.fillStyle = '#181c22';
  ctxA.fillRect(0, size - 14, size, 10);
  ctxA.fillStyle = '#b48216';
  for (let i = -size; i < size * 2; i += 22) {
    ctxA.beginPath();
    ctxA.moveTo(i, size - 14);
    ctxA.lineTo(i + 10, size - 14);
    ctxA.lineTo(i + 2, size - 4);
    ctxA.lineTo(i - 8, size - 4);
    ctxA.closePath();
    ctxA.fill();
  }
  ctxA.restore();

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 2.5), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
  };
}

function buildSolarSet(size = 256): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  cAlbedo.width = cRough.width = cEmissive.width = size;
  cAlbedo.height = cRough.height = cEmissive.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxE = cEmissive.getContext('2d')!;
  const h = new Float32Array(size * size);

  ctxA.fillStyle = '#0f2342';
  ctxA.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#303030';
  ctxR.fillRect(0, 0, size, size);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, size, size);

  const cells = 8;
  const step = size / cells;
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const shade = 0.85 + hash2D(gx, gy, 33) * 0.3;
      ctxA.fillStyle = `rgb(${Math.round(14 * shade)}, ${Math.round(44 * shade)}, ${Math.round(86 * shade)})`;
      ctxA.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      // Busbars argentés fins
      ctxA.fillStyle = '#8ecae6';
      ctxA.fillRect(gx * step + step * 0.25, gy * step + 2, 1, step - 4);
      ctxA.fillRect(gx * step + step * 0.75, gy * step + 2, 1, step - 4);
      // Reflet spéculaire faible rugosité
      ctxR.fillStyle = '#262626';
      ctxR.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      ctxE.fillStyle = '#041421';
      ctxE.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bx = x % step;
      const by = y % step;
      h[y * size + x] = bx < 2 || by < 2 || bx > step - 2 || by > step - 2 ? 0.2 : 0.75;
    }
  }

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 1.9), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
    emissive: makeTexture(cEmissive, 1, 1, true),
  };
}

function buildIndustrialGridSet(size = 256): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  cAlbedo.width = cRough.width = cEmissive.width = size;
  cAlbedo.height = cRough.height = cEmissive.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxE = cEmissive.getContext('2d')!;
  const h = new Float32Array(size * size);

  ctxA.fillStyle = '#1b2029';
  ctxA.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#a0a0a0';
  ctxR.fillRect(0, 0, size, size);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, size, size);

  // Persiennes de refroidissement
  for (let y = 8; y < size; y += 16) {
    ctxA.fillStyle = '#2d3545';
    ctxA.fillRect(8, y, size - 16, 6);
    ctxA.fillStyle = '#0d1016';
    ctxA.fillRect(8, y + 6, size - 16, 5);
    for (let ry = y; ry < Math.min(size, y + 6); ry++) {
      for (let rx = 8; rx < size - 8; rx++) h[ry * size + rx] = 0.8;
    }
  }

  // Hublots industriels émissifs (allumés côté nuit)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      if (hash2D(col, row, 91) > 0.35) {
        const wx = 18 + col * 38;
        const wy = 24 + row * 60;
        const isAmber = hash2D(col, row, 44) > 0.55;
        ctxE.fillStyle = isAmber ? '#ffb703' : '#00e5ff';
        ctxE.fillRect(wx, wy, 14, 6);
        ctxA.fillStyle = isAmber ? '#d99a1e' : '#32c7db';
        ctxA.fillRect(wx, wy, 14, 6);
      }
    }
  }

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 2.2), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
    emissive: makeTexture(cEmissive, 1, 1, true),
  };
}

function buildPlanetSurfaceSet(size = 256): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cRough.width = size;
  cAlbedo.height = cRough.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.04, y * 0.04, 101, 4);
      h[y * size + x] = n;
      const v = Math.round(185 + (n - 0.5) * 90);
      const o = (y * size + x) * 4;
      imgA.data[o] = imgA.data[o + 1] = imgA.data[o + 2] = Math.min(255, Math.max(90, v));
      imgA.data[o + 3] = 255;

      const rv = Math.round(180 + (1 - n) * 65);
      imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = Math.min(255, Math.max(100, rv));
      imgR.data[o + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Micro-cratères circulaires
  for (let i = 0; i < 24; i++) {
    const cx = hash2D(i, 3, 22) * size;
    const cy = hash2D(i, 9, 55) * size;
    const rad = 4 + hash2D(i, 1, 77) * 14;
    ctxA.strokeStyle = 'rgba(255,255,255,0.18)';
    ctxA.lineWidth = 1.5;
    ctxA.beginPath();
    ctxA.arc(cx, cy, rad, 0, Math.PI * 2);
    ctxA.stroke();
    ctxA.fillStyle = 'rgba(0,0,0,0.22)';
    ctxA.beginPath();
    ctxA.arc(cx, cy, rad * 0.82, 0, Math.PI * 2);
    ctxA.fill();
  }

  return {
    albedo: makeTexture(cAlbedo, 2, 2, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 2.8), 2, 2, false),
    roughness: makeTexture(cRough, 2, 2, false),
  };
}

let cachedAtlas: ProceduralTextureAtlas | null = null;

export function getProceduralTextures(): ProceduralTextureAtlas {
  if (cachedAtlas) return cachedAtlas;
  const steel = buildSteelSet(256);
  const solar = buildSolarSet(256);
  const industrialGrid = buildIndustrialGridSet(256);
  const planetSurface = buildPlanetSurfaceSet(256);

  cachedAtlas = {
    steel,
    solar,
    industrialGrid,
    planetSurface,
    dispose: () => {
      for (const set of [steel, solar, industrialGrid, planetSurface]) {
        set.albedo.dispose();
        set.normal.dispose();
        set.roughness.dispose();
        set.emissive?.dispose();
      }
      cachedAtlas = null;
    },
  };
  return cachedAtlas;
}
