import { describe, expect, it } from 'vitest';
import { HeliosSimulation } from '../src/engine/simulation';
import {
  clearSavedGame,
  exportSaveBase64,
  importSaveBase64,
  loadGameState,
  saveGameState,
  type StorageAdapter,
} from '../src/engine/save_manager';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('save_manager (double slot + checksum + Base64)', () => {
  it('sauvegarde et recharge avec intégrité vérifiée + fallback miroir en cas de corruption', () => {
    const mem = createMemoryStorage();
    const sim = new HeliosSimulation(undefined, 888);
    sim.state.credits = 1234.5;
    expect(saveGameState(sim.state, mem)).toBe(true);

    // 2e sauvegarde sur le second slot
    sim.state.credits = 2345.5;
    expect(saveGameState(sim.state, mem)).toBe(true);

    // Corrompre le slot actif B pour vérifier le fallback sur A
    mem.setItem('helios_save_v4_b', '{"checksum":"deadbeef","payload":"corrupted"}');
    const loaded = loadGameState(mem);
    expect(loaded).not.toBeNull();
    expect(loaded!.credits).toBeCloseTo(1234.5, 1);

    clearSavedGame(mem);
    expect(loadGameState(mem)).toBeNull();
  });

  it('exporte et réimporte fidèlement en Base64', () => {
    const sim = new HeliosSimulation(undefined, 777);
    sim.state.science = 999;
    const b64 = exportSaveBase64(sim.state);
    const restored = importSaveBase64(b64);
    expect(restored).not.toBeNull();
    expect(restored!.science).toBe(999);
    expect(restored!.seed).toBe(777);
    expect(importSaveBase64('INVALID###')).toBeNull();
    // Rejeter une sauvegarde altérée structurellement
    const badJson = Buffer.from(JSON.stringify({ checksum: '00000000', payload: '{"saveVersion":4}' })).toString('base64');
    expect(importSaveBase64(badJson)).toBeNull();
  });
});
