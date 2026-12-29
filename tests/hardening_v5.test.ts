import { describe, expect, it } from 'vitest';
import { stepMasteryAndAchievements } from '../src/engine/achievement_engine';
import { generateContractBoard } from '../src/engine/contract_engine';
import { ECONOMY_CONFIG } from '../src/engine/data_registry';
import { solvePowerGrid } from '../src/engine/power_grid';
import { SeededRNG } from '../src/engine/prng';
import { HeliosSimulation } from '../src/engine/simulation';
import { computeModifiers } from '../src/engine/tech_engine';

describe('Hardening v5.0 — Sauvegarde Prestige 1 & anti-régression', () => {
  it('BUG-33 : tidally_locked place le Q.G. face soleil (> 40 MW garantis sur 20 seeds)', () => {
    for (let seed = 100; seed < 120; seed++) {
      const sim = new HeliosSimulation(undefined, seed, 'standard', 'tidally_locked', 1);
      const sunDot = sim.getHQSunDot();
      expect(sunDot, `seed ${seed} QG nuit éternelle`).toBeGreaterThanOrEqual(0.40);
      const snap = solvePowerGrid(
        sim.state,
        sim.tiles,
        computeModifiers(sim.state),
        { brownoutTimerSec: 0, blackoutRemainingSec: 0 },
        1,
        0,
        0,
        false
      );
      expect(snap.totalProductionMW, `seed ${seed} solar 0 MW`).toBeGreaterThan(40);
    }
  });

  it('BUG-34 : Prestige reporte masteryCompleted et bloque le snowball mc_relic_6 à tick: 1', () => {
    const sim = new HeliosSimulation(undefined, 3434);
    sim.state.relicsUnlocked = ['rel_ferrite_core', 'rel_zero_capacitor', 'rel_iris_matrix', 'rel_meridian_seal', 'rel_eclipse_prism', 'rel_cryo_vane'];
    const m1 = stepMasteryAndAchievements(sim.state, sim.lastPower);
    expect(m1.newMastery.length).toBeGreaterThan(0);
    const creditsAfterRun1 = sim.state.credits;
    expect(creditsAfterRun1).toBeGreaterThan(ECONOMY_CONFIG.startingState.credits);

    // Choisir explicitement une fin et lancer Prestige 1
    expect(sim.startPrestige('volcanic', 7777, 'vault')).toBe(true);
    expect(sim.state.masteryCompleted!.length).toBeGreaterThan(0);

    const creditsAtStart = sim.state.credits;
    const sciAtStart = sim.state.science;
    const tick1 = sim.tick();
    expect(tick1.newMastery ?? []).toEqual([]);
    // Aucun jackpot +4500 ₡ / +280 Ω à tick 1 !
    expect(sim.state.credits - creditsAtStart).toBeLessThan(10);
    expect(sim.state.science - sciAtStart).toBeLessThan(10);
  });

  it('BUG-35 : applyOfflineCatchUp purge les contrats expirés et interdit les doublons (faction, title)', () => {
    const sim = new HeliosSimulation(undefined, 3535);
    const oldExpiredIds = sim.state.availableContracts.map((c) => {
      c.expiresAtTick = sim.state.tick + 10; // va expirer pendant l'absence
      return c.id;
    });
    sim.applyOfflineCatchUp(7200);
    expect(sim.state.availableContracts.length).toBeGreaterThanOrEqual(4);
    for (const c of sim.state.availableContracts) {
      expect(oldExpiredIds.includes(c.id)).toBe(false);
      expect(c.expiresAtTick).toBeGreaterThan(sim.state.tick);
    }

    // Anti-doublon (faction, title) sur generateContractBoard
    sim.state.availableContracts = [];
    const fresh = generateContractBoard(sim.state, new SeededRNG(42), computeModifiers(sim.state), 6);
    const keys = fresh.map((c) => `${c.faction}::${c.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('BUG-36 : startPrestige refuse sans fin choisie et enregistre toujours la fin dans endingsSeen', () => {
    const sim = new HeliosSimulation(undefined, 3636);
    sim.state.dysonStage = 5;
    sim.state.campaign!.chosenEnding = undefined;
    expect(sim.startPrestige('balanced', 8888)).toBe(false);
    expect(sim.state.prestigeLevel).toBe(0);

    expect(sim.startPrestige('cryo_desert', 8888, 'equation')).toBe(true);
    expect(sim.state.prestigeLevel).toBe(1);
    expect(sim.state.endingsSeen).toContain('equation');
    expect(sim.state.previousColonies![0].endingId).toBe('equation');
  });

  it('BAL-01 & BAL-02 : verrou strict 1 Ère = 1 Acte et événements climax déclenchés à l’entrée', () => {
    const sim = new HeliosSimulation(undefined, 4040);
    // Injecter 2000 MW virtuels, 20 techs, cycle 50, doctrine — toujours à Acte I (m_1_10 non faite)
    sim.state.cycle = 50;
    sim.state.doctrine = 'heavy_industry';
    sim.state.unlockedTechs = [
      'helio_trackers', 'high_density_cells', 'hv_cabling', 'smart_load_shed', 'deep_geothermal',
      'storm_capacitors', 'tokamak_confinement', 'vibratory_drills', 'plasma_arc_furnaces', 'photovoltaic_lithography',
      'cryo_distillation', 'slag_recycling', 'deep_extraction', 'quantum_synthesis', 'passive_heatsinks',
      'cryo_active_cooling', 'regolith_armor', 'pressurized_silos', 'maintenance_drones_mk1', 'algo_brokerage',
    ];
    // Forcer plusieurs ticks avec grosse production simulée
    sim.state.buildings = {};
    const hq = sim.state.hqTileId!;
    const nbrs = sim.tiles[hq].neighbors;
    nbrs.slice(0, 6).forEach((nid, i) => {
      sim.state.buildings[nid] = {
        uid: `big_${i}`, typeId: 'tokamak_fusion', tileId: nid, level: 3, integrity: 100,
        enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 10,
      };
    });
    sim.state.resources.d2 = 5000;
    sim.state.campaign!.activeMissionId = 'm_1_01'; // Pas fini m_1_10 !
    for (let i = 0; i < 5; i++) sim.tick();
    expect(sim.state.era).toBe(1);

    // Même en plaçant m_2_09 alors que era === 2, l'événement climax se déclenche exactement à l'entrée
    sim.state.era = 2;
    sim.state.campaign!.completedMissionIds.push('m_1_10');
    sim.state.campaign!.activeMissionId = 'm_2_09';
    sim.state.activeEvents = [];
    const out2 = sim.tick();
    expect(out2.campaignOut?.climaxEventTriggered).toBe('solar_storm_class_x');
    expect(sim.state.activeEvents.some((e) => e.id === 'solar_storm_class_x')).toBe(true);
    // Et ne doit jamais se redéclencher si l'événement finit pendant la mission
    sim.state.activeEvents = [];
    const out2b = sim.tick();
    expect(out2b.campaignOut?.climaxEventTriggered).toBeUndefined();

    // Idem pour m_3_09 (essaim météoritique)
    sim.state.era = 3;
    sim.state.campaign!.activeMissionId = 'm_3_09';
    sim.state.activeEvents = [];
    const out3 = sim.tick();
    expect(out3.campaignOut?.climaxEventTriggered).toBe('meteor_shower');
    expect(sim.state.activeEvents.some((e) => e.id === 'meteor_shower')).toBe(true);
  });

  it('BAL-04 : progression réaliste de 25 min (1500 ticks) reste en début de partie (jamais Dyson)', () => {
    const sim = new HeliosSimulation(undefined, 2525);
    for (let t = 0; t < 1500; t++) {
      sim.tick();
      if (t % 120 === 0 && sim.state.credits > 150) {
        const free = sim.tiles.find((tl) => !sim.state.buildings[tl.id] && tl.id !== sim.state.hqTileId);
        if (free) sim.buildOnTile(free.id, 'solar_panel', true);
      }
    }
    expect(sim.state.era).toBeLessThanOrEqual(2);
    expect(sim.state.dysonStage).toBe(0);
  });

  it('ANTI-SOFTLOCK m_1_08 : firstNightSurvived passe à true après une nuit sans blackout (et sur tidally_locked)', () => {
    const sim = new HeliosSimulation(undefined, 1818);
    expect(sim.state.firstNightSurvived).toBe(false);
    // Simuler 1 cycle complet + marge (avec batteries d'appoint suffisantes pour éviter blackout)
    const hq = sim.state.hqTileId!;
    const nbr = sim.tiles[hq].neighbors.find((nid) => !sim.state.buildings[nid]);
    if (nbr !== undefined) {
      sim.buildOnTile(nbr, 'battery_ls', true);
    }
    for (let t = 0; t < ECONOMY_CONFIG.ticksPerCycle + 20; t++) {
      sim.tick();
    }
    expect(sim.state.hasSeenFirstNight).toBe(true);
    expect(sim.state.firstNightSurvived).toBe(true);

    // Vérifier aussi tidally_locked (pas de crépuscule naturel)
    const tl = new HeliosSimulation(undefined, 1819, 'standard', 'tidally_locked', 1);
    for (let t = 0; t < ECONOMY_CONFIG.ticksPerCycle + 2; t++) {
      tl.tick();
    }
    expect(tl.state.firstNightSurvived).toBe(true);
  });
});
