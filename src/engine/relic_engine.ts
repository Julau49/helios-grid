import relicsRaw from '../data/relics.json';
import type { RelicDef } from './narrative_types';
import type { GameState } from './types';

export const RELICS: RelicDef[] = relicsRaw as RelicDef[];
export const RELIC_MAP: Record<string, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export interface RelicModifiers {
  lineLossMult: number;       // 1.0 - sum(lineLossReduction)
  batteryNightMult: number;   // 1.0 + sum(batteryNightBonus)
  anomalyScienceMult: number; // 1.0 + sum(anomalyScienceMult)
  droneSpeedMult: number;     // 1.0 + sum(droneSpeedMult)
  solarMult: number;          // 1.0 + sum(solarBonus)
  heatMult: number;           // 1.0 - sum(heatReduction)
  tradeMult: number;          // 1.0 + sum(tradeBonus)
  repairMult: number;         // 1.0 - sum(repairDiscount)
  eclipseSolarBonus: number;  // sum(eclipseResilience)
  dysonCreditMult: number;    // 1.0 - sum(dysonDiscount)
}

export function getRelicModifiers(state: GameState): RelicModifiers {
  const mods: RelicModifiers = {
    lineLossMult: 1,
    batteryNightMult: 1,
    anomalyScienceMult: 1,
    droneSpeedMult: 1,
    solarMult: 1,
    heatMult: 1,
    tradeMult: 1,
    repairMult: 1,
    eclipseSolarBonus: 0,
    dysonCreditMult: 1,
  };
  for (const id of state.relicsUnlocked ?? []) {
    const def = RELIC_MAP[id];
    if (!def) continue;
    const m = def.modifiers;
    if (m.lineLossReduction) mods.lineLossMult -= m.lineLossReduction;
    if (m.batteryNightBonus) mods.batteryNightMult += m.batteryNightBonus;
    if (m.anomalyScienceMult) mods.anomalyScienceMult += m.anomalyScienceMult;
    if (m.droneSpeedMult) mods.droneSpeedMult += m.droneSpeedMult;
    if (m.solarBonus) mods.solarMult += m.solarBonus;
    if (m.heatReduction) mods.heatMult -= m.heatReduction;
    if (m.tradeBonus) mods.tradeMult += m.tradeBonus;
    if (m.repairDiscount) mods.repairMult -= m.repairDiscount;
    if (m.eclipseResilience) mods.eclipseSolarBonus += m.eclipseResilience;
    if (m.dysonDiscount) mods.dysonCreditMult -= m.dysonDiscount;
  }
  mods.lineLossMult = Math.max(0.65, mods.lineLossMult);
  mods.heatMult = Math.max(0.7, mods.heatMult);
  mods.repairMult = Math.max(0.55, mods.repairMult);
  mods.dysonCreditMult = Math.max(0.7, mods.dysonCreditMult);
  return mods;
}

export function unlockRelic(state: GameState, relicId: string): boolean {
  if (!RELIC_MAP[relicId]) return false;
  if (!state.relicsUnlocked) state.relicsUnlocked = [];
  if (state.relicsUnlocked.includes(relicId)) return false;
  state.relicsUnlocked.push(relicId);
  return true;
}
