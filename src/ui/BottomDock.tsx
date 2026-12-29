import { Cpu, TrendingUp, FileText, Orbit, Layers } from 'lucide-react';
import { BIOME_LABELS } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';
import type { OverlayMode } from '../engine/types';

const OVERLAY_ORDER: OverlayMode[] = ['standard', 'thermal', 'power', 'biome'];
const OVERLAY_LABELS: Record<OverlayMode, string> = {
  standard: 'Std',
  thermal: 'Therm',
  power: 'Réseau',
  biome: 'Biome',
};

/**
 * Barre de navigation inférieure rendue en flux Flexbox (jamais superposée au TileInspectorSheet).
 */
export function BottomDock() {
  const hud = useGameStore((s) => s.hud);
  const activeModal = useGameStore((s) => s.activeModal);
  const overlay = useGameStore((s) => s.overlay);
  const selectedTileId = useGameStore((s) => s.selectedTileId);
  const openModal = useGameStore((s) => s.openModal);
  const setOverlay = useGameStore((s) => s.setOverlay);

  const cycleOverlay = () => {
    const next = OVERLAY_ORDER[(OVERLAY_ORDER.indexOf(overlay) + 1) % OVERLAY_ORDER.length];
    setOverlay(next);
  };

  const showDyson = hud.era >= 5;
  const showLegend = selectedTileId === null;

  const btnCls = (active: boolean) =>
    `relative flex-1 min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition active:scale-95 ${
      active
        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
        : 'text-slate-300 hover:bg-white/5 border border-transparent'
    }`;

  return (
    <div className="w-full flex flex-col items-center gap-1.5 pointer-events-none">
      {showLegend && overlay === 'power' && (
        <div className="hud-bar-crisp rounded-full px-3 py-1 flex flex-wrap justify-center items-center gap-2.5 text-[10px] font-medium pointer-events-none">
          <span className="flex items-center gap-1 text-cyan-300"><i className="w-2 h-2 rounded-full bg-cyan-400" />Transit</span>
          <span className="flex items-center gap-1 text-emerald-300"><i className="w-2 h-2 rounded-full bg-emerald-400" />Charge / Laser</span>
          <span className="flex items-center gap-1 text-amber-300"><i className="w-2 h-2 rounded-full bg-amber-400" />Décharge</span>
          <span className="flex items-center gap-1 text-orange-400"><i className="w-2 h-2 rounded-full bg-orange-500" />Déficit</span>
        </div>
      )}
      {showLegend && overlay === 'biome' && (
        <div className="hud-bar-crisp rounded-full px-3 py-1 flex flex-wrap justify-center items-center gap-2 text-[9px] font-medium pointer-events-none">
          {Object.entries(BIOME_LABELS).map(([k, b]) => (
            <span key={k} className="flex items-center gap-1 text-slate-200">
              <i className="w-2 h-2 rounded-full" style={{ backgroundColor: b.color }} />
              {b.name.split(' ')[0]}
            </span>
          ))}
        </div>
      )}
      <div className="w-full max-w-md mx-auto pointer-events-auto hud-bar-crisp rounded-2xl p-1 flex items-center gap-1">
        <button type="button" onClick={() => openModal('tech')} className={btnCls(activeModal === 'tech')}>
          <Cpu className="w-4 h-4" />
          <span>Tech</span>
          {hud.hasBuyableTech && (
            <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#00FF9D]" />
          )}
        </button>

        <button type="button" onClick={() => openModal('market')} className={btnCls(activeModal === 'market')}>
          <TrendingUp className="w-4 h-4" />
          <span>Marché</span>
        </button>

        <button type="button" onClick={() => openModal('contracts')} className={btnCls(activeModal === 'contracts')}>
          <FileText className="w-4 h-4" />
          <span>Contrats</span>
          {hud.hasDeliverableContract && (
            <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#FFB703]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => openModal(showDyson ? 'dyson' : 'doctrine')}
          className={btnCls(activeModal === 'dyson' || activeModal === 'doctrine')}
        >
          <Orbit className="w-4 h-4" />
          <span>{showDyson ? 'Dyson' : `Ère ${hud.era}`}</span>
          {hud.era >= 2 && hud.doctrine === 'none' && (
            <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={cycleOverlay}
          className={btnCls(overlay !== 'standard')}
          aria-label="Changer l'overlay planétaire"
        >
          <Layers className="w-4 h-4" />
          <span>{OVERLAY_LABELS[overlay]}</span>
        </button>
      </div>
    </div>
  );
}
