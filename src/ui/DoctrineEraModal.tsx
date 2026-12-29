import { X, Check, Shield } from 'lucide-react';
import { ECONOMY_CONFIG } from '../engine/data_registry';
import type { DoctrineId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function DoctrineEraModal() {
  const hud = useGameStore((s) => s.hud);
  const openModal = useGameStore((s) => s.openModal);
  const chooseDoctrine = useGameStore((s) => s.chooseDoctrine);

  const eraDef = ECONOMY_CONFIG.eras[hud.era - 1];
  const nextEraDef = ECONOMY_CONFIG.eras[hud.era];

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/90 backdrop-blur-md flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/20">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-cyan-200">
            Ère {hud.era} — {eraDef.name}
          </h2>
          <p className="text-[11px] text-slate-400">{eraDef.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 rounded-xl glass-tactical flex items-center justify-center text-slate-200"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* Épreuve vers l'Ère suivante */}
        {nextEraDef && (
          <div className="glass-tactical rounded-2xl p-3 border-cyan-400/40 space-y-2">
            <div className="text-xs font-bold text-cyan-200">
              Prochaine transition : Ère {nextEraDef.era} — {nextEraDef.trialName}
            </div>
            <p className="text-[11px] text-slate-300">{nextEraDef.trialDescription}</p>
            <div className="flex flex-wrap gap-2 text-[10px] font-mono pt-1">
              {nextEraDef.reqProdMW && (
                <span className={hud.powerProdMW >= nextEraDef.reqProdMW ? 'text-emerald-300' : 'text-amber-300'}>
                  Prod : {Math.round(hud.powerProdMW)} / {nextEraDef.reqProdMW} MW
                </span>
              )}
              {nextEraDef.reqCyclesSurvived && (
                <span className={hud.cycle >= nextEraDef.reqCyclesSurvived ? 'text-emerald-300' : 'text-amber-300'}>
                  Cycles : {hud.cycle} / {nextEraDef.reqCyclesSurvived}
                </span>
              )}
              {nextEraDef.reqTechCount && (
                <span className={hud.unlockedTechs.length >= nextEraDef.reqTechCount ? 'text-emerald-300' : 'text-amber-300'}>
                  Techs : {hud.unlockedTechs.length} / {nextEraDef.reqTechCount}
                </span>
              )}
              {nextEraDef.reqDoctrine && (
                <span className={hud.doctrine !== 'none' ? 'text-emerald-300' : 'text-amber-300'}>
                  Doctrine : {hud.doctrine !== 'none' ? 'Ratifiée' : 'À choisir'}
                </span>
              )}
              {nextEraDef.reqMaxHeat !== undefined && (
                <span className={hud.globalHeat <= nextEraDef.reqMaxHeat ? 'text-emerald-300' : 'text-rose-300'}>
                  Chaleur : {Math.round(hud.globalHeat)} / {nextEraDef.reqMaxHeat} %
                </span>
              )}
            </div>
          </div>
        )}

        {/* Doctrines Planétaires */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-300 font-semibold">
            <Shield className="w-4 h-4 text-cyan-300" />
            <span>Doctrines Planétaires (Ère 2+, irréversible)</span>
          </div>
          {(Object.keys(ECONOMY_CONFIG.doctrines) as Array<Exclude<DoctrineId, 'none'>>).map((key) => {
            const doc = ECONOMY_CONFIG.doctrines[key];
            const active = hud.doctrine === key;
            const locked = hud.era < 2 || (hud.doctrine !== 'none' && !active);
            return (
              <div
                key={key}
                className={`glass-tactical rounded-2xl p-3 space-y-2 ${active ? 'border-emerald-400/70' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-100">{doc.name}</div>
                    <div className="text-[10px] text-slate-400">{doc.subtitle}</div>
                  </div>
                  {active ? (
                    <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => chooseDoctrine(key)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-30"
                    >
                      Ratifier
                    </button>
                  )}
                </div>
                <div className="space-y-0.5 text-[10px]">
                  {doc.pros.map((p) => (
                    <div key={p} className="text-emerald-300">+ {p}</div>
                  ))}
                  {doc.cons.map((c) => (
                    <div key={c} className="text-rose-300">- {c}</div>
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
