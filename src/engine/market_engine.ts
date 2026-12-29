import { ALL_RESOURCES, BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import type { SeededRNG } from './prng';
import { getRelicModifiers } from './relic_engine';
import type { TechModifiers } from './tech_engine';
import type { GameState, MarketEntry, PowerGridSnapshot, ResourceId } from './types';

export function createInitialMarket(): Record<ResourceId, MarketEntry> {
  const m = {} as Record<ResourceId, MarketEntry>;
  for (const r of ALL_RESOURCES) {
    const cfg = ECONOMY_CONFIG.resources[r];
    m[r] = {
      resource: r,
      price: cfg.basePrice,
      equilibrium: cfg.basePrice,
      history: new Array(ECONOMY_CONFIG.market.historyLength).fill(cfg.basePrice),
      forecast: new Array(ECONOMY_CONFIG.market.forecastSteps).fill(cfg.basePrice),
      playerSaturation: 0,
    };
  }
  return m;
}

export function stepMarketCycle(
  state: GameState,
  rng: SeededRNG,
  mods: TechModifiers,
  shockMultipliers: Partial<Record<ResourceId, number>>
): void {
  const mc = ECONOMY_CONFIG.market;
  for (const r of ALL_RESOURCES) {
    const cfg = ECONOMY_CONFIG.resources[r];
    const entry = state.market[r];
    const shock = shockMultipliers[r] ?? 1;
    const mu = cfg.basePrice * shock;
    entry.equilibrium = mu;

    const minP = cfg.basePrice * (mc.minPriceMult + mods.priceFloorBoost);
    const maxP = cfg.basePrice * mc.maxPriceMult;

    const noise = cfg.ouSigma * cfg.basePrice * rng.gaussian();
    // Pénalité de saturation lissée & plafonnée pour éviter tout écrasement instantané au plancher (BUG-11)
    const rawSat = cfg.saturationAlpha * entry.playerSaturation * cfg.basePrice * 2.8;
    const satPenalty = Math.min(cfg.basePrice * 0.35, rawSat);
    const raw = entry.price + cfg.ouTheta * (mu - entry.price) + noise - satPenalty;
    entry.price = Math.max(minP, Math.min(maxP, raw));

    entry.history.push(Number(entry.price.toFixed(2)));
    if (entry.history.length > mc.historyLength) {
      entry.history.shift();
    }

    // Prévision déterministe de l'espérance OU sur 3 cycles
    entry.forecast = [];
    let p = entry.price;
    for (let s = 0; s < mc.forecastSteps; s++) {
      p = p + cfg.ouTheta * (mu - p);
      entry.forecast.push(Number(Math.max(minP, Math.min(maxP, p)).toFixed(2)));
    }

    entry.playerSaturation *= 1 - mc.saturationDecayPerCycle;
    if (entry.playerSaturation < 0.01) entry.playerSaturation = 0;
  }
}

export function hasActiveSpaceElevator(state: GameState): boolean {
  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (def?.isSpaceElevator && b.enabled && b.integrity > 0 && b.buildProgress >= 1) {
      return true;
    }
  }
  return false;
}

export function getLaunchCost(
  state: GameState,
  quantity: number,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): { credits: number; d2: number; waivedByElevator: boolean } {
  if (hasActiveSpaceElevator(state)) {
    return { credits: 0, d2: 0, waivedByElevator: true };
  }
  const mc = ECONOMY_CONFIG.market;
  let padDiscount = 0;
  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    const powered = power ? power.tilePowerRatio[b.tileId] > 0.25 : true;
    if (def?.isLaunchPad && b.enabled && b.integrity > 0 && b.buildProgress >= 1 && powered) {
      padDiscount = Math.min(0.45, padDiscount + 0.12 * b.level);
    }
  }
  const techDiscount = mods.launchCostDiscount ? mc.launchCostReductionTech : 0;
  const totalFactor = Math.max(0.1, (1 - padDiscount) * (1 - techDiscount) * mods.launchTaxMult);

  return {
    credits: Math.round(mc.launchTaxCreditsBase * totalFactor),
    // Taxe D₂ proportionnelle dès qty >= 10 (ferme l'exploit de découpage en lots de 33)
    d2: quantity >= 10 ? Number((quantity * mc.launchTaxD2PerUnit * totalFactor).toFixed(2)) : 0,
    waivedByElevator: false,
  };
}

export function sellResource(
  state: GameState,
  resource: ResourceId,
  quantity: number,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): { ok: boolean; netCredits: number; d2SurchargeCredits?: number; reason?: string } {
  if (quantity <= 0) return { ok: false, netCredits: 0, reason: 'Quantité invalide' };
  const qty = Math.min(quantity, state.resources[resource]);
  if (qty <= 0.1) return { ok: false, netCredits: 0, reason: 'Stock insuffisant' };

  const launch = getLaunchCost(state, qty, mods, power);
  const usedD2 = Math.min(state.resources.d2, launch.d2);
  const missingD2 = Math.max(0, launch.d2 - usedD2);
  // Si stock D₂ insuffisant, facturer un surcoût carburant orbital équivalent en crédits (+15 %)
  const d2SurchargeCredits =
    missingD2 > 0
      ? Math.round(missingD2 * ECONOMY_CONFIG.resources.d2.basePrice * 1.15)
      : 0;
  const totalTaxCredits = launch.credits + d2SurchargeCredits;

  if (state.credits < totalTaxCredits) {
    return {
      ok: false,
      netCredits: 0,
      reason:
        d2SurchargeCredits > 0
          ? `Crédits insuffisants (${totalTaxCredits} ₡ taxe + carburant D₂)`
          : 'Crédits insuffisants pour le lancement',
    };
  }

  // RL-07 (rel_vespera_cipher) appliqué en source unique ici (couvre aussi applyAutoSell)
  const relicMods = getRelicModifiers(state);
  const entry = state.market[resource];
  const gross = qty * entry.price * mods.tradeMarginMult * relicMods.tradeMult;
  const net = gross - totalTaxCredits;
  if (net < 0) return { ok: false, netCredits: 0, reason: 'Vente non rentable après taxe' };

  state.resources[resource] -= qty;
  if (usedD2 > 0) state.resources.d2 -= usedD2;
  state.credits += net;
  state.stats.totalCreditsEarned += gross;
  state.stats.totalCreditsSpent += totalTaxCredits;

  const satAdd = qty * (1 - mods.saturationReduction);
  entry.playerSaturation += satAdd;

  return { ok: true, netCredits: net, d2SurchargeCredits };
}

export function buyResource(
  state: GameState,
  resource: ResourceId,
  quantity: number,
  mods: TechModifiers
): { ok: boolean; cost: number; reason?: string } {
  if (!mods.unlockMarketBuy && !mods.earlyMarketBuy) {
    return { ok: false, cost: 0, reason: 'Requiert Arbitrage Inter-Système ou Doctrine Arbitrage' };
  }
  if (quantity <= 0) return { ok: false, cost: 0, reason: 'Quantité invalide' };
  const room = state.storageCap - state.resources[resource];
  const qty = Math.min(quantity, room);
  if (qty <= 0.1) return { ok: false, cost: 0, reason: 'Stockage plein' };

  const entry = state.market[resource];
  const cost = qty * entry.price * ECONOMY_CONFIG.market.buySpreadMult;
  if (state.credits < cost) return { ok: false, cost: 0, reason: 'Crédits insuffisants' };

  state.credits -= cost;
  state.stats.totalCreditsSpent += cost;
  state.resources[resource] += qty;
  return { ok: true, cost };
}

export function applyAutoSell(
  state: GameState,
  mods: TechModifiers,
  power?: PowerGridSnapshot
): number {
  if (!mods.autoSellEnabled) return 0;
  let totalEarned = 0;
  for (const r of ALL_RESOURCES) {
    const threshold = state.autoSellThresholds[r];
    if (threshold === undefined || threshold <= 0) continue;
    const excess = state.resources[r] - threshold;
    if (excess >= 15) {
      const res = sellResource(state, r, excess, mods, power);
      if (res.ok) totalEarned += res.netCredits;
    }
  }
  return totalEarned;
}
