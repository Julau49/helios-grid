import { applyTrustDelta } from './anomaly_engine';
import type { DynamicOpState } from './narrative_types';
import { SeededRNG } from './prng';
import { getPlanetIdentity, getRegionForNormal } from './toponymy';
import type { GameState, PowerGridSnapshot, TileData } from './types';

const OP_INTERVAL_TICKS = 720; // ~12 min virtuelles
const MAX_ACTIVE_OPS = 2;

export function stepDynamicOps(
  state: GameState,
  tiles: TileData[],
  power: PowerGridSnapshot,
  rng: SeededRNG
): { spawned?: DynamicOpState; completed?: DynamicOpState } {
  if (!state.dynamicOps) state.dynamicOps = [];
  let completed: DynamicOpState | undefined;
  let spawned: DynamicOpState | undefined;

  // 1. Progression & expiration des opérations actives
  for (let i = state.dynamicOps.length - 1; i >= 0; i--) {
    const op = state.dynamicOps[i];
    if (state.tick >= op.expiresAtTick) {
      state.dynamicOps.splice(i, 1);
      continue;
    }

    let done = false;
    if (op.kind === 'cool_tile' && op.tileId !== undefined) {
      const heat = state.tileHeat[op.tileId] ?? 0;
      op.progressValue = heat;
      if (heat <= op.targetValue) done = true;
    } else if (op.kind === 'power_surplus') {
      op.progressValue = Math.max(0, Math.round(power.netFlowMW));
      if (power.netFlowMW >= op.targetValue) done = true;
    } else if (op.kind === 'export_burst') {
      op.progressValue = state.salesCount ?? 0;
      if ((state.salesCount ?? 0) >= op.targetValue) done = true;
    } else if (op.kind === 'polar_boost') {
      const cur = Math.round(power.totalProductionMW);
      op.progressValue = cur;
      if (cur >= op.targetValue) done = true;
    } else if (op.kind === 'repair_sector') {
      const damaged = Object.values(state.buildings).filter((b) => b.integrity < 85).length;
      op.progressValue = damaged;
      if (damaged === 0) done = true;
    }

    if (done) {
      state.credits += op.rewardCredits;
      state.stats.totalCreditsEarned += op.rewardCredits;
      state.science += op.rewardScience;
      applyTrustDelta(state, { [op.rewardTrustSpeaker]: 4 });
      completed = op;
      state.dynamicOps.splice(i, 1);
    }
  }

  // 2. Génération périodique (max 2 actives simultanément)
  if (
    state.tick >= 360 &&
    state.tick % OP_INTERVAL_TICKS === 0 &&
    state.dynamicOps.length < MAX_ACTIVE_OPS
  ) {
    const identity = getPlanetIdentity(state.seed);
    const region = identity.regions[rng.int(0, identity.regions.length - 1)];
    const hotBuilding = Object.values(state.buildings).find((b) => b.localHeat > 62);
    const damagedCount = Object.values(state.buildings).filter((b) => b.integrity < 85).length;

    let op: DynamicOpState;
    if (hotBuilding) {
      const rName = getRegionForNormal(tiles[hotBuilding.tileId].normal, identity).name;
      op = {
        id: `op_${state.tick}`,
        regionIndex: region.id,
        regionName: rName,
        tileId: hotBuilding.tileId,
        kind: 'cool_tile',
        title: `Surcharge sur ${rName}`,
        description: 'Ramener la température locale sous 60 °K avant dérive.',
        targetValue: 60,
        progressValue: Math.round(hotBuilding.localHeat),
        expiresAtTick: state.tick + 240,
        rewardCredits: 220 + state.era * 160,
        rewardScience: 25 + state.era * 15,
        rewardTrustSpeaker: 'kaelen',
      };
    } else if (damagedCount >= 1) {
      op = {
        id: `op_${state.tick}`,
        regionIndex: region.id,
        regionName: region.name,
        kind: 'repair_sector',
        title: `Maintenance — ${region.name}`,
        description: 'Restaurer l\'intégrité de toutes les structures (< 85 %).',
        targetValue: 0,
        progressValue: damagedCount,
        expiresAtTick: state.tick + 240,
        rewardCredits: 200 + state.era * 140,
        rewardScience: 18 + state.era * 10,
        rewardTrustSpeaker: 'elena',
      };
    } else if (rng.next() < 0.5) {
      const targetSales = (state.salesCount ?? 0) + 1;
      op = {
        id: `op_${state.tick}`,
        regionIndex: region.id,
        regionName: region.name,
        kind: 'export_burst',
        title: `Fenêtre d'export — ${region.name}`,
        description: 'Effectuer une vente sur le marché orbital avant fermeture.',
        targetValue: targetSales,
        progressValue: state.salesCount ?? 0,
        expiresAtTick: state.tick + 220,
        rewardCredits: 260 + state.era * 210,
        rewardScience: 15,
        rewardTrustSpeaker: 'marek',
      };
    } else {
      const surplusTarget = Math.max(25, Math.round(power.totalProductionMW * 0.2));
      op = {
        id: `op_${state.tick}`,
        regionIndex: region.id,
        regionName: region.name,
        kind: 'power_surplus',
        title: `Pic de réserve — ${region.name}`,
        description: `Dégager +${surplusTarget} MW nets pour stabiliser les relais.`,
        targetValue: surplusTarget,
        progressValue: Math.max(0, Math.round(power.netFlowMW)),
        expiresAtTick: state.tick + 220,
        rewardCredits: 240 + state.era * 180,
        rewardScience: 28 + state.era * 12,
        rewardTrustSpeaker: 'elena',
      };
    }

    state.dynamicOps.push(op);
    spawned = op;
  }

  return { spawned, completed };
}
