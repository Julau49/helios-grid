import { BIOME_LABELS } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';
import { BoltIcon, HeatIcon, OrbitIcon, OverlayIcon } from './Icons';
import { ModalShell } from './ModalShell';

export function QuickHelpModal() {
  const openModal = useGameStore((s) => s.openModal);

  return (
    <ModalShell
      onClose={() => openModal(null)}
      eyebrow="Manuel de vol // Réf. HG-05"
      title="Guide Opérationnel"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-2.5 text-xs text-[var(--hg-ivory)]/88">
        <div className="aero-card p-2.5 space-y-1">
          <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[var(--hg-plasma)] flex items-center gap-1.5">
            <BoltIcon className="w-3.5 h-3.5" /> Raccordement & Flux Électriques
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--hg-ivory)]/78">
            Le courant circule entre tuiles <strong className="text-[var(--hg-ivory)]">bâties adjacentes</strong>, via des <strong className="text-[var(--hg-ivory)]">Pylônes HT</strong> (pertes réduites) ou des <strong className="text-[var(--hg-ivory)]">Relais Laser</strong> (0 % perte).
          </p>
          <div className="flex flex-wrap gap-3 text-[9.5px] font-telemetry uppercase pt-1">
            <span className="flex items-center gap-1 text-[var(--hg-plasma)]"><i className="led-dot led-plasma" />Transit</span>
            <span className="flex items-center gap-1 text-[var(--hg-ok)]"><i className="led-dot led-ok" />Charge/Laser</span>
            <span className="flex items-center gap-1 text-[var(--hg-amber)]"><i className="led-dot led-amber" />Décharge</span>
            <span className="flex items-center gap-1 text-[var(--hg-alarm)]"><i className="led-dot led-alarm" />Déficit</span>
          </div>
        </div>

        <div className="aero-card p-2.5 space-y-1">
          <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[var(--hg-amber)] flex items-center gap-1.5">
            <HeatIcon className="w-3.5 h-3.5" /> Signature Thermique & Maintenance
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--hg-ivory)]/78">
            Passé <strong className="text-[var(--hg-ivory)]">80 °C</strong>, le rendement chute de 35 % et l’usure double. Les <strong className="text-[var(--hg-ivory)]">Tours Cryo</strong> refroidissent leur hexagone et ses 6 voisins (×2 aux pôles).
          </p>
        </div>

        <div className="aero-card p-2.5 space-y-1.5">
          <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[var(--hg-ok)] flex items-center gap-1.5">
            <OverlayIcon className="w-3.5 h-3.5" /> Biomes & Rendements
          </div>
          <div className="grid grid-cols-1 gap-1 text-[10px] font-telemetry">
            {Object.entries(BIOME_LABELS).map(([k, b]) => (
              <div key={k} className="flex items-start gap-2 leading-snug">
                <span className="w-2 h-2 shrink-0 mt-1 rounded-sm" style={{ backgroundColor: b.color }} />
                <div>
                  <span className="font-semibold text-[var(--hg-ivory)]">{b.name} : </span>
                  <span className="text-[var(--hg-muted)]">{b.bonus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="aero-card p-2.5 space-y-1">
          <div className="font-telemetry text-[10.5px] uppercase tracking-wider text-[var(--hg-amber)] flex items-center gap-1.5">
            <OrbitIcon className="w-3.5 h-3.5" /> Cap de Mission
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--hg-ivory)]/78">
            Honorez vos contrats, vendez les surplus sur le marché orbital et financez la <strong className="text-[var(--hg-ivory)]">Doctrine</strong> (Ère 2), l’<strong className="text-[var(--hg-ivory)]">Ascenseur Orbital</strong> (Ère 4) puis l’<strong className="text-[var(--hg-ivory)]">Anneau de Dyson</strong> (Ère 5).
          </p>
        </div>
      </div>
    </ModalShell>
  );
}
