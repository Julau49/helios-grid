import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { soundEngine } from '../audio/SoundEngine';
import { getAnomalyByTile } from '../engine/anomaly_engine';
import { canDeliverContract } from '../engine/contract_engine';
import { BUILDING_MAP, ECONOMY_CONFIG, TECH_TREE } from '../engine/data_registry';
import type { EndingId, EndingSummary, HudThemeId } from '../engine/narrative_types';
import {
  pushCustomRadio,
  resetRadioCooldowns,
  triggerRadioTransmission,
  type ActiveRadioMessage,
} from '../engine/radio_engine';
import { HeliosSimulation, type OfflineReport } from '../engine/simulation';
import { clearSavedGame, exportSaveBase64, importSaveBase64, loadGameState, saveGameState } from '../engine/save_manager';
import { canUnlockTech, computeModifiers, getUpgradeCost } from '../engine/tech_engine';
import type { JournalTabId } from '../ui/CampaignJournalModal';
import type {
  ActiveContract,
  ActiveDilemma,
  BuildingInstance,
  DoctrineId,
  FactionId,
  GameState,
  MarketEntry,
  OverlayMode,
  ResourceId,
  TileData,
} from '../engine/types';
import type { ProjectedBadge } from '../render/DiegeticBadges';
import type { FloatingCallout } from '../render/OrbitalEffects';
import type { RenderQuality } from '../render/SceneManager';

export type ModalId =
  | null
  | 'tech'
  | 'market'
  | 'contracts'
  | 'doctrine'
  | 'dyson'
  | 'settings'
  | 'journal'
  | 'help'
  | 'log';

export interface HudSnapshot {
  tick: number;
  cycle: number;
  era: 1 | 2 | 3 | 4 | 5;
  doctrine: DoctrineId;
  prestigeLevel: number;
  planetModifier: GameState['planetModifier'];
  credits: number;
  science: number;
  storageCap: number;
  globalHeat: number;
  resources: Record<ResourceId, number>;
  powerProdMW: number;
  powerDemandMW: number;
  powerLossMW: number;
  netFlowMW: number;
  storedMWh: number;
  maxStorageMWh: number;
  globalEfficiency: number;
  blackoutSec: number;
  mwHistory: number[];
  unlockedTechs: string[];
  hasBuyableTech: boolean;
  hasDeliverableContract: boolean;
  factionReputation: Record<FactionId, number>;
  contractStreak: number;
  availableContracts: ActiveContract[];
  activeContracts: ActiveContract[];
  loans: GameState['loans'];
  market: Record<ResourceId, MarketEntry>;
  activeEvents: GameState['activeEvents'];
  pendingDilemma: ActiveDilemma | null;
  dysonStage: 0 | 1 | 2 | 3 | 4 | 5;
  dysonProgress: Record<ResourceId, number>;
  dysonSustainedTicks: number;
  onboardingStep: number;
  autoSellThresholds: Partial<Record<ResourceId, number>>;
  buildingsCount: number;
  selectedBuilding: BuildingInstance | null;
  selectedTile: TileData | null;
  stats: GameState['stats'];
}

interface GameStore {
  sim: HeliosSimulation;
  hud: HudSnapshot;
  speed: 0 | 1 | 2 | 4;
  overlay: OverlayMode;
  quality: RenderQuality;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  selectedTileId: number | null;
  activeModal: ModalId;
  badges: ProjectedBadge[];
  callouts: FloatingCallout[];
  offlineReport: OfflineReport | null;
  toast: { message: string; kind: 'info' | 'success' | 'error'; id: number } | null;
  activeRadio: ActiveRadioMessage | null;
  radioQueue: ActiveRadioMessage[];
  missionDetailOpen: boolean;
  targetHighlight: { primaryTileId: number | null; hintTileIds: number[] };
  focusTechId: string | null;
  cinematicTitle: { eyebrow: string; title: string; id: number } | null;
  chainBuildMode: boolean;
  lastBuiltTypeId: string | null;
  freeOrbitMode: boolean;
  activeJournalTab: JournalTabId;
  activeAnomalyId: string | null;
  endingSummary: EndingSummary | null;
  activeTheme: HudThemeId;
  titleVisible: boolean;
  hasSavedGame: boolean;
  onBuildTrigger?: (tileId: number) => void;
  onWorldDirty?: () => void;
  onFocusTile?: (tileId: number) => void;
  onDysonStageUp?: () => void;
  onPlanetReset?: () => void;
  onLandingTrigger?: () => void;
  onCargoLaunch?: (label: string, color?: string) => void;
  onTechPulse?: () => void;
  onIrisAurora?: () => void;
  onFreeOrbitChange?: (active: boolean) => void;

  setCallbacks: (cbs: {
    onBuildTrigger?: (tileId: number) => void;
    onWorldDirty?: () => void;
    onFocusTile?: (tileId: number) => void;
    onDysonStageUp?: () => void;
    onPlanetReset?: () => void;
    onLandingTrigger?: () => void;
    onCargoLaunch?: (label: string, color?: string) => void;
    onTechPulse?: () => void;
    onIrisAurora?: () => void;
    onFreeOrbitChange?: (active: boolean) => void;
  }) => void;
  startNewColony: () => void;
  resumeColony: () => void;
  refreshSnapshot: () => void;
  setSpeed: (s: 0 | 1 | 2 | 4) => void;
  setOverlay: (o: OverlayMode) => void;
  setQuality: (q: RenderQuality) => void;
  toggleMute: () => void;
  setMusicVolume: (v: number) => void;
  setSfxVolume: (v: number) => void;
  selectTile: (tileId: number | null) => void;
  openModal: (m: ModalId) => void;
  closeAllModals: () => void;
  setBadges: (badges: ProjectedBadge[]) => void;
  setCallouts: (callouts: FloatingCallout[]) => void;
  dismissOfflineReport: () => void;
  showToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  triggerRadio: (trigger: string, opts?: { tileId?: number; logText?: string }) => void;
  dismissRadio: (seq?: number) => void;
  playNextQueuedRadio: () => void;
  openMissionDetail: () => void;
  closeMissionDetail: () => void;
  setTargetHighlight: (primaryTileId: number | null, hintTileIds?: number[]) => void;
  openTechFocused: (techId: string) => void;
  clearFocusTechId: () => void;
  showCinematicTitle: (eyebrow: string, title: string) => void;
  toggleChainBuild: () => void;
  repairAll: () => void;
  toggleFreeOrbit: () => void;
  openJournal: (tab: JournalTabId) => void;
  openAnomaly: (anomalyId: string | null) => void;
  launchAnomalyDrone: (anomalyId: string) => void;
  resolveAnomaly: (anomalyId: string, choiceId: string) => void;
  resolveMissionChoice: (choiceId: string) => void;
  setTheme: (theme: HudThemeId) => void;
  dismissEnding: () => void;
  pushSpeech: (speaker: 'elena' | 'kaelen' | 'marek' | 'iris', text: string) => void;
  focusAlertTile: (tileId: number) => void;

  // Actions métier
  build: (tileId: number, typeId: string) => void;
  upgrade: (tileId: number) => void;
  repair: (tileId: number) => void;
  demolish: (tileId: number) => void;
  toggleBuilding: (tileId: number) => void;
  unlockTech: (techId: string) => void;
  chooseDoctrine: (d: Exclude<DoctrineId, 'none'>) => void;
  sellResource: (r: ResourceId, qty: number) => void;
  buyResource: (r: ResourceId, qty: number) => void;
  setAutoSell: (r: ResourceId, threshold: number | undefined) => void;
  acceptContract: (id: string) => void;
  deliverContract: (id: string) => void;
  takeLoan: (offerId: string) => void;
  repayLoan: (loanId: string) => void;
  resolveDilemma: (choiceId: string) => void;
  depositDyson: (resource?: ResourceId, maxAmount?: number) => void;
  advanceDyson: () => void;
  startPrestige: (modifier: GameState['planetModifier'], explicitEndingId?: EndingId) => void;
  saveNow: () => void;
  exportBase64: () => string;
  importBase64: (str: string) => boolean;
  resetSave: () => void;
}

const MUTE_KEY = 'helios_muted_v4';
const MUSIC_VOL_KEY = 'helios_music_vol_v4';
const SFX_VOL_KEY = 'helios_sfx_vol_v4';
const mwHistoryBuf: number[] = [];
const THEME_ACCENT_HEX: Record<HudThemeId, string> = {
  apollo: '#F4BE6B',
  aegis: '#7CE2B9',
  vespera: '#E5B567',
  iris: '#5BF0FF',
};

let pendingRadioTimers: number[] = [];
function scheduleRadio(fn: () => void, ms: number): void {
  const id = window.setTimeout(() => {
    pendingRadioTimers = pendingRadioTimers.filter((t) => t !== id);
    fn();
  }, ms);
  pendingRadioTimers.push(id);
}
function clearPendingRadioTimers(): void {
  for (const id of pendingRadioTimers) {
    window.clearTimeout(id);
  }
  pendingRadioTimers = [];
}

let toastSeq = 1;
let cineSeq = 1;

function haptic(ms = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported platforms
  }
}

function loadNumPref(key: string, fallback: number): number {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
  } catch {
    return fallback;
  }
}

function saveNumPref(key: string, v: number): void {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem(key, String(v));
  } catch {
    // ignore
  }
}

function loadMutedPref(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMutedPref(m: boolean): void {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function createInitialSim(): { sim: HeliosSimulation; offlineReport: OfflineReport | null; hasSavedGame: boolean } {
  const saved = loadGameState();
  if (saved) {
    const sim = new HeliosSimulation(saved);
    const elapsed = (Date.now() - (saved.lastSavedAtMs || Date.now())) / 1000;
    const offlineReport = sim.applyOfflineCatchUp(elapsed);
    return { sim, offlineReport, hasSavedGame: true };
  }
  return { sim: new HeliosSimulation(undefined, 2049, 'standard', 'balanced', 0), offlineReport: null, hasSavedGame: false };
}

function buildSnapshot(sim: HeliosSimulation, selectedTileId: number | null): HudSnapshot {
  const s = sim.state;
  const p = sim.lastPower;

  // Vérifier l'ensemble des 54 technologies (plus de liste partielle codée en dur)
  let hasBuyableTech = false;
  for (const node of TECH_TREE) {
    if (canUnlockTech(s, node.id).ok) {
      hasBuyableTech = true;
      break;
    }
  }

  // Réutiliser la même fonction de vérification exacte que ContractsModal (incl. minSurplusMW, quota & taxe)
  const snapMods = computeModifiers(s);
  let hasDeliverableContract = false;
  for (const c of s.activeContracts) {
    if (canDeliverContract(s, c, p, snapMods).ok) {
      hasDeliverableContract = true;
      break;
    }
  }

  return {
    tick: s.tick,
    cycle: s.cycle,
    era: s.era,
    doctrine: s.doctrine,
    prestigeLevel: s.prestigeLevel,
    planetModifier: s.planetModifier,
    credits: s.credits,
    science: s.science,
    storageCap: s.storageCap,
    globalHeat: s.globalHeat,
    resources: { ...s.resources },
    powerProdMW: p.totalProductionMW,
    powerDemandMW: p.totalDemandMW,
    powerLossMW: p.totalLossMW,
    netFlowMW: p.netFlowMW,
    storedMWh: p.storedMWh,
    maxStorageMWh: p.maxStorageMWh,
    globalEfficiency: p.globalEfficiency,
    blackoutSec: p.blackoutRemainingSec,
    mwHistory: mwHistoryBuf.slice(-28),
    unlockedTechs: [...s.unlockedTechs],
    hasBuyableTech,
    hasDeliverableContract,
    factionReputation: { ...s.factionReputation },
    contractStreak: s.contractStreak,
    availableContracts: s.availableContracts.map((c) => ({ ...c })),
    activeContracts: s.activeContracts.map((c) => ({ ...c })),
    loans: s.loans.map((l) => ({ ...l })),
    market: Object.fromEntries(
      Object.entries(s.market).map(([k, v]) => [k, { ...v, history: [...v.history], forecast: [...v.forecast] }])
    ) as Record<ResourceId, MarketEntry>,
    activeEvents: s.activeEvents.map((e) => ({ ...e })),
    pendingDilemma: s.pendingDilemma,
    dysonStage: s.dysonStage,
    dysonProgress: { ...s.dysonProgress },
    dysonSustainedTicks: s.dysonSustainedTicks,
    onboardingStep: s.onboardingStep,
    autoSellThresholds: { ...s.autoSellThresholds },
    buildingsCount: Object.keys(s.buildings).length,
    selectedBuilding: selectedTileId !== null && s.buildings[selectedTileId] ? { ...s.buildings[selectedTileId] } : null,
    selectedTile: selectedTileId !== null ? sim.tiles[selectedTileId] ?? null : null,
    stats: { ...s.stats },
  };
}

export function pushMwHistorySample(netMW: number): void {
  mwHistoryBuf.push(Math.round(netMW));
  if (mwHistoryBuf.length > 36) mwHistoryBuf.shift();
}

const init = createInitialSim();
const initialMuted = loadMutedPref();
const initialMusicVol = loadNumPref(MUSIC_VOL_KEY, 0.48);
const initialSfxVol = loadNumPref(SFX_VOL_KEY, 0.78);
soundEngine.setMuted(initialMuted);
soundEngine.setMusicVolume(initialMusicVol);
soundEngine.setSfxVolume(initialSfxVol);

export const useGameStore = create<GameStore>()(
  subscribeWithSelector((set, get) => ({
    sim: init.sim,
    hud: buildSnapshot(init.sim, null),
    speed: 1,
    overlay: 'standard',
    quality: 'quality',
    muted: initialMuted,
    musicVolume: initialMusicVol,
    sfxVolume: initialSfxVol,
    selectedTileId: null,
    activeModal: null,
    badges: [],
    callouts: [],
    offlineReport: init.offlineReport,
    toast: null,
    activeRadio: null,
    radioQueue: [],
    missionDetailOpen: false,
    targetHighlight: { primaryTileId: null, hintTileIds: [] },
    focusTechId: null,
    cinematicTitle: null,
    chainBuildMode: false,
    lastBuiltTypeId: null,
    freeOrbitMode: false,
    activeJournalTab: 'missions',
    activeAnomalyId: null,
    endingSummary: null,
    activeTheme: init.sim.state.activeTheme ?? 'apollo',
    titleVisible: true,
    hasSavedGame: init.hasSavedGame,

    setCallbacks: (cbs) => set(cbs),
    startNewColony: () => {
      soundEngine.unlock();
      soundEngine.playBuildLaser();
      clearPendingRadioTimers();
      clearSavedGame();
      resetRadioCooldowns();
      mwHistoryBuf.length = 0;
      const freshSeed = ((Date.now() >>> 0) % 900_000) + 1000;
      const newSim = new HeliosSimulation(undefined, freshSeed, 'standard', 'balanced', 0);
      set({
        sim: newSim,
        speed: 1,
        titleVisible: false,
        hasSavedGame: true,
        selectedTileId: null,
        activeModal: null,
        offlineReport: null,
        endingSummary: null,
        activeAnomalyId: null,
        chainBuildMode: false,
        lastBuiltTypeId: null,
        freeOrbitMode: false,
        activeRadio: null,
        radioQueue: [],
        missionDetailOpen: false,
        targetHighlight: { primaryTileId: null, hintTileIds: [] },
        focusTechId: null,
        activeTheme: newSim.state.activeTheme ?? 'apollo',
        hud: buildSnapshot(newSim, null),
      });
      get().onFreeOrbitChange?.(false);
      get().onPlanetReset?.();
      get().onLandingTrigger?.();
      scheduleRadio(() => get().triggerRadio('landing'), 1600);
    },
    resumeColony: () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const { sim, onFocusTile, offlineReport } = get();
      set({ titleVisible: false });
      onFocusTile?.(sim.getHQTileId());
      if (offlineReport) {
        scheduleRadio(() => get().triggerRadio('offline_return'), 900);
      }
    },
    refreshSnapshot: () => {
      const { sim, selectedTileId } = get();
      set({ hud: buildSnapshot(sim, selectedTileId) });
    },
    setSpeed: (speed) => {
      soundEngine.playClick();
      set({ speed });
    },
    setOverlay: (overlay) => {
      soundEngine.playClick();
      set({ overlay });
    },
    setQuality: (quality) => {
      soundEngine.playClick();
      set({ quality });
    },
    toggleMute: () => {
      const next = !get().muted;
      soundEngine.setMuted(next);
      saveMutedPref(next);
      set({ muted: next });
    },
    setMusicVolume: (v) => {
      const clamped = Math.max(0, Math.min(1, v));
      soundEngine.setMusicVolume(clamped);
      saveNumPref(MUSIC_VOL_KEY, clamped);
      set({ musicVolume: clamped });
    },
    setSfxVolume: (v) => {
      const clamped = Math.max(0, Math.min(1, v));
      soundEngine.setSfxVolume(clamped);
      saveNumPref(SFX_VOL_KEY, clamped);
      set({ sfxVolume: clamped });
    },
    selectTile: (tileId) => {
      const { sim, chainBuildMode, lastBuiltTypeId, activeRadio, radioQueue, onIrisAurora } = get();
      if (tileId === null) {
        soundEngine.playClick();
        // Si une radio était en attente et aucune n'est affichée, la diffuser à la fermeture de la fiche
        if (!activeRadio && radioQueue.length > 0) {
          const [next, ...rest] = radioQueue;
          if (next.speaker === 'iris') soundEngine.playIrisSignature();
          else soundEngine.playRadioSquelch();
          if (next.irisAurora) onIrisAurora?.();
          set({ selectedTileId: null, activeRadio: next, radioQueue: rest, hud: buildSnapshot(sim, null) });
        } else {
          set({ selectedTileId: null, hud: buildSnapshot(sim, null) });
        }
        return;
      }
      // Mode construction en chaîne : pose directement SANS ouvrir TileInspectorSheet (BUG-31)
      if (
        chainBuildMode &&
        lastBuiltTypeId &&
        !sim.state.buildings[tileId] &&
        tileId !== sim.state.hqTileId &&
        sim.canBuildOnTile(tileId, lastBuiltTypeId).ok
      ) {
        get().build(tileId, lastBuiltTypeId);
        const builtName = BUILDING_MAP[lastBuiltTypeId]?.shortName ?? 'Structure';
        get().showToast(`${builtName} posé`, 'success');
        set({ selectedTileId: null, missionDetailOpen: false, hud: buildSnapshot(sim, null) });
        return;
      }
      const anom = getAnomalyByTile(sim.state, tileId);
      if (anom && (anom.status === 'discovered' || anom.status === 'awaiting_choice' || anom.status === 'scanning')) {
        soundEngine.playAnomalySonar();
        set({ selectedTileId: tileId, missionDetailOpen: false, activeAnomalyId: anom.id, hud: buildSnapshot(sim, tileId) });
        return;
      }
      soundEngine.playClick();
      set({ selectedTileId: tileId, missionDetailOpen: false, hud: buildSnapshot(sim, tileId) });
    },
    openModal: (m) => {
      soundEngine.playClick();
      const next = get().activeModal === m ? null : m;
      set({
        activeModal: next,
        missionDetailOpen: false,
        activeAnomalyId: null,
      });
    },
    closeAllModals: () => {
      set({
        activeModal: null,
        missionDetailOpen: false,
        activeAnomalyId: null,
      });
    },
    setBadges: (badges) => set({ badges }),
    setCallouts: (callouts) => set({ callouts }),
    dismissOfflineReport: () => set({ offlineReport: null }),
    showToast: (message, kind = 'info') => {
      const id = toastSeq++;
      set({ toast: { message, kind, id } });
      setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 2800);
    },
    triggerRadio: (trigger, opts) => {
      const { sim, onIrisAurora, selectedTileId, activeRadio, radioQueue } = get();
      const msg = triggerRadioTransmission(sim.state, sim.tiles, trigger, opts);
      if (!msg) return;
      // Si la fiche tuile est ouverte OU une radio est déjà affichée, mettre en file d'attente (zéro empilement !)
      if (selectedTileId !== null || activeRadio !== null) {
        if (!radioQueue.some((q) => q.id === msg.id)) {
          set({ radioQueue: [...radioQueue.slice(-4), msg] });
        }
        return;
      }
      if (msg.speaker === 'iris') soundEngine.playIrisSignature();
      else soundEngine.playRadioSquelch();
      if (msg.irisAurora) onIrisAurora?.();
      set({ activeRadio: msg });
    },
    pushSpeech: (speaker, text) => {
      const { sim, onIrisAurora, selectedTileId, activeRadio, radioQueue } = get();
      const msg = pushCustomRadio(sim.state, speaker, text, speaker === 'iris');
      if (selectedTileId !== null || activeRadio !== null) {
        set({ radioQueue: [...radioQueue.slice(-4), msg] });
        return;
      }
      if (speaker === 'iris') {
        soundEngine.playIrisSignature();
        onIrisAurora?.();
      } else {
        soundEngine.playRadioSquelch();
      }
      set({ activeRadio: msg });
    },
    dismissRadio: (seq) => {
      const { activeRadio, radioQueue, selectedTileId, onIrisAurora } = get();
      if (!activeRadio) return;
      if (seq !== undefined && activeRadio.seq !== seq) return;
      if (selectedTileId === null && radioQueue.length > 0) {
        const [next, ...rest] = radioQueue;
        if (next.speaker === 'iris') soundEngine.playIrisSignature();
        else soundEngine.playRadioSquelch();
        if (next.irisAurora) onIrisAurora?.();
        set({ activeRadio: next, radioQueue: rest });
      } else {
        set({ activeRadio: null });
      }
    },
    playNextQueuedRadio: () => {
      const { radioQueue, onIrisAurora } = get();
      if (radioQueue.length === 0) return;
      const [next, ...rest] = radioQueue;
      if (next.speaker === 'iris') soundEngine.playIrisSignature();
      else soundEngine.playRadioSquelch();
      if (next.irisAurora) onIrisAurora?.();
      set({ activeRadio: next, radioQueue: rest, selectedTileId: null, missionDetailOpen: false });
    },
    openMissionDetail: () => {
      soundEngine.playClick();
      // Fermer automatiquement TileInspectorSheet pour ne jamais cumuler deux grands panneaux
      set({ missionDetailOpen: true, selectedTileId: null });
    },
    closeMissionDetail: () => {
      set({ missionDetailOpen: false });
    },
    setTargetHighlight: (primaryTileId, hintTileIds = []) => {
      set({ targetHighlight: { primaryTileId, hintTileIds } });
    },
    openTechFocused: (techId) => {
      soundEngine.playClick();
      set({ activeModal: 'tech', focusTechId: techId, missionDetailOpen: false, selectedTileId: null });
    },
    clearFocusTechId: () => set({ focusTechId: null }),
    showCinematicTitle: (eyebrow, title) => {
      const id = cineSeq++;
      set({ cinematicTitle: { eyebrow, title, id } });
      setTimeout(() => {
        if (get().cinematicTitle?.id === id) set({ cinematicTitle: null });
      }, 2650);
    },
    toggleChainBuild: () => {
      soundEngine.playClick();
      set({ chainBuildMode: !get().chainBuildMode });
    },
    repairAll: () => {
      const { sim, refreshSnapshot, showToast, onWorldDirty } = get();
      const res = sim.repairAllBuildings();
      if (res.ok) {
        haptic(12);
        soundEngine.playSuccess();
        onWorldDirty?.();
        showToast(`${res.repaired} structures restaurées à 100 %`, 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast('Crédits ou TiC insuffisants pour tout réparer', 'error');
      }
    },
    toggleFreeOrbit: () => {
      const next = !get().freeOrbitMode;
      soundEngine.playClick();
      set({ freeOrbitMode: next, activeModal: null });
      get().onFreeOrbitChange?.(next);
      if (next) get().triggerRadio('free_orbit_first');
    },
    openJournal: (tab) => {
      soundEngine.playClick();
      set({ activeModal: 'journal', activeJournalTab: tab });
    },
    openAnomaly: (anomalyId) => {
      if (anomalyId) soundEngine.playAnomalySonar();
      set({ activeAnomalyId: anomalyId });
    },
    launchAnomalyDrone: (anomalyId) => {
      const { sim, showToast, refreshSnapshot, onWorldDirty } = get();
      const res = sim.launchAnomalyDrone(anomalyId);
      if (res.ok) {
        haptic(12);
        soundEngine.playAnomalySonar();
        onWorldDirty?.();
        showToast('Drone d’exploration en route', 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast(res.reason ?? 'Expédition impossible', 'error');
      }
    },
    resolveAnomaly: (anomalyId, choiceId) => {
      const { sim, showToast, refreshSnapshot, pushSpeech, triggerRadio, onWorldDirty } = get();
      const res = sim.resolveAnomaly(anomalyId, choiceId);
      if (res.ok && res.choice) {
        haptic(12);
        soundEngine.playMissionComplete();
        onWorldDirty?.();
        set({ activeAnomalyId: null });
        showToast(res.unlockedRelic ? 'Relique récupérée !' : 'Archive consignée', 'success');
        pushSpeech('kaelen', res.choice.resultText);
        if (res.unlockedRelic) triggerRadio('relic_unlocked');
        else triggerRadio('anomaly_resolved');
        refreshSnapshot();
      }
    },
    resolveMissionChoice: (choiceId) => {
      const { sim, refreshSnapshot, showToast, pushSpeech, onIrisAurora } = get();
      const res = sim.resolveMissionChoice(choiceId);
      if (res.ok) {
        haptic(14);
        onWorldRefresh();
        if (res.triggerIrisAurora) {
          onIrisAurora?.();
          soundEngine.playIrisSignature();
        }
        if (res.revealedAnomalies.length > 0) {
          showToast(`${res.revealedAnomalies.length} nouvelle(s) anomalie(s) détectée(s)`, 'info');
        }
        if (res.ending) {
          soundEngine.playEndingTheme(res.ending.endingId);
          onIrisAurora?.();
          set({ endingSummary: res.ending, activeTheme: sim.state.activeTheme ?? get().activeTheme });
        } else {
          if (!res.triggerIrisAurora) soundEngine.playMissionComplete();
          if (res.completedMission) {
            pushSpeech(res.completedMission.speaker, res.completedMission.completionText);
          }
          if (res.revealedAnomalies.length === 0) showToast('Décision enregistrée', 'success');
        }
        refreshSnapshot();
      }
      function onWorldRefresh() {
        get().onWorldDirty?.();
      }
    },
    setTheme: (theme) => {
      const s = get().sim.state;
      if (!(s.unlockedThemes ?? ['apollo']).includes(theme)) return;
      soundEngine.playClick();
      s.activeTheme = theme;
      saveGameState(s); // persister immédiatement le thème choisi (BUG-31)
      set({ activeTheme: theme });
    },
    dismissEnding: () => {
      soundEngine.playClick();
      set({ endingSummary: null });
    },
    focusAlertTile: (tileId) => {
      get().onFocusTile?.(tileId);
      get().selectTile(tileId);
    },

    build: (tileId, typeId) => {
      const { sim, onBuildTrigger, showToast, refreshSnapshot } = get();
      const check = sim.canBuildOnTile(tileId, typeId);
      if (!check.ok) {
        soundEngine.playError();
        showToast(check.reason ?? 'Construction impossible', 'error');
        return;
      }
      if (sim.buildOnTile(tileId, typeId, false)) {
        haptic(10);
        soundEngine.playBuildLaser();
        onBuildTrigger?.(tileId);
        const curTarget = get().targetHighlight.primaryTileId;
        if (curTarget === tileId) {
          set({ lastBuiltTypeId: typeId, targetHighlight: { primaryTileId: null, hintTileIds: [] } });
        } else {
          set({ lastBuiltTypeId: typeId });
        }
        showToast('Construction orbitale engagée', 'success');
        if (typeId === 'tokamak_fusion') get().triggerRadio('first_tokamak', { tileId });
        else if (typeId === 'cryo_tower') get().triggerRadio('first_cryo_tower', { tileId });
        else if (typeId === 'space_elevator') get().triggerRadio('first_space_elevator', { tileId });
        else if (typeId === 'laser_relay') get().triggerRadio('first_laser_relay', { tileId });
        else if (typeId === 'drone_hub') get().triggerRadio('first_drone_hub', { tileId });
        else if (typeId === 'quantum_factory') get().triggerRadio('first_quantum_factory', { tileId });
        refreshSnapshot();
      }
    },
    upgrade: (tileId) => {
      const { sim, refreshSnapshot, showToast, onWorldDirty } = get();
      if (sim.upgradeBuilding(tileId)) {
        soundEngine.playSuccess();
        onWorldDirty?.();
        showToast('Structure améliorée', 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        const b = sim.state.buildings[tileId];
        const def = b ? BUILDING_MAP[b.typeId] : undefined;
        let reason = 'Amélioration impossible';
        if (b && def) {
          const mods = computeModifiers(sim.state);
          if (b.level >= 3) {
            reason = 'Niveau maximum atteint';
          } else if (b.level === 2 && def.category === 'industry' && !mods.unlockLevel3Extractors) {
            reason = 'Technologie requise : Extraction Profonde';
          } else {
            const cost = getUpgradeCost(def, b.level, sim.state, mods);
            if (cost && sim.state.credits < cost.credits) {
              reason = `Crédits insuffisants (${cost.credits} ₡ requis)`;
            } else if (cost) {
              const missing = Object.entries(cost.resources).find(
                ([res, amt]) => amt && sim.state.resources[res as ResourceId] < amt
              );
              if (missing) {
                const rName = ECONOMY_CONFIG.resources[missing[0] as ResourceId].name;
                reason = `${rName} insuffisant (${missing[1]} requis)`;
              }
            }
          }
        }
        showToast(reason, 'error');
      }
    },
    repair: (tileId) => {
      const { sim, refreshSnapshot, showToast, onWorldDirty } = get();
      if (sim.repairBuilding(tileId)) {
        soundEngine.playSuccess();
        onWorldDirty?.();
        showToast('Intégrité restaurée à 100 %', 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast('Crédits ou TiC insuffisants', 'error');
      }
    },
    demolish: (tileId) => {
      const { sim, refreshSnapshot, showToast, onWorldDirty } = get();
      if (sim.demolishBuilding(tileId)) {
        soundEngine.playClick();
        onWorldDirty?.();
        showToast('Structure démantelée (45 % remboursés)', 'info');
        refreshSnapshot();
      }
    },
    toggleBuilding: (tileId) => {
      soundEngine.playClick();
      get().sim.toggleBuilding(tileId);
      get().onWorldDirty?.();
      get().refreshSnapshot();
    },
    unlockTech: (techId) => {
      const { sim, refreshSnapshot, showToast, triggerRadio, onTechPulse } = get();
      if (sim.unlockTechnology(techId)) {
        haptic(12);
        soundEngine.playSuccess();
        onTechPulse?.();
        showToast('Technologie débloquée', 'success');
        const count = sim.state.unlockedTechs.length;
        if (count === 1) triggerRadio('tech_first');
        else if (count === 10) triggerRadio('tech_milestone_10');
        else if (count === 25) triggerRadio('tech_milestone_25');
        else if (count === 45) triggerRadio('tech_milestone_45');
        refreshSnapshot();
      } else {
        soundEngine.playError();
      }
    },
    chooseDoctrine: (d) => {
      const { sim, refreshSnapshot, showToast, triggerRadio } = get();
      if (sim.chooseDoctrine(d)) {
        soundEngine.playSuccess();
        showToast('Doctrine planétaire ratifiée', 'success');
        if (d === 'heavy_industry') triggerRadio('doctrine_heavy');
        else if (d === 'cryo_balance') triggerRadio('doctrine_cryo');
        else if (d === 'orbital_arbitrage') triggerRadio('doctrine_arbitrage');
        refreshSnapshot();
      }
    },
    sellResource: (r, qty) => {
      const { sim, refreshSnapshot, showToast, triggerRadio } = get();
      const entry = sim.state.market[r];
      const aboveAvg = entry.price > entry.equilibrium * 1.03;
      const res = sim.sell(r, qty);
      if (res.ok) {
        soundEngine.playCargoLaunch();
        get().onCargoLaunch?.(`+${Math.round(res.netCredits).toLocaleString('fr-FR')} ₡`, THEME_ACCENT_HEX[get().activeTheme]);
        showToast(`Vendu : +${Math.round(res.netCredits)} ₡`, 'success');
        if (res.netCredits >= 2500) triggerRadio('big_sale');
        else if (aboveAvg && res.netCredits >= 120) triggerRadio('first_profitable_sale');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast(res.reason ?? 'Vente refusée', 'error');
      }
    },
    buyResource: (r, qty) => {
      const { sim, refreshSnapshot, showToast } = get();
      const res = sim.buy(r, qty);
      if (res.ok) {
        soundEngine.playClick();
        showToast(`Acheté : -${Math.round(res.cost)} ₡`, 'info');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast(res.reason ?? 'Achat refusé', 'error');
      }
    },
    setAutoSell: (r, threshold) => {
      const s = get().sim.state;
      if (threshold === undefined || threshold <= 0) delete s.autoSellThresholds[r];
      else s.autoSellThresholds[r] = threshold;
      get().refreshSnapshot();
    },
    acceptContract: (id) => {
      const { sim, refreshSnapshot, showToast } = get();
      if (sim.acceptOffer(id)) {
        soundEngine.playClick();
        showToast('Contrat orbital signé', 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast('Maximum 3 contrats actifs', 'error');
      }
    },
    deliverContract: (id) => {
      const { sim, refreshSnapshot, showToast, triggerRadio, onCargoLaunch } = get();
      const target = sim.state.activeContracts.find((c) => c.id === id);
      if (sim.deliverOffer(id)) {
        soundEngine.playCargoLaunch();
        if (target) {
          onCargoLaunch?.(`+${Math.round(target.rewardCredits).toLocaleString('fr-FR')} ₡`, THEME_ACCENT_HEX[get().activeTheme]);
        }
        showToast('Livraison confirmée ! Prime créditée.', 'success');
        if (sim.state.contractStreak >= 3) triggerRadio('contract_streak');
        else triggerRadio('contract_completed');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast('Conditions de livraison non remplies', 'error');
      }
    },
    takeLoan: (offerId) => {
      const { sim, refreshSnapshot, showToast } = get();
      if (sim.requestLoan(offerId)) {
        soundEngine.playSuccess();
        showToast('Emprunt orbital débloqué', 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast('Conditions d’emprunt non remplies', 'error');
      }
    },
    repayLoan: (loanId) => {
      const { sim, refreshSnapshot } = get();
      if (sim.repayLoan(loanId)) {
        soundEngine.playClick();
        refreshSnapshot();
      }
    },
    resolveDilemma: (choiceId) => {
      const { sim, refreshSnapshot, showToast } = get();
      if (sim.chooseDilemmaOption(choiceId)) {
        soundEngine.playSuccess();
        showToast('Décision transmise à l’équipage', 'info');
        refreshSnapshot();
      }
    },
    depositDyson: (resource, maxAmount) => {
      const { sim, refreshSnapshot, showToast } = get();
      const res = sim.depositDyson(resource, maxAmount);
      if (res.ok) {
        soundEngine.playClick();
        showToast(`${res.depositedTotal} unités transférées vers Dyson`, 'success');
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast(res.reason ?? 'Aucune ressource disponible', 'error');
      }
    },
    advanceDyson: () => {
      const { sim, refreshSnapshot, showToast, onDysonStageUp, triggerRadio } = get();
      const res = sim.advanceDyson();
      if (res.ok) {
        haptic(15);
        soundEngine.playSuccess();
        onDysonStageUp?.();
        const st = sim.state.dysonStage;
        const stageName = ['Ancres Orbitales', 'Squelette Torique', 'Collecteurs Photovoltaïques', 'Relais Supraconducteurs', 'Activation Cœur Hélios'][st - 1] ?? '';
        get().showCinematicTitle(`ANNEAU DE DYSON // STADE 0${st}/05`, stageName);
        showToast(`Stade ${st}/5 de l’Anneau de Dyson achevé !`, 'success');
        triggerRadio(`dyson_${st}`);
        refreshSnapshot();
      } else {
        soundEngine.playError();
        showToast(res.reason ?? 'Impossible de progresser', 'error');
      }
    },
    startPrestige: (modifier, explicitEndingId) => {
      const { sim, refreshSnapshot, onPlanetReset, showToast } = get();
      // BUG-36 : ne jamais purger l'état ou les timers si aucune fin n'a été explicitement choisie
      if (!sim.startPrestige(modifier, undefined, explicitEndingId)) {
        soundEngine.playError();
        showToast('Choisissez d’abord votre fin de campagne (A, B ou C).', 'error');
        return;
      }
      clearPendingRadioTimers();
      resetRadioCooldowns();
      mwHistoryBuf.length = 0;
      saveGameState(sim.state);
      onPlanetReset?.();
      get().onFreeOrbitChange?.(false);
      set({
        speed: 1,
        activeModal: null,
        selectedTileId: null,
        endingSummary: null,
        activeAnomalyId: null,
        chainBuildMode: false,
        lastBuiltTypeId: null,
        freeOrbitMode: false,
        activeRadio: null,
        radioQueue: [],
        missionDetailOpen: false,
        targetHighlight: { primaryTileId: null, hintTileIds: [] },
        focusTechId: null,
      });
      showToast('Nouvelle exoplanète initialisée (+10 % rendement ancestral)', 'success');
      if (sim.state.previousColonies && sim.state.previousColonies.length > 0) {
        scheduleRadio(() => get().triggerRadio('prestige_echo'), 1400);
        scheduleRadio(() => get().triggerRadio('prestige_echo_iris'), 8500);
      }
      refreshSnapshot();
    },
    saveNow: () => {
      saveGameState(get().sim.state);
      get().showToast('Sauvegarde locale sécurisée', 'success');
    },
    exportBase64: () => exportSaveBase64(get().sim.state),
    importBase64: (str) => {
      const state = importSaveBase64(str);
      if (!state) return false;
      clearPendingRadioTimers();
      resetRadioCooldowns();
      mwHistoryBuf.length = 0;
      const newSim = new HeliosSimulation(state);
      saveGameState(newSim.state);
      get().onFreeOrbitChange?.(false);
      set({
        sim: newSim,
        speed: 1,
        selectedTileId: null,
        activeModal: null,
        endingSummary: null,
        activeAnomalyId: null,
        chainBuildMode: false,
        lastBuiltTypeId: null,
        freeOrbitMode: false,
        activeRadio: null,
        radioQueue: [],
        missionDetailOpen: false,
        targetHighlight: { primaryTileId: null, hintTileIds: [] },
        focusTechId: null,
        activeTheme: newSim.state.activeTheme ?? 'apollo',
      });
      get().onPlanetReset?.();
      get().refreshSnapshot();
      get().showToast('Sauvegarde importée', 'success');
      return true;
    },
    resetSave: () => {
      clearPendingRadioTimers();
      resetRadioCooldowns();
      clearSavedGame();
      mwHistoryBuf.length = 0;
      const newSim = new HeliosSimulation(undefined, (Date.now() >>> 0), 'standard', 'balanced', 0);
      get().onFreeOrbitChange?.(false);
      set({
        sim: newSim,
        speed: 1,
        selectedTileId: null,
        activeModal: null,
        endingSummary: null,
        activeAnomalyId: null,
        chainBuildMode: false,
        lastBuiltTypeId: null,
        freeOrbitMode: false,
        activeRadio: null,
        radioQueue: [],
        missionDetailOpen: false,
        targetHighlight: { primaryTileId: null, hintTileIds: [] },
        focusTechId: null,
        activeTheme: newSim.state.activeTheme ?? 'apollo',
      });
      get().onPlanetReset?.();
      get().refreshSnapshot();
      get().showToast('Nouvelle colonie lancée', 'info');
    },
  }))
);
