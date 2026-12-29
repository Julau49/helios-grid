import { AlertCircle } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export function DilemmaModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const resolveDilemma = useGameStore((s) => s.resolveDilemma);

  const d = hud.pendingDilemma;
  if (!d) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="glass-tactical rounded-2xl max-w-md w-full p-4 space-y-3 border-amber-400/50">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
              Décision Stratégique Requise
            </div>
            <h2 className="text-sm font-bold text-slate-100 mt-0.5">{d.title}</h2>
            <p className="text-xs text-slate-300 mt-1">{d.description}</p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {d.choices.map((c) => {
            const missingTech = c.requiredTechId && !sim.state.unlockedTechs.includes(c.requiredTechId);
            const missingCredits = c.requiredCredits && sim.state.credits < c.requiredCredits;
            const disabled = Boolean(missingTech || missingCredits);

            return (
              <button
                key={c.id}
                type="button"
                disabled={disabled}
                onClick={() => resolveDilemma(c.id)}
                className="w-full text-left rounded-xl p-3 bg-slate-900/80 border border-cyan-400/30 hover:border-cyan-300 transition disabled:opacity-40"
              >
                <div className="text-xs font-semibold text-slate-100">{c.label}</div>
                <div className="text-[11px] text-cyan-300 mt-0.5">{c.effectSummary}</div>
                {missingTech && (
                  <div className="text-[10px] text-rose-300 mt-0.5">Technologie requise</div>
                )}
                {missingCredits && (
                  <div className="text-[10px] text-rose-300 mt-0.5">Crédits insuffisants ({c.requiredCredits} ₡)</div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
