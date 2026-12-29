import { describe, expect, it } from 'vitest';
import { HeliosSimulation } from '../src/engine/simulation';
import { solvePowerGrid } from '../src/engine/power_grid';
import { computeModifiers } from '../src/engine/tech_engine';

describe('power_grid (Dijkstra multi-sources exact)', () => {
  it('calcul un rendement de transmission strictement <= 1 et réduit les pertes avec Câblage HT et Supraconducteurs', () => {
    const sim = new HeliosSimulation(undefined, 123);
    // Construire une chaîne de 4 bâtiments à partir d'un bâtiment de départ
    const startIds = Object.keys(sim.state.buildings).map(Number);
    let cursor = startIds[0];
    const chain: number[] = [cursor];
    sim.state.credits = 50000;
    sim.state.resources.fe = 2000;
    sim.state.resources.si = 2000;

    for (let i = 0; i < 4; i++) {
      const next = sim.tiles[cursor].neighbors.find((nid) => !sim.state.buildings[nid]);
      if (next === undefined) break;
      sim.buildOnTile(next, 'regolith_extractor', true);
      chain.push(next);
      cursor = next;
    }

    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    const snapBase = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, false);

    sim.state.unlockedTechs.push('hv_cabling');
    const snapHT = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, false);

    sim.state.unlockedTechs.push('superconducting_lines');
    const snapSC = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, false);

    expect(snapBase.totalLossMW).toBeGreaterThanOrEqual(snapHT.totalLossMW);
    expect(snapHT.totalLossMW).toBeGreaterThanOrEqual(snapSC.totalLossMW);
    const tail = chain[chain.length - 1];
    expect(snapBase.tileTransmissionEff[tail]).toBeGreaterThan(0);
    expect(snapBase.tileTransmissionEff[tail]).toBeLessThanOrEqual(1);
    expect(snapSC.tileTransmissionEff[tail]).toBeGreaterThan(snapBase.tileTransmissionEff[tail]);
  });

  it('priorise Tier 1 avant Tier 3 avec Délestage Intelligent en déficit', () => {
    const sim = new HeliosSimulation(undefined, 321);
    sim.state.buildings = {};
    const anchor = sim.tiles[10];
    sim.state.credits = 50000;
    sim.state.resources = { fe: 5000, si: 5000, h2o: 5000, tic: 5000, micro: 5000, d2: 5000, qcore: 500, he3: 500 };
    sim.state.unlockedTechs.push('smart_load_shed', 'plasma_arc_furnaces', 'quantum_synthesis');

    // 1 source modeste + 1 labo (Tier 1) + 2 usines quantiques (Tier 3)
    sim.state.sunAngle = Math.atan2(anchor.normal[2], anchor.normal[0]);
    sim.buildOnTile(anchor.id, 'solar_panel', true);
    const n0 = anchor.neighbors[0];
    const n1 = anchor.neighbors[1];
    const n2 = anchor.neighbors[2];
    sim.buildOnTile(n0, 'telemetry_lab', true);
    sim.buildOnTile(n1, 'quantum_factory', true);
    sim.buildOnTile(n2, 'quantum_factory', true);

    const runtime = { brownoutTimerSec: 0, blackoutRemainingSec: 0 };
    const snap = solvePowerGrid(sim.state, sim.tiles, computeModifiers(sim.state), runtime, 1, 0, 0, false);
    expect(snap.tilePowerRatio[n0]).toBeGreaterThan(snap.tilePowerRatio[n1]);
  });
});
