import type {
  AnomalyInstance,
  CampaignState,
  CrewTrust,
  DynamicOpState,
  EndingId,
  HudThemeId,
  PreviousColonyEcho,
} from './narrative_types';

export type ResourceId = 'fe' | 'si' | 'h2o' | 'tic' | 'micro' | 'd2' | 'qcore' | 'he3';
export type BiomeId =
  | 'regolith'
  | 'silicon_crater'
  | 'geothermal_rift'
  | 'cryo_pole'
  | 'basalt_plateau'
  | 'stratosphere_peak';
export type FactionId = 'helios' | 'aegis' | 'vespera';
export type DoctrineId = 'none' | 'heavy_industry' | 'cryo_balance' | 'orbital_arbitrage';
export type OverlayMode = 'standard' | 'thermal' | 'power' | 'biome';
export type PriorityTier = 1 | 2 | 3;

export interface TileData {
  id: number;
  normal: [number, number, number];
  lat: number;
  lon: number;
  neighbors: number[];
  biome: BiomeId;
  altitude: number;
  vertices: [number, number, number][];
  isPentagon: boolean;
}

export interface BuildingInstance {
  uid: string;
  typeId: string;
  tileId: number;
  level: 1 | 2 | 3;
  integrity: number;
  enabled: boolean;
  buildProgress: number;
  linkedTileId?: number;
  storedMWh?: number;
  lastEfficiency: number;
  localHeat: number;
}

export interface PowerGridSnapshot {
  totalProductionMW: number;
  totalDemandMW: number;
  totalLossMW: number;
  storedMWh: number;
  maxStorageMWh: number;
  netFlowMW: number;
  globalEfficiency: number;
  brownoutTimerSec: number;
  blackoutRemainingSec: number;
  tilePowerRatio: Float32Array;
  tileTransmissionEff: Float32Array;
  activeLinks: Array<{
    from: number;
    to: number;
    loadRatio: number;
    isLaser: boolean;
    flowKind: 'prod' | 'charge' | 'discharge' | 'laser';
  }>;
}

export interface MarketEntry {
  resource: ResourceId;
  price: number;
  equilibrium: number;
  history: number[];
  forecast: number[];
  playerSaturation: number;
}

export interface ActiveContract {
  id: string;
  faction: FactionId;
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  requirements: Partial<Record<ResourceId, number>>;
  delivered: Partial<Record<ResourceId, number>>;
  maxHeatConstraint?: number;
  minSurplusMW?: number;
  rewardCredits: number;
  rewardScience: number;
  rewardReputation: number;
  penaltyCredits: number;
  expiresAtTick: number;
  acceptedAtTick: number;
}

export interface ActiveDilemma {
  id: string;
  title: string;
  description: string;
  targetTileId?: number;
  triggeredAtTick: number;
  choices: Array<{
    id: string;
    label: string;
    effectSummary: string;
    requiredTechId?: string;
    requiredCredits?: number;
  }>;
}

export interface ColonyLogEntry {
  cycle: number;
  tick: number;
  text: string;
  speaker?: 'elena' | 'kaelen' | 'marek' | 'iris' | 'system';
}

export interface GameState {
  saveVersion: number;
  seed: number;
  planetSize: 'standard' | 'large';
  tick: number;
  cycle: number;
  sunAngle: number;
  era: 1 | 2 | 3 | 4 | 5;
  doctrine: DoctrineId;
  prestigeLevel: number;
  planetModifier: 'balanced' | 'tidally_locked' | 'volcanic' | 'cryo_desert';
  credits: number;
  science: number;
  resources: Record<ResourceId, number>;
  storageCap: number;
  globalHeat: number;
  tileHeat: number[];
  buildings: Record<number, BuildingInstance>;
  unlockedTechs: string[];
  factionReputation: Record<FactionId, number>;
  contractStreak: number;
  contractUidSeq?: number;
  contractSlotCooldowns?: number[];
  contractDeliveryLog?: Array<{ faction: FactionId; tick: number }>;
  availableContracts: ActiveContract[];
  activeContracts: ActiveContract[];
  loans: Array<{ id: string; remainingCredits: number; perCyclePayment: number; interestRate: number }>;
  market: Record<ResourceId, MarketEntry>;
  activeEvents: Array<{ id: string; type: string; targetTileId?: number; remainingTicks: number; severity: number }>;
  pendingDilemma: ActiveDilemma | null;
  dysonStage: 0 | 1 | 2 | 3 | 4 | 5;
  dysonProgress: Record<ResourceId, number>;
  dysonSustainedTicks: number;
  brownoutTimerSec?: number;
  blackoutRemainingSec?: number;
  hqTileId?: number;
  hqStoredMWh?: number;
  firstDuskWarned?: boolean;
  firstNightSurvived?: boolean;
  hasSeenFirstNight?: boolean;
  nightBlackoutsCount?: number;
  seenTransmissions?: string[];
  colonyLog?: ColonyLogEntry[];
  campaign?: CampaignState;
  masteryCompleted?: string[];
  dynamicOps?: DynamicOpState[];
  anomalies?: Record<string, AnomalyInstance>;
  relicsUnlocked?: string[];
  crewTrust?: CrewTrust;
  loreUnlocked?: string[];
  achievementsUnlocked?: string[];
  activeTheme?: HudThemeId;
  unlockedThemes?: HudThemeId[];
  previousColonies?: PreviousColonyEcho[];
  endingsSeen?: EndingId[];
  equatorialLoopFormed?: boolean;
  eclipseRemainingTicks?: number;
  eclipseSurvivedCount?: number;
  peakProdMW?: number;
  heatAccumSum?: number;
  heatAccumSamples?: number;
  salesCount?: number;
  salesAbove145Count?: number;
  anomaliesResolvedCount?: number;
  onboardingStep: number;
  autoSellThresholds: Partial<Record<ResourceId, number>>;
  stats: {
    totalCreditsEarned: number;
    totalCreditsSpent: number;
    contractsCompleted: number;
    blackoutsCount: number;
    meteoritesIntercepted: number;
    eraReachedTicks: Record<number, number>;
  };
  lastSavedAtMs: number;
}

// Structures de définition chargées depuis src/data/*.json
export interface BuildingDef {
  id: string;
  name: string;
  shortName: string;
  category: 'energy' | 'industry' | 'support';
  description: string;
  priorityTier: PriorityTier;
  unlockEra: 1 | 2 | 3 | 4 | 5;
  requiredTechId?: string;
  allowedBiomes: BiomeId[] | 'any';
  preferredBiomes?: BiomeId[];
  preferredBiomeBonus?: number;
  unique?: boolean;
  costCredits: number;
  costResources: Partial<Record<ResourceId, number>>;
  costInflationRate: number;
  upgradeCostMult: [number, number];
  powerProdMW: number;
  powerType?: 'solar' | 'geothermal' | 'fusion' | 'storm' | 'none';
  powerDemandMW: number;
  storageMWh?: number;
  chargeRateMW?: number;
  dischargeRateMW?: number;
  heatOutput: number;
  coolingOutput?: number;
  coolingRadius?: number;
  wearPerCycle: number;
  defenseRadius?: number;
  shieldRadius?: number;
  droneRadius?: number;
  droneRepairPerTick?: number;
  sciencePerTick?: number;
  transmissionLossOverride?: number;
  isLaserRelay?: boolean;
  isSpaceElevator?: boolean;
  isLaunchPad?: boolean;
  inputs?: Partial<Record<ResourceId, number>>;
  outputs?: Partial<Record<ResourceId, number>>;
  levelOutputMult: [number, number, number];
  levelPowerMult: [number, number, number];
}

export interface TechNodeDef {
  id: string;
  num: number;
  name: string;
  branch: 'energy' | 'industry' | 'thermal' | 'logistics' | 'economy' | 'doctrine';
  doctrine?: Exclude<DoctrineId, 'none'>;
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  x: number;
  y: number;
  costScience: number;
  costCredits: number;
  prereqs: string[];
  isKeystone?: boolean;
  effectSummary: string;
  modifiers: Record<string, number | boolean | string>;
}

export interface EventDef {
  id: string;
  type: string;
  name: string;
  description: string;
  minEra: 1 | 2 | 3 | 4 | 5;
  baseWeight: number;
  durationTicks: [number, number];
  severityRange: [number, number];
  solarMult?: number;
  stormBonusMW?: number;
  heatDelta?: number;
  wearMult?: number;
  meteorCount?: number;
  marketShockResource?: ResourceId | 'all';
  marketShockMult?: number;
  aurora?: boolean;
}

export interface DilemmaDef {
  id: string;
  title: string;
  description: string;
  minEra: 1 | 2 | 3 | 4 | 5;
  requiredDoctrine?: DoctrineId;
  choices: Array<{
    id: string;
    label: string;
    effectSummary: string;
    requiredTechId?: string;
    requiredCredits?: number;
    effects: {
      credits?: number;
      science?: number;
      heatDelta?: number;
      resources?: Partial<Record<ResourceId, number>>;
      reputation?: Partial<Record<FactionId, number>>;
      repairAll?: number;
      damageRandom?: number;
      spawnEventType?: string;
      marketBoostResource?: ResourceId;
      marketBoostMult?: number;
    };
  }>;
}

export interface EconomyConfig {
  ticksPerCycle: number;
  maxOfflineSeconds: number;
  planetRadius: number;
  startingState: {
    credits: number;
    science: number;
    storageCap: number;
    resources: Record<ResourceId, number>;
    starterBuildings: Array<{ typeId: string; preferredBiome: BiomeId }>;
  };
  resources: Record<
    ResourceId,
    {
      name: string;
      symbol: string;
      tier: 1 | 2 | 3;
      basePrice: number;
      color: string;
      ouTheta: number;
      ouSigma: number;
      saturationAlpha: number;
    }
  >;
  powerGrid: {
    baseEdgeLoss: number;
    htCableLoss: number;
    superconductorLoss: number;
    solarExponent: number;
    batteryBaseChargeEff: number;
    batteryTechChargeEff: number;
    brownoutRatioThreshold: number;
    brownoutTriggerTicks: number;
    blackoutDurationTicks: number;
    blackoutWearPenalty: number;
    cogenHeatToMWFactor: number;
    basePassiveCreditsPerCycle: number;
  };
  thermal: {
    neighborDiffusionRate: number;
    containmentReduction: number;
    localOverheatTemp: number;
    overheatEffMult: number;
    overheatWearMult: number;
    globalAmbientDecay: number;
    globalHeatScale: number;
    globalStormThreshold: number;
    globalCriticalThreshold: number;
    polarCoolingBonus: number;
    volcanicHeatMult: number;
    cryoHeatMult: number;
    passiveHeatReductionTech: number;
    magnetosphereHeatReduction: number;
  };
  maintenance: {
    lowIntegrityThreshold: number;
    lowIntegrityEffMult: number;
    repairCostCreditsPerIntegrity: number;
    repairCostTicPerIntegrity: number;
    droneRepairCostPerHP?: number;
    shieldWearReduction: number;
    regolithArmorReduction: number;
  };
  market: {
    historyLength: number;
    forecastSteps: number;
    minPriceMult: number;
    maxPriceMult: number;
    launchTaxCreditsBase: number;
    launchTaxD2PerUnit: number;
    launchCostReductionTech: number;
    buySpreadMult: number;
    saturationDecayPerCycle: number;
  };
  eras: Array<{
    era: 1 | 2 | 3 | 4 | 5;
    name: string;
    subtitle: string;
    reqProdMW?: number;
    reqCyclesSurvived?: number;
    reqNoBlackout?: boolean;
    reqTechCount?: number;
    reqMaxHeat?: number;
    reqBuildingType?: string;
    reqSurplusMW?: number;
    reqDoctrine?: boolean;
    reqExports?: number;
    trialName: string;
    trialDescription: string;
  }>;
  doctrines: Record<
    Exclude<DoctrineId, 'none'>,
    {
      name: string;
      subtitle: string;
      pros: string[];
      cons: string[];
      modifiers: Record<string, number>;
    }
  >;
  dysonStages: Array<{
    stage: 1 | 2 | 3 | 4 | 5;
    name: string;
    description: string;
    costCredits: number;
    costResources: Partial<Record<ResourceId, number>>;
    sustainedTicksReq: number;
    minSurplusMW: number;
  }>;
  prestige: {
    bonusPerLevel: number;
    modifiers: Record<
      GameState['planetModifier'],
      { name: string; description: string; solarMult: number; heatMult: number; stormMult: number; prodMult: number }
    >;
  };
  events: {
    minIntervalTicks: number;
    maxIntervalTicks: number;
    dilemmaIntervalTicks: number;
    eclipseDurationTicks?: number;
  };
}
