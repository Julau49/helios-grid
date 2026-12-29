import { DILEMMAS, ECONOMY_CONFIG } from './data_registry';
import type { SeededRNG } from './prng';
import type { GameState, ResourceId } from './types';

export function maybeTriggerDilemma(
  state: GameState,
  rng: SeededRNG,
  countdown: { value: number }
): void {
  if (state.pendingDilemma) return;
  countdown.value--;
  if (countdown.value > 0) return;

  const eligible = DILEMMAS.filter(
    (d) => d.minEra <= state.era && (!d.requiredDoctrine || d.requiredDoctrine === state.doctrine)
  );
  if (eligible.length > 0) {
    const chosen = rng.pick(eligible);
    state.pendingDilemma = {
      id: chosen.id,
      title: chosen.title,
      description: chosen.description,
      triggeredAtTick: state.tick,
      choices: chosen.choices.map((c) => ({
        id: c.id,
        label: c.label,
        effectSummary: c.effectSummary,
        requiredTechId: c.requiredTechId,
        requiredCredits: c.requiredCredits,
      })),
    };
  }
  countdown.value = ECONOMY_CONFIG.events.dilemmaIntervalTicks + rng.int(-90, 120);
}

export function resolveDilemma(state: GameState, choiceId: string): boolean {
  const pending = state.pendingDilemma;
  if (!pending) return false;
  const def = DILEMMAS.find((d) => d.id === pending.id);
  const choice = def?.choices.find((c) => c.id === choiceId);
  if (!def || !choice) return false;

  if (choice.requiredTechId && !state.unlockedTechs.includes(choice.requiredTechId)) {
    return false;
  }
  if (choice.requiredCredits && state.credits < choice.requiredCredits) {
    return false;
  }

  const eff = choice.effects;
  if (eff.credits) {
    if (eff.credits < 0) {
      const paid = Math.min(state.credits, -eff.credits);
      state.credits -= paid;
      state.stats.totalCreditsSpent += paid;
    } else {
      state.credits += eff.credits;
      state.stats.totalCreditsEarned += eff.credits;
    }
  }
  if (eff.science) {
    state.science = Math.max(0, state.science + eff.science);
  }
  if (eff.heatDelta) {
    state.globalHeat = Math.max(0, Math.min(100, state.globalHeat + eff.heatDelta));
    for (let i = 0; i < state.tileHeat.length; i++) {
      state.tileHeat[i] = Math.max(0, Math.min(150, state.tileHeat[i] + eff.heatDelta * 0.65));
    }
  }
  if (eff.resources) {
    for (const [res, amt] of Object.entries(eff.resources)) {
      if (!amt) continue;
      const r = res as ResourceId;
      state.resources[r] = Math.max(0, Math.min(state.storageCap, state.resources[r] + amt));
    }
  }
  if (eff.reputation) {
    for (const [fid, delta] of Object.entries(eff.reputation)) {
      if (!delta) continue;
      const k = fid as keyof GameState['factionReputation'];
      const cap = k === 'aegis' && state.doctrine === 'heavy_industry' ? 70 : 100;
      state.factionReputation[k] = Math.max(0, Math.min(cap, state.factionReputation[k] + delta));
    }
  }
  if (eff.repairAll) {
    for (const b of Object.values(state.buildings)) {
      b.integrity = Math.min(100, b.integrity + eff.repairAll);
    }
  }
  if (eff.damageRandom) {
    const list = Object.values(state.buildings);
    if (list.length > 0) {
      const target = list[Math.floor(Math.random() * list.length)];
      target.integrity = Math.max(10, target.integrity - eff.damageRandom);
    }
  }
  if (eff.spawnEventType) {
    state.activeEvents.push({
      id: eff.spawnEventType,
      type: eff.spawnEventType,
      remainingTicks: 90,
      severity: 0.65,
    });
  }
  if (eff.marketBoostResource && eff.marketBoostMult) {
    const entry = state.market[eff.marketBoostResource];
    entry.price = Math.min(
      ECONOMY_CONFIG.resources[eff.marketBoostResource].basePrice * ECONOMY_CONFIG.market.maxPriceMult,
      entry.price * eff.marketBoostMult
    );
  }

  state.pendingDilemma = null;
  return true;
}
