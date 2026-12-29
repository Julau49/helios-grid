import { describe, expect, it } from 'vitest';
import { BUILDINGS, ECONOMY_CONFIG, TECH_TREE, DILEMMAS } from '../src/engine/data_registry';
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

  it('gère vente marché, achat avec doctrine Arbitrage, contrats et offline catch-up jusqu’à 12 h', () => {
    const sim = new HeliosSimulation(undefined, 555);
    const sellRes = sim.sell('fe', 50);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.netCredits).toBeGreaterThan(0);

    // Achat bloqué sans Arbitrage / Doctrine Arbitrage
    expect(sim.buy('fe', 10).ok).toBe(false);
    sim.state.era = 2;
    sim.chooseDoctrine('orbital_arbitrage');
    expect(sim.buy('fe', 10).ok).toBe(true);

    const report = sim.applyOfflineCatchUp(7200);
    expect(report).not.toBeNull();
    expect(report!.cyclesSimulated).toBe(Math.floor(7200 / ECONOMY_CONFIG.ticksPerCycle));
    expect(report!.creditsDelta).toBeGreaterThan(0);
  });

  it('exige stabilisation orbitale et surplus MW pour valider un stade Dyson', () => {
    const sim = new HeliosSimulation(undefined, 777);
    sim.state.era = 5;
    sim.state.credits = 500000;
    sim.state.resources = { fe: 3000, si: 3000, h2o: 3000, tic: 2000, micro: 2000, d2: 2000, qcore: 1000, he3: 1000 };
    expect(sim.advanceDyson().ok).toBe(false);
    sim.state.dysonSustainedTicks = 999;
    sim.lastPower.netFlowMW = 500;
    expect(sim.advanceDyson().ok).toBe(true);
    expect(sim.state.dysonStage).toBe(1);
  });

  it('fournit un diagnostic lisible, un focus de départ valide et un remboursement proportionnel au niveau', () => {
    const sim = new HeliosSimulation(undefined, 404);
    const firstId = sim.getFirstBuildingTileId();
    expect(sim.state.buildings[firstId]).toBeDefined();
    expect(sim.diagnoseBuilding(firstId).message.length).toBeGreaterThan(0);

    // Tuile isolée non raccordée -> diagnostic err explicite
    const isolated = sim.tiles.find(
      (t) => !sim.state.buildings[t.id] && t.neighbors.every((n) => !sim.state.buildings[n])
    )!;
    sim.state.credits = 5000;
    sim.state.resources.fe = 500;
    sim.buildOnTile(isolated.id, 'regolith_extractor', true);
    expect(sim.diagnoseBuilding(isolated.id).status).toBe('err');

    // Améliorer au niveau 2 puis démolir : remboursement > niveau 1
    sim.upgradeBuilding(isolated.id);
    const before = sim.state.credits;
    sim.demolishBuilding(isolated.id);
    expect(sim.state.credits - before).toBeGreaterThan(50);
  });
});
