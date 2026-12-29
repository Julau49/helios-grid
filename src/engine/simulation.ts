import { stepMasteryAndAchievements } from './achievement_engine';
import {
  ensureAnomaliesSeeded,
  resolveAnomalyChoice,
  startAnomalyExpedition,
  stepAnomalies,
} from './anomaly_engine';
import {
  initCampaignState,
  resolveCampaignChoice,
  stepCampaign,
  type CampaignStepOutput,
} from './campaign_engine';
import {
  acceptContract,
  deliverContract,
  generateContractBoard,
  isContractAchievable,
  repayLoanEarly,
  stepContractsAndLoans,
  takeLoan,
} from './contract_engine';
import { BUILDING_MAP, ECONOMY_CONFIG } from './data_registry';
import { maybeTriggerDilemma, resolveDilemma } from './dilemma_engine';
import { stepDynamicOps } from './dynamic_ops_engine';
import { contributeToDyson, depositToDyson, stepDysonCheck } from './dyson_engine';
import { detectEquatorialLoop } from './equatorial_loop_detector';
import { stepEvents, type ActiveEventModifiers } from './event_engine';
import { applyAutoSell, buyResource, createInitialMarket, hasActiveSpaceElevator, sellResource, stepMarketCycle } from './market_engine';
import type { EndingId, PreviousColonyEcho } from './narrative_types';
import { generatePlanet } from './planet_generator';
import { SeededRNG } from './prng';
import { solvePowerGrid, getSunDirection, type PowerSolverRuntime } from './power_grid';
import { allocateTokamakFuel, stepProduction } from './production_engine';
import {
  computeModifiers,
  getBuildingCost,
  getRepairCost,
  getUpgradeCost,
  isBuildingUnlocked,
  unlockTech,
} from './tech_engine';
import { stepThermal } from './thermal_engine';
import { getPlanetIdentity } from './toponymy';
import type {
  BuildingInstance,
  DoctrineId,
  GameState,
  PowerGridSnapshot,
  ResourceId,
  TileData,
} from './types';

export interface OfflineReport {
  elapsedSeconds: number;
  cyclesSimulated: number;
  creditsDelta: number;
  scienceDelta: number;
  resourcesDelta: Record<ResourceId, number>;
}

export interface SimulationStepOutput {
  power: PowerGridSnapshot;
  events: ActiveEventModifiers;
  eraAdvancedTo?: 2 | 3 | 4 | 5;
  newDilemma: boolean;
  meteorEvents: ActiveEventModifiers['meteorEvents'];
  campaignOut?: CampaignStepOutput;
  readyAnomalies?: string[];
  equatorialLoopJustFormed?: boolean;
  eclipseEnded?: boolean;
  newMastery?: string[];
  newAchievements?: string[];
  opSpawned?: boolean;
  opCompleted?: boolean;
}

export class HeliosSimulation {
  public state: GameState;
  public tiles: TileData[];
  public rng: SeededRNG;
  public lastPower: PowerGridSnapshot;
  public lastEvents: ActiveEventModifiers;
  public powerRuntime: PowerSolverRuntime;
  private nextEventCountdown: { value: number };
  private nextDilemmaCountdown: { value: number };
  private lastDissipatedHeat = 0;

  constructor(initialState?: GameState, seed = 2049, planetSize: 'standard' | 'large' = 'standard', modifier: GameState['planetModifier'] = 'balanced', prestigeLevel = 0) {
    if (initialState) {
      this.state = initialState;
      this.tiles = generatePlanet(initialState.seed, initialState.planetSize, initialState.planetModifier);
      this.rng = new SeededRNG((initialState.seed ^ (initialState.tick * 2654435761)) >>> 0);
    } else {
      this.tiles = generatePlanet(seed, planetSize, modifier);
      this.rng = new SeededRNG(seed);
      this.state = createNewGameState(this.tiles, this.rng, seed, planetSize, modifier, prestigeLevel);
    }
    this.powerRuntime = {
      brownoutTimerSec: this.state.brownoutTimerSec ?? 0,
      blackoutRemainingSec: this.state.blackoutRemainingSec ?? 0,
    };
    this.nextEventCountdown = { value: this.rng.int(220, 380) };
    this.nextDilemmaCountdown = { value: this.rng.int(420, 620) };
    this.lastEvents = {
      solarMult: 1,
      stormBonusMW: 0,
      heatDelta: 0,
      wearMult: 1,
      isStormActive: false,
      auroraActive: false,
      marketShocks: {},
      meteorEvents: [],
    };
    const mods = computeModifiers(this.state);
    initCampaignState(this.state);
    ensureAnomaliesSeeded(this.state, this.tiles);
    // Filtrer d'éventuels contrats hérités d'anciennes sauvegardes demandant des ressources non débloquées
    this.state.availableContracts = this.state.availableContracts.filter((c) =>
      isContractAchievable(this.state, c.requirements)
    );
    if (this.state.availableContracts.length < 4) {
      this.state.availableContracts.push(
        ...generateContractBoard(this.state, this.rng, mods, 4 - this.state.availableContracts.length)
      );
    }
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, 1, 0, 0, false);
  }

  public tick(): SimulationStepOutput {
    const s = this.state;
    const prevEra = s.era;
    const hadDilemma = s.pendingDilemma !== null;

    s.tick++;
    const ticksPerCycle = ECONOMY_CONFIG.ticksPerCycle;
    const isNewCycle = s.tick % ticksPerCycle === 0;
    if (isNewCycle) {
      s.cycle++;
    }
    // Rotation solaire continue RELATIVE (BUG-15 : préserve l'angle initial ~70s avant le 1er coucher)
    const prevSunDot = this.getHQSunDot();
    if (s.planetModifier !== 'tidally_locked') {
      s.sunAngle = (s.sunAngle + (Math.PI * 2) / ticksPerCycle) % (Math.PI * 2);
    }
    const newSunDot = this.getHQSunDot();
    // Suivi des blackouts de la nuit courante + validation firstNightSurvived à l'aube (anti-softlock m_1_08)
    if (prevSunDot >= -0.05 && newSunDot < -0.05) {
      s.nightBlackoutsCount = 0;
      s.hasSeenFirstNight = true;
    } else if (prevSunDot < -0.05 && newSunDot >= -0.05) {
      if (s.hasSeenFirstNight && (s.nightBlackoutsCount ?? 0) === 0) {
        s.firstNightSurvived = true;
      }
    } else if (s.planetModifier === 'tidally_locked' && s.tick >= ticksPerCycle && (s.nightBlackoutsCount ?? 0) === 0) {
      s.firstNightSurvived = true;
    }

    const mods = computeModifiers(s);

    // 1. Événements & Dilemmes
    const events = stepEvents(s, this.tiles, this.rng, mods, this.nextEventCountdown);
    this.lastEvents = events;
    maybeTriggerDilemma(s, this.rng, this.nextDilemmaCountdown);

    // 2. Réservation carburant Tokamak partagée (BUG-05) + Solveur électrique exact
    const fusionAlloc = allocateTokamakFuel(s, this.powerRuntime.blackoutRemainingSec > 0);
    const power = solvePowerGrid(
      s,
      this.tiles,
      mods,
      this.powerRuntime,
      events.solarMult,
      events.stormBonusMW,
      this.lastDissipatedHeat,
      true,
      fusionAlloc.grants
    );
    this.lastPower = power;
    s.brownoutTimerSec = this.powerRuntime.brownoutTimerSec;
    s.blackoutRemainingSec = this.powerRuntime.blackoutRemainingSec;
    if (newSunDot < -0.05 && power.blackoutRemainingSec > 0) {
      s.nightBlackoutsCount = (s.nightBlackoutsCount ?? 0) + 1;
    }

    // 3. Thermodynamique locale + diffusion
    const thermal = stepThermal(s, this.tiles, mods, power, events.heatDelta);
    this.lastDissipatedHeat = thermal.dissipatedHeatTotal;

    // 4. Production, Science, Usure & Drones
    stepProduction(s, this.tiles, mods, power, events.wearMult, events.isStormActive, fusionAlloc);

    // 5. Marché & Auto-vente (fin de cycle)
    if (isNewCycle) {
      stepMarketCycle(s, this.rng, mods, events.marketShocks);
    }
    applyAutoSell(s, mods, power);

    // 6. Contrats & Prêts
    stepContractsAndLoans(s, this.rng, mods, isNewCycle);

    // 7. Dyson, Campagne, Anomalies, Boucle Équatoriale, Défis & Transitions d'Ère
    stepDysonCheck(s, power, mods);
    checkEraTransitions(s, power);
    updateOnboardingStep(s);

    // Statistiques pour épilogue / prestige
    s.peakProdMW = Math.max(s.peakProdMW ?? 0, power.totalProductionMW);
    s.heatAccumSum = (s.heatAccumSum ?? 0) + s.globalHeat;
    s.heatAccumSamples = (s.heatAccumSamples ?? 0) + 1;

    // Grande Éclipse
    let eclipseEnded = false;
    if ((s.eclipseRemainingTicks ?? 0) > 0) {
      s.eclipseRemainingTicks = Math.max(0, (s.eclipseRemainingTicks ?? 0) - 1);
      if (s.eclipseRemainingTicks === 0) {
        s.eclipseSurvivedCount = (s.eclipseSurvivedCount ?? 0) + 1;
        eclipseEnded = true;
      }
    }

    // Boucle équatoriale (vérifiée toutes les 5 s pour budget CPU nul)
    let equatorialLoopJustFormed = false;
    if (!s.equatorialLoopFormed && s.tick % 5 === 0) {
      const loopRes = detectEquatorialLoop(s, this.tiles);
      if (loopRes.formed) {
        s.equatorialLoopFormed = true;
        equatorialLoopJustFormed = true;
      }
    }

    const readyAnomalies = stepAnomalies(s);
    const opOut = stepDynamicOps(s, this.tiles, power, this.rng);
    const campaignOut = stepCampaign(s, power);
    const { newMastery, newAchievements } = stepMasteryAndAchievements(s, power);

    return {
      power,
      events,
      eraAdvancedTo: s.era > prevEra ? (s.era as 2 | 3 | 4 | 5) : undefined,
      newDilemma: !hadDilemma && s.pendingDilemma !== null,
      meteorEvents: events.meteorEvents,
      campaignOut,
      readyAnomalies,
      equatorialLoopJustFormed,
      eclipseEnded,
      newMastery,
      newAchievements,
      opSpawned: Boolean(opOut.spawned),
      opCompleted: Boolean(opOut.completed),
    };
  }

  public applyOfflineCatchUp(elapsedSecondsRaw: number): OfflineReport | null {
    const elapsedSeconds = Math.min(ECONOMY_CONFIG.maxOfflineSeconds, Math.max(0, Math.floor(elapsedSecondsRaw)));
    if (elapsedSeconds < 60) return null;

    const startCredits = this.state.credits;
    const startScience = this.state.science;
    const startRes = { ...this.state.resources };

    // Simulation agrégée sécurisée par pas de cycle moyen (zéro catastrophe destructrice hors-ligne)
    const ticksPerCycle = ECONOMY_CONFIG.ticksPerCycle;
    const cycles = Math.max(1, Math.floor(elapsedSeconds / ticksPerCycle));
    const cappedCycles = Math.min(cycles, 240);
    const scale = cycles / cappedCycles;
    const mods = computeModifiers(this.state);

    for (let c = 0; c < cappedCycles; c++) {
      this.state.cycle++;
      this.state.tick += ticksPerCycle;
      // Progression solaire moyenne (jamais figée sur un seul angle arbitraire)
      if (this.state.planetModifier !== 'tidally_locked') {
        this.state.sunAngle = (this.state.sunAngle + 1.7) % (Math.PI * 2);
      }
      const avgPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, 0.72, 0, this.lastDissipatedHeat, false);
      const rep = stepProduction(this.state, this.tiles, mods, avgPower, 0.25, false);
      // Étaler sur ticksPerCycle * scale en limitant toute consommation nette au stock disponible
      const extraMult = ticksPerCycle * scale - 1;
      for (const k of Object.keys(rep.netResourcesPerTick) as ResourceId[]) {
        const delta = rep.netResourcesPerTick[k];
        if (delta >= 0) {
          this.state.resources[k] = Math.min(this.state.storageCap, this.state.resources[k] + delta * extraMult);
        } else {
          this.state.resources[k] = Math.max(0, this.state.resources[k] + delta * Math.min(extraMult, this.state.resources[k] / Math.max(1e-6, -delta)));
        }
      }
      this.state.science += rep.sciencePerTick * extraMult;
      this.state.credits += rep.passiveCreditsPerTick * extraMult;
      this.state.stats.totalCreditsEarned += rep.passiveCreditsPerTick * extraMult;
      stepMarketCycle(this.state, this.rng, mods, {});
      applyAutoSell(this.state, mods, avgPower);
      // Rembourser les prêts échus durant l'absence — déduire STRICTEMENT `actual` (BUG-16)
      if (this.state.loans.length > 0) {
        for (let i = this.state.loans.length - 1; i >= 0; i--) {
          const loan = this.state.loans[i];
          const pay = Math.min(loan.perCyclePayment, loan.remainingCredits);
          const actual = Math.min(this.state.credits, pay);
          this.state.credits -= actual;
          this.state.stats.totalCreditsSpent += actual;
          loan.remainingCredits -= actual;
          if (loan.remainingCredits <= 0.5) this.state.loans.splice(i, 1);
        }
      }
    }

    // BUG-35 : purger les availableContracts expirés après offline et régénérer un tableau frais (sans pénaliser activeContracts)
    this.state.availableContracts = this.state.availableContracts.filter(
      (c) => c.expiresAtTick > this.state.tick && isContractAchievable(this.state, c.requirements)
    );
    if (this.state.availableContracts.length < 4) {
      this.state.availableContracts.push(
        ...generateContractBoard(this.state, this.rng, mods, 4 - this.state.availableContracts.length)
      );
    }

    const resourcesDelta = {} as Record<ResourceId, number>;
    for (const k of Object.keys(startRes) as ResourceId[]) {
      resourcesDelta[k] = Math.round(this.state.resources[k] - startRes[k]);
    }

    return {
      elapsedSeconds,
      cyclesSimulated: cycles,
      creditsDelta: Math.round(this.state.credits - startCredits),
      scienceDelta: Math.round(this.state.science - startScience),
      resourcesDelta,
    };
  }

  // --- Actions Joueur ---

  public canBuildOnTile(tileId: number, typeId: string): { ok: boolean; reason?: string } {
    const def = BUILDING_MAP[typeId];
    if (!def) return { ok: false, reason: 'Bâtiment inconnu' };
    const tile = this.tiles[tileId];
    if (!tile) return { ok: false, reason: 'Tuile invalide' };
    if (this.state.hqTileId !== undefined && tileId === this.state.hqTileId) {
      return { ok: false, reason: 'Noyau Q.G. — secteur réservé' };
    }
    if (this.state.buildings[tileId]) return { ok: false, reason: 'Tuile déjà occupée' };
    if (!isBuildingUnlocked(this.state, typeId)) return { ok: false, reason: 'Technologie requise' };
    if (def.allowedBiomes !== 'any' && !def.allowedBiomes.includes(tile.biome)) {
      return { ok: false, reason: 'Biome incompatible' };
    }
    if (def.unique) {
      for (const b of Object.values(this.state.buildings)) {
        if (b.typeId === typeId) return { ok: false, reason: 'Structure unique déjà construite' };
      }
    }
    const cost = getBuildingCost(this.state, def);
    if (this.state.credits < cost.credits) return { ok: false, reason: 'Crédits ₡ insuffisants' };
    for (const [res, amt] of Object.entries(cost.resources)) {
      if (amt && this.state.resources[res as ResourceId] < amt) {
        return { ok: false, reason: `${res.toUpperCase()} insuffisant` };
      }
    }
    return { ok: true };
  }

  public buildOnTile(tileId: number, typeId: string, instant = false): boolean {
    const check = this.canBuildOnTile(tileId, typeId);
    if (!check.ok) return false;
    const def = BUILDING_MAP[typeId];
    const cost = getBuildingCost(this.state, def);

    this.state.credits -= cost.credits;
    this.state.stats.totalCreditsSpent += cost.credits;
    for (const [res, amt] of Object.entries(cost.resources)) {
      if (amt) this.state.resources[res as ResourceId] -= amt;
    }

    const inst: BuildingInstance = {
      uid: `b_${tileId}_${this.state.tick}`,
      typeId,
      tileId,
      level: 1,
      integrity: 100,
      enabled: true,
      buildProgress: instant ? 1 : 0.05,
      storedMWh: def.storageMWh ? def.storageMWh * 0.25 : undefined,
      lastEfficiency: 1,
      localHeat: this.state.tileHeat[tileId] ?? 0,
    };
    this.state.buildings[tileId] = inst;

    // Auto-lier un nouveau Relais Laser en chaîne/maillage sans écraser les paires existantes (BUG-17)
    if (def.isLaserRelay) {
      const others = Object.values(this.state.buildings).filter(
        (b) => b.tileId !== tileId && BUILDING_MAP[b.typeId]?.isLaserRelay
      );
      if (others.length > 0) {
        const unlinked = others.find((b) => b.linkedTileId === undefined);
        if (unlinked) {
          inst.linkedTileId = unlinked.tileId;
          unlinked.linkedTileId = tileId;
        } else {
          // Toutes les paires existantes sont intactes : le nouveau relais s'ancre dessus (maillage)
          inst.linkedTileId = others[0].tileId;
        }
      }
    }
    // Recalculer immédiatement le graphe électrique pour afficher instantanément le lien en 3D
    const mods = computeModifiers(this.state);
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, this.lastEvents.solarMult, this.lastEvents.stormBonusMW, this.lastDissipatedHeat, false);
    return true;
  }

  public upgradeBuilding(tileId: number): boolean {
    const b = this.state.buildings[tileId];
    if (!b || b.level >= 3) return false;
    const def = BUILDING_MAP[b.typeId];
    if (!def) return false;
    const mods = computeModifiers(this.state);
    if (b.level === 2 && def.category === 'industry' && !mods.unlockLevel3Extractors) {
      return false;
    }
    const cost = getUpgradeCost(def, b.level, this.state, mods);
    if (!cost) return false;
    if (this.state.credits < cost.credits) return false;
    for (const [res, amt] of Object.entries(cost.resources)) {
      if (amt && this.state.resources[res as ResourceId] < amt) return false;
    }
    this.state.credits -= cost.credits;
    this.state.stats.totalCreditsSpent += cost.credits;
    for (const [res, amt] of Object.entries(cost.resources)) {
      if (amt) this.state.resources[res as ResourceId] -= amt;
    }
    b.level = (b.level + 1) as 2 | 3;
    // Conserver l'intégrité actuelle (zéro réparation gratuite) et recalculer lastPower immédiatement
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, this.lastEvents.solarMult, this.lastEvents.stormBonusMW, this.lastDissipatedHeat, false);
    return true;
  }

  public repairBuilding(tileId: number): boolean {
    const b = this.state.buildings[tileId];
    if (!b || b.integrity >= 100) return false;
    const cost = getRepairCost(this.state, b.integrity);
    if (this.state.credits < cost.credits) return false;
    if (this.state.resources.tic < cost.tic) return false;
    this.state.credits -= cost.credits;
    this.state.stats.totalCreditsSpent += cost.credits;
    this.state.resources.tic -= cost.tic;
    b.integrity = 100;
    return true;
  }

  public getGlobalRepairSummary(): { count: number; credits: number; tic: number } {
    let count = 0;
    let credits = 0;
    let tic = 0;
    for (const b of Object.values(this.state.buildings)) {
      if (b.integrity < 85) {
        const c = getRepairCost(this.state, b.integrity);
        count++;
        credits += c.credits;
        tic += c.tic;
      }
    }
    return { count, credits, tic };
  }

  public repairAllBuildings(): { ok: boolean; repaired: number } {
    const sum = this.getGlobalRepairSummary();
    if (sum.count === 0) return { ok: false, repaired: 0 };
    if (this.state.credits < sum.credits || this.state.resources.tic < sum.tic) {
      return { ok: false, repaired: 0 };
    }
    this.state.credits -= sum.credits;
    this.state.stats.totalCreditsSpent += sum.credits;
    this.state.resources.tic -= sum.tic;
    for (const b of Object.values(this.state.buildings)) {
      if (b.integrity < 85) b.integrity = 100;
    }
    return { ok: true, repaired: sum.count };
  }

  public demolishBuilding(tileId: number): boolean {
    const b = this.state.buildings[tileId];
    if (!b) return false;
    const def = BUILDING_MAP[b.typeId];
    if (def) {
      const levelMult =
        b.level === 1 ? 1 : b.level === 2 ? def.upgradeCostMult[0] : def.upgradeCostMult[1];
      const refund = Math.round(def.costCredits * levelMult * 0.45);
      this.state.credits += refund;
    }
    // Nettoyer les liens laser orphelins pointant vers cette tuile
    for (const other of Object.values(this.state.buildings)) {
      if (other.linkedTileId === tileId) {
        delete other.linkedTileId;
      }
    }
    delete this.state.buildings[tileId];
    // Recalculer immédiatement le graphe électrique pour éviter tout lien fantôme en pause
    const mods = computeModifiers(this.state);
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, this.lastEvents.solarMult, this.lastEvents.stormBonusMW, this.lastDissipatedHeat, false);
    return true;
  }

  public toggleBuilding(tileId: number): boolean {
    const b = this.state.buildings[tileId];
    if (!b) return false;
    b.enabled = !b.enabled;
    const mods = computeModifiers(this.state);
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, this.lastEvents.solarMult, this.lastEvents.stormBonusMW, this.lastDissipatedHeat, false);
    return true;
  }

  public chooseDoctrine(doctrine: Exclude<DoctrineId, 'none'>): boolean {
    if (this.state.doctrine !== 'none' || this.state.era < 2) return false;
    this.state.doctrine = doctrine;
    return true;
  }

  public unlockTechnology(techId: string): boolean {
    return unlockTech(this.state, techId);
  }

  public sell(resource: ResourceId, qty: number) {
    const entry = this.state.market[resource];
    const above145 = entry && entry.price >= entry.equilibrium * 1.45;
    const res = sellResource(this.state, resource, qty, computeModifiers(this.state), this.lastPower);
    if (res.ok) {
      this.state.salesCount = (this.state.salesCount ?? 0) + 1;
      if (above145) {
        this.state.salesAbove145Count = (this.state.salesAbove145Count ?? 0) + 1;
      }
    }
    return res;
  }

  public launchAnomalyDrone(anomalyId: string) {
    return startAnomalyExpedition(this.state, anomalyId);
  }

  public resolveAnomaly(anomalyId: string, choiceId: string) {
    return resolveAnomalyChoice(this.state, anomalyId, choiceId);
  }

  public resolveMissionChoice(choiceId: string) {
    return resolveCampaignChoice(this.state, choiceId);
  }

  public getEquatorialLoopTiles(): number[] {
    if (!this.state.equatorialLoopFormed) return [];
    return detectEquatorialLoop(this.state, this.tiles).tileIds;
  }

  public buy(resource: ResourceId, qty: number) {
    return buyResource(this.state, resource, qty, computeModifiers(this.state));
  }

  public acceptOffer(contractId: string): boolean {
    return acceptContract(this.state, contractId);
  }

  public deliverOffer(contractId: string): boolean {
    return deliverContract(this.state, contractId, this.lastPower, computeModifiers(this.state));
  }

  public requestLoan(offerId: string): boolean {
    return takeLoan(this.state, offerId, computeModifiers(this.state));
  }

  public repayLoan(loanId: string): boolean {
    return repayLoanEarly(this.state, loanId);
  }

  public chooseDilemmaOption(choiceId: string): boolean {
    return resolveDilemma(this.state, choiceId);
  }

  public advanceDyson() {
    return contributeToDyson(this.state, computeModifiers(this.state), this.lastPower);
  }

  public depositDyson(resource?: ResourceId, maxAmount?: number) {
    return depositToDyson(this.state, resource, maxAmount);
  }

  public startPrestige(
    modifier: GameState['planetModifier'],
    newSeed?: number,
    explicitEndingId?: EndingId
  ): boolean {
    // BUG-36 : exiger une fin explicitement choisie (jamais de fallback silencieux ?? 'beacon')
    const chosenEnding = explicitEndingId ?? this.state.campaign?.chosenEnding;
    if (!chosenEnding) {
      return false;
    }

    const prevId = getPlanetIdentity(this.state.seed);
    const prevEcho: PreviousColonyEcho = {
      planetName: prevId.codeName,
      sectorName: prevId.sectorName,
      endingId: chosenEnding,
      cycles: this.state.cycle,
      peakMW: Math.round(this.state.peakProdMW ?? 0),
      avgHeat: Math.round((this.state.heatAccumSum ?? 0) / Math.max(1, this.state.heatAccumSamples ?? 1)),
      doctrine: this.state.doctrine,
      finishedAtMs: Date.now(),
    };
    const prevColonies = [...(this.state.previousColonies ?? []), prevEcho];
    const prevEndings = [...(this.state.endingsSeen ?? [])];
    if (!prevEndings.includes(chosenEnding)) prevEndings.push(chosenEnding);
    const prevThemes = [...(this.state.unlockedThemes ?? ['apollo'])];
    const prevRelics = [...(this.state.relicsUnlocked ?? [])];
    const prevAch = [...(this.state.achievementsUnlocked ?? [])];
    // BUG-34 : reporter masteryCompleted pour empêcher le snowball mc_relic_6 à tick: 1 !
    const prevMastery = [...(this.state.masteryCompleted ?? [])];

    const nextPrestige = this.state.prestigeLevel + 1;
    const seed = newSeed ?? ((this.state.seed * 1664525 + 1013904223) >>> 0);
    this.tiles = generatePlanet(seed, this.state.planetSize, modifier);
    this.rng = new SeededRNG(seed);
    this.state = createNewGameState(this.tiles, this.rng, seed, this.state.planetSize, modifier, nextPrestige);
    this.state.previousColonies = prevColonies;
    this.state.endingsSeen = prevEndings;
    this.state.unlockedThemes = prevThemes;
    this.state.relicsUnlocked = prevRelics;
    this.state.achievementsUnlocked = prevAch;
    this.state.masteryCompleted = prevMastery;
    initCampaignState(this.state);
    ensureAnomaliesSeeded(this.state, this.tiles);
    this.powerRuntime = {
      brownoutTimerSec: this.state.brownoutTimerSec ?? 0,
      blackoutRemainingSec: this.state.blackoutRemainingSec ?? 0,
    };
    const mods = computeModifiers(this.state);
    this.state.availableContracts = this.state.availableContracts.filter((c) =>
      isContractAchievable(this.state, c.requirements)
    );
    if (this.state.availableContracts.length < 4) {
      this.state.availableContracts.push(
        ...generateContractBoard(this.state, this.rng, mods, 4 - this.state.availableContracts.length)
      );
    }
    this.lastPower = solvePowerGrid(this.state, this.tiles, mods, this.powerRuntime, 1, 0, 0, false);
    return true;
  }

  public getHQTileId(): number {
    if (this.state.hqTileId !== undefined && this.tiles[this.state.hqTileId]) {
      return this.state.hqTileId;
    }
    return this.getFirstBuildingTileId();
  }

  public getHQSunDot(sunAngleOverride?: number): number {
    const tid = this.getHQTileId();
    const tile = this.tiles[tid];
    if (!tile) return 1;
    const sunDir = getSunDirection(sunAngleOverride ?? this.state.sunAngle, this.state.planetModifier);
    return tile.normal[0] * sunDir[0] + tile.normal[1] * sunDir[1] + tile.normal[2] * sunDir[2];
  }

  public hasBackupStorageBeyondHQ(): boolean {
    for (const b of Object.values(this.state.buildings)) {
      if (BUILDING_MAP[b.typeId]?.storageMWh || BUILDING_MAP[b.typeId]?.isLaserRelay) return true;
    }
    return false;
  }

  public getFirstBuildingTileId(): number {
    const keys = Object.keys(this.state.buildings);
    if (keys.length > 0) return Number(keys[0]);
    return this.getHQTileId();
  }

  public getSuggestedTileForOnboarding(): number | null {
    const hqTid = this.state.hqTileId;
    const builtIds = Object.keys(this.state.buildings).map(Number);
    if (hqTid !== undefined && !builtIds.includes(hqTid)) builtIds.push(hqTid);
    const adjacentFree: number[] = [];
    for (const id of builtIds) {
      for (const nid of this.tiles[id]?.neighbors ?? []) {
        if (!this.state.buildings[nid] && nid !== hqTid && !adjacentFree.includes(nid)) {
          adjacentFree.push(nid);
        }
      }
    }
    if (adjacentFree.length === 0) {
      return this.tiles.find((t) => !this.state.buildings[t.id] && t.id !== hqTid)?.id ?? null;
    }
    if (this.state.onboardingStep === 0) {
      const siTile = adjacentFree.find((id) => this.tiles[id].biome === 'silicon_crater');
      if (siTile !== undefined) return siTile;
    }
    return adjacentFree[0];
  }

  public diagnoseBuilding(tileId: number): { status: 'ok' | 'warn' | 'err'; message: string } {
    if (this.state.hqTileId !== undefined && tileId === this.state.hqTileId && !this.state.buildings[tileId]) {
      return { status: 'ok', message: 'Noyau Q.G. opérationnel (+15 MW secours).' };
    }
    const b = this.state.buildings[tileId];
    if (!b) return { status: 'ok', message: '' };
    const def = BUILDING_MAP[b.typeId];
    if (!def) return { status: 'ok', message: '' };
    if (!b.enabled) return { status: 'warn', message: 'En veille manuelle — activez pour reprendre.' };
    if (b.integrity <= 0) return { status: 'err', message: 'Hors service (0 % intégrité) — réparez d’urgence.' };
    if (b.buildProgress < 1) return { status: 'ok', message: 'Assemblage orbital en cours...' };
    if (def.powerType === 'solar') {
      const sunDir = getSunDirection(this.state.sunAngle, this.state.planetModifier);
      const t = this.tiles[tileId];
      const dot = t.normal[0] * sunDir[0] + t.normal[1] * sunDir[1] + t.normal[2] * sunDir[2];
      if (dot <= 0) return { status: 'warn', message: 'Face nocturne : production solaire nulle (batteries actives).' };
    }
    if (def.powerDemandMW > 0 && (this.lastPower.tileTransmissionEff[tileId] ?? 0) <= 0.001) {
      return { status: 'err', message: 'Non raccordé au réseau — posez un Pylône HT ou un Solaire adjacent.' };
    }
    if (def.powerDemandMW > 0 && (this.lastPower.tilePowerRatio[tileId] ?? 0) < 0.5) {
      return { status: 'warn', message: 'Sous-alimenté — ajoutez de la production MW ou une Batterie.' };
    }
    if (b.localHeat > ECONOMY_CONFIG.thermal.localOverheatTemp) {
      return { status: 'err', message: 'Surchauffe (> 80 °C) : rendement -35 %. Posez une Tour Cryo voisine.' };
    }
    if (b.integrity < ECONOMY_CONFIG.maintenance.lowIntegrityThreshold) {
      return { status: 'warn', message: 'Intégrité < 50 % : rendement divisé par 2. Réparez la structure.' };
    }
    if (def.inputs) {
      if (b.typeId === 'telemetry_lab' && this.state.resources.micro < (def.inputs.micro ?? 0.015) * def.levelOutputMult[b.level - 1]) {
        return {
          status: 'warn',
          message: 'Ralenti (25 %) : Micro-Circuits épuisés — construisez une Fabrique µC.',
        };
      }
      for (const [res, amt] of Object.entries(def.inputs)) {
        if (amt && this.state.resources[res as ResourceId] < amt * 1.5) {
          return {
            status: 'warn',
            message: `Intrant faible : ${ECONOMY_CONFIG.resources[res as ResourceId].name}.`,
          };
        }
      }
    }
    return { status: 'ok', message: 'Fonctionnement nominal.' };
  }

  public getPreviewDelta(tileId: number, typeId: string): { mw: number; heat: number; prodText: string } {
    const def = BUILDING_MAP[typeId];
    const tile = this.tiles[tileId];
    if (!def || !tile) return { mw: 0, heat: 0, prodText: '—' };
    const mods = computeModifiers(this.state);
    const biomeBonus =
      def.preferredBiomes?.includes(tile.biome) && def.preferredBiomeBonus
        ? def.preferredBiomeBonus
        : 1;
    let mw = -def.powerDemandMW * mods.powerDemandMult;
    if (def.powerProdMW > 0) {
      mw = def.powerProdMW * biomeBonus * (def.powerType === 'solar' ? mods.solarProdMult : 1) * mods.energyProdBonus;
    }
    const heat = def.coolingOutput
      ? -def.coolingOutput * (tile.biome === 'cryo_pole' ? ECONOMY_CONFIG.thermal.polarCoolingBonus * mods.polarHeatpipeMult : 1)
      : def.heatOutput * mods.heatOutputMult;

    let prodText = 'Support réseau';
    if (def.outputs) {
      const entries = Object.entries(def.outputs).map(([k, v]) => {
        const val = (v ?? 0) * biomeBonus * 60;
        return `+${val.toFixed(1)} ${ECONOMY_CONFIG.resources[k as ResourceId].symbol}/cycle`;
      });
      prodText = entries.join(', ');
    } else if (def.sciencePerTick) {
      prodText = `+${(def.sciencePerTick * biomeBonus * mods.scienceMult * 60).toFixed(0)} Ω/cycle`;
    } else if (def.storageMWh) {
      prodText = `${Math.round(def.storageMWh * mods.batteryCapMult)} MWh stock`;
    } else if (def.powerProdMW > 0) {
      prodText = `+${mw.toFixed(0)} MW crête`;
    } else if (def.coolingOutput) {
      prodText = `${heat.toFixed(0)} °C dissipation`;
    }
    return { mw: Math.round(mw * 10) / 10, heat: Math.round(heat * 10) / 10, prodText };
  }
}

function createNewGameState(
  tiles: TileData[],
  rng: SeededRNG,
  seed: number,
  planetSize: 'standard' | 'large',
  planetModifier: GameState['planetModifier'],
  prestigeLevel: number
): GameState {
  const start = ECONOMY_CONFIG.startingState;
  const state: GameState = {
    saveVersion: 5,
    seed,
    planetSize,
    tick: 0,
    cycle: 0,
    sunAngle: 0.4,
    era: 1,
    doctrine: 'none',
    prestigeLevel,
    planetModifier,
    credits: start.credits,
    science: start.science,
    resources: { ...start.resources },
    storageCap: start.storageCap,
    globalHeat: 8,
    tileHeat: new Array(tiles.length).fill(0),
    buildings: {},
    unlockedTechs: [],
    factionReputation: { helios: 10, aegis: 10, vespera: 10 },
    contractStreak: 0,
    availableContracts: [],
    activeContracts: [],
    loans: [],
    market: createInitialMarket(),
    activeEvents: [],
    pendingDilemma: null,
    dysonStage: 0,
    dysonProgress: { fe: 0, si: 0, h2o: 0, tic: 0, micro: 0, d2: 0, qcore: 0, he3: 0 },
    dysonSustainedTicks: 0,
    onboardingStep: 0,
    autoSellThresholds: {},
    stats: {
      totalCreditsEarned: start.credits,
      totalCreditsSpent: 0,
      contractsCompleted: 0,
      blackoutsCount: 0,
      meteoritesIntercepted: 0,
      eraReachedTicks: { 1: 0 },
    },
    lastSavedAtMs: Date.now(),
  };

  // Placement groupé d'un Noyau Q.G. équatorial ensoleillé (BUG-33 : face diurne obligatoire sur tidally_locked !)
  let eqCandidates: TileData[];
  if (planetModifier === 'tidally_locked') {
    const fixedSun = getSunDirection(0, 'tidally_locked');
    const sunDotOf = (t: TileData) =>
      t.normal[0] * fixedSun[0] + t.normal[1] * fixedSun[1] + t.normal[2] * fixedSun[2];
    eqCandidates = tiles.filter((t) => {
      const d = sunDotOf(t);
      return d >= 0.45 && d <= 0.85 && (t.biome === 'basalt_plateau' || t.biome === 'regolith');
    });
    if (eqCandidates.length === 0) {
      eqCandidates = tiles.filter((t) => {
        const d = sunDotOf(t);
        return d >= 0.45 && d <= 0.85;
      });
    }
    if (eqCandidates.length === 0) {
      eqCandidates = tiles.slice().sort((a, b) => sunDotOf(b) - sunDotOf(a)).slice(0, 6);
    }
  } else {
    eqCandidates = tiles.filter(
      (t) => Math.abs(t.normal[1]) < 0.34 && (t.biome === 'basalt_plateau' || t.biome === 'regolith')
    );
  }
  const anchor = eqCandidates.length > 0 ? eqCandidates[rng.int(0, eqCandidates.length - 1)] : tiles[0];
  const anchorLon = Math.atan2(anchor.normal[2], anchor.normal[0]);
  // Placer le soleil ~70 s avant le premier coucher de soleil (selon ticksPerCycle)
  const ticksBeforeSunset = Math.min(70, Math.round(ECONOMY_CONFIG.ticksPerCycle * 0.39));
  const radBeforeSunset = (ticksBeforeSunset / ECONOMY_CONFIG.ticksPerCycle) * Math.PI * 2;
  state.sunAngle =
    planetModifier === 'tidally_locked'
      ? 0.35
      : (anchorLon + Math.PI / 2 - radBeforeSunset + Math.PI * 4) % (Math.PI * 2);
  state.hqTileId = anchor.id;
  state.hqStoredMWh = 8;
  state.firstDuskWarned = false;
  state.firstNightSurvived = false;
  state.hasSeenFirstNight = false;
  state.nightBlackoutsCount = 0;

  // Assigner chaque bâtiment de départ à une tuile voisine libre respectant preferredBiome en priorité (BUG-16)
  const neighborIds = anchor.neighbors.filter((nid) => nid !== anchor.id);
  const usedStart = new Set<number>();
  start.starterBuildings.forEach((sb, idx) => {
    const def = BUILDING_MAP[sb.typeId];
    if (!def) return;
    const freeNbrs = neighborIds.filter((nid) => !usedStart.has(nid));
    const preferred = freeNbrs.find((nid) => tiles[nid]?.biome === sb.preferredBiome);
    const tid = preferred ?? freeNbrs[0];
    if (tid === undefined) return;
    usedStart.add(tid);
    state.buildings[tid] = {
      uid: `starter_${idx}`,
      typeId: sb.typeId,
      tileId: tid,
      level: 1,
      integrity: 100,
      enabled: true,
      buildProgress: 1,
      storedMWh: def.storageMWh ? def.storageMWh * 0.65 : undefined,
      lastEfficiency: 1,
      localHeat: 4,
    };
  });

  const mods = computeModifiers(state);
  state.availableContracts = generateContractBoard(state, rng, mods, 4);
  return state;
}

const ERA_REQUIRED_CLIMAX: Record<number, string> = {
  2: 'm_1_10',
  3: 'm_2_09',
  4: 'm_3_09',
  5: 'm_4_08',
};

function checkEraTransitions(state: GameState, power: PowerGridSnapshot): void {
  if (state.era >= 5) return;
  const nextDef = ECONOMY_CONFIG.eras[state.era];
  if (!nextDef) return;
  // BAL-01 : Verrou strict anti-skip 1 Ère = 1 Acte (interdit tout saut Ère 2 → Ère 4)
  const requiredClimax = ERA_REQUIRED_CLIMAX[nextDef.era];
  if (requiredClimax && state.campaign && !state.campaign.completedMissionIds.includes(requiredClimax)) {
    return;
  }
  if (nextDef.reqProdMW && power.totalProductionMW < nextDef.reqProdMW) return;
  if (nextDef.reqCyclesSurvived && state.cycle < nextDef.reqCyclesSurvived) return;
  if (nextDef.reqNoBlackout && state.stats.blackoutsCount > 0) return;
  if (nextDef.reqTechCount && state.unlockedTechs.length < nextDef.reqTechCount) return;
  if (nextDef.reqDoctrine && state.doctrine === 'none') return;
  if (nextDef.reqMaxHeat && state.globalHeat > nextDef.reqMaxHeat) return;
  if (nextDef.reqSurplusMW && power.netFlowMW < nextDef.reqSurplusMW) return;
  if (nextDef.reqBuildingType === 'space_elevator' && !hasActiveSpaceElevator(state)) return;

  state.era = nextDef.era;
  state.stats.eraReachedTicks[state.era] = state.tick;
}

// Repère UI uniquement — les récompenses d'Acte I sont gérées exclusivement par campaign_engine.ts (BUG-16)
function updateOnboardingStep(state: GameState): void {
  const bList = Object.values(state.buildings);
  if (state.onboardingStep === 0 && bList.some((b) => b.typeId === 'silicon_drill')) {
    state.onboardingStep = 1;
  }
  if (state.onboardingStep === 1 && bList.some((b) => b.typeId === 'telemetry_lab')) {
    state.onboardingStep = 2;
  }
  if (state.onboardingStep === 2 && state.unlockedTechs.length >= 1) {
    state.onboardingStep = 3;
  }
  if (state.onboardingStep === 3 && state.stats.contractsCompleted >= 1) {
    state.onboardingStep = 4;
  }
  if (state.onboardingStep === 4 && bList.length >= 7) {
    state.onboardingStep = 5;
  }
}
