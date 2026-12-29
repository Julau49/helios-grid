import { BIOME_LABELS } from '../engine/data_registry';
import { BoltIcon, CloseIcon, HeatIcon, OrbitIcon, OverlayIcon } from './Icons';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function QuickHelpModal({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#090C10]/88 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp aero-reticle max-w-md w-full p-4 space-y-3 max-h-[82vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-[#EAE4D3]/12">
          <div>
            <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
              Manuel de vol // Réf. HG-04
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#EAE4D3]">Guide Opérationnel</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 aero-btn bg-[#10161E] border border-[#EAE4D3]/20 flex items-center justify-center text-[#EAE4D3]"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs text-[#EAE4D3]/85">
          <div className="aero-card p-2.5 space-y-1">
            <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[#2CE6FF] flex items-center gap-1.5">
              <BoltIcon className="w-3.5 h-3.5" /> Raccordement & Flux Électriques
            </div>
            <p className="text-[11px] leading-relaxed text-[#EAE4D3]/75">
              Le courant circule entre tuiles <strong className="text-[#EAE4D3]">bâties adjacentes</strong>, via des <strong className="text-[#EAE4D3]">Pylônes HT</strong> (pertes réduites) ou des <strong className="text-[#EAE4D3]">Relais Laser</strong> (0 % perte).
            </p>
            <div className="flex flex-wrap gap-3 text-[9.5px] font-telemetry uppercase pt-1">
              <span className="flex items-center gap-1 text-[#2CE6FF]"><i className="led-dot led-plasma" />Transit</span>
              <span className="flex items-center gap-1 text-[#34D399]"><i className="led-dot led-ok" />Charge/Laser</span>
              <span className="flex items-center gap-1 text-[#F2A65A]"><i className="led-dot led-amber" />Décharge</span>
              <span className="flex items-center gap-1 text-[#FF3B30]"><i className="led-dot led-alarm" />Déficit</span>
            </div>
          </div>

          <div className="aero-card p-2.5 space-y-1">
            <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[#F2A65A] flex items-center gap-1.5">
              <HeatIcon className="w-3.5 h-3.5" /> Signature Thermique & Maintenance
            </div>
            <p className="text-[11px] leading-relaxed text-[#EAE4D3]/75">
              Passé <strong className="text-[#EAE4D3]">80 °K</strong>, le rendement chute de 35 % et l’usure double. Les <strong className="text-[#EAE4D3]">Tours Cryo</strong> refroidissent leur hexagone et ses 6 voisins (×2 aux pôles).
            </p>
          </div>

          <div className="aero-card p-2.5 space-y-1.5">
            <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[#34D399] flex items-center gap-1.5">
              <OverlayIcon className="w-3.5 h-3.5" /> Biomes & Rendements
            </div>
            <div className="grid grid-cols-1 gap-1 text-[10px] font-telemetry">
              {Object.entries(BIOME_LABELS).map(([k, b]) => (
                <div key={k} className="flex items-start gap-2 leading-snug">
                  <span className="w-2 h-2 shrink-0 mt-1" style={{ backgroundColor: b.color }} />
                  <div>
                    <span className="font-semibold text-[#EAE4D3]">{b.name} : </span>
                    <span className="text-[#8C96A4]">{b.bonus}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="aero-card p-2.5 space-y-1">
            <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[#F2A65A] flex items-center gap-1.5">
              <OrbitIcon className="w-3.5 h-3.5" /> Cap de Mission
            </div>
            <p className="text-[11px] leading-relaxed text-[#EAE4D3]/75">
              Honorez vos contrats, vendez les surplus sur le marché orbital et financez la <strong className="text-[#EAE4D3]">Doctrine</strong> (Ère 2), l’<strong className="text-[#EAE4D3]">Ascenseur Orbital</strong> (Ère 4) puis l’<strong className="text-[#EAE4D3]">Anneau de Dyson</strong> (Ère 5).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
