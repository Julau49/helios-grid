import { ALL_RESOURCES, ECONOMY_CONFIG } from './data_registry';
import { getRelicModifiers } from './relic_engine';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, ResourceId } from './types';

export function getNextDysonStageDef(state: GameState) {
  if (state.dysonStage >= 5) return null;
  return ECONOMY_CONFIG.dysonStages[state.dysonStage];
}

export function getDysonStageCost(state: GameState, mods: TechModifiers) {
  const stageDef = getNextDysonStageDef(state);
  if (!stageDef) return null;
  const relicMods = getRelicModifiers(state);
  const credits = Math.round(
    stageDef.costCredits * (1 - mods.dysonCreditDiscount) * relicMods.dysonCreditMult
  );
  const resources: Partial<Record<ResourceId, number>> = { ...stageDef.costResources };
  const remainingResources: Partial<Record<ResourceId, number>> = {};
  for (const [res, amt] of Object.entries(stageDef.costResources)) {
    if (!amt) continue;
    const r = res as ResourceId;
    const deposited = state.dysonProgress?.[r] ?? 0;
    remainingResources[r] = Math.max(0, Math.ceil(amt - deposited));
  }
  return { credits, resources, remainingResources, stageDef };
}

/**
 * Livraison incrémentale vers le stade Dyson courant (évite d'exiger 2 100 Si d'un bloc).
 */
export function depositToDyson(
  state: GameState,
  resource?: ResourceId,
  maxAmount?: number
): { ok: boolean; depositedTotal: number; details: Partial<Record<ResourceId, number>>; reason?: string } {
  const stageDef = getNextDysonStageDef(state);
  if (!stageDef) return { ok: false, depositedTotal: 0, details: {}, reason: 'Anneau de Dyson déjà complété' };
  if (state.era < 5) return { ok: false, depositedTotal: 0, details: {}, reason: 'Requiert Ère 5' };
  if (!state.dysonProgress) {
    state.dysonProgress = { fe: 0, si: 0, h2o: 0, tic: 0, micro: 0, d2: 0, qcore: 0, he3: 0 };
  }

  const targets: ResourceId[] = resource
    ? [resource]
    : (Object.keys(stageDef.costResources) as ResourceId[]);

  let depositedTotal = 0;
  const details: Partial<Record<ResourceId, number>> = {};

  for (const r of targets) {
    const req = stageDef.costResources[r] ?? 0;
    if (req <= 0) continue;
    const cur = state.dysonProgress[r] ?? 0;
    const need = Math.max(0, req - cur);
    if (need <= 0) continue;
    const avail = Math.max(0, state.resources[r] ?? 0);
    const cap = maxAmount !== undefined ? Math.min(avail, maxAmount) : avail;
    const send = Math.floor(Math.min(need, cap));
    if (send <= 0) continue;
    state.resources[r] -= send;
    state.dysonProgress[r] = cur + send;
    details[r] = send;
    depositedTotal += send;
  }

  if (depositedTotal <= 0) {
    return { ok: false, depositedTotal: 0, details, reason: 'Aucune ressource disponible à transférer' };
  }
  return { ok: true, depositedTotal, details };
}

export function contributeToDyson(
  state: GameState,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): { ok: boolean; stageUp: boolean; reason?: string } {
  const cost = getDysonStageCost(state, mods);
  if (!cost) return { ok: false, stageUp: false, reason: 'Anneau de Dyson déjà complété' };
  if (state.era < 5) return { ok: false, stageUp: false, reason: 'Requiert Ère 5' };
  if (!power) {
    return { ok: false, stageUp: false, reason: 'Télémétrie réseau indisponible' };
  }
  if (power.blackoutRemainingSec > 0) {
    return { ok: false, stageUp: false, reason: 'Blackout actif — impossible d’assembler le stade' };
  }
  if (power.netFlowMW < cost.stageDef.minSurplusMW) {
    return {
      ok: false,
      stageUp: false,
      reason: `Surplus requis : ≥ ${Math.round(cost.stageDef.minSurplusMW)} MW`,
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
  for (const [res, amt] of Object.entries(cost.remainingResources)) {
    if (!amt) continue;
    const r = res as ResourceId;
    if (state.resources[r] < amt) {
      const rName = ECONOMY_CONFIG.resources[r].name;
      return {
        ok: false,
        stageUp: false,
        reason: `${rName} insuffisant (${Math.floor(state.resources[r])}/${amt} restants)`,
      };
    }
  }
  state.credits -= cost.credits;
  state.stats.totalCreditsSpent += cost.credits;
  for (const [res, amt] of Object.entries(cost.remainingResources)) {
    if (!amt) continue;
    const r = res as ResourceId;
    state.resources[r] -= amt;
  }
  state.dysonStage = (state.dysonStage + 1) as GameState['dysonStage'];
  state.dysonSustainedTicks = 0;
  for (const r of ALL_RESOURCES) {
    state.dysonProgress[r] = 0;
  }
  return { ok: true, stageUp: true };
}

export function stepDysonCheck(state: GameState, power: PowerGridSnapshot, mods: TechModifiers): void {
  if (state.era < 5 || state.dysonStage >= 5) return;
  const next = getNextDysonStageDef(state);
  if (!next) return;
  if (power.blackoutRemainingSec === 0 && power.netFlowMW >= next.minSurplusMW) {
    state.dysonSustainedTicks += mods.dysonSpeedMult;
  }
}
