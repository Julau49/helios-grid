import { ECONOMY_CONFIG } from '../engine/data_registry';
import { getDysonStageCost } from '../engine/dyson_engine';
import { computeModifiers } from '../engine/tech_engine';
import type { GameState, ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon, OrbitIcon } from './Icons';

export function DysonModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const advanceDyson = useGameStore((s) => s.advanceDyson);
  const startPrestige = useGameStore((s) => s.startPrestige);

  const mods = computeModifiers(sim.state);
  const nextCost = getDysonStageCost(sim.state, mods);

  return (
    <div className="fixed inset-0 z-40 bg-[#090C10] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#F2A65A]/25 bg-[#10161E] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
            Mégastructure Orbitale // Prog. {hud.dysonStage}/5
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#EAE4D3] flex items-center gap-1.5">
            <OrbitIcon className="w-4 h-4 text-[#F2A65A]" />
            Projet Anneau de Dyson
          </h2>
          <p className="text-[10px] font-telemetry text-[#8C96A4]">
            Plans Ancestraux NV.{hud.prestigeLevel} (+{hud.prestigeLevel * 10}% rendement global)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 aero-btn bg-[#090C10] border border-[#F2A65A]/35 flex items-center justify-center text-[#EAE4D3]"
          aria-label="Fermer"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {ECONOMY_CONFIG.dysonStages.map((st) => {
          const done = hud.dysonStage >= st.stage;
          const isNext = hud.dysonStage + 1 === st.stage;
          return (
            <div
              key={st.stage}
              className={`aero-card p-3 space-y-1.5 ${
                done ? 'border-[#34D399]/60' : isNext ? 'aero-card-amber' : 'opacity-55'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[#EAE4D3]">
                  0{st.stage}. {st.name}
                </span>
                <span className={`text-[9.5px] font-telemetry uppercase ${done ? 'text-[#34D399]' : 'text-[#F2A65A]'}`}>
                  {done ? 'ACHEVÉ' : isNext ? 'ACTIF' : 'VERROUILLÉ'}
                </span>
              </div>
              <p className="text-[11px] text-[#EAE4D3]/75">{st.description}</p>
              {isNext && nextCost && (
                <div className="pt-1 space-y-2">
                  <div className="flex flex-wrap gap-2 text-[10px] font-telemetry">
                    <span className={hud.credits >= nextCost.credits ? 'text-[#34D399]' : 'text-[#FF3B30]'}>
                      {nextCost.credits.toLocaleString('fr-FR')} ₡
                    </span>
                    {Object.entries(nextCost.resources).map(([res, amt]) => (
                      <span
                        key={res}
                        className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-[#34D399]' : 'text-[#FF3B30]'}
                      >
                        {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                      </span>
                    ))}
                  </div>
                  <div className="text-[10px] font-telemetry text-[#2CE6FF] flex justify-between">
                    <span>STABILISATION</span>
                    <span>
                      {Math.min(st.sustainedTicksReq, Math.floor(hud.dysonSustainedTicks))}/{st.sustainedTicksReq}s · ≥{Math.round(st.minSurplusMW * 0.5)} MW
                    </span>
                  </div>
                  <div className="w-full h-2 seg-track">
                    <div
                      className="h-full bg-[#F2A65A] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (hud.dysonSustainedTicks / Math.max(1, st.sustainedTicksReq)) * 100)}%`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={advanceDyson}
                    className="w-full py-2.5 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase tracking-widest font-bold text-xs"
                  >
                    Engager le Stade {st.stage}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {hud.dysonStage >= 5 && (
          <div className="aero-card border-[#34D399]/65 p-4 space-y-3">
            <div className="text-[#34D399] font-telemetry uppercase tracking-[0.18em] font-bold text-xs">
              Cœur Hélios Actif — Transit Prestige Ouvert
            </div>
            <p className="text-xs text-[#EAE4D3]/80">
              Restez en orbite infinie ou engagez une nouvelle exoplanète extrême (+10 % rendement cumulatif).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['tidally_locked', 'volcanic', 'cryo_desert'] as GameState['planetModifier'][]).map((mod) => {
                const m = ECONOMY_CONFIG.prestige.modifiers[mod];
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => startPrestige(mod)}
                    className="aero-btn p-2.5 bg-[#090C10] border border-[#F2A65A]/40 text-left hover:border-[#F2A65A]"
                  >
                    <div className="text-xs font-bold uppercase text-[#F2A65A]">{m.name}</div>
                    <div className="text-[10px] text-[#8C96A4] mt-0.5">{m.description}</div>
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
