import { useRef, useState } from 'react';
import { X, Check, Lock, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { TECH_MAP, TECH_TREE } from '../engine/data_registry';
import { canUnlockTech } from '../engine/tech_engine';
import type { TechNodeDef } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

const BRANCHES: Array<{ id: TechNodeDef['branch']; label: string; color: string; focusY: number }> = [
  { id: 'energy', label: 'Énergie', color: '#FFB703', focusY: 0 },
  { id: 'industry', label: 'Industrie', color: '#00FF9D', focusY: -95 },
  { id: 'thermal', label: 'Thermo', color: '#FF4D00', focusY: -200 },
  { id: 'logistics', label: 'Logistique', color: '#7FD8FF', focusY: -310 },
  { id: 'economy', label: 'Économie', color: '#38BDF8', focusY: -415 },
  { id: 'doctrine', label: 'Doctrine', color: '#C084FC', focusY: -510 },
];

const BRANCH_COLOR: Record<TechNodeDef['branch'], string> = {
  energy: '#FFB703',
  industry: '#00FF9D',
  thermal: '#FF4D00',
  logistics: '#7FD8FF',
  economy: '#38BDF8',
  doctrine: '#C084FC',
};

const CANVAS_W = 1480;
const CANVAS_H = 760;

export function TechTreeModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const unlockTech = useGameStore((s) => s.unlockTech);

  const [selectedId, setSelectedId] = useState<string>('helio_trackers');
  const [branchTab, setBranchTab] = useState<TechNodeDef['branch']>('energy');
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 16, y: 12 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const selected = TECH_MAP[selectedId] ?? TECH_TREE[0];
  const check = selected ? canUnlockTech(sim.state, selected.id) : { ok: false };
  const unlocked = selected ? hud.unlockedTechs.includes(selected.id) : false;

  // Filtrer les nœuds Doctrine non actifs pour éviter le chevauchement exact en (x, y)
  const visibleNodes = TECH_TREE.filter((n) => {
    if (n.branch !== 'doctrine') return true;
    if (hud.doctrine !== 'none') return n.doctrine === hud.doctrine;
    return n.doctrine === 'heavy_industry';
  });

  const nodePos = (n: TechNodeDef) => ({
    cx: 95 + n.x * (CANVAS_W - 190),
    cy: 64 + n.y * (CANVAS_H - 120),
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setPan({
      x: Math.max(-CANVAS_W * zoom + 160, Math.min(200, dragRef.current.px + (e.clientX - dragRef.current.x))),
      y: Math.max(-CANVAS_H * zoom + 160, Math.min(180, dragRef.current.py + (e.clientY - dragRef.current.y))),
    });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C] flex flex-col safe-top safe-bottom">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-cyan-500/20 bg-[#080d16]">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-cyan-200">
            Arbre Technologique ({hud.unlockedTechs.length}/54)
          </h2>
          <p className="text-[11px] font-mono tabular-nums text-slate-400">
            {Math.round(hud.science)} Ω · {Math.round(hud.credits).toLocaleString('fr-FR')} ₡
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.14).toFixed(2))))}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Dézoomer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.14).toFixed(2))))}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Zoomer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(0.88); setPan({ x: 16, y: 12 }); }}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Recentrer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-cyan-500/40 flex items-center justify-center text-slate-100"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canevas interactif SVG/HTML pan + zoom avec liaisons croisées inter-branches */}
      <div
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_25%_20%,rgba(14,116,144,0.12),transparent_48%)]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ touchAction: 'none' }}
      >
        <div
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="relative select-none"
        >
          {/* Liens SVG entre prérequis */}
          <svg width={CANVAS_W} height={CANVAS_H} className="absolute inset-0 pointer-events-none">
            {visibleNodes.map((n) => {
              const dst = nodePos(n);
              const dstUnlocked = hud.unlockedTechs.includes(n.id);
              return n.prereqs.map((pid) => {
                const parent = visibleNodes.find((x) => x.id === pid);
                if (!parent) return null;
                const src = nodePos(parent);
                const srcUnlocked = hud.unlockedTechs.includes(pid);
                const cross = parent.branch !== n.branch;
                const midX = (src.cx + dst.cx) * 0.5;
                const stroke = dstUnlocked
                  ? '#00FF9D'
                  : srcUnlocked
                    ? BRANCH_COLOR[n.branch]
                    : 'rgba(100,116,139,0.42)';
                return (
                  <path
                    key={`${pid}->${n.id}`}
                    d={`M ${src.cx} ${src.cy} C ${midX} ${src.cy}, ${midX} ${dst.cy}, ${dst.cx} ${dst.cy}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={dstUnlocked ? 2.6 : cross ? 2.2 : 1.7}
                    strokeDasharray={cross && !dstUnlocked ? '6 4' : undefined}
                    opacity={dstUnlocked ? 0.95 : srcUnlocked ? 0.85 : 0.5}
                  />
                );
              });
            })}
          </svg>

          {/* Nœuds interactifs */}
          {visibleNodes.map((n) => {
            const { cx, cy } = nodePos(n);
            const isUnlocked = hud.unlockedTechs.includes(n.id);
            const canBuy = canUnlockTech(sim.state, n.id).ok;
            const isSel = selected?.id === n.id;
            const lockedDoc = n.branch === 'doctrine' && hud.doctrine === 'none';

            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setSelectedId(n.id);
                  setBranchTab(n.branch);
                }}
                style={{
                  left: cx - 64,
                  top: cy - 28,
                  borderColor: isSel ? '#00E5FF' : isUnlocked ? '#00FF9D' : canBuy ? '#FFB703' : undefined,
                }}
                className={`absolute w-[128px] h-[56px] rounded-xl border px-2 py-1 text-left transition flex flex-col justify-between ${
                  isSel
                    ? 'bg-cyan-950/95 shadow-[0_0_16px_rgba(0,229,255,0.45)]'
                    : isUnlocked
                      ? 'bg-emerald-950/85'
                      : canBuy
                        ? 'bg-slate-900/95'
                        : 'bg-slate-950/90 border-slate-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[9px] font-mono font-bold"
                    style={{ color: BRANCH_COLOR[n.branch] }}
                  >
                    #{n.num} {n.isKeystone ? '★' : ''}
                  </span>
                  {isUnlocked ? (
                    <Check className="w-3 h-3 text-emerald-300" />
                  ) : lockedDoc ? (
                    <Lock className="w-3 h-3 text-slate-500" />
                  ) : null}
                </div>
                <div className="text-[10px] leading-tight font-semibold text-slate-100 line-clamp-2">
                  {lockedDoc ? 'Nœud de Doctrine' : n.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fiche de prévisualisation avant achat */}
      {selected && (
        <div className="px-4 py-2.5 border-t border-cyan-500/20 hud-bar-crisp mx-2 rounded-2xl mb-1.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100 truncate">{selected.name}</span>
                {selected.isKeystone && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300">
                    KEYSTONE
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300 truncate">{selected.effectSummary}</div>
              <div className="text-[10px] font-mono tabular-nums mt-0.5 flex gap-3">
                <span className={hud.science >= selected.costScience ? 'text-sky-300' : 'text-rose-400'}>
                  {selected.costScience} Ω
                </span>
                <span className={hud.credits >= selected.costCredits ? 'text-amber-300' : 'text-rose-400'}>
                  {selected.costCredits.toLocaleString('fr-FR')} ₡
                </span>
                {!unlocked && !check.ok && check.reason && (
                  <span className="text-amber-300 truncate">{check.reason}</span>
                )}
              </div>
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

      {/* Onglets rapides par branche */}
      <div className="px-2 pb-2 flex gap-1 overflow-x-auto no-scrollbar">
        {BRANCHES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setBranchTab(b.id);
              setPan({ x: 16, y: b.focusY });
              const first = visibleNodes.find((t) => t.branch === b.id);
              if (first) setSelectedId(first.id);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition ${
              branchTab === b.id
                ? 'bg-slate-800 text-white border-cyan-400/60'
                : 'bg-slate-950/60 text-slate-400 border-slate-800'
            }`}
            style={{ borderBottomColor: branchTab === b.id ? b.color : undefined }}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
