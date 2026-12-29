import { SeededRNG } from './prng';
import type { BiomeId, GameState, TileData } from './types';

type Vec3 = [number, number, number];

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function buildTangentBasis(n: Vec3): [Vec3, Vec3] {
  const ref: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = normalize(cross(ref, n));
  const b = normalize(cross(n, t));
  return [t, b];
}

function vertexKey(v: Vec3): string {
  const s = 10000;
  return `${Math.round(v[0] * s)},${Math.round(v[1] * s)},${Math.round(v[2] * s)}`;
}

function icosahedron(): { verts: Vec3[]; faces: [number, number, number][] } {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts: Vec3[] = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ];
  const verts = rawVerts.map(normalize);
  const rawFaces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  // S'assurer que chaque triangle est orienté CCW vu de l'extérieur
  const faces = rawFaces.map(([a, b, c]): [number, number, number] => {
    const ab = sub(verts[b], verts[a]);
    const ac = sub(verts[c], verts[a]);
    const n = cross(ab, ac);
    return dot(n, verts[a]) >= 0 ? [a, b, c] : [a, c, b];
  });
  return { verts, faces };
}

function fbmSpherical(x: number, y: number, z: number, seedOffset: number): number {
  const s1 = Math.sin(x * 3.1 + seedOffset) * Math.cos(y * 2.9 - seedOffset * 0.7) * Math.sin(z * 3.3 + 0.5);
  const s2 = Math.cos(x * 5.7 - z * 4.3 + seedOffset * 1.3) * Math.sin(y * 5.1 + 1.1) * 0.5;
  const s3 = Math.sin((x + y) * 8.2 - z * 6.4 + seedOffset * 0.4) * 0.25;
  return s1 + s2 + s3;
}

const BIOME_ALTITUDE: Record<BiomeId, number> = {
  regolith: 0.04,
  silicon_crater: -0.05,
  geothermal_rift: -0.09,
  cryo_pole: 0.08,
  basalt_plateau: 0.14,
  stratosphere_peak: 0.28,
};

/**
 * Génère le polyèdre dual de Goldberg exact (F=5 → 252 tuiles, F=6 → 362 tuiles)
 * avec tri angulaire CCW strict sur chaque polygone (pentagones et hexagones).
 */
export function generatePlanet(
  seed: number,
  planetSize: 'standard' | 'large' = 'standard',
  planetModifier: GameState['planetModifier'] = 'balanced'
): TileData[] {
  const F = planetSize === 'large' ? 6 : 5;
  const { verts: icoVerts, faces: icoFaces } = icosahedron();

  const vertMap = new Map<string, number>();
  const uniqueVerts: Vec3[] = [];
  const subFaces: [number, number, number][] = [];

  const getOrAddVert = (p: Vec3): number => {
    const n = normalize(p);
    const key = vertexKey(n);
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = uniqueVerts.length;
    uniqueVerts.push(n);
    vertMap.set(key, idx);
    return idx;
  };

  for (const [ai, bi, ci] of icoFaces) {
    const A = icoVerts[ai];
    const B = icoVerts[bi];
    const C = icoVerts[ci];
    const grid: number[][] = [];
    for (let i = 0; i <= F; i++) {
      const row: number[] = [];
      for (let j = 0; j <= F - i; j++) {
        const k = F - i - j;
        const p: Vec3 = [
          (A[0] * k + B[0] * i + C[0] * j) / F,
          (A[1] * k + B[1] * i + C[1] * j) / F,
          (A[2] * k + B[2] * i + C[2] * j) / F,
        ];
        row.push(getOrAddVert(p));
      }
      grid.push(row);
    }
    for (let i = 0; i < F; i++) {
      for (let j = 0; j < F - i; j++) {
        const v0 = grid[i][j];
        const v1 = grid[i + 1][j];
        const v2 = grid[i][j + 1];
        subFaces.push([v0, v1, v2]);
        if (i + j < F - 1) {
          const v3 = grid[i + 1][j + 1];
          subFaces.push([v1, v3, v2]);
        }
      }
    }
  }

  // Centroïdes normalisés de chaque face subdivisée
  const centroids: Vec3[] = subFaces.map(([a, b, c]) =>
    normalize([
      uniqueVerts[a][0] + uniqueVerts[b][0] + uniqueVerts[c][0],
      uniqueVerts[a][1] + uniqueVerts[b][1] + uniqueVerts[c][1],
      uniqueVerts[a][2] + uniqueVerts[b][2] + uniqueVerts[c][2],
    ])
  );

  // Adjacences sommet -> faces et sommet -> sommets voisins
  const vertFaces: number[][] = Array.from({ length: uniqueVerts.length }, () => []);
  const vertNeighbors: Set<number>[] = Array.from({ length: uniqueVerts.length }, () => new Set());

  for (let fi = 0; fi < subFaces.length; fi++) {
    const [a, b, c] = subFaces[fi];
    vertFaces[a].push(fi);
    vertFaces[b].push(fi);
    vertFaces[c].push(fi);
    vertNeighbors[a].add(b).add(c);
    vertNeighbors[b].add(a).add(c);
    vertNeighbors[c].add(a).add(b);
  }

  const rng = new SeededRNG(seed ^ 0x51a7e1);
  const seedOffsetA = rng.range(0, 100);
  const seedOffsetB = rng.range(0, 100);
  const seedOffsetC = rng.range(0, 100);

  const tiles: TileData[] = [];

  for (let i = 0; i < uniqueVerts.length; i++) {
    const normal = uniqueVerts[i];
    const [T, B] = buildTangentBasis(normal);

    // Tri angulaire CCW strict des sommets de la tuile (centroïdes des faces adjacentes)
    const polyVerts = vertFaces[i]
      .map((fi) => {
        const c = centroids[fi];
        const d = sub(c, normal);
        const angle = Math.atan2(dot(d, B), dot(d, T));
        return { c, angle };
      })
      .sort((p, q) => p.angle - q.angle)
      .map((entry) => entry.c);

    // Vérification défensive de l'orientation CCW : si inversée, retourner
    if (polyVerts.length >= 3) {
      const e1 = sub(polyVerts[1], normal);
      const e2 = sub(polyVerts[2], normal);
      if (dot(cross(e1, e2), normal) < 0) {
        polyVerts.reverse();
      }
    }

    // Tri angulaire CCW des voisins
    const neighbors = Array.from(vertNeighbors[i])
      .map((ni) => {
        const d = sub(uniqueVerts[ni], normal);
        return { ni, angle: Math.atan2(dot(d, B), dot(d, T)) };
      })
      .sort((p, q) => p.angle - q.angle)
      .map((entry) => entry.ni);

    const lat = Math.asin(Math.max(-1, Math.min(1, normal[1])));
    const lon = Math.atan2(normal[2], normal[0]);
    const absLat = Math.abs(lat);

    const n1 = fbmSpherical(normal[0], normal[1], normal[2], seedOffsetA);
    const n2 = fbmSpherical(normal[0] * 1.4, normal[1] * 1.4, normal[2] * 1.4, seedOffsetB);
    const n3 = fbmSpherical(normal[0] * 0.9, normal[1] * 0.9, normal[2] * 0.9, seedOffsetC);

    let biome: BiomeId = 'regolith';
    const poleThreshold = planetModifier === 'cryo_desert' ? 0.62 : 0.96;
    const volcanicBias = planetModifier === 'volcanic' ? 0.25 : 0;

    if (absLat > poleThreshold) {
      biome = 'cryo_pole';
    } else if (n1 > 0.62 - volcanicBias) {
      biome = 'geothermal_rift';
    } else if (n2 > 0.56) {
      biome = 'stratosphere_peak';
    } else if (n3 > 0.34) {
      biome = 'silicon_crater';
    } else if (n1 < -0.32) {
      biome = 'basalt_plateau';
    } else {
      biome = 'regolith';
    }

    const jitter = rng.range(-0.025, 0.025);
    const altitude = BIOME_ALTITUDE[biome] + jitter;

    tiles.push({
      id: i,
      normal,
      lat,
      lon,
      neighbors,
      biome,
      altitude,
      vertices: polyVerts,
      isPentagon: polyVerts.length === 5,
    });
  }

  // Garantir un minimum de représentativité pour chaque biome
  ensureMinimumBiomes(tiles, rng);
  return tiles;
}

function ensureMinimumBiomes(tiles: TileData[], rng: SeededRNG): void {
  const counts: Record<BiomeId, number> = {
    regolith: 0,
    silicon_crater: 0,
    geothermal_rift: 0,
    cryo_pole: 0,
    basalt_plateau: 0,
    stratosphere_peak: 0,
  };
  for (const t of tiles) counts[t.biome]++;

  const minimums: Array<[BiomeId, number]> = [
    ['cryo_pole', 8],
    ['geothermal_rift', 10],
    ['silicon_crater', 18],
    ['stratosphere_peak', 10],
    ['basalt_plateau', 18],
  ];

  for (const [biome, minCount] of minimums) {
    let guard = 0;
    while (counts[biome] < minCount && guard < 200) {
      guard++;
      const idx = rng.int(0, tiles.length - 1);
      const t = tiles[idx];
      if (t.biome === 'regolith') {
        counts[t.biome]--;
        t.biome = biome;
        t.altitude = BIOME_ALTITUDE[biome] + rng.range(-0.02, 0.02);
        counts[biome]++;
      }
    }
  }
}

/** Distance topologique exacte (BFS) entre deux tuiles, bornée à maxDist */
export function getTilesWithinRadius(tiles: TileData[], originId: number, radius: number): number[] {
  if (radius <= 0) return [originId];
  const visited = new Set<number>([originId]);
  let frontier = [originId];
  for (let d = 0; d < radius; d++) {
    const next: number[] = [];
    for (const tid of frontier) {
      for (const n of tiles[tid].neighbors) {
        if (!visited.has(n)) {
          visited.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return Array.from(visited);
}
