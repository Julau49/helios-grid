import { ALL_RESOURCES, BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { getTilesWithinRadius } from './planet_generator';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, ResourceId, TileData } from './types';

export interface ProductionReport {
  netResourcesPerTick: Record<ResourceId, number>;
  sciencePerTick: number;
  passiveCreditsPerTick: number;
}

export function stepProduction(
  state: GameState,
  tiles: TileData[],
  mods: TechModifiers,
  power: PowerGridSnapshot,
  eventWearMult: number,
  isStormActive: boolean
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
        const radius = def.droneRadius + mods.droneRadiusBonus;
        const rate = def.droneRepairPerTick * def.levelOutputMult[b.level - 1] * mods.droneSpeedMult * pRatio;
        for (const tid of getTilesWithinRadius(tiles, b.tileId, radius)) {
          droneRepairMap.set(tid, (droneRepairMap.get(tid) ?? 0) + rate);
        }
      }
    }
  }

  // Avance de l'animation de construction + production + science + usure
  const dtBuild = 1 / 1.5; // 1.5s d'animation
  const ticksPerCycle = ECONOMY_CONFIG.ticksPerCycle;

  for (const b of Object.values(state.buildings)) {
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

    // Consommation de carburant Tokamak (uniquement hors blackout pour éviter de gaspiller D2 à 0 MW)
    let eff = b.enabled ? pRatio * integMult * heatMult : 0;
    if (b.typeId === 'tokamak_fusion' && b.enabled && b.integrity > 0 && def.inputs?.d2) {
      if (power.blackoutRemainingSec <= 0) {
        const needD2 = def.inputs.d2 * def.levelPowerMult[b.level - 1];
        if (state.resources.d2 >= needD2) {
          state.resources.d2 -= needD2;
          netResourcesPerTick.d2 -= needD2;
        } else {
          eff = 0;
        }
      } else {
        eff = 0;
      }
    } else if (def.outputs || def.sciencePerTick) {
      // Vérification et consommation d'intrants industriels
      if (eff > 0 && def.inputs) {
        const inputMult =
          def.id === 'alloy_foundry' || def.id === 'micro_fab' || def.id === 'deuterium_refinery'
            ? mods.t2InputMult
            : 1;
        let maxRatio = 1;
        for (const [res, amt] of Object.entries(def.inputs)) {
          if (!amt) continue;
          const need = amt * lvlMult * inputMult * eff;
          const avail = state.resources[res as ResourceId];
          if (avail < need) {
            maxRatio = Math.min(maxRatio, avail / Math.max(1e-6, need));
          }
        }
        if (maxRatio < 1) {
          eff *= maxRatio;
        }
        for (const [res, amt] of Object.entries(def.inputs)) {
          if (!amt) continue;
          const used = amt * lvlMult * inputMult * eff;
          state.resources[res as ResourceId] = Math.max(0, state.resources[res as ResourceId] - used);
          netResourcesPerTick[res as ResourceId] -= used;
        }
      }

      // Production de ressources
      if (eff > 0 && def.outputs) {
        for (const [res, amt] of Object.entries(def.outputs)) {
          if (!amt) continue;
          const r = res as ResourceId;
          const isT1 = r === 'fe' || r === 'si' || r === 'h2o';
          const tierMult = isT1 ? mods.t1ProdMult : mods.industryProdMult;
          const he3Mult = r === 'he3' ? mods.he3ProdMult : 1;
          const prod = amt * lvlMult * biomeBonus * tierMult * he3Mult * planetMod.prodMult * eff;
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

    // Usure mécanique par tick
    const shieldMult = shielded.has(tid) ? 1 - ECONOMY_CONFIG.maintenance.shieldWearReduction : 1;
    const armorMult = mods.regolithArmor ? 1 - ECONOMY_CONFIG.maintenance.regolithArmorReduction : 1;
    const heatWearMult =
      b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp
        ? ECONOMY_CONFIG.thermal.overheatWearMult
        : 1;
    const wear =
      (def.wearPerCycle / ticksPerCycle) *
      eventWearMult *
      shieldMult *
      armorMult *
      heatWearMult *
      (b.enabled ? 1 : 0.2);
    const repair = droneRepairMap.get(tid) ?? 0;
    b.integrity = Math.max(0, Math.min(100, b.integrity - wear + repair));
  }

  // Revenu passif minimal (subvention avant-poste + Taxe de Transit Orbitale) pour éviter tout softlock
  const coolBonus = state.globalHeat < 50 ? mods.coolBonusCredits : 1;
  const passivePerCycle =
    (ECONOMY_CONFIG.powerGrid.basePassiveCreditsPerCycle + mods.passiveCreditsBonus) *
    (1 + (state.era - 1) * 0.45) *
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
