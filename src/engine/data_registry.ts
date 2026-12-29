import economyConfigRaw from '../data/economy_config.json';
import buildingsRaw from '../data/buildings.json';
import techTreeRaw from '../data/tech_tree.json';
import factionsRaw from '../data/factions_contracts.json';
import eventsRaw from '../data/events.json';
import dilemmasRaw from '../data/dilemmas.json';
import type {
  BuildingDef,
  DilemmaDef,
  EconomyConfig,
  EventDef,
  FactionId,
  ResourceId,
  TechNodeDef,
} from './types';

export interface ContractTemplate {
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  requirements: Partial<Record<ResourceId, number>>;
  maxHeatConstraint?: number;
  minSurplusMW?: number;
  rewardCredits: number;
  rewardScience: number;
  rewardReputation: number;
  penaltyCredits: number;
  durationCycles: number;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  tagline: string;
  color: string;
  focus: string;
  templates: ContractTemplate[];
}

export interface LoanOffer {
  id: string;
  name: string;
  amount: number;
  cycles: number;
  interestRate: number;
  minEra: number;
}

export interface FactionsConfig {
  factions: Record<FactionId, FactionDef>;
  streakBonusPerContract: number;
  maxStreakBonusBase: number;
  maxStreakBonusTech: number;
  loanOffers: LoanOffer[];
}

export const ECONOMY_CONFIG = economyConfigRaw as unknown as EconomyConfig;
export const BUILDINGS: BuildingDef[] = buildingsRaw as unknown as BuildingDef[];
export const BUILDING_MAP: Record<string, BuildingDef> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b])
);

export const TECH_TREE: TechNodeDef[] = techTreeRaw as unknown as TechNodeDef[];
export const TECH_MAP: Record<string, TechNodeDef> = Object.fromEntries(
  TECH_TREE.map((t) => [t.id, t])
);

export const FACTIONS_CONFIG = factionsRaw as unknown as FactionsConfig;
export const EVENTS: EventDef[] = eventsRaw as unknown as EventDef[];
export const DILEMMAS: DilemmaDef[] = dilemmasRaw as unknown as DilemmaDef[];

export const ALL_RESOURCES: ResourceId[] = [
  'fe',
  'si',
  'h2o',
  'tic',
  'micro',
  'd2',
  'qcore',
  'he3',
];

export const BIOME_LABELS: Record<string, { name: string; bonus: string; color: string }> = {
  regolith: { name: 'Régolithe Ferreux', bonus: '+35 % Extracteur Fe', color: '#72492E' },
  silicon_crater: { name: 'Cratère Silicium', bonus: '+40 % Foreuse Si / +20 % Labo', color: '#3A4E63' },
  geothermal_rift: { name: 'Faille Géothermique', bonus: 'Centrales Géothermiques', color: '#B5381A' },
  cryo_pole: { name: 'Calotte Cryo-Polaire', bonus: '+50 % Glace / ×2 Tours Cryo', color: '#9AD1E8' },
  basalt_plateau: { name: 'Plateau Basaltique', bonus: '+15 % Solaire & Fonderies', color: '#2A313D' },
  stratosphere_peak: { name: 'Pic Stratosphérique', bonus: '+35 % Hélium-3 / Relais Laser', color: '#4B5568' },
};
