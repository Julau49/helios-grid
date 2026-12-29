import { useState } from 'react';
import { X, Zap, Flame, Wrench, ArrowUpCircle, Trash2, Power, Crosshair } from 'lucide-react';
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
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[10px]">
              {(() => {
                const upCost = getUpgradeCost(def, building.level);
                return (
                  <button
                    type="button"
                    disabled={!upCost}
                    onClick={() => upgrade(tile.id)}
                    className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 disabled:opacity-35"
                  >
                    <ArrowUpCircle className="w-4 h-4 mb-0.5" />
                    <span>{upCost ? `${upCost.credits}₡` : 'MAX'}</span>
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
                    className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 disabled:opacity-35"
                  >
                    <Wrench className="w-4 h-4 mb-0.5" />
                    <span>{building.integrity >= 99 ? 'OK' : `${rep.credits}₡`}</span>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => toggleBuilding(tile.id)}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border ${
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
                onClick={() => demolish(tile.id)}
                className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200"
              >
                <Trash2 className="w-4 h-4 mb-0.5" />
                <span>Retirer</span>
              </button>
            </div>
          </div>
        ) : (
          /* Carrousel de construction avec prévisualisation exacte du delta */
          <div className="space-y-2">
            <div className="flex gap-1">
              {(['energy', 'industry', 'support'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`flex-1 py-1 rounded-lg text-[11px] font-medium transition ${
                    cat === c ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' : 'bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {c === 'energy' ? 'Énergie' : c === 'industry' ? 'Industrie' : 'Support'}
                </button>
              ))}
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 snap-x">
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
                    className={`snap-start shrink-0 w-44 text-left rounded-xl p-2 border transition ${
                      check.ok
                        ? 'bg-slate-900/80 border-cyan-400/30 hover:border-cyan-300'
                        : 'bg-slate-950/60 border-slate-800 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-100 truncate">{b.shortName}</span>
                      <span className="text-[10px] font-mono text-amber-300">{cost.credits}₡</span>
                    </div>

                    {/* Prévisualisation exacte avant clic */}
                    <div className="flex items-center gap-2 mt-1 text-[10px] font-mono">
                      <span className={preview.mw >= 0 ? 'text-cyan-300' : 'text-slate-300'}>
                        {preview.mw >= 0 ? `+${preview.mw}` : preview.mw}MW
                      </span>
                      <span className={preview.heat <= 0 ? 'text-sky-300' : 'text-orange-300'}>
                        {preview.heat > 0 ? `+${preview.heat}` : preview.heat}°K
                      </span>
                    </div>
                    <div className="text-[10px] text-emerald-300/90 truncate mt-0.5">{preview.prodText}</div>

                    {/* Coûts ressources */}
                    <div className="flex flex-wrap gap-1 mt-1 text-[9px] font-mono text-slate-400">
                      {Object.entries(cost.resources).map(([res, amt]) => (
                        <span key={res} className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-slate-300' : 'text-rose-400'}>
                          {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                        </span>
                      ))}
                    </div>

                    {!unlocked && (
                      <div className="text-[9px] text-rose-300 mt-1">🔒 Tech requise</div>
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
