import { ECONOMY_CONFIG } from './data_registry';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, ResourceId } from './types';

export function getNextDysonStageDef(state: GameState) {
  if (state.dysonStage >= 5) return null;
  return ECONOMY_CONFIG.dysonStages[state.dysonStage];
}

export function getDysonStageCost(state: GameState, mods: TechModifiers) {
  const stageDef = getNextDysonStageDef(state);
  if (!stageDef) return null;
  const credits = Math.round(stageDef.costCredits * (1 - mods.dysonCreditDiscount));
  const resources: Partial<Record<ResourceId, number>> = { ...stageDef.costResources };
  return { credits, resources, stageDef };
}

export function contributeToDyson(
  state: GameState,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): { ok: boolean; stageUp: boolean; reason?: string } {
  const cost = getDysonStageCost(state, mods);
  if (!cost) return { ok: false, stageUp: false, reason: 'Anneau de Dyson déjà complété' };
  if (state.era < 5) return { ok: false, stageUp: false, reason: 'Requiert Ère 5' };
  if (power && power.netFlowMW < cost.stageDef.minSurplusMW * 0.5) {
    return {
      ok: false,
      stageUp: false,
      reason: `Surplus requis : ≥ ${Math.round(cost.stageDef.minSurplusMW * 0.5)} MW`,
    };
  }
  if (state.dysonSustainedTicks < cost.stageDef.sustainedTicksReq) {
    return {
      ok: false,
      stageUp: false,
      reason: `Stabilisation orbitale : ${Math.floor(state.dysonSustainedTicks)}/${cost.stageDef.sustainedTicksReq}s`,
    };
  }
  if (state.credits < cost.credits) return { ok: false, stageUp: false, reason: 'Crédits insuffisants' };
  for (const [res, amt] of Object.entries(cost.resources)) {
    if (!amt) continue;
    if (state.resources[res as ResourceId] < amt) {
      return { ok: false, stageUp: false, reason: `${res.toUpperCase()} insuffisant` };
    }
  }
  state.credits -= cost.credits;
  state.stats.totalCreditsSpent += cost.credits;
  for (const [res, amt] of Object.entries(cost.resources)) {
    if (!amt) continue;
    state.resources[res as ResourceId] -= amt;
  }
  state.dysonStage = (state.dysonStage + 1) as GameState['dysonStage'];
  state.dysonSustainedTicks = 0;
  return { ok: true, stageUp: true };
}

export function stepDysonCheck(state: GameState, power: PowerGridSnapshot, mods: TechModifiers): void {
  if (state.era < 5 || state.dysonStage >= 5) return;
  const next = getNextDysonStageDef(state);
  if (!next) return;
  if (power.netFlowMW >= next.minSurplusMW * 0.5) {
    state.dysonSustainedTicks += mods.dysonSpeedMult;
  }
}
