import { BIOME_LABELS } from '../engine/data_registry';
import type { OverlayMode } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { ContractIcon, MarketIcon, OrbitIcon, OverlayIcon, TechIcon } from './Icons';

const OVERLAY_ORDER: OverlayMode[] = ['standard', 'thermal', 'power', 'biome'];
const OVERLAY_LABELS: Record<OverlayMode, string> = {
  standard: 'OPT',
  thermal: 'THM',
  power: 'PWR',
  biome: 'BIO',
};

/**
 * Console de commande inférieure en flux Flexbox (jamais superposée au TileInspectorSheet).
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
    `relative flex-1 min-h-[48px] aero-btn flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-telemetry uppercase tracking-wider transition active:scale-95 ${
      active
        ? 'bg-[#F2A65A]/18 text-[#F2A65A] border border-[#F2A65A]/55'
        : 'text-[#EAE4D3]/78 hover:bg-white/5 border border-transparent'
    }`;

  return (
    <div className="w-full flex flex-col items-center gap-1.5 pointer-events-none">
      {showLegend && overlay === 'power' && (
        <div className="hud-bar-crisp px-3 py-1 flex flex-wrap justify-center items-center gap-2.5 text-[9.5px] font-telemetry uppercase tracking-wider pointer-events-none">
          <span className="flex items-center gap-1.5 text-[#2CE6FF]"><i className="led-dot led-plasma" />Transit</span>
          <span className="flex items-center gap-1.5 text-[#34D399]"><i className="led-dot led-ok" />Charge/Laser</span>
          <span className="flex items-center gap-1.5 text-[#F2A65A]"><i className="led-dot led-amber" />Décharge</span>
          <span className="flex items-center gap-1.5 text-[#FF3B30]"><i className="led-dot led-alarm" />Déficit</span>
        </div>
      )}
      {showLegend && overlay === 'biome' && (
        <div className="hud-bar-crisp px-3 py-1 flex flex-wrap justify-center items-center gap-2 text-[9px] font-telemetry uppercase tracking-wider pointer-events-none">
          {Object.entries(BIOME_LABELS).map(([k, b]) => (
            <span key={k} className="flex items-center gap-1 text-[#EAE4D3]/85">
              <i className="w-2 h-2" style={{ backgroundColor: b.color }} />
              {b.name.split(' ')[0]}
            </span>
          ))}
        </div>
      )}
      <div className="w-full max-w-md mx-auto pointer-events-auto hud-bar-crisp p-1 flex items-center gap-1">
        <button type="button" onClick={() => openModal('tech')} className={btnCls(activeModal === 'tech')}>
          <TechIcon className="w-4 h-4" />
          <span>Tech</span>
          {hud.hasBuyableTech && <span className="led-dot led-ok absolute top-1.5 right-2.5" />}
        </button>

        <button type="button" onClick={() => openModal('market')} className={btnCls(activeModal === 'market')}>
          <MarketIcon className="w-4 h-4" />
          <span>Marché</span>
        </button>

        <button type="button" onClick={() => openModal('contracts')} className={btnCls(activeModal === 'contracts')}>
          <ContractIcon className="w-4 h-4" />
          <span>Contrats</span>
          {hud.hasDeliverableContract && <span className="led-dot led-amber absolute top-1.5 right-2.5" />}
        </button>

        <button
          type="button"
          onClick={() => openModal(showDyson ? 'dyson' : 'doctrine')}
          className={btnCls(activeModal === 'dyson' || activeModal === 'doctrine')}
        >
          <OrbitIcon className="w-4 h-4" />
          <span>{showDyson ? 'Dyson' : `Ère ${hud.era}`}</span>
          {hud.era >= 2 && hud.doctrine === 'none' && (
            <span className="led-dot led-amber absolute top-1.5 right-2.5 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={cycleOverlay}
          className={btnCls(overlay !== 'standard')}
          aria-label="Changer le mode optique planétaire"
        >
          <OverlayIcon className="w-4 h-4" />
          <span>{OVERLAY_LABELS[overlay]}</span>
        </button>
      </div>
    </div>
  );
}
