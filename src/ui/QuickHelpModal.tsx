import { X, Zap, Flame, Layers, Orbit } from 'lucide-react';
import { BIOME_LABELS } from '../engine/data_registry';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function QuickHelpModal({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp rounded-2xl max-w-md w-full p-4 space-y-3 max-h-[82vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-200">Guide Rapide du Réseau</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center text-slate-300"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs text-slate-300">
          <div className="bg-slate-950/75 rounded-xl p-2.5 border border-slate-800 space-y-1">
            <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" /> Raccordement & Flux Électriques
            </div>
            <p className="text-[11px] leading-relaxed">
              L’énergie circule entre tuiles <strong>bâties adjacentes</strong>, ou via des <strong>Pylônes HT</strong> (pertes réduites) et des <strong>Relais Laser</strong> (0 % perte).
            </p>
            <div className="flex flex-wrap gap-2 text-[10px] pt-1">
              <span className="text-cyan-300">● Cyan : transit</span>
              <span className="text-emerald-300">● Vert : charge / laser</span>
              <span className="text-amber-300">● Or : décharge batterie</span>
              <span className="text-orange-400">● Orange : déficit</span>
            </div>
          </div>

          <div className="bg-slate-950/75 rounded-xl p-2.5 border border-slate-800 space-y-1">
            <div className="font-semibold text-orange-300 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" /> Chaleur & Maintenance
            </div>
            <p className="text-[11px] leading-relaxed">
              Au-dessus de <strong>80 °K</strong> localement, un bâtiment perd 35 % de rendement et s’use 2× plus vite. Les <strong>Tours Cryo</strong> refroidissent la tuile et ses 6 voisines (×2 aux pôles).
            </p>
          </div>

          <div className="bg-slate-950/75 rounded-xl p-2.5 border border-slate-800 space-y-1.5">
            <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Biomes & Bonus
            </div>
            <div className="grid grid-cols-1 gap-1 text-[10px]">
              {Object.entries(BIOME_LABELS).map(([k, b]) => (
                <div key={k} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                  <span className="font-semibold text-slate-200">{b.name} :</span>
                  <span className="text-slate-400 truncate">{b.bonus}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-950/75 rounded-xl p-2.5 border border-slate-800 space-y-1">
            <div className="font-semibold text-amber-300 flex items-center gap-1.5">
              <Orbit className="w-3.5 h-3.5" /> Progression
            </div>
            <p className="text-[11px] leading-relaxed">
              Signez des contrats (onglet <strong>Contrats</strong>) et vendez vos surplus (<strong>Marché</strong>) pour financer les technologies, votre <strong>Doctrine</strong> (Ère 2), l’<strong>Ascenseur Orbital</strong> (Ère 4) et l’<strong>Anneau de Dyson</strong> (Ère 5).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
