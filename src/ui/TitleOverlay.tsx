import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';

/**
 * Écran Titre affiche poétique (« Atlas Poétique » v7.0) :
 * laisse toute la planète vivante (oiseaux, nuages, Voie Lactée, compagnon céleste)
 * respirer au centre de l'écran portrait.
 */
export function TitleOverlay() {
  const titleVisible = useGameStore((s) => s.titleVisible);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const sim = useGameStore((s) => s.sim);
  const startNewColony = useGameStore((s) => s.startNewColony);
  const resumeColony = useGameStore((s) => s.resumeColony);

  if (!titleVisible) return null;

  const id = getPlanetIdentity(sim.state.seed);
  const prettyDesignation = id.fullDesignation.replace(/\s*\/\/\s*/g, ' · ');

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between safe-top safe-bottom px-6 py-8">
      {/* Légère vignette indigo douce haute/basse pour lisibilité sans voiler le ciel */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,22,48,0.58) 0%, rgba(11,22,48,0.0) 34%, rgba(11,22,48,0.0) 68%, rgba(11,22,48,0.68) 100%)',
        }}
      />

      {/* Affiche supérieure : cartouche délicat, titre crème-or, filet étoilé */}
      <div className="relative text-center flex flex-col items-center gap-2.5 pt-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#182b52]/75 border border-[#f5e0b8]/28 text-[10px] font-display tracking-[0.14em] text-[#f5c36e] shadow-[inset_0_1px_0_rgba(255,248,232,0.16)]">
          <span className="led-dot led-amber" />
          <span>{prettyDesignation}</span>
        </div>

        <h1
          className="font-display text-[42px] sm:text-[54px] font-semibold leading-none tracking-[0.18em] pl-[0.18em] text-[#faf4e8]"
          style={{
            textShadow: '0 4px 26px rgba(245, 195, 110, 0.30), 0 2px 10px rgba(8, 16, 38, 0.65)',
          }}
        >
          HELIOS GRID
        </h1>

        <div className="flex items-center gap-2.5 w-40 opacity-85">
          <span className="flex-1 h-px bg-gradient-to-r from-transparent to-[#f5c36e]/80" />
          <svg viewBox="0 0 16 16" className="w-3 h-3 text-[#f5c36e] shrink-0" aria-hidden="true">
            <path d="M8 1 L9.6 6.4 L15 8 L9.6 9.6 L8 15 L6.4 9.6 L1 8 L6.4 6.4 Z" fill="currentColor" />
          </svg>
          <span className="flex-1 h-px bg-gradient-to-l from-transparent to-[#f5c36e]/80" />
        </div>

        <p className="font-display text-[13px] tracking-[0.12em] text-[#faf4e8]/80">
          Petit monde d&apos;énergie solaire
        </p>
      </div>

      {/* Boutons pilules satinés arrondis */}
      <div className="relative pointer-events-auto flex flex-col items-center gap-2.5 pb-4 max-w-[280px] w-full mx-auto">
        {hasSavedGame && (
          <button
            type="button"
            onClick={resumeColony}
            className="w-full py-3.5 rounded-full bg-gradient-to-b from-[#f8d084] to-[#eab256] text-[#102042] font-display tracking-[0.10em] font-semibold text-sm active:scale-[0.98] transition cta-soft-pulse"
          >
            Reprendre la colonie
          </button>
        )}
        <button
          type="button"
          onClick={startNewColony}
          className={`w-full py-3.5 rounded-full font-display tracking-[0.10em] font-semibold text-sm active:scale-[0.98] transition ${
            hasSavedGame
              ? 'bg-[#182b52]/88 border border-[#f5e0b8]/38 text-[#faf4e8] shadow-[inset_0_1px_0_rgba(255,248,232,0.18)]'
              : 'bg-gradient-to-b from-[#f8d084] to-[#eab256] text-[#102042] cta-soft-pulse'
          }`}
        >
          Établir l&apos;orbite
        </button>
      </div>
    </div>
  );
}
