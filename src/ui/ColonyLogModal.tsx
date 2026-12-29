import { SPEAKERS } from '../engine/radio_engine';
import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { LogIcon } from './Icons';
import { ModalShell } from './ModalShell';

/**
 * Carnet de Bord de Colonie chronologique façon journal de mission horodaté.
 */
export function ColonyLogModal() {
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);

  const entries = (sim.state.colonyLog ?? []).slice().reverse();
  const id = getPlanetIdentity(sim.state.seed);

  return (
    <ModalShell
      onClose={() => openModal(null)}
      eyebrow={`Archives de Bord // ${id.codeName}`}
      title={
        <>
          <LogIcon className="w-4 h-4 text-[var(--hg-amber)]" />
          Carnet de Colonie
        </>
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-1.5">
        {entries.length === 0 ? (
          <div className="text-xs font-telemetry text-[var(--hg-muted)] py-8 text-center">
            Aucune entrée enregistrée pour l&apos;instant.
          </div>
        ) : (
          entries.map((e, idx) => {
            const sp = e.speaker && e.speaker !== 'system' ? SPEAKERS[e.speaker] : null;
            return (
              <div
                key={`${e.tick}-${idx}`}
                className="aero-card px-2.5 py-2 space-y-0.5"
                style={{ borderLeft: `2px solid ${sp ? sp.color : '#9EB4D6'}` }}
              >
                <div className="flex items-center justify-between text-[9.5px] font-telemetry uppercase tracking-wider">
                  <span style={{ color: sp ? sp.color : '#9EB4D6' }} className="font-bold">
                    CYCLE {String(e.cycle).padStart(2, '0')} {sp ? `// ${sp.name}` : '// SYSTÈME'}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-[var(--hg-ivory)]/88">{e.text}</p>
              </div>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
