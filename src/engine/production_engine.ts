import { ALL_RESOURCES, BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { getTilesWithinRadius } from './planet_generator';
import type { TechModifiers } from './tech_engine';
import type { BuildingDef, GameState, PowerGridSnapshot, ResourceId, TileData } from './types';

export interface ProductionReport {
  netResourcesPerTick: Record<ResourceId, number>;
  sciencePerTick: number;
  passiveCreditsPerTick: number;
}

export interface FusionFuelAllocation {
  grants: Map<number, number>;
  fuelType: Map<number, 'd2' | 'he3'>;
  fuelCost: Map<number, number>;
}

const HE3_EQUIV_PER_D2 = 0.14; // He³ (~10x densité énergétique/coût) remplace D₂ à 0.14× l'unité

/**
 * Réserve de façon déterministe le carburant D₂ (ou He³ alternatif) pour chaque Tokamak actif.
 * Partagé entre solvePowerGrid et stepProduction pour éviter toute désync (BUG-05).
 */
export function allocateTokamakFuel(
  state: GameState,
  blackoutActive: boolean
): FusionFuelAllocation {
  const grants = new Map<number, number>();
  const fuelType = new Map<number, 'd2' | 'he3'>();
  const fuelCost = new Map<number, number>();

  if (blackoutActive) return { grants, fuelType, fuelCost };

  let remD2 = Math.max(0, state.resources.d2);
  let remHe3 = Math.max(0, state.resources.he3);
  const hasHe3Tech = state.unlockedTechs.includes('doc_cryo_he3_fusion');

  const tokamaks = Object.values(state.buildings)
    .filter((b) => {
      const def = BUILDING_MAP[b.typeId];
      return Boolean(def?.powerType === 'fusion' && b.enabled && b.integrity > 0 && b.buildProgress >= 1);
    })
    .sort((a, b) => b.level - a.level || a.tileId - b.tileId);

  for (const b of tokamaks) {
    const def = BUILDING_MAP[b.typeId];
    if (!def) continue;
    const lvlOut = def.levelOutputMult[b.level - 1];
    const needD2 = (def.inputs?.d2 ?? 0.08) * lvlOut;
    const needHe3 = needD2 * HE3_EQUIV_PER_D2;

    if (hasHe3Tech && remHe3 >= needHe3) {
      remHe3 -= needHe3;
      grants.set(b.tileId, 1);
      fuelType.set(b.tileId, 'he3');
      fuelCost.set(b.tileId, needHe3);
    } else if (remD2 >= needD2) {
      remD2 -= needD2;
      grants.set(b.tileId, 1);
      fuelType.set(b.tileId, 'd2');
      fuelCost.set(b.tileId, needD2);
    } else if (remHe3 >= needHe3) {
      remHe3 -= needHe3;
      grants.set(b.tileId, 1);
      fuelType.set(b.tileId, 'he3');
      fuelCost.set(b.tileId, needHe3);
    } else {
      grants.set(b.tileId, 0);
    }
  }

  return { grants, fuelType, fuelCost };
}

function getBuildingProcessRank(def: BuildingDef): number {
  const hasOut = Boolean(def.outputs && Object.keys(def.outputs).length > 0);
  const hasIn = Boolean(def.inputs && Object.keys(def.inputs).length > 0);
  if (hasOut && !hasIn) return 0; // Extracteurs (Fe, Si, H₂O, He³)
  if (hasOut && hasIn) return 1;  // Raffineries (TiC, µC, D₂, QC)
  if (def.powerProdMW > 0) return 2; // Énergie / Fusion
  return 3; // Labos & Support
}

export function stepProduction(
  state: GameState,
  tiles: TileData[],
  mods: TechModifiers,
  power: PowerGridSnapshot,
  eventWearMult: number,
  isStormActive: boolean,
  fusionAlloc?: FusionFuelAllocation
): ProductionReport {
  const netResourcesPerTick: Record<ResourceId, number> = {
    fe: 0,
    si: 0,
    h2o: 0,
    tic: 0,
    micro: 0,
    d2: 0,
    qcore: 0,
    he3: 0,
  };

  let sciencePerTick = 0;
  const planetMod = ECONOMY_CONFIG.prestige.modifiers[state.planetModifier];
  const alloc = fusionAlloc ?? allocateTokamakFuel(state, power.blackoutRemainingSec > 0);

  // Pré-calcul des zones protégées par Boucliers Magnétiques et couvertes par Hubs de Drones
  const shielded = new Set<number>();
  const droneRepairMap = new Map<number, number>();

  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (!def || !b.enabled || b.integrity <= 0 || b.buildProgress < 1) continue;
    const pRatio = power.tilePowerRatio[b.tileId];
    if (def.shieldRadius && pRatio > 0.25) {
      for (const tid of getTilesWithinRadius(tiles, b.tileId, def.shieldRadius)) {
        shielded.add(tid);
      }
    }
    if (def.droneRadius && def.droneRepairPerTick && pRatio > 0.25) {
      if (!isStormActive || mods.droneStormRepair) {
        const hubIntegMult =
          b.integrity < ECONOMY_CONFIG.maintenance.lowIntegrityThreshold
            ? ECONOMY_CONFIG.maintenance.lowIntegrityEffMult
            : 1;
        const hubHeatMult =
          b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp
            ? ECONOMY_CONFIG.thermal.overheatEffMult
            : 1;
        const radius = def.droneRadius + mods.droneRadiusBonus;
        const rate =
          def.droneRepairPerTick *
          def.levelOutputMult[b.level - 1] *
          mods.droneSpeedMult *
          hubIntegMult *
          hubHeatMult *
          pRatio;
        for (const tid of getTilesWithinRadius(tiles, b.tileId, radius)) {
          droneRepairMap.set(tid, (droneRepairMap.get(tid) ?? 0) + rate);
        }
      }
    }
  }

  // Ordre déterministe : extracteurs -> raffineries -> énergie -> labos/support (BUG-08)
  const orderedBuildings = Object.values(state.buildings).sort((a, b) => {
    const da = BUILDING_MAP[a.typeId];
    const db = BUILDING_MAP[b.typeId];
    const ra = da ? getBuildingProcessRank(da) : 9;
    const rb = db ? getBuildingProcessRank(db) : 9;
    if (ra !== rb) return ra - rb;
    return a.tileId - b.tileId;
  });

  const dtBuild = 1 / 1.5; // 1.5 s d'animation
  const ticksPerCycle = ECONOMY_CONFIG.ticksPerCycle;
  const droneCostPerHP = ECONOMY_CONFIG.maintenance.droneRepairCostPerHP ?? 0.35;

  for (const b of orderedBuildings) {
    const def = BUILDING_MAP[b.typeId];
    if (!def) continue;
    if (b.buildProgress < 1) {
      b.buildProgress = Math.min(1, b.buildProgress + dtBuild);
      continue;
    }

    const tid = b.tileId;
    const tile = tiles[tid];
    const pRatio = b.enabled ? power.tilePowerRatio[tid] : 0;
    const integMult =
      b.integrity <= 0
        ? 0
        : b.integrity < ECONOMY_CONFIG.maintenance.lowIntegrityThreshold
          ? ECONOMY_CONFIG.maintenance.lowIntegrityEffMult
          : 1;
    const heatMult =
      b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp
        ? ECONOMY_CONFIG.thermal.overheatEffMult
        : 1;
    const biomeBonus =
      def.preferredBiomes?.includes(tile.biome) && def.preferredBiomeBonus
        ? def.preferredBiomeBonus
        : 1;
    const lvlMult = def.levelOutputMult[b.level - 1];

    // Consommation de carburant Tokamak exactement alignée sur allocateTokamakFuel (BUG-05)
    let eff = b.enabled ? pRatio * integMult * heatMult : 0;
    let tokamakDry = false;
    if (b.typeId === 'tokamak_fusion' && b.enabled && b.integrity > 0) {
      const grant = alloc.grants.get(tid) ?? 0;
      const fuel = alloc.fuelType.get(tid);
      const used = alloc.fuelCost.get(tid) ?? 0;
      if (power.blackoutRemainingSec <= 0 && grant > 0 && fuel && used > 0) {
        state.resources[fuel] = Math.max(0, state.resources[fuel] - used);
        netResourcesPerTick[fuel] -= used;
        eff = Math.max(integMult * heatMult * grant, 0);
      } else {
        eff = 0;
        tokamakDry = true;
      }
    } else if (def.outputs || def.sciencePerTick) {
      // Vérification et consommation d'intrants industriels (BUG-06 anti-softlock telemetry_lab)
      const baseEff = eff;
      let inputRatio = 1;
      if (baseEff > 0 && def.inputs) {
        const inputMult =
          def.id === 'alloy_foundry' || def.id === 'micro_fab' || def.id === 'deuterium_refinery'
            ? mods.t2InputMult
            : 1;
        for (const [res, amt] of Object.entries(def.inputs)) {
          if (!amt) continue;
          const need = amt * lvlMult * inputMult * baseEff;
          const avail = state.resources[res as ResourceId];
          if (avail < need) {
            inputRatio = Math.min(inputRatio, avail / Math.max(1e-6, need));
          }
        }
        const consumeEff = baseEff * inputRatio;
        for (const [res, amt] of Object.entries(def.inputs)) {
          if (!amt) continue;
          const used = amt * lvlMult * inputMult * consumeEff;
          state.resources[res as ResourceId] = Math.max(0, state.resources[res as ResourceId] - used);
          netResourcesPerTick[res as ResourceId] -= used;
        }
        // telemetry_lab conserve un plancher dégradé à 25 % sans micro-circuits (anti-softlock Ω)
        eff = b.typeId === 'telemetry_lab' ? baseEff * Math.max(0.25, inputRatio) : consumeEff;
      }

      // Production de ressources
      if (eff > 0 && def.outputs) {
        for (const [res, amt] of Object.entries(def.outputs)) {
          if (!amt) continue;
          const r = res as ResourceId;
          const isT1 = r === 'fe' || r === 'si' || r === 'h2o';
          const tierMult = isT1 ? mods.t1ProdMult : mods.industryProdMult;
          const he3Mult = r === 'he3' ? mods.he3ProdMult : 1;
          const stormBoost = b.typeId === 'storm_condenser' && r === 'he3' && isStormActive ? 4.0 : 1;
          const prod = amt * lvlMult * biomeBonus * tierMult * he3Mult * stormBoost * planetMod.prodMult * eff;
          state.resources[r] = Math.min(state.storageCap, state.resources[r] + prod);
          netResourcesPerTick[r] += prod;
        }
      }

      // Production de Science Ω
      if (eff > 0 && def.sciencePerTick) {
        const coolBonus = state.globalHeat < 50 ? mods.coolBonusCredits : 1;
        const sci = def.sciencePerTick * lvlMult * biomeBonus * mods.scienceMult * coolBonus * eff;
        state.science += sci;
        sciencePerTick += sci;
      }
    }

    b.lastEfficiency = eff;

    // Usure mécanique par tick (Tokamak à sec = usure réduite de veille 0.2)
    const shieldMult = shielded.has(tid) ? 1 - ECONOMY_CONFIG.maintenance.shieldWearReduction : 1;
    const armorMult = mods.regolithArmor ? 1 - ECONOMY_CONFIG.maintenance.regolithArmorReduction : 1;
    const heatWearMult =
      b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp
        ? ECONOMY_CONFIG.thermal.overheatWearMult
        : 1;
    const activeWearFactor = !b.enabled || tokamakDry ? 0.2 : 1;
    const wear =
      (def.wearPerCycle / ticksPerCycle) *
      eventWearMult *
      shieldMult *
      armorMult *
      heatWearMult *
      activeWearFactor;

    const afterWear = Math.max(0, b.integrity - wear);
    const missing = 100 - afterWear;
    let appliedRepair = 0;
    const rawRepair = droneRepairMap.get(tid) ?? 0;
    if (rawRepair > 0 && missing > 0) {
      const desired = Math.min(missing, rawRepair);
      const affordable = droneCostPerHP > 0 ? Math.max(0, state.credits / droneCostPerHP) : desired;
      appliedRepair = Math.min(desired, affordable);
      const cost = appliedRepair * droneCostPerHP;
      if (cost > 0) {
        state.credits -= cost;
        state.stats.totalCreditsSpent += cost;
      }
    }
    b.integrity = Math.max(0, Math.min(100, afterWear + appliedRepair));
  }

  // Revenu passif minimal (subvention avant-poste + Taxe de Transit Orbitale plafonnée)
  const coolBonus = state.globalHeat < 50 ? mods.coolBonusCredits : 1;
  const eraPassiveMult = 1 + (state.era - 1) * 0.25;
  const passivePerCycle =
    (ECONOMY_CONFIG.powerGrid.basePassiveCreditsPerCycle * eraPassiveMult + mods.passiveCreditsBonus) *
    coolBonus;
  const passiveCreditsPerTick = passivePerCycle / ticksPerCycle;
  state.credits += passiveCreditsPerTick;
  state.stats.totalCreditsEarned += passiveCreditsPerTick;

  // Plafond de stockage de sécurité
  for (const r of ALL_RESOURCES) {
    if (state.resources[r] > state.storageCap) {
      state.resources[r] = state.storageCap;
    }
  }

  return { netResourcesPerTick, sciencePerTick, passiveCreditsPerTick };
}
