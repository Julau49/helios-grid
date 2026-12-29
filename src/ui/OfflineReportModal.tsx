import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { ClockIcon } from './Icons';
import { ModalShell } from './ModalShell';

export function OfflineReportModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);

  if (!report) return null;

  const mins = Math.round(report.elapsedSeconds / 60);
  const deltas = Object.entries(report.resourcesDelta).filter(([, v]) => Math.abs(v) >= 1);

  return (
    <ModalShell
      onClose={dismiss}
      eyebrow="Journal de Veille Automatique"
      title={
        <>
          <ClockIcon className="w-4 h-4 text-[var(--hg-amber)]" />
          Rapport de Quart Orbital
        </>
      }
      subtitle={`${mins} min écoulées // ${report.cyclesSimulated} cycles sans incident`}
      maxWidthClass="max-w-sm"
      closeLabel="REPRENDRE LE QUART"
    >
      <div className="aero-card p-3 space-y-1.5 text-xs font-telemetry">
        <div className="flex justify-between text-[var(--hg-amber)]">
          <span>CRÉDITS</span>
          <span>+{report.creditsDelta.toLocaleString('fr-FR')} ₡</span>
        </div>
        <div className="flex justify-between text-[var(--hg-ivory)]">
          <span>TÉLÉMÉTRIE</span>
          <span>+{report.scienceDelta.toLocaleString('fr-FR')} Ω</span>
        </div>
        {deltas.map(([res, val]) => (
          <div key={res} className="flex justify-between text-[var(--hg-muted)]">
            <span>{ECONOMY_CONFIG.resources[res as ResourceId].name}</span>
            <span className={val >= 0 ? 'text-[var(--hg-ok)]' : 'text-[var(--hg-alarm)]'}>
              {val >= 0 ? `+${val}` : val}
            </span>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}
