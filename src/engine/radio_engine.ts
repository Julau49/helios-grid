import radioData from '../data/radio_transmissions.json';
import radioNarrRaw from '../data/radio_narrative.json';
import type { NarrativeRadioDef, NarrativeSpeakerId } from './narrative_types';
import { getPlanetIdentity, getRegionNameForTile } from './toponymy';
import type { ColonyLogEntry, GameState, TileData } from './types';

export type SpeakerId = NarrativeSpeakerId;

export interface SpeakerMeta {
  id: SpeakerId;
  name: string;
  role: string;
  color: string;
  callsign: string;
}

export const SPEAKERS: Record<SpeakerId, SpeakerMeta> = {
  elena: {
    id: 'elena',
    name: 'Elena Vance',
    role: 'Ingénieure en Chef de Grille',
    color: '#F2A65A',
    callsign: 'CH-01 // GRILLE',
  },
  kaelen: {
    id: 'kaelen',
    name: 'Dr. Kaelen Sorel',
    role: 'Institut Aegis',
    color: '#7CE2B9',
    callsign: 'CH-04 // AEGIS',
  },
  marek: {
    id: 'marek',
    name: 'Marek « Le Courtier »',
    role: 'Syndicat Vespera',
    color: '#E5B567',
    callsign: 'CH-07 // VESPERA',
  },
  iris: {
    id: 'iris',
    name: 'I.R.I.S.',
    role: 'Archive Fantôme // Helios-Zero',
    color: '#5BF0FF',
    callsign: 'CH-00 // 142.8 MHz',
  },
};

const baseList = radioData as NarrativeRadioDef[];
const narrList = (radioNarrRaw as { transmissions: NarrativeRadioDef[] }).transmissions;

export const RADIO_TRANSMISSIONS: NarrativeRadioDef[] = [...baseList, ...narrList];

export interface ActiveRadioMessage {
  id: string;
  speaker: SpeakerId;
  text: string;
  cycle: number;
  seq: number;
  irisAurora?: boolean;
}

const lastTriggerTick = new Map<string, number>();
let radioSeq = 1;

export function resetRadioCooldowns(): void {
  lastTriggerTick.clear();
}

export function appendColonyLog(
  state: GameState,
  text: string,
  speaker: ColonyLogEntry['speaker'] = 'system'
): void {
  if (!state.colonyLog) state.colonyLog = [];
  const last = state.colonyLog[state.colonyLog.length - 1];
  if (last && last.text === text && last.cycle === state.cycle) return;
  state.colonyLog.push({
    cycle: state.cycle,
    tick: state.tick,
    text,
    speaker,
  });
  if (state.colonyLog.length > 100) {
    state.colonyLog.splice(0, state.colonyLog.length - 100);
  }
}

export function pushCustomRadio(
  state: GameState,
  speaker: SpeakerId,
  text: string,
  irisAurora = false
): ActiveRadioMessage {
  appendColonyLog(state, text, speaker);
  return {
    id: `custom_${radioSeq}`,
    speaker,
    text,
    cycle: state.cycle,
    seq: radioSeq++,
    irisAurora: irisAurora || speaker === 'iris',
  };
}

export function triggerRadioTransmission(
  state: GameState,
  tiles: TileData[],
  trigger: string,
  opts?: { tileId?: number; logText?: string }
): ActiveRadioMessage | null {
  if (!state.seenTransmissions) state.seenTransmissions = [];

  const candidates = RADIO_TRANSMISSIONS.filter((r) => r.trigger === trigger);
  if (candidates.length === 0) return null;

  const unseenOnce = candidates.find((c) => c.once && !state.seenTransmissions!.includes(c.id));
  let chosen: NarrativeRadioDef | undefined = unseenOnce;

  if (!chosen) {
    const repeatable = candidates.filter((c) => !c.once);
    if (repeatable.length === 0) return null;
    const minCd = Math.max(...repeatable.map((r) => r.cooldownTicks ?? 180));
    const lastTick = lastTriggerTick.get(trigger) ?? -9999;
    if (state.tick - lastTick < minCd) return null;
    chosen = repeatable[(state.tick + state.cycle) % repeatable.length];
  }

  if (chosen.once) {
    state.seenTransmissions.push(chosen.id);
  }
  lastTriggerTick.set(trigger, state.tick);

  const identity = getPlanetIdentity(state.seed);
  const region = getRegionNameForTile(tiles, opts?.tileId ?? state.hqTileId, state.seed);
  const prev = state.previousColonies?.[state.previousColonies.length - 1];
  const prevEndingLabel =
    prev?.endingId === 'beacon'
      ? "Le Phare d'Hélio"
      : prev?.endingId === 'vault'
        ? 'La Voûte Silencieuse'
        : prev?.endingId === 'equation'
          ? "L'Équation Libre"
          : 'Inconnue';

  const formatted = chosen.text
    .replace(/\{planet\}/g, identity.codeName)
    .replace(/\{region\}/g, region)
    .replace(/\{prevPlanet\}/g, prev?.planetName ?? 'HELIOS-ZERO')
    .replace(/\{prevEnding\}/g, prevEndingLabel);

  appendColonyLog(state, opts?.logText ?? formatted, chosen.speaker);

  return {
    id: chosen.id,
    speaker: chosen.speaker,
    text: formatted,
    cycle: state.cycle,
    seq: radioSeq++,
    irisAurora: chosen.irisAurora || chosen.speaker === 'iris',
  };
}
