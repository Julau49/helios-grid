import { useState } from 'react';
import { canUnlockEndingC } from '../engine/campaign_engine';
import { ECONOMY_CONFIG } from '../engine/data_registry';
import { getDysonStageCost } from '../engine/dyson_engine';
import type { EndingId } from '../engine/narrative_types';
import { computeModifiers } from '../engine/tech_engine';
import type { GameState, ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon, OrbitIcon } from './Icons';

export function DysonModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const depositDyson = useGameStore((s) => s.depositDyson);
  const advanceDyson = useGameStore((s) => s.advanceDyson);
  const startPrestige = useGameStore((s) => s.startPrestige);
  const [selectedEnding, setSelectedEnding] = useState<EndingId | undefined>(sim.state.campaign?.chosenEnding);

  const mods = computeModifiers(sim.state);
  const nextCost = getDysonStageCost(sim.state, mods);
  const endingAlreadyChosen = Boolean(sim.state.campaign?.chosenEnding);
  const activeEnding = sim.state.campaign?.chosenEnding ?? selectedEnding;
  const endingCUnlocked = canUnlockEndingC(sim.state);

  return (
    <div className="fixed inset-0 z-40 bg-[var(--hg-bg)] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--hg-line)] bg-[var(--hg-panel)] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-amber)]">
            Mégastructure Orbitale // Prog. {hud.dysonStage}/5
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[var(--hg-ivory)] flex items-center gap-1.5">
            <OrbitIcon className="w-4 h-4 text-[var(--hg-amber)]" />
            Projet Anneau de Dyson
          </h2>
          <p className="text-[10px] font-telemetry text-[var(--hg-muted)]">
            Plans Ancestraux NV.{hud.prestigeLevel} (+{hud.prestigeLevel * 10}% rendement global)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="min-w-[40px] min-h-[40px] aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] flex items-center justify-center text-[var(--hg-ivory)]"
          aria-label="Fermer"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {ECONOMY_CONFIG.dysonStages.map((st) => {
          const done = hud.dysonStage >= st.stage;
          const isNext = hud.dysonStage + 1 === st.stage;
          const hasAnyDepositable =
            isNext &&
            nextCost &&
            Object.entries(nextCost.remainingResources).some(
              ([res, rem]) => (rem ?? 0) > 0 && Math.floor(hud.resources[res as ResourceId]) >= 1
            );

          return (
            <div
              key={st.stage}
              className={`aero-card p-3 space-y-1.5 ${
                done ? 'border-[#34D399]/60' : isNext ? 'aero-card-amber' : 'opacity-55'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[var(--hg-ivory)]">
                  0{st.stage}. {st.name}
                </span>
                <span className={`text-[9.5px] font-telemetry uppercase ${done ? 'text-[#34D399]' : 'text-[var(--hg-amber)]'}`}>
                  {done ? 'ACHEVÉ' : isNext ? 'ACTIF' : 'VERROUILLÉ'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--hg-ivory)]/75">{st.description}</p>
              {isNext && nextCost && (
                <div className="pt-1 space-y-2">
                  <div className="flex flex-wrap gap-2 text-[10px] font-telemetry">
                    <span className={hud.credits >= nextCost.credits ? 'text-[#34D399]' : 'text-[#FF3B30]'}>
                      {nextCost.credits.toLocaleString('fr-FR')} ₡
                    </span>
                    {Object.entries(nextCost.resources).map(([res, req]) => {
                      const r = res as ResourceId;
                      const deposited = Math.floor(hud.dysonProgress?.[r] ?? 0);
                      const target = req ?? 0;
                      const rem = Math.max(0, target - deposited);
                      const ok = rem === 0 || hud.resources[r] >= rem;
                      return (
                        <span key={res} className={ok ? 'text-[#34D399]' : 'text-[#FF3B30]'}>
                          {deposited}/{target} {ECONOMY_CONFIG.resources[r].symbol}
                        </span>
                      );
                    })}
                  </div>
                  <div className="text-[10px] font-telemetry text-[#2CE6FF] flex justify-between">
                    <span>STABILISATION</span>
                    <span>
                      {Math.min(st.sustainedTicksReq, Math.floor(hud.dysonSustainedTicks))}/{st.sustainedTicksReq}s · ≥{Math.round(st.minSurplusMW)} MW
                    </span>
                  </div>
                  <div className="w-full h-2 seg-track">
                    <div
                      className="h-full bg-[var(--hg-amber)] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (hud.dysonSustainedTicks / Math.max(1, st.sustainedTicksReq)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasAnyDepositable}
                      onClick={() => depositDyson()}
                      className="w-full py-2.5 aero-btn bg-[var(--hg-panel)] border border-[rgba(var(--hg-amber-rgb),0.55)] text-[var(--hg-amber)] font-telemetry uppercase tracking-wider font-bold text-[11px] disabled:opacity-35"
                    >
                      Transférer les stocks
                    </button>
                    <button
                      type="button"
                      onClick={advanceDyson}
                      className="w-full py-2.5 aero-btn bg-[var(--hg-amber)] text-[var(--hg-bg)] font-telemetry uppercase tracking-widest font-bold text-[11px]"
                    >
                      Engager le Stade {st.stage}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {hud.dysonStage >= 5 && (
          <div className="aero-card border-[var(--hg-ok)]/65 p-4 space-y-3">
            <div className="text-[var(--hg-ok)] font-telemetry uppercase tracking-[0.18em] font-bold text-xs">
              Cœur Hélios Actif — Transit Prestige Ouvert
            </div>
            <p className="text-xs text-[var(--hg-ivory)]/80">
              Restez en orbite infinie ou engagez une nouvelle exoplanète extrême (+10 % rendement cumulatif).
            </p>
            {!endingAlreadyChosen && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-telemetry uppercase tracking-wider text-[var(--hg-amber)]">
                  Sélectionnez votre fin avant le transit :
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'beacon', label: 'Fin A — Phare d’Hélio', ok: true },
                      { id: 'vault', label: 'Fin B — Voûte Silencieuse', ok: true },
                      { id: 'equation', label: 'Fin C — Équation Libre', ok: endingCUnlocked },
                    ] as Array<{ id: EndingId; label: string; ok: boolean }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!opt.ok}
                      onClick={() => setSelectedEnding(opt.id)}
                      className={`aero-btn p-2 text-[10.5px] font-telemetry border text-left disabled:opacity-35 ${
                        activeEnding === opt.id
                          ? 'bg-[var(--hg-amber)] text-[var(--hg-bg)] border-[var(--hg-amber)] font-bold'
                          : 'bg-[var(--hg-bg)] text-[var(--hg-ivory)] border-[var(--hg-line)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['tidally_locked', 'volcanic', 'cryo_desert'] as GameState['planetModifier'][]).map((mod) => {
                const m = ECONOMY_CONFIG.prestige.modifiers[mod];
                return (
                  <button
                    key={mod}
                    type="button"
                    disabled={!activeEnding}
                    onClick={() => startPrestige(mod, activeEnding)}
                    className="aero-btn p-2.5 bg-[var(--hg-bg)] border border-[var(--hg-line)] text-left hover:border-[var(--hg-amber)] disabled:opacity-40"
                  >
                    <div className="text-xs font-bold uppercase text-[var(--hg-amber)]">{m.name}</div>
                    <div className="text-[10px] text-[var(--hg-muted)] mt-0.5">{m.description}</div>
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
