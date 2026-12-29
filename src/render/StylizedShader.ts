import * as THREE from 'three';
import type { BiomeId } from '../engine/types';

/**
 * Source de vérité graphique unique « Diorama Peint & Doux » (v6.0)
 * Esprit : Dorfromantik × Monument Valley × Super Mario Galaxy.
 * Contraintes iOS Safari 60 FPS strictes :
 *  - precision highp float dans chaque shader consommateur
 *  - zéro dérivée écran (ni gradient analytique matériel)
 *  - zéro hash à grand facteur sin(...)*43758
 *  - tous pow/normalize/sqrt protégés contre NaN
 */

export interface BiomePaletteEntry {
  baseHex: string;
  secondaryHex: string;
  accentHex: string;
  shadowHex: string;
  base: [number, number, number];
  secondary: [number, number, number];
  accent: [number, number, number];
  shadow: [number, number, number];
  elevation: number;
  roughness: number;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function makeEntry(
  baseHex: string,
  secondaryHex: string,
  accentHex: string,
  shadowHex: string,
  elevation: number,
  roughness: number
): BiomePaletteEntry {
  return {
    baseHex,
    secondaryHex,
    accentHex,
    shadowHex,
    base: hexToRgb01(baseHex),
    secondary: hexToRgb01(secondaryHex),
    accent: hexToRgb01(accentHex),
    shadow: hexToRgb01(shadowHex),
    elevation,
    roughness,
  };
}

/** Palette unifiée partagée entre sol, plinthes de bâtiments et props naturels. */
export const BIOME_PALETTE: Record<BiomeId, BiomePaletteEntry> = {
  // Sable doré calme Monument Valley / Dorfromantik (plinthe fondue #E5C38F)
  regolith: makeEntry('#E5C38F', '#D9AB78', '#F3DFB8', '#CCA174', 0.0, 0.90),
  // Lagons Cristallins Azur
  silicon_crater: makeEntry('#2D92CF', '#48C9EA', '#DDF8FF', '#1F5696', -0.02, 0.30),
  // Rivières Magmatiques Continues (croûte prune-ardoise veloutée + lave corail/miel)
  geothermal_rift: makeEntry('#534263', '#DF5835', '#FFD782', '#695476', -0.01, 0.76),
  // Neige Nacrée & Glace Ciel
  cryo_pole: makeEntry('#DCEFFA', '#B4DDF8', '#F4FAFF', '#7BAED9', 0.02, 0.48),
  // Terrasses Émeraude & Mousse
  basalt_plateau: makeEntry('#55A470', '#6FC484', '#A3D88B', '#3E7A62', 0.015, 0.84),
  // Crêtes Lavande-Pervenche calmes
  stratosphere_peak: makeEntry('#8E9BC9', '#7583B5', '#B2BBE0', '#6B78A6', 0.032, 0.80),
};

/** Couleur de plinthe fondue au biome : 65 % biome + 35 % céramique crème #EFE9DE. */
export function getBlendedFoundationColor(biome: BiomeId, out = new THREE.Color()): THREE.Color {
  const b = BIOME_PALETTE[biome].base;
  const creamR = 0xef / 255;
  const creamG = 0xe9 / 255;
  const creamB = 0xde / 255;
  return out.setRGB(
    b[0] * 0.65 + creamR * 0.35,
    b[1] * 0.65 + creamG * 0.35,
    b[2] * 0.65 + creamB * 0.35
  );
}

/** Palette d'architecture maquette (céramique, laiton, sarcelle, corail). */
export const ARCHITECTURAL_PALETTE = {
  ceramicCream: '#F4EFE4',
  warmSlate: '#596882',
  coastalTeal: '#4BAFA8',
  softSage: '#6BBF8C',
  brassGold: '#E8B85C',
  terracotta: '#DE8462',
  sapphireDark: '#2261A5',
  sapphireLight: '#449CE0',
  windowHoney: '#FFD682',
  skyRim: '#BCEBFF',
  aquaGlow: '#52D5F5',
  peachGlow: '#FFAF85',
  mintGlow: '#6DE0A8',
  coralAlert: '#F26B6B',
  indigoShadow: '#263D80',
} as const;

/**
 * Bruit procédural 3D sans artefact Metal iOS (hash Dave Hoskins).
 * Opère en coordonnées 3D sphériques (vLocalDir) pour éviter toute couture UV.
 */
export const STYLIZED_NOISE_GLSL = /* glsl */ `
float hgHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec2 hgHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hgHash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

float valueNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hgHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hgHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hgHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hgHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hgHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hgHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hgHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hgHash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);

  return mix(nxy0, nxy1, u.z);
}

float fbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.52;
  float freq = 1.0;
  for (int i = 0; i < 3; i++) {
    sum += amp * valueNoise3D(p * freq);
    freq *= 2.03;
    amp *= 0.48;
  }
  return sum;
}

float fbm3Warped(vec3 p, float warpStrength) {
  vec3 q = vec3(
    fbm3(p + vec3(1.7, 9.2, 3.1)),
    fbm3(p + vec3(8.3, 2.8, 5.4)),
    fbm3(p + vec3(4.1, 6.5, 1.9))
  );
  return fbm3(p + (q - 0.5) * warpStrength);
}

float cellCaustic3D(vec3 p) {
  float a = abs(valueNoise3D(p) * 2.0 - 1.0);
  float b = abs(valueNoise3D(p * 1.63 + vec3(3.7, 7.1, 2.3)) * 2.0 - 1.0);
  float ridgeA = 1.0 - smoothstep(0.0, 0.42, a);
  float ridgeB = 1.0 - smoothstep(0.0, 0.45, b);
  return clamp((ridgeA * 0.58 + ridgeB * 0.42), 0.0, 1.0);
}
`;

/**
 * Éclairage diorama unifié avec rampe de couleur peinte (anti-marron boueux).
 * Inclut wrap diffuse soyeux, terminateur abricot-rosé, AO indigo et Fresnel doux.
 */
export const STYLIZED_LIGHTING_GLSL = /* glsl */ `
vec3 safeNormalize(vec3 v) {
  float len = length(v);
  return len > 0.0001 ? (v / len) : vec3(0.0, 1.0, 0.0);
}

vec3 applyDioramaLight(
  vec3 albedo,
  vec3 N,
  vec3 V,
  vec3 L,
  float specStrength,
  float shininess,
  float rimStrength,
  vec3 rimColor,
  float ambientAO
) {
  vec3 nN = safeNormalize(N);
  vec3 nV = safeNormalize(V);
  vec3 nL = safeNormalize(L);

  float ndl = dot(nN, nL);
  float wrapLow = smoothstep(-0.34, 0.18, ndl);
  float wrapHigh = smoothstep(0.26, 0.82, ndl);

  // Rampe peinte en espace linéaire (évite le voile laiteux après ACES + sRGB)
  vec3 shadowHue = mix(albedo * 0.40, vec3(0.035, 0.065, 0.22), 0.42);
  vec3 midHue = albedo * vec3(0.96, 0.94, 0.90);
  vec3 litHue = albedo * vec3(1.16, 1.12, 1.02);

  vec3 col = mix(shadowHue, midHue, wrapLow);
  col = mix(col, litHue, wrapHigh * 0.72);

  // Terminateur crépusculaire pêche-corail doux (valeurs linéaires)
  float tDist = (ndl + 0.04) * 3.8;
  float twilight = exp(-(tDist * tDist));
  col += vec3(0.95, 0.34, 0.16) * twilight * 0.16;

  // Lumière de rebond ciel (face nuit indigo lisible sans délaver le jour)
  float hemi = 0.5 + 0.5 * nN.y;
  float nightMask = 1.0 - smoothstep(-0.20, 0.26, ndl);
  vec3 hemiFill = mix(vec3(0.020, 0.038, 0.115), vec3(0.055, 0.105, 0.24), hemi);
  col += hemiFill * (0.10 + nightMask * 0.42);

  // AO teinté indigo (linéaire)
  col *= mix(vec3(0.30, 0.40, 0.70), vec3(1.0), clamp(ambientAO, 0.0, 1.0));

  // Spécularité satinée douce (Blinn-Phong anti-NaN)
  vec3 H = safeNormalize(nL + nV);
  float ndh = max(0.0001, dot(nN, H));
  float specMask = smoothstep(-0.06, 0.32, ndl);
  float spec = pow(ndh, max(2.0, shininess)) * specStrength * specMask;
  col += vec3(1.0, 0.94, 0.84) * spec;

  // Contour Fresnel doux pour détacher les volumes
  float ndv = max(0.0, dot(nN, nV));
  float rim = pow(max(0.0001, 1.0 - ndv), 2.8) * rimStrength;
  float rimTint = mix(0.42, 0.95, smoothstep(-0.35, 0.55, ndl));
  col += rimColor * rim * rimTint;

  return col;
}
`;

let cachedGlowTexture: THREE.CanvasTexture | null = null;

/**
 * Texture radiale exponentielle douce 128×128 pour halos additifs compatibles iOS
 * (remplace le besoin de UnrealBloomPass sans artefact WebKit).
 */
export function createDioramaGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTexture) return cachedGlowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 252, 245, 0.92)');
    grad.addColorStop(0.18, 'rgba(255, 248, 232, 0.62)');
    grad.addColorStop(0.45, 'rgba(210, 238, 255, 0.22)');
    grad.addColorStop(0.75, 'rgba(175, 222, 255, 0.05)');
    grad.addColorStop(1.0, 'rgba(150, 210, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedGlowTexture = tex;
  return tex;
}

export function disposeSharedStylizedResources(): void {
  if (cachedGlowTexture) {
    cachedGlowTexture.dispose();
    cachedGlowTexture = null;
  }
}
