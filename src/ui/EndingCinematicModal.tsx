import { createPortal } from 'react-dom';
import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { GameState } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function EndingCinematicModal() {
  const ending = useGameStore((s) => s.endingSummary);
  const activeTheme = useGameStore((s) => s.activeTheme);
  const dismissEnding = useGameStore((s) => s.dismissEnding);
  const startPrestige = useGameStore((s) => s.startPrestige);

  if (!ending || typeof document === 'undefined') return null;

  const accent =
    ending.endingId === 'equation'
      ? '#6CE0FF'
      : ending.endingId === 'vault'
        ? '#67D8A8'
        : '#F4BE6B';

  return createPortal(
    <div
      data-theme={activeTheme}
      className="fixed inset-0 z-[110] pointer-events-auto bg-[#0B162C]/88 flex items-center justify-center pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      <div
        className="flex flex-col max-h-full w-full max-w-lg bg-[var(--hg-bg)] border rounded-2xl shadow-2xl overflow-hidden text-[var(--hg-ivory)]"
        style={{ borderColor: accent }}
      >
        <div className="shrink-0 text-center space-y-1 px-5 py-3.5 border-b border-[var(--hg-line)] bg-[var(--hg-panel)]">
          <div className="text-[9.5px] font-telemetry uppercase tracking-[0.26em]" style={{ color: accent }}>
            Épilogue // {ending.planetName}
          </div>
          <h1 className="text-xl sm:text-2xl font-light tracking-[0.18em] text-[var(--hg-ivory)]">
            {ending.title}
          </h1>
        </div>

        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
          style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
        >
          <p className="text-xs sm:text-[13px] text-[var(--hg-ivory)]/90 leading-relaxed">
            {ending.epilogueText}
          </p>

          {ending.trustBonusText && (
            <div className="aero-card p-3" style={{ borderColor: `${accent}88` }}>
              <p className="text-[11px] italic text-[var(--hg-ivory)]/92 leading-snug">{ending.trustBonusText}</p>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10.5px] font-telemetry">
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Cycles</div>
              <div className="text-[var(--hg-ivory)] font-bold">{ending.cycles}</div>
            </div>
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Pointe MW</div>
              <div className="text-[var(--hg-plasma)] font-bold">{ending.peakMW} MW</div>
            </div>
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Chaleur moy.</div>
              <div className="text-[var(--hg-amber)] font-bold">{ending.avgHeat} %</div>
            </div>
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Techs</div>
              <div className="text-[var(--hg-ivory)] font-bold">{ending.techsUnlocked}/54</div>
            </div>
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Anomalies</div>
              <div className="text-[var(--hg-plasma)] font-bold">{ending.anomaliesResolved}/12</div>
            </div>
            <div className="aero-card p-2 text-center">
              <div className="text-[var(--hg-muted)] text-[9px] uppercase">Reliques</div>
              <div className="text-[var(--hg-ok)] font-bold">{ending.relicsFound}/10</div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-5 py-3 border-t border-[var(--hg-line)] bg-[var(--hg-panel)] space-y-2">
          <button
            type="button"
            onClick={dismissEnding}
            className="w-full min-h-[44px] aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] text-[var(--hg-ivory)] font-telemetry uppercase tracking-[0.18em] font-bold text-xs"
          >
            Continuer en Orbite Libre
          </button>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {(['tidally_locked', 'volcanic', 'cryo_desert'] as GameState['planetModifier'][]).map((mod) => {
              const m = ECONOMY_CONFIG.prestige.modifiers[mod];
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => startPrestige(mod, ending.endingId)}
                  className="aero-btn p-2 min-h-[44px] bg-[var(--hg-amber)]/15 border border-[var(--hg-amber)]/50 text-left"
                >
                  <div className="text-[10px] font-bold uppercase text-[var(--hg-amber)]">{m.name}</div>
                  <div className="text-[9px] text-[var(--hg-ivory)]/75 leading-tight">Prestige +10 %</div>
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
