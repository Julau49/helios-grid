import { useEffect, useRef, useState } from 'react';
import { ALL_RESOURCES, ECONOMY_CONFIG } from '../engine/data_registry';
import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { ColonyLogModal } from './ColonyLogModal';
import {
  BoltIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CreditIcon,
  EyeIcon,
  HeatIcon,
  HelpIcon,
  JournalIcon,
  LogIcon,
  PauseIcon,
  PlayIcon,
  ScienceIcon,
  SettingsIcon,
  SoundOffIcon,
  SoundOnIcon,
  SpeedIcon,
} from './Icons';
import { QuickHelpModal } from './QuickHelpModal';
import { TerminatorClock } from './TerminatorClock';

function fmtCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${Math.round(n)}`;
}

function fmtSignedMW(n: number): string {
  const r = Math.round(n);
  return r >= 0 ? `+${r}` : `${r}`;
}

/**
 * Mise à jour directe de `ref.current.textContent` via rAF (BUG-28 : zéro re-render React à 60 Hz !).
 */
function useRollingTextRef(
  target: number,
  format: (v: number) => string,
  durationMs = 260
) {
  const elRef = useRef<HTMLSpanElement | null>(null);
  const curRef = useRef(target);

  useEffect(() => {
    const el = elRef.current;
    if (!el) {
      curRef.current = target;
      return;
    }
    const startVal = curRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.5) {
      curRef.current = target;
      el.textContent = format(target);
      return;
    }
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - startTime) / durationMs);
      const ease = 1 - Math.pow(1 - p, 3);
      const v = startVal + diff * ease;
      curRef.current = v;
      if (elRef.current) elRef.current.textContent = format(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, format]);

  return elRef;
}

/**
 * Barre de télémétrie compacte 1 ligne (~44 px hors safe-area) :
 * 4 KPIs strictement isolés en grid-cols-4 + contrôles tactiles confortables sans overflow sur 360 px.
 * 100 % pilotée par les variables CSS `--hg-*` (4 thèmes actifs).
 */
export function TopTelemetryBar() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const speed = useGameStore((s) => s.speed);
  const muted = useGameStore((s) => s.muted);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const openModal = useGameStore((s) => s.openModal);
  const openJournal = useGameStore((s) => s.openJournal);
  const toggleFreeOrbit = useGameStore((s) => s.toggleFreeOrbit);
  const [expanded, setExpanded] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const mwRef = useRollingTextRef(hud.netFlowMW, fmtSignedMW, 240);
  const creditsRef = useRollingTextRef(hud.credits, fmtCompact, 260);
  const scienceRef = useRollingTextRef(hud.science, fmtCompact, 260);

  const planetId = getPlanetIdentity(sim.state.seed);
  const batteryPct = hud.maxStorageMWh > 0 ? Math.min(100, Math.round((hud.storedMWh / hud.maxStorageMWh) * 100)) : 0;
  const mwColor =
    hud.blackoutSec > 0 ? 'text-[#FF3B30]' : hud.netFlowMW < -2 ? 'text-[var(--hg-amber)]' : 'text-[#2CE6FF]';
  const heatColor =
    hud.globalHeat > 75 ? 'text-[#FF3B30]' : hud.globalHeat > 50 ? 'text-[var(--hg-amber)]' : 'text-[#34D399]';
  const mwMax = Math.max(20, ...hud.mwHistory.map((v) => Math.abs(v)));

  return (
    <>
      <div className="w-full max-w-3xl mx-auto pointer-events-auto">
        <div className="hud-bar-crisp px-2 py-1 min-h-[44px] flex items-center justify-between gap-1 text-[10.5px] sm:text-xs font-telemetry">
          {/* 4 KPIs strictement isolés en 4 colonnes */}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="grid grid-cols-4 sm:flex sm:items-center gap-1 sm:gap-3.5 flex-1 min-w-0 min-h-[36px] text-left items-center"
            aria-label="Afficher le détail des ressources"
          >
            <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 overflow-hidden">
              <BoltIcon className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${mwColor}`} />
              <div className="leading-none min-w-0 flex-1 sm:flex-none">
                <div className={`font-semibold tracking-tight whitespace-nowrap ${mwColor}`}>
                  <span ref={mwRef}>{fmtSignedMW(hud.netFlowMW)}</span>
                  <span className="hidden sm:inline text-[9px] text-[var(--hg-muted)] ml-0.5">MW</span>
                </div>
                <div className="w-full max-w-[32px] sm:w-11 h-1 seg-track mt-0.5">
                  <div className="h-full bg-[#2CE6FF] transition-all duration-300" style={{ width: `${batteryPct}%` }} />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-0.5 sm:gap-1 font-semibold text-[var(--hg-amber)] min-w-0 overflow-hidden whitespace-nowrap">
              <CreditIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span ref={creditsRef}>{fmtCompact(hud.credits)}</span>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-0.5 sm:gap-1 font-semibold text-[var(--hg-ivory)] min-w-0 overflow-hidden whitespace-nowrap">
              <ScienceIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 opacity-80" />
              <span ref={scienceRef}>{fmtCompact(hud.science)}</span>
            </div>

            <div className={`flex items-center justify-end sm:justify-start gap-0.5 sm:gap-1 font-semibold min-w-0 overflow-hidden whitespace-nowrap ${heatColor}`}>
              <HeatIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{Math.round(hud.globalHeat)}%</span>
            </div>

            <span className="text-[var(--hg-muted)] hidden sm:inline shrink-0">
              {expanded ? <ChevronUpIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
            </span>
          </button>

          {/* Contrôles tactiles compacts sur 1 ligne (hit-area 32-36 px x 36 px) */}
          <div className="flex items-center gap-0.5 pl-1 border-l border-[var(--hg-line-dim)] shrink-0">
            <button
              type="button"
              onClick={() => setSpeed(speed === 0 ? 1 : 0)}
              className={`min-w-[30px] sm:min-w-[36px] min-h-[36px] aero-btn flex items-center justify-center transition ${
                speed === 0 ? 'bg-[rgba(var(--hg-amber-rgb),0.22)] text-[var(--hg-amber)]' : 'text-[var(--hg-ivory)]/85 hover:bg-white/5'
              }`}
              aria-label="Pause"
            >
              {speed === 0 ? <PlayIcon className="w-3.5 h-3.5" /> : <PauseIcon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
              className={`min-w-[30px] sm:min-w-[40px] min-h-[36px] px-1 aero-btn flex items-center justify-center gap-0.5 text-[9.5px] font-bold transition ${
                speed > 1
                  ? 'bg-[rgba(var(--hg-amber-rgb),0.22)] text-[var(--hg-amber)] border border-[rgba(var(--hg-amber-rgb),0.45)]'
                  : 'text-[var(--hg-ivory)]/85 hover:bg-white/5'
              }`}
              aria-label="Vitesse simulation"
            >
              <SpeedIcon className="w-2.5 h-2.5 hidden sm:inline" />
              x{speed === 0 ? 1 : speed}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="min-w-[30px] sm:min-w-[36px] min-h-[36px] aero-btn flex items-center justify-center text-[var(--hg-ivory)]/85 hover:bg-white/5"
              aria-label="Audio"
            >
              {muted ? <SoundOffIcon className="w-3.5 h-3.5 text-[#FF3B30]" /> : <SoundOnIcon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleFreeOrbit}
              className="min-w-[30px] sm:min-w-[36px] min-h-[36px] aero-btn flex items-center justify-center text-[var(--hg-ivory)]/85 hover:bg-white/5"
              aria-label="Mode orbite libre"
            >
              <EyeIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panneau télémétrie dépliable */}
        {expanded && (
          <div className="hud-bar-crisp mt-1.5 p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-telemetry uppercase tracking-wider text-[var(--hg-muted)]">
              <span className="flex items-center gap-1.5 text-[var(--hg-amber)]">
                <span className="led-dot led-amber" />
                {planetId.fullDesignation} · E{hud.era} · C{String(hud.cycle).padStart(2, '0')}
              </span>
              <TerminatorClock />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {ALL_RESOURCES.map((rid) => {
                const cfg = ECONOMY_CONFIG.resources[rid];
                const qty = hud.resources[rid];
                const pct = Math.min(100, (qty / Math.max(1, hud.storageCap)) * 100);
                return (
                  <div key={rid} className="aero-card px-2 py-1.5">
                    <div className="flex items-center justify-between text-[10px] font-telemetry">
                      <span style={{ color: cfg.color }} className="font-bold tracking-wider">
                        {cfg.symbol}
                      </span>
                      <span className="text-[var(--hg-ivory)]">{fmtCompact(qty)}</span>
                    </div>
                    <div className="w-full h-1.5 seg-track mt-1">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: cfg.color }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-[var(--hg-bg)] border border-[var(--hg-line-dim)] p-2">
              <div className="flex flex-wrap justify-between gap-x-2 text-[10px] font-telemetry text-[var(--hg-muted)] mb-1 uppercase tracking-wider">
                <span>Prod {Math.round(hud.powerProdMW)} / Dem {Math.round(hud.powerDemandMW)} MW</span>
                <span className="text-[#2CE6FF]">
                  ACC {Math.round(hud.storedMWh)}/{Math.round(hud.maxStorageMWh)} MWh
                </span>
              </div>
              <svg viewBox="0 0 280 30" className="w-full h-7 overflow-visible">
                <line x1="0" y1="15" x2="280" y2="15" stroke="rgba(234,228,211,0.2)" strokeDasharray="3 4" />
                {hud.mwHistory.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#2CE6FF"
                    strokeWidth="1.8"
                    points={hud.mwHistory
                      .map((v, i) => {
                        const x = (i / (hud.mwHistory.length - 1)) * 280;
                        const y = 15 - (v / mwMax) * 12;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                )}
              </svg>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-telemetry uppercase">
              <button
                type="button"
                onClick={() => { setExpanded(false); openJournal('missions'); }}
                className="aero-btn min-h-[38px] bg-[rgba(var(--hg-amber-rgb),0.15)] border border-[rgba(var(--hg-amber-rgb),0.45)] text-[var(--hg-amber)] flex items-center justify-center gap-1"
              >
                <JournalIcon className="w-3.5 h-3.5" /> Journal
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); setLogOpen(true); }}
                className="aero-btn min-h-[38px] bg-[var(--hg-panel)] border border-[var(--hg-line-dim)] text-[var(--hg-ivory)] flex items-center justify-center gap-1"
              >
                <LogIcon className="w-3.5 h-3.5" /> Carnet
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); setHelpOpen(true); }}
                className="aero-btn min-h-[38px] bg-[var(--hg-panel)] border border-[var(--hg-line-dim)] text-[var(--hg-ivory)] flex items-center justify-center gap-1"
              >
                <HelpIcon className="w-3.5 h-3.5" /> Guide
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); openModal('settings'); }}
                className="aero-btn min-h-[38px] bg-[var(--hg-panel)] border border-[var(--hg-line-dim)] text-[var(--hg-ivory)] flex items-center justify-center gap-1"
              >
                <SettingsIcon className="w-3.5 h-3.5" /> Config
              </button>
            </div>
          </div>
        )}
      </div>
      <QuickHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <ColonyLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}
