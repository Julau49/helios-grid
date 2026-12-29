import { useState } from 'react';
import { Flame, Pause, Play, FastForward, Volume2, VolumeX, Zap, Coins, FlaskConical, ChevronDown, ChevronUp, Settings, HelpCircle } from 'lucide-react';
import { ALL_RESOURCES, ECONOMY_CONFIG } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';
import { QuickHelpModal } from './QuickHelpModal';

function fmt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n).toLocaleString('fr-FR')}`;
  return `${Math.round(n)}`;
}

export function TopTelemetryBar() {
  const hud = useGameStore((s) => s.hud);
  const speed = useGameStore((s) => s.speed);
  const muted = useGameStore((s) => s.muted);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const openModal = useGameStore((s) => s.openModal);
  const [expanded, setExpanded] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const batteryPct = hud.maxStorageMWh > 0 ? Math.min(100, Math.round((hud.storedMWh / hud.maxStorageMWh) * 100)) : 0;
  const mwColor = hud.blackoutSec > 0 ? 'text-rose-400' : hud.netFlowMW < -2 ? 'text-amber-400' : 'text-cyan-300';
  const heatColor = hud.globalHeat > 75 ? 'text-rose-400' : hud.globalHeat > 50 ? 'text-amber-400' : 'text-emerald-300';

  const mwMax = Math.max(20, ...hud.mwHistory.map((v) => Math.abs(v)));

  return (
    <>
      {/* Bande opaque solide sous la barre de statut iOS (élimine définitivement tout flou système en mode PWA accueil) */}
      <div
        className="fixed top-0 left-0 right-0 z-50 bg-[#05070C] pointer-events-none"
        style={{ height: 'env(safe-area-inset-top)' }}
      />
      <div className="fixed top-0 left-0 right-0 z-30 safe-top safe-left safe-right pointer-events-none px-2">
        <div className="max-w-3xl mx-auto pointer-events-auto">
          <div className="hud-bar-crisp rounded-2xl px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[11px] sm:text-xs tabular-nums">
          {/* 4 KPIs cliquables */}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1 text-left"
            aria-label="Afficher le détail des stocks et courbes"
          >
            <div className="flex items-center gap-1 min-w-0">
              <Zap className={`w-3.5 h-3.5 shrink-0 ${mwColor}`} />
              <div className="leading-tight">
                <div className={`font-mono font-semibold ${mwColor}`}>
                  {hud.netFlowMW >= 0 ? `+${Math.round(hud.netFlowMW)}` : Math.round(hud.netFlowMW)}
                  <span className="text-[9px] text-slate-400 ml-0.5">MW</span>
                </div>
                <div className="w-10 h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-300"
                    style={{ width: `${batteryPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 font-mono font-semibold text-amber-300">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{fmt(hud.credits)}</span>
            </div>

            <div className="flex items-center gap-1 font-mono font-semibold text-sky-300">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>{fmt(hud.science)}</span>
            </div>

            <div className={`flex items-center gap-1 font-mono font-semibold ${heatColor}`}>
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{Math.round(hud.globalHeat)}%</span>
            </div>

            <span className="text-slate-400 hidden sm:inline">
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          {/* Vitesse + Mute + Paramètres */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setSpeed(speed === 0 ? 1 : 0)}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                speed === 0 ? 'bg-amber-500/25 text-amber-300' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Pause"
            >
              {speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
              className={`h-7 px-1.5 rounded-lg flex items-center gap-0.5 font-mono text-[10px] font-bold transition ${
                speed > 1 ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Vitesse simulation"
            >
              <FastForward className="w-3 h-3" />
              x{speed === 0 ? 1 : speed}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
              aria-label="Audio"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-cyan-300/90 hover:bg-white/10"
              aria-label="Guide rapide"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => openModal('settings')}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
              aria-label="Paramètres"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panneau dépliable : 8 ressources + courbe MW */}
        {expanded && (
          <div className="hud-bar-crisp rounded-2xl mt-1.5 p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
              <span>Ère {hud.era} · Cycle {hud.cycle}</span>
              <span>
                Prod {Math.round(hud.powerProdMW)} MW · Dem {Math.round(hud.powerDemandMW)} MW · Pertes {hud.powerLossMW.toFixed(1)} MW
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {ALL_RESOURCES.map((rid) => {
                const cfg = ECONOMY_CONFIG.resources[rid];
                const qty = hud.resources[rid];
                const pct = Math.min(100, (qty / Math.max(1, hud.storageCap)) * 100);
                return (
                  <div key={rid} className="bg-slate-900/70 rounded-lg px-2 py-1 border border-slate-700/50">
                    <div className="flex items-center justify-between text-[10px]">
                      <span style={{ color: cfg.color }} className="font-bold">
                        {cfg.symbol}
                      </span>
                      <span className="font-mono text-slate-200">{fmt(qty)}</span>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full mt-1 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: cfg.color }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sparkline flux MW net */}
            <div className="bg-slate-950/60 rounded-lg p-2 border border-slate-800">
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Flux énergétique net (historique)</span>
                <span className="font-mono text-cyan-300">Batterie {Math.round(hud.storedMWh)} / {Math.round(hud.maxStorageMWh)} MWh</span>
              </div>
              <svg viewBox="0 0 280 34" className="w-full h-8 overflow-visible">
                <line x1="0" y1="17" x2="280" y2="17" stroke="rgba(148,163,184,0.28)" strokeDasharray="3 3" />
                {hud.mwHistory.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#00E5FF"
                    strokeWidth="2"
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
    </div>
    <QuickHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
