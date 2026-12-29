import { BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { getRelicModifiers } from './relic_engine';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, PriorityTier, TileData } from './types';

export interface PowerSolverRuntime {
  brownoutTimerSec: number;
  blackoutRemainingSec: number;
}

export function getSunDirection(sunAngle: number, modifier: GameState['planetModifier']): [number, number, number] {
  const angle = modifier === 'tidally_locked' ? 0.35 : sunAngle;
  // Inclinaison axiale légère pour illuminer les deux hémisphères au fil du cycle
  const tilt = 0.24;
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  const y = Math.sin(angle) * tilt + 0.14;
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/**
 * Solveur électrique exact Dijkstra multi-sources par composante connexe :
 * - Poids d'arête w(u,v) = -ln(1 - lambda_edge)
 * - Rendement exact eta(v) = exp(-dist[v])
 * - Relais Laser Orbital : arête virtuelle sans perte (lambda = 0)
 * - Batteries (rendement 85 %, 96 % avec tech)
 * - Délestage par PriorityTier si Délestage Intelligent débloqué
 */
export function solvePowerGrid(
  state: GameState,
  tiles: TileData[],
  mods: TechModifiers,
  runtime: PowerSolverRuntime,
  eventSolarMult: number,
  eventStormBonusMW: number,
  dissipatedHeatTotal: number,
  mutateBatteries = true
): PowerGridSnapshot {
  const n = tiles.length;
  const tilePowerRatio = new Float32Array(n);
  const tileTransmissionEff = new Float32Array(n);
  const activeLinks: PowerGridSnapshot['activeLinks'] = [];
  const sunDir = getSunDirection(state.sunAngle, state.planetModifier);
  const planetMod = ECONOMY_CONFIG.prestige.modifiers[state.planetModifier];
  const relicMods = getRelicModifiers(state);
  const eclipseActive = (state.eclipseRemainingTicks ?? 0) > 0;
  const eclipseSolarMult = eclipseActive ? Math.min(1, 0.1 + relicMods.eclipseSolarBonus) : 1;
  const eqLoopLossMult = state.equatorialLoopFormed ? 0.75 : 1;

  const baseLambda =
    (mods.superconductors
      ? ECONOMY_CONFIG.powerGrid.superconductorLoss
      : mods.htCabling
        ? ECONOMY_CONFIG.powerGrid.htCableLoss
        : ECONOMY_CONFIG.powerGrid.baseEdgeLoss) *
    relicMods.lineLossMult *
    eqLoopLossMult;

  // 1. Calcul de la production brute et de la demande par tuile bâtie
  const prodMW = new Float32Array(n);
  const demandMW = new Float32Array(n);
  const tierArr = new Uint8Array(n);
  const builtIds: number[] = [];

  let totalBatteryCap = 0;
  let totalStored = 0;
  let maxChargeMW = 0;
  let maxDischargeMW = 0;
  const batteryTiles: number[] = [];

  // Noyau de Commandement (Q.G.) : ancre énergétique indestructible (15 MW + 10 MWh secours)
  const hqTid = state.hqTileId !== undefined && state.hqTileId >= 0 && state.hqTileId < n ? state.hqTileId : -1;
  if (hqTid >= 0) {
    builtIds.push(hqTid);
    tierArr[hqTid] = 1;
    prodMW[hqTid] = 15;
    totalBatteryCap += 10;
    totalStored += Math.min(10, state.hqStoredMWh ?? 7);
    maxChargeMW += 8;
    maxDischargeMW += 10;
  }

  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (!def) continue;
    const tid = b.tileId;
    const tile = tiles[tid];
    if (!tile) continue;
    builtIds.push(tid);
    tierArr[tid] = def.priorityTier;

    if (!b.enabled || b.integrity <= 0 || b.buildProgress < 1) continue;

    const lvlOut = def.levelOutputMult[b.level - 1];
    const lvlPow = def.levelPowerMult[b.level - 1];
    const integMult = b.integrity < ECONOMY_CONFIG.maintenance.lowIntegrityThreshold
      ? ECONOMY_CONFIG.maintenance.lowIntegrityEffMult
      : 1;
    const heatMult = b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp
      ? ECONOMY_CONFIG.thermal.overheatEffMult
      : 1;
    const biomeBonus =
      def.preferredBiomes?.includes(tile.biome) && def.preferredBiomeBonus
        ? def.preferredBiomeBonus
        : 1;

    // Production
    let p = 0;
    if (def.powerType === 'solar') {
      const sunDot =
        tile.normal[0] * sunDir[0] + tile.normal[1] * sunDir[1] + tile.normal[2] * sunDir[2];
      const insolation = sunDot > 0 ? Math.pow(sunDot, ECONOMY_CONFIG.powerGrid.solarExponent) : 0;
      p =
        def.powerProdMW *
        lvlOut *
        mods.solarProdMult *
        mods.energyProdBonus *
        planetMod.solarMult *
        biomeBonus *
        insolation *
        eventSolarMult *
        eclipseSolarMult *
        relicMods.solarMult *
        integMult *
        heatMult;
    } else if (def.powerType === 'geothermal') {
      p =
        def.powerProdMW *
        lvlOut *
        mods.fusionGeoMult *
        mods.energyProdBonus *
        biomeBonus *
        integMult *
        heatMult;
    } else if (def.powerType === 'fusion') {
      const reqD2 = (def.inputs?.d2 ?? 0) * lvlPow;
      const hasFuel = state.resources.d2 >= reqD2;
      if (hasFuel) {
        p =
          def.powerProdMW *
          lvlOut *
          mods.fusionGeoMult *
          mods.energyProdBonus *
          biomeBonus *
          integMult *
          heatMult;
      }
    } else if (def.powerType === 'storm') {
      p =
        (def.powerProdMW + eventStormBonusMW * biomeBonus) *
        lvlOut *
        mods.energyProdBonus *
        integMult;
    }
    prodMW[tid] = p;

    // Demande
    demandMW[tid] = def.powerDemandMW * lvlPow * mods.powerDemandMult;

    // Stockage batterie
    if (def.storageMWh && def.storageMWh > 0) {
      const cap = def.storageMWh * lvlOut * mods.batteryCapMult * relicMods.batteryNightMult;
      totalBatteryCap += cap;
      totalStored += Math.min(cap, b.storedMWh ?? 0);
      maxChargeMW += (def.chargeRateMW ?? 20) * lvlOut * mods.batteryRateMult;
      maxDischargeMW += (def.dischargeRateMW ?? 20) * lvlOut * mods.batteryRateMult;
      batteryTiles.push(tid);
    }
  }

  // Bonus de cogénération (tech 26) : répartit la puissance cogénérée sur les producteurs/refroidisseurs
  let cogenMW = 0;
  if (mods.cogeneration && dissipatedHeatTotal > 0) {
    cogenMW = dissipatedHeatTotal * ECONOMY_CONFIG.powerGrid.cogenHeatToMWFactor;
  }

  // 2. Graphe d'adjacence (filaire entre tuiles bâties voisines + relais laser)
  const adj = new Map<number, Array<{ to: number; lambda: number; isLaser: boolean }>>();
  for (const tid of builtIds) adj.set(tid, []);

  for (const tid of builtIds) {
    const b = state.buildings[tid];
    const def = b ? BUILDING_MAP[b.typeId] : undefined;
    for (const nid of tiles[tid].neighbors) {
      if (state.buildings[nid] || nid === hqTid) {
        const nb = state.buildings[nid];
        const ndef = nb ? BUILDING_MAP[nb.typeId] : undefined;
        const edgeLambda = Math.min(
          baseLambda,
          def?.transmissionLossOverride ?? baseLambda,
          ndef?.transmissionLossOverride ?? baseLambda
        );
        adj.get(tid)!.push({ to: nid, lambda: edgeLambda, isLaser: false });
      }
    }
    if (b && def?.isLaserRelay && b.enabled && b.integrity > 0 && b.linkedTileId !== undefined && (state.buildings[b.linkedTileId] || b.linkedTileId === hqTid)) {
      const target = b.linkedTileId;
      adj.get(tid)!.push({ to: target, lambda: 0, isLaser: true });
      adj.get(target)!.push({ to: tid, lambda: 0, isLaser: true });
    }
  }

  // 3. Dijkstra multi-sources sur l'ensemble des tuiles bâties
  const dist = new Float64Array(n);
  dist.fill(Infinity);
  const visited = new Uint8Array(n);
  const queue: number[] = [];

  for (const tid of builtIds) {
    if (prodMW[tid] > 0.01) {
      dist[tid] = 0;
      queue.push(tid);
    }
  }

  // Sélection min linéaire (<= 362 tuiles → < 0.05 ms, zéro allocation heap)
  while (queue.length > 0) {
    let bestIdx = 0;
    let bestDist = dist[queue[0]];
    for (let i = 1; i < queue.length; i++) {
      const d = dist[queue[i]];
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const u = queue[bestIdx];
    queue[bestIdx] = queue[queue.length - 1];
    queue.pop();
    if (visited[u]) continue;
    visited[u] = 1;

    const edges = adj.get(u);
    if (!edges) continue;
    for (const e of edges) {
      const w = e.lambda <= 0 ? 0 : -Math.log(Math.max(1e-5, 1 - e.lambda));
      const nd = dist[u] + w;
      if (nd < dist[e.to]) {
        dist[e.to] = nd;
        queue.push(e.to);
      }
    }
  }

  // Rendement exact et bilan brut global
  let totalProductionMW = cogenMW;
  let totalDemandMW = 0;
  let totalGrossDemandMW = 0;

  for (const tid of builtIds) {
    totalProductionMW += prodMW[tid];
    const eff = Number.isFinite(dist[tid]) ? Math.exp(-dist[tid]) : 0;
    tileTransmissionEff[tid] = eff;
    totalDemandMW += demandMW[tid];
    if (demandMW[tid] > 0 && eff > 0) {
      totalGrossDemandMW += demandMW[tid] / eff;
    } else if (demandMW[tid] > 0) {
      // Tuile isolée sans source dans sa composante
      totalGrossDemandMW += demandMW[tid];
    }
  }

  const totalLossMW = Math.max(0, totalGrossDemandMW - totalDemandMW);

  // 4. Gestion blackout actif
  if (runtime.blackoutRemainingSec > 0) {
    if (mutateBatteries) {
      runtime.blackoutRemainingSec = Math.max(0, runtime.blackoutRemainingSec - 1);
    }
    // Recharge minimale de secours pendant le blackout
    const charge = Math.min(maxChargeMW, totalProductionMW) * (mods.batteryTechEff ? ECONOMY_CONFIG.powerGrid.batteryTechChargeEff : ECONOMY_CONFIG.powerGrid.batteryBaseChargeEff);
    if (mutateBatteries && totalBatteryCap > 0 && charge > 0) {
      totalStored = Math.min(totalBatteryCap, totalStored + charge / 3600 * 60);
      distributeBatteryStorage(state, batteryTiles, totalStored, totalBatteryCap, mods, hqTid >= 0);
    }
    return {
      totalProductionMW,
      totalDemandMW,
      totalLossMW,
      storedMWh: totalStored,
      maxStorageMWh: totalBatteryCap,
      netFlowMW: totalProductionMW - totalGrossDemandMW,
      globalEfficiency: 0,
      brownoutTimerSec: runtime.brownoutTimerSec,
      blackoutRemainingSec: runtime.blackoutRemainingSec,
      tilePowerRatio,
      tileTransmissionEff,
      activeLinks,
    };
  }

  // 5. Batteries : excédent -> charge, déficit -> décharge (unité de tick = 1 s équiv. 1/60 d'heure virtuelle pour équilibrer l'autonomie nocturne)
  const chargeEff = mods.batteryTechEff
    ? ECONOMY_CONFIG.powerGrid.batteryTechChargeEff
    : ECONOMY_CONFIG.powerGrid.batteryBaseChargeEff;
  const tickHourScale = 1 / 30; // 1 MWh stocké couvre 30 ticks à 1 MW

  let availableMW = totalProductionMW;
  const netBeforeBattery = totalProductionMW - totalGrossDemandMW;

  if (netBeforeBattery > 0 && totalBatteryCap > totalStored) {
    const canChargeMW = Math.min(netBeforeBattery, maxChargeMW);
    const addedMWh = canChargeMW * tickHourScale * chargeEff;
    const actualAdded = Math.min(totalBatteryCap - totalStored, addedMWh);
    totalStored += actualAdded;
    availableMW = totalProductionMW;
  } else if (netBeforeBattery < 0 && totalStored > 0) {
    const deficitMW = -netBeforeBattery;
    const maxFromStoredMW = totalStored / tickHourScale;
    const dischargedMW = Math.min(deficitMW, maxDischargeMW, maxFromStoredMW);
    totalStored = Math.max(0, totalStored - dischargedMW * tickHourScale);
    availableMW += dischargedMW;
  }

  if (mutateBatteries && (batteryTiles.length > 0 || hqTid >= 0)) {
    distributeBatteryStorage(state, batteryTiles, totalStored, totalBatteryCap, mods, hqTid >= 0);
  }

  // 6. Allocation finale (Délestage intelligent par PriorityTier ou uniforme)
  let globalEfficiency = 1;
  if (totalGrossDemandMW > 0) {
    globalEfficiency = Math.min(1, availableMW / totalGrossDemandMW);
  }

  if (mods.smartLoadShed && availableMW < totalGrossDemandMW) {
    let remaining = availableMW;
    for (const tier of [1, 2, 3] as PriorityTier[]) {
      let tierGross = 0;
      for (const tid of builtIds) {
        if (tierArr[tid] === tier && demandMW[tid] > 0 && tileTransmissionEff[tid] > 0) {
          tierGross += demandMW[tid] / tileTransmissionEff[tid];
        }
      }
      const tierRatio = tierGross <= 0 ? 1 : Math.min(1, remaining / tierGross);
      for (const tid of builtIds) {
        if (tierArr[tid] === tier) {
          if (demandMW[tid] <= 0) {
            tilePowerRatio[tid] = prodMW[tid] > 0 ? 1 : tileTransmissionEff[tid] > 0 ? 1 : 0;
          } else {
            tilePowerRatio[tid] = tileTransmissionEff[tid] > 0 ? tierRatio : 0;
          }
        }
      }
      remaining = Math.max(0, remaining - tierGross);
    }
  } else {
    for (const tid of builtIds) {
      if (demandMW[tid] <= 0) {
        tilePowerRatio[tid] = prodMW[tid] > 0 || tileTransmissionEff[tid] > 0 ? 1 : 0;
      } else {
        tilePowerRatio[tid] = tileTransmissionEff[tid] > 0 ? globalEfficiency : 0;
      }
    }
  }

  // 7. Détection brownout / blackout
  if (mutateBatteries) {
    if (totalDemandMW > 0 && globalEfficiency < ECONOMY_CONFIG.powerGrid.brownoutRatioThreshold) {
      runtime.brownoutTimerSec++;
      if (runtime.brownoutTimerSec >= ECONOMY_CONFIG.powerGrid.brownoutTriggerTicks) {
        runtime.brownoutTimerSec = 0;
        runtime.blackoutRemainingSec = ECONOMY_CONFIG.powerGrid.blackoutDurationTicks;
        state.stats.blackoutsCount++;
        for (const b of Object.values(state.buildings)) {
          b.integrity = Math.max(0, b.integrity - ECONOMY_CONFIG.powerGrid.blackoutWearPenalty);
        }
      }
    } else {
      runtime.brownoutTimerSec = Math.max(0, runtime.brownoutTimerSec - 1);
    }
  }

  // 8. Liens actifs ORIENTÉS selon le gradient exact de Dijkstra (source -> consommateur / batterie en charge)
  const isBatteryCharging = netBeforeBattery > 0.5 && totalBatteryCap > totalStored;
  const isBatteryDischarging = netBeforeBattery < -0.5 && totalStored > 0;
  const seenEdge = new Set<number>();
  for (const tid of builtIds) {
    const edges = adj.get(tid);
    if (!edges) continue;
    for (const e of edges) {
      const a = Math.min(tid, e.to);
      const b = Math.max(tid, e.to);
      const key = a * 1000 + b;
      if (seenEdge.has(key)) continue;
      seenEdge.add(key);

      // Orienter strictly from lower Dijkstra distance (closer to power source) to higher distance (load)
      let from = tid;
      let to = e.to;
      const dA = dist[tid];
      const dB = dist[e.to];
      const bFrom = state.buildings[tid];
      const bTo = state.buildings[e.to];
      const isFromBat = Boolean(bFrom && BUILDING_MAP[bFrom.typeId]?.storageMWh);
      const isToBat = Boolean(bTo && BUILDING_MAP[bTo.typeId]?.storageMWh);

      if (isBatteryDischarging && isToBat && !isFromBat) {
        // La batterie en décharge alimente le réseau
        from = e.to;
        to = tid;
      } else if (isBatteryCharging && isFromBat && !isToBat && prodMW[tid] <= 0.01) {
        // Le réseau recharge la batterie
        from = e.to;
        to = tid;
      } else if (Number.isFinite(dB) && (!Number.isFinite(dA) || dB < dA - 1e-6)) {
        from = e.to;
        to = tid;
      } else if (Math.abs(dA - dB) < 1e-6 && prodMW[e.to] > prodMW[tid]) {
        from = e.to;
        to = tid;
      }

      const flowKind: PowerGridSnapshot['activeLinks'][number]['flowKind'] = e.isLaser
        ? 'laser'
        : isBatteryDischarging && (BUILDING_MAP[state.buildings[from]?.typeId ?? '']?.storageMWh)
          ? 'discharge'
          : isBatteryCharging && (BUILDING_MAP[state.buildings[to]?.typeId ?? '']?.storageMWh)
            ? 'charge'
            : 'prod';

      const loadRatio = Math.min(1, Math.max(0.15, (tilePowerRatio[from] + tilePowerRatio[to]) * 0.5));
      activeLinks.push({ from, to, loadRatio, isLaser: e.isLaser, flowKind });
    }
  }

  return {
    totalProductionMW,
    totalDemandMW,
    totalLossMW,
    storedMWh: totalStored,
    maxStorageMWh: totalBatteryCap,
    netFlowMW: netBeforeBattery,
    globalEfficiency,
    brownoutTimerSec: runtime.brownoutTimerSec,
    blackoutRemainingSec: runtime.blackoutRemainingSec,
    tilePowerRatio,
    tileTransmissionEff,
    activeLinks,
  };
}

function distributeBatteryStorage(
  state: GameState,
  batteryTiles: number[],
  totalStored: number,
  totalCap: number,
  mods: TechModifiers,
  hasHq = false
): void {
  if (totalCap <= 0) return;
  const ratio = Math.max(0, Math.min(1, totalStored / totalCap));
  if (hasHq) {
    state.hqStoredMWh = 10 * ratio;
  }
  for (const tid of batteryTiles) {
    const b = state.buildings[tid];
    const def = BUILDING_MAP[b.typeId];
    if (!def?.storageMWh) continue;
    const cap = def.storageMWh * def.levelOutputMult[b.level - 1] * mods.batteryCapMult;
    b.storedMWh = cap * ratio;
  }
}

export function isTileConnectedToPower(snapshot: PowerGridSnapshot, tileId: number): boolean {
  return snapshot.tileTransmissionEff[tileId] > 0;
}
