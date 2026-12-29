import type { BiomeId, DoctrineId, FactionId, ResourceId } from './types';

export type NarrativeSpeakerId = 'elena' | 'kaelen' | 'marek' | 'iris';
export type HudThemeId = 'apollo' | 'aegis' | 'vespera' | 'iris';
export type EndingId = 'beacon' | 'vault' | 'equation';

export type ObjectiveKind =
  | 'build_count'
  | 'building_level'
  | 'resource_stock'
  | 'power_MW'
  | 'storage_MWh'
  | 'survive_night_no_blackout'
  | 'max_heat_below'
  | 'sell_count'
  | 'contract_complete'
  | 'tech_unlock'
  | 'doctrine_chosen'
  | 'anomaly_resolved'
  | 'equatorial_loop'
  | 'dyson_stage'
  | 'sustain_ticks'
  | 'target_region'
  | 'eclipse_survived';

export interface MissionObjectiveDef {
  kind: ObjectiveKind;
  target: number;
  buildingId?: string;
  resourceId?: ResourceId;
  techId?: string;
  regionIndex?: number; // 0..4
  biome?: BiomeId;
  label: string;
}

export interface MissionChoiceDef {
  id: string;
  label: string;
  summary: string;
  trustDelta?: Partial<Record<NarrativeSpeakerId, number>>;
  reputationDelta?: Partial<Record<FactionId, number>>;
  creditsDelta?: number;
  scienceDelta?: number;
  unlockLoreId?: string;
  unlockRelicId?: string;
  endingId?: EndingId;
  requiresEndingC?: boolean;
}

export interface CampaignRewardDef {
  credits?: number;
  science?: number;
  reputation?: Partial<Record<FactionId, number>>;
  trustDelta?: Partial<Record<NarrativeSpeakerId, number>>;
  unlockLoreId?: string;
  unlockRelicId?: string;
}

export interface MissionHintContext {
  buildingTypeId?: string;
  biomeIds?: BiomeId[];
  techId?: string;
  resourceId?: ResourceId;
  uiTarget?: 'tile' | 'tech' | 'market' | 'contracts' | 'doctrine' | 'dyson' | 'anomaly' | 'mission_choice';
}

export interface CampaignMissionDef {
  id: string;
  act: 1 | 2 | 3 | 4 | 5;
  order: number;
  code: string;
  title: string;
  type: 'story' | 'branch' | 'climax';
  speaker: NarrativeSpeakerId;
  briefing: string;
  completionText: string;
  actionLabel?: string;
  howToSteps?: string[];
  whyItMatters?: string;
  hintContext?: MissionHintContext;
  objectives: MissionObjectiveDef[];
  targetRegionIndex?: number;
  targetAnomalyId?: string;
  triggerEclipse?: boolean;
  triggerIrisAurora?: boolean;
  rewards: CampaignRewardDef;
  choices?: MissionChoiceDef[];
}

export interface CampaignState {
  currentAct: 1 | 2 | 3 | 4 | 5;
  activeMissionId: string | null;
  completedMissionIds: string[];
  missionChoices: Record<string, string>; // missionId -> choiceId
  pendingChoiceMissionId: string | null;
  sustainTimerTicks: number;
  actBannerShown: number;
  nightCheckStarted: boolean;
  completedAll: boolean;
  chosenEnding?: EndingId;
  climaxTriggeredIds?: string[];
}

export interface MasteryChallengeDef {
  id: string;
  code: string;
  title: string;
  description: string;
  objective: MissionObjectiveDef | {
    kind:
      | 'loss_pct_below'
      | 'meteors_intercepted'
      | 'tokamak_cold'
      | 'contract_streak'
      | 'high_market_sales'
      | 'tech_count'
      | 'anomalies_count'
      | 'relics_count'
      | 'dyson_complete'
      | 'buildings_total'
      | 'trust_all_above'
      | 'zero_blackout_era3';
    target: number;
    label: string;
  };
  rewards: {
    credits: number;
    science: number;
    unlockRelicId?: string;
    unlockThemeId?: HudThemeId;
  };
}

export interface DynamicOpState {
  id: string;
  regionIndex: number;
  regionName: string;
  tileId?: number;
  kind: 'cool_tile' | 'export_burst' | 'polar_boost' | 'power_surplus' | 'repair_sector';
  title: string;
  description: string;
  targetValue: number;
  progressValue: number;
  expiresAtTick: number;
  rewardCredits: number;
  rewardScience: number;
  rewardTrustSpeaker: NarrativeSpeakerId;
}

export interface AnomalyChoiceDef {
  id: string;
  label: string;
  summary: string;
  creditsDelta?: number;
  scienceDelta?: number;
  heatDelta?: number;
  trustDelta?: Partial<Record<NarrativeSpeakerId, number>>;
  unlockLoreId?: string;
  unlockRelicId?: string;
  resultText: string;
}

export interface AnomalyDef {
  id: string;
  code: string;
  title: string;
  actReveal: 1 | 2 | 3 | 4 | 5;
  preferredBiomes: BiomeId[];
  costCredits: number;
  durationSec: number;
  summary: string;
  loreTitle: string;
  loreText: string;
  choices: AnomalyChoiceDef[];
}

export interface AnomalyInstance {
  id: string;
  tileId: number;
  revealed: boolean;
  status: 'hidden' | 'discovered' | 'scanning' | 'awaiting_choice' | 'resolved';
  scanStartedAtTick?: number;
  scanEndsAtTick?: number;
  resolvedChoiceId?: string;
}

export interface RelicDef {
  id: string;
  code: string;
  name: string;
  description: string;
  sourceHint: string;
  color: string;
  modifiers: {
    lineLossReduction?: number;      // e.g. 0.08 = -8% pertes
    batteryNightBonus?: number;      // e.g. 0.12 = +12% cap/rendement
    anomalyScienceMult?: number;     // e.g. 0.15 = +15% science anomalies
    droneSpeedMult?: number;         // e.g. 0.10 = +10% vitesse drones
    solarBonus?: number;             // e.g. 0.06
    heatReduction?: number;          // e.g. 0.06
    tradeBonus?: number;             // e.g. 0.08
    repairDiscount?: number;         // e.g. 0.15
    eclipseResilience?: number;      // e.g. 0.15
    dysonDiscount?: number;          // e.g. 0.08
  };
}

export interface AchievementDef {
  id: string;
  code: string;
  title: string;
  description: string;
  category: 'campagne' | 'grille' | 'science' | 'diplomatie';
  unlockThemeId?: HudThemeId;
}

export interface ThemeDef {
  id: HudThemeId;
  name: string;
  subtitle: string;
  unlockRequirement: string;
  amber: string;
  ivory: string;
  panel: string;
  line: string;
}

export interface PreviousColonyEcho {
  planetName: string;
  sectorName: string;
  endingId: EndingId;
  cycles: number;
  peakMW: number;
  avgHeat: number;
  doctrine: DoctrineId;
  finishedAtMs: number;
}

export interface NarrativeRadioDef {
  id: string;
  speaker: NarrativeSpeakerId;
  trigger: string;
  once: boolean;
  cooldownTicks?: number;
  text: string;
  actMin?: number;
  irisAurora?: boolean;
}

export interface CrewTrust {
  elena: number;
  kaelen: number;
  marek: number;
  iris: number;
}

export interface EndingSummary {
  endingId: EndingId;
  planetName: string;
  cycles: number;
  peakMW: number;
  avgHeat: number;
  techsUnlocked: number;
  anomaliesResolved: number;
  relicsFound: number;
  trustSnapshot: CrewTrust;
  doctrine: DoctrineId;
  title: string;
  epilogueText: string;
  trustBonusText?: string;
}
