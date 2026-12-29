import { EVENTS } from '../engine/data_registry';
import { getRegionNameForTile } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, InfoIcon, WarnIcon, WrenchIcon } from './Icons';

/**
 * Alertes critiques transitoires uniquement (plus de tracker de mission empilé ici).
 */
export function EventBanner() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const toast = useGameStore((s) => s.toast);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const repairAll = useGameStore((s) => s.repairAll);

  const activeEv = hud.activeEvents[0];
  const evDef = activeEv ? EVENTS.find((e) => e.id === activeEv.id) : null;
  const evRegion =
    activeEv?.targetTileId !== undefined
      ? getRegionNameForTile(sim.tiles, activeEv.targetTileId, sim.state.seed)
      : null;

  const repairSum = sim.getGlobalRepairSummary();
  const canRepairAll = hud.credits >= repairSum.credits && hud.resources.tic >= repairSum.tic;
  const eclipseLeft = sim.state.eclipseRemainingTicks ?? 0;

  if (!eclipseLeft && hud.blackoutSec <= 0 && repairSum.count < 2 && !evDef && !toast) {
    return null;
  }

  return (
    <div className="w-full pointer-events-none flex flex-col items-center gap-1 px-1">
      {eclipseLeft > 0 && (
        <div className="hud-bar-crisp border-[#5BF0FF]/75 bg-[#091522] text-[#DCF7FF] px-3 py-1 text-[10px] font-telemetry uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
          <i className="led-dot led-plasma" />
          <span>Grande Éclipse — {eclipseLeft}s</span>
        </div>
      )}

      {hud.blackoutSec > 0 && (
        <div className="hud-bar-crisp border-[#FF3B30]/75 bg-[#2A0E0C] text-[#FFD1CE] px-3 py-1 text-[10px] font-telemetry uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
          <WarnIcon className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
          <span>Coupure réseau — Reprise {hud.blackoutSec}s</span>
        </div>
      )}

      {repairSum.count >= 2 && (
        <button
          type="button"
          disabled={!canRepairAll}
          onClick={repairAll}
          className="pointer-events-auto hud-bar-crisp border-[#34D399]/55 text-[#34D399] px-3 py-1 text-[10px] font-telemetry uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-45"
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
          className="pointer-events-auto hud-bar-crisp border-[#F2A65A]/55 text-[#EAE4D3] px-3 py-1 text-[10px] font-telemetry flex items-start gap-1.5 max-w-md text-left leading-snug"
        >
          <i className="led-dot led-amber mt-1" />
          <span>
            <strong className="text-[#F2A65A] uppercase">{evDef.name}</strong>
            {evRegion ? ` — ${evRegion}` : ''} · {activeEv.remainingTicks}s
          </span>
        </button>
      )}

      {toast && (
        <div
          className={`pointer-events-auto hud-bar-crisp px-3 py-1 text-[10px] font-telemetry flex items-center gap-1.5 max-w-md leading-snug ${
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
