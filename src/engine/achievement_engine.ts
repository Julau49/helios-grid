import achievementsRaw from '../data/achievements.json';
import masteryRaw from '../data/mastery_challenges.json';
import type { AchievementDef, HudThemeId, MasteryChallengeDef, ThemeDef } from './narrative_types';
import { unlockRelic } from './relic_engine';
import type { GameState, PowerGridSnapshot } from './types';

const achData = achievementsRaw as { themes: ThemeDef[]; achievements: AchievementDef[] };
export const THEMES: ThemeDef[] = achData.themes;
export const THEME_MAP: Record<HudThemeId, ThemeDef> = Object.fromEntries(
  THEMES.map((t) => [t.id, t])
) as Record<HudThemeId, ThemeDef>;
export const ACHIEVEMENTS: AchievementDef[] = achData.achievements;
export const MASTERY_CHALLENGES: MasteryChallengeDef[] = masteryRaw as MasteryChallengeDef[];

export function unlockTheme(state: GameState, themeId: HudThemeId): void {
  if (!state.unlockedThemes) state.unlockedThemes = ['apollo'];
  if (!state.unlockedThemes.includes(themeId)) {
    state.unlockedThemes.push(themeId);
  }
}

export function stepMasteryAndAchievements(
  state: GameState,
  power: PowerGridSnapshot
): { newMastery: string[]; newAchievements: string[] } {
  if (!state.masteryCompleted) state.masteryCompleted = [];
  if (!state.achievementsUnlocked) state.achievementsUnlocked = [];
  if (!state.unlockedThemes) state.unlockedThemes = ['apollo'];

  const newMastery: string[] = [];
  const newAchievements: string[] = [];

  const buildingsCount = Object.keys(state.buildings).length;
  const hasTokamak = Object.values(state.buildings).some((b) => b.typeId === 'tokamak_fusion' && b.enabled);
  const lossPct = power.totalProductionMW > 0 ? (power.totalLossMW / power.totalProductionMW) * 100 : 100;
  const trust = state.crewTrust ?? { elena: 35, kaelen: 30, marek: 30, iris: 15 };
  const resolvedAnoms = state.anomaliesResolvedCount ?? 0;
  const relicsCount = (state.relicsUnlocked ?? []).length;

  // 18 Défis de Maîtrise
  for (const ch of MASTERY_CHALLENGES) {
    if (state.masteryCompleted.includes(ch.id)) continue;
    const o = ch.objective;
    let ok = false;
    switch (o.kind) {
      case 'equatorial_loop':
        ok = Boolean(state.equatorialLoopFormed);
        break;
      case 'loss_pct_below':
        ok = power.totalProductionMW >= 400 && lossPct < o.target;
        break;
      case 'meteors_intercepted':
        ok = state.stats.meteoritesIntercepted >= o.target;
        break;
      case 'tokamak_cold':
        ok = hasTokamak && state.globalHeat < o.target;
        break;
      case 'contract_streak':
        ok = state.contractStreak >= o.target;
        break;
      case 'high_market_sales':
        ok = (state.salesAbove145Count ?? 0) >= o.target;
        break;
      case 'buildings_total':
        ok = buildingsCount >= o.target;
        break;
      case 'tech_count':
        ok = state.unlockedTechs.length >= o.target;
        break;
      case 'anomalies_count':
        ok = resolvedAnoms >= o.target;
        break;
      case 'relics_count':
        ok = relicsCount >= o.target;
        break;
      case 'zero_blackout_era3':
        ok = state.era >= 3 && state.stats.blackoutsCount === 0;
        break;
      case 'trust_all_above':
        ok =
          trust.elena >= o.target &&
          trust.kaelen >= o.target &&
          trust.marek >= o.target &&
          trust.iris >= o.target;
        break;
      case 'dyson_complete':
        ok = state.dysonStage >= o.target;
        break;
      default:
        break;
    }
    if (ok) {
      state.masteryCompleted.push(ch.id);
      state.credits += ch.rewards.credits;
      state.stats.totalCreditsEarned += ch.rewards.credits;
      state.science += ch.rewards.science;
      if (ch.rewards.unlockRelicId) unlockRelic(state, ch.rewards.unlockRelicId);
      if (ch.rewards.unlockThemeId) unlockTheme(state, ch.rewards.unlockThemeId);
      newMastery.push(ch.id);
    }
  }

  // 20 Médailles d'Orbite
  const doneActs = state.campaign?.completedMissionIds ?? [];
  const checkAch: Array<[string, boolean]> = [
    ['ach_first_night', Boolean(state.firstNightSurvived)],
    ['ach_act_1', doneActs.includes('m_1_10')],
    ['ach_act_2', doneActs.includes('m_2_09')],
    ['ach_act_3', doneActs.includes('m_3_09')],
    ['ach_act_4', doneActs.includes('m_4_07')],
    ['ach_act_5', Boolean(state.campaign?.completedAll)],
    ['ach_equator', Boolean(state.equatorialLoopFormed)],
    ['ach_low_loss', power.totalProductionMW >= 400 && lossPct < 1],
    ['ach_cold_tokamak', hasTokamak && state.globalHeat < 35],
    ['ach_laser_sky', state.stats.meteoritesIntercepted >= 10],
    ['ach_market_wolf', (state.salesAbove145Count ?? 0) >= 3],
    ['ach_contract_chain', state.contractStreak >= 8],
    ['ach_trust_elena', trust.elena >= 75],
    ['ach_trust_kaelen', trust.kaelen >= 75],
    ['ach_trust_marek', trust.marek >= 75],
    ['ach_anomaly_3', resolvedAnoms >= 3],
    ['ach_anomaly_6', resolvedAnoms >= 6],
    ['ach_relic_5', relicsCount >= 5],
    ['ach_tech_25', state.unlockedTechs.length >= 25],
    ['ach_secret_end', (state.endingsSeen ?? []).includes('equation')],
  ];

  for (const [id, ok] of checkAch) {
    if (!ok || state.achievementsUnlocked.includes(id)) continue;
    state.achievementsUnlocked.push(id);
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def?.unlockThemeId) unlockTheme(state, def.unlockThemeId);
    newAchievements.push(id);
  }

  // Déblocages thèmes additionnels sur confiance >= 70
  if (trust.kaelen >= 70) unlockTheme(state, 'aegis');
  if (trust.marek >= 70) unlockTheme(state, 'vespera');

  return { newMastery, newAchievements };
}
