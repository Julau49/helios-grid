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
});
