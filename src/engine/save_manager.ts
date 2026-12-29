import type { GameState } from './types';

const SLOT_A = 'helios_save_v4_a';
const SLOT_B = 'helios_save_v4_b';
const META_KEY = 'helios_save_v4_active';

interface SaveEnvelope {
  checksum: string;
  savedAtMs: number;
  payload: string;
}

function computeChecksum(str: string): string {
  // FNV-1a 32-bit rapide et déterministe
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveGameState(state: GameState, storage?: StorageAdapter): boolean {
  const store = storage ?? getDefaultStorage();
  if (!store) return false;
  try {
    state.lastSavedAtMs = Date.now();
    const payload = JSON.stringify(state);
    const envelope: SaveEnvelope = {
      checksum: computeChecksum(payload),
      savedAtMs: state.lastSavedAtMs,
      payload,
    };
    const active = store.getItem(META_KEY);
    const targetSlot = active === SLOT_A ? SLOT_B : SLOT_A;
    store.setItem(targetSlot, JSON.stringify(envelope));
    store.setItem(META_KEY, targetSlot);
    return true;
  } catch {
    return false;
  }
}

function isValidGameState(parsed: unknown): parsed is GameState {
  if (!parsed || typeof parsed !== 'object') return false;
  const s = parsed as Partial<GameState>;
  return (
    s.saveVersion === 4 &&
    typeof s.credits === 'number' &&
    Number.isFinite(s.credits) &&
    typeof s.science === 'number' &&
    Number.isFinite(s.science) &&
    Boolean(s.resources && typeof s.resources === 'object') &&
    Boolean(s.buildings && typeof s.buildings === 'object') &&
    Boolean(s.market && typeof s.market === 'object') &&
    Array.isArray(s.tileHeat) &&
    Array.isArray(s.unlockedTechs) &&
    Array.isArray(s.availableContracts) &&
    Array.isArray(s.activeContracts) &&
    Boolean(s.stats && typeof s.stats === 'object')
  );
}

export function loadGameState(storage?: StorageAdapter): GameState | null {
  const store = storage ?? getDefaultStorage();
  if (!store) return null;
  const active = store.getItem(META_KEY);
  const order = active === SLOT_B ? [SLOT_B, SLOT_A] : [SLOT_A, SLOT_B];

  for (const key of order) {
    const raw = store.getItem(key);
    if (!raw) continue;
    try {
      const env = JSON.parse(raw) as SaveEnvelope;
      if (!env || typeof env.payload !== 'string' || typeof env.checksum !== 'string') continue;
      if (computeChecksum(env.payload) !== env.checksum) continue;
      const parsed: unknown = JSON.parse(env.payload);
      if (isValidGameState(parsed)) {
        return parsed;
      }
    } catch {
      continue;
    }
  }
  return null;
}

export function clearSavedGame(storage?: StorageAdapter): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  store.removeItem(SLOT_A);
  store.removeItem(SLOT_B);
  store.removeItem(META_KEY);
}

export function exportSaveBase64(state: GameState): string {
  const payload = JSON.stringify(state);
  const env: SaveEnvelope = {
    checksum: computeChecksum(payload),
    savedAtMs: Date.now(),
    payload,
  };
  return utf8ToBase64(JSON.stringify(env));
}

export function importSaveBase64(b64: string): GameState | null {
  try {
    const decoded = base64ToUtf8(b64.trim());
    const env = JSON.parse(decoded) as SaveEnvelope;
    if (!env || computeChecksum(env.payload) !== env.checksum) return null;
    const parsed: unknown = JSON.parse(env.payload);
    if (isValidGameState(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
