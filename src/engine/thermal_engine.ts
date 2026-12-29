import { BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { getTilesWithinRadius } from './planet_generator';
import { getRelicModifiers } from './relic_engine';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, TileData } from './types';

export interface ThermalResult {
  globalHeat: number;
  dissipatedHeatTotal: number;
  overheatedTiles: number[];
}

export function stepThermal(
  state: GameState,
  tiles: TileData[],
  mods: TechModifiers,
  power: PowerGridSnapshot,
  eventHeatDelta: number
): ThermalResult {
  const n = tiles.length;
  if (state.tileHeat.length !== n) {
    state.tileHeat = new Array(n).fill(0);
  }

  const th = ECONOMY_CONFIG.thermal;
  const planetMod = ECONOMY_CONFIG.prestige.modifiers[state.planetModifier];
  const relicMods = getRelicModifiers(state);
  const passiveFactor = mods.passiveHeatReduction ? 1 - th.passiveHeatReductionTech : 1;
  const magnetoFactor = mods.magnetosphere ? 1 - th.magnetosphereHeatReduction : 1;

  const delta = new Float32Array(n);
  let dissipatedHeatTotal = 0;

  // 1. Génération thermique (avec relique RL-06 heatMult) & refroidissement actif sans froid gratuit à 0 MW
  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (!def || !b.enabled || b.integrity <= 0 || b.buildProgress < 1) continue;
    const tid = b.tileId;
    const lvlMult = def.levelOutputMult[b.level - 1];
    const pRatio = Math.max(0, power.tilePowerRatio[tid]);
    const eff = def.powerDemandMW > 0 ? pRatio : b.lastEfficiency > 0 ? b.lastEfficiency : 1;

    let heatGen =
      def.heatOutput *
      lvlMult *
      passiveFactor *
      mods.heatOutputMult *
      planetMod.heatMult *
      relicMods.heatMult *
      Math.max(0.15, eff);
    if (b.typeId === 'tokamak_fusion') {
      heatGen *= mods.tokamakHeatMult;
      if (b.lastEfficiency <= 0.01) heatGen = def.heatOutput * 0.1 * relicMods.heatMult;
    }
    if (def.powerType === 'solar' && state.planetModifier === 'tidally_locked') {
      heatGen *= 1.1;
    }
    delta[tid] += heatGen * 0.24;

    if (def.coolingOutput && def.coolingOutput > 0) {
      // Zéro refroidissement gratuit à 0 MW (BUG-09)
      const coolRatio = def.powerDemandMW > 0 ? pRatio : Math.max(0, pRatio);
      if (coolRatio > 0) {
        const polarBonus = tiles[tid].biome === 'cryo_pole' ? th.polarCoolingBonus * mods.polarHeatpipeMult : 1;
        const coolPower = def.coolingOutput * lvlMult * polarBonus * mods.coolingMult * coolRatio;
        const targets = getTilesWithinRadius(tiles, tid, def.coolingRadius ?? 0);
        // Diviser la puissance cryo UNIQUEMENT sur les tuiles réellement bâties dans le rayon
        const builtTargets = targets.filter((t) => Boolean(state.buildings[t] || t === state.hqTileId));
        const denom = Math.max(1, builtTargets.length);
        const share = coolPower / denom;
        for (const targetId of builtTargets) {
          delta[targetId] -= share * 0.42;
        }
        dissipatedHeatTotal += coolPower;
      }
    }
  }

  // 2. Diffusion thermique vers les voisins (25 %, réduite de 60 % par Confinement Thermique)
  const diffRate = th.neighborDiffusionRate * (mods.thermalContainment ? 1 - th.containmentReduction : 1);
  const nextHeat = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const cur = state.tileHeat[i];
    let neighborSum = 0;
    const nbrs = tiles[i].neighbors;
    for (let j = 0; j < nbrs.length; j++) {
      neighborSum += state.tileHeat[nbrs[j]];
    }
    const neighborAvg = nbrs.length > 0 ? neighborSum / nbrs.length : 0;
    const diffused = cur + (neighborAvg - cur) * diffRate * 0.14;
    // Utilisation directe de globalAmbientDecay configuré dans economy_config.json
    const ambientDecay = tiles[i].biome === 'cryo_pole' ? th.globalAmbientDecay * 1.65 : th.globalAmbientDecay;
    const val = (diffused + delta[i] + eventHeatDelta * 0.03) * (1 - ambientDecay);
    nextHeat[i] = Math.max(0, Math.min(150, val));
  }

  let heatSum = 0;
  let activeCount = 0;
  const overheatedTiles: number[] = [];

  for (let i = 0; i < n; i++) {
    state.tileHeat[i] = nextHeat[i];
    if (state.buildings[i]) {
      state.buildings[i].localHeat = nextHeat[i];
      heatSum += nextHeat[i];
      activeCount++;
      if (nextHeat[i] > th.localOverheatTemp) {
        overheatedTiles.push(i);
      }
    }
  }

  const avgHeat = activeCount > 0 ? heatSum / activeCount : 0;
  const targetGlobal = Math.max(
    0,
    Math.min(
      100,
      (avgHeat * 0.85 + Math.max(0, heatSum * th.globalHeatScale * 0.25) + eventHeatDelta * 0.45) *
        magnetoFactor *
        relicMods.heatMult
    )
  );
  state.globalHeat = state.globalHeat + (targetGlobal - state.globalHeat) * 0.12;

  return {
    globalHeat: state.globalHeat,
    dissipatedHeatTotal,
    overheatedTiles,
  };
}
