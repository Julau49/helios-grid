import { SPEAKERS } from '../engine/radio_engine';
import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon, LogIcon } from './Icons';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Carnet de Bord de Colonie chronologique façon journal de mission horodaté.
 */
export function ColonyLogModal({ open, onClose }: Props) {
  const sim = useGameStore((s) => s.sim);
  if (!open) return null;

  const entries = (sim.state.colonyLog ?? []).slice().reverse();
  const id = getPlanetIdentity(sim.state.seed);

  return (
    <div className="fixed inset-0 z-50 bg-[#090C10]/90 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp aero-reticle max-w-md w-full p-4 space-y-3 max-h-[82vh] flex flex-col">
        <div className="flex items-center justify-between pb-2 border-b border-[#EAE4D3]/12 shrink-0">
          <div className="flex items-center gap-2">
            <LogIcon className="w-4 h-4 text-[#F2A65A]" />
            <div>
              <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
                Archives de Bord // {id.codeName}
              </div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#EAE4D3]">Carnet de Colonie</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 aero-btn flex items-center justify-center text-[#EAE4D3] hover:bg-white/5"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          {entries.length === 0 ? (
            <div className="text-xs font-telemetry text-[#8C96A4] py-8 text-center">
              Aucune entrée enregistrée pour l&apos;instant.
            </div>
          ) : (
            entries.map((e, idx) => {
              const sp = e.speaker && e.speaker !== 'system' ? SPEAKERS[e.speaker] : null;
              return (
                <div
                  key={`${e.tick}-${idx}`}
                  className="aero-card px-2.5 py-2 space-y-0.5"
                  style={{ borderLeft: `2px solid ${sp ? sp.color : '#8C96A4'}` }}
                >
                  <div className="flex items-center justify-between text-[9.5px] font-telemetry uppercase tracking-wider">
                    <span style={{ color: sp ? sp.color : '#8C96A4' }} className="font-bold">
                      CYCLE {String(e.cycle).padStart(2, '0')} {sp ? `// ${sp.name}` : '// SYSTÈME'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-[#EAE4D3]/88">{e.text}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
