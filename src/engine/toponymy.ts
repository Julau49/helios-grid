import { SeededRNG } from './prng';
import type { TileData } from './types';

export interface NamedRegion {
  id: number;
  name: string;
  anchorNormal: [number, number, number];
}

export interface PlanetIdentity {
  seed: number;
  codeName: string;
  sectorName: string;
  fullDesignation: string;
  regions: NamedRegion[];
}

const PREFIXES = ['HELIOS', 'AURELIA', 'KRONOS', 'HYPERION', 'VESTA', 'CYGNUS', 'ORION', 'THALASSA'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'IX', 'XI'];
const SECTORS = ['VESTA', 'KEPLER', 'CASSIOPÉE', 'LYRE', 'PERSEUS', 'CALYPSO', 'ALTAÏR', 'SOLARIS'];

const REGION_TEMPLATES = [
  "Bassin d'Achéron",
  "Dorsale d'Oxyde",
  'Faille de Prométhée',
  'Calotte Boréale',
  'Plateau du Méridien',
  'Cratère de Silice',
  'Mer de Basalte',
  'Crête des Alizés',
  "Fosse d'Obsidienne",
  'Toundra de Borée',
  'Arc du Terminateur',
  'Plaine de Ferrugine',
];

const ANCHORS: Array<[number, number, number]> = [
  [0.0, 0.94, 0.34],    // Nord / Polaire
  [0.92, 0.16, 0.36],   // Est Équatorial
  [-0.90, 0.12, 0.42],  // Ouest Équatorial
  [0.10, -0.88, -0.46], // Sud / Polaire
  [0.12, 0.06, -0.99],  // Hémisphère Opposé
];

const cache = new Map<number, PlanetIdentity>();

export function getPlanetIdentity(seed: number): PlanetIdentity {
  const cached = cache.get(seed);
  if (cached) return cached;

  const rng = new SeededRNG((seed ^ 0x51a7c3) >>> 0);
  const pName = PREFIXES[rng.int(0, PREFIXES.length - 1)];
  const pNum = ROMAN[rng.int(0, ROMAN.length - 1)];
  const sec = SECTORS[rng.int(0, SECTORS.length - 1)];
  const codeName = `${pName}-${pNum}`;
  const sectorName = `SECTEUR ${sec}`;

  // Tirer 5 noms géographiques distincts, en garantissant la Calotte Boréale au pôle nord
  const pool = REGION_TEMPLATES.slice();
  const picked: string[] = [];
  if (rng.next() < 0.72) {
    picked.push('Calotte Boréale');
    const idx = pool.indexOf('Calotte Boréale');
    if (idx >= 0) pool.splice(idx, 1);
  }
  while (picked.length < 5 && pool.length > 0) {
    const i = rng.int(0, pool.length - 1);
    picked.push(pool.splice(i, 1)[0]);
  }

  const yaw = rng.range(0, Math.PI * 2);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const regions: NamedRegion[] = ANCHORS.map((a, idx) => {
    // Garder l'ancre polaire près du pôle nord, faire pivoter les autres avec le seed
    const rx = idx === 0 ? a[0] : a[0] * cosY - a[2] * sinY;
    const rz = idx === 0 ? a[2] : a[0] * sinY + a[2] * cosY;
    const len = Math.hypot(rx, a[1], rz) || 1;
    return {
      id: idx,
      name: picked[idx] ?? `Secteur ${idx + 1}`,
      anchorNormal: [rx / len, a[1] / len, rz / len],
    };
  });

  const identity: PlanetIdentity = {
    seed,
    codeName,
    sectorName,
    fullDesignation: `${codeName} // ${sectorName}`,
    regions,
  };
  cache.set(seed, identity);
  return identity;
}

export function getRegionForNormal(
  normal: [number, number, number],
  identity: PlanetIdentity
): NamedRegion {
  let best = identity.regions[0];
  let bestDot = -2;
  for (const r of identity.regions) {
    const d =
      normal[0] * r.anchorNormal[0] +
      normal[1] * r.anchorNormal[1] +
      normal[2] * r.anchorNormal[2];
    if (d > bestDot) {
      bestDot = d;
      best = r;
    }
  }
  return best;
}

export function getRegionNameForTile(
  tiles: TileData[],
  tileId: number | undefined,
  seed: number
): string {
  if (tileId === undefined) return getPlanetIdentity(seed).regions[0].name;
  const tile = tiles[tileId];
  if (!tile) return getPlanetIdentity(seed).regions[0].name;
  return getRegionForNormal(tile.normal, getPlanetIdentity(seed)).name;
}
