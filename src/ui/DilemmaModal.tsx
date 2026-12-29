import { useGameStore } from '../store/useGameStore';
import { WarnIcon } from './Icons';

export function DilemmaModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const resolveDilemma = useGameStore((s) => s.resolveDilemma);

  const d = hud.pendingDilemma;
  if (!d) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#090C10]/88 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp aero-reticle max-w-md w-full p-4 space-y-3 border-[#F2A65A]/60">
        <div className="flex items-start gap-2.5 pb-2 border-b border-[#EAE4D3]/12">
          <WarnIcon className="w-5 h-5 text-[#F2A65A] shrink-0 mt-0.5" />
          <div>
            <div className="text-[9.5px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
              Directive Prioritaire // Décision Commandement
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#EAE4D3] mt-0.5">{d.title}</h2>
            <p className="text-xs text-[#EAE4D3]/78 mt-1 leading-relaxed">{d.description}</p>
          </div>
        </div>

        <div className="space-y-2">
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
                className="w-full text-left aero-card aero-card-amber p-3 hover:border-[#F2A65A] transition disabled:opacity-35"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-[#EAE4D3]">{c.label}</div>
                <div className="text-[10.5px] font-telemetry text-[#F2A65A] mt-0.5">{c.effectSummary}</div>
                {missingTech && (
                  <div className="text-[9.5px] font-telemetry text-[#FF3B30] mt-0.5 uppercase">Technologie requise</div>
                )}
                {missingCredits && (
                  <div className="text-[9.5px] font-telemetry text-[#FF3B30] mt-0.5 uppercase">
                    Crédits insuffisants ({c.requiredCredits} ₡)
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
