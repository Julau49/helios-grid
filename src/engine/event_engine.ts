import { BUILDING_MAP, ECONOMY_CONFIG, EVENTS } from './data_registry';
import { getTilesWithinRadius } from './planet_generator';
import type { SeededRNG } from './prng';
import type { TechModifiers } from './tech_engine';
import type { GameState, ResourceId, TileData } from './types';

export interface ActiveEventModifiers {
  solarMult: number;
  stormBonusMW: number;
  heatDelta: number;
  wearMult: number;
  isStormActive: boolean;
  auroraActive: boolean;
  marketShocks: Partial<Record<ResourceId, number>>;
  meteorEvents: Array<{ targetTileId: number; intercepted: boolean; defenderTileId?: number }>;
}

export function stepEvents(
  state: GameState,
  tiles: TileData[],
  rng: SeededRNG,
  mods: TechModifiers,
  nextEventCountdown: { value: number }
): ActiveEventModifiers {
  const out: ActiveEventModifiers = {
    solarMult: 1,
    stormBonusMW: 0,
    heatDelta: 0,
    wearMult: 1,
    isStormActive: false,
    auroraActive: false,
    marketShocks: {},
    meteorEvents: [],
  };

  // Décrément des événements actifs
  for (let i = state.activeEvents.length - 1; i >= 0; i--) {
    const ev = state.activeEvents[i];
    ev.remainingTicks--;
    if (ev.remainingTicks <= 0) {
      state.activeEvents.splice(i, 1);
      continue;
    }
    const def = EVENTS.find((e) => e.id === ev.id);
    if (!def) continue;

    const sev = ev.severity * mods.disasterSeverityMult;
    if (def.solarMult !== undefined) {
      out.solarMult *= 1 + (def.solarMult - 1) * Math.max(0.4, sev);
    }
    if (def.stormBonusMW !== undefined) {
      out.stormBonusMW += def.stormBonusMW * ev.severity;
      out.isStormActive = true;
    }
    if (def.heatDelta !== undefined) {
      out.heatDelta += def.heatDelta * (def.heatDelta > 0 ? sev : 1);
    }
    if (def.wearMult !== undefined) {
      out.wearMult *= 1 + (def.wearMult - 1) * sev;
    }
    if (def.aurora) {
      out.auroraActive = true;
    }
    if (def.marketShockResource && def.marketShockMult && def.marketShockResource !== 'all') {
      out.marketShocks[def.marketShockResource] =
        (out.marketShocks[def.marketShockResource] ?? 1) * def.marketShockMult;
    }

    // Impact de météorites ponctuel
    if (def.type === 'meteor_shower' && ev.remainingTicks % 18 === 0) {
      const builtIds = Object.keys(state.buildings).map(Number);
      if (builtIds.length > 0) {
        const targetTileId = rng.pick(builtIds);
        const defender = findLaserDefender(state, tiles, targetTileId);
        if (defender !== undefined) {
          state.stats.meteoritesIntercepted++;
          out.meteorEvents.push({ targetTileId, intercepted: true, defenderTileId: defender });
        } else {
          const target = state.buildings[targetTileId];
          if (target) {
            const dmg = 14 * sev * (1 - mods.incidentInsurance * 0.4);
            target.integrity = Math.max(5, target.integrity - dmg);
          }
          out.meteorEvents.push({ targetTileId, intercepted: false });
        }
      }
    }
  }

  // Déclenchement périodique de nouveaux événements (chaleur globale > 50 % augmente la fréquence)
  nextEventCountdown.value--;
  if (nextEventCountdown.value <= 0 && state.activeEvents.length < 2) {
    const heatFactor =
      state.globalHeat > ECONOMY_CONFIG.thermal.globalCriticalThreshold
        ? 0.55
        : state.globalHeat > ECONOMY_CONFIG.thermal.globalStormThreshold
          ? 0.72
          : 1;
    const planetMod = ECONOMY_CONFIG.prestige.modifiers[state.planetModifier];
    const pool = EVENTS.filter((e) => e.minEra <= state.era);
    if (pool.length > 0) {
      const totalW = pool.reduce((s, e) => s + e.baseWeight, 0);
      let roll = rng.range(0, totalW);
      let chosen = pool[0];
      for (const e of pool) {
        roll -= e.baseWeight;
        if (roll <= 0) {
          chosen = e;
          break;
        }
      }
      const dur = rng.int(chosen.durationTicks[0], chosen.durationTicks[1]);
      const sev = rng.range(chosen.severityRange[0], chosen.severityRange[1]);
      state.activeEvents.push({
        id: chosen.id,
        type: chosen.type,
        remainingTicks: dur,
        severity: sev,
      });
    }
    const minI = Math.round((ECONOMY_CONFIG.events.minIntervalTicks * heatFactor) / planetMod.stormMult);
    const maxI = Math.round((ECONOMY_CONFIG.events.maxIntervalTicks * heatFactor) / planetMod.stormMult);
    nextEventCountdown.value = rng.int(Math.max(120, minI), Math.max(200, maxI));
  }

  return out;
}

function findLaserDefender(state: GameState, tiles: TileData[], targetTileId: number): number | undefined {
  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (def?.defenseRadius && b.enabled && b.integrity > 0 && b.buildProgress >= 1) {
      const covered = getTilesWithinRadius(tiles, b.tileId, def.defenseRadius);
      if (covered.includes(targetTileId)) return b.tileId;
    }
  }
  return undefined;
}
