import fs from 'node:fs';
import path from 'node:path';
import { ANOMALIES } from '../src/engine/anomaly_engine';
import { getActiveMission } from '../src/engine/campaign_engine';
import { ALL_RESOURCES, BUILDINGS, ECONOMY_CONFIG, TECH_TREE } from '../src/engine/data_registry';
import { getNextDysonStageDef } from '../src/engine/dyson_engine';
import { HeliosSimulation } from '../src/engine/simulation';
import { canUnlockTech, computeModifiers, getBuildingCost } from '../src/engine/tech_engine';
import type { DoctrineId, ResourceId } from '../src/engine/types';

type BotProfile = 'prudent' | 'aggressive' | 'optimal';

interface RunResult {
  profile: BotProfile;
  softlocked: boolean;
  era2Tick: number | null;
  era3Tick: number | null;
  era4Tick: number | null;
  era5Tick: number | null;
  dysonTick: number | null;
  absorptionRatio: number;
  usedBuildings: Set<string>;
  usedResources: Set<ResourceId>;
  finalEra: number;
  finalDyson: number;
  peakMW: number;
  maxGlobalHeat: number;
  blackouts: number;
  buildingsFinal: number;
  activeMission: string | null;
}

const MAX_VIRTUAL_HOURS = 26;
const MAX_TICKS = MAX_VIRTUAL_HOURS * 3600;
const RUNS_PER_PROFILE = Math.max(1, Number(process.env.SIM_RUNS ?? 3));
const DECISION_EVERY_TICKS = 45; // cadence humaine (~1.3 décision/min)

const CORE_TECH_PRIORITY = [
  'passive_heatsinks',
  'cryo_active_cooling',
  'vibratory_drills',
  'plasma_arc_furnaces',
  'helio_trackers',
  'high_density_cells',
  'hv_cabling',
  'smart_load_shed',
  'photovoltaic_lithography',
  'cryo_distillation',
  'pressurized_silos',
  'slag_recycling',
  'deep_geothermal',
  'storm_capacitors',
  'tokamak_confinement',
  'deep_extraction',
  'quantum_synthesis',
  'stratosphere_harvest',
  'advanced_telemetry',
  'optimized_thrusters',
  'maintenance_drones_mk1',
  'ballistic_interception',
  'magnetic_shields',
  'superconducting_lines',
  'orbital_laser_grid',
  'space_elevator_tech',
  'nanoforges',
  'quantum_hyperlogistics',
];

function pickFreeTile(sim: HeliosSimulation, typeId: string): number | null {
  const def = BUILDINGS.find((b) => b.id === typeId);
  if (!def) return null;
  const hqId = sim.state.hqTileId;
  const builtIds = Object.keys(sim.state.buildings).map(Number);
  if (hqId !== undefined && !builtIds.includes(hqId)) builtIds.push(hqId);

  const adjacentFree = new Set<number>();
  for (const bid of builtIds) {
    for (const n of sim.tiles[bid].neighbors) {
      if (!sim.state.buildings[n] && n !== hqId) adjacentFree.add(n);
    }
  }

  let best: number | null = null;
  let bestScore = -9999;

  // Pour les tours cryo, privilégier le voisinage des tuiles les plus chaudes
  const hotTiles =
    typeId === 'cryo_tower'
      ? Object.values(sim.state.buildings).filter((b) => b.localHeat > 55).map((b) => b.tileId)
      : [];

  const pool =
    def.allowedBiomes === 'any' && adjacentFree.size > 0
      ? Array.from(adjacentFree)
      : sim.tiles.filter((t) => !sim.state.buildings[t.id] && t.id !== hqId).map((t) => t.id);

  for (const id of pool) {
    const t = sim.tiles[id];
    if (def.allowedBiomes !== 'any' && !def.allowedBiomes.includes(t.biome)) continue;
    let score = 0;
    if (def.preferredBiomes?.includes(t.biome)) score += 12;
    if (def.allowedBiomes !== 'any') score += 6;
    if (adjacentFree.has(id)) score += 8;
    if (hotTiles.length > 0 && t.neighbors.some((nid) => hotTiles.includes(nid))) {
      score += 24;
    }
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

function tryBuild(sim: HeliosSimulation, typeId: string, usedBuildings: Set<string>): boolean {
  const tid = pickFreeTile(sim, typeId);
  if (tid === null) return false;
  if (sim.buildOnTile(tid, typeId, true)) {
    usedBuildings.add(typeId);
    return true;
  }
  return false;
}

function getResourceReserve(sim: HeliosSimulation, r: ResourceId, profile: BotProfile): number {
  const s = sim.state;
  const baseCap = s.storageCap;
  if (s.era >= 5) {
    const stageDef = getNextDysonStageDef(sim.state);
    if (stageDef?.costResources[r]) return baseCap; // ne jamais vendre une ressource requise pour Dyson
  }
  if (r === 'qcore' || r === 'he3') return baseCap;
  if (r === 'd2') return Math.max(90, Math.round(baseCap * 0.45));
  if (r === 'tic' || r === 'micro') return Math.round(baseCap * (profile === 'aggressive' ? 0.3 : 0.48));
  // fe, si, h2o : conserver une vraie réserve construction
  return Math.round(baseCap * (profile === 'aggressive' ? 0.35 : profile === 'optimal' ? 0.45 : 0.55));
}

function runBotDecision(
  sim: HeliosSimulation,
  profile: BotProfile,
  usedBuildings: Set<string>,
  usedResources: Set<ResourceId>
): void {
  const s = sim.state;
  const p = sim.lastPower;
  const mods = computeModifiers(s);

  for (const r of ALL_RESOURCES) {
    if (s.resources[r] > 0.5) usedResources.add(r);
  }

  // Doctrine à l'Ère 2 (agressif -> heavy_industry, prudent -> cryo_balance, optimal -> orbital_arbitrage)
  if (s.era >= 2 && s.doctrine === 'none') {
    const doc: DoctrineId =
      profile === 'prudent' ? 'cryo_balance' : profile === 'aggressive' ? 'heavy_industry' : 'orbital_arbitrage';
    sim.chooseDoctrine(doc);
  }

  // Choix de mission / dilemmes
  if (s.campaign?.pendingChoiceMissionId) {
    const m = s.campaign.pendingChoiceMissionId;
    if (m === 'm_5_08') sim.resolveMissionChoice('end_beacon');
    else if (m === 'm_1_09') sim.resolveMissionChoice('share_crew');
    else if (m === 'm_3_06') sim.resolveMissionChoice('grant_iris_access');
    else if (m === 'm_4_05') sim.resolveMissionChoice('audit_elena');
  }
  if (s.pendingDilemma) {
    const opts = s.pendingDilemma.choices;
    for (let i = opts.length - 1; i >= 0; i--) {
      if (sim.chooseDilemmaOption(opts[i].id)) break;
    }
  }

  // Anomalies révélées (expéditions autonomes — toutes résolues pour progresser sur BAL-01)
  for (const anom of Object.values(s.anomalies ?? {})) {
    if (anom.revealed && anom.status === 'discovered' && s.credits > 300) {
      sim.launchAnomalyDrone(anom.id);
    } else if (anom.status === 'awaiting_choice') {
      const def = ANOMALIES.find((a) => a.id === anom.id);
      if (def && def.choices.length > 0) {
        sim.resolveAnomaly(def.id, def.choices[0].id);
      }
    }
  }

  // Objectifs directs de la mission active (BAL-01 : respect réel de la campagne)
  const activeMission = getActiveMission(s);
  if (activeMission) {
    for (const obj of activeMission.objectives) {
      if (obj.kind === 'tech_unlock' && obj.techId && !s.unlockedTechs.includes(obj.techId)) {
        if (canUnlockTech(s, obj.techId).ok) sim.unlockTechnology(obj.techId);
      } else if (obj.kind === 'sell_count' && (s.salesCount ?? 0) < obj.target && s.resources.fe >= 15) {
        sim.sell('fe', 15);
      } else if (obj.kind === 'building_level') {
        const upList = Object.values(s.buildings).filter((b) => b.level < 2);
        if (upList.length > 0) sim.upgradeBuilding(upList[0].tileId);
      } else if (obj.kind === 'build_count' && obj.buildingId) {
        const cur = Object.values(s.buildings).filter((b) => b.typeId === obj.buildingId).length;
        if (cur < obj.target) tryBuild(sim, obj.buildingId, usedBuildings);
      } else if (obj.kind === 'storage_MWh' && p.maxStorageMWh < obj.target) {
        tryBuild(sim, 'battery_ls', usedBuildings);
      }
    }
  }

  // Contrats orbitaux (le prudent privilégie Aegis / sécurité)
  for (const c of [...s.activeContracts]) {
    sim.deliverOffer(c.id);
  }
  const maxContracts = profile === 'optimal' ? 3 : 2;
  if (s.activeContracts.length < maxContracts && s.availableContracts.length > 0) {
    const sorted = s.availableContracts.slice().sort((a, b) => {
      if (profile === 'prudent') return (a.faction === 'aegis' ? -1 : 1) - (b.faction === 'aegis' ? -1 : 1);
      return b.rewardCredits - a.rewardCredits;
    });
    sim.acceptOffer(sorted[0].id);
  }

  // Technologies (priorisation cœur industriel + fallback tri coût Ω)
  const techOrder = [
    ...CORE_TECH_PRIORITY.map((id) => TECH_TREE.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => Boolean(t)),
    ...TECH_TREE.slice().sort((a, b) => a.costScience - b.costScience),
  ];
  for (const node of techOrder) {
    if (canUnlockTech(s, node.id).ok) {
      if (profile === 'prudent' && s.credits < node.costCredits * 1.25) continue;
      sim.unlockTechnology(node.id);
      break;
    }
  }

  // Auto-réparation selon profil
  const repairThreshold = profile === 'prudent' ? 78 : profile === 'optimal' ? 62 : 45;
  for (const b of Object.values(s.buildings)) {
    if (b.integrity < repairThreshold) {
      sim.repairBuilding(b.tileId);
    }
  }

  // Vente raisonnée des surplus (préserve les matériaux de construction & Dyson, évite le blocage cash en Ère 1)
  for (const r of ALL_RESOURCES) {
    let reserve = getResourceReserve(sim, r, profile);
    if (s.era === 1 && s.credits < 260 && (r === 'fe' || r === 'si' || r === 'h2o')) {
      reserve = 40;
    }
    const excess = s.resources[r] - reserve;
    if (excess >= 35) {
      const entry = s.market[r];
      // L'optimal évite de vendre au creux s'il a déjà de la trésorerie
      if (profile === 'optimal' && s.credits > 600 && entry.price < entry.equilibrium * 0.85) continue;
      sim.sell(r, Math.floor(excess));
    }
  }

  // Dépôt incrémental Dyson (Ère 5) — évite tout blocage storageCap
  if (s.era >= 5 && s.dysonStage < 5) {
    sim.depositDyson();
    sim.advanceDyson();
  }

  // Comptage
  const bList = Object.values(s.buildings);
  const count = (id: string) => bList.filter((b) => b.typeId === id).length;
  const maxLocalHeat = bList.reduce((m, b) => Math.max(m, b.localHeat), 0);

  // 0. Sécurité de base Ère 1 : garantir extraction Fe & Si avant d'épuiser le Silicium en panneaux solaires !
  if (count('regolith_extractor') < 2 && tryBuild(sim, 'regolith_extractor', usedBuildings)) return;
  if (count('silicon_drill') < 2 && tryBuild(sim, 'silicon_drill', usedBuildings)) return;

  // 1. Refroidissement réactif : local > 65 °C OU global > seuil profil (BUG-18)
  const globalHeatTrigger = profile === 'prudent' ? 38 : profile === 'optimal' ? 45 : 55;
  if ((maxLocalHeat > 65 || s.globalHeat > globalHeatTrigger) && count('cryo_tower') < 28) {
    if (tryBuild(sim, 'cryo_tower', usedBuildings)) return;
  }

  // 1b. Réponse active aux blackouts : priorité immédiate aux batteries / carburant D₂
  if (s.stats.blackoutsCount > 0 && count('battery_ls') < Math.min(20, 4 + s.era * 3)) {
    if (tryBuild(sim, 'battery_ls', usedBuildings)) return;
  }

  // 2. Puissance & batteries dynamiques selon l'Ère, le surplus, la cible de transition d'Ère et Dyson
  const dysonDef = s.era >= 5 ? getNextDysonStageDef(s) : null;
  const nextEraDef = s.era < 5 ? ECONOMY_CONFIG.eras[s.era] : undefined;
  const reqEraMW = nextEraDef?.reqProdMW ?? 0;
  const targetSurplus =
    dysonDef ? dysonDef.minSurplusMW + 80 : profile === 'prudent' ? 60 : profile === 'optimal' ? 40 : 25;
  const surplus = p.totalProductionMW - p.totalDemandMW;

  if (surplus < targetSurplus || (reqEraMW > 0 && p.totalProductionMW < reqEraMW)) {
    const tryTokamak =
      count('tokamak_fusion') < (s.era >= 4 ? 14 : 6) &&
      s.resources.d2 >= 18 &&
      count('deuterium_refinery') >= 1;
    if (tryTokamak && tryBuild(sim, 'tokamak_fusion', usedBuildings)) return;
    if (count('geothermal_plant') < 8 && tryBuild(sim, 'geothermal_plant', usedBuildings)) return;
    if (tryBuild(sim, 'solar_panel', usedBuildings)) return;
  }

  const desiredBats = profile === 'prudent' ? Math.min(18, 3 + s.era * 3) : profile === 'optimal' ? Math.min(12, 2 + s.era * 2) : Math.min(10, 2 + s.era * 2);
  if (count('battery_ls') < desiredBats && tryBuild(sim, 'battery_ls', usedBuildings)) return;

  // 3. Objectifs dynamiques non plafonnés à 30 bâtiments (dimensionnés sur les besoins réels)
  const eraScale = s.era;
  const dynamicPlan: Array<[string, number]> = [
    ['regolith_extractor', Math.min(14, 2 + eraScale * 2)],
    ['silicon_drill', Math.min(12, 2 + eraScale * 2)],
    ['telemetry_lab', Math.min(10, 1 + eraScale * 2)],
    ['cryo_collector', Math.min(10, 1 + Math.floor(eraScale * 1.6))],
    ['alloy_foundry', Math.min(10, profile === 'aggressive' ? 2 + eraScale * 2 : 1 + eraScale)],
    ['micro_fab', Math.min(9, profile === 'aggressive' ? 1 + eraScale * 2 : eraScale)],
    ['deuterium_refinery', Math.min(10, 1 + Math.max(0, eraScale - 1) * 2)],
    ['hv_pylon', Math.min(6, 1 + eraScale)],
    ['launch_pad', Math.min(3, s.era >= 2 ? 2 : 0)],
    ['storm_condenser', Math.min(4, s.era >= 2 ? 2 : 0)],
    ['drone_hub', Math.min(4, s.era >= 2 ? 2 : 0)],
    ['laser_defense', Math.min(3, s.era >= 2 ? 1 : 0)],
    ['magnetic_shield', Math.min(2, s.era >= 3 ? 1 : 0)],
    ['quantum_factory', Math.min(10, s.era >= 3 ? 2 + (s.era - 3) * 3 : 0)],
    ['stratosphere_harvester', Math.min(8, s.era >= 3 ? 2 + (s.era - 3) * 2 : 0)],
    ['laser_relay', Math.min(4, s.era >= 4 ? 2 : 0)],
    ['space_elevator', 1],
  ];

  for (const [id, targetCount] of dynamicPlan) {
    if (count(id) >= targetCount) continue;
    const def = BUILDINGS.find((b) => b.id === id);
    if (!def) continue;
    const cost = getBuildingCost(s, def, mods);
    const cashGate = profile === 'prudent' ? cost.credits * 1.2 : cost.credits;
    if (s.credits >= cashGate) {
      if (tryBuild(sim, id, usedBuildings)) return;
    }
  }

  // 4. Améliorations des bâtiments (priorité production & extraction)
  if (s.era >= 2 && s.credits > (profile === 'aggressive' ? 600 : 1200)) {
    const priorityUp = bList
      .filter((b) => b.level < (s.era >= 3 ? 3 : 2))
      .sort((a, b) => a.level - b.level);
    for (const b of priorityUp) {
      if (sim.upgradeBuilding(b.tileId)) return;
    }
  }
}

function simulateRun(profile: BotProfile, seed: number): RunResult {
  const sim = new HeliosSimulation(undefined, seed, 'standard', 'balanced', 0);
  const usedBuildings = new Set<string>(Object.values(sim.state.buildings).map((b) => b.typeId));
  const usedResources = new Set<ResourceId>();

  let era2Tick: number | null = null;
  let era3Tick: number | null = null;
  let era4Tick: number | null = null;
  let era5Tick: number | null = null;
  let dysonTick: number | null = null;
  let preEra5Absorption = 0;
  let maxGlobalHeat = 0;
  let peakMW = 0;

  // SIMULATION 100 % RÉELLE : appel à sim.tick() à chaque seconde virtuelle (zéro saut !).
  for (let t = 0; t < MAX_TICKS; t++) {
    const out = sim.tick();
    maxGlobalHeat = Math.max(maxGlobalHeat, sim.state.globalHeat);
    peakMW = Math.max(peakMW, out.power.totalProductionMW);

    if (t % DECISION_EVERY_TICKS === 0) {
      runBotDecision(sim, profile, usedBuildings, usedResources);
    }

    if (era2Tick === null && sim.state.era >= 2) era2Tick = sim.state.tick;
    if (era3Tick === null && sim.state.era >= 3) era3Tick = sim.state.tick;
    if (era4Tick === null && sim.state.era >= 4) era4Tick = sim.state.tick;
    if (era5Tick === null && sim.state.era >= 5) {
      era5Tick = sim.state.tick;
      preEra5Absorption =
        sim.state.stats.totalCreditsSpent / Math.max(1, sim.state.stats.totalCreditsEarned);
    }
    if (dysonTick === null && sim.state.dysonStage >= 5) {
      dysonTick = sim.state.tick;
      break;
    }
  }

  const absorption =
    preEra5Absorption > 0
      ? preEra5Absorption
      : sim.state.stats.totalCreditsSpent / Math.max(1, sim.state.stats.totalCreditsEarned);

  return {
    profile,
    softlocked: sim.state.era === 1 && sim.state.credits < 50 && Object.keys(sim.state.buildings).length === 0,
    era2Tick,
    era3Tick,
    era4Tick,
    era5Tick,
    dysonTick,
    absorptionRatio: absorption,
    usedBuildings,
    usedResources,
    finalEra: sim.state.era,
    finalDyson: sim.state.dysonStage,
    peakMW: Math.round(peakMW),
    maxGlobalHeat: Math.round(maxGlobalHeat),
    blackouts: sim.state.stats.blackoutsCount,
    buildingsFinal: Object.keys(sim.state.buildings).length,
    activeMission: sim.state.campaign?.activeMissionId ?? null,
  };
}

function statsLabel(vals: Array<number | null>, unit: 'min' | 'h'): string {
  const f = vals.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (f.length === 0) return 'N/A';
  const div = unit === 'min' ? 60 : 3600;
  const dec = unit === 'min' ? 1 : 2;
  const p = (q: number) => (f[Math.min(f.length - 1, Math.floor(q * (f.length - 1)))] / div).toFixed(dec);
  return `${p(0.5)} ${unit} (P10: ${p(0.1)} / P90: ${p(0.9)})`;
}

const t0 = Date.now();
const profiles: BotProfile[] = ['prudent', 'aggressive', 'optimal'];
const allResults: RunResult[] = [];
const globalBuildings = new Set<string>();
const globalResources = new Set<ResourceId>();

for (const profile of profiles) {
  const tp = Date.now();
  for (let i = 0; i < RUNS_PER_PROFILE; i++) {
    const res = simulateRun(profile, 1000 + i * 37 + profiles.indexOf(profile) * 9999);
    allResults.push(res);
    res.usedBuildings.forEach((b) => globalBuildings.add(b));
    res.usedResources.forEach((r) => globalResources.add(r));
    console.log(
      `[${profile}] #${i + 1}/${RUNS_PER_PROFILE} era=${res.finalEra} dyson=${res.finalDyson} m=${res.activeMission ?? 'DONE'} MW=${res.peakMW} heat=${res.maxGlobalHeat}% bo=${res.blackouts} blds=${res.buildingsFinal}`
    );
  }
  console.log(`[${profile}] done in ${((Date.now() - tp) / 1000).toFixed(2)}s`);
}

const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
const softlocks = allResults.filter((r) => r.softlocked).length;
const era2Vals = allResults.map((r) => r.era2Tick).filter((v): v is number => v !== null).sort((a, b) => a - b);
const era4Vals = allResults.map((r) => r.era4Tick).filter((v): v is number => v !== null).sort((a, b) => a - b);
const dysonVals = allResults.map((r) => r.dysonTick).filter((v): v is number => v !== null).sort((a, b) => a - b);
const median = (arr: number[]) => (arr.length === 0 ? null : arr[Math.floor((arr.length - 1) * 0.5)]);

const medEra2Min = median(era2Vals) !== null ? median(era2Vals)! / 60 : null;
const medEra4H = median(era4Vals) !== null ? median(era4Vals)! / 3600 : null;
const medDysonH = median(dysonVals) !== null ? median(dysonVals)! / 3600 : null;
const avgAbsorption = allResults.reduce((s, r) => s + r.absorptionRatio, 0) / allResults.length;

const statusOf = (ok: boolean, hasData = true) => (!hasData ? 'FAIL' : ok ? 'PASS' : 'OUT_OF_RANGE');
const inv1 = softlocks === 0;
const inv2 = medEra2Min !== null && medEra2Min >= 20 && medEra2Min <= 55;
const inv3 = medEra4H !== null && medEra4H >= 2.0 && medEra4H <= 9.0;
const inv4 = medDysonH !== null && medDysonH >= 5.0 && medDysonH <= 26.0;
const inv5 = avgAbsorption >= 0.65 && avgAbsorption <= 0.85;
const inv6 = globalBuildings.size === 22 && globalResources.size === 8;

const report = `# BALANCE_REPORT.md — Audit Monte-Carlo Haute Fidélité (v5.0)

Exécuté en **simulation 100 % réelle** (\`sim.tick()\` seconde par seconde, campagne **Le Protocole Silence** \`BAL-01..03\` active, zéro raccourci/projection) sur **${allResults.length} runs complets** (${RUNS_PER_PROFILE} Prudent / ${RUNS_PER_PROFILE} Agressif / ${RUNS_PER_PROFILE} Optimal, horizon ${MAX_VIRTUAL_HOURS} h virtuelles, cadence IA ${DECISION_EVERY_TICKS} s) en **${elapsedSec} s**.

## Synthèse par Profil IA (Médiane + P10 / P90)

| Profil | Ère 2 | Ère 3 | Ère 4 | Ère 5 | Dyson | Absorption | Chaleur max | Atteint Dyson |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${profiles
  .map((p) => {
    const sub = allResults.filter((r) => r.profile === p);
    const abs = ((sub.reduce((s, r) => s + r.absorptionRatio, 0) / sub.length) * 100).toFixed(1);
    const maxH = Math.max(...sub.map((r) => r.maxGlobalHeat));
    const dysonDone = sub.filter((r) => r.dysonTick !== null).length;
    return `| ${p} | ${statsLabel(sub.map((r) => r.era2Tick), 'min')} | ${statsLabel(sub.map((r) => r.era3Tick), 'h')} | ${statsLabel(sub.map((r) => r.era4Tick), 'h')} | ${statsLabel(sub.map((r) => r.era5Tick), 'h')} | ${statsLabel(sub.map((r) => r.dysonTick), 'h')} | ${abs} % | ${maxH} % | ${dysonDone}/${sub.length} |`;
  })
  .join('\n')}

## Vérification Honnête des 6 Invariants

1. **Softlock / faillite irréversible = 0 %** : ${softlocks}/${allResults.length} → **${inv1 ? 'PASS' : 'FAIL'}**
2. **Ère 2 atteinte (20–55 min)** : ${medEra2Min !== null ? `${medEra2Min.toFixed(1)} min` : 'N/A'} → **${statusOf(inv2, medEra2Min !== null)}**
3. **Ère 4 atteinte (2–9 h)** : ${medEra4H !== null ? `${medEra4H.toFixed(2)} h` : 'N/A'} → **${statusOf(inv3, medEra4H !== null)}**
4. **Anneau de Dyson (5–26 h)** : ${medDysonH !== null ? `${medDysonH.toFixed(2)} h` : 'N/A'} (${dysonVals.length}/${allResults.length} runs) → **${statusOf(inv4, dysonVals.length > 0)}**
5. **Absorption des revenus (65–85 %)** : ${(avgAbsorption * 100).toFixed(1)} % → **${statusOf(inv5)}**
6. **Couverture 22 bâtiments / 8 ressources** : ${globalBuildings.size}/22 bâtiments, ${globalResources.size}/8 ressources → **${statusOf(inv6)}**

## Couverture Détaillée
- Bâtiments non utilisés : ${BUILDINGS.filter((b) => !globalBuildings.has(b.id)).map((b) => b.id).join(', ') || 'Aucun (22/22 utilisés)'}
- Ressources non utilisées : ${ALL_RESOURCES.filter((r) => !globalResources.has(r)).join(', ') || 'Aucune (8/8 utilisées)'}
- Cycles \`ticksPerCycle\` = ${ECONOMY_CONFIG.ticksPerCycle} s
`;

fs.mkdirSync(path.resolve('docs'), { recursive: true });
fs.writeFileSync(path.resolve('docs/BALANCE_REPORT.md'), report);
console.log(report);

if (!inv1) {
  console.error('ECHEC CRITIQUE : softlock détecté !');
  process.exitCode = 1;
}
