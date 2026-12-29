import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { ClockIcon } from './Icons';

export function OfflineReportModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);

  if (!report) return null;

  const mins = Math.round(report.elapsedSeconds / 60);
  const deltas = Object.entries(report.resourcesDelta).filter(([, v]) => Math.abs(v) >= 1);

  return (
    <div className="fixed inset-0 z-50 bg-[#090C10]/88 flex items-center justify-center p-4">
      <div className="hud-bar-crisp aero-reticle max-w-sm w-full p-4 space-y-3 border-[#F2A65A]/55">
        <div className="flex items-center gap-2.5 pb-2 border-b border-[#EAE4D3]/12">
          <ClockIcon className="w-5 h-5 text-[#F2A65A]" />
          <div>
            <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
              Journal de Veille Automatique
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#EAE4D3]">Rapport de Quart Orbital</h2>
            <p className="text-[10px] font-telemetry text-[#8C96A4]">
              {mins} min écoulées // {report.cyclesSimulated} cycles sans incident
            </p>
          </div>
        </div>

        <div className="aero-card p-3 space-y-1.5 text-xs font-telemetry">
          <div className="flex justify-between text-[#F2A65A]">
            <span>CRÉDITS</span>
            <span>+{report.creditsDelta.toLocaleString('fr-FR')} ₡</span>
          </div>
          <div className="flex justify-between text-[#EAE4D3]">
            <span>TÉLÉMÉTRIE</span>
            <span>+{report.scienceDelta.toLocaleString('fr-FR')} Ω</span>
          </div>
          {deltas.map(([res, val]) => (
            <div key={res} className="flex justify-between text-[#8C96A4]">
              <span>{ECONOMY_CONFIG.resources[res as ResourceId].name}</span>
              <span className={val >= 0 ? 'text-[#34D399]' : 'text-[#FF3B30]'}>
                {val >= 0 ? `+${val}` : val}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="w-full py-2.5 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase tracking-widest font-bold text-xs"
        >
          Reprendre le Quart
        </button>
      </div>
    </div>
  );
}
