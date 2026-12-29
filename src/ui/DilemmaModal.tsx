import { createPortal } from 'react-dom';
import { useGameStore } from '../store/useGameStore';
import { WarnIcon } from './Icons';

export function DilemmaModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const activeTheme = useGameStore((s) => s.activeTheme);
  const resolveDilemma = useGameStore((s) => s.resolveDilemma);

  const d = hud.pendingDilemma;
  if (!d || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-theme={activeTheme}
      className="fixed inset-0 z-[110] pointer-events-auto bg-[#0B162C]/80 flex items-center justify-center pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      <div className="flex flex-col max-h-full w-full max-w-md bg-[var(--hg-bg)] border border-[var(--hg-amber)]/65 rounded-2xl shadow-2xl overflow-hidden text-[var(--hg-ivory)]">
        <div className="shrink-0 flex items-start gap-2.5 px-4 py-3 border-b border-[var(--hg-line)] bg-[var(--hg-panel)]">
          <WarnIcon className="w-5 h-5 text-[var(--hg-amber)] shrink-0 mt-0.5" />
          <div>
            <div className="text-[9.5px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-amber)]">
              Directive Prioritaire // Décision Commandement
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--hg-ivory)] mt-0.5">{d.title}</h2>
          </div>
        </div>

        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3"
          style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
        >
          <p className="text-xs text-[var(--hg-ivory)]/82 leading-relaxed">{d.description}</p>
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
                  className="w-full text-left aero-card aero-card-amber p-3 min-h-[44px] hover:border-[var(--hg-amber)] transition disabled:opacity-35"
                >
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--hg-ivory)]">{c.label}</div>
                  <div className="text-[10.5px] font-telemetry text-[var(--hg-amber)] mt-0.5">{c.effectSummary}</div>
                  {missingTech && (
                    <div className="text-[9.5px] font-telemetry text-[var(--hg-alarm)] mt-0.5 uppercase">Technologie requise</div>
                  )}
                  {missingCredits && (
                    <div className="text-[9.5px] font-telemetry text-[var(--hg-alarm)] mt-0.5 uppercase">
                      Crédits insuffisants ({c.requiredCredits} ₡)
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
