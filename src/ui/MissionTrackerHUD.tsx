import { useState } from 'react';
import { ANOMALY_MAP } from '../engine/anomaly_engine';
import {
  CAMPAIGN_MISSIONS,
  canUnlockEndingC,
  evaluateObjective,
  getActiveMission,
  MISSION_MAP,
} from '../engine/campaign_engine';
import { useGameStore } from '../store/useGameStore';
import { ChevronDownIcon, ChevronRightIcon, CrosshairIcon, JournalIcon } from './Icons';

/**
 * Traqueur compact de la campagne "Le Protocole Silence" (repliable en 1 tap, zéro troncature).
 */
export function MissionTrackerHUD() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const openJournal = useGameStore((s) => s.openJournal);
  const resolveMissionChoice = useGameStore((s) => s.resolveMissionChoice);
  const [collapsed, setCollapsed] = useState(false);

  const camp = sim.state.campaign;
  if (!camp || camp.completedAll) return null;

  const pendingMission = camp.pendingChoiceMissionId ? MISSION_MAP[camp.pendingChoiceMissionId] : null;
  const mission = pendingMission ?? getActiveMission(sim.state);
  if (!mission) return null;

  const targetAnom = mission.targetAnomalyId ? sim.state.anomalies?.[mission.targetAnomalyId] : undefined;
  const canLocate = Boolean(targetAnom && targetAnom.revealed);
  const activeOp = sim.state.dynamicOps?.[0];

  const actColor =
    mission.speaker === 'iris'
      ? '#5BF0FF'
      : mission.speaker === 'kaelen'
        ? '#7CE2B9'
        : mission.speaker === 'marek'
          ? '#E5B567'
          : '#F2A65A';

  return (
    <div
      className="w-full max-w-md pointer-events-auto hud-bar-crisp px-2.5 py-1.5 space-y-1.5"
      style={{ borderColor: `${actColor}66` }}
    >
      {/* En-tête compact + repli + accès journal */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-start gap-1.5 text-left flex-1 min-w-0"
          aria-label={collapsed ? 'Déplier la mission' : 'Replier la mission'}
        >
          <span className="mt-0.5 text-[#8C96A4] shrink-0">
            {collapsed ? <ChevronRightIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[9.5px] font-telemetry font-bold uppercase tracking-wider" style={{ color: actColor }}>
                {mission.code}
              </span>
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#EAE4D3] leading-tight">
                {mission.title}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {canLocate && targetAnom && (
            <button
              type="button"
              onClick={() => focusAlertTile(targetAnom.tileId)}
              className="px-1.5 py-0.5 aero-btn bg-[#5BF0FF]/15 border border-[#5BF0FF]/45 text-[#5BF0FF] text-[9px] font-telemetry uppercase flex items-center gap-1"
            >
              <CrosshairIcon className="w-2.5 h-2.5" />
              <span>Localiser</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openJournal('missions')}
            className="w-6 h-6 aero-btn flex items-center justify-center text-[#EAE4D3]/80 hover:bg-white/5"
            aria-label="Ouvrir le journal de campagne"
            title={`Journal (${camp.completedMissionIds.length}/${CAMPAIGN_MISSIONS.length})`}
          >
            <JournalIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-1.5 pl-5">
          {/* Choix narratif bloquant sur mission pivot / fin */}
          {pendingMission && pendingMission.choices ? (
            <div className="space-y-1.5">
              <p className="text-[10.5px] text-[#EAE4D3]/90 leading-snug">{pendingMission.briefing}</p>
              <div className="space-y-1">
                {pendingMission.choices.map((ch) => {
                  const locked = Boolean(ch.requiresEndingC && !canUnlockEndingC(sim.state));
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={locked}
                      onClick={() => resolveMissionChoice(ch.id)}
                      className="w-full text-left aero-card aero-card-amber px-2.5 py-1.5 disabled:opacity-35"
                    >
                      <div className="text-[10.5px] font-bold text-[#EAE4D3]">{ch.label}</div>
                      <div className="text-[9.5px] font-telemetry text-[#F2A65A] leading-tight">{ch.summary}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                {mission.objectives.map((o, idx) => {
                  const prog = evaluateObjective(sim.state, sim.lastPower, o);
                  const pct =
                    o.kind === 'max_heat_below'
                      ? prog.done ? 100 : Math.max(8, 100 - Math.max(0, prog.current - o.target) * 2)
                      : Math.min(100, Math.round((prog.current / Math.max(1, o.target)) * 100));
                  return (
                    <div key={`${mission.id}-${idx}`} className="space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10px] font-telemetry">
                        <span className={prog.done ? 'text-[#34D399]' : 'text-[#EAE4D3]/88'}>
                          {o.label}
                        </span>
                        <span className={prog.done ? 'text-[#34D399]' : 'text-[#F2A65A]'}>
                          {o.kind === 'max_heat_below' ? `${prog.current}%/<${o.target}%` : `${Math.min(prog.current, prog.target)}/${prog.target}`}
                        </span>
                      </div>
                      <div className="w-full h-1 seg-track">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: prog.done ? '#34D399' : actColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {targetAnom && targetAnom.status === 'discovered' && (
                <div className="text-[9.5px] font-telemetry text-[#5BF0FF] leading-tight">
                  Site actif : {ANOMALY_MAP[targetAnom.id]?.title} — cliquez Localiser puis la balise.
                </div>
              )}

              {activeOp && (
                <div className="pt-1 border-t border-[#EAE4D3]/10 text-[9.5px] font-telemetry text-[#E5B567] leading-tight">
                  OP : {activeOp.title} ({Math.max(0, activeOp.expiresAtTick - hud.tick)}s)
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
