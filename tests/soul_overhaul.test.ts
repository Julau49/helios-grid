import { describe, expect, it } from 'vitest';
import { RADIO_TRANSMISSIONS, triggerRadioTransmission, resetRadioCooldowns } from '../src/engine/radio_engine';
import { HeliosSimulation } from '../src/engine/simulation';
import { getPlanetIdentity, getRegionNameForTile } from '../src/engine/toponymy';

describe('Soul Overhaul invariants', () => {
  it('génère une toponymie déterministe unique (5 régions nommées)', () => {
    const a = getPlanetIdentity(2049);
    const b = getPlanetIdentity(2049);
    const c = getPlanetIdentity(8888);
    expect(a.fullDesignation).toBe(b.fullDesignation);
    expect(a.regions.length).toBe(5);
    expect(new Set(a.regions.map((r) => r.name)).size).toBe(5);
    expect(c.regions.length).toBe(5);
  });

  it('contient au moins 45 transmissions radio uniques et formate {planet}/{region}', () => {
    expect(RADIO_TRANSMISSIONS.length).toBeGreaterThanOrEqual(45);
    expect(new Set(RADIO_TRANSMISSIONS.map((r) => r.id)).size).toBe(RADIO_TRANSMISSIONS.length);

    resetRadioCooldowns();
    const sim = new HeliosSimulation(undefined, 1337);
    const msg = triggerRadioTransmission(sim.state, sim.tiles, 'landing');
    expect(msg).not.toBeNull();
    expect(msg!.text).not.toContain('{planet}');
    expect(msg!.text).not.toContain('{region}');
    expect((sim.state.colonyLog ?? []).length).toBeGreaterThanOrEqual(1);
    expect(getRegionNameForTile(sim.tiles, sim.getHQTileId(), sim.state.seed).length).toBeGreaterThan(2);
  });

  it('protège le Noyau Q.G. et gère la réparation globale en 1 tap', () => {
    const sim = new HeliosSimulation(undefined, 4242);
    const hq = sim.getHQTileId();
    expect(sim.canBuildOnTile(hq, 'solar_panel').ok).toBe(false);

    // Endommager 2 bâtiments pour tester repairAllBuildings()
    const ids = Object.keys(sim.state.buildings).map(Number);
    sim.state.buildings[ids[0]].integrity = 60;
    sim.state.buildings[ids[1]].integrity = 50;
    sim.state.credits = 5000;
    sim.state.resources.tic = 200;

    const sum = sim.getGlobalRepairSummary();
    expect(sum.count).toBe(2);
    expect(sum.credits).toBeGreaterThan(0);

    const res = sim.repairAllBuildings();
    expect(res.ok).toBe(true);
    expect(res.repaired).toBe(2);
    expect(sim.state.buildings[ids[0]].integrity).toBe(100);
    expect(sim.state.buildings[ids[1]].integrity).toBe(100);
  });
});
