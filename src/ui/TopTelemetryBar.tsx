import { useEffect, useRef, useState } from 'react';
import { ALL_RESOURCES, ECONOMY_CONFIG } from '../engine/data_registry';
import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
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
import { ColonyLogModal } from './ColonyLogModal';
import { QuickHelpModal } from './QuickHelpModal';

function fmt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n).toLocaleString('fr-FR')}`;
  return `${Math.round(n)}`;
}

/** Interpolation fluide des compteurs (300 ms) sans impacter la boucle WebGL 60 FPS */
function useRollingNumber(target: number, durationMs = 300): number {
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
  const rollCredits = useRollingNumber(hud.credits, 300);
  const rollScience = useRollingNumber(hud.science, 300);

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
        <div className="hud-bar-crisp px-2.5 py-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 text-[11px] sm:text-xs font-telemetry">
          {/* Ligne 1 (mobile) : 4 colonnes strictes pour zéro chevauchement même en 320px */}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 sm:gap-4 w-full sm:w-auto sm:flex-1 text-left"
            aria-label="Afficher la télémétrie détaillée"
          >
            <div className="flex items-center gap-1 min-w-0 overflow-hidden">
              <BoltIcon className={`w-3.5 h-3.5 shrink-0 ${mwColor}`} />
              <div className="leading-none min-w-0 flex-1 sm:flex-none">
                <div className={`font-semibold tracking-tight whitespace-nowrap ${mwColor}`}>
                  {rollMW >= 0 ? `+${Math.round(rollMW)}` : Math.round(rollMW)}
                  <span className="text-[9px] text-[#8C96A4] ml-0.5">MW</span>
                </div>
                <div className="w-full max-w-[46px] sm:w-11 h-1.5 seg-track mt-0.5">
                  <div
                    className="h-full bg-[#2CE6FF] transition-all duration-300"
                    style={{ width: `${batteryPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-1 font-semibold text-[#F2A65A] min-w-0 overflow-hidden whitespace-nowrap">
              <CreditIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{fmt(rollCredits)}</span>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-1 font-semibold text-[#EAE4D3] min-w-0 overflow-hidden whitespace-nowrap">
              <ScienceIcon className="w-3.5 h-3.5 shrink-0 text-[#EAE4D3]/80" />
              <span>{fmt(rollScience)}</span>
            </div>

            <div className={`flex items-center justify-end sm:justify-start gap-1 font-semibold min-w-0 overflow-hidden whitespace-nowrap ${heatColor}`}>
              <HeatIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{Math.round(hud.globalHeat)}%</span>
            </div>

            <span className="text-[#8C96A4] hidden sm:inline shrink-0">
              {expanded ? <ChevronUpIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
            </span>
          </button>

          {/* Ligne 2 (mobile) / droite (desktop) : statut secteur + 6 commandes confortables */}
          <div className="flex items-center justify-between sm:justify-end gap-1 pt-1 sm:pt-0 border-t sm:border-t-0 sm:border-l border-[#EAE4D3]/10 sm:pl-2 shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="sm:hidden flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[#8C96A4] min-w-0"
              aria-label="Déplier les stocks"
            >
              <span className="led-dot led-amber" />
              <span className="text-[#F2A65A] font-semibold">E{hud.era}</span>
              <span>C{String(hud.cycle).padStart(2, '0')}</span>
              <span>{expanded ? <ChevronUpIcon className="w-3 h-3" /> : <ChevronDownIcon className="w-3 h-3" />}</span>
            </button>

            <div className="flex items-center gap-0 sm:gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setSpeed(speed === 0 ? 1 : 0)}
                className={`w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center transition ${
                  speed === 0 ? 'bg-[#F2A65A]/22 text-[#F2A65A]' : 'text-[#EAE4D3]/80 hover:bg-white/5'
                }`}
                aria-label="Pause"
              >
                {speed === 0 ? <PlayIcon className="w-3.5 h-3.5" /> : <PauseIcon className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
                className={`h-6 sm:h-7 px-1 sm:px-1.5 aero-btn flex items-center gap-0.5 text-[10px] font-bold transition ${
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
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
                aria-label="Audio"
              >
                {muted ? <SoundOffIcon className="w-3.5 h-3.5 text-[#FF3B30]" /> : <SoundOnIcon className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => openJournal('missions')}
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#F2A65A] hover:bg-white/5"
                aria-label="Journal de campagne"
              >
                <JournalIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleFreeOrbit}
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
                aria-label="Mode orbite libre"
                title="Masquer l'interface pour admirer la planète"
              >
                <EyeIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLogOpen(true)}
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
                aria-label="Carnet de colonie"
              >
                <LogIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#F2A65A]/90 hover:bg-white/5"
                aria-label="Guide rapide"
              >
                <HelpIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openModal('settings')}
                className="w-6 sm:w-7 h-6 sm:h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
                aria-label="Paramètres"
              >
                <SettingsIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Panneau télémétrie dépliable */}
        {expanded && (
          <div className="hud-bar-crisp mt-1.5 p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] font-telemetry uppercase tracking-widest text-[#8C96A4]">
              <span className="flex items-center gap-1.5 text-[#F2A65A]">
                <span className="led-dot led-amber" />
                {planetId.fullDesignation} · E{hud.era} · C{String(hud.cycle).padStart(2, '0')}
              </span>
              <span className="text-[#EAE4D3]/80">
                P {Math.round(hud.powerProdMW)} · D {Math.round(hud.powerDemandMW)} · ΔL {hud.powerLossMW.toFixed(1)} MW
              </span>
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

            {/* Oscillographe flux MW net */}
            <div className="bg-[#090C10] border border-[#EAE4D3]/14 p-2">
              <div className="flex flex-wrap justify-between gap-x-2 text-[10px] font-telemetry text-[#8C96A4] mb-1 uppercase tracking-wider">
                <span>Flux Réseau (MW Net)</span>
                <span className="text-[#2CE6FF]">
                  ACC {Math.round(hud.storedMWh)}/{Math.round(hud.maxStorageMWh)} MWh
                </span>
              </div>
              <svg viewBox="0 0 280 34" className="w-full h-8 overflow-visible">
                <line x1="0" y1="17" x2="280" y2="17" stroke="rgba(234,228,211,0.2)" strokeDasharray="3 4" />
                {hud.mwHistory.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#2CE6FF"
                    strokeWidth="1.8"
                    points={hud.mwHistory
                      .map((v, i) => {
                        const x = (i / (hud.mwHistory.length - 1)) * 280;
                        const y = 17 - (v / mwMax) * 14;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                )}
              </svg>
            </div>
          </div>
        )}
      </div>
      <QuickHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <ColonyLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}
