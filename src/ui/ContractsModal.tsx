import { X, CheckCircle2 } from 'lucide-react';
import { ECONOMY_CONFIG, FACTIONS_CONFIG } from '../engine/data_registry';
import { canDeliverContract } from '../engine/contract_engine';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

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

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/90 backdrop-blur-md flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/20">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-cyan-200">Contrats Orbitaux</h2>
          <p className="text-[11px] font-mono text-slate-400">
            Série : {hud.contractStreak} · Actifs : {hud.activeContracts.length}/3
          </p>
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

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* Réputation des 3 factions */}
        <div className="grid grid-cols-3 gap-2">
          {(['helios', 'aegis', 'vespera'] as const).map((fid) => {
            const f = FACTIONS_CONFIG.factions[fid];
            const rep = Math.round(hud.factionReputation[fid]);
            return (
              <div key={fid} className="glass-tactical rounded-xl p-2 text-center">
                <div className="text-[10px] font-bold" style={{ color: f.color }}>
                  {f.name.split(' ')[1]}
                </div>
                <div className="text-xs font-mono text-slate-100 mt-0.5">{rep} / 100</div>
              </div>
            );
          })}
        </div>

        {/* Contrats actifs */}
        {hud.activeContracts.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">En cours</h3>
            {hud.activeContracts.map((c) => {
              const f = FACTIONS_CONFIG.factions[c.faction];
              const check = canDeliverContract(sim.state, c, sim.lastPower);
              return (
                <div key={c.id} className="glass-tactical rounded-2xl p-3 border-amber-400/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold" style={{ color: f.color }}>
                        {f.name} · Tier {c.tier}
                      </span>
                      <div className="text-xs font-semibold text-slate-100">{c.title}</div>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {formatTime(c.expiresAtTick - hud.tick)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    {Object.entries(c.requirements).map(([res, amt]) => (
                      <span
                        key={res}
                        className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-emerald-300' : 'text-rose-300'}
                      >
                        {ECONOMY_CONFIG.resources[res as ResourceId].symbol}: {Math.floor(hud.resources[res as ResourceId])}/{amt}
                      </span>
                    ))}
                    {c.maxHeatConstraint !== undefined && (
                      <span className="text-sky-300">Max {c.maxHeatConstraint}°K</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-amber-300">
                      +{c.rewardCredits} ₡ · +{c.rewardScience} Ω
                    </span>
                    <button
                      type="button"
                      disabled={!check.ok}
                      onClick={() => deliverContract(c.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1 disabled:opacity-35"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Livrer
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Offres disponibles */}
        <div className="space-y-2">
          <h3 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Offres disponibles</h3>
          {hud.availableContracts.map((c) => {
            const f = FACTIONS_CONFIG.factions[c.faction];
            return (
              <div key={c.id} className="glass-tactical rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold" style={{ color: f.color }}>
                      {f.name} · Tier {c.tier}
                    </span>
                    <div className="text-xs font-semibold text-slate-100">{c.title}</div>
                  </div>
                  <button
                    type="button"
                    disabled={hud.activeContracts.length >= 3}
                    onClick={() => acceptContract(c.id)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-semibold text-xs disabled:opacity-35"
                  >
                    Signer
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] font-mono text-slate-300">
                  {Object.entries(c.requirements).map(([res, amt]) => (
                    <span key={res}>
                      {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                    </span>
                  ))}
                  {c.maxHeatConstraint !== undefined && <span className="text-sky-300">≤ {c.maxHeatConstraint}°K</span>}
                  {c.minSurplusMW !== undefined && <span className="text-cyan-300">≥ {c.minSurplusMW} MW surplus</span>}
                </div>
                <div className="text-[11px] font-mono text-amber-300">
                  Prime : +{c.rewardCredits} ₡ · +{c.rewardScience} Ω · +{c.rewardReputation} rép.
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
