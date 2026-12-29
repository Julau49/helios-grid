import type { GameState, TileData } from './types';

function unwrapDeltaLon(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Détecte une vraie boucle électrique continue ceinturant les 360° de longitude
 * autour de l'équateur (|lat| < 35° <=> |ny| < 0.5736).
 * Algorithme : pour chaque composante connexe du sous-graphe équatorial bâti,
 * on accumule la longitude déroulée via BFS ; une arête reliant deux nœuds déjà atteints
 * avec |cum[u] + dLon(u,v) - cum[v]| >= 1.85*PI prouve mathématiquement un tour complet du globe.
 */
export function detectEquatorialLoop(
  state: GameState,
  tiles: TileData[]
): { formed: boolean; tileIds: number[] } {
  const maxAbsY = Math.sin((35 * Math.PI) / 180); // ~0.5736
  const eqBuilt = new Set<number>();

  for (const b of Object.values(state.buildings)) {
    const t = tiles[b.tileId];
    if (t && b.enabled && b.integrity > 0 && Math.abs(t.normal[1]) <= maxAbsY) {
      eqBuilt.add(b.tileId);
    }
  }
  if (state.hqTileId !== undefined) {
    const ht = tiles[state.hqTileId];
    if (ht && Math.abs(ht.normal[1]) <= maxAbsY) {
      eqBuilt.add(state.hqTileId);
    }
  }

  if (eqBuilt.size < 8) return { formed: false, tileIds: [] };

  const visited = new Set<number>();
  const cumLon = new Map<number, number>();
  const threshold = Math.PI * 1.82;

  for (const start of eqBuilt) {
    if (visited.has(start)) continue;
    const queue: number[] = [start];
    const comp: number[] = [start];
    visited.add(start);
    cumLon.set(start, 0);
    let loopFound = false;

    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const tu = tiles[u];
      const uLon = Math.atan2(tu.normal[2], tu.normal[0]);
      const uCum = cumLon.get(u)!;

      for (const v of tu.neighbors) {
        if (!eqBuilt.has(v)) continue;
        const tv = tiles[v];
        const vLon = Math.atan2(tv.normal[2], tv.normal[0]);
        const dLon = unwrapDeltaLon(uLon, vLon);
        if (!visited.has(v)) {
          visited.add(v);
          cumLon.set(v, uCum + dLon);
          queue.push(v);
          comp.push(v);
        } else {
          const winding = Math.abs(uCum + dLon - cumLon.get(v)!);
          if (winding >= threshold) {
            loopFound = true;
          }
        }
      }
    }

    if (loopFound) {
      return { formed: true, tileIds: comp };
    }
  }

  return { formed: false, tileIds: [] };
}
