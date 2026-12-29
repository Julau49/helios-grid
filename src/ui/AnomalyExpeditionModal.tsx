import { ANOMALY_MAP } from '../engine/anomaly_engine';
import { getRegionNameForTile } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { CrosshairIcon, RadarIcon } from './Icons';
import { ModalShell } from './ModalShell';

export function AnomalyExpeditionModal() {
  const activeId = useGameStore((s) => s.activeAnomalyId);
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const closeAnomaly = useGameStore((s) => s.openAnomaly);
  const launchDrone = useGameStore((s) => s.launchAnomalyDrone);
  const resolveAnom = useGameStore((s) => s.resolveAnomaly);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);

  if (!activeId) return null;
  const def = ANOMALY_MAP[activeId];
  const inst = sim.state.anomalies?.[activeId];
  if (!def || !inst) return null;

  const region = getRegionNameForTile(sim.tiles, inst.tileId, sim.state.seed);
  const prevColony = sim.state.previousColonies?.[sim.state.previousColonies.length - 1];
  const scanLeft = inst.scanEndsAtTick ? Math.max(0, inst.scanEndsAtTick - hud.tick) : 0;
  const scanTotal = Math.max(1, (inst.scanEndsAtTick ?? 1) - (inst.scanStartedAtTick ?? 0));
  const scanPct = inst.status === 'scanning' ? Math.min(100, Math.round(((scanTotal - scanLeft) / scanTotal) * 100)) : 0;

  return (
    <ModalShell
      onClose={() => closeAnomaly(null)}
      eyebrow={
        <span className="flex items-center gap-1.5 text-[var(--hg-plasma)]">
          <RadarIcon className="w-3.5 h-3.5" />
          Dossier Déclassifié // {def.code}
        </span>
      }
      title={def.title}
      subtitle={region}
      maxWidthClass="max-w-md"
      headerRight={
        <button
          type="button"
          onClick={() => {
            focusAlertTile(inst.tileId);
            closeAnomaly(null);
          }}
          className="min-w-[40px] min-h-[40px] aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] flex items-center justify-center text-[var(--hg-plasma)]"
          aria-label="Centrer sur l'anomalie"
        >
          <CrosshairIcon className="w-4 h-4" />
        </button>
      }
    >

        <p className="text-xs text-[#EAE4D3]/85 leading-relaxed">{def.summary}</p>

        {/* Écho narratif de Prestige sur la toute première anomalie */}
        {def.id === 'anom_h01' && prevColony && (
          <div className="aero-card p-2.5 border-[#5BF0FF]/45 space-y-0.5">
            <div className="text-[9.5px] font-telemetry uppercase text-[#5BF0FF]">
              Écho d&apos;archive détecté
            </div>
            <p className="text-[11px] text-[#EAE4D3]/88 leading-snug">
              Le numéro de série correspond à la colonie <strong>{prevColony.planetName}</strong> ({prevColony.cycles} cycles, pointe {prevColony.peakMW} MW).
            </p>
          </div>
        )}

        {inst.status === 'discovered' && (
          <div className="space-y-2">
            <div className="aero-card p-2.5 flex items-center justify-between text-[11px] font-telemetry">
              <span className="text-[#8C96A4]">Coût expédition drone</span>
              <span className={hud.credits >= def.costCredits ? 'text-[#F2A65A] font-bold' : 'text-[#FF3B30] font-bold'}>
                {def.costCredits} ₡ · ~{def.durationSec}s
              </span>
            </div>
            <button
              type="button"
              disabled={hud.credits < def.costCredits}
              onClick={() => launchDrone(def.id)}
              className="w-full py-2.5 aero-btn bg-[#5BF0FF] text-[#090C10] font-telemetry uppercase tracking-[0.18em] font-bold text-xs disabled:opacity-35"
            >
              Déployer le Drone de Scan
            </button>
          </div>
        )}

        {inst.status === 'scanning' && (
          <div className="aero-card p-3 space-y-2">
            <div className="flex justify-between text-[10.5px] font-telemetry text-[#5BF0FF]">
              <span>Analyse spectrographique en cours...</span>
              <span>{scanLeft}s</span>
            </div>
            <div className="w-full h-2 seg-track">
              <div className="h-full bg-[#5BF0FF] transition-all duration-300" style={{ width: `${scanPct}%` }} />
            </div>
          </div>
        )}

        {inst.status === 'awaiting_choice' && (
          <div className="space-y-2.5">
            <div className="aero-card p-3 space-y-1 border-[#5BF0FF]/40">
              <div className="text-[9.5px] font-telemetry uppercase text-[#5BF0FF]">{def.loreTitle}</div>
              <p className="text-[11px] italic text-[#EAE4D3]/90 leading-relaxed">{def.loreText}</p>
            </div>
            <div className="space-y-2">
              {def.choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => resolveAnom(def.id, c.id)}
                  className="w-full text-left aero-card aero-card-amber p-3 space-y-0.5 hover:border-[#F2A65A] transition"
                >
                  <div className="text-xs font-bold text-[#EAE4D3]">{c.label}</div>
                  <div className="text-[10px] font-telemetry text-[#F2A65A] leading-snug">{c.summary}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {inst.status === 'resolved' && (
          <div className="aero-card p-3 space-y-1.5 border-[#34D399]/40">
            <div className="text-[9.5px] font-telemetry uppercase text-[#34D399]">Archive Scellée — {def.loreTitle}</div>
            <p className="text-[11px] text-[#EAE4D3]/85 leading-relaxed">{def.loreText}</p>
          </div>
        )}
    </ModalShell>
  );
}
