import { Clock } from 'lucide-react';
import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function OfflineReportModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);

  if (!report) return null;

  const mins = Math.round(report.elapsedSeconds / 60);
  const deltas = Object.entries(report.resourcesDelta).filter(([, v]) => Math.abs(v) >= 1);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-tactical rounded-2xl max-w-sm w-full p-4 space-y-3 border-cyan-400/50">
        <div className="flex items-center gap-2 text-cyan-300">
          <Clock className="w-5 h-5" />
          <div>
            <h2 className="text-sm font-bold text-slate-100">Rapport de Quart Orbital</h2>
            <p className="text-[10px] text-slate-400">
              {mins} min écoulées ({report.cyclesSimulated} cycles simulés sans incident)
            </p>
          </div>
        </div>

        <div className="bg-slate-900/75 rounded-xl p-3 space-y-1.5 text-xs font-mono">
          <div className="flex justify-between text-amber-300">
            <span>Crédits</span>
            <span>+{report.creditsDelta.toLocaleString('fr-FR')} ₡</span>
          </div>
          <div className="flex justify-between text-sky-300">
            <span>Science</span>
            <span>+{report.scienceDelta.toLocaleString('fr-FR')} Ω</span>
          </div>
          {deltas.map(([res, val]) => (
            <div key={res} className="flex justify-between text-slate-300">
              <span>{ECONOMY_CONFIG.resources[res as ResourceId].name}</span>
              <span className={val >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                {val >= 0 ? `+${val}` : val}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
        >
          Reprendre le Commandement
        </button>
      </div>
    </div>
  );
}
