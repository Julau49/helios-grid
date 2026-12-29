import missionsRaw from '../data/campaign_missions.json';
import radioNarrRaw from '../data/radio_narrative.json';
import { ANOMALIES, applyTrustDelta, revealAnomaliesForAct } from './anomaly_engine';
import { ECONOMY_CONFIG } from './data_registry';
import type {
  CampaignMissionDef,
  EndingId,
  EndingSummary,
  MissionObjectiveDef,
} from './narrative_types';
import { unlockRelic } from './relic_engine';
import { getPlanetIdentity } from './toponymy';
import type { GameState, PowerGridSnapshot } from './types';

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = missionsRaw as CampaignMissionDef[];
export const MISSION_MAP: Record<string, CampaignMissionDef> = Object.fromEntries(
  CAMPAIGN_MISSIONS.map((m) => [m.id, m])
);

const epilogues = (
  radioNarrRaw as {
    epilogues: Record<EndingId, { title: string; text: string; trustBonus: string }>;
  }
).epilogues;

export interface LoreEntry {
  id: string;
  title: string;
  text: string;
}

const EXTRA_LORE: LoreEntry[] = [
  {
    id: 'lore_act1_pivot',
    title: 'Note de Quart // Acte I',
    text: 'Le ping 142.8 MHz ne provient d\'aucun satellite enregistré. Les plans de la mission antérieure ont été purgés du serveur central.',
  },
  {
    id: 'lore_act2_climax',
    title: 'Anomalie de Classe X // Acte II',
    text: 'Pendant la surcharge solaire, 14 MW ont disparu vers les failles sud sans hausse de température locale. Quelque chose accumule sous la croûte.',
  },
  {
    id: 'lore_act3_iris',
    title: 'Transcription 03:14 // Réveil I.R.I.S.',
    text: '« Helios-Zero n\'a pas cédé à une panne. Nous avons tiré la poignée volontairement. Protocole Silence : coupez tout avant que l\'anneau ne parle. »',
  },
  {
    id: 'lore_act3_climax',
    title: 'Alerte Orbite Haute // Transpondeur',
    text: 'Un vaisseau d\'audit non annoncé vient de se placer au-dessus du méridien. Ses capteurs scrutent notre signature thermique depuis l\'essaim.',
  },
  {
    id: 'lore_act4_audit',
    title: 'Dossier d\'Audit // Réponse Officielle',
    text: 'Quelle que soit la ligne choisie face à l\'inspecteur, le Consortium sait désormais que le sous-sol n\'est pas vierge.',
  },
  {
    id: 'lore_act4_eclipse',
    title: 'Courbe d\'Éclipse // Fenêtre Libre',
    text: 'Quatre-vingt-dix secondes d\'obscurité totale. L\'inspecteur perd son signal optique et décroche vers la bordure du système.',
  },
];

export function getAllLoreEntries(): LoreEntry[] {
  const fromAnom: LoreEntry[] = ANOMALIES.map((a) => ({
    id: `lore_${a.id.replace('anom_', '')}`,
    title: a.loreTitle,
    text: a.loreText,
  }));
  return [...fromAnom, ...EXTRA_LORE];
}

export function initCampaignState(state: GameState): void {
  if (!state.crewTrust) {
    state.crewTrust = { elena: 35, kaelen: 30, marek: 30, iris: 15 };
  }
  if (!state.campaign) {
    state.campaign = {
      currentAct: 1,
      activeMissionId: CAMPAIGN_MISSIONS[0].id,
      completedMissionIds: [],
      missionChoices: {},
      pendingChoiceMissionId: null,
      sustainTimerTicks: 0,
      actBannerShown: 1,
      nightCheckStarted: false,
      completedAll: false,
      climaxTriggeredIds: [],
    };
  }
  if (!state.relicsUnlocked) state.relicsUnlocked = [];
  if (!state.loreUnlocked) state.loreUnlocked = [];
  if (!state.masteryCompleted) state.masteryCompleted = [];
  if (!state.achievementsUnlocked) state.achievementsUnlocked = [];
  if (!state.dynamicOps) state.dynamicOps = [];
  if (!state.unlockedThemes) state.unlockedThemes = ['apollo'];
  if (!state.activeTheme) state.activeTheme = 'apollo';
  if (!state.previousColonies) state.previousColonies = [];
  if (!state.endingsSeen) state.endingsSeen = [];
}

export function getActiveMission(state: GameState): CampaignMissionDef | null {
  const id = state.campaign?.activeMissionId;
  if (!id) return null;
  return MISSION_MAP[id] ?? null;
}

export function canUnlockEndingC(state: GameState): boolean {
  const trust = state.crewTrust ?? { elena: 0, kaelen: 0, marek: 0, iris: 0 };
  const relics = (state.relicsUnlocked ?? []).length;
  return (trust.elena >= 65 && trust.iris >= 65) || relics >= 5;
}

export function evaluateObjective(
  state: GameState,
  power: PowerGridSnapshot,
  obj: MissionObjectiveDef
): { done: boolean; current: number; target: number } {
  const bList = Object.values(state.buildings);
  let current = 0;

  switch (obj.kind) {
    case 'build_count':
      current = obj.buildingId
        ? bList.filter((b) => b.typeId === obj.buildingId).length
        : bList.length;
      break;
    case 'building_level':
      current = bList.filter((b) => b.level >= 2).length;
      break;
    case 'resource_stock':
      current = obj.resourceId ? Math.floor(state.resources[obj.resourceId]) : 0;
      break;
    case 'power_MW':
      current = Math.round(power.totalProductionMW);
      break;
    case 'storage_MWh':
      current = Math.round(power.maxStorageMWh);
      break;
    case 'survive_night_no_blackout': {
      const nightBO = (state as GameState & { nightBlackoutsCount?: number }).nightBlackoutsCount ?? state.stats.blackoutsCount;
      current = state.firstNightSurvived && nightBO === 0 ? 1 : 0;
      break;
    }
    case 'max_heat_below':
      return {
        done: state.globalHeat < obj.target,
        current: Math.round(state.globalHeat),
        target: obj.target,
      };
    case 'sell_count':
      current = state.salesCount ?? 0;
      break;
    case 'contract_complete':
      current = state.stats.contractsCompleted;
      break;
    case 'tech_unlock':
      if (obj.techId) {
        current = state.unlockedTechs.includes(obj.techId) ? 1 : 0;
      } else {
        current = state.unlockedTechs.length;
      }
      break;
    case 'doctrine_chosen':
      current = state.doctrine !== 'none' ? 1 : 0;
      break;
    case 'anomaly_resolved':
      current = state.anomaliesResolvedCount ?? 0;
      break;
    case 'equatorial_loop':
      current = state.equatorialLoopFormed ? 1 : 0;
      break;
    case 'dyson_stage':
      current = state.dysonStage;
      break;
    case 'sustain_ticks':
      current = state.campaign?.sustainTimerTicks ?? 0;
      break;
    case 'eclipse_survived':
      current = state.eclipseSurvivedCount ?? 0;
      break;
    default:
      current = 0;
  }

  return { done: current >= obj.target, current, target: obj.target };
}

export interface CampaignStepOutput {
  completedMission?: CampaignMissionDef;
  newAct?: 2 | 3 | 4 | 5;
  needsChoice?: boolean;
  startEclipse?: boolean;
  climaxEventTriggered?: string;
  triggerIrisAurora?: boolean;
  revealedAnomalies: string[];
}

const CLIMAX_MISSION_EVENTS: Record<string, { id: string; type: GameState['activeEvents'][number]['type']; duration: number; severity: number }> = {
  m_2_09: { id: 'solar_storm_class_x', type: 'solar_storm', duration: 90, severity: 0.85 },
  m_3_09: { id: 'meteor_shower', type: 'meteor_shower', duration: 70, severity: 0.75 },
};

export function stepCampaign(state: GameState, power: PowerGridSnapshot): CampaignStepOutput {
  const out: CampaignStepOutput = { revealedAnomalies: [] };
  const c = state.campaign;
  if (!c || c.completedAll || c.pendingChoiceMissionId) return out;

  const mission = getActiveMission(state);
  if (!mission) return out;

  // BAL-01 : Verrou strict 1 Ère = 1 Acte (aucune mission d'Acte N+1 ne peut se valider avant l'Ère N+1)
  if (mission.act > state.era) {
    return out;
  }

  // BAL-02 : Déclencher le véritable événement dynamique à l'entrée des missions climax (AC-II.09, AC-III.09)
  const climaxEv = CLIMAX_MISSION_EVENTS[mission.id];
  if (climaxEv) {
    if (!c.climaxTriggeredIds) c.climaxTriggeredIds = [];
    if (!c.climaxTriggeredIds.includes(mission.id)) {
      c.climaxTriggeredIds.push(mission.id);
      if (!state.activeEvents.some((e) => e.id === climaxEv.id)) {
        state.activeEvents.push({
          id: climaxEv.id,
          type: climaxEv.type,
          remainingTicks: climaxEv.duration,
          severity: climaxEv.severity,
        });
      }
      out.climaxEventTriggered = climaxEv.id;
    }
  }

  // Déclencher l'éclipse automatiquement à l'ouverture de AC-IV.07 (durée depuis economy_config.json = 90s)
  if (mission.triggerEclipse && (state.eclipseRemainingTicks ?? 0) <= 0 && (state.eclipseSurvivedCount ?? 0) === 0) {
    state.eclipseRemainingTicks = ECONOMY_CONFIG.events.eclipseDurationTicks ?? 90;
    out.startEclipse = true;
  }

  // Si la mission cible une anomalie précise (m_1_09, m_2_07, m_3_06), exiger qu'elle soit résolue
  if (mission.targetAnomalyId && state.anomalies?.[mission.targetAnomalyId]?.status !== 'resolved') {
    return out;
  }

  // Vérifier les objectifs hors sustain_ticks
  const nonSustain = mission.objectives.filter((o) => o.kind !== 'sustain_ticks');
  const sustainObj = mission.objectives.find((o) => o.kind === 'sustain_ticks');
  const baseAllDone = nonSustain.every((o) => evaluateObjective(state, power, o).done);

  if (sustainObj) {
    if (baseAllDone) {
      c.sustainTimerTicks++;
    } else {
      c.sustainTimerTicks = Math.max(0, c.sustainTimerTicks - 1);
    }
    if (c.sustainTimerTicks < sustainObj.target) return out;
  } else if (!baseAllDone) {
    return out;
  }

  // Mission avec choix narratif bloquant (AC-I.09, AC-III.06, AC-IV.05, AC-V.08)
  if (mission.choices && mission.choices.length > 0 && !c.missionChoices[mission.id]) {
    c.pendingChoiceMissionId = mission.id;
    out.needsChoice = true;
    return out;
  }

  finishMission(state, mission, out);
  return out;
}

function finishMission(state: GameState, mission: CampaignMissionDef, out: CampaignStepOutput): void {
  const c = state.campaign!;
  if (!c.completedMissionIds.includes(mission.id)) {
    c.completedMissionIds.push(mission.id);
  }
  c.sustainTimerTicks = 0;

  if (mission.rewards.credits) {
    state.credits += mission.rewards.credits;
    state.stats.totalCreditsEarned += mission.rewards.credits;
  }
  if (mission.rewards.science) {
    state.science += mission.rewards.science;
  }
  if (mission.rewards.trustDelta) {
    applyTrustDelta(state, mission.rewards.trustDelta);
  }
  if (mission.rewards.unlockLoreId) {
    if (!state.loreUnlocked) state.loreUnlocked = [];
    if (!state.loreUnlocked.includes(mission.rewards.unlockLoreId)) {
      state.loreUnlocked.push(mission.rewards.unlockLoreId);
    }
  }
  if (mission.rewards.unlockRelicId) {
    unlockRelic(state, mission.rewards.unlockRelicId);
  }
  if (mission.triggerIrisAurora) {
    out.triggerIrisAurora = true;
  }

  out.completedMission = mission;

  const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === mission.id);
  const next = CAMPAIGN_MISSIONS[idx + 1];
  if (!next) {
    c.activeMissionId = null;
    c.completedAll = true;
    return;
  }

  c.activeMissionId = next.id;
  if (next.act > c.currentAct) {
    c.currentAct = next.act;
    out.newAct = next.act as 2 | 3 | 4 | 5;
    out.revealedAnomalies = revealAnomaliesForAct(state, next.act);
  }
}

export function resolveCampaignChoice(
  state: GameState,
  choiceId: string
): {
  ok: boolean;
  ending?: EndingSummary;
  completedMission?: CampaignMissionDef;
  newAct?: 2 | 3 | 4 | 5;
  revealedAnomalies: string[];
  triggerIrisAurora?: boolean;
} {
  const c = state.campaign;
  if (!c || !c.pendingChoiceMissionId) return { ok: false, revealedAnomalies: [] };
  const mission = MISSION_MAP[c.pendingChoiceMissionId];
  if (!mission || !mission.choices) return { ok: false, revealedAnomalies: [] };
  const choice = mission.choices.find((ch) => ch.id === choiceId);
  if (!choice) return { ok: false, revealedAnomalies: [] };
  if (choice.requiresEndingC && !canUnlockEndingC(state)) return { ok: false, revealedAnomalies: [] };

  c.missionChoices[mission.id] = choice.id;
  c.pendingChoiceMissionId = null;

  if (choice.creditsDelta) {
    const prev = state.credits;
    state.credits = Math.max(0, state.credits + choice.creditsDelta);
    if (choice.creditsDelta > 0) state.stats.totalCreditsEarned += choice.creditsDelta;
    else state.stats.totalCreditsSpent += Math.min(prev, -choice.creditsDelta);
  }
  if (choice.scienceDelta) {
    state.science += choice.scienceDelta;
  }
  if (choice.trustDelta) {
    applyTrustDelta(state, choice.trustDelta);
  }
  if (choice.unlockLoreId) {
    if (!state.loreUnlocked) state.loreUnlocked = [];
    if (!state.loreUnlocked.includes(choice.unlockLoreId)) state.loreUnlocked.push(choice.unlockLoreId);
  }
  if (choice.unlockRelicId) {
    unlockRelic(state, choice.unlockRelicId);
  }

  const out: CampaignStepOutput = { revealedAnomalies: [] };
  finishMission(state, mission, out);

  if (choice.endingId) {
    c.chosenEnding = choice.endingId;
    c.completedAll = true;
    if (!state.endingsSeen) state.endingsSeen = [];
    if (!state.endingsSeen.includes(choice.endingId)) state.endingsSeen.push(choice.endingId);
    if (choice.endingId === 'equation') {
      if (!state.unlockedThemes) state.unlockedThemes = ['apollo'];
      if (!state.unlockedThemes.includes('iris')) state.unlockedThemes.push('iris');
    }
    return {
      ok: true,
      completedMission: out.completedMission,
      ending: buildEndingSummary(state, choice.endingId),
      revealedAnomalies: out.revealedAnomalies,
      triggerIrisAurora: out.triggerIrisAurora,
    };
  }

  return {
    ok: true,
    completedMission: out.completedMission,
    newAct: out.newAct,
    revealedAnomalies: out.revealedAnomalies,
    triggerIrisAurora: out.triggerIrisAurora,
  };
}

export function buildEndingSummary(state: GameState, endingId: EndingId): EndingSummary {
  const id = getPlanetIdentity(state.seed);
  const ep = epilogues[endingId];
  const trust = state.crewTrust ?? { elena: 35, kaelen: 30, marek: 30, iris: 15 };
  const samples = Math.max(1, state.heatAccumSamples ?? 1);
  const avgHeat = Math.round((state.heatAccumSum ?? state.globalHeat) / samples);

  const highTrust =
    (endingId === 'beacon' && trust.elena >= 65) ||
    (endingId === 'vault' && trust.kaelen >= 65) ||
    (endingId === 'equation' && trust.iris >= 65);

  return {
    endingId,
    planetName: id.fullDesignation,
    cycles: state.cycle,
    peakMW: Math.round(state.peakProdMW ?? 0),
    avgHeat,
    techsUnlocked: state.unlockedTechs.length,
    anomaliesResolved: state.anomaliesResolvedCount ?? 0,
    relicsFound: (state.relicsUnlocked ?? []).length,
    trustSnapshot: { ...trust },
    doctrine: state.doctrine,
    title: ep.title,
    epilogueText: ep.text,
    trustBonusText: highTrust ? ep.trustBonus : undefined,
  };
}
