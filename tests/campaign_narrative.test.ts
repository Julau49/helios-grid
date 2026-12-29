import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, MASTERY_CHALLENGES, THEMES } from '../src/engine/achievement_engine';
import { ANOMALIES, resolveAnomalyChoice, startAnomalyExpedition, stepAnomalies } from '../src/engine/anomaly_engine';
import {
  CAMPAIGN_MISSIONS,
  canUnlockEndingC,
  resolveCampaignChoice,
  stepCampaign,
} from '../src/engine/campaign_engine';
import { BUILDING_MAP, TECH_MAP } from '../src/engine/data_registry';
import { detectEquatorialLoop } from '../src/engine/equatorial_loop_detector';
import { RADIO_TRANSMISSIONS } from '../src/engine/radio_engine';
import { RELIC_MAP, RELICS } from '../src/engine/relic_engine';
import { loadGameState, migrateGameState, saveGameState, type StorageAdapter } from '../src/engine/save_manager';
import { HeliosSimulation } from '../src/engine/simulation';

function memStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('Campagne Le Protocole Silence (v3.0)', () => {
  it('valide les compteurs et la cohérence croisée de 100 % des IDs JSON', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(44);
    expect(MASTERY_CHALLENGES.length).toBe(18);
    expect(ANOMALIES.length).toBe(12);
    expect(RELICS.length).toBe(10);
    expect(ACHIEVEMENTS.length).toBe(20);
    expect(THEMES.length).toBe(4);
    expect(RADIO_TRANSMISSIONS.length).toBeGreaterThanOrEqual(90);

    for (const m of CAMPAIGN_MISSIONS) {
      if (m.rewards.unlockRelicId) expect(RELIC_MAP[m.rewards.unlockRelicId]).toBeDefined();
      for (const o of m.objectives) {
        if (o.buildingId) expect(BUILDING_MAP[o.buildingId], `building ${o.buildingId}`).toBeDefined();
        if (o.techId) expect(TECH_MAP[o.techId], `tech ${o.techId}`).toBeDefined();
      }
    }
    for (const a of ANOMALIES) {
      for (const c of a.choices) {
        if (c.unlockRelicId) expect(RELIC_MAP[c.unlockRelicId]).toBeDefined();
      }
    }
    // Vérifier que chaque Acte révèle suffisamment d'anomalies pour satisfaire sa mission cible
    for (const m of CAMPAIGN_MISSIONS) {
      const revealedCount = ANOMALIES.filter((a) => a.actReveal <= m.act).length;
      for (const o of m.objectives) {
        if (o.kind === 'anomaly_resolved') {
          expect(revealedCount, `anomalies disponibles pour ${m.id}`).toBeGreaterThanOrEqual(o.target);
        }
      }
    }
  });

  it('gère les expéditions de drones sur anomalies, les choix et les reliques', () => {
    const sim = new HeliosSimulation(undefined, 909);
    const h01 = sim.state.anomalies!['anom_h01'];
    expect(h01.revealed).toBe(true);
    expect(startAnomalyExpedition(sim.state, 'anom_h01').ok).toBe(true);
    expect(h01.status).toBe('scanning');

    sim.state.tick = (h01.scanEndsAtTick ?? 1) + 1;
    const ready = stepAnomalies(sim.state);
    expect(ready).toContain('anom_h01');
    expect(h01.status).toBe('awaiting_choice');

    const res = resolveAnomalyChoice(sim.state, 'anom_h01', 'open_now');
    expect(res.ok).toBe(true);
    expect(res.unlockedRelic).toBe('rel_ferrite_core');
    expect(sim.state.relicsUnlocked).toContain('rel_ferrite_core');
    expect(sim.state.anomaliesResolvedCount).toBe(1);
  });

  it('détecte une vraie boucle équatoriale de 360°', () => {
    const sim = new HeliosSimulation(undefined, 42);
    expect(detectEquatorialLoop(sim.state, sim.tiles).formed).toBe(false);

    // Bâtir toutes les tuiles de la bande équatoriale étroite (|lat| < 22°)
    sim.state.credits = 1_000_000;
    for (const t of sim.tiles) {
      if (Math.abs(t.normal[1]) < 0.36 && !sim.state.buildings[t.id] && t.id !== sim.state.hqTileId) {
        sim.state.buildings[t.id] = {
          uid: `eq_${t.id}`,
          typeId: 'hv_pylon',
          tileId: t.id,
          level: 1,
          integrity: 100,
          enabled: true,
          buildProgress: 1,
          lastEfficiency: 1,
          localHeat: 2,
        };
      }
    }
    const loop = detectEquatorialLoop(sim.state, sim.tiles);
    expect(loop.formed).toBe(true);
    expect(loop.tileIds.length).toBeGreaterThanOrEqual(8);
  });

  it('migre sans perte une ancienne sauvegarde v4 vers v5', () => {
    const sim = new HeliosSimulation(undefined, 2026);
    const oldState = structuredClone(sim.state);
    oldState.saveVersion = 4;
    delete oldState.campaign;
    delete oldState.crewTrust;
    delete oldState.anomalies;
    delete oldState.relicsUnlocked;
    oldState.credits = 12345;
    oldState.science = 321;

    const store = memStorage();
    saveGameState(oldState, store);
    // Forcer le format brut v4 comme s'il venait d'une ancienne session
    const migrated = migrateGameState(oldState);
    expect(migrated.saveVersion).toBe(5);
    expect(migrated.credits).toBe(12345);
    expect(migrated.science).toBe(321);
    expect(migrated.campaign?.activeMissionId).toBe('m_1_01');
    expect(migrated.crewTrust?.elena).toBe(35);

    const loaded = loadGameState(store);
    expect(loaded).not.toBeNull();
    expect(loaded!.saveVersion).toBe(5);
    expect(loaded!.credits).toBe(12345);
  });

  it('gère les 3 fins (dont la fin secrète Équation Libre) et les échos de prestige', () => {
    const sim = new HeliosSimulation(undefined, 5150);
    sim.state.era = 5;
    sim.state.campaign!.activeMissionId = 'm_5_08';
    sim.state.dysonStage = 5;
    expect(canUnlockEndingC(sim.state)).toBe(false);

    sim.state.crewTrust!.elena = 70;
    sim.state.crewTrust!.iris = 72;
    expect(canUnlockEndingC(sim.state)).toBe(true);

    const out = stepCampaign(sim.state, sim.lastPower);
    expect(out.needsChoice).toBe(true);

    const fin = resolveCampaignChoice(sim.state, 'end_equation');
    expect(fin.ok).toBe(true);
    expect(fin.ending?.endingId).toBe('equation');
    expect(sim.state.endingsSeen).toContain('equation');
    expect(sim.state.unlockedThemes).toContain('iris');

    // Lancer un prestige et vérifier la persistance de l'écho de colonie précédente
    sim.startPrestige('volcanic', 9999);
    expect(sim.state.previousColonies?.length).toBe(1);
    expect(sim.state.previousColonies![0].endingId).toBe('equation');
  });
});
