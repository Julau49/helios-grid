import { useState } from 'react';
import { X, Check, Lock } from 'lucide-react';
import { TECH_MAP, TECH_TREE } from '../engine/data_registry';
import { canUnlockTech } from '../engine/tech_engine';
import type { TechNodeDef } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

const BRANCHES: Array<{ id: TechNodeDef['branch']; label: string; color: string }> = [
  { id: 'energy', label: 'Énergie', color: '#FFB703' },
  { id: 'industry', label: 'Industrie', color: '#00FF9D' },
  { id: 'thermal', label: 'Thermo', color: '#FF4D00' },
  { id: 'logistics', label: 'Logistique', color: '#7FD8FF' },
  { id: 'economy', label: 'Économie', color: '#38BDF8' },
  { id: 'doctrine', label: 'Doctrine', color: '#C084FC' },
];

export function TechTreeModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const unlockTech = useGameStore((s) => s.unlockTech);

  const [branch, setBranch] = useState<TechNodeDef['branch']>('energy');
  const [selectedId, setSelectedId] = useState<string>('helio_trackers');

  const nodes = TECH_TREE.filter((t) => t.branch === branch);
  const selected = TECH_MAP[selectedId] ?? nodes[0];
  const check = selected ? canUnlockTech(sim.state, selected.id) : { ok: false };
  const unlocked = selected ? hud.unlockedTechs.includes(selected.id) : false;

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/92 backdrop-blur-md flex flex-col safe-top safe-bottom">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/20">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-cyan-200">
            Arbre Technologique ({hud.unlockedTechs.length}/54)
          </h2>
          <p className="text-[11px] font-mono text-slate-400">
            {Math.round(hud.science)} Ω · {Math.round(hud.credits).toLocaleString('fr-FR')} ₡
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

      {/* Liste interactive / scrollable des nœuds de la branche */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {nodes.map((n) => {
          const isUnlocked = hud.unlockedTechs.includes(n.id);
          const canBuy = canUnlockTech(sim.state, n.id).ok;
          const isSel = selected?.id === n.id;
          const wrongDoc = n.branch === 'doctrine' && n.doctrine !== hud.doctrine;

          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelectedId(n.id)}
              className={`w-full text-left rounded-2xl p-3 border transition flex items-center justify-between gap-3 ${
                isSel
                  ? 'bg-cyan-500/15 border-cyan-400'
                  : isUnlocked
                    ? 'bg-emerald-950/35 border-emerald-500/40'
                    : canBuy
                      ? 'bg-slate-900/90 border-amber-400/50'
                      : 'bg-slate-950/60 border-slate-800'
              } ${wrongDoc ? 'opacity-45' : ''}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    #{n.num}
                  </span>
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    {n.isKeystone ? '★ ' : ''}
                    {n.name}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{n.effectSummary}</p>
              </div>
              <div className="shrink-0 flex flex-col items-end font-mono text-[10px]">
                {isUnlocked ? (
                  <span className="flex items-center gap-1 text-emerald-300">
                    <Check className="w-3.5 h-3.5" /> Acquis
                  </span>
                ) : wrongDoc ? (
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <>
                    <span className={hud.science >= n.costScience ? 'text-sky-300' : 'text-rose-400'}>
                      {n.costScience} Ω
                    </span>
                    <span className={hud.credits >= n.costCredits ? 'text-amber-300' : 'text-rose-400'}>
                      {n.costCredits} ₡
                    </span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Fiche de prévisualisation avant achat */}
      {selected && (
        <div className="px-4 py-2.5 border-t border-cyan-500/20 glass-tactical mx-2 rounded-2xl mb-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-100 truncate">{selected.name}</div>
              <div className="text-[10px] text-slate-300 truncate">{selected.effectSummary}</div>
              {!unlocked && !check.ok && check.reason && (
                <div className="text-[10px] text-amber-300 mt-0.5">{check.reason}</div>
              )}
            </div>
            <button
              type="button"
              disabled={unlocked || !check.ok}
              onClick={() => unlockTech(selected.id)}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-35 disabled:bg-slate-700 disabled:text-slate-300"
            >
              {unlocked ? 'Acquis' : 'Rechercher'}
            </button>
          </div>
        </div>
      )}

      {/* Onglets rapides branches en bas */}
      <div className="px-2 pb-2 flex gap-1 overflow-x-auto no-scrollbar">
        {BRANCHES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setBranch(b.id);
              const first = TECH_TREE.find((t) => t.branch === b.id);
              if (first) setSelectedId(first.id);
            }}
            className={`shrink-0 px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${
              branch === b.id
                ? 'bg-slate-800 text-white border-cyan-400/60'
                : 'bg-slate-950/60 text-slate-400 border-slate-800'
            }`}
            style={{ borderBottomColor: branch === b.id ? b.color : undefined }}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
