import { Cpu, TrendingUp, FileText, Orbit, Layers } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { OverlayMode } from '../engine/types';

const OVERLAY_ORDER: OverlayMode[] = ['standard', 'thermal', 'power', 'biome'];
const OVERLAY_LABELS: Record<OverlayMode, string> = {
  standard: 'Std',
  thermal: 'Therm',
  power: 'Réseau',
  biome: 'Biome',
};

export function BottomDock() {
  const hud = useGameStore((s) => s.hud);
  const activeModal = useGameStore((s) => s.activeModal);
  const overlay = useGameStore((s) => s.overlay);
  const openModal = useGameStore((s) => s.openModal);
  const setOverlay = useGameStore((s) => s.setOverlay);

  const cycleOverlay = () => {
    const next = OVERLAY_ORDER[(OVERLAY_ORDER.indexOf(overlay) + 1) % OVERLAY_ORDER.length];
    setOverlay(next);
  };

  const showDyson = hud.era >= 5;

  const btnCls = (active: boolean) =>
    `relative flex-1 min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition active:scale-95 ${
      active
        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
        : 'text-slate-300 hover:bg-white/5 border border-transparent'
    }`;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 safe-bottom safe-left safe-right pointer-events-none px-2 pb-1">
      <div className="max-w-md mx-auto pointer-events-auto glass-tactical rounded-2xl p-1 flex items-center gap-1">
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
