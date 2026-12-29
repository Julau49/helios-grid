import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ANOMALY_MAP } from '../engine/anomaly_engine';
import {
  canUnlockEndingC,
  evaluateObjective,
  getActiveMission,
  MISSION_MAP,
} from '../engine/campaign_engine';
import { BUILDING_MAP, ECONOMY_CONFIG, TECH_MAP } from '../engine/data_registry';
import { findBestEligibleTile } from '../engine/mission_guidance';
import { SPEAKERS, type SpeakerId } from '../engine/radio_engine';
import { getBuildingCost, isBuildingUnlocked } from '../engine/tech_engine';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { ChevronDownIcon, CloseIcon, CrosshairIcon, JournalIcon, RadioIcon } from './Icons';
import { TerminatorClock } from './TerminatorClock';

function MiniPortrait({ speaker, color }: { speaker: SpeakerId; color: string }) {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 bg-[var(--hg-bg)] border border-[var(--hg-line-dim)]">
      {speaker === 'iris' ? (
        <>
          <polygon points="16,4 27,16 16,28 5,16" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.2" />
          <path d="M5 16H11L13 11L16 21L19 10L21 16H27" fill="none" stroke={color} strokeWidth="1.3" />
        </>
      ) : (
        <>
          <circle cx="16" cy="12" r="4.5" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.2" />
          <path d="M7 27C8 21 11.5 18.5 16 18.5C20.5 18.5 24 21 25 27" fill={color} fillOpacity="0.12" stroke={color} strokeWidth="1.2" />
        </>
      )}
    </svg>
  );
}

/**
 * Slot secondaire UNIQUE sous TopTelemetryBar (v4.0) :
 * - createPortal(..., document.body) pour la carte flottante de détail mission (zéro piège transform)
 * - Indicateur multi-objectifs dans la pilule compacte
 * - 100 % variables CSS --hg-*, boutons fermeture >= 36px, uiTarget 'mission_choice' (m_5_08)
 */
export function TopContextSlot() {
  const sim = useGameStore((s) => s.sim);
  const hud = useGameStore((s) => s.hud);
  const selectedTileId = useGameStore((s) => s.selectedTileId);
  const activeRadio = useGameStore((s) => s.activeRadio);
  const radioQueue = useGameStore((s) => s.radioQueue);
  const missionDetailOpen = useGameStore((s) => s.missionDetailOpen);
  const dismissRadio = useGameStore((s) => s.dismissRadio);
  const playNextQueuedRadio = useGameStore((s) => s.playNextQueuedRadio);
  const openMissionDetail = useGameStore((s) => s.openMissionDetail);
  const closeMissionDetail = useGameStore((s) => s.closeMissionDetail);
  const openJournal = useGameStore((s) => s.openJournal);
  const openModal = useGameStore((s) => s.openModal);
  const openTechFocused = useGameStore((s) => s.openTechFocused);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const setTargetHighlight = useGameStore((s) => s.setTargetHighlight);
  const resolveMissionChoice = useGameStore((s) => s.resolveMissionChoice);
  const onFocusTile = useGameStore((s) => s.onFocusTile);
  const showToast = useGameStore((s) => s.showToast);

  const [tipDismissed, setTipDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!activeRadio || selectedTileId !== null) return;
    const t = window.setTimeout(() => dismissRadio(activeRadio.seq), 6500);
    return () => window.clearTimeout(t);
  }, [activeRadio, selectedTileId, dismissRadio]);

  const camp = sim.state.campaign;
  const pendingMission = camp?.pendingChoiceMissionId ? MISSION_MAP[camp.pendingChoiceMissionId] : null;
  const mission = pendingMission ?? (camp && !camp.completedAll ? getActiveMission(sim.state) : null);

  // Progression multi-objectifs (BUG-30)
  const objResults = mission ? mission.objectives.map((o) => ({ o, p: evaluateObjective(sim.state, sim.lastPower, o) })) : [];
  const totalObj = objResults.length;
  const doneObj = objResults.filter((x) => x.p.done).length;
  const firstPending = objResults.find((x) => !x.p.done) ?? objResults[0];
  const progressLabel = firstPending
    ? totalObj > 1
      ? `${doneObj}/${totalObj} obj`
      : firstPending.o.kind === 'max_heat_below'
        ? `${firstPending.p.current}%/<${firstPending.p.target}%`
        : `${Math.min(firstPending.p.current, firstPending.p.target)}/${firstPending.p.target}`
    : '';

  const actColor =
    mission?.speaker === 'iris'
      ? '#5BF0FF'
      : mission?.speaker === 'kaelen'
        ? '#7CE2B9'
        : mission?.speaker === 'marek'
          ? '#E5B567'
          : 'var(--hg-amber)';

  const missingTechId =
    mission?.hintContext?.buildingTypeId && !isBuildingUnlocked(sim.state, mission.hintContext.buildingTypeId)
      ? BUILDING_MAP[mission.hintContext.buildingTypeId]?.requiredTechId
      : mission?.hintContext?.techId && !sim.state.unlockedTechs.includes(mission.hintContext.techId)
        ? mission.hintContext.techId
        : undefined;
  const missingTechDef = missingTechId ? TECH_MAP[missingTechId] : undefined;

  const handleTargetClick = () => {
    if (!mission) return;
    const hc = mission.hintContext;
    if (hc?.uiTarget === 'mission_choice' || pendingMission) {
      openMissionDetail();
      return;
    }
    if (mission.targetAnomalyId) {
      const anom = sim.state.anomalies?.[mission.targetAnomalyId];
      if (anom?.revealed) {
        setTargetHighlight(anom.tileId, []);
        onFocusTile?.(anom.tileId);
        closeMissionDetail();
        return;
      }
    }
    if (hc?.uiTarget === 'anomaly') {
      const firstAnom = Object.values(sim.state.anomalies ?? {}).find(
        (a) => a.revealed && a.status !== 'resolved'
      );
      if (firstAnom) {
        setTargetHighlight(firstAnom.tileId, []);
        onFocusTile?.(firstAnom.tileId);
        closeMissionDetail();
        showToast('Anomalie ciblée sur le globe', 'info');
        return;
      }
    }
    if (hc?.uiTarget === 'tech' || (missingTechDef && (!hc?.uiTarget || hc.uiTarget === 'tile'))) {
      if (hc?.techId) openTechFocused(hc.techId);
      else if (missingTechDef) openTechFocused(missingTechDef.id);
      else openModal('tech');
      closeMissionDetail();
      return;
    }
    if (hc?.uiTarget === 'market') { openModal('market'); closeMissionDetail(); return; }
    if (hc?.uiTarget === 'contracts') { openModal('contracts'); closeMissionDetail(); return; }
    if (hc?.uiTarget === 'doctrine') { openModal('doctrine'); closeMissionDetail(); return; }
    if (hc?.uiTarget === 'dyson') { openModal('dyson'); closeMissionDetail(); return; }

    const found = findBestEligibleTile(sim, hc?.buildingTypeId, hc?.biomeIds);
    if (found.primaryTileId !== null) {
      setTargetHighlight(found.primaryTileId, found.hintTileIds);
      onFocusTile?.(found.primaryTileId);
      closeMissionDetail();
      showToast('Case recommandée éclairée en ambre', 'info');
    } else {
      focusAlertTile(sim.getHQTileId());
    }
  };

  const targetBtnLabel =
    mission?.hintContext?.uiTarget === 'mission_choice' || pendingMission
      ? 'CHOISIR'
      : mission?.hintContext?.uiTarget === 'tech' ||
          (missingTechDef && (!mission?.hintContext?.uiTarget || mission.hintContext.uiTarget === 'tile'))
        ? 'TECH'
        : mission?.hintContext?.uiTarget === 'market'
          ? 'MARCHÉ'
          : mission?.hintContext?.uiTarget === 'contracts'
            ? 'CONTRATS'
            : mission?.hintContext?.uiTarget === 'doctrine'
              ? 'DOCTRINE'
              : mission?.hintContext?.uiTarget === 'dyson'
                ? 'DYSON'
                : 'CIBLER';

  const targetBuildingDef = mission?.hintContext?.buildingTypeId ? BUILDING_MAP[mission.hintContext.buildingTypeId] : undefined;
  const targetBuildCost = targetBuildingDef ? getBuildingCost(sim.state, targetBuildingDef) : null;
  const missingCredits = targetBuildCost && hud.credits < targetBuildCost.credits
    ? Math.ceil(targetBuildCost.credits - hud.credits)
    : 0;

  // Carte flottante éphémère rendue via createPortal dans document.body (BUG-30)
  const detailPortal =
    missionDetailOpen && mission && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 bg-[rgba(9,12,16,0.72)] flex items-start justify-center p-4 pt-20 safe-top pointer-events-auto"
            onClick={closeMissionDetail}
          >
            <div
              className="hud-bar-crisp aero-reticle max-w-md w-full p-4 space-y-3 max-h-[74vh] overflow-y-auto"
              style={{ borderColor: `${actColor}` }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--hg-line-dim)]">
                <div>
                  <div className="text-[9.5px] font-telemetry uppercase tracking-[0.2em]" style={{ color: actColor }}>
                    {mission.code} // {SPEAKERS[mission.speaker].name}
                  </div>
                  <h3 className="text-sm font-bold uppercase text-[var(--hg-ivory)] mt-0.5">{mission.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={closeMissionDetail}
                  className="min-w-[38px] min-h-[38px] aero-btn flex items-center justify-center text-[var(--hg-ivory)] hover:bg-white/5"
                  aria-label="Fermer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              {mission.actionLabel && (
                <div className="aero-card aero-card-amber px-3 py-2 text-[11px] font-telemetry text-[var(--hg-amber)]">
                  {mission.actionLabel}
                </div>
              )}

              <p className="text-xs text-[var(--hg-ivory)]/85 leading-relaxed">{mission.briefing}</p>

              {pendingMission && pendingMission.choices ? (
                <div className="space-y-2">
                  {pendingMission.choices.map((ch) => {
                    const locked = Boolean(ch.requiresEndingC && !canUnlockEndingC(sim.state));
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          resolveMissionChoice(ch.id);
                          closeMissionDetail();
                        }}
                        className="w-full text-left aero-card aero-card-amber p-3 disabled:opacity-35"
                      >
                        <div className="text-xs font-bold text-[var(--hg-ivory)]">{ch.label}</div>
                        <div className="text-[10px] font-telemetry text-[var(--hg-amber)] leading-snug">{ch.summary}</div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  {mission.howToSteps && mission.howToSteps.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-telemetry uppercase tracking-wider text-[var(--hg-muted)]">
                        Comment faire
                      </div>
                      <ol className="space-y-1 text-[11px] text-[var(--hg-ivory)]/90 list-decimal list-inside">
                        {mission.howToSteps.map((s, i) => (
                          <li key={i} className="leading-snug">{s}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {mission.whyItMatters && (
                    <div className="aero-card px-3 py-2 text-[10.5px] text-[#34D399] leading-snug border-[#34D399]/35">
                      {mission.whyItMatters}
                    </div>
                  )}

                  {missingTechDef && (
                    <div className="aero-card px-3 py-2 flex items-center justify-between gap-2 border-[#FF3B30]/45">
                      <div className="text-[10px] font-telemetry text-[#FFD1CE] leading-snug">
                        Prérequis manquant : <strong>{missingTechDef.name}</strong> ({missingTechDef.costScience} Ω)
                      </div>
                      <button
                        type="button"
                        onClick={() => openTechFocused(missingTechDef.id)}
                        className="px-2.5 min-h-[34px] aero-btn bg-[#2CE6FF]/20 border border-[#2CE6FF]/55 text-[#2CE6FF] text-[9.5px] font-telemetry font-bold uppercase shrink-0"
                      >
                        Voir la Tech
                      </button>
                    </div>
                  )}

                  {!missingTechDef && missingCredits > 0 && (
                    <div className="aero-card px-3 py-2 flex items-center justify-between gap-2 border-[rgba(var(--hg-amber-rgb),0.45)]">
                      <div className="text-[10px] font-telemetry text-[var(--hg-ivory)] leading-snug">
                        Il manque <strong>{missingCredits} ₡</strong> pour {targetBuildingDef?.shortName}.
                      </div>
                      <button
                        type="button"
                        onClick={() => { closeMissionDetail(); openModal('market'); }}
                        className="px-2.5 min-h-[34px] aero-btn bg-[rgba(var(--hg-amber-rgb),0.2)] border border-[rgba(var(--hg-amber-rgb),0.55)] text-[var(--hg-amber)] text-[9.5px] font-telemetry font-bold uppercase shrink-0"
                      >
                        Marché
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-1">
                    {objResults.map(({ o, p }, idx) => (
                      <div key={idx} className="flex justify-between text-[10.5px] font-telemetry">
                        <span className={p.done ? 'text-[#34D399]' : 'text-[var(--hg-ivory)]/88'}>{o.label}</span>
                        <span className={p.done ? 'text-[#34D399]' : 'text-[var(--hg-amber)]'}>
                          {o.kind === 'max_heat_below' ? `${p.current}%/<${o.target}%` : `${Math.min(p.current, p.target)}/${p.target}`}
                        </span>
                      </div>
                    ))}
                  </div>

                  {mission.targetAnomalyId && sim.state.anomalies?.[mission.targetAnomalyId]?.revealed && (
                    <div className="text-[10px] font-telemetry text-[#5BF0FF]">
                      Site ciblé : {ANOMALY_MAP[mission.targetAnomalyId]?.title}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleTargetClick}
                      className="min-h-[42px] aero-btn bg-[var(--hg-amber)] text-[var(--hg-bg)] font-telemetry uppercase font-bold text-[10.5px] flex items-center justify-center gap-1"
                    >
                      <CrosshairIcon className="w-3.5 h-3.5" /> {targetBtnLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => { closeMissionDetail(); openJournal('missions'); }}
                      className="min-h-[42px] aero-btn bg-[var(--hg-panel)] border border-[var(--hg-line-dim)] text-[var(--hg-ivory)] font-telemetry uppercase font-bold text-[10.5px] flex items-center justify-center gap-1"
                    >
                      <JournalIcon className="w-3.5 h-3.5" /> Journal
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  // MODE 1 : Une tuile est sélectionnée -> auto-rétraction en micro-pilule
  if (selectedTileId !== null) {
    return (
      <>
        <div className="w-full max-w-3xl mx-auto flex items-center justify-between gap-1.5 pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {mission && (
              <button
                type="button"
                onClick={openMissionDetail}
                className="hud-bar-crisp px-2 py-0.5 h-7 flex items-center gap-1.5 text-[9.5px] font-telemetry"
                style={{ borderColor: actColor }}
              >
                <span className="font-bold uppercase" style={{ color: actColor }}>{mission.code}</span>
                {progressLabel && <span className="text-[var(--hg-ivory)]">{progressLabel}</span>}
              </button>
            )}
            {(radioQueue.length > 0 || activeRadio) && (
              <button
                type="button"
                onClick={playNextQueuedRadio}
                className="hud-bar-crisp px-2 py-0.5 h-7 flex items-center gap-1 text-[9.5px] font-telemetry text-[var(--hg-amber)] animate-pulse"
                aria-label="Lire la transmission radio en attente"
              >
                <RadioIcon className="w-3 h-3" />
                <span>{radioQueue.length || 1}</span>
              </button>
            )}
          </div>
          <TerminatorClock />
        </div>
        {detailPortal}
      </>
    );
  }

  // MODE 2 : Transmission radio active -> remplace temporairement le tracker
  if (activeRadio && !missionDetailOpen) {
    const sp = SPEAKERS[activeRadio.speaker];
    return (
      <>
        <div className="w-full max-w-3xl mx-auto pointer-events-auto transition-opacity duration-200">
          <div
            className="hud-bar-crisp px-2 py-1 flex items-center gap-2"
            style={{ borderColor: `${sp.color}88` }}
          >
            <MiniPortrait speaker={activeRadio.speaker} color={sp.color} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[9.5px] font-telemetry font-bold uppercase" style={{ color: sp.color }}>
                  {sp.name}
                </span>
                {radioQueue.length > 0 && (
                  <span className="text-[8.5px] font-telemetry text-[var(--hg-muted)]">+{radioQueue.length}</span>
                )}
              </div>
              <p className="text-[10.5px] leading-tight text-[var(--hg-ivory)]/92 line-clamp-2">{activeRadio.text}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissRadio(activeRadio.seq)}
              className="min-w-[36px] min-h-[36px] aero-btn flex items-center justify-center text-[var(--hg-muted)] hover:text-[var(--hg-ivory)] shrink-0"
              aria-label="Fermer la radio"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {detailPortal}
      </>
    );
  }

  // MODE 3 : Par défaut — pilule ultra-compacte (1 ligne) + horloge solaire à droite
  const onboardingTip =
    mission?.id === 'm_1_01'
      ? 'Astuce : place le bâtiment contre le Q.G. pour relier le courant automatiquement.'
      : mission?.id === 'm_1_02' || mission?.id === 'm_1_03'
        ? 'Astuce : le solaire chute la nuit (cadran JOUR/NUIT) — les batteries prennent le relais.'
        : null;

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col gap-1 pointer-events-none">
      <div className="flex items-center gap-1.5 w-full">
        {mission && (
          <div
            className="pointer-events-auto hud-bar-crisp flex-1 min-w-0 px-2 py-1 flex items-center gap-1.5"
            style={{ borderColor: actColor }}
          >
            <button
              type="button"
              onClick={openMissionDetail}
              className="flex-1 min-w-0 min-h-[30px] flex items-center gap-1.5 text-left"
              aria-label="Afficher le détail de la mission"
            >
              <span className="text-[9.5px] font-telemetry font-bold uppercase shrink-0" style={{ color: actColor }}>
                {mission.code}
              </span>
              <span className="text-[10.5px] text-[var(--hg-ivory)] leading-tight line-clamp-1 flex-1 min-w-0">
                {pendingMission ? 'Choix requis — ' + mission.title : mission.actionLabel ?? mission.title}
              </span>
              {!pendingMission && totalObj > 1 && (
                <span className="hidden sm:flex items-center gap-0.5 shrink-0">
                  {objResults.map(({ p }, idx) => (
                    <i
                      key={idx}
                      className={`w-1.5 h-1.5 rounded-full ${p.done ? 'bg-[#34D399]' : 'bg-[rgba(var(--hg-ivory-rgb),0.25)]'}`}
                    />
                  ))}
                </span>
              )}
              {!pendingMission && progressLabel && (
                <span className="text-[9.5px] font-telemetry text-[var(--hg-amber)] shrink-0">{progressLabel}</span>
              )}
              <ChevronDownIcon className="w-3 h-3 text-[var(--hg-muted)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleTargetClick}
              className="px-2 min-h-[30px] aero-btn bg-[rgba(var(--hg-amber-rgb),0.18)] border border-[rgba(var(--hg-amber-rgb),0.55)] text-[var(--hg-amber)] text-[9px] font-telemetry font-bold uppercase flex items-center gap-1 shrink-0"
            >
              <CrosshairIcon className="w-2.5 h-2.5" />
              <span>{targetBtnLabel}</span>
            </button>
          </div>
        )}
        <TerminatorClock />
      </div>

      {onboardingTip && mission && tipDismissed !== mission.id && !missionDetailOpen && (
        <div className="pointer-events-auto hud-bar-crisp self-start max-w-md pl-2.5 pr-1 py-0.5 flex items-center gap-1 text-[9.5px] font-telemetry text-[var(--hg-ivory)]/88">
          <span className="leading-snug py-0.5">{onboardingTip}</span>
          <button
            type="button"
            onClick={() => setTipDismissed(mission.id)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--hg-muted)] hover:text-[var(--hg-ivory)] shrink-0"
            aria-label="Masquer l'astuce"
          >
            <CloseIcon className="w-3 h-3" />
          </button>
        </div>
      )}

      {detailPortal}
    </div>
  );
}

export function formatResourceLabel(resId: ResourceId): string {
  const cfg = ECONOMY_CONFIG.resources[resId];
  return `${cfg.name} (${resId})`;
}
