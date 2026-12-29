import { useEffect, useRef, useState } from 'react';
import { TECH_MAP, TECH_TREE } from '../engine/data_registry';
import { canUnlockTech } from '../engine/tech_engine';
import type { TechNodeDef } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import { CheckIcon, CloseIcon, LockIcon, ResetIcon, ShieldIcon, ZoomInIcon, ZoomOutIcon } from './Icons';

const BRANCHES: Array<{ id: TechNodeDef['branch']; label: string; color: string }> = [
  { id: 'energy', label: 'Énergie', color: '#F2A65A' },
  { id: 'industry', label: 'Industrie', color: '#34D399' },
  { id: 'thermal', label: 'Thermo', color: '#FF6B3D' },
  { id: 'logistics', label: 'Logistique', color: '#EAE4D3' },
  { id: 'economy', label: 'Économie', color: '#E5B567' },
  { id: 'doctrine', label: 'Doctrine', color: '#2CE6FF' },
];

const BRANCH_COLOR: Record<TechNodeDef['branch'], string> = {
  energy: '#F2A65A',
  industry: '#34D399',
  thermal: '#FF6B3D',
  logistics: '#EAE4D3',
  economy: '#E5B567',
  doctrine: '#2CE6FF',
};

const CANVAS_W = 1480;
const CANVAS_H = 760;

export function TechTreeModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const unlockTech = useGameStore((s) => s.unlockTech);
  const focusTechId = useGameStore((s) => s.focusTechId);
  const clearFocusTechId = useGameStore((s) => s.clearFocusTechId);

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

  // Tactile fiable : fonctionne même en posant le doigt DIRECTEMENT sur un nœud (<button>)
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

  // Centrer automatiquement la carte sur le nœud requis quand on arrive depuis "VOIR LA TECH"
  useEffect(() => {
    if (!focusTechId) return;
    const target = TECH_MAP[focusTechId];
    if (target) {
      setSelectedId(target.id);
      setBranchTab(target.branch);
      const { cx, cy } = nodePos(target);
      const vw = viewportRef.current?.clientWidth ?? 380;
      const vh = viewportRef.current?.clientHeight ?? 480;
      setPan(clampPan(vw * 0.5 - cx * zoom, vh * 0.5 - cy * zoom, zoom));
    }
    clearFocusTechId();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTechId]);

  return (
    <div className="fixed inset-0 z-40 bg-[#090C10] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#F2A65A]/22 bg-[#10161E] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
            Bureau d’Études // {hud.unlockedTechs.length}/54 Validés
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#EAE4D3]">
            Arbre Technologique
          </h2>
          <p className="text-[10.5px] font-telemetry text-[#8C96A4]">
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
            className="w-8 h-8 aero-btn bg-[#090C10] border border-[#EAE4D3]/20 flex items-center justify-center text-[#EAE4D3]"
            aria-label="Dézoomer"
          >
            <ZoomOutIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const nz = Math.min(1.45, Number((zoom + 0.14).toFixed(2)));
              setZoom(nz);
              setPan((p) => clampPan(p.x, p.y, nz));
            }}
            className="w-8 h-8 aero-btn bg-[#090C10] border border-[#EAE4D3]/20 flex items-center justify-center text-[#EAE4D3]"
            aria-label="Zoomer"
          >
            <ZoomInIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(0.86); setPan({ x: 16, y: 12 }); }}
            className="w-8 h-8 aero-btn bg-[#090C10] border border-[#EAE4D3]/20 flex items-center justify-center text-[#EAE4D3]"
            aria-label="Recentrer"
          >
            <ResetIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="w-8 h-8 aero-btn bg-[#090C10] border border-[#F2A65A]/45 flex items-center justify-center text-[#EAE4D3]"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="flex-1 min-h-0 relative overflow-hidden cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_25%_20%,rgba(242,166,90,0.06),transparent_50%)]"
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
                  ? '#34D399'
                  : srcUnlocked
                    ? BRANCH_COLOR[n.branch]
                    : 'rgba(140,150,164,0.34)';
                return (
                  <path
                    key={`${pid}->${n.id}`}
                    d={`M ${src.cx} ${src.cy} C ${midX} ${src.cy}, ${midX} ${dst.cy}, ${dst.cx} ${dst.cy}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={dstUnlocked ? 2.4 : cross ? 2 : 1.5}
                    strokeDasharray={cross && !dstUnlocked ? '6 4' : undefined}
                    opacity={dstUnlocked ? 0.95 : srcUnlocked ? 0.85 : 0.45}
                  />
                );
              });
            })}
          </svg>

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
                  borderColor: isSel ? '#F2A65A' : isUnlocked ? '#34D399' : canBuy ? '#E5B567' : undefined,
                }}
                className={`absolute w-[128px] min-h-[56px] aero-btn border px-2 py-1 text-left transition flex flex-col justify-between ${
                  isSel
                    ? 'bg-[#231B12] shadow-[0_0_16px_rgba(242,166,90,0.35)]'
                    : isUnlocked
                      ? 'bg-[#0E241C]'
                      : canBuy
                        ? 'bg-[#171E28]'
                        : 'bg-[#0D1218] border-[#EAE4D3]/15'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[9px] font-telemetry font-bold"
                    style={{ color: BRANCH_COLOR[n.branch] }}
                  >
                    #{String(n.num).padStart(2, '0')} {n.isKeystone ? '// K' : ''}
                  </span>
                  {isUnlocked ? (
                    <CheckIcon className="w-3 h-3 text-[#34D399]" />
                  ) : lockedDoc ? (
                    <LockIcon className="w-3 h-3 text-[#8C96A4]" />
                  ) : null}
                </div>
                <div className="text-[10px] leading-tight font-semibold text-[#EAE4D3]">
                  {lockedDoc ? 'Nœud de Doctrine' : n.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="px-4 py-2.5 hud-bar-crisp mx-2 mb-1.5 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wide text-[#EAE4D3]">
                  {isLockedDoctrineNode ? 'Branche de Doctrine (Ère 2+)' : selected.name}
                </span>
                {selected.isKeystone && !isLockedDoctrineNode && (
                  <span className="text-[9px] font-telemetry font-bold px-1.5 py-0.5 bg-[#F2A65A]/20 text-[#F2A65A]">
                    KEYSTONE
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#EAE4D3]/80 leading-snug mt-0.5">
                {isLockedDoctrineNode
                  ? 'Ratifiez une Doctrine planétaire à l’Ère 2 pour ouvrir ces 3 nœuds.'
                  : selected.effectSummary}
              </div>
              {!isLockedDoctrineNode && (
                <div className="text-[10px] font-telemetry mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span className={hud.science >= selected.costScience ? 'text-[#EAE4D3]' : 'text-[#FF3B30]'}>
                    {selected.costScience} Ω
                  </span>
                  <span className={hud.credits >= selected.costCredits ? 'text-[#F2A65A]' : 'text-[#FF3B30]'}>
                    {selected.costCredits.toLocaleString('fr-FR')} ₡
                  </span>
                  {!unlocked && !check.ok && check.reason && (
                    <span className="text-[#F2A65A] leading-snug">{check.reason}</span>
                  )}
                </div>
              )}
            </div>
            {isLockedDoctrineNode ? (
              <button
                type="button"
                onClick={() => openModal('doctrine')}
                className="shrink-0 px-3 py-2.5 aero-btn bg-[#2CE6FF]/15 border border-[#2CE6FF]/50 text-[#2CE6FF] font-telemetry uppercase font-bold text-[10.5px] flex items-center gap-1"
              >
                <ShieldIcon className="w-3.5 h-3.5" />
                Doctrine
              </button>
            ) : (
              <button
                type="button"
                disabled={unlocked || !check.ok}
                onClick={() => unlockTech(selected.id)}
                className="shrink-0 px-4 py-2.5 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase font-bold text-[10.5px] disabled:opacity-30 disabled:bg-[#1E2632] disabled:text-[#8C96A4]"
              >
                {unlocked ? 'Acquis' : 'Rechercher'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="px-2 pb-2 flex gap-1 overflow-x-auto no-scrollbar shrink-0">
        {BRANCHES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => focusBranch(b.id)}
            className={`shrink-0 px-3 py-1.5 aero-btn text-[10px] font-telemetry uppercase tracking-wider border transition ${
              branchTab === b.id
                ? 'bg-[#171E28] text-[#EAE4D3] border-[#F2A65A]/55'
                : 'bg-[#090C10] text-[#8C96A4] border-[#EAE4D3]/12'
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
