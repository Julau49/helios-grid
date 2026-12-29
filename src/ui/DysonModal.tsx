import { X, Orbit, Sparkles } from 'lucide-react';
import { ECONOMY_CONFIG } from '../engine/data_registry';
import { getDysonStageCost } from '../engine/dyson_engine';
import { computeModifiers } from '../engine/tech_engine';
import type { GameState, ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function DysonModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const advanceDyson = useGameStore((s) => s.advanceDyson);
  const startPrestige = useGameStore((s) => s.startPrestige);

  const mods = computeModifiers(sim.state);
  const nextCost = getDysonStageCost(sim.state, mods);

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/90 backdrop-blur-md flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-amber-400/25">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-amber-300 flex items-center gap-1.5">
            <Orbit className="w-4 h-4" />
            Projet Anneau de Dyson ({hud.dysonStage}/5)
          </h2>
          <p className="text-[11px] text-slate-400">
            Plans Ancestraux : Niv. {hud.prestigeLevel} (+{hud.prestigeLevel * 10} % rendement global)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 rounded-xl glass-tactical flex items-center justify-center text-slate-200"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {ECONOMY_CONFIG.dysonStages.map((st) => {
          const done = hud.dysonStage >= st.stage;
          const isNext = hud.dysonStage + 1 === st.stage;
          return (
            <div
              key={st.stage}
              className={`glass-tactical rounded-2xl p-3 space-y-1.5 ${
                done ? 'border-emerald-400/60 bg-emerald-950/25' : isNext ? 'border-amber-400/60' : 'opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-100">
                  {st.stage}. {st.name}
                </span>
                <span className={`text-[10px] font-mono ${done ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {done ? 'ACHEVÉ' : isNext ? 'EN COURS' : 'VERROUILLÉ'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{st.description}</p>
              {isNext && nextCost && (
                <div className="pt-1 space-y-2">
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className={hud.credits >= nextCost.credits ? 'text-emerald-300' : 'text-rose-400'}>
                      {nextCost.credits.toLocaleString('fr-FR')} ₡
                    </span>
                    {Object.entries(nextCost.resources).map(([res, amt]) => (
                      <span
                        key={res}
                        className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-emerald-300' : 'text-rose-400'}
                      >
                        {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                      </span>
                    ))}
                  </div>
                  <div className="text-[10px] font-mono text-cyan-300 flex justify-between">
                    <span>Stabilisation orbitale</span>
                    <span>
                      {Math.min(st.sustainedTicksReq, Math.floor(hud.dysonSustainedTicks))}/{st.sustainedTicksReq}s · Surplus ≥ {Math.round(st.minSurplusMW * 0.5)} MW
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (hud.dysonSustainedTicks / Math.max(1, st.sustainedTicksReq)) * 100)}%`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={advanceDyson}
                    className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs"
                  >
                    Lancer le Stade {st.stage}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {hud.dysonStage >= 5 && (
          <div className="glass-tactical rounded-2xl p-4 border-emerald-400/60 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>Cœur Hélios Activé — Prestige Disponible</span>
            </div>
            <p className="text-xs text-slate-300">
              Poursuivez en mode infini ou colonisez une exoplanète extrême pour gagner +10 % de rendement cumulatif.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['tidally_locked', 'volcanic', 'cryo_desert'] as GameState['planetModifier'][]).map((mod) => {
                const m = ECONOMY_CONFIG.prestige.modifiers[mod];
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => startPrestige(mod)}
                    className="rounded-xl p-2.5 bg-slate-900/80 border border-cyan-400/40 text-left"
                  >
                    <div className="text-xs font-semibold text-cyan-200">{m.name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{m.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
