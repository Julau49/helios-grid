import { BUILDING_MAP } from '../engine/data_registry';
import type { HeliosSimulation } from '../engine/simulation';
import type { BiomeId } from '../engine/types';

/**
 * Trouve la tuile libre éligible la plus proche du Q.G. (priorité aux tuiles
 * adjacentes au réseau électrique existant pour un raccordement automatique).
 */
export function findBestEligibleTile(
  sim: HeliosSimulation,
  buildingTypeId?: string,
  biomeIds?: BiomeId[]
): { primaryTileId: number | null; hintTileIds: number[] } {
  const s = sim.state;
  const hqTid = sim.getHQTileId();
  const hqTile = sim.tiles[hqTid];
  if (!hqTile) return { primaryTileId: null, hintTileIds: [] };

  const def = buildingTypeId ? BUILDING_MAP[buildingTypeId] : undefined;
  const allowedBiomes: BiomeId[] | null =
    biomeIds && biomeIds.length > 0
      ? biomeIds
      : def && def.allowedBiomes !== 'any'
        ? def.allowedBiomes
        : null;
  const preferredBiomes = def?.preferredBiomes ?? [];

  const connectedSet = new Set<number>();
  connectedSet.add(hqTid);
  for (const b of Object.values(s.buildings)) {
    connectedSet.add(b.tileId);
  }

  const candidates = sim.tiles
    .filter((t) => {
      if (t.id === hqTid || s.buildings[t.id]) return false;
      if (allowedBiomes && !allowedBiomes.includes(t.biome)) return false;
      return true;
    })
    .map((t) => {
      const distDot =
        t.normal[0] * hqTile.normal[0] +
        t.normal[1] * hqTile.normal[1] +
        t.normal[2] * hqTile.normal[2];
      const adjacentToGrid = t.neighbors.some((nid) => connectedSet.has(nid));
      const isPreferred = preferredBiomes.includes(t.biome);
      // Score : priorité adjacence réseau (+0.6), biome préféré (+0.35), proximité Q.G.
      const score = distDot + (adjacentToGrid ? 0.6 : 0) + (isPreferred ? 0.35 : 0);
      return { id: t.id, score };
    })
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) return { primaryTileId: null, hintTileIds: [] };
  return {
    primaryTileId: candidates[0].id,
    hintTileIds: candidates.slice(1, 5).map((c) => c.id),
  };
}
