import { BUILDING_MAP, ECONOMY_CONFIG, TECH_MAP } from './data_registry';
import { getRelicModifiers } from './relic_engine';
import type { BuildingDef, GameState, ResourceId } from './types';

export interface TechModifiers {
  solarProdMult: number;
  energyProdBonus: number;
  batteryCapMult: number;
  batteryRateMult: number;
  batteryTechEff: boolean;
  htCabling: boolean;
  superconductors: boolean;
  smartLoadShed: boolean;
  t1ProdMult: number;
  industryProdMult: number;
  t2InputMult: number;
  inflationDiscount: number;
  passiveHeatReduction: boolean;
  regolithArmor: boolean;
  polarHeatpipeMult: number;
  thermalContainment: boolean;
  cogeneration: boolean;
  magnetosphere: boolean;
  disasterSeverityMult: number;
  storageCapMult: number;
  scienceMult: number;
  launchCostDiscount: boolean;
  droneSpeedMult: number;
  droneRadiusBonus: number;
  droneStormRepair: boolean;
  autoSellEnabled: boolean;
  dysonSpeedMult: number;
  marketForecast: boolean;
  heliosTierUnlock: boolean;
  heliosRewardMult: number;
  aegisTierUnlock: boolean;
  aegisRewardMult: number;
  vesperaTierUnlock: boolean;
  vesperaRewardMult: number;
  incidentInsurance: number;
  unlockBonds: boolean;
  unlockMarketBuy: boolean;
  highStreakBonus: boolean;
  saturationReduction: number;
  contractRewardMult: number;
  dysonCreditDiscount: number;
  repairCostMult: number;
  fusionGeoMult: number;
  coolingMult: number;
  coolBonusCredits: number;
  tokamakHeatMult: number;
  he3ProdMult: number;
  priceFloorBoost: number;
  launchTaxMult: number;
  passiveCreditsBonus: number;
  heatOutputMult: number;
  powerDemandMult: number;
  tradeMarginMult: number;
  foundryCostMult: number;
  aegisRepCap: number;
  heliosPenaltyMult: number;
  highHeatPenaltyMult: number;
  loanInterestMult: number;
  earlyMarketBuy: boolean;
  unlockLevel3Extractors: boolean;
}

export function computeModifiers(state: GameState): TechModifiers {
  const m: TechModifiers = {
    solarProdMult: 1,
    energyProdBonus: 1,
    batteryCapMult: 1,
    batteryRateMult: 1,
    batteryTechEff: false,
    htCabling: false,
    superconductors: false,
    smartLoadShed: false,
    t1ProdMult: 1,
    industryProdMult: 1,
    t2InputMult: 1,
    inflationDiscount: 0,
    passiveHeatReduction: false,
    regolithArmor: false,
    polarHeatpipeMult: 1,
    thermalContainment: false,
    cogeneration: false,
    magnetosphere: false,
    disasterSeverityMult: 1,
    storageCapMult: 1,
    scienceMult: 1,
    launchCostDiscount: false,
    droneSpeedMult: 1,
    droneRadiusBonus: 0,
    droneStormRepair: false,
    autoSellEnabled: false,
    dysonSpeedMult: 1,
    marketForecast: false,
    heliosTierUnlock: false,
    heliosRewardMult: 1,
    aegisTierUnlock: false,
    aegisRewardMult: 1,
    vesperaTierUnlock: false,
    vesperaRewardMult: 1,
    incidentInsurance: 0,
    unlockBonds: false,
    unlockMarketBuy: false,
    highStreakBonus: false,
    saturationReduction: 0,
    contractRewardMult: 1,
    dysonCreditDiscount: 0,
    repairCostMult: 1,
    fusionGeoMult: 1,
    coolingMult: 1,
    coolBonusCredits: 1,
    tokamakHeatMult: 1,
    he3ProdMult: 1,
    priceFloorBoost: 0,
    launchTaxMult: 1,
    passiveCreditsBonus: 0,
    heatOutputMult: 1,
    powerDemandMult: 1,
    tradeMarginMult: 1,
    foundryCostMult: 1,
    aegisRepCap: 100,
    heliosPenaltyMult: 1,
    highHeatPenaltyMult: 1,
    loanInterestMult: 1,
    earlyMarketBuy: false,
    unlockLevel3Extractors: false,
  };

  for (const id of state.unlockedTechs) {
    const node = TECH_MAP[id];
    if (!node) continue;
    for (const [k, v] of Object.entries(node.modifiers)) {
      if (typeof v === 'boolean') {
        (m as unknown as Record<string, boolean>)[k] = v;
      } else if (typeof v === 'number') {
        if (k.endsWith('Mult') || k === 'energyProdBonus' || k === 'coolBonusCredits') {
          (m as unknown as Record<string, number>)[k] *= v;
        } else if (k === 'inflationDiscount' || k === 'saturationReduction' || k === 'dysonCreditDiscount' || k === 'incidentInsurance') {
          (m as unknown as Record<string, number>)[k] = Math.min(0.85, (m as unknown as Record<string, number>)[k] + v);
        } else {
          (m as unknown as Record<string, number>)[k] += v;
        }
      }
    }
  }

  // Application de la Doctrine Planétaire active
  if (state.doctrine !== 'none') {
    const doc = ECONOMY_CONFIG.doctrines[state.doctrine];
    for (const [k, v] of Object.entries(doc.modifiers)) {
      if (k === 'earlyMarketBuy') {
        m.earlyMarketBuy = v > 0;
      } else if (k === 'aegisRepCap') {
        m.aegisRepCap = v;
      } else if (k.endsWith('Mult')) {
        (m as unknown as Record<string, number>)[k] *= v;
      } else {
        (m as unknown as Record<string, number>)[k] = v;
      }
    }
  }

  // Bonus de prestige cumulatif
  const prestigeMult = 1 + state.prestigeLevel * ECONOMY_CONFIG.prestige.bonusPerLevel;
  m.industryProdMult *= prestigeMult;
  m.t1ProdMult *= prestigeMult;
  m.energyProdBonus *= prestigeMult;
  m.scienceMult *= prestigeMult;

  return m;
}

export function canUnlockTech(state: GameState, techId: string): { ok: boolean; reason?: string } {
  const node = TECH_MAP[techId];
  if (!node) return { ok: false, reason: 'Technologie inconnue' };
  if (state.unlockedTechs.includes(techId)) return { ok: false, reason: 'Déjà débloquée' };
  if (node.branch === 'doctrine' && node.doctrine !== state.doctrine) {
    return { ok: false, reason: 'Réservée à une autre Doctrine' };
  }
  for (const pre of node.prereqs) {
    if (!state.unlockedTechs.includes(pre)) {
      const pName = TECH_MAP[pre]?.name ?? pre;
      return { ok: false, reason: `Prérequis : ${pName}` };
    }
  }
  if (state.science < node.costScience) return { ok: false, reason: 'Science Ω insuffisante' };
  if (state.credits < node.costCredits) return { ok: false, reason: 'Crédits ₡ insuffisants' };
  return { ok: true };
}

export function unlockTech(state: GameState, techId: string): boolean {
  const check = canUnlockTech(state, techId);
  if (!check.ok) return false;
  const node = TECH_MAP[techId];
  state.science -= node.costScience;
  state.credits -= node.costCredits;
  state.stats.totalCreditsSpent += node.costCredits;
  state.unlockedTechs.push(techId);

  // Recalculer le plafond de stockage
  const mods = computeModifiers(state);
  state.storageCap = Math.round(ECONOMY_CONFIG.startingState.storageCap * mods.storageCapMult);
  return true;
}

export function getBuildingCount(state: GameState, typeId: string): number {
  let c = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.typeId === typeId) c++;
  }
  return c;
}

export function getBuildingCost(
  state: GameState,
  def: BuildingDef,
  mods?: TechModifiers
): { credits: number; resources: Partial<Record<ResourceId, number>> } {
  const m = mods ?? computeModifiers(state);
  const count = getBuildingCount(state, def.id);
  const effectiveInflation = 1 + (def.costInflationRate - 1) * (1 - m.inflationDiscount);
  const inflationFactor = Math.pow(effectiveInflation, count);
  const foundryMult = def.id === 'alloy_foundry' || def.id === 'micro_fab' ? m.foundryCostMult : 1;

  const credits = Math.round(def.costCredits * inflationFactor * foundryMult);
  const resources: Partial<Record<ResourceId, number>> = {};
  for (const [res, amt] of Object.entries(def.costResources)) {
    if (amt !== undefined && amt > 0) {
      resources[res as ResourceId] = Math.round(amt * inflationFactor * foundryMult);
    }
  }
  return { credits, resources };
}

export function getUpgradeCost(
  def: BuildingDef,
  currentLevel: 1 | 2 | 3,
  state?: GameState,
  mods?: TechModifiers
): { credits: number; resources: Partial<Record<ResourceId, number>> } | null {
  if (currentLevel >= 3) return null;
  const m = mods ?? (state ? computeModifiers(state) : undefined);
  const rawMult = def.upgradeCostMult[currentLevel - 1];
  const mult = m ? 1 + (rawMult - 1) * (1 - m.inflationDiscount) : rawMult;
  const foundryMult =
    m && (def.id === 'alloy_foundry' || def.id === 'micro_fab') ? m.foundryCostMult : 1;
  const credits = Math.round(def.costCredits * mult * foundryMult);
  const resources: Partial<Record<ResourceId, number>> = {};
  for (const [res, amt] of Object.entries(def.costResources)) {
    if (amt !== undefined && amt > 0) {
      resources[res as ResourceId] = Math.round(amt * mult * foundryMult);
    }
  }
  return { credits, resources };
}

export function isBuildingUnlocked(state: GameState, typeId: string): boolean {
  const def = BUILDING_MAP[typeId];
  if (!def) return false;
  if (def.requiredTechId && !state.unlockedTechs.includes(def.requiredTechId)) {
    return false;
  }
  return true;
}

export function getRepairCost(
  state: GameState,
  integrity: number,
  mods?: TechModifiers
): { credits: number; tic: number } {
  const m = mods ?? computeModifiers(state);
  const relicMods = getRelicModifiers(state);
  const totalMult = m.repairCostMult * relicMods.repairMult;
  const missing = Math.max(0, 100 - integrity);
  return {
    credits: Math.ceil(missing * ECONOMY_CONFIG.maintenance.repairCostCreditsPerIntegrity * totalMult),
    tic: Math.ceil(missing * ECONOMY_CONFIG.maintenance.repairCostTicPerIntegrity * totalMult),
  };
}
