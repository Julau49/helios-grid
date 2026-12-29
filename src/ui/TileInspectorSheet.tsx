import { useEffect, useRef, useState } from 'react';
import { X, Zap, Flame, Wrench, ArrowUpCircle, Trash2, Power, Crosshair, Factory, Shield, Lock } from 'lucide-react';
import { BIOME_LABELS, BUILDING_MAP, BUILDINGS, ECONOMY_CONFIG } from '../engine/data_registry';
import { getBuildingCost, getRepairCost, getUpgradeCost, isBuildingUnlocked } from '../engine/tech_engine';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';

export function TileInspectorSheet() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const selectedTileId = useGameStore((s) => s.selectedTileId);
  const selectTile = useGameStore((s) => s.selectTile);
  const build = useGameStore((s) => s.build);
  const upgrade = useGameStore((s) => s.upgrade);
  const repair = useGameStore((s) => s.repair);
  const demolish = useGameStore((s) => s.demolish);
  const toggleBuilding = useGameStore((s) => s.toggleBuilding);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);

  const [cat, setCat] = useState<'energy' | 'industry' | 'support'>('energy');
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  // Remettre systématiquement le défilement horizontal à gauche et annuler la confirmation démolition
  useEffect(() => {
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
    setConfirmDemolish(false);
  }, [cat, selectedTileId]);

  if (selectedTileId === null || !hud.selectedTile) return null;

  const tile = hud.selectedTile;
  const biome = BIOME_LABELS[tile.biome];
  const building = hud.selectedBuilding;
  const def = building ? BUILDING_MAP[building.typeId] : null;

  const buildable = BUILDINGS.filter((b) => b.category === cat);

  return (
    <div className="fixed bottom-16 left-0 right-0 z-25 safe-left safe-right px-2 pointer-events-none">
      <div className="max-w-lg mx-auto pointer-events-auto glass-tactical rounded-2xl p-3 max-h-[42vh] overflow-y-auto no-scrollbar">
        {/* En-tête tuile */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: biome.color }} />
              <h3 className="text-sm font-semibold text-slate-100">{biome.name}</h3>
              <span className="text-[10px] font-mono text-slate-400">#{tile.id}</span>
            </div>
            <p className="text-[10px] text-cyan-300/90 mt-0.5">{biome.bonus}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => focusAlertTile(tile.id)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
              aria-label="Centrer la caméra"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => selectTile(null)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Vue Bâtiment existant */}
        {building && def ? (
          <div className="space-y-2.5">
            <div className="bg-slate-900/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-100">{def.name}</span>
                  <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                    Niv. {building.level}/3
                  </span>
                </div>
                <span className={`text-[10px] font-mono ${building.integrity < 50 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  Intégrité {Math.round(building.integrity)}%
                </span>
              </div>
              <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-300 font-mono">
                <span className="flex items-center gap-1">
                  <Zap className="w-3 h-3 text-cyan-300" />
                  Eff. {Math.round(building.lastEfficiency * 100)}%
                </span>
                <span className="flex items-center gap-1">
                  <Flame className={`w-3 h-3 ${building.localHeat > 80 ? 'text-rose-400' : 'text-amber-300'}`} />
                  {Math.round(building.localHeat)} °K
                </span>
              </div>
              {(() => {
                const diag = sim.diagnoseBuilding(tile.id);
                if (diag.status === 'ok') return null;
                return (
                  <div
                    className={`mt-2 px-2 py-1 rounded-lg text-[10px] font-medium border ${
                      diag.status === 'err'
                        ? 'bg-rose-950/70 border-rose-500/45 text-rose-200'
                        : 'bg-amber-950/70 border-amber-400/40 text-amber-200'
                    }`}
                  >
                    {diag.message}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[10px]">
              {(() => {
                const upCost = getUpgradeCost(def, building.level);
                const curLvl = building.level;
                const nextBonus =
                  upCost && (curLvl === 1 || curLvl === 2)
                    ? Math.round((def.levelOutputMult[curLvl] / def.levelOutputMult[curLvl - 1] - 1) * 100)
                    : 0;
                const upResText = upCost
                  ? Object.entries(upCost.resources)
                      .map(([r, a]) => `${a}${ECONOMY_CONFIG.resources[r as ResourceId].symbol}`)
                      .join(' ')
                  : '';
                return (
                  <button
                    type="button"
                    disabled={!upCost}
                    onClick={() => upgrade(tile.id)}
                    className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 disabled:opacity-35 leading-tight"
                    title={upCost ? `Coût : ${upCost.credits}₡ ${upResText} (+${nextBonus}% rendement)` : 'Niveau max'}
                  >
                    <ArrowUpCircle className="w-4 h-4 mb-0.5" />
                    <span className="tabular-nums font-bold">{upCost ? `${upCost.credits}₡` : 'MAX'}</span>
                    {upCost && (
                      <span className="text-[8px] text-cyan-300/80 truncate max-w-full">
                        +{nextBonus}% · {upResText}
                      </span>
                    )}
                  </button>
                );
              })()}

              {(() => {
                const rep = getRepairCost(sim.state, building.integrity);
                return (
                  <button
                    type="button"
                    disabled={building.integrity >= 99}
                    onClick={() => repair(tile.id)}
                    className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 disabled:opacity-35"
                  >
                    <Wrench className="w-4 h-4 mb-0.5" />
                    <span className="tabular-nums">{building.integrity >= 99 ? 'OK' : `${rep.credits}₡`}</span>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => toggleBuilding(tile.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border ${
                  building.enabled
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                <Power className="w-4 h-4 mb-0.5" />
                <span>{building.enabled ? 'Actif' : 'Veille'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!confirmDemolish) {
                    setConfirmDemolish(true);
                    return;
                  }
                  setConfirmDemolish(false);
                  demolish(tile.id);
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border transition ${
                  confirmDemolish
                    ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                }`}
              >
                <Trash2 className="w-4 h-4 mb-0.5" />
                <span>{confirmDemolish ? 'Confirmer' : 'Retirer'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Carrousel de construction avec prévisualisation exacte du delta */
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1">
              {(['energy', 'industry', 'support'] as const).map((c) => {
                const Icon = c === 'energy' ? Zap : c === 'industry' ? Factory : Shield;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCat(c)}
                    className={`py-1.5 rounded-xl text-[11px] font-semibold transition flex items-center justify-center gap-1 border ${
                      cat === c
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{c === 'energy' ? 'Énergie' : c === 'industry' ? 'Industrie' : 'Support'}</span>
                  </button>
                );
              })}
            </div>

            <div
              key={cat}
              ref={carouselRef}
              className="flex gap-2 overflow-x-auto no-scrollbar pb-1 snap-x scroll-smooth"
            >
              {buildable.map((b) => {
                const unlocked = isBuildingUnlocked(sim.state, b.id);
                const check = sim.canBuildOnTile(tile.id, b.id);
                const cost = getBuildingCost(sim.state, b);
                const preview = sim.getPreviewDelta(tile.id, b.id);

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => build(tile.id, b.id)}
                    className={`snap-start shrink-0 w-44 text-left rounded-xl p-2.5 border transition active:scale-[0.98] ${
                      check.ok
                        ? 'bg-gradient-to-b from-slate-800/90 to-slate-900/95 border-cyan-400/35 hover:border-cyan-300 shadow-md'
                        : 'bg-slate-950/75 border-slate-800/80 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-100 truncate">{b.shortName}</span>
                      <span className={`text-[10px] font-mono tabular-nums font-bold ${hud.credits >= cost.credits ? 'text-amber-300' : 'text-rose-400'}`}>
                        {cost.credits}₡
                      </span>
                    </div>

                    {/* Prévisualisation exacte avant clic */}
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] font-mono tabular-nums">
                      <span className={preview.mw >= 0 ? 'text-cyan-300' : 'text-slate-300'}>
                        {preview.mw >= 0 ? `+${preview.mw}` : preview.mw}MW
                      </span>
                      <span className={preview.heat <= 0 ? 'text-sky-300' : 'text-orange-300'}>
                        {preview.heat > 0 ? `+${preview.heat}` : preview.heat}°K
                      </span>
                    </div>
                    <div className="text-[10px] text-emerald-300/95 truncate mt-0.5">{preview.prodText}</div>

                    {/* Coûts ressources */}
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[9px] font-mono tabular-nums text-slate-400">
                      {Object.entries(cost.resources).map(([res, amt]) => (
                        <span key={res} className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-slate-200' : 'text-rose-400'}>
                          {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                        </span>
                      ))}
                    </div>

                    {!unlocked && (
                      <div className="text-[9px] text-rose-300 mt-1 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Tech requise
                      </div>
                    )}
                    {unlocked && !check.ok && check.reason && (
                      <div className="text-[9px] text-amber-300 mt-1 truncate">{check.reason}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
