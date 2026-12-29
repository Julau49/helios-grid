import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';

/**
 * Écran Titre Live plein écran : la planète 3D tourne lentement derrière le titre,
 * cadrée sur le terminateur crépusculaire (aucun bloc opaque ni boîte modale générique).
 */
export function TitleOverlay() {
  const titleVisible = useGameStore((s) => s.titleVisible);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const sim = useGameStore((s) => s.sim);
  const startNewColony = useGameStore((s) => s.startNewColony);
  const resumeColony = useGameStore((s) => s.resumeColony);

  if (!titleVisible) return null;

  const id = getPlanetIdentity(sim.state.seed);

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between safe-top safe-bottom px-6 py-8">
      {/* Légère vignette haute et basse pour lisibilité sans masquer le globe */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(9,12,16,0.72) 0%, rgba(9,12,16,0.08) 38%, rgba(9,12,16,0.08) 62%, rgba(9,12,16,0.82) 100%)',
        }}
      />

      {/* Titre sobre et spacieux en haut */}
      <div className="relative text-center space-y-2 pt-4">
        <div className="inline-flex items-center gap-2 text-[9.5px] font-telemetry uppercase tracking-[0.28em] text-[#F2A65A]">
          <span className="led-dot led-amber" />
          <span>{id.fullDesignation}</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-light tracking-[0.34em] text-[#EAE4D3] pl-[0.34em]">
          HELIOS GRID
        </h1>
        <p className="text-[10px] font-telemetry uppercase tracking-[0.24em] text-[#EAE4D3]/62">
          Système d&apos;exploitation orbital
        </p>
      </div>

      {/* Boutons épurés en bas */}
      <div className="relative pointer-events-auto flex flex-col items-center gap-2.5 pb-4 max-w-xs w-full mx-auto">
        {hasSavedGame && (
          <button
            type="button"
            onClick={resumeColony}
            className="w-full py-3.5 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase tracking-[0.22em] font-bold text-xs active:scale-[0.98] transition"
          >
            Reprendre la Colonie
          </button>
        )}
        <button
          type="button"
          onClick={startNewColony}
          className={`w-full py-3 aero-btn font-telemetry uppercase tracking-[0.22em] font-bold text-xs active:scale-[0.98] transition ${
            hasSavedGame
              ? 'bg-[#10161E]/90 border border-[#F2A65A]/50 text-[#EAE4D3]'
              : 'bg-[#F2A65A] text-[#090C10]'
          }`}
        >
          Établir l&apos;Orbite
        </button>
      </div>
    </div>
  );
}
