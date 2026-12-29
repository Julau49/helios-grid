import anomaliesRaw from '../data/anomalies.json';
import type { AnomalyChoiceDef, AnomalyDef, AnomalyInstance } from './narrative_types';
import { SeededRNG } from './prng';
import { getRelicModifiers, unlockRelic } from './relic_engine';
import type { GameState, TileData } from './types';

export const ANOMALIES: AnomalyDef[] = anomaliesRaw as AnomalyDef[];
export const ANOMALY_MAP: Record<string, AnomalyDef> = Object.fromEntries(ANOMALIES.map((a) => [a.id, a]));

export function ensureAnomaliesSeeded(state: GameState, tiles: TileData[]): void {
  if (state.anomalies && Object.keys(state.anomalies).length >= ANOMALIES.length) return;
  if (!state.anomalies) state.anomalies = {};

  const rng = new SeededRNG((state.seed ^ 0x9e3779b9) >>> 0);
  const used = new Set<number>();
  if (state.hqTileId !== undefined) used.add(state.hqTileId);
  for (const tid of Object.keys(state.buildings)) used.add(Number(tid));
  for (const inst of Object.values(state.anomalies)) used.add(inst.tileId);

  const act = state.campaign?.currentAct ?? state.era ?? 1;

  for (const def of ANOMALIES) {
    if (state.anomalies[def.id]) continue;

    let pool = tiles.filter((t) => !used.has(t.id) && def.preferredBiomes.includes(t.biome));
    if (pool.length === 0) pool = tiles.filter((t) => !used.has(t.id));

    // Pour anom_h01 (Acte I), choisir une tuile proche du Q.G. pour la lisibilité immédiate
    let chosen: TileData;
    if (def.id === 'anom_h01' && state.hqTileId !== undefined && tiles[state.hqTileId]) {
      const hq = tiles[state.hqTileId];
      const near = pool
        .slice()
        .sort((a, b) => {
          const da = a.normal[0] * hq.normal[0] + a.normal[1] * hq.normal[1] + a.normal[2] * hq.normal[2];
          const db = b.normal[0] * hq.normal[0] + b.normal[1] * hq.normal[1] + b.normal[2] * hq.normal[2];
          return db - da;
        })
        .slice(0, 12);
      chosen = near[Math.min(near.length - 1, 4)] ?? pool[0];
    } else {
      chosen = pool[rng.int(0, Math.max(0, pool.length - 1))];
    }

    used.add(chosen.id);
    const revealed = def.actReveal <= act;
    state.anomalies[def.id] = {
      id: def.id,
      tileId: chosen.id,
      revealed,
      status: revealed ? 'discovered' : 'hidden',
    };
  }
}

export function revealAnomaliesForAct(state: GameState, act: number): string[] {
  if (!state.anomalies) return [];
  const newlyRevealed: string[] = [];
  for (const def of ANOMALIES) {
    const inst = state.anomalies[def.id];
    if (inst && !inst.revealed && def.actReveal <= act) {
      inst.revealed = true;
      inst.status = 'discovered';
      newlyRevealed.push(def.id);
    }
  }
  return newlyRevealed;
}

export function startAnomalyExpedition(
  state: GameState,
  anomalyId: string
): { ok: boolean; reason?: string } {
  const def = ANOMALY_MAP[anomalyId];
  const inst = state.anomalies?.[anomalyId];
  if (!def || !inst || !inst.revealed) return { ok: false, reason: 'Anomalie introuvable' };
  if (inst.status !== 'discovered') return { ok: false, reason: 'Expédition déjà engagée ou terminée' };
  if (state.credits < def.costCredits) return { ok: false, reason: `${def.costCredits} ₡ requis` };

  state.credits -= def.costCredits;
  state.stats.totalCreditsSpent += def.costCredits;
  const relicMods = getRelicModifiers(state);
  const duration = Math.max(10, Math.round(def.durationSec / relicMods.droneSpeedMult));
  inst.status = 'scanning';
  inst.scanStartedAtTick = state.tick;
  inst.scanEndsAtTick = state.tick + duration;
  return { ok: true };
}

export function stepAnomalies(state: GameState): string[] {
  if (!state.anomalies) return [];
  const ready: string[] = [];
  for (const inst of Object.values(state.anomalies)) {
    if (inst.status === 'scanning' && inst.scanEndsAtTick !== undefined && state.tick >= inst.scanEndsAtTick) {
      inst.status = 'awaiting_choice';
      ready.push(inst.id);
    }
  }
  return ready;
}

export function resolveAnomalyChoice(
  state: GameState,
  anomalyId: string,
  choiceId: string
): { ok: boolean; choice?: AnomalyChoiceDef; unlockedRelic?: string } {
  const def = ANOMALY_MAP[anomalyId];
  const inst = state.anomalies?.[anomalyId];
  if (!def || !inst || inst.status !== 'awaiting_choice') return { ok: false };
  const choice = def.choices.find((c) => c.id === choiceId);
  if (!choice) return { ok: false };

  const relicMods = getRelicModifiers(state);
  if (choice.creditsDelta) {
    const prev = state.credits;
    state.credits = Math.max(0, state.credits + choice.creditsDelta);
    if (choice.creditsDelta > 0) state.stats.totalCreditsEarned += choice.creditsDelta;
    else state.stats.totalCreditsSpent += Math.min(prev, -choice.creditsDelta);
  }
  if (choice.scienceDelta) {
    state.science += Math.round(choice.scienceDelta * relicMods.anomalyScienceMult);
  }
  if (choice.heatDelta) {
    state.globalHeat = Math.max(0, Math.min(100, state.globalHeat + choice.heatDelta));
  }
  if (choice.trustDelta) {
    applyTrustDelta(state, choice.trustDelta);
  }
  if (choice.unlockLoreId) {
    if (!state.loreUnlocked) state.loreUnlocked = [];
    if (!state.loreUnlocked.includes(choice.unlockLoreId)) {
      state.loreUnlocked.push(choice.unlockLoreId);
    }
  }

  let unlockedRelic: string | undefined;
  if (choice.unlockRelicId && unlockRelic(state, choice.unlockRelicId)) {
    unlockedRelic = choice.unlockRelicId;
  }

  inst.status = 'resolved';
  inst.resolvedChoiceId = choiceId;
  state.anomaliesResolvedCount = (state.anomaliesResolvedCount ?? 0) + 1;

  return { ok: true, choice, unlockedRelic };
}

export function applyTrustDelta(
  state: GameState,
  delta: Partial<Record<'elena' | 'kaelen' | 'marek' | 'iris', number>>
): void {
  if (!state.crewTrust) {
    state.crewTrust = { elena: 35, kaelen: 30, marek: 30, iris: 15 };
  }
  for (const k of ['elena', 'kaelen', 'marek', 'iris'] as const) {
    const d = delta[k];
    if (d) {
      state.crewTrust[k] = Math.max(0, Math.min(100, Math.round(state.crewTrust[k] + d)));
    }
  }
}

export function getAnomalyByTile(state: GameState, tileId: number): AnomalyInstance | null {
  if (!state.anomalies) return null;
  for (const inst of Object.values(state.anomalies)) {
    if (inst.revealed && inst.tileId === tileId) return inst;
  }
  return null;
}
