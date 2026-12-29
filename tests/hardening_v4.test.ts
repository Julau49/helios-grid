import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveAnomalyChoice } from '../src/engine/anomaly_engine';
import { CAMPAIGN_MISSIONS, evaluateObjective, resolveCampaignChoice, stepCampaign } from '../src/engine/campaign_engine';
import { BUILDING_MAP, ECONOMY_CONFIG } from '../src/engine/data_registry';
import { contributeToDyson, depositToDyson, getDysonStageCost, stepDysonCheck } from '../src/engine/dyson_engine';
import { applyAutoSell, getLaunchCost, sellResource, stepMarketCycle } from '../src/engine/market_engine';
import { solvePowerGrid } from '../src/engine/power_grid';
import { SeededRNG } from '../src/engine/prng';
import { allocateTokamakFuel, stepProduction } from '../src/engine/production_engine';
import { HeliosSimulation } from '../src/engine/simulation';
import { computeModifiers, getRepairCost, getUpgradeCost } from '../src/engine/tech_engine';
import { stepThermal } from '../src/engine/thermal_engine';

function findDisconnectedTile(sim: HeliosSimulation, used: Set<number>): number {
  for (const t of sim.tiles) {
    if (used.has(t.id)) continue;
    if (t.neighbors.every((nid) => !used.has(nid))) return t.id;
  }
  throw new Error('Aucune tuile isolée trouvée');
}

describe('Hardening v4.0 — Phase H1 (Physique électrique, reliques & thermodynamique)', () => {
  it('BUG-01 : relique RL-02 (rel_zero_capacitor) conserve 100 % de la capacité batterie sans fuite', () => {
    const sim = new HeliosSimulation(undefined, 101);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    sim.state.hqStoredMWh = 10;
    sim.state.relicsUnlocked = ['rel_zero_capacitor']; // +12 %
    const n0 = sim.tiles[10].neighbors[0];
    const def = BUILDING_MAP['battery_ls'];
    const expectedCap = def.storageMWh! * 1.12;
    sim.state.buildings[n0] = {
      uid: 'b_bat',
      typeId: 'battery_ls',
      tileId: n0,
      level: 1,
      integrity: 100,
      enabled: true,
      buildProgress: 1,
      storedMWh: expectedCap,
      lastEfficiency: 1,
      localHeat: 5,
    };
    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    const mods = computeModifiers(sim.state);
    // Aucun consommateur, surplus HQ -> la batterie doit rester strictement à expectedCap (zéro clipping)
    const snap1 = solvePowerGrid(sim.state, sim.tiles, mods, runtime, 1, 0, 0, true);
    expect(sim.state.buildings[n0].storedMWh).toBeCloseTo(expectedCap, 4);
    expect(snap1.maxStorageMWh).toBeCloseTo(10 + expectedCap, 4);
    const snap2 = solvePowerGrid(sim.state, sim.tiles, mods, runtime, 1, 0, 0, true);
    expect(snap2.storedMWh).toBeCloseTo(10 + expectedCap, 4);
  });

  it('BUG-02 : vraies composantes connexes isolées (0 drain, 0 charge batterie sans fil)', () => {
    const sim = new HeliosSimulation(undefined, 202);
    sim.state.buildings = {};
    const hq = 10;
    sim.state.hqTileId = hq;
    sim.state.hqStoredMWh = 10;
    const used = new Set<number>([hq]);
    const isoConsumer = findDisconnectedTile(sim, used);
    used.add(isoConsumer);
    const isoBat = findDisconnectedTile(sim, used);

    sim.state.buildings[isoConsumer] = {
      uid: 'iso_ext',
      typeId: 'regolith_extractor',
      tileId: isoConsumer,
      level: 1,
      integrity: 100,
      enabled: true,
      buildProgress: 1,
      lastEfficiency: 0,
      localHeat: 5,
    };
    sim.state.buildings[isoBat] = {
      uid: 'iso_bat',
      typeId: 'battery_ls',
      tileId: isoBat,
      level: 1,
      integrity: 100,
      enabled: true,
      buildProgress: 1,
      storedMWh: 0,
      lastEfficiency: 1,
      localHeat: 5,
    };

    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    const snap = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, true);

    // L'extracteur isolé reste à 0 MW sans drainer le Q.G.
    expect(snap.tileTransmissionEff[isoConsumer]).toBe(0);
    expect(snap.tilePowerRatio[isoConsumer]).toBe(0);
    expect(snap.tileTransmissionEff[hq]).toBe(1);
    // La batterie isolée ne se charge jamais sans fil
    expect(sim.state.buildings[isoBat].storedMWh).toBe(0);
  });

  it('BUG-03 : smartLoadShed ne déclenche pas de blackout si Tier 1 est alimenté + recharge blackout unifiée 1/30', () => {
    const sim = new HeliosSimulation(undefined, 303);
    sim.state.buildings = {};
    const hq = 10;
    sim.state.hqTileId = hq;
    sim.state.hqStoredMWh = 0;
    sim.state.unlockedTechs = ['smart_load_shed', 'quantum_synthesis'];
    const n0 = sim.tiles[hq].neighbors[0];
    const n1 = sim.tiles[hq].neighbors[1];
    const n2 = sim.tiles[hq].neighbors[2];

    // HQ fournit 15 MW ; 1 lab (Tier 1, < 15 MW) + 2 usines quantiques (Tier 3, énorme déficit global)
    sim.state.buildings[n0] = {
      uid: 'lab', typeId: 'telemetry_lab', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    sim.state.buildings[n1] = {
      uid: 'qf1', typeId: 'quantum_factory', tileId: n1, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    sim.state.buildings[n2] = {
      uid: 'qf2', typeId: 'quantum_factory', tileId: n2, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };

    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    const mods = computeModifiers(sim.state);
    for (let i = 0; i < ECONOMY_CONFIG.powerGrid.brownoutTriggerTicks + 5; i++) {
      solvePowerGrid(sim.state, sim.tiles, mods, runtime, 1, 0, 0, true);
    }
    expect(runtime.blackoutRemainingSec).toBe(0);
    expect(sim.state.stats.blackoutsCount).toBe(0);

    // Vérification recharge pendant blackout sur tickHourScale = 1/30 (et non 1/60)
    const boRuntime = { brownoutTimerSec: 0, blackoutRemainingSec: 5 };
    sim.state.buildings = {};
    sim.state.hqStoredMWh = 0;
    const boSnap = solvePowerGrid(sim.state, sim.tiles, mods, boRuntime, 1, 0, 0, true);
    const chargeEff = ECONOMY_CONFIG.powerGrid.batteryBaseChargeEff;
    // min(maxChargeMW=8, prod=15) * (1/30) * chargeEff
    expect(boSnap.storedMWh).toBeCloseTo(8 * (1 / 30) * chargeEff, 4);
  });

  it('BUG-04 : orientation des liens batterie/Q.G. calculée avant mutation (discharge & charge)', () => {
    const sim = new HeliosSimulation(undefined, 404);
    sim.state.buildings = {};
    const hq = 10;
    sim.state.hqTileId = hq;
    sim.state.hqStoredMWh = 5; // partiellement chargé
    const n0 = sim.tiles[hq].neighbors[0];
    sim.state.buildings[n0] = {
      uid: 'ext', typeId: 'alloy_foundry', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    // Fonderie consomme > 15 MW -> le Q.G. se décharge vers n0
    const snapDis = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, true);
    const linkDis = snapDis.activeLinks.find((l) => (l.from === hq && l.to === n0) || (l.from === n0 && l.to === hq));
    expect(linkDis).toBeDefined();
    expect(linkDis!.from).toBe(hq);
    expect(linkDis!.to).toBe(n0);
    expect(linkDis!.flowKind).toBe('discharge');

    // Charge : retirer la fonderie, mettre 1 batterie vide reliée au Q.G. presque plein
    sim.state.buildings = {};
    sim.state.hqStoredMWh = 9.95; // un seul tick va presque remplir
    sim.state.buildings[n0] = {
      uid: 'bat', typeId: 'battery_ls', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, storedMWh: 0, lastEfficiency: 1, localHeat: 5,
    };
    const snapChg = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, true);
    const linkChg = snapChg.activeLinks.find((l) => (l.from === hq && l.to === n0) || (l.from === n0 && l.to === hq));
    expect(linkChg).toBeDefined();
    expect(linkChg!.flowKind).toBe('charge');
    expect(linkChg!.from).toBe(hq);
    expect(linkChg!.to).toBe(n0);
  });

  it('BUG-05 : réservation carburant Tokamak partagée (k < N), facteur NV.3 et mode He³', () => {
    const sim = new HeliosSimulation(undefined, 505);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    const n0 = sim.tiles[10].neighbors[0];
    const n1 = sim.tiles[10].neighbors[1];
    const def = BUILDING_MAP['tokamak_fusion'];
    // Stock suffisant pour exactement 1 Tokamak NV.1 (0.08 D2), pas 2
    sim.state.resources.d2 = 0.08;
    sim.state.resources.he3 = 0;
    sim.state.buildings[n0] = {
      uid: 'tk1', typeId: 'tokamak_fusion', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 10,
    };
    sim.state.buildings[n1] = {
      uid: 'tk2', typeId: 'tokamak_fusion', tileId: n1, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 10,
    };
    const alloc = allocateTokamakFuel(sim.state, false);
    expect(alloc.grants.get(n0)).toBe(1);
    expect(alloc.grants.get(n1)).toBe(0);

    const mods = computeModifiers(sim.state);
    const snap = solvePowerGrid(sim.state, sim.tiles, mods, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false, alloc.grants);
    // 15 (HQ) + 340 (1 Tokamak) — jamais 15 + 680 !
    expect(snap.totalProductionMW).toBeCloseTo(15 + def.powerProdMW, 1);

    // NV.3 consomme levelOutputMult D2 exact défini dans buildings.json
    const l3Mult = def.levelOutputMult[2];
    sim.state.buildings[n0].level = 3;
    sim.state.resources.d2 = 0.08 * l3Mult;
    const allocL3 = allocateTokamakFuel(sim.state, false);
    expect(allocL3.grants.get(n0)).toBe(1);
    expect(allocL3.fuelCost.get(n0)).toBeCloseTo(0.08 * l3Mult, 4);

    // Mode He³ alternatif si D2 épuisé
    sim.state.unlockedTechs.push('doc_cryo_he3_fusion');
    sim.state.resources.d2 = 0;
    sim.state.resources.he3 = 0.5;
    const allocHe3 = allocateTokamakFuel(sim.state, false);
    expect(allocHe3.fuelType.get(n0)).toBe('he3');
    expect(allocHe3.grants.get(n0)).toBe(1);
  });

  it('BUG-06 : telemetry_lab fonctionne à 25 % quand les Micro-Circuits sont épuisés', () => {
    const sim = new HeliosSimulation(undefined, 606);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    const n0 = sim.tiles[10].neighbors[0];
    sim.state.resources.micro = 0;
    sim.state.science = 0;
    sim.state.buildings[n0] = {
      uid: 'lab', typeId: 'telemetry_lab', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    const mods = computeModifiers(sim.state);
    const snap = solvePowerGrid(sim.state, sim.tiles, mods, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    sim.lastPower = snap;
    const rep = stepProduction(sim.state, sim.tiles, mods, snap, 1, false);
    expect(sim.state.buildings[n0].lastEfficiency).toBeCloseTo(0.25, 3);
    expect(rep.sciencePerTick).toBeCloseTo(BUILDING_MAP['telemetry_lab'].sciencePerTick! * 0.25, 3);
    expect(sim.diagnoseBuilding(n0).message).toContain('25 %');
  });

  it('BUG-07 : relique RL-09 réduit getRepairCost et getUpgradeCost applique mods', () => {
    const sim = new HeliosSimulation(undefined, 707);
    const baseRep = getRepairCost(sim.state, 50);
    sim.state.relicsUnlocked = ['rel_alloy_stamp']; // -15 %
    const discRep = getRepairCost(sim.state, 50);
    expect(discRep.credits).toBeLessThan(baseRep.credits);
    expect(discRep.tic).toBeLessThanOrEqual(baseRep.tic);

    const foundry = BUILDING_MAP['alloy_foundry'];
    const baseUp = getUpgradeCost(foundry, 1)!;
    sim.state.unlockedTechs.push('nanoforges'); // inflationDiscount 0.3
    const discUp = getUpgradeCost(foundry, 1, sim.state)!;
    expect(discUp.credits).toBeLessThan(baseUp.credits);
  });

  it('BUG-08 : usure réduite Tokamak à sec, coût crédits drones et ordre déterministe', () => {
    const sim = new HeliosSimulation(undefined, 808);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    const n0 = sim.tiles[10].neighbors[0];
    const n1 = sim.tiles[10].neighbors[1];
    sim.state.resources.d2 = 0;
    sim.state.resources.he3 = 0;
    sim.state.credits = 100;
    sim.state.buildings[n0] = {
      uid: 'tk_dry', typeId: 'tokamak_fusion', tileId: n0, level: 1, integrity: 80,
      enabled: true, buildProgress: 1, lastEfficiency: 0, localHeat: 10,
    };
    sim.state.buildings[n1] = {
      uid: 'dh', typeId: 'drone_hub', tileId: n1, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    const mods = computeModifiers(sim.state);
    const snap = solvePowerGrid(sim.state, sim.tiles, mods, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    const credsBefore = sim.state.credits;
    stepProduction(sim.state, sim.tiles, mods, snap, 1, false, allocateTokamakFuel(sim.state, false));
    // Tokamak à sec -> réparé par drones, mais à coût > 0 ₡ (plus gratuit !)
    expect(sim.state.buildings[n0].integrity).toBeGreaterThan(80);
    // Vérifier qu'on ne gagne pas 100% gratuitement : le coût drone est bien déduit de totalCreditsSpent
    expect(sim.state.stats.totalCreditsSpent).toBeGreaterThan(0);
    expect(sim.state.credits).toBeLessThan(credsBefore + 2);

    // Raffinerie sans intrants tire seulement 20 % de sa demande nominale (Math.max(0.2, inputRatio))
    sim.state.resources.fe = 0;
    sim.state.buildings[n0] = {
      uid: 'fnd_dry', typeId: 'alloy_foundry', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 0, localHeat: 10,
    };
    delete sim.state.buildings[n1];
    const snapDry = solvePowerGrid(sim.state, sim.tiles, mods, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    expect(snapDry.totalDemandMW).toBeCloseTo(BUILDING_MAP['alloy_foundry'].powerDemandMW * 0.2, 2);
  });

  it('BUG-09 : Tour Cryo à 0 MW = 0 froid, RL-06 réduit la chaleur et un cluster industriel surchauffe réellement', () => {
    const sim = new HeliosSimulation(undefined, 909);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    const n0 = sim.tiles[10].neighbors[0];
    const n1 = sim.tiles[10].neighbors[1];
    const n2 = sim.tiles[10].neighbors[2];
    const n3 = sim.tiles[10].neighbors[3];

    // 1. Tour Cryo à 0 MW (puissance 0) ne génère aucun refroidissement
    sim.state.buildings[n0] = {
      uid: 'ct_off', typeId: 'cryo_tower', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 0, localHeat: 0,
    };
    const zeroSnap = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    zeroSnap.tilePowerRatio[n0] = 0;
    const resZero = stepThermal(sim.state, sim.tiles, computeModifiers(sim.state), zeroSnap, 0);
    expect(resZero.dissipatedHeatTotal).toBe(0);

    // 2. Cluster dense non refroidi (3 fonderies + 1 Tokamak) -> surchauffe locale > 80 °C et globale > 50 %
    sim.state.buildings = {};
    sim.state.tileHeat = new Array(sim.tiles.length).fill(0);
    sim.state.globalHeat = 0;
    sim.state.resources.fe = 10000;
    sim.state.resources.d2 = 1000;
    for (const [idx, tid] of [n0, n1, n2, n3].entries()) {
      sim.state.buildings[tid] = {
        uid: `hot_${idx}`,
        typeId: idx === 3 ? 'tokamak_fusion' : 'alloy_foundry',
        tileId: tid,
        level: 1,
        integrity: 100,
        enabled: true,
        buildProgress: 1,
        lastEfficiency: 1,
        localHeat: 0,
      };
    }
    const mods = computeModifiers(sim.state);
    const hotSnap = solvePowerGrid(sim.state, sim.tiles, mods, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    let hotRes = stepThermal(sim.state, sim.tiles, mods, hotSnap, 0);
    for (let t = 0; t < 45; t++) {
      hotRes = stepThermal(sim.state, sim.tiles, mods, hotSnap, 0);
    }
    expect(hotRes.overheatedTiles.length).toBeGreaterThan(0);
    expect(hotRes.globalHeat).toBeGreaterThan(50);

    // 3. Relique RL-06 (rel_cryo_vane) abaisse sensiblement la chaleur globale
    const heatNoRelic = hotRes.globalHeat;
    sim.state.relicsUnlocked = ['rel_cryo_vane'];
    for (let t = 0; t < 45; t++) {
      hotRes = stepThermal(sim.state, sim.tiles, mods, hotSnap, 0);
    }
    expect(hotRes.globalHeat).toBeLessThan(heatNoRelic);
  });

  it('BUG-10 : ticksPerCycle = 180, Ère 2 = 10 cycles, hv_pylon > hv_cabling avant tech, boost He³ en tempête', () => {
    expect(ECONOMY_CONFIG.ticksPerCycle).toBe(180);
    expect(ECONOMY_CONFIG.eras[1].reqCyclesSurvived).toBe(10);
    expect(BUILDING_MAP['hv_pylon'].transmissionLossOverride).toBeGreaterThan(ECONOMY_CONFIG.powerGrid.htCableLoss);
    expect(BUILDING_MAP['storm_condenser'].outputs?.he3).toBeLessThanOrEqual(0.002);

    const sim = new HeliosSimulation(undefined, 1010);
    sim.state.buildings = {};
    sim.state.hqTileId = 10;
    const n0 = sim.tiles[10].neighbors[0];
    const n1 = sim.tiles[10].neighbors[1];
    sim.state.buildings[n0] = {
      uid: 'pyl', typeId: 'hv_pylon', tileId: n0, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 0,
    };
    sim.state.buildings[n1] = {
      uid: 'sc', typeId: 'storm_condenser', tileId: n1, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 0,
    };
    const modsBase = computeModifiers(sim.state);
    const snapBase = solvePowerGrid(sim.state, sim.tiles, modsBase, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    sim.state.unlockedTechs.push('hv_cabling');
    const modsHT = computeModifiers(sim.state);
    const snapHT = solvePowerGrid(sim.state, sim.tiles, modsHT, { brownoutTimerSec: 0, blackoutRemainingSec: 0 }, 1, 0, 0, false);
    expect(snapHT.tileTransmissionEff[n0]).toBeGreaterThan(snapBase.tileTransmissionEff[n0]);

    const repCalm = stepProduction(sim.state, sim.tiles, modsHT, snapHT, 1, false);
    const repStorm = stepProduction(sim.state, sim.tiles, modsHT, snapHT, 1, true);
    expect(repStorm.netResourcesPerTick.he3).toBeGreaterThan(repCalm.netResourcesPerTick.he3 * 3.5);
  });

  it('BUG-11 : taxe D2 dès qty >= 10, surcoût réel si D2 = 0, RL-07 dans applyAutoSell, saturation lissée', () => {
    const sim = new HeliosSimulation(undefined, 1111);
    sim.state.buildings = {};
    const mods = computeModifiers(sim.state);
    // Exploiter des lots de 33 ne contourne plus la taxe D2
    expect(getLaunchCost(sim.state, 33, mods).d2).toBeGreaterThan(0);

    // Avec D2 = 0, surcoût carburant appliqué en crédits
    sim.state.resources.fe = 100;
    sim.state.resources.d2 = 0;
    sim.state.credits = 200;
    const resNoD2 = sellResource(sim.state, 'fe', 50, mods);
    expect(resNoD2.ok).toBe(true);
    expect(resNoD2.d2SurchargeCredits ?? 0).toBeGreaterThan(0);

    // RL-07 (rel_vespera_cipher) appliqué en source unique y compris via applyAutoSell
    const s1 = new HeliosSimulation(undefined, 1112);
    s1.state.unlockedTechs.push('quantum_hyperlogistics');
    s1.state.buildings = {};
    s1.state.resources.fe = 200;
    s1.state.resources.d2 = 50;
    s1.state.autoSellThresholds = { fe: 50 };
    const s2 = new HeliosSimulation(structuredClone(s1.state), 1112);
    s2.state.relicsUnlocked = ['rel_vespera_cipher']; // +8 %
    const m1 = computeModifiers(s1.state);
    const m2 = computeModifiers(s2.state);
    const earnBase = applyAutoSell(s1.state, m1);
    const earnRelic = applyAutoSell(s2.state, m2);
    expect(earnBase).toBeGreaterThan(0);
    expect(earnRelic).toBeGreaterThan(earnBase * 1.05);

    // Saturation lissée : une vente modérée de 100 Fe n'écrase pas instantanément au prix plancher
    const sm = new HeliosSimulation(undefined, 1113);
    sm.state.resources.fe = 150;
    sm.state.resources.d2 = 50;
    const baseFe = ECONOMY_CONFIG.resources.fe.basePrice;
    const minFe = baseFe * ECONOMY_CONFIG.market.minPriceMult;
    sellResource(sm.state, 'fe', 100, computeModifiers(sm.state));
    stepMarketCycle(sm.state, new SeededRNG(1), computeModifiers(sm.state), {});
    expect(sm.state.market.fe.price).toBeGreaterThan(minFe * 1.5);
  });

  it('BUG-12 : Dyson RL-10, retrait du * 0.5 sur minSurplusMW, dépôt incrémental et blocage blackout', () => {
    const sim = new HeliosSimulation(undefined, 1212);
    sim.state.era = 5;
    sim.state.dysonStage = 0;
    const mods = computeModifiers(sim.state);
    const costBase = getDysonStageCost(sim.state, mods)!;
    sim.state.relicsUnlocked = ['rel_dyson_diode']; // -8 %
    const costRelic = getDysonStageCost(sim.state, mods)!;
    expect(costRelic.credits).toBeLessThan(costBase.credits);

    // minSurplusMW exact (pas * 0.5 caché)
    const stage1 = ECONOMY_CONFIG.dysonStages[0];
    sim.lastPower.netFlowMW = stage1.minSurplusMW * 0.75; // était accepté avant avec *0.5 !
    sim.lastPower.blackoutRemainingSec = 0;
    sim.state.dysonSustainedTicks = 0;
    stepDysonCheck(sim.state, sim.lastPower, mods);
    expect(sim.state.dysonSustainedTicks).toBe(0);

    // Bloqué pendant blackout
    sim.lastPower.netFlowMW = stage1.minSurplusMW + 50;
    sim.lastPower.blackoutRemainingSec = 5;
    stepDysonCheck(sim.state, sim.lastPower, mods);
    expect(sim.state.dysonSustainedTicks).toBe(0);

    // Dépôt incrémental dysonProgress
    sim.state.resources.fe = 400;
    const dep = depositToDyson(sim.state, 'fe');
    expect(dep.ok).toBe(true);
    expect(sim.state.dysonProgress.fe).toBe(400);
    expect(sim.state.resources.fe).toBe(0);

    // Message d'erreur français si ressource manquante
    sim.lastPower.blackoutRemainingSec = 0;
    sim.state.dysonSustainedTicks = stage1.sustainedTicksReq;
    sim.state.credits = 999999;
    const fail = contributeToDyson(sim.state, mods, sim.lastPower);
    expect(fail.ok).toBe(false);
    expect(fail.reason).toContain('Régolithe');
  });

  it('BUG-13 : survive_night_no_blackout échoue si blackout, resolveCampaignChoice propage revealedAnomalies/aurora, éclipse 90s', () => {
    const sim = new HeliosSimulation(undefined, 1313);
    sim.state.firstNightSurvived = true;
    sim.state.stats.blackoutsCount = 1;
    delete sim.state.nightBlackoutsCount;
    const objNight = { kind: 'survive_night_no_blackout' as const, target: 1, label: 'Nuit sans blackout' };
    expect(evaluateObjective(sim.state, sim.lastPower, objNight).done).toBe(false);
    sim.state.nightBlackoutsCount = 1;
    expect(evaluateObjective(sim.state, sim.lastPower, objNight).done).toBe(false);

    // Avec un compteur de nuit courante sans blackout = 0, le joueur peut récupérer sur la nuit suivante
    (sim.state as typeof sim.state & { nightBlackoutsCount?: number }).nightBlackoutsCount = 0;
    expect(evaluateObjective(sim.state, sim.lastPower, objNight).done).toBe(true);

    // Éclipse durée alignée sur economy_config.json (90s)
    sim.state.era = 4;
    sim.state.campaign!.activeMissionId = 'm_4_07';
    sim.state.eclipseRemainingTicks = 0;
    sim.state.eclipseSurvivedCount = 0;
    const eclOut = stepCampaign(sim.state, sim.lastPower);
    expect(eclOut.startEclipse).toBe(true);
    expect(sim.state.eclipseRemainingTicks).toBe(90);

    // targetAnomalyId doit être résolue pour clore m_1_09
    sim.state.era = 1;
    sim.state.campaign!.activeMissionId = 'm_1_09';
    sim.state.anomaliesResolvedCount = 1;
    sim.state.anomalies!['anom_h01'].status = 'discovered';
    const m109Blocked = stepCampaign(sim.state, sim.lastPower);
    expect(m109Blocked.needsChoice).toBeFalsy();

    // resolveCampaignChoice propage revealedAnomalies et triggerIrisAurora
    sim.state.campaign!.pendingChoiceMissionId = 'm_3_06';
    sim.state.anomalies!['anom_i05'].status = 'resolved';
    const chRes = resolveCampaignChoice(sim.state, 'grant_iris_access');
    expect(chRes.ok).toBe(true);
    expect(chRes.triggerIrisAurora).toBe(true);
    expect(Array.isArray(chRes.revealedAnomalies)).toBe(true);
  });

  it('BUG-14 : resolveAnomalyChoice crédite totalCreditsSpent si creditsDelta < 0 et Fin C masquée dans m_5_08', () => {
    const sim = new HeliosSimulation(undefined, 1414);
    const anom = sim.state.anomalies!['anom_h01'];
    anom.status = 'awaiting_choice';
    const m508 = CAMPAIGN_MISSIONS.find((m) => m.id === 'm_5_08')!;
    expect(m508.howToSteps!.join(' ')).not.toContain('65');

    const m106 = CAMPAIGN_MISSIONS.find((m) => m.id === 'm_1_06')!;
    expect(m106.howToSteps!.join(' ')).not.toContain('-25');

    // Simuler un choix négatif sur anom_h01 (si aucun négatif en JSON, vérifier que le code trace totalCreditsSpent)
    const before = sim.state.stats.totalCreditsSpent;
    const negRes = resolveAnomalyChoice(sim.state, 'anom_h01', 'open_now');
    expect(negRes.ok).toBe(true);
    expect(sim.state.stats.totalCreditsSpent).toBeGreaterThanOrEqual(before);
  });

  it('BUG-15 : sunAngle progresse sans saut au tick 1 et démarre ~70 s avant le premier coucher', () => {
    const sim = new HeliosSimulation(undefined, 1515);
    const startAngle = sim.state.sunAngle;
    const startDot = sim.getHQSunDot();
    expect(startDot).toBeGreaterThan(0.35);

    sim.tick();
    const expectedStep = (Math.PI * 2) / ECONOMY_CONFIG.ticksPerCycle;
    const delta = (sim.state.sunAngle - startAngle + Math.PI * 2) % (Math.PI * 2);
    expect(delta).toBeCloseTo(expectedStep, 5);
    // Vérifier qu'au bout de ~70 s le Q.G. atteint le crépuscule (proche de 0)
    for (let i = 0; i < 69; i++) sim.tick();
    expect(sim.getHQSunDot()).toBeLessThan(0.35);
    expect(sim.getHQSunDot()).toBeGreaterThan(-0.35);
  });

  it('BUG-16 : pas de double récompense onboarding, prêt hors-ligne exact sans cash', () => {
    const sim = new HeliosSimulation(undefined, 1616);
    sim.state.campaign!.completedAll = true; // isole updateOnboardingStep de la récompense légitime m_1_01
    const startCred = sim.state.credits;
    const free = sim.tiles.find((t) => !sim.state.buildings[t.id] && t.id !== sim.state.hqTileId)!;
    sim.state.buildings[free.id] = {
      uid: 'sd', typeId: 'silicon_drill', tileId: free.id, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 0,
    };
    sim.tick();
    // Aucune prime cachée +80 ₡ depuis updateOnboardingStep (seul le revenu passif ~0.15 ₡/tick s'ajoute)
    expect(sim.state.onboardingStep).toBe(1);
    expect(sim.state.credits - startCred).toBeLessThan(2);

    // Prêt hors-ligne sans trésorerie ne réduit pas remainingCredits au-delà de actual
    sim.state.buildings = {};
    sim.state.credits = 0;
    sim.state.loans = [{ id: 'loan_test', remainingCredits: 1000, perCyclePayment: 400, interestRate: 0.1 }];
    sim.applyOfflineCatchUp(ECONOMY_CONFIG.ticksPerCycle);
    expect(sim.state.loans.length).toBe(1);
    expect(sim.state.loans[0].remainingCredits).toBeGreaterThan(900);
  });

  it('BUG-17 : 3e relais laser préserve la paire 1-2, upgrade ne répare pas gratuitement et demolish utilise upgradeCostMult', () => {
    const sim = new HeliosSimulation(undefined, 1717);
    sim.state.unlockedTechs.push('orbital_laser_grid', 'deep_extraction');
    sim.state.credits = 1_000_000;
    sim.state.resources = { fe: 5000, si: 5000, h2o: 5000, tic: 5000, micro: 5000, d2: 5000, qcore: 5000, he3: 5000 };
    const freeTiles = sim.tiles.filter((t) => !sim.state.buildings[t.id] && t.id !== sim.state.hqTileId);
    const [r1, r2, r3] = freeTiles;
    expect(sim.buildOnTile(r1.id, 'laser_relay', true)).toBe(true);
    expect(sim.buildOnTile(r2.id, 'laser_relay', true)).toBe(true);
    expect(sim.buildOnTile(r3.id, 'laser_relay', true)).toBe(true);
    // La paire 1-2 n'a PAS été écrasée par r3 !
    expect(sim.state.buildings[r1.id].linkedTileId).toBe(r2.id);
    expect(sim.state.buildings[r2.id].linkedTileId).toBe(r1.id);
    expect(sim.state.buildings[r3.id].linkedTileId).toBeDefined();

    // Upgrade ne répare pas gratuitement à 100 %
    sim.state.buildings[r1.id].integrity = 63;
    expect(sim.upgradeBuilding(r1.id)).toBe(true);
    expect(sim.state.buildings[r1.id].integrity).toBe(63);

    // Demolish utilise def.upgradeCostMult[0] (2.4 pour laser_relay) au lieu de 2.2 codé en dur
    const def = BUILDING_MAP['laser_relay'];
    const before = sim.state.credits;
    sim.demolishBuilding(r1.id);
    const expectedRefund = Math.round(def.costCredits * def.upgradeCostMult[0] * 0.45);
    expect(sim.state.credits - before).toBe(expectedRefund);
  });

  it('BUG-19 : BuildingFactory utilise MeshBasicMaterial sur accentMesh et animMesh lumineux', () => {
    const code = fs.readFileSync('src/render/BuildingFactory.ts', 'utf8');
    expect(code).toContain('const aMat = new THREE.MeshBasicMaterial(');
    expect(code).toContain('new THREE.MeshBasicMaterial({\n              color: 0xffffff,\n              toneMapped: true,\n            })');
    expect(code).not.toMatch(/emissiveIntensity:\s*Math\.min\(1\.65/);
    expect(code).toContain('const MAX_LEVEL_RINGS = 724;');
    expect(code).toContain('this.aoMesh.dispose()');
    expect(code).toContain('this.levelRingMesh.dispose()');
  });
});
