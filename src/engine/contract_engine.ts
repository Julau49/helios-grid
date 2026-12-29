import { ECONOMY_CONFIG, FACTIONS_CONFIG } from './data_registry';
import type { SeededRNG } from './prng';
import type { TechModifiers } from './tech_engine';
import type { ActiveContract, FactionId, GameState, PowerGridSnapshot, ResourceId } from './types';

let contractUidSeq = 1;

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

function getMaxTierForFaction(faction: FactionId, state: GameState, mods: TechModifiers): number {
  const eraCap = state.era === 1 ? 1 : Math.min(5, state.era + (state.unlockedTechs.length >= 6 ? 1 : 0));
  if (faction === 'helios' && !mods.heliosTierUnlock) return Math.min(2, eraCap);
  if (faction === 'aegis' && !mods.aegisTierUnlock) return Math.min(2, eraCap);
  if (faction === 'vespera' && !mods.vesperaTierUnlock) return Math.min(2, eraCap);
  return eraCap;
}

export function generateContractBoard(
  state: GameState,
  rng: SeededRNG,
  mods: TechModifiers,
  count = 4,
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
          (t) => t.tier <= altMax && isContractAchievable(state, t.requirements) && !usedKeys.has(`${altFid}::${t.title}`)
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
      if (!foundAlt) break; // aucun contrat inédit restant : ne jamais émettre de doublon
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
    const streakCap = mods.highStreakBonus
      ? FACTIONS_CONFIG.maxStreakBonusTech
      : FACTIONS_CONFIG.maxStreakBonusBase;
    const streakBonus = 1 + Math.min(streakCap, state.contractStreak * FACTIONS_CONFIG.streakBonusPerContract);

    const rewardCredits = Math.round(
      chosen.rewardCredits * factionMult * mods.tradeMarginMult * mods.contractRewardMult * repBonus * streakBonus
    );
    const rewardScience = Math.round(
      chosen.rewardScience * (fid === 'aegis' ? mods.aegisRewardMult : 1) * mods.scienceMult
    );

    list.push({
      id: `ctr_${state.tick}_${contractUidSeq++}`,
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
  const [ctr] = state.availableContracts.splice(idx, 1);
  ctr.acceptedAtTick = state.tick;
  ctr.expiresAtTick = state.tick + Math.max(480, ctr.expiresAtTick - state.tick + 180);
  state.activeContracts.push(ctr);
  return true;
}

export function canDeliverContract(
  state: GameState,
  ctr: ActiveContract,
  power?: PowerGridSnapshot
): { ok: boolean; reason?: string } {
  if (ctr.maxHeatConstraint !== undefined && state.globalHeat > ctr.maxHeatConstraint) {
    return { ok: false, reason: `Chaleur globale > ${ctr.maxHeatConstraint} %` };
  }
  if (ctr.minSurplusMW !== undefined && power && power.netFlowMW < ctr.minSurplusMW) {
    return { ok: false, reason: `Surplus < ${ctr.minSurplusMW} MW` };
  }
  for (const [res, req] of Object.entries(ctr.requirements)) {
    if (!req) continue;
    const rem = req - (ctr.delivered[res as ResourceId] ?? 0);
    if (rem > 0 && state.resources[res as ResourceId] < rem) {
      return { ok: false, reason: `Stock insuffisant (${res.toUpperCase()})` };
    }
  }
  return { ok: true };
}

export function deliverContract(
  state: GameState,
  contractId: string,
  power?: PowerGridSnapshot
): boolean {
  const idx = state.activeContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return false;
  const ctr = state.activeContracts[idx];
  const check = canDeliverContract(state, ctr, power);
  if (!check.ok) return false;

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
  state.factionReputation[ctr.faction] = Math.min(
    ctr.faction === 'aegis' && state.doctrine === 'heavy_industry'
      ? ECONOMY_CONFIG.doctrines.heavy_industry.modifiers.aegisRepCap
      : 100,
    state.factionReputation[ctr.faction] + ctr.rewardReputation
  );
  state.activeContracts.splice(idx, 1);
  return true;
}

export function stepContractsAndLoans(
  state: GameState,
  rng: SeededRNG,
  mods: TechModifiers,
  isNewCycle: boolean
): void {
  // Expiration des contrats actifs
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
    }
  }

  // Renouvellement du tableau d'offres chaque cycle ou si faible
  if (isNewCycle && state.availableContracts.length < 4) {
    const fresh = generateContractBoard(state, rng, mods, 4 - state.availableContracts.length);
    state.availableContracts.push(...fresh);
  }
  if (state.availableContracts.length === 0) {
    state.availableContracts = generateContractBoard(state, rng, mods, 4);
  }

  // Remboursement automatique des prêts chaque cycle
  if (isNewCycle && state.loans.length > 0) {
    for (let i = state.loans.length - 1; i >= 0; i--) {
      const loan = state.loans[i];
      const pay = Math.min(loan.perCyclePayment, loan.remainingCredits);
      const actual = Math.min(state.credits, pay);
      state.credits -= actual;
      state.stats.totalCreditsSpent += actual;
      loan.remainingCredits -= pay;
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
