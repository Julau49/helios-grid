import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MISSIONS } from '../src/engine/campaign_engine';
import { BIOME_LABELS, BUILDING_MAP, ECONOMY_CONFIG, TECH_MAP } from '../src/engine/data_registry';
import { findBestEligibleTile } from '../src/engine/mission_guidance';
import { useGameStore } from '../src/store/useGameStore';

const VALID_BIOMES = new Set(Object.keys(BIOME_LABELS));
const VALID_RESOURCES = new Set(Object.keys(ECONOMY_CONFIG.resources));
const VALID_UI_TARGETS = new Set([
  'tile',
  'tech',
  'market',
  'contracts',
  'doctrine',
  'dyson',
  'anomaly',
  'mission_choice',
]);

describe('Clarté pédagogique des missions & espace mobile (v3.1)', () => {
  it('valide les champs pédagogiques des 44 missions (title, actionLabel, howToSteps, whyItMatters)', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(44);

    for (const m of CAMPAIGN_MISSIONS) {
      const words = m.title.trim().split(/\s+/).filter(Boolean);
      expect(
        words.length >= 2 || m.title.trim().length >= 8,
        `${m.id}: title trop court/ambigu ("${m.title}")`
      ).toBe(true);

      expect(m.actionLabel, `${m.id}: actionLabel manquant`).toBeTruthy();
      expect(
        (m.actionLabel ?? '').trim().length,
        `${m.id}: actionLabel < 16 caractères ("${m.actionLabel}")`
      ).toBeGreaterThanOrEqual(16);

      expect(Array.isArray(m.howToSteps), `${m.id}: howToSteps doit être un tableau`).toBe(true);
      expect(m.howToSteps!.length, `${m.id}: howToSteps doit contenir 2 à 4 étapes`).toBeGreaterThanOrEqual(2);
      expect(m.howToSteps!.length, `${m.id}: howToSteps doit contenir 2 à 4 étapes`).toBeLessThanOrEqual(4);
      for (const step of m.howToSteps!) {
        expect(step.trim().length, `${m.id}: étape vide dans howToSteps`).toBeGreaterThan(0);
      }

      expect(m.whyItMatters, `${m.id}: whyItMatters manquant`).toBeTruthy();
      expect((m.whyItMatters ?? '').trim().length, `${m.id}: whyItMatters vide`).toBeGreaterThan(8);
    }
  });

  it('valide 100 % des références hintContext (zéro ID mort)', () => {
    for (const m of CAMPAIGN_MISSIONS) {
      const hc = m.hintContext;
      if (!hc) continue;
      if (hc.buildingTypeId) {
        expect(BUILDING_MAP[hc.buildingTypeId], `${m.id}: buildingTypeId invalide "${hc.buildingTypeId}"`).toBeDefined();
      }
      if (hc.techId) {
        expect(TECH_MAP[hc.techId], `${m.id}: techId invalide "${hc.techId}"`).toBeDefined();
      }
      if (hc.biomeIds) {
        expect(hc.biomeIds.length, `${m.id}: biomeIds ne doit pas être vide`).toBeGreaterThan(0);
        for (const b of hc.biomeIds) {
          expect(VALID_BIOMES.has(b), `${m.id}: biomeId invalide "${b}"`).toBe(true);
        }
      }
      if (hc.resourceId) {
        expect(VALID_RESOURCES.has(hc.resourceId), `${m.id}: resourceId invalide "${hc.resourceId}"`).toBe(true);
      }
      if (hc.uiTarget) {
        expect(VALID_UI_TARGETS.has(hc.uiTarget), `${m.id}: uiTarget invalide "${hc.uiTarget}"`).toBe(true);
      }
    }
  });

  it('trouve une tuile libre éligible pour les bâtiments de départ via findBestEligibleTile', () => {
    const sim = useGameStore.getState().sim;
    const found = findBestEligibleTile(sim, 'regolith_extractor', ['regolith']);
    expect(found.primaryTileId).not.toBeNull();
    expect(found.primaryTileId).not.toBe(sim.state.hqTileId);
    expect(sim.state.buildings[found.primaryTileId!]).toBeUndefined();
    expect(found.hintTileIds.length).toBeLessThanOrEqual(4);
  });

  it('gère auto-rétraction, file d’attente radio et exclusivité panneau mission/tuile dans useGameStore', () => {
    const store = useGameStore.getState();
    store.dismissRadio();
    useGameStore.setState({ activeRadio: null, radioQueue: [], selectedTileId: null, missionDetailOpen: false });

    const hqId = store.sim.getHQTileId();
    // 1. Sélectionner une tuile puis déclencher une radio -> mise en file d'attente (zéro bannière intrusive)
    store.selectTile(hqId);
    expect(useGameStore.getState().selectedTileId).toBe(hqId);

    store.pushSpeech('elena', 'Message test en attente pendant inspection.');
    expect(useGameStore.getState().activeRadio).toBeNull();
    expect(useGameStore.getState().radioQueue.length).toBe(1);

    // 2. Ouvrir le détail mission ferme automatiquement la fiche tuile
    store.openMissionDetail();
    expect(useGameStore.getState().missionDetailOpen).toBe(true);
    expect(useGameStore.getState().selectedTileId).toBeNull();

    // 3. Fermer la fiche tuile joue la radio en attente quand aucune n'est affichée
    store.closeMissionDetail();
    store.selectTile(null);
    expect(useGameStore.getState().activeRadio?.text).toBe('Message test en attente pendant inspection.');
    expect(useGameStore.getState().radioQueue.length).toBe(0);

    // Nettoyage
    useGameStore.setState({ activeRadio: null, radioQueue: [], selectedTileId: null, missionDetailOpen: false });
  });
});
