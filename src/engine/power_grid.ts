import { BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { getRelicModifiers } from './relic_engine';
import type { TechModifiers } from './tech_engine';
import type { GameState, PowerGridSnapshot, PriorityTier, TileData } from './types';

export interface PowerSolverRuntime {
  brownoutTimerSec: number;
  blackoutRemainingSec: number;
}

const TICK_HOUR_SCALE = 1 / 30; // 1 MWh stocké couvre 30 ticks à 1 MW (unifié actif + blackout)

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
 * Solveur électrique exact Dijkstra multi-sources par vraie composante connexe (BFS/DFS) :
 * - Poids d'arête w(u,v) = -ln(1 - lambda_edge)
 * - Rendement exact eta(v) = exp(-dist[v])
 * - Composantes strictement isolées (aucun transfert sans fil de MW, batteries ou cogénération)
 * - Relais Laser Orbital : arête virtuelle sans perte (lambda = 0)
 * - Batteries (rendement 85 %, 96 % avec tech) + relique RL-02 (capacité & tenue nocturne)
 * - Délestage par PriorityTier si Délestage Intelligent débloqué (blackout uniquement si Tier 1 en défaut)
 */
export function solvePowerGrid(
  state: GameState,
  tiles: TileData[],
  mods: TechModifiers,
  runtime: PowerSolverRuntime,
  eventSolarMult: number,
  eventStormBonusMW: number,
  dissipatedHeatTotal: number,
  mutateBatteries = true,
  fusionFuelGrants?: Map<number, number>
): PowerGridSnapshot {
  const n = tiles.length;
  const tilePowerRatio = new Float32Array(n);
  const tileTransmissionEff = new Float32Array(n);
  const activeLinks: PowerGridSnapshot['activeLinks'] = [];
  const sunDir = getSunDirection(state.sunAngle, state.planetModifier);
  const planetMod = ECONOMY_CONFIG.prestige.modifiers[state.planetModifier];
  const relicMods = getRelicModifiers(state);
  const batteryNightMult = relicMods.batteryNightMult;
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

  const chargeEff = mods.batteryTechEff
    ? ECONOMY_CONFIG.powerGrid.batteryTechChargeEff
    : ECONOMY_CONFIG.powerGrid.batteryBaseChargeEff;

  // 1. Calcul de la production brute, demande et poids de refroidissement par tuile bâtie
  const prodMW = new Float32Array(n);
  const demandMW = new Float32Array(n);
  const coolingWeight = new Float32Array(n);
  const tierArr = new Uint8Array(n);
  const isBatFlag = new Uint8Array(n);
  const builtIds: number[] = [];
  const isBuilt = new Uint8Array(n);

  const hqTid = state.hqTileId !== undefined && state.hqTileId >= 0 && state.hqTileId < n ? state.hqTileId : -1;
  if (hqTid >= 0) {
    builtIds.push(hqTid);
    isBuilt[hqTid] = 1;
    tierArr[hqTid] = 1;
    prodMW[hqTid] = 15;
    isBatFlag[hqTid] = 1;
  }

  let totalCoolingWeight = 0;

  for (const b of Object.values(state.buildings)) {
    const def = BUILDING_MAP[b.typeId];
    if (!def) continue;
    const tid = b.tileId;
    const tile = tiles[tid];
    if (!tile) continue;
    if (!isBuilt[tid]) {
      builtIds.push(tid);
      isBuilt[tid] = 1;
    }
    tierArr[tid] = def.priorityTier;

    if (!b.enabled || b.integrity <= 0 || b.buildProgress < 1) continue;

    const lvlOut = def.levelOutputMult[b.level - 1];
    const lvlPow = def.levelPowerMult[b.level - 1];
    const integMult =
      b.integrity < ECONOMY_CONFIG.maintenance.lowIntegrityThreshold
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

    // Production brute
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
      // Si la simulation fournit un ratio de carburant pré-réservé (BUG-05), l'utiliser ; sinon vérifier d2
      const grant = fusionFuelGrants
        ? (fusionFuelGrants.get(tid) ?? 0)
        : state.resources.d2 >= (def.inputs?.d2 ?? 0) * lvlOut
          ? 1
          : 0;
      if (grant > 0) {
        p =
          def.powerProdMW *
          lvlOut *
          mods.fusionGeoMult *
          mods.energyProdBonus *
          biomeBonus *
          integMult *
          heatMult *
          grant;
      }
    } else if (def.powerType === 'storm') {
      p =
        (def.powerProdMW + eventStormBonusMW * biomeBonus) *
        lvlOut *
        mods.energyProdBonus *
        integMult;
    }
    prodMW[tid] = p;

    // Demande (raffineries/labos sans intrants tirent uniquement une veille proportionnelle à max(0.2, inputRatio))
    let demandFactor = 1;
    if (def.powerDemandMW > 0 && def.inputs && (def.outputs || def.sciencePerTick)) {
      const inputMult =
        def.id === 'alloy_foundry' || def.id === 'micro_fab' || def.id === 'deuterium_refinery'
          ? mods.t2InputMult
          : 1;
      let inputRatio = 1;
      for (const [res, amt] of Object.entries(def.inputs)) {
        if (!amt) continue;
        const need = amt * lvlOut * inputMult;
        const avail = state.resources[res as keyof GameState['resources']];
        if (avail < need) {
          inputRatio = Math.min(inputRatio, avail / Math.max(1e-6, need));
        }
      }
      const floor = b.typeId === 'telemetry_lab' ? 0.25 : 0.2;
      demandFactor = Math.max(floor, inputRatio);
    }
    demandMW[tid] = def.powerDemandMW * lvlPow * mods.powerDemandMult * demandFactor;

    // Capacité batterie
    if (def.storageMWh && def.storageMWh > 0) {
      isBatFlag[tid] = 1;
    }

    // Poids de cogénération associé aux tours de refroidissement actives
    if (def.coolingOutput && def.coolingOutput > 0) {
      const cw = def.coolingOutput * lvlOut * mods.coolingMult;
      coolingWeight[tid] = cw;
      totalCoolingWeight += cw;
    }
  }

  // 2. Graphe d'adjacence (filaire entre tuiles bâties voisines + relais laser)
  const adj = new Map<number, Array<{ to: number; lambda: number; isLaser: boolean }>>();
  for (const tid of builtIds) adj.set(tid, []);

  for (const tid of builtIds) {
    const b = state.buildings[tid];
    const def = b ? BUILDING_MAP[b.typeId] : undefined;
    for (const nid of tiles[tid].neighbors) {
      if (isBuilt[nid]) {
        const nb = state.buildings[nid];
        const ndef = nb ? BUILDING_MAP[nb.typeId] : undefined;
        const lossU = def?.id === 'hv_pylon' && mods.htCabling ? 0.015 : (def?.transmissionLossOverride ?? baseLambda);
        const lossV = ndef?.id === 'hv_pylon' && mods.htCabling ? 0.015 : (ndef?.transmissionLossOverride ?? baseLambda);
        const edgeLambda = Math.min(baseLambda, lossU, lossV);
        adj.get(tid)!.push({ to: nid, lambda: edgeLambda, isLaser: false });
      }
    }
    if (
      b &&
      def?.isLaserRelay &&
      b.enabled &&
      b.integrity > 0 &&
      b.linkedTileId !== undefined &&
      isBuilt[b.linkedTileId] &&
      b.linkedTileId !== tid
    ) {
      const target = b.linkedTileId;
      adj.get(tid)!.push({ to: target, lambda: 0, isLaser: true });
      adj.get(target)!.push({ to: tid, lambda: 0, isLaser: true });
    }
  }

  // 3. Partition en vraies composantes connexes C_1..C_k (BFS)
  const compVisited = new Uint8Array(n);
  const components: number[][] = [];
  for (const startTid of builtIds) {
    if (compVisited[startTid]) continue;
    const comp: number[] = [];
    const stack: number[] = [startTid];
    compVisited[startTid] = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      comp.push(u);
      const edges = adj.get(u);
      if (!edges) continue;
      for (const e of edges) {
        if (!compVisited[e.to]) {
          compVisited[e.to] = 1;
          stack.push(e.to);
        }
      }
    }
    components.push(comp);
  }

  // Cogénération totale (répartie uniquement entre les composantes disposant de refroidisseurs actifs)
  const totalCogenMW =
    mods.cogeneration && dissipatedHeatTotal > 0
      ? dissipatedHeatTotal * ECONOMY_CONFIG.powerGrid.cogenHeatToMWFactor
      : 0;

  let fallbackCogenCompIdx = -1;
  let maxRawCompProd = -1;
  if (totalCogenMW > 0 && totalCoolingWeight <= 0) {
    for (let ci = 0; ci < components.length; ci++) {
      let cp = 0;
      for (const tid of components[ci]) cp += prodMW[tid];
      if (cp > maxRawCompProd) {
        maxRawCompProd = cp;
        fallbackCogenCompIdx = ci;
      }
    }
  }

  // Agrégats globaux pour le snapshot
  let totalProductionMW = 0;
  let totalDemandMW = 0;
  let totalGrossDemandAll = 0;
  let totalLossMW = 0;
  let totalStoredMWh = 0;
  let totalBatteryCapMWh = 0;
  let totalAvailableMW = 0;
  let poweredGrossDemandMW = 0;
  let poweredAvailableMW = 0;
  let tier1GrossDemandMW = 0;
  let tier1AvailableMW = 0;

  const isBlackout = runtime.blackoutRemainingSec > 0;
  if (isBlackout && mutateBatteries) {
    runtime.blackoutRemainingSec = Math.max(0, runtime.blackoutRemainingSec - 1);
  }

  const dist = new Float64Array(n);
  dist.fill(Infinity);
  const dijkVisited = new Uint8Array(n);
  const seenEdge = new Set<number>();

  // 4. Résolution exacte indépendante par composante connexe
  for (let ci = 0; ci < components.length; ci++) {
    const comp = components[ci];
    let compRawProdMW = 0;
    let compCoolW = 0;
    let compBatteryCap = 0;
    let compStoredBefore = 0;
    let compMaxChargeMW = 0;
    let compMaxDischargeMW = 0;
    let compHasHq = false;
    const compBatteryTiles: number[] = [];

    for (const tid of comp) {
      compRawProdMW += prodMW[tid];
      compCoolW += coolingWeight[tid];
      totalDemandMW += demandMW[tid];

      if (tid === hqTid) {
        compHasHq = true;
        compBatteryCap += 10;
        compStoredBefore += Math.min(10, Math.max(0, state.hqStoredMWh ?? 7));
        compMaxChargeMW += 8;
        compMaxDischargeMW += 10;
      } else {
        const b = state.buildings[tid];
        const def = b ? BUILDING_MAP[b.typeId] : undefined;
        if (b && def?.storageMWh && def.storageMWh > 0 && b.enabled && b.integrity > 0 && b.buildProgress >= 1) {
          const lvlOut = def.levelOutputMult[b.level - 1];
          const cap = def.storageMWh * lvlOut * mods.batteryCapMult * batteryNightMult;
          compBatteryCap += cap;
          compStoredBefore += Math.min(cap, Math.max(0, b.storedMWh ?? 0));
          compMaxChargeMW += (def.chargeRateMW ?? 20) * lvlOut * mods.batteryRateMult;
          compMaxDischargeMW += (def.dischargeRateMW ?? 20) * lvlOut * mods.batteryRateMult;
          compBatteryTiles.push(tid);
        }
      }
    }

    const compCogenMW =
      totalCogenMW > 0
        ? totalCoolingWeight > 0
          ? totalCogenMW * (compCoolW / totalCoolingWeight)
          : ci === fallbackCogenCompIdx
            ? totalCogenMW
            : 0
        : 0;
    const compProdMW = compRawProdMW + compCogenMW;
    totalProductionMW += compProdMW;
    totalBatteryCapMWh += compBatteryCap;

    // Dijkstra multi-sources restreint à cette composante (sources actives ou batteries chargées)
    const queue: number[] = [];
    for (const tid of comp) {
      const isActiveSource =
        prodMW[tid] > 0.01 ||
        (compCogenMW > 0.01 && coolingWeight[tid] > 0) ||
        (tid === hqTid && Math.min(10, Math.max(0, state.hqStoredMWh ?? 7)) > 0.01) ||
        (isBatFlag[tid] === 1 && tid !== hqTid && (state.buildings[tid]?.storedMWh ?? 0) > 0.01 && state.buildings[tid]?.enabled && state.buildings[tid]?.integrity > 0 && state.buildings[tid]?.buildProgress >= 1);
      if (isActiveSource) {
        dist[tid] = 0;
        queue.push(tid);
      }
    }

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
      if (dijkVisited[u]) continue;
      dijkVisited[u] = 1;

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

    // Demande brute & pertes uniquement sur les tuiles réellement joignables dans C_i
    let compReachableDemand = 0;
    let compGrossDemand = 0;
    for (const tid of comp) {
      const eff = Number.isFinite(dist[tid]) ? Math.exp(-dist[tid]) : 0;
      tileTransmissionEff[tid] = eff;
      if (demandMW[tid] > 0 && eff > 0) {
        compReachableDemand += demandMW[tid];
        compGrossDemand += demandMW[tid] / eff;
      }
    }

    const compLoss = Math.max(0, compGrossDemand - compReachableDemand);
    totalLossMW += compLoss;
    totalGrossDemandAll += compGrossDemand;

    // Pendant un blackout actif : aucune distribution, seule une recharge locale de secours à TICK_HOUR_SCALE unifié
    let compStoredAfter = compStoredBefore;
    if (isBlackout) {
      const chargeMW = Math.min(compMaxChargeMW, compProdMW);
      if (mutateBatteries && compBatteryCap > 0 && chargeMW > 0) {
        compStoredAfter = Math.min(
          compBatteryCap,
          compStoredBefore + chargeMW * TICK_HOUR_SCALE * chargeEff
        );
        distributeBatteryStorage(
          state,
          compBatteryTiles,
          compStoredAfter,
          compBatteryCap,
          mods,
          batteryNightMult,
          compHasHq
        );
      }
      totalStoredMWh += compStoredAfter;
      continue;
    }

    // Batteries locales de la composante (0 fuite inter-composante, 0 clipping RL-02)
    const compNetBeforeBattery = compProdMW - compGrossDemand;
    let compAvailMW = compProdMW;
    if (compNetBeforeBattery > 0 && compBatteryCap > compStoredBefore) {
      const canChargeMW = Math.min(compNetBeforeBattery, compMaxChargeMW);
      const addedMWh = canChargeMW * TICK_HOUR_SCALE * chargeEff;
      compStoredAfter = Math.min(compBatteryCap, compStoredBefore + addedMWh);
    } else if (compNetBeforeBattery < 0 && compStoredBefore > 0) {
      const deficitMW = -compNetBeforeBattery;
      const maxFromStoredMW = compStoredBefore / TICK_HOUR_SCALE;
      const dischargedMW = Math.min(deficitMW, compMaxDischargeMW, maxFromStoredMW);
      compStoredAfter = Math.max(0, compStoredBefore - dischargedMW * TICK_HOUR_SCALE);
      compAvailMW += dischargedMW;
    }

    // BUG-04 : états charge/décharge calculés STRICTEMENT sur l'état avant mutation de fin de tick
    const compIsCharging = compNetBeforeBattery > 0.5 && compBatteryCap > compStoredBefore;
    const compIsDischarging = compNetBeforeBattery < -0.5 && compStoredBefore > 0;

    if (mutateBatteries && (compBatteryTiles.length > 0 || compHasHq)) {
      distributeBatteryStorage(
        state,
        compBatteryTiles,
        compStoredAfter,
        compBatteryCap,
        mods,
        batteryNightMult,
        compHasHq
      );
    }
    totalStoredMWh += compStoredAfter;

    // Allocation dans la composante (smartLoadShed Tier 1 -> 2 -> 3 ou uniforme)
    const compHasPowerSource = compProdMW > 0.01 || compStoredBefore > 0.01;
    const compEff =
      compGrossDemand > 0
        ? Math.min(1, compAvailMW / compGrossDemand)
        : compHasPowerSource
          ? 1
          : 0;

    if (compHasPowerSource && compGrossDemand > 0) {
      poweredGrossDemandMW += compGrossDemand;
      poweredAvailableMW += Math.min(compGrossDemand, compAvailMW);
      totalAvailableMW += Math.min(compGrossDemand, compAvailMW);
    }

    if (mods.smartLoadShed && compAvailMW < compGrossDemand) {
      let remaining = compAvailMW;
      for (const tier of [1, 2, 3] as PriorityTier[]) {
        let tierGross = 0;
        for (const tid of comp) {
          if (tierArr[tid] === tier && demandMW[tid] > 0 && tileTransmissionEff[tid] > 0) {
            tierGross += demandMW[tid] / tileTransmissionEff[tid];
          }
        }
        const tierSupplied = Math.min(tierGross, remaining);
        const tierRatio = tierGross <= 0 ? 1 : Math.min(1, remaining / tierGross);
        if (tier === 1 && compHasPowerSource && tierGross > 0) {
          tier1GrossDemandMW += tierGross;
          tier1AvailableMW += tierSupplied;
        }
        for (const tid of comp) {
          if (tierArr[tid] === tier) {
            if (demandMW[tid] <= 0) {
              tilePowerRatio[tid] = prodMW[tid] > 0 || tileTransmissionEff[tid] > 0 ? 1 : 0;
            } else {
              tilePowerRatio[tid] = tileTransmissionEff[tid] > 0 ? tierRatio : 0;
            }
          }
        }
        remaining = Math.max(0, remaining - tierGross);
      }
    } else {
      for (const tid of comp) {
        if (tierArr[tid] === 1 && compHasPowerSource && demandMW[tid] > 0 && tileTransmissionEff[tid] > 0) {
          const g = demandMW[tid] / tileTransmissionEff[tid];
          tier1GrossDemandMW += g;
          tier1AvailableMW += g * compEff;
        }
        if (demandMW[tid] <= 0) {
          tilePowerRatio[tid] = prodMW[tid] > 0 || tileTransmissionEff[tid] > 0 ? 1 : 0;
        } else {
          tilePowerRatio[tid] = tileTransmissionEff[tid] > 0 ? compEff : 0;
        }
      }
    }

    // Liens actifs ORIENTÉS dans C_i (Q.G. inclus comme batterie dans flowKind)
    for (const tid of comp) {
      const edges = adj.get(tid);
      if (!edges) continue;
      for (const e of edges) {
        const a = Math.min(tid, e.to);
        const b = Math.max(tid, e.to);
        const key = a * 1000 + b;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);

        let from = tid;
        let to = e.to;
        const dA = dist[tid];
        const dB = dist[e.to];
        const isFromBat = isBatFlag[tid] === 1;
        const isToBat = isBatFlag[e.to] === 1;

        if (compIsDischarging && isToBat && !isFromBat) {
          from = e.to;
          to = tid;
        } else if (compIsCharging && isFromBat && !isToBat && prodMW[tid] <= 0.01) {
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
          : compIsDischarging && isBatFlag[from] === 1
            ? 'discharge'
            : compIsCharging && isBatFlag[to] === 1
              ? 'charge'
              : 'prod';

        const loadRatio = Math.min(1, Math.max(0.15, (tilePowerRatio[from] + tilePowerRatio[to]) * 0.5));
        activeLinks.push({ from, to, loadRatio, isLaser: e.isLaser, flowKind });
      }
    }
  }

  // Rendement global snapshot
  const globalEfficiency = isBlackout
    ? 0
    : totalDemandMW > 0
      ? Math.min(1, totalAvailableMW / totalDemandMW)
      : totalProductionMW > 0
        ? 1
        : 0;

  // 5. Détection brownout / blackout (BUG-03) :
  // - Avec smartLoadShed : uniquement si la demande Tier 1 est en déficit critique !
  // - Sans smartLoadShed : sur les composantes alimentées (une tuile isolée ne provoque pas de blackout planétaire)
  if (!isBlackout && mutateBatteries) {
    const checkRatio = mods.smartLoadShed
      ? tier1GrossDemandMW > 0
        ? tier1AvailableMW / tier1GrossDemandMW
        : 1
      : poweredGrossDemandMW > 0
        ? poweredAvailableMW / poweredGrossDemandMW
        : 1;

    const hasRelevantLoad = mods.smartLoadShed ? tier1GrossDemandMW > 0 : poweredGrossDemandMW > 0;
    if (hasRelevantLoad && checkRatio < ECONOMY_CONFIG.powerGrid.brownoutRatioThreshold) {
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

  return {
    totalProductionMW,
    totalDemandMW,
    totalLossMW,
    storedMWh: totalStoredMWh,
    maxStorageMWh: totalBatteryCapMWh,
    netFlowMW: totalProductionMW - totalGrossDemandAll,
    globalEfficiency,
    brownoutTimerSec: runtime.brownoutTimerSec,
    blackoutRemainingSec: runtime.blackoutRemainingSec,
    tilePowerRatio,
    tileTransmissionEff,
    activeLinks,
  };
}

/**
 * Répartit la charge stockée au prorata exact des capacités locales (inclut RL-02 batteryNightMult).
 */
function distributeBatteryStorage(
  state: GameState,
  batteryTiles: number[],
  totalStored: number,
  totalCap: number,
  mods: TechModifiers,
  batteryNightMult: number,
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
    const cap = def.storageMWh * def.levelOutputMult[b.level - 1] * mods.batteryCapMult * batteryNightMult;
    b.storedMWh = cap * ratio;
  }
}

export function isTileConnectedToPower(snapshot: PowerGridSnapshot, tileId: number): boolean {
  return snapshot.tileTransmissionEff[tileId] > 0;
}
