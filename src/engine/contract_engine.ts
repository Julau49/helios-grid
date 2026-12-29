import { ECONOMY_CONFIG, FACTIONS_CONFIG } from './data_registry';
import { getLaunchCost } from './market_engine';
import type { SeededRNG } from './prng';
import { computeModifiers, type TechModifiers } from './tech_engine';
import type { ActiveContract, FactionId, GameState, PowerGridSnapshot, ResourceId } from './types';

export const CONTRACT_BOARD_SLOTS = 4;
export const CONTRACT_FACTION_WINDOW_TICKS = 360;
export const CONTRACT_FACTION_MAX_PER_WINDOW = 2;
export const MAX_STREAK_BONUS_T1 = 0.2;

function getUnlockedResources(state: GameState): Set<ResourceId> {
  const s = new Set<ResourceId>(['fe', 'si', 'h2o']);
  if (state.unlockedTechs.includes('plasma_arc_furnaces') || state.resources.tic >= 20) s.add('tic');
  if (state.unlockedTechs.includes('photovoltaic_lithography')) s.add('micro');
  if (state.unlockedTechs.includes('cryo_distillation')) s.add('d2');
  if (state.unlockedTechs.includes('quantum_synthesis')) s.add('qcore');
  if (state.unlockedTechs.includes('stratosphere_harvest')) s.add('he3');
  return s;
}

export function isContractAchievable(state: GameState, reqs: Partial<Record<ResourceId, number>>): boolean {
  const unlocked = getUnlockedResources(state);
  for (const [res, amt] of Object.entries(reqs)) {
    if (!amt || amt <= 0) continue;
    const rid = res as ResourceId;
    if (!unlocked.has(rid) && state.resources[rid] < amt) return false;
  }
  return true;
}

export function getMaxTierForFaction(faction: FactionId, state: GameState, mods: TechModifiers): number {
  // BUG-41 : cap strictement aligné sur l'Ère (plus de +1 anticipé via 6 techs)
  const eraCap = Math.min(5, state.era);
  if (faction === 'helios' && !mods.heliosTierUnlock) return Math.min(2, eraCap);
  if (faction === 'aegis' && !mods.aegisTierUnlock) return Math.min(2, eraCap);
  if (faction === 'vespera' && !mods.vesperaTierUnlock) return Math.min(2, eraCap);
  return eraCap;
}

export function getReputationCap(state: GameState, faction: FactionId): number {
  const eraCap =
    state.era === 1 ? 30 : state.era === 2 ? 50 : state.era === 3 ? 75 : 100;
  if (faction === 'aegis' && state.doctrine === 'heavy_industry') {
    return Math.min(eraCap, ECONOMY_CONFIG.doctrines.heavy_industry.modifiers.aegisRepCap);
  }
  return eraCap;
}

export function getFactionQuotaStatus(
  state: GameState,
  faction: FactionId
): { used: number; max: number; remaining: number; nextResetTick: number | null } {
  const cutoff = state.tick - CONTRACT_FACTION_WINDOW_TICKS;
  const recent = (state.contractDeliveryLog ?? [])
    .filter((entry) => entry.faction === faction && entry.tick > cutoff)
    .sort((a, b) => a.tick - b.tick);
  const used = recent.length;
  const remaining = Math.max(0, CONTRACT_FACTION_MAX_PER_WINDOW - used);
  const nextResetTick =
    used >= CONTRACT_FACTION_MAX_PER_WINDOW
      ? recent[0].tick + CONTRACT_FACTION_WINDOW_TICKS
      : null;
  return { used, max: CONTRACT_FACTION_MAX_PER_WINDOW, remaining, nextResetTick };
}

export function getActiveSlotCooldowns(state: GameState): number[] {
  return (state.contractSlotCooldowns ?? []).filter((cd) => cd > state.tick).sort((a, b) => a - b);
}

function pushSlotCooldown(state: GameState, durationTicks: number): void {
  const active = getActiveSlotCooldowns(state);
  if (active.length < CONTRACT_BOARD_SLOTS) {
    active.push(state.tick + Math.max(180, Math.min(360, durationTicks)));
  }
  state.contractSlotCooldowns = active;
}

export function getContractLaunchCost(
  state: GameState,
  ctr: ActiveContract,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): { credits: number; d2: number; waivedByElevator: boolean; totalVolume: number } {
  let totalVolume = 0;
  for (const [res, req] of Object.entries(ctr.requirements)) {
    if (!req) continue;
    totalVolume += Math.max(0, req - (ctr.delivered[res as ResourceId] ?? 0));
  }
  const launch = getLaunchCost(state, totalVolume, mods, power);
  return { ...launch, totalVolume };
}

export function generateContractBoard(
  state: GameState,
  rng: SeededRNG,
  mods: TechModifiers,
  count = CONTRACT_BOARD_SLOTS,
  excludeKeys?: Set<string>
): ActiveContract[] {
  const list: ActiveContract[] = [];
  const usedKeys = new Set<string>(excludeKeys ? Array.from(excludeKeys) : []);
  for (const c of state.availableContracts) usedKeys.add(`${c.faction}::${c.title}`);
  for (const c of state.activeContracts) usedKeys.add(`${c.faction}::${c.title}`);

  const factionIds: FactionId[] = ['helios', 'aegis', 'vespera'];
  const ticksPerCycle = ECONOMY_CONFIG.ticksPerCycle;

  for (let i = 0; i < count; i++) {
    let fid: FactionId = factionIds[i % factionIds.length];
    let fdef = FACTIONS_CONFIG.factions[fid];
    let maxTier = getMaxTierForFaction(fid, state, mods);
    let pool = fdef.templates.filter(
      (t) => t.tier <= maxTier && isContractAchievable(state, t.requirements)
    );
    let fallbackPool = fdef.templates.filter((t) => t.tier === 1);
    let basePool = pool.length > 0 ? pool : fallbackPool.length > 0 ? fallbackPool : fdef.templates;
    let uniquePool = basePool.filter((t) => !usedKeys.has(`${fid}::${t.title}`));

    // Si cette faction n'a plus de modèle inédit, piocher chez une autre faction avant tout doublon
    if (uniquePool.length === 0) {
      let foundAlt = false;
      for (const altFid of factionIds) {
        if (altFid === fid) continue;
        const altDef = FACTIONS_CONFIG.factions[altFid];
        const altMax = getMaxTierForFaction(altFid, state, mods);
        const altPool = altDef.templates.filter(
          (t) =>
            t.tier <= altMax &&
            isContractAchievable(state, t.requirements) &&
            !usedKeys.has(`${altFid}::${t.title}`)
        );
        if (altPool.length > 0) {
          fid = altFid;
          fdef = altDef;
          maxTier = altMax;
          uniquePool = altPool;
          foundAlt = true;
          break;
        }
      }
      if (!foundAlt) break;
    }

    const chosen = rng.pick(uniquePool);
    usedKeys.add(`${fid}::${chosen.title}`);

    const factionMult =
      fid === 'helios'
        ? mods.heliosRewardMult
        : fid === 'aegis'
          ? mods.aegisRewardMult
          : mods.vesperaRewardMult;
    const repBonus = 1 + (state.factionReputation[fid] / 100) * 0.25;
    // BAL-06 : streak T1 plafonné à +20 %, +32 %/+60 % réservé aux Tiers II–V
    const streakCap =
      chosen.tier === 1
        ? MAX_STREAK_BONUS_T1
        : mods.highStreakBonus
          ? FACTIONS_CONFIG.maxStreakBonusTech
          : FACTIONS_CONFIG.maxStreakBonusBase;
    const streakBonus = 1 + Math.min(streakCap, state.contractStreak * FACTIONS_CONFIG.streakBonusPerContract);

    const rewardCredits = Math.round(
      chosen.rewardCredits * factionMult * mods.tradeMarginMult * mods.contractRewardMult * repBonus * streakBonus
    );
    const rewardScience = Math.round(
      chosen.rewardScience * (fid === 'aegis' ? mods.aegisRewardMult : 1) * mods.scienceMult
    );

    // BUG-41 : séquence d'ID persistée dans GameState
    state.contractUidSeq = (state.contractUidSeq ?? 0) + 1;

    list.push({
      id: `ctr_${state.tick}_${state.contractUidSeq}`,
      faction: fid,
      tier: chosen.tier,
      title: chosen.title,
      requirements: { ...chosen.requirements },
      delivered: {},
      maxHeatConstraint: chosen.maxHeatConstraint,
      minSurplusMW: chosen.minSurplusMW,
      rewardCredits,
      rewardScience,
      rewardReputation: chosen.rewardReputation,
      penaltyCredits: Math.round(chosen.penaltyCredits * (fid === 'helios' ? mods.heliosPenaltyMult : 1)),
      expiresAtTick: state.tick + chosen.durationCycles * ticksPerCycle,
      acceptedAtTick: 0,
    });
  }
  return list;
}

export function acceptContract(state: GameState, contractId: string): boolean {
  if (state.activeContracts.length >= 3) return false;
  const idx = state.availableContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return false;
  const ctr = state.availableContracts[idx];
  // BUG-40 : refuser explicitement toute offre expirée
  if (state.tick >= ctr.expiresAtTick) {
    state.availableContracts.splice(idx, 1);
    pushSlotCooldown(state, ECONOMY_CONFIG.ticksPerCycle);
    return false;
  }
  state.availableContracts.splice(idx, 1);
  ctr.acceptedAtTick = state.tick;
  ctr.expiresAtTick = state.tick + Math.max(480, ctr.expiresAtTick - state.tick + 180);
  state.activeContracts.push(ctr);
  return true;
}

export function canDeliverContract(
  state: GameState,
  ctr: ActiveContract,
  power?: PowerGridSnapshot,
  mods?: TechModifiers
): { ok: boolean; reason?: string } {
  if (ctr.maxHeatConstraint !== undefined && state.globalHeat > ctr.maxHeatConstraint) {
    return { ok: false, reason: `Chaleur globale > ${ctr.maxHeatConstraint} %` };
  }
  // BUG-41 : refuser minSurplusMW si la télémétrie MW est absente
  if (ctr.minSurplusMW !== undefined) {
    if (!power) {
      return { ok: false, reason: `Télémétrie MW requise (surplus ≥ ${ctr.minSurplusMW} MW)` };
    }
    if (power.netFlowMW < ctr.minSurplusMW) {
      return { ok: false, reason: `Surplus < ${ctr.minSurplusMW} MW` };
    }
  }
  // BUG-39 : quota glissant max 2 livraisons / faction / 360 ticks
  const quota = getFactionQuotaStatus(state, ctr.faction);
  if (quota.remaining <= 0) {
    return { ok: false, reason: `Quota ${FACTIONS_CONFIG.factions[ctr.faction].name} atteint (${quota.used}/${quota.max})` };
  }
  // BAL-06 : taxe de lancement orbitale sur le volume total expédié
  const effMods = mods ?? computeModifiers(state);
  const launch = getContractLaunchCost(state, ctr, effMods, power);
  if (state.credits < launch.credits) {
    return { ok: false, reason: `Taxe de lancement insuffisante (${launch.credits} ₡)` };
  }

  for (const [res, req] of Object.entries(ctr.requirements)) {
    if (!req) continue;
    const rid = res as ResourceId;
    const rem = req - (ctr.delivered[rid] ?? 0);
    const extraD2 = rid === 'd2' ? launch.d2 : 0;
    if (rem + extraD2 > 0 && state.resources[rid] < rem + extraD2) {
      return { ok: false, reason: `Stock insuffisant (${ECONOMY_CONFIG.resources[rid].name})` };
    }
  }
  if (!ctr.requirements.d2 && launch.d2 > 0 && state.resources.d2 < launch.d2) {
    return { ok: false, reason: `Deutérium insuffisant pour le lancement (${launch.d2} D₂)` };
  }
  return { ok: true };
}

export function deliverContract(
  state: GameState,
  contractId: string,
  power?: PowerGridSnapshot,
  mods?: TechModifiers
): boolean {
  const idx = state.activeContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return false;
  const ctr = state.activeContracts[idx];
  const effMods = mods ?? computeModifiers(state);
  const check = canDeliverContract(state, ctr, power, effMods);
  if (!check.ok) return false;

  const launch = getContractLaunchCost(state, ctr, effMods, power);
  // Déduire réellement la taxe de lancement orbitale (BAL-06)
  if (launch.credits > 0) {
    state.credits -= launch.credits;
    state.stats.totalCreditsSpent += launch.credits;
  }
  if (launch.d2 > 0) {
    state.resources.d2 = Math.max(0, state.resources.d2 - launch.d2);
  }

  for (const [res, req] of Object.entries(ctr.requirements)) {
    if (!req) continue;
    const r = res as ResourceId;
    const rem = req - (ctr.delivered[r] ?? 0);
    state.resources[r] = Math.max(0, state.resources[r] - rem);
    ctr.delivered[r] = req;
  }

  state.credits += ctr.rewardCredits;
  state.science += ctr.rewardScience;
  state.stats.totalCreditsEarned += ctr.rewardCredits;
  state.stats.contractsCompleted++;
  state.contractStreak++;

  // BAL-05 : rendement décroissant T1 (×0.5) en Ère 2+ et plafond de réputation par Ère
  const repGain = ctr.tier === 1 && state.era >= 2 ? Math.max(1, Math.round(ctr.rewardReputation * 0.5)) : ctr.rewardReputation;
  const repCap = getReputationCap(state, ctr.faction);
  state.factionReputation[ctr.faction] = Math.min(repCap, state.factionReputation[ctr.faction] + repGain);

  // Journal glissant des livraisons + cooldown slot (180 à 360 ticks selon Tier)
  const cutoff = state.tick - CONTRACT_FACTION_WINDOW_TICKS;
  const log = (state.contractDeliveryLog ?? []).filter((e) => e.tick > cutoff);
  log.push({ faction: ctr.faction, tick: state.tick });
  state.contractDeliveryLog = log;
  pushSlotCooldown(state, Math.min(360, 180 + (ctr.tier - 1) * 45));

  state.activeContracts.splice(idx, 1);
  return true;
}

export function stepContractsAndLoans(
  state: GameState,
  rng: SeededRNG,
  mods: TechModifiers,
  isNewCycle: boolean
): void {
  // Expiration des contrats actifs -> pénalité + cooldown slot
  for (let i = state.activeContracts.length - 1; i >= 0; i--) {
    const ctr = state.activeContracts[i];
    if (state.tick >= ctr.expiresAtTick) {
      const heatPenaltyMult =
        state.doctrine === 'cryo_balance' && state.globalHeat > 60
          ? mods.highHeatPenaltyMult
          : 1;
      const insured = ctr.penaltyCredits * heatPenaltyMult * (1 - mods.incidentInsurance);
      const paid = Math.min(state.credits, insured);
      state.credits -= paid;
      state.stats.totalCreditsSpent += paid;
      state.contractStreak = 0;
      state.factionReputation[ctr.faction] = Math.max(0, state.factionReputation[ctr.faction] - 6);
      state.activeContracts.splice(i, 1);
      pushSlotCooldown(state, 240);
    }
  }

  // BUG-39 : purge des offres expirées -> mise en cooldown du slot
  for (let i = state.availableContracts.length - 1; i >= 0; i--) {
    if (state.tick >= state.availableContracts[i].expiresAtTick) {
      state.availableContracts.splice(i, 1);
      pushSlotCooldown(state, ECONOMY_CONFIG.ticksPerCycle);
    }
  }

  // Nettoyage des cooldowns écoulés et journal glissant
  const activeCooldowns = getActiveSlotCooldowns(state);
  state.contractSlotCooldowns = activeCooldowns;
  if (state.contractDeliveryLog && state.contractDeliveryLog.length > 0) {
    const cutoff = state.tick - CONTRACT_FACTION_WINDOW_TICKS;
    state.contractDeliveryLog = state.contractDeliveryLog.filter((e) => e.tick > cutoff);
  }

  // Remplissage STRICT uniquement des slots libérés (disponibles + actifs + cooldowns ≤ 4)
  const openSlots = Math.max(
    0,
    CONTRACT_BOARD_SLOTS -
      state.availableContracts.length -
      state.activeContracts.length -
      activeCooldowns.length
  );
  if (openSlots > 0) {
    const fresh = generateContractBoard(state, rng, mods, openSlots);
    state.availableContracts.push(...fresh);
  }

  // BUG-40 : remboursement des prêts uniquement à hauteur du débit réel `actual`
  if (isNewCycle && state.loans.length > 0) {
    for (let i = state.loans.length - 1; i >= 0; i--) {
      const loan = state.loans[i];
      const pay = Math.min(loan.perCyclePayment, loan.remainingCredits);
      const actual = Math.min(state.credits, pay);
      state.credits -= actual;
      state.stats.totalCreditsSpent += actual;
      loan.remainingCredits -= actual;
      if (loan.remainingCredits <= 0.5) {
        state.loans.splice(i, 1);
      }
    }
  }
}

export function takeLoan(state: GameState, offerId: string, mods: TechModifiers): boolean {
  const offer = FACTIONS_CONFIG.loanOffers.find((l) => l.id === offerId);
  if (!offer) return false;
  if (state.era < offer.minEra) return false;
  if (state.loans.length >= 2) return false;
  if (offer.minEra >= 2 && !mods.unlockBonds && state.doctrine !== 'orbital_arbitrage') {
    return false;
  }

  const effRate = offer.interestRate * mods.loanInterestMult;
  const totalRepay = Math.round(offer.amount * (1 + effRate));
  const perCycle = Math.ceil(totalRepay / offer.cycles);

  state.credits += offer.amount;
  state.loans.push({
    id: `${offer.id}_${state.tick}`,
    remainingCredits: totalRepay,
    perCyclePayment: perCycle,
    interestRate: effRate,
  });
  return true;
}

export function repayLoanEarly(state: GameState, loanId: string): boolean {
  const idx = state.loans.findIndex((l) => l.id === loanId);
  if (idx === -1) return false;
  const loan = state.loans[idx];
  const pay = Math.min(loan.remainingCredits, state.credits);
  if (pay <= 0) return false;
  state.credits -= pay;
  state.stats.totalCreditsSpent += pay;
  loan.remainingCredits -= pay;
  if (loan.remainingCredits <= 0.5) state.loans.splice(idx, 1);
  return true;
}
