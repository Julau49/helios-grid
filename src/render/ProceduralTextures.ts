import * as THREE from 'three';

export interface PBRTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness?: THREE.CanvasTexture;
  emissive?: THREE.CanvasTexture;
}

export interface ProceduralTextureAtlas {
  steel: PBRTextureSet;
  titanium: PBRTextureSet;
  solar: PBRTextureSet;
  industrialGrid: PBRTextureSet;
  planetSurface: PBRTextureSet;
  clouds: THREE.CanvasTexture;
  nebula: THREE.CanvasTexture;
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

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq, seed + i * 23);
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return val / norm;
}

function heightToNormalCanvas(height: Float32Array, size: number, strength = 3.2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const idx = (x: number, y: number) => ((y + size) % size) * size + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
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
  // anisotropy 4 max pour compatibilité et fluidité optimale sur GPU Apple iOS
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSteelSet(size = 512): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cMetal = document.createElement('canvas');
  cAlbedo.width = cRough.width = cMetal.width = size;
  cAlbedo.height = cRough.height = cMetal.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxM = cMetal.getContext('2d')!;
  const h = new Float32Array(size * size);

  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const imgM = ctxM.createImageData(size, size);

  const plateW = size / 2;
  const plateH = size / 4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / plateH);
      const xShift = (x + (row % 2 === 1 ? plateW * 0.5 : 0)) % size;
      const px = xShift % plateW;
      const py = y % plateH;
      const border = Math.min(px, plateW - px, py, plateH - py);
      const n = fbm(x * 0.03, y * 0.03, 11, 5);
      const fine = fbm(x * 0.14, y * 0.14, 29, 3);
      const brushed = hash2D(x * 0.08, y * 1.9, 7) * 0.09;
      const streak = Math.max(0, fbm(x * 0.12, y * 0.015, 53, 3) - 0.55) * 2.2;

      const seam = border < 2.5 ? -0.55 : border < 7 ? 0.18 : 0;
      const panelTone = 0.88 + hash2D(Math.floor(xShift / plateW), row, 81) * 0.24;
      h[y * size + x] = 0.5 + n * 0.2 + fine * 0.08 + seam;

      let base = (212 + n * 24 + fine * 10 + brushed * 16) * panelTone;
      base -= streak * 10; // légère patine gouache chaude
      if (border < 2.5) base *= 0.80;
      else if (border < 6) base *= 1.04;

      const o = (y * size + x) * 4;
      // Céramique crème chaude (#F1ECE1) façon maquette peinte
      imgA.data[o] = Math.min(255, Math.max(120, Math.round(base * 1.01)));
      imgA.data[o + 1] = Math.min(255, Math.max(115, Math.round(base * 0.98)));
      imgA.data[o + 2] = Math.min(255, Math.max(108, Math.round(base * 0.92)));
      imgA.data[o + 3] = 255;

      // Finition céramique mate / satinée douce
      const rVal = border < 2.5 ? 220 : border < 6 ? 148 : Math.round(162 + (1 - n) * 42 + streak * 25 - fine * 12);
      imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = Math.min(245, Math.max(115, rVal));
      imgR.data[o + 3] = 255;

      const mVal = border < 2.5 ? 20 : Math.round(32 - streak * 12);
      imgM.data[o] = imgM.data[o + 1] = imgM.data[o + 2] = Math.min(60, Math.max(8, mVal));
      imgM.data[o + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  ctxM.putImageData(imgM, 0, 0);

  // Rivets laiton doux discrets
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const ox = (col * plateW + (row % 2 === 1 ? plateW * 0.5 : 0)) % size;
      const oy = row * plateH;
      for (const rx of [12, plateW * 0.25, plateW * 0.5, plateW * 0.75, plateW - 12]) {
        for (const ry of [12, plateH - 12]) {
          const cx = Math.floor((ox + rx) % size);
          const cy = Math.floor(oy + ry);
          ctxA.fillStyle = '#c6ad86';
          ctxA.beginPath();
          ctxA.arc(cx, cy, 2.5, 0, Math.PI * 2);
          ctxA.fill();
          ctxA.fillStyle = 'rgba(58,68,94,0.20)';
          ctxA.beginPath();
          ctxA.arc(cx + 1, cy + 1, 2.5, 0, Math.PI * 2);
          ctxA.stroke();
          if (cx >= 2 && cy >= 2 && cx < size - 2 && cy < size - 2) {
            h[cy * size + cx] += 0.3;
          }
        }
      }
    }
  }

  // Liseré décoratif laiton/corail chaleureux (façon maquette maritime/spatiale)
  ctxA.fillStyle = '#e47b5b';
  ctxA.fillRect(0, size - 28, size, 11);
  ctxA.fillStyle = '#e8b764';
  ctxA.fillRect(0, size - 17, size, 6);

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 1.9), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
    metalness: makeTexture(cMetal, 1, 1, false),
  };
}

function buildTitaniumSet(size = 512): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cRough.width = size;
  cAlbedo.height = cRough.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const h = new Float32Array(size * size);

  const cell = size / 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x % cell;
      const py = y % cell;
      const border = Math.min(px, cell - px, py, cell - py);
      const n = fbm(x * 0.04, y * 0.04, 137, 4);
      const seam = border < 2 ? -0.45 : border < 5 ? 0.12 : 0;
      h[y * size + x] = 0.55 + n * 0.12 + seam;

      const tone = 0.92 + hash2D(Math.floor(x / cell), Math.floor(y / cell), 61) * 0.14;
      let base = (166 + n * 24) * tone;
      if (border < 2) base *= 0.80;
      const o = (y * size + x) * 4;
      // Sarcelle côtière douce / porcelaine bleue (#408EA8 -> #6D9EB5)
      imgA.data[o] = Math.min(255, Math.round(base * 0.44));
      imgA.data[o + 1] = Math.min(255, Math.round(base * 0.84));
      imgA.data[o + 2] = Math.min(255, Math.round(base * 0.99));
      imgA.data[o + 3] = 255;

      const rv = border < 2 ? 195 : Math.round(115 + (1 - n) * 46);
      imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = rv;
      imgR.data[o + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Marquages laiton & crème doux
  ctxA.fillStyle = '#e8b764';
  ctxA.fillRect(18, 22, 42, 6);
  ctxA.fillStyle = '#f1ece1';
  ctxA.font = 'bold 14px monospace';
  ctxA.fillText('HG-05', 18, 46);
  ctxA.fillText('SEC-A', size * 0.5 + 18, size * 0.5 + 42);

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 1.8), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
  };
}

function buildSolarSet(size = 512): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  cAlbedo.width = cRough.width = cEmissive.width = size;
  cAlbedo.height = cRough.height = cEmissive.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxE = cEmissive.getContext('2d')!;
  const h = new Float32Array(size * size);

  ctxA.fillStyle = '#e8dec9';
  ctxA.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#909090';
  ctxR.fillRect(0, 0, size, size);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, size, size);

  const cells = 8;
  const step = size / cells;
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const shade = 0.85 + hash2D(gx, gy, 33) * 0.30;
      const grad = ctxA.createLinearGradient(gx * step, gy * step, (gx + 1) * step, (gy + 1) * step);
      grad.addColorStop(0, `rgb(${Math.round(28 * shade)}, ${Math.round(88 * shade)}, ${Math.round(152 * shade)})`);
      grad.addColorStop(0.5, `rgb(${Math.round(48 * shade)}, ${Math.round(132 * shade)}, ${Math.round(198 * shade)})`);
      grad.addColorStop(1, `rgb(${Math.round(34 * shade)}, ${Math.round(104 * shade)}, ${Math.round(170 * shade)})`);
      ctxA.fillStyle = grad;
      ctxA.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);

      // Micro-collecteurs fins doux
      ctxA.fillStyle = 'rgba(210, 240, 255, 0.34)';
      for (let ly = 8; ly < step - 6; ly += 6) {
        ctxA.fillRect(gx * step + 4, gy * step + ly, step - 8, 1);
      }
      // Busbars laiton champagne doux
      ctxA.fillStyle = '#f2dfb8';
      ctxA.fillRect(gx * step + step * 0.28, gy * step + 3, 2, step - 6);
      ctxA.fillRect(gx * step + step * 0.72, gy * step + 3, 2, step - 6);

      ctxR.fillStyle = '#2d2d2d';
      ctxR.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
      ctxE.fillStyle = '#082442';
      ctxE.fillRect(gx * step + 5, gy * step + 5, step - 10, step - 10);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bx = x % step;
      const by = y % step;
      h[y * size + x] = bx < 3 || by < 3 || bx > step - 3 || by > step - 3 ? 0.15 : 0.85;
    }
  }

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 2.8), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
    emissive: makeTexture(cEmissive, 1, 1, true),
  };
}

function buildIndustrialGridSet(size = 512): PBRTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  cAlbedo.width = cRough.width = cEmissive.width = size;
  cAlbedo.height = cRough.height = cEmissive.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxE = cEmissive.getContext('2d')!;
  const h = new Float32Array(size * size);

  // Base corail terracotta / ardoise côtière douce (#D98566 / #4B6E8C)
  ctxA.fillStyle = '#c97759';
  ctxA.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#b4b4b4';
  ctxR.fillRect(0, 0, size, size);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, size, size);

  // Persiennes & moulures crème chaudes façon atelier miniature
  for (let y = 12; y < size; y += 24) {
    ctxA.fillStyle = '#e6dac5';
    ctxA.fillRect(14, y, size - 28, 8);
    ctxA.fillStyle = '#9f5b44';
    ctxA.fillRect(14, y + 8, size - 28, 6);
    ctxR.fillStyle = '#a0a0a0';
    ctxR.fillRect(14, y, size - 28, 8);
    for (let ry = y; ry < Math.min(size, y + 8); ry++) {
      for (let rx = 14; rx < size - 14; rx++) h[ry * size + rx] = 0.80;
    }
  }

  // Bandes verticales sauge/crème
  for (let x = 0; x < size; x += 128) {
    ctxA.fillStyle = '#efe7d6';
    ctxA.fillRect(x, 0, 14, size);
    for (let ry = 0; ry < size; ry++) {
      for (let rx = x; rx < Math.min(size, x + 14); rx++) h[ry * size + rx] = 0.90;
    }
  }

  // Fenêtres chaleureuses miel doré + touches aqua nocturnes
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 10; col++) {
      const rnd = hash2D(col, row, 91);
      if (rnd > 0.34) {
        const wx = 22 + col * 48;
        const wy = 18 + row * 62;
        const isHoney = hash2D(col, row, 44) > 0.38;
        const colHex = isHoney ? '#ffd07b' : '#7ce8ff';
        ctxE.fillStyle = colHex;
        ctxE.fillRect(wx, wy, 20, 9);
        ctxE.fillStyle = 'rgba(255,250,235,0.72)';
        ctxE.fillRect(wx + 2, wy + 2, 16, 4);
        ctxA.fillStyle = isHoney ? '#f2c16b' : '#6ccbe0';
        ctxA.fillRect(wx, wy, 20, 9);
      }
    }
  }

  return {
    albedo: makeTexture(cAlbedo, 1, 1, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 1.9), 1, 1, false),
    roughness: makeTexture(cRough, 1, 1, false),
    emissive: makeTexture(cEmissive, 1, 1, true),
  };
}

function buildPlanetSurfaceSet(size = 512): PBRTextureSet {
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
      // Domain warping FBM pour reliefs organiques sans répétition artificielle
      const warpX = fbm(x * 0.018, y * 0.018, 17, 3) * 18;
      const warpY = fbm(x * 0.018 + 5.2, y * 0.018 + 1.3, 43, 3) * 18;
      const n = fbm((x + warpX) * 0.025, (y + warpY) * 0.025, 101, 5);
      const micro = fbm(x * 0.14, y * 0.14, 211, 3);
      const strata = 0.5 + 0.5 * Math.sin((n * 9.0 + micro * 1.4));
      const heightVal = n * 0.72 + micro * 0.18 + strata * 0.1;
      h[y * size + x] = heightVal;

      const v = Math.round(176 + (heightVal - 0.5) * 86);
      const o = (y * size + x) * 4;
      imgA.data[o] = imgA.data[o + 1] = imgA.data[o + 2] = Math.min(255, Math.max(115, v));
      imgA.data[o + 3] = 255;

      const rv = Math.round(182 + (1 - heightVal) * 58);
      imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = Math.min(248, Math.max(125, rv));
      imgR.data[o + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Doux cratères / ondulations peintes gouache
  for (let i = 0; i < 28; i++) {
    const cx = hash2D(i, 3, 22) * size;
    const cy = hash2D(i, 9, 55) * size;
    const rad = 8 + hash2D(i, 1, 77) * 26;
    const rInt = Math.ceil(rad * 1.25);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const d = Math.hypot(dx, dy) / rad;
        if (d > 1.25) continue;
        const px = ((Math.floor(cx + dx) % size) + size) % size;
        const py = ((Math.floor(cy + dy) % size) + size) % size;
        let craterH = 0;
        if (d < 0.8) craterH = -0.18 * (1 - (d / 0.8) ** 2);
        else craterH = 0.12 * Math.sin(((d - 0.8) / 0.45) * Math.PI);
        h[py * size + px] = Math.max(0, Math.min(1, h[py * size + px] + craterH));
      }
    }
    ctxA.strokeStyle = 'rgba(255,250,240,0.28)';
    ctxA.lineWidth = 2.0;
    ctxA.beginPath();
    ctxA.arc(cx, cy, rad, 0, Math.PI * 2);
    ctxA.stroke();
    ctxA.fillStyle = 'rgba(30,50,90,0.12)';
    ctxA.beginPath();
    ctxA.arc(cx, cy, rad * 0.78, 0, Math.PI * 2);
    ctxA.fill();
  }

  return {
    albedo: makeTexture(cAlbedo, 2, 2, true),
    normal: makeTexture(heightToNormalCanvas(h, size, 2.2), 2, 2, false),
    roughness: makeTexture(cRough, 2, 2, false),
  };
}

function buildCloudTexture(width = 512, height = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const lat = (v - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const lon = u * Math.PI * 2;
      // Projection périodique sans couture horizontale sur la sphère
      const sx = Math.cos(lon) * cosLat * 2.2;
      const sy = Math.sin(lon) * cosLat * 2.2;
      const sz = Math.sin(lat) * 2.4;

      const wx = fbm(sx + 4.1, sy + sz * 0.8, 301, 3);
      const wy = fbm(sx - sz * 0.6 + 2.3, sy + 7.7, 317, 3);
      const d = fbm(sx * 1.4 + wx * 1.35, sy * 1.4 + wy * 1.35 + sz * 0.7, 349, 4);
      // Bandes cycloniques équatoriales + calottes plus claires
      const bandBias = 0.08 * Math.sin(lat * 4.5);
      const alpha = Math.max(0, Math.min(1, (d + bandBias - 0.48) * 3.1));

      const o = (y * width + x) * 4;
      const lum = Math.round(212 + d * 42);
      img.data[o] = lum;
      img.data[o + 1] = Math.min(255, lum + 4);
      img.data[o + 2] = Math.min(255, lum + 12);
      img.data[o + 3] = Math.round(alpha * alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNebulaTexture(width = 512, height = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const lat = (v - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const lon = u * Math.PI * 2;
      const dx = Math.cos(lon) * cosLat;
      const dz = Math.sin(lon) * cosLat;
      const dy = Math.sin(lat);

      // Voie Lactée diagonale pastel orientée pour le cadrage portrait derrière la planète
      const plane = dy * 0.64 - dx * 0.56 + dz * 0.34;
      const band = Math.exp(-(plane * plane) * 6.8);
      const n1 = fbm(dx * 3.1 + 2.0, dy * 3.1 + dz * 2.4 + 5.0, 503, 4);
      const n2 = fbm(dx * 5.8 + n1 * 1.4, dz * 5.8 - dy * 2.2, 541, 4);
      const dust = Math.max(0, Math.min(1, (n2 - 0.28) * 1.9));
      const lavender = Math.max(0, Math.min(1, (fbm(dx * 2.6 + 8.0, dy * 2.8 + dz * 1.9, 577, 3) - 0.42) * 2.1));
      const peachWisp = Math.max(0, Math.min(1, (fbm(dx * 3.8 - 3.2, dy * 3.2 + dz * 2.8, 619, 3) - 0.50) * 2.2));
      const tealVeil = Math.max(0, Math.min(1, (fbm(dx * 2.2 + 1.1, dy * 4.0 - dz * 1.5, 653, 3) - 0.44) * 2.0));

      // Fond indigo-saphir velouté (#0F1F44) traversé de sarcelle doux, pervenche et pêche pâle
      const r = 15 + band * (n1 * 28 + peachWisp * 38) + lavender * 24 + dust * 6;
      const g = 31 + band * (n1 * 38 + tealVeil * 32 + peachWisp * 22 + dust * 16) + lavender * 16;
      const b = 68 + band * (n1 * 56 + tealVeil * 44 + dust * 30) + lavender * 42;

      const o = (y * width + x) * 4;
      img.data[o] = Math.min(255, Math.round(r));
      img.data[o + 1] = Math.min(255, Math.round(g));
      img.data[o + 2] = Math.min(255, Math.round(b));
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedAtlas: ProceduralTextureAtlas | null = null;

export function getProceduralTextures(): ProceduralTextureAtlas {
  if (cachedAtlas) return cachedAtlas;
  const steel = buildSteelSet(512);
  const titanium = buildTitaniumSet(512);
  const solar = buildSolarSet(512);
  const industrialGrid = buildIndustrialGridSet(512);
  const planetSurface = buildPlanetSurfaceSet(512);
  const clouds = buildCloudTexture(512, 256);
  const nebula = buildNebulaTexture(512, 256);

  cachedAtlas = {
    steel,
    titanium,
    solar,
    industrialGrid,
    planetSurface,
    clouds,
    nebula,
    dispose: () => {
      for (const set of [steel, titanium, solar, industrialGrid, planetSurface]) {
        set.albedo.dispose();
        set.normal.dispose();
        set.roughness.dispose();
        set.metalness?.dispose();
        set.emissive?.dispose();
      }
      clouds.dispose();
      nebula.dispose();
      cachedAtlas = null;
    },
  };
  return cachedAtlas;
}
