import { describe, expect, it } from 'vitest';
import { BUILDINGS, TECH_TREE, DILEMMAS } from '../src/engine/data_registry';
import { isContractAchievable } from '../src/engine/contract_engine';
import { HeliosSimulation } from '../src/engine/simulation';

describe('economy & data integrity', () => {
  it('contient exactement 22 bâtiments, 54 technologies et 24 dilemmes', () => {
    expect(BUILDINGS.length).toBe(22);
    expect(TECH_TREE.length).toBe(54);
    expect(DILEMMAS.length).toBe(24);
  });

  it('ne propose que des contrats réalisables en Ère 1 (sans techno avancée)', () => {
    const sim = new HeliosSimulation(undefined, 101);
    expect(sim.state.era).toBe(1);
    expect(sim.state.availableContracts.length).toBeGreaterThanOrEqual(4);
    for (const c of sim.state.availableContracts) {
      expect(c.tier).toBe(1);
      expect(isContractAchievable(sim.state, c.requirements)).toBe(true);
    }
  });

  it('permet de simuler 200 ticks stables sans NaN ni crédits négatifs', () => {
    const sim = new HeliosSimulation(undefined, 2049);
    for (let i = 0; i < 200; i++) {
      sim.tick();
    }
    expect(Number.isFinite(sim.state.credits)).toBe(true);
    expect(sim.state.credits).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(sim.state.globalHeat)).toBe(true);
    expect(sim.state.globalHeat).toBeGreaterThanOrEqual(0);
    expect(sim.state.globalHeat).toBeLessThanOrEqual(100);
  });

  it('gère vente marché, contrats et offline catch-up jusqu’à 12 h', () => {
    const sim = new HeliosSimulation(undefined, 555);
    const sellRes = sim.sell('fe', 50);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.netCredits).toBeGreaterThan(0);

    const report = sim.applyOfflineCatchUp(7200);
    expect(report).not.toBeNull();
    expect(report!.cyclesSimulated).toBe(120);
    expect(report!.creditsDelta).toBeGreaterThan(0);
  });
});
