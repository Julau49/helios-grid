import {
  canDeliverContract,
  getActiveSlotCooldowns,
  getContractLaunchCost,
  getFactionQuotaStatus,
  getReputationCap,
} from '../engine/contract_engine';
import { ECONOMY_CONFIG, FACTIONS_CONFIG } from '../engine/data_registry';
import { computeModifiers } from '../engine/tech_engine';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, CloseIcon } from './Icons';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function ContractsModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const acceptContract = useGameStore((s) => s.acceptContract);
  const deliverContract = useGameStore((s) => s.deliverContract);

  const mods = computeModifiers(sim.state);
  const cooldowns = getActiveSlotCooldowns(sim.state);

  return (
    <div className="fixed inset-0 z-40 bg-[var(--hg-bg)] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--hg-line)] bg-[var(--hg-panel)] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-amber)]">
            Mandats Inter-Systèmes // Actifs {hud.activeContracts.length}/3
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[var(--hg-ivory)]">Contrats Orbitaux</h2>
          <p className="text-[10px] font-telemetry text-[var(--hg-muted)]">
            Série validée : {hud.contractStreak} (T1 max +20 %)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="min-w-[44px] min-h-[44px] aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] flex items-center justify-center text-[var(--hg-ivory)]"
          aria-label="Fermer"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(['helios', 'aegis', 'vespera'] as const).map((fid) => {
            const f = FACTIONS_CONFIG.factions[fid];
            const rep = Math.round(hud.factionReputation[fid]);
            const repCap = getReputationCap(sim.state, fid);
            const quota = getFactionQuotaStatus(sim.state, fid);
            return (
              <div key={fid} className="aero-card p-2 text-center space-y-0.5">
                <div className="text-[10px] font-telemetry uppercase font-bold" style={{ color: f.color }}>
                  {f.name.split(' ')[1]}
                </div>
                <div className="text-[11px] font-telemetry text-[var(--hg-ivory)]">
                  {rep}/{repCap} — Cap Ère {hud.era}
                </div>
                <div className="w-full h-1 seg-track mt-1">
                  <div
                    className="h-full"
                    style={{ width: `${Math.min(100, (rep / Math.max(1, repCap)) * 100)}%`, backgroundColor: f.color }}
                  />
                </div>
                <div
                  className={`text-[9.5px] font-telemetry pt-0.5 ${
                    quota.remaining > 0 ? 'text-[var(--hg-ok)]' : 'text-[var(--hg-alarm)]'
                  }`}
                >
                  {quota.remaining}/{quota.max} livr. dispo
                </div>
              </div>
            );
          })}
        </div>

        {hud.activeContracts.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[10px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-amber)] font-bold">
              Mandats en cours
            </h3>
            {hud.activeContracts.map((c) => {
              const f = FACTIONS_CONFIG.factions[c.faction];
              const check = canDeliverContract(sim.state, c, sim.lastPower, mods);
              const launch = getContractLaunchCost(sim.state, c, mods, sim.lastPower);
              return (
                <div key={c.id} className="aero-card aero-card-amber p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[9.5px] font-telemetry uppercase font-bold" style={{ color: f.color }}>
                        {f.name} // T{c.tier}
                      </span>
                      <div className="text-xs font-bold uppercase tracking-wide text-[var(--hg-ivory)]">{c.title}</div>
                    </div>
                    <span className="text-[10.5px] font-telemetry text-[var(--hg-amber)] shrink-0">
                      {formatTime(c.expiresAtTick - hud.tick)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] font-telemetry">
                    {Object.entries(c.requirements).map(([res, amt]) => (
                      <span
                        key={res}
                        className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-[var(--hg-ok)]' : 'text-[var(--hg-alarm)]'}
                      >
                        {ECONOMY_CONFIG.resources[res as ResourceId].symbol} {Math.floor(hud.resources[res as ResourceId])}/{amt}
                      </span>
                    ))}
                    {c.maxHeatConstraint !== undefined && (
                      <span className="text-[var(--hg-plasma)]">≤{c.maxHeatConstraint}%</span>
                    )}
                    {c.minSurplusMW !== undefined && (
                      <span className="text-[var(--hg-plasma)]">≥{c.minSurplusMW} MW</span>
                    )}
                  </div>
                  <div className="text-[10px] font-telemetry text-[var(--hg-muted)]">
                    Lancement :{' '}
                    {launch.waivedByElevator ? (
                      <span className="text-[var(--hg-ok)] font-bold">Gratuit — Ascenseur Orbital</span>
                    ) : (
                      <span className={hud.credits >= launch.credits && hud.resources.d2 >= launch.d2 ? 'text-[var(--hg-ivory)]' : 'text-[var(--hg-alarm)]'}>
                        -{launch.credits} ₡{launch.d2 > 0 ? ` · -${launch.d2} D₂` : ''}
                      </span>
                    )}
                  </div>
                  {!check.ok && check.reason && (
                    <div className="text-[10px] font-telemetry text-[var(--hg-alarm)]">{check.reason}</div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-telemetry text-[var(--hg-amber)]">
                      +{c.rewardCredits} ₡ · +{c.rewardScience} Ω
                    </span>
                    <button
                      type="button"
                      disabled={!check.ok}
                      onClick={() => deliverContract(c.id)}
                      className="px-3 py-1.5 min-h-[38px] aero-btn bg-[var(--hg-ok)] text-[var(--hg-bg)] font-telemetry uppercase font-bold text-[10.5px] flex items-center gap-1 disabled:opacity-30"
                    >
                      <CheckIcon className="w-3.5 h-3.5" />
                      Expédier
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2">
          <h3 className="text-[10px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-muted)] font-bold">
            Appels d’offres disponibles
          </h3>
          {hud.availableContracts.map((c) => {
            const f = FACTIONS_CONFIG.factions[c.faction];
            const launch = getContractLaunchCost(sim.state, c, mods, sim.lastPower);
            return (
              <div key={c.id} className="aero-card p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[9.5px] font-telemetry uppercase font-bold" style={{ color: f.color }}>
                      {f.name} // T{c.tier}
                    </span>
                    <div className="text-xs font-bold uppercase tracking-wide text-[var(--hg-ivory)]">{c.title}</div>
                  </div>
                  <button
                    type="button"
                    disabled={hud.activeContracts.length >= 3}
                    onClick={() => acceptContract(c.id)}
                    className="px-3 py-1.5 min-h-[38px] aero-btn bg-[var(--hg-amber)]/16 border border-[var(--hg-amber)]/50 text-[var(--hg-amber)] font-telemetry uppercase font-bold text-[10.5px] disabled:opacity-30"
                  >
                    Signer
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] font-telemetry text-[var(--hg-ivory)]/80">
                  {Object.entries(c.requirements).map(([res, amt]) => (
                    <span key={res}>
                      {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                    </span>
                  ))}
                  {c.maxHeatConstraint !== undefined && <span className="text-[var(--hg-plasma)]">≤{c.maxHeatConstraint}%</span>}
                  {c.minSurplusMW !== undefined && <span className="text-[var(--hg-plasma)]">≥{c.minSurplusMW} MW</span>}
                </div>
                <div className="text-[10.5px] font-telemetry text-[var(--hg-amber)]">
                  PRIME +{c.rewardCredits} ₡ · +{c.rewardScience} Ω · +{c.rewardReputation} RÉP.
                </div>
                <div className="text-[9.5px] font-telemetry text-[var(--hg-muted)]">
                  Taxe lancement :{' '}
                  {launch.waivedByElevator
                    ? 'Gratuit — Ascenseur Orbital'
                    : `${launch.credits} ₡${launch.d2 > 0 ? ` · ${launch.d2} D₂` : ''}`}
                </div>
              </div>
            );
          })}

          {cooldowns.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {cooldowns.map((cdTick, i) => (
                <div
                  key={`${cdTick}_${i}`}
                  className="aero-card p-2.5 border-dashed flex items-center justify-between text-[10.5px] font-telemetry text-[var(--hg-muted)]"
                >
                  <span>Slot en réassignation</span>
                  <span className="text-[var(--hg-amber)] font-bold">{formatTime(cdTick - hud.tick)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
