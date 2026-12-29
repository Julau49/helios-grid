import { useState } from 'react';
import { EVENTS } from '../engine/data_registry';
import { getRegionNameForTile } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, InfoIcon, WarnIcon, WrenchIcon } from './Icons';

const ONBOARDING_STEPS = [
  { text: 'Elena : « Foreuse silicium sur un cratère voisin, et vite. » (+80 ₡)', action: 'tile' as const },
  { text: 'Elena : « Pose un Labo Télémétrie pour ouvrir nos brevets. » (+15 Ω)', action: 'tile' as const },
  { text: 'Elena : « Valide notre première techno dans le bureau d’études. » (+140 ₡)', action: 'tech' as const },
  { text: 'Marek : « Signe et expédie ton premier contrat orbital. » (+25 Ω)', action: 'contracts' as const },
  { text: 'Elena : « Étends la grille à 7 structures avant la prochaine nuit. » (+220 ₡)', action: 'tile' as const },
];

export function EventBanner() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const toast = useGameStore((s) => s.toast);
  const openModal = useGameStore((s) => s.openModal);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const repairAll = useGameStore((s) => s.repairAll);
  const [missionCollapsed, setMissionCollapsed] = useState(false);

  const activeEv = hud.activeEvents[0];
  const evDef = activeEv ? EVENTS.find((e) => e.id === activeEv.id) : null;
  const evRegion =
    activeEv?.targetTileId !== undefined
      ? getRegionNameForTile(sim.tiles, activeEv.targetTileId, sim.state.seed)
      : null;

  const repairSum = sim.getGlobalRepairSummary();
  const canRepairAll = hud.credits >= repairSum.credits && hud.resources.tic >= repairSum.tic;
  const showOnboarding = hud.era === 1 && hud.onboardingStep < 5;
  const step = ONBOARDING_STEPS[hud.onboardingStep];

  const handleGuideClick = () => {
    if (!step) return;
    if (step.action === 'tech') openModal('tech');
    else if (step.action === 'contracts') openModal('contracts');
    else {
      const tid = sim.getSuggestedTileForOnboarding();
      if (tid !== null) focusAlertTile(tid);
    }
  };

  return (
    <div className="w-full pointer-events-none flex flex-col items-center gap-1.5 px-1">
      {hud.blackoutSec > 0 && (
        <div className="hud-bar-crisp border-[#FF3B30]/75 bg-[#2A0E0C] text-[#FFD1CE] px-3 py-1 text-[10.5px] font-telemetry uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
          <WarnIcon className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
          <span>Coupure réseau — Reprise {hud.blackoutSec}s</span>
        </div>
      )}

      {repairSum.count >= 2 && (
        <button
          type="button"
          disabled={!canRepairAll}
          onClick={repairAll}
          className="pointer-events-auto hud-bar-crisp border-[#34D399]/55 text-[#34D399] px-3 py-1 text-[10px] font-telemetry uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-45 active:scale-[0.98] transition"
        >
          <WrenchIcon className="w-3 h-3 shrink-0" />
          <span>
            Réparer tout ({repairSum.count}) · {repairSum.credits}₡ {repairSum.tic > 0 ? `+ ${repairSum.tic}TiC` : ''}
          </span>
        </button>
      )}

      {evDef && (
        <button
          type="button"
          onClick={() => {
            if (activeEv.targetTileId !== undefined) focusAlertTile(activeEv.targetTileId);
          }}
          className="pointer-events-auto hud-bar-crisp border-[#F2A65A]/55 text-[#EAE4D3] px-3 py-1.5 text-[10.5px] font-telemetry flex items-start gap-1.5 max-w-md text-left leading-snug"
        >
          <i className="led-dot led-amber mt-1" />
          <span>
            <strong className="text-[#F2A65A] uppercase">{evDef.name}</strong>
            {evRegion ? ` — ${evRegion}` : ''} · {activeEv.remainingTicks}s
          </span>
        </button>
      )}

      {/* Carnet de mission organique repliable porté par Elena Vance (multi-lignes complet) */}
      {!evDef && showOnboarding && step && (
        <div className="pointer-events-auto hud-bar-crisp border-[#F2A65A]/45 w-full max-w-md px-2.5 py-1.5">
          <div className="flex items-start gap-1.5">
            <button
              type="button"
              onClick={() => setMissionCollapsed((c) => !c)}
              className="text-[#8C96A4] hover:text-[#EAE4D3] p-0.5 shrink-0 mt-0.5"
              aria-label={missionCollapsed ? "Afficher l'objectif" : "Replier l'objectif"}
            >
              {missionCollapsed ? (
                <ChevronRightIcon className="w-3.5 h-3.5" />
              ) : (
                <ChevronDownIcon className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleGuideClick}
              className="flex-1 min-w-0 text-left flex items-start justify-between gap-2 text-[10.5px] font-telemetry text-[#EAE4D3] active:scale-[0.99] transition"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="text-[#F2A65A] font-bold uppercase tracking-wider inline-block mr-2">
                  NOTE {hud.onboardingStep + 1}/5
                </span>
                {!missionCollapsed && (
                  <p className="text-[#EAE4D3]/92 leading-snug whitespace-normal break-words">
                    {step.text}
                  </p>
                )}
              </div>
              <ChevronRightIcon className="w-3.5 h-3.5 text-[#F2A65A] shrink-0 mt-0.5" />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`pointer-events-auto hud-bar-crisp px-3.5 py-1.5 text-[10.5px] font-telemetry flex items-center gap-1.5 max-w-md leading-snug transition ${
            toast.kind === 'error'
              ? 'border-[#FF3B30]/70 text-[#FFD1CE]'
              : toast.kind === 'success'
                ? 'border-[#34D399]/65 text-[#D1FAE5]'
                : 'border-[#F2A65A]/50 text-[#EAE4D3]'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckIcon className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
          ) : toast.kind === 'error' ? (
            <WarnIcon className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
          ) : (
            <InfoIcon className="w-3.5 h-3.5 text-[#F2A65A] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
