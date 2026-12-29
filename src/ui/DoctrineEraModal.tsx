import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { DoctrineId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, CloseIcon, ShieldIcon } from './Icons';

export function DoctrineEraModal() {
  const hud = useGameStore((s) => s.hud);
  const openModal = useGameStore((s) => s.openModal);
  const chooseDoctrine = useGameStore((s) => s.chooseDoctrine);

  const eraDef = ECONOMY_CONFIG.eras[hud.era - 1];
  const nextEraDef = ECONOMY_CONFIG.eras[hud.era];

  return (
    <div className="fixed inset-0 z-40 bg-[#090C10] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#F2A65A]/22 bg-[#10161E] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
            Charte Coloniale // Phase 0{hud.era}
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#EAE4D3]">
            Ère {hud.era} — {eraDef.name}
          </h2>
          <p className="text-[10px] font-telemetry text-[#8C96A4]">{eraDef.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 aero-btn bg-[#090C10] border border-[#F2A65A]/35 flex items-center justify-center text-[#EAE4D3]"
          aria-label="Fermer"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {nextEraDef && (
          <div className="aero-card aero-card-amber p-3 space-y-2">
            <div className="text-[10px] font-telemetry uppercase tracking-[0.18em] text-[#F2A65A]">
              Épreuve de Transition // Ère {nextEraDef.era}
            </div>
            <div className="text-xs font-bold uppercase text-[#EAE4D3]">{nextEraDef.trialName}</div>
            <p className="text-[11px] text-[#EAE4D3]/78">{nextEraDef.trialDescription}</p>
            <div className="flex flex-wrap gap-3 text-[10px] font-telemetry pt-1">
              {nextEraDef.reqProdMW && (
                <span className={hud.powerProdMW >= nextEraDef.reqProdMW ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                  PROD {Math.round(hud.powerProdMW)}/{nextEraDef.reqProdMW} MW
                </span>
              )}
              {nextEraDef.reqCyclesSurvived && (
                <span className={hud.cycle >= nextEraDef.reqCyclesSurvived ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                  CYCLES {hud.cycle}/{nextEraDef.reqCyclesSurvived}
                </span>
              )}
              {nextEraDef.reqTechCount && (
                <span className={hud.unlockedTechs.length >= nextEraDef.reqTechCount ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                  TECHS {hud.unlockedTechs.length}/{nextEraDef.reqTechCount}
                </span>
              )}
              {nextEraDef.reqDoctrine && (
                <span className={hud.doctrine !== 'none' ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                  DOCTRINE {hud.doctrine !== 'none' ? 'OK' : 'REQUISE'}
                </span>
              )}
              {nextEraDef.reqMaxHeat !== undefined && (
                <span className={hud.globalHeat <= nextEraDef.reqMaxHeat ? 'text-[#34D399]' : 'text-[#FF3B30]'}>
                  CHALEUR {Math.round(hud.globalHeat)}/{nextEraDef.reqMaxHeat}%
                </span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-[10.5px] font-telemetry uppercase tracking-[0.2em] text-[#EAE4D3]/80 font-bold">
            <ShieldIcon className="w-4 h-4 text-[#F2A65A]" />
            <span>Doctrines Planétaires (Ère 2+, irréversible)</span>
          </div>
          {(Object.keys(ECONOMY_CONFIG.doctrines) as Array<Exclude<DoctrineId, 'none'>>).map((key) => {
            const doc = ECONOMY_CONFIG.doctrines[key];
            const active = hud.doctrine === key;
            const locked = hud.era < 2 || (hud.doctrine !== 'none' && !active);
            return (
              <div
                key={key}
                className={`aero-card p-3 space-y-2 ${active ? 'border-[#34D399]/70' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-[#EAE4D3]">{doc.name}</div>
                    <div className="text-[10px] font-telemetry text-[#8C96A4]">{doc.subtitle}</div>
                  </div>
                  {active ? (
                    <span className="text-[10px] font-telemetry font-bold text-[#34D399] flex items-center gap-1 uppercase">
                      <CheckIcon className="w-3.5 h-3.5" /> Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => chooseDoctrine(key)}
                      className="px-3 py-1.5 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase font-bold text-[10.5px] disabled:opacity-30"
                    >
                      Ratifier
                    </button>
                  )}
                </div>
                <div className="space-y-0.5 text-[10px] font-telemetry">
                  {doc.pros.map((p) => (
                    <div key={p} className="text-[#34D399]">+ {p}</div>
                  ))}
                  {doc.cons.map((c) => (
                    <div key={c} className="text-[#FF3B30]">- {c}</div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
