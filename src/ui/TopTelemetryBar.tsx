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

function fmt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n).toLocaleString('fr-FR')}`;
  return `${Math.round(n)}`;
}

function useRollingNumber(target: number, durationMs = 280): number {
  const [display, setDisplay] = useState(target);
  const curRef = useRef(target);

  useEffect(() => {
    const startVal = curRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.5) {
      curRef.current = target;
      setDisplay(target);
      return;
    }
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - startTime) / durationMs);
      const ease = 1 - Math.pow(1 - p, 3);
      const v = startVal + diff * ease;
      curRef.current = v;
      setDisplay(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return display;
}

/**
 * Barre de télémétrie compacte 1 ligne (~42-44 px hors safe-area) :
 * 4 KPIs strictement isolés en grid-cols-4 + contrôles essentiels (Pause, Vitesse, Mute, Œil).
 * Un tap déplie les 8 ressources, la courbe MW, l'horloge du terminateur et les raccourcis secondaires.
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

  const rollMW = useRollingNumber(hud.netFlowMW, 260);
  const rollCredits = useRollingNumber(hud.credits, 280);
  const rollScience = useRollingNumber(hud.science, 280);

  const planetId = getPlanetIdentity(sim.state.seed);
  const batteryPct = hud.maxStorageMWh > 0 ? Math.min(100, Math.round((hud.storedMWh / hud.maxStorageMWh) * 100)) : 0;
  const mwColor =
    hud.blackoutSec > 0 ? 'text-[#FF3B30]' : hud.netFlowMW < -2 ? 'text-[#F2A65A]' : 'text-[#2CE6FF]';
  const heatColor =
    hud.globalHeat > 75 ? 'text-[#FF3B30]' : hud.globalHeat > 50 ? 'text-[#F2A65A]' : 'text-[#34D399]';
  const mwMax = Math.max(20, ...hud.mwHistory.map((v) => Math.abs(v)));

  return (
    <>
      <div className="w-full max-w-3xl mx-auto pointer-events-auto">
        <div className="hud-bar-crisp px-2 py-1 min-h-[42px] flex items-center justify-between gap-1.5 text-[10.5px] sm:text-xs font-telemetry">
          {/* 4 KPIs strictement isolés en 4 colonnes */}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="grid grid-cols-4 sm:flex sm:items-center gap-1 sm:gap-3.5 flex-1 min-w-0 text-left"
            aria-label="Afficher le détail des ressources"
          >
            <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 overflow-hidden">
              <BoltIcon className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${mwColor}`} />
              <div className="leading-none min-w-0 flex-1 sm:flex-none">
                <div className={`font-semibold tracking-tight whitespace-nowrap ${mwColor}`}>
                  {rollMW >= 0 ? `+${Math.round(rollMW)}` : Math.round(rollMW)}
                  <span className="hidden sm:inline text-[9px] text-[#8C96A4] ml-0.5">MW</span>
                </div>
                <div className="w-full max-w-[32px] sm:w-11 h-1 seg-track mt-0.5">
                  <div className="h-full bg-[#2CE6FF] transition-all duration-300" style={{ width: `${batteryPct}%` }} />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-0.5 sm:gap-1 font-semibold text-[#F2A65A] min-w-0 overflow-hidden whitespace-nowrap">
              <CreditIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{fmt(rollCredits)}</span>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-0.5 sm:gap-1 font-semibold text-[#EAE4D3] min-w-0 overflow-hidden whitespace-nowrap">
              <ScienceIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-[#EAE4D3]/80" />
              <span>{fmt(rollScience)}</span>
            </div>

            <div className={`flex items-center justify-end sm:justify-start gap-0.5 sm:gap-1 font-semibold min-w-0 overflow-hidden whitespace-nowrap ${heatColor}`}>
              <HeatIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{Math.round(hud.globalHeat)}%</span>
            </div>

            <span className="text-[#8C96A4] hidden sm:inline shrink-0">
              {expanded ? <ChevronUpIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
            </span>
          </button>

          {/* Contrôles essentiels sur 1 ligne compacte */}
          <div className="flex items-center gap-0.5 pl-1.5 border-l border-[#EAE4D3]/10 shrink-0">
            <button
              type="button"
              onClick={() => setSpeed(speed === 0 ? 1 : 0)}
              className={`w-6.5 h-7 aero-btn flex items-center justify-center transition ${
                speed === 0 ? 'bg-[#F2A65A]/22 text-[#F2A65A]' : 'text-[#EAE4D3]/80 hover:bg-white/5'
              }`}
              aria-label="Pause"
            >
              {speed === 0 ? <PlayIcon className="w-3.5 h-3.5" /> : <PauseIcon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
              className={`h-7 px-1 aero-btn flex items-center gap-0.5 text-[9.5px] font-bold transition ${
                speed > 1
                  ? 'bg-[#F2A65A]/22 text-[#F2A65A] border border-[#F2A65A]/45'
                  : 'text-[#EAE4D3]/80 hover:bg-white/5'
              }`}
              aria-label="Vitesse simulation"
            >
              <SpeedIcon className="w-2.5 h-2.5" />
              x{speed === 0 ? 1 : speed}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="w-6.5 h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
              aria-label="Audio"
            >
              {muted ? <SoundOffIcon className="w-3.5 h-3.5 text-[#FF3B30]" /> : <SoundOnIcon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleFreeOrbit}
              className="w-6.5 h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
              aria-label="Mode orbite libre"
            >
              <EyeIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panneau télémétrie dépliable (ressources + courbe MW + accès Journal/Carnet/Guide/Paramètres) */}
        {expanded && (
          <div className="hud-bar-crisp mt-1.5 p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-telemetry uppercase tracking-wider text-[#8C96A4]">
              <span className="flex items-center gap-1.5 text-[#F2A65A]">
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
                      <span className="text-[#EAE4D3]">{fmt(qty)}</span>
                    </div>
                    <div className="w-full h-1.5 seg-track mt-1">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: cfg.color }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-[#090C10] border border-[#EAE4D3]/14 p-2">
              <div className="flex flex-wrap justify-between gap-x-2 text-[10px] font-telemetry text-[#8C96A4] mb-1 uppercase tracking-wider">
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

            {/* Raccourcis secondaires */}
            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-telemetry uppercase">
              <button
                type="button"
                onClick={() => { setExpanded(false); openJournal('missions'); }}
                className="aero-btn py-1.5 bg-[#F2A65A]/15 border border-[#F2A65A]/45 text-[#F2A65A] flex items-center justify-center gap-1"
              >
                <JournalIcon className="w-3.5 h-3.5" /> Journal
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); setLogOpen(true); }}
                className="aero-btn py-1.5 bg-[#10161E] border border-[#EAE4D3]/18 text-[#EAE4D3] flex items-center justify-center gap-1"
              >
                <LogIcon className="w-3.5 h-3.5" /> Carnet
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); setHelpOpen(true); }}
                className="aero-btn py-1.5 bg-[#10161E] border border-[#EAE4D3]/18 text-[#EAE4D3] flex items-center justify-center gap-1"
              >
                <HelpIcon className="w-3.5 h-3.5" /> Guide
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); openModal('settings'); }}
                className="aero-btn py-1.5 bg-[#10161E] border border-[#EAE4D3]/18 text-[#EAE4D3] flex items-center justify-center gap-1"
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
