import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { GameState } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function EndingCinematicModal() {
  const ending = useGameStore((s) => s.endingSummary);
  const dismissEnding = useGameStore((s) => s.dismissEnding);
  const startPrestige = useGameStore((s) => s.startPrestige);

  if (!ending) return null;

  const accent =
    ending.endingId === 'equation'
      ? '#5BF0FF'
      : ending.endingId === 'vault'
        ? '#7CE2B9'
        : '#F2A65A';

  return (
    <div className="fixed inset-0 z-50 bg-[#090C10]/94 flex items-center justify-center p-4 safe-top safe-bottom">
      <div
        className="hud-bar-crisp aero-reticle max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        style={{ borderColor: accent }}
      >
        <div className="text-center space-y-1 pb-2 border-b border-[#EAE4D3]/14">
          <div className="text-[9.5px] font-telemetry uppercase tracking-[0.26em]" style={{ color: accent }}>
            Épilogue // {ending.planetName}
          </div>
          <h1 className="text-xl sm:text-2xl font-light tracking-[0.18em] text-[#EAE4D3]">
            {ending.title}
          </h1>
        </div>

        <p className="text-xs sm:text-[13px] text-[#EAE4D3]/90 leading-relaxed">
          {ending.epilogueText}
        </p>

        {ending.trustBonusText && (
          <div className="aero-card p-3" style={{ borderColor: `${accent}88` }}>
            <p className="text-[11px] italic text-[#EAE4D3]/92 leading-snug">{ending.trustBonusText}</p>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10.5px] font-telemetry">
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Cycles</div>
            <div className="text-[#EAE4D3] font-bold">{ending.cycles}</div>
          </div>
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Pointe MW</div>
            <div className="text-[#2CE6FF] font-bold">{ending.peakMW} MW</div>
          </div>
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Chaleur moy.</div>
            <div className="text-[#F2A65A] font-bold">{ending.avgHeat} %</div>
          </div>
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Techs</div>
            <div className="text-[#EAE4D3] font-bold">{ending.techsUnlocked}/54</div>
          </div>
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Anomalies</div>
            <div className="text-[#5BF0FF] font-bold">{ending.anomaliesResolved}/12</div>
          </div>
          <div className="aero-card p-2 text-center">
            <div className="text-[#8C96A4] text-[9px] uppercase">Reliques</div>
            <div className="text-[#34D399] font-bold">{ending.relicsFound}/10</div>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={dismissEnding}
            className="w-full py-2.5 aero-btn bg-[#10161E] border border-[#EAE4D3]/30 text-[#EAE4D3] font-telemetry uppercase tracking-[0.18em] font-bold text-xs"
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
                  onClick={() => startPrestige(mod)}
                  className="aero-btn p-2 bg-[#F2A65A]/15 border border-[#F2A65A]/50 text-left"
                >
                  <div className="text-[10px] font-bold uppercase text-[#F2A65A]">{m.name}</div>
                  <div className="text-[9px] text-[#EAE4D3]/75 leading-tight">Prestige +10 %</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
