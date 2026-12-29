import { useState } from 'react';
import { ACHIEVEMENTS, MASTERY_CHALLENGES, THEMES } from '../engine/achievement_engine';
import { ANOMALY_MAP } from '../engine/anomaly_engine';
import { CAMPAIGN_MISSIONS, evaluateObjective, getAllLoreEntries } from '../engine/campaign_engine';
import type { HudThemeId } from '../engine/narrative_types';
import { SPEAKERS } from '../engine/radio_engine';
import { RELICS } from '../engine/relic_engine';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, CloseIcon, CrosshairIcon, LockIcon } from './Icons';

export type JournalTabId = 'missions' | 'mastery' | 'archives' | 'crew' | 'achievements';

const TABS: Array<{ id: JournalTabId; label: string }> = [
  { id: 'missions', label: 'Missions' },
  { id: 'mastery', label: 'Défis' },
  { id: 'archives', label: 'Archives' },
  { id: 'crew', label: 'Équipage' },
  { id: 'achievements', label: 'Médailles' },
];

const ACT_TITLES: Record<number, string> = {
  1: 'ACTE I — Premiers Feux',
  2: 'ACTE II — Les Failles de Verre',
  3: "ACTE III — L'Écho sous la Glace",
  4: 'ACTE IV — Lignes de Fracture',
  5: 'ACTE V — Ignition',
};

export function CampaignJournalModal() {
  const sim = useGameStore((s) => s.sim);
  const hud = useGameStore((s) => s.hud);
  const tab = useGameStore((s) => s.activeJournalTab);
  const setTab = useGameStore((s) => s.openJournal);
  const openModal = useGameStore((s) => s.openModal);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const openAnomaly = useGameStore((s) => s.openAnomaly);
  const setTheme = useGameStore((s) => s.setTheme);
  const [actFilter, setActFilter] = useState<number>(sim.state.campaign?.currentAct ?? 1);

  const camp = sim.state.campaign;
  const completedSet = new Set(camp?.completedMissionIds ?? []);
  const masterySet = new Set(sim.state.masteryCompleted ?? []);
  const relicSet = new Set(sim.state.relicsUnlocked ?? []);
  const loreSet = new Set(sim.state.loreUnlocked ?? []);
  const achSet = new Set(sim.state.achievementsUnlocked ?? []);
  const unlockedThemes = new Set<HudThemeId>(sim.state.unlockedThemes ?? ['apollo']);
  const trust = sim.state.crewTrust ?? { elena: 35, kaelen: 30, marek: 30, iris: 15 };
  const allLore = getAllLoreEntries();

  return (
    <div className="fixed inset-0 z-40 bg-[#090C10] flex flex-col safe-top safe-bottom">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#F2A65A]/22 bg-[#10161E] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.22em] text-[#F2A65A]">
            Le Protocole Silence // {completedSet.size}/{CAMPAIGN_MISSIONS.length} Missions
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#EAE4D3]">
            Journal de Commandement
          </h2>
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

      {/* Onglets */}
      <div className="px-2 py-2 flex gap-1 overflow-x-auto no-scrollbar border-b border-[#EAE4D3]/10 shrink-0 bg-[#0B1016]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-1.5 aero-btn text-[10px] font-telemetry uppercase tracking-wider border transition ${
              tab === t.id
                ? 'bg-[#F2A65A]/20 text-[#F2A65A] border-[#F2A65A]/55'
                : 'bg-[#10161E] text-[#8C96A4] border-[#EAE4D3]/12'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Contenu */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
        {tab === 'missions' && (
          <>
            {/* Opérations régionales dynamiques */}
            {(sim.state.dynamicOps ?? []).length > 0 && (
              <div className="space-y-1.5 pb-2 border-b border-[#EAE4D3]/10">
                <div className="text-[10px] font-telemetry uppercase tracking-widest text-[#E5B567]">
                  Opérations régionales actives
                </div>
                {(sim.state.dynamicOps ?? []).map((op) => (
                  <div key={op.id} className="aero-card aero-card-amber p-2.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#EAE4D3]">{op.title}</span>
                      <span className="text-[10px] font-telemetry text-[#F2A65A] shrink-0">
                        {Math.max(0, op.expiresAtTick - hud.tick)}s
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#EAE4D3]/80 leading-snug">{op.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-telemetry text-[#34D399]">
                      <span>Prime +{op.rewardCredits} ₡ · +{op.rewardScience} Ω</span>
                      {op.tileId !== undefined && (
                        <button
                          type="button"
                          onClick={() => {
                            focusAlertTile(op.tileId!);
                            openModal(null);
                          }}
                          className="px-2 py-0.5 aero-btn bg-[#F2A65A]/15 border border-[#F2A65A]/45 text-[#F2A65A] flex items-center gap-1"
                        >
                          <CrosshairIcon className="w-2.5 h-2.5" /> Localiser
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Filtre Actes I-V */}
            <div className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
              {[1, 2, 3, 4, 5].map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setActFilter(a)}
                  className={`shrink-0 px-2.5 py-1 aero-btn text-[10px] font-telemetry border ${
                    actFilter === a
                      ? 'bg-[#EAE4D3]/14 border-[#F2A65A]/60 text-[#EAE4D3]'
                      : 'bg-[#090C10] border-[#EAE4D3]/12 text-[#8C96A4]'
                  }`}
                >
                  Acte {a}
                </button>
              ))}
            </div>
            <div className="text-[10.5px] font-telemetry uppercase tracking-wider text-[#F2A65A]">
              {ACT_TITLES[actFilter]}
            </div>
            {CAMPAIGN_MISSIONS.filter((m) => m.act === actFilter).map((m) => {
              const done = completedSet.has(m.id);
              const active = camp?.activeMissionId === m.id;
              const locked = !done && !active && m.act > (camp?.currentAct ?? 1);
              const sp = SPEAKERS[m.speaker];
              const targetAnom = m.targetAnomalyId ? sim.state.anomalies?.[m.targetAnomalyId] : undefined;

              return (
                <div
                  key={m.id}
                  className={`aero-card p-3 space-y-1.5 ${
                    done ? 'border-[#34D399]/50' : active ? 'aero-card-amber' : locked ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[9.5px] font-telemetry font-bold uppercase mr-2" style={{ color: sp.color }}>
                        {m.code} // {sp.name}
                      </span>
                      <div className="text-xs font-bold uppercase text-[#EAE4D3]">{m.title}</div>
                    </div>
                    <span className="text-[9.5px] font-telemetry uppercase flex items-center gap-1 text-[#34D399]">
                      {done ? <><CheckIcon className="w-3 h-3" /> Clos</> : active ? <span className="text-[#F2A65A]">En cours</span> : locked ? <LockIcon className="w-3 h-3 text-[#8C96A4]" /> : null}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#EAE4D3]/82 leading-snug">{done ? m.completionText : m.briefing}</p>
                  {!done && m.actionLabel && (
                    <div className="text-[10px] font-telemetry text-[#F2A65A] leading-snug">
                      {m.actionLabel}
                    </div>
                  )}
                  {active && m.howToSteps && m.howToSteps.length > 0 && (
                    <ol className="text-[10px] text-[#EAE4D3]/82 space-y-0.5 list-decimal list-inside pt-0.5">
                      {m.howToSteps.map((s, si) => (
                        <li key={si} className="leading-snug">{s}</li>
                      ))}
                    </ol>
                  )}
                  {active && m.whyItMatters && (
                    <div className="text-[9.5px] font-telemetry text-[#34D399] leading-snug">
                      {m.whyItMatters}
                    </div>
                  )}
                  {active && (
                    <div className="space-y-1 pt-1">
                      {m.objectives.map((o, idx) => {
                        const p = evaluateObjective(sim.state, sim.lastPower, o);
                        return (
                          <div key={idx} className="flex justify-between text-[10px] font-telemetry">
                            <span className={p.done ? 'text-[#34D399]' : 'text-[#EAE4D3]/80'}>{o.label}</span>
                            <span className={p.done ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                              {o.kind === 'max_heat_below' ? `${p.current}%/<${p.target}%` : `${Math.min(p.current, p.target)}/${p.target}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {targetAnom && targetAnom.revealed && (
                    <button
                      type="button"
                      onClick={() => {
                        openModal(null);
                        openAnomaly(targetAnom.id);
                      }}
                      className="mt-1 px-2.5 py-1 aero-btn bg-[#5BF0FF]/15 border border-[#5BF0FF]/45 text-[#5BF0FF] text-[10px] font-telemetry uppercase"
                    >
                      Ouvrir {ANOMALY_MAP[targetAnom.id]?.title}
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}

        {tab === 'mastery' && (
          <div className="space-y-2">
            <div className="text-[10px] font-telemetry text-[#8C96A4] uppercase tracking-wider">
              {masterySet.size}/{MASTERY_CHALLENGES.length} Défis validés
            </div>
            {MASTERY_CHALLENGES.map((ch) => {
              const done = masterySet.has(ch.id);
              return (
                <div key={ch.id} className={`aero-card p-3 space-y-1 ${done ? 'border-[#34D399]/60' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[9.5px] font-telemetry text-[#F2A65A]">{ch.code}</span>
                      <div className="text-xs font-bold uppercase text-[#EAE4D3]">{ch.title}</div>
                    </div>
                    {done && <CheckIcon className="w-4 h-4 text-[#34D399] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[#EAE4D3]/80 leading-snug">{ch.description}</p>
                  <div className="text-[10px] font-telemetry text-[#34D399]">
                    +{ch.rewards.credits} ₡ · +{ch.rewards.science} Ω
                    {ch.rewards.unlockRelicId ? ' · Relique' : ''}
                    {ch.rewards.unlockThemeId ? ` · Thème ${ch.rewards.unlockThemeId.toUpperCase()}` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'archives' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <h3 className="text-[10px] font-telemetry uppercase tracking-widest text-[#F2A65A]">
                Salle des Reliques ({relicSet.size}/{RELICS.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RELICS.map((r) => {
                  const owned = relicSet.has(r.id);
                  return (
                    <div key={r.id} className={`aero-card p-2.5 space-y-1 ${owned ? '' : 'opacity-50'}`} style={{ borderColor: owned ? `${r.color}88` : undefined }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9.5px] font-telemetry font-bold" style={{ color: owned ? r.color : '#8C96A4' }}>
                          {r.code}
                        </span>
                        {owned ? <CheckIcon className="w-3.5 h-3.5 text-[#34D399]" /> : <LockIcon className="w-3 h-3 text-[#8C96A4]" />}
                      </div>
                      <div className="text-xs font-bold text-[#EAE4D3]">{owned ? r.name : 'Artefact non identifié'}</div>
                      <p className="text-[10px] text-[#EAE4D3]/78 leading-snug">{owned ? r.description : r.sourceHint}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#EAE4D3]/10">
              <h3 className="text-[10px] font-telemetry uppercase tracking-widest text-[#5BF0FF]">
                Dossiers Helios-Zero ({loreSet.size}/{allLore.length})
              </h3>
              {allLore.map((l) => {
                const open = loreSet.has(l.id);
                return (
                  <div key={l.id} className={`aero-card p-2.5 space-y-0.5 ${open ? 'border-[#5BF0FF]/40' : 'opacity-45'}`}>
                    <div className="text-[10px] font-telemetry uppercase text-[#5BF0FF]">
                      {open ? l.title : 'Fragment chiffré'}
                    </div>
                    <p className="text-[11px] text-[#EAE4D3]/85 leading-snug">
                      {open ? l.text : 'Explorez les anomalies planétaires et progressez dans les actes pour déchiffrer.'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'crew' && (
          <div className="space-y-2.5">
            {(['elena', 'kaelen', 'marek', 'iris'] as const).map((sid) => {
              const sp = SPEAKERS[sid];
              const val = trust[sid];
              return (
                <div key={sid} className="aero-card p-3 space-y-1.5" style={{ borderLeft: `2px solid ${sp.color}` }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase text-[#EAE4D3]">{sp.name}</div>
                      <div className="text-[10px] font-telemetry" style={{ color: sp.color }}>{sp.role}</div>
                    </div>
                    <span className="text-xs font-telemetry font-bold text-[#EAE4D3]">{val}/100</span>
                  </div>
                  <div className="w-full h-1.5 seg-track">
                    <div className="h-full transition-all duration-300" style={{ width: `${val}%`, backgroundColor: sp.color }} />
                  </div>
                  <div className="text-[9.5px] font-telemetry text-[#8C96A4] leading-snug">
                    {sid === 'elena' && (val >= 65 ? 'Seuil atteint : débloque la Fin C (avec I.R.I.S.) et répliques privées.' : 'Confiance ≥ 65 requise pour sa ligne finale.')}
                    {sid === 'kaelen' && (val >= 70 ? 'Thème Glace Aegis débloqué.' : 'Confiance ≥ 70 : thème Glace Aegis.')}
                    {sid === 'marek' && (val >= 70 ? 'Thème Cuivre Vespera débloqué.' : 'Confiance ≥ 70 : thème Cuivre Vespera.')}
                    {sid === 'iris' && (val >= 65 ? 'Accès aux 3 variables de l\'Équation Libre.' : 'Explorez les anomalies polaires pour hausser le signal.')}
                  </div>
                </div>
              );
            })}

            {(sim.state.previousColonies ?? []).length > 0 && (
              <div className="pt-2 border-t border-[#EAE4D3]/10 space-y-1.5">
                <div className="text-[10px] font-telemetry uppercase tracking-widest text-[#F2A65A]">
                  Échos des colonies précédentes
                </div>
                {(sim.state.previousColonies ?? []).map((p, i) => (
                  <div key={i} className="aero-card p-2 text-[10px] font-telemetry text-[#EAE4D3]/85">
                    {p.planetName} // Fin : {p.endingId.toUpperCase()} · {p.cycles} cycles · {p.peakMW} MW
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'achievements' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="text-[10px] font-telemetry uppercase tracking-widest text-[#F2A65A]">
                Thèmes d&apos;instrumentation HUD
              </div>
              <div className="grid grid-cols-2 gap-2">
                {THEMES.map((th) => {
                  const unlocked = unlockedThemes.has(th.id);
                  const active = (sim.state.activeTheme ?? 'apollo') === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setTheme(th.id)}
                      className={`aero-card p-2.5 text-left space-y-1 disabled:opacity-45 ${
                        active ? 'border-[#EAE4D3]' : ''
                      }`}
                      style={{ borderColor: active ? th.amber : undefined }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: th.amber }} />
                        {active && <span className="text-[9px] font-telemetry text-[#34D399]">ACTIF</span>}
                      </div>
                      <div className="text-[11px] font-bold text-[#EAE4D3]">{th.name}</div>
                      <div className="text-[9px] font-telemetry text-[#8C96A4] leading-tight">
                        {unlocked ? th.subtitle : th.unlockRequirement}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#EAE4D3]/10">
              <div className="text-[10px] font-telemetry uppercase tracking-widest text-[#8C96A4]">
                Médailles d&apos;Orbite ({achSet.size}/{ACHIEVEMENTS.length})
              </div>
              {ACHIEVEMENTS.map((a) => {
                const done = achSet.has(a.id);
                return (
                  <div key={a.id} className={`aero-card px-2.5 py-2 flex items-start justify-between gap-2 ${done ? 'border-[#34D399]/50' : 'opacity-60'}`}>
                    <div>
                      <span className="text-[9px] font-telemetry text-[#F2A65A] mr-1.5">{a.code}</span>
                      <span className="text-[11px] font-bold text-[#EAE4D3]">{a.title}</span>
                      <div className="text-[10px] text-[#8C96A4] leading-snug">{a.description}</div>
                    </div>
                    {done && <CheckIcon className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
