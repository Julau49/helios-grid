import { useRef, useState } from 'react';
import { X, Check, Lock, ZoomIn, ZoomOut, RotateCcw, Shield } from 'lucide-react';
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
  const [zoom, setZoom] = useState(0.86);
  const [pan, setPan] = useState({ x: 16, y: 12 });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const suppressClickRef = useRef(false);

  const selected = TECH_MAP[selectedId] ?? TECH_TREE[0];
  const check = selected ? canUnlockTech(sim.state, selected.id) : { ok: false };
  const unlocked = selected ? hud.unlockedTechs.includes(selected.id) : false;

  const visibleNodes = TECH_TREE.filter((n) => {
    if (n.branch !== 'doctrine') return true;
    if (hud.doctrine !== 'none') return n.doctrine === hud.doctrine;
    return n.doctrine === 'heavy_industry';
  });

  const nodePos = (n: TechNodeDef) => ({
    cx: 95 + n.x * (CANVAS_W - 190),
    cy: 64 + n.y * (CANVAS_H - 120),
  });

  const clampPan = (x: number, y: number, z: number) => {
    const vw = viewportRef.current?.clientWidth ?? 380;
    const vh = viewportRef.current?.clientHeight ?? 480;
    const minX = Math.min(24, vw - CANVAS_W * z - 24);
    const minY = Math.min(24, vh - CANVAS_H * z - 24);
    return {
      x: Math.max(minX, Math.min(40, x)),
      y: Math.max(minY, Math.min(40, y)),
    };
  };

  const focusBranch = (branch: TechNodeDef['branch']) => {
    const first = visibleNodes.find((t) => t.branch === branch);
    if (!first) return;
    setBranchTab(branch);
    setSelectedId(first.id);
    const { cy } = nodePos(first);
    const vh = viewportRef.current?.clientHeight ?? 480;
    setPan(clampPan(16, vh * 0.5 - cy * zoom, zoom));
  };

  // Tactile fiable : fonctionne même en posant le doigt DIRECTEMENT sur un nœud (<button>) !
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false };
      pinchStartRef.current = null;
      suppressClickRef.current = false;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom };
      dragStartRef.current = null;
      suppressClickRef.current = true;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartRef.current.dist > 10) {
        const nextZ = Math.max(0.42, Math.min(1.45, pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)));
        setZoom(nextZ);
        setPan((p) => clampPan(p.x, p.y, nextZ));
      }
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 8) {
        dragStartRef.current.moved = true;
        suppressClickRef.current = true;
      }
      if (dragStartRef.current.moved) {
        setPan(clampPan(dragStartRef.current.px + dx, dragStartRef.current.py + dy, zoom));
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore if already released
    }
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      pinchStartRef.current = null;
      // Réinitialiser suppressClick au tick suivant pour permettre le onClick courant d'être filtré
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 30);
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    const nextZ = Math.max(0.42, Math.min(1.45, zoom * factor));
    setZoom(nextZ);
    setPan((p) => clampPan(p.x, p.y, nextZ));
  };

  const isLockedDoctrineNode = selected?.branch === 'doctrine' && hud.doctrine === 'none';

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C] flex flex-col safe-top safe-bottom">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-cyan-500/20 bg-[#080d16] shrink-0">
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
            onClick={() => {
              const nz = Math.max(0.42, Number((zoom - 0.14).toFixed(2)));
              setZoom(nz);
              setPan((p) => clampPan(p.x, p.y, nz));
            }}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Dézoomer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const nz = Math.min(1.45, Number((zoom + 0.14).toFixed(2)));
              setZoom(nz);
              setPan((p) => clampPan(p.x, p.y, nz));
            }}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Zoomer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(0.86); setPan({ x: 16, y: 12 }); }}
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

      {/* Canevas interactif tactile pan + pinch-zoom (fonctionne aussi en posant le doigt sur un nœud) */}
      <div
        ref={viewportRef}
        className="flex-1 min-h-0 relative overflow-hidden cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_25%_20%,rgba(14,116,144,0.12),transparent_48%)]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        style={{ touchAction: 'none' }}
      >
        <div
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="relative select-none will-change-transform"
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
                  if (suppressClickRef.current) return;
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
        <div className="px-4 py-2.5 border-t border-cyan-500/20 hud-bar-crisp mx-2 rounded-2xl mb-1.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100 truncate">
                  {isLockedDoctrineNode ? 'Branche de Doctrine (Ère 2+)' : selected.name}
                </span>
                {selected.isKeystone && !isLockedDoctrineNode && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300">
                    KEYSTONE
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {isLockedDoctrineNode
                  ? 'Ratifiez une Doctrine planétaire à l’Ère 2 pour débloquer ses 3 nœuds exclusifs.'
                  : selected.effectSummary}
              </div>
              {!isLockedDoctrineNode && (
                <div className="text-[10px] font-mono tabular-nums mt-0.5 flex flex-wrap gap-3">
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
              )}
            </div>
            {isLockedDoctrineNode ? (
              <button
                type="button"
                onClick={() => openModal('doctrine')}
                className="shrink-0 px-3 py-2.5 rounded-xl bg-purple-500/25 border border-purple-400/50 text-purple-200 font-bold text-xs flex items-center gap-1"
              >
                <Shield className="w-3.5 h-3.5" />
                Doctrine
              </button>
            ) : (
              <button
                type="button"
                disabled={unlocked || !check.ok}
                onClick={() => unlockTech(selected.id)}
                className="shrink-0 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-35 disabled:bg-slate-700 disabled:text-slate-300"
              >
                {unlocked ? 'Acquis' : 'Rechercher'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Onglets rapides par branche */}
      <div className="px-2 pb-2 flex gap-1 overflow-x-auto no-scrollbar shrink-0">
        {BRANCHES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => focusBranch(b.id)}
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
