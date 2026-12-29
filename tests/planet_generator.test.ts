import { describe, expect, it } from 'vitest';
import { generatePlanet, getTilesWithinRadius } from '../src/engine/planet_generator';

function cross(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function dot(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function sub(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

describe('planet_generator (Goldberg dual exact)', () => {
  it('génère exactement 252 tuiles (12 pentagones + 240 hexagones) en taille standard', () => {
    const tiles = generatePlanet(42, 'standard');
    expect(tiles.length).toBe(252);
    const pentagons = tiles.filter((t) => t.isPentagon);
    const hexagons = tiles.filter((t) => !t.isPentagon);
    expect(pentagons.length).toBe(12);
    expect(hexagons.length).toBe(240);
    for (const p of pentagons) {
      expect(p.vertices.length).toBe(5);
      expect(p.neighbors.length).toBe(5);
    }
    for (const h of hexagons) {
      expect(h.vertices.length).toBe(6);
      expect(h.neighbors.length).toBe(6);
    }
  });

  it('génère exactement 362 tuiles (12 pentagones + 350 hexagones) en taille large', () => {
    const tiles = generatePlanet(1337, 'large');
    expect(tiles.length).toBe(362);
    expect(tiles.filter((t) => t.isPentagon).length).toBe(12);
    expect(tiles.filter((t) => !t.isPentagon).length).toBe(350);
  });

  it('garantit une symétrie stricte des adjacences et une orientation CCW sur 100 % des tuiles', () => {
    const tiles = generatePlanet(9001, 'standard');
    for (const t of tiles) {
      // Symétrie adjacence
      for (const nid of t.neighbors) {
        expect(tiles[nid].neighbors).toContain(t.id);
      }
      // Orientation CCW stricte de toutes les tranches triangulaires du polygone
      for (let i = 0; i < t.vertices.length; i++) {
        const v1 = t.vertices[i];
        const v2 = t.vertices[(i + 1) % t.vertices.length];
        const c = cross(sub(v1, t.normal), sub(v2, t.normal));
        expect(dot(c, t.normal)).toBeGreaterThan(0);
      }
    }
  });

  it('assure la présence des 6 biomes et un rayon BFS cohérent', () => {
    const tiles = generatePlanet(77, 'standard');
    const biomes = new Set(tiles.map((t) => t.biome));
    expect(biomes.size).toBe(6);

    const r1 = getTilesWithinRadius(tiles, 0, 1);
    expect(r1.length).toBe(tiles[0].neighbors.length + 1);
  });
});
