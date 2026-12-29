import { useEffect, useRef, useState } from 'react';
import { ANOMALY_MAP, getAnomalyByTile } from '../engine/anomaly_engine';
import { BIOME_LABELS, BUILDING_MAP, BUILDINGS, ECONOMY_CONFIG } from '../engine/data_registry';
import { getBuildingCost, getRepairCost, getUpgradeCost, isBuildingUnlocked } from '../engine/tech_engine';
import { getRegionNameForTile } from '../engine/toponymy';
import type { ResourceId } from '../engine/types';
import { useGameStore } from '../store/useGameStore';
import {
  BoltIcon,
  ChainIcon,
  CloseIcon,
  CrosshairIcon,
  HeatIcon,
  IndustryIcon,
  LockIcon,
  PowerIcon,
  ShieldIcon,
  TrashIcon,
  UpgradeIcon,
  WrenchIcon,
} from './Icons';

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
  const chainBuildMode = useGameStore((s) => s.chainBuildMode);
  const lastBuiltTypeId = useGameStore((s) => s.lastBuiltTypeId);
  const toggleChainBuild = useGameStore((s) => s.toggleChainBuild);
  const openAnomaly = useGameStore((s) => s.openAnomaly);

  const [cat, setCat] = useState<'energy' | 'industry' | 'support'>('energy');
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (carouselRef.current) carouselRef.current.scrollLeft = 0;
    setConfirmDemolish(false);
  }, [cat, selectedTileId]);

  if (selectedTileId === null || !hud.selectedTile) return null;

  const tile = hud.selectedTile;
  const biome = BIOME_LABELS[tile.biome];
  const regionName = getRegionNameForTile(sim.tiles, tile.id, sim.state.seed);
  const building = hud.selectedBuilding;
  const def = building ? BUILDING_MAP[building.typeId] : null;
  const isHQTile = sim.state.hqTileId !== undefined && tile.id === sim.state.hqTileId;
  const tileAnomaly = getAnomalyByTile(sim.state, tile.id);
  const buildable = BUILDINGS.filter((b) => b.category === cat);

  return (
    <div className="w-full max-w-lg mx-auto pointer-events-auto glass-tactical p-3 max-h-[46vh] overflow-y-auto no-scrollbar">
      {/* En-tête secteur : nom complet sans coupure + actions compactes */}
      <div className="flex items-start justify-between gap-2 mb-2 pb-1.5 border-b border-[#EAE4D3]/10">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start gap-1.5">
            <span className="w-2.5 h-2.5 shrink-0 mt-0.5" style={{ backgroundColor: biome.color }} />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#EAE4D3] leading-tight">
              {regionName}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-4">
            <span className="text-[9.5px] font-telemetry font-bold uppercase text-[#F2A65A]">
              {biome.name}
            </span>
            <span className="text-[9.5px] font-telemetry text-[#8C96A4] leading-snug">
              {biome.bonus}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => focusAlertTile(tile.id)}
            className="w-7 h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/75 hover:bg-white/5"
            aria-label="Centrer la caméra"
          >
            <CrosshairIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectTile(null)}
            className="w-7 h-7 aero-btn flex items-center justify-center text-[#EAE4D3]/75 hover:bg-white/5"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Anomalie détectée sur cette tuile */}
      {tileAnomaly && (
        <button
          type="button"
          onClick={() => openAnomaly(tileAnomaly.id)}
          className="w-full mb-2 aero-card p-2.5 border-[#5BF0FF]/55 flex items-center justify-between gap-2 text-left"
        >
          <div className="min-w-0">
            <div className="text-[9.5px] font-telemetry uppercase text-[#5BF0FF]">
              Anomalie // {ANOMALY_MAP[tileAnomaly.id]?.code}
            </div>
            <div className="text-xs font-bold text-[#EAE4D3]">
              {ANOMALY_MAP[tileAnomaly.id]?.title}
            </div>
          </div>
          <span className="text-[10px] font-telemetry uppercase text-[#5BF0FF] shrink-0">
            {tileAnomaly.status === 'scanning'
              ? 'Scan...'
              : tileAnomaly.status === 'awaiting_choice'
                ? 'Rapport prêt'
                : tileAnomaly.status === 'resolved'
                  ? 'Archive'
                  : 'Explorer'}
          </span>
        </button>
      )}

      {/* Noyau Q.G. */}
      {isHQTile && !building ? (
        <div className="aero-card aero-card-amber p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="led-dot led-amber" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#EAE4D3]">
                Noyau de Commandement (Q.G.)
              </span>
            </div>
            <span className="text-[9.5px] font-telemetry px-1.5 py-0.5 bg-[#34D399]/15 border border-[#34D399]/45 text-[#34D399] shrink-0">
              INDESTRUCTIBLE
            </span>
          </div>
          <p className="text-[11px] text-[#EAE4D3]/78 leading-relaxed">
            Ancre énergétique de la colonie. Raccordez vos structures sur les hexagones voisins pour étendre la grille.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] font-telemetry text-[#2CE6FF]">
            <span>+15 MW SECOURS</span>
            <span className="text-[#F2A65A]">
              ACC {Math.round(sim.state.hqStoredMWh ?? 7)}/10 MWh
            </span>
          </div>
        </div>
      ) : building && def ? (
        <div className="space-y-2">
          <div className="aero-card aero-card-amber p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold uppercase tracking-wide text-[#EAE4D3] leading-tight">
                  {def.name}
                </span>
                <span className="text-[9.5px] font-telemetry px-1.5 py-0.5 bg-[#F2A65A]/15 border border-[#F2A65A]/45 text-[#F2A65A] shrink-0">
                  NV.{building.level}
                </span>
              </div>
              <span
                className={`text-[10px] font-telemetry shrink-0 flex items-center gap-1 ${
                  building.integrity < 50 ? 'text-[#FF3B30]' : 'text-[#34D399]'
                }`}
              >
                <i className={`led-dot ${building.integrity < 50 ? 'led-alarm' : 'led-ok'}`} />
                {Math.round(building.integrity)}%
              </span>
            </div>

            <div className="flex items-center gap-4 mt-1.5 text-[10.5px] font-telemetry text-[#EAE4D3]/85">
              <span className="flex items-center gap-1">
                <BoltIcon className="w-3 h-3 text-[#2CE6FF]" />
                RDT {Math.round(building.lastEfficiency * 100)}%
              </span>
              <span className="flex items-center gap-1">
                <HeatIcon className={`w-3 h-3 ${building.localHeat > 80 ? 'text-[#FF3B30]' : 'text-[#F2A65A]'}`} />
                {Math.round(building.localHeat)} °K
              </span>
            </div>

            {(() => {
              const diag = sim.diagnoseBuilding(tile.id);
              if (diag.status === 'ok') return null;
              return (
                <div
                  className={`mt-2 px-2 py-1 text-[10px] font-telemetry border-l-2 ${
                    diag.status === 'err'
                      ? 'bg-[#FF3B30]/12 border-[#FF3B30] text-[#FFD1CE]'
                      : 'bg-[#F2A65A]/12 border-[#F2A65A] text-[#FBE0BC]'
                  }`}
                >
                  {diag.message}
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-[9.5px] font-telemetry uppercase">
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
                  className="aero-btn flex flex-col items-center justify-center py-1.5 px-1 bg-[#F2A65A]/14 border border-[#F2A65A]/45 text-[#F2A65A] disabled:opacity-30 leading-tight"
                >
                  <UpgradeIcon className="w-3.5 h-3.5 mb-0.5" />
                  <span className="font-bold">{upCost ? `${upCost.credits}₡` : 'MAX'}</span>
                  {upCost && (
                    <span className="text-[8px] text-[#EAE4D3]/75 text-center leading-tight">
                      +{nextBonus}% {upResText}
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
                  className="aero-btn flex flex-col items-center justify-center py-1.5 px-1 bg-[#34D399]/12 border border-[#34D399]/40 text-[#34D399] disabled:opacity-30"
                >
                  <WrenchIcon className="w-3.5 h-3.5 mb-0.5" />
                  <span>{building.integrity >= 99 ? 'NOM.' : `${rep.credits}₡`}</span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => toggleBuilding(tile.id)}
              className={`aero-btn flex flex-col items-center justify-center py-1.5 px-1 border ${
                building.enabled
                  ? 'bg-[#2CE6FF]/12 border-[#2CE6FF]/40 text-[#2CE6FF]'
                  : 'bg-[#10161E] border-[#EAE4D3]/20 text-[#8C96A4]'
              }`}
            >
              <PowerIcon className="w-3.5 h-3.5 mb-0.5" />
              <span>{building.enabled ? 'ACTIF' : 'VEILLE'}</span>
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
              className={`aero-btn flex flex-col items-center justify-center py-1.5 px-1 border transition ${
                confirmDemolish
                  ? 'bg-[#FF3B30] text-[#090C10] border-[#FF3B30] font-bold animate-pulse'
                  : 'bg-[#FF3B30]/12 border-[#FF3B30]/40 text-[#FF3B30]'
              }`}
            >
              <TrashIcon className="w-3.5 h-3.5 mb-0.5" />
              <span>{confirmDemolish ? 'VALIDER' : 'RASER'}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Carrousel de déploiement + raccourci rapide dernier bâtiment */
        <div className="space-y-2">
          {lastBuiltTypeId && BUILDING_MAP[lastBuiltTypeId] && (
            <div className="flex items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => build(tile.id, lastBuiltTypeId)}
                className="flex-1 min-w-0 aero-btn py-1.5 px-2.5 bg-[#F2A65A]/14 border border-[#F2A65A]/45 text-[10px] font-telemetry uppercase flex items-center justify-between gap-2 text-[#EAE4D3]"
              >
                <span className="leading-tight text-left">
                  Raccourci : <strong className="text-[#F2A65A]">{BUILDING_MAP[lastBuiltTypeId].shortName}</strong>
                </span>
                <span className="text-[#F2A65A] shrink-0">
                  {getBuildingCost(sim.state, BUILDING_MAP[lastBuiltTypeId]).credits}₡
                </span>
              </button>
              <button
                type="button"
                onClick={toggleChainBuild}
                className={`shrink-0 px-2.5 aero-btn flex items-center gap-1 text-[9.5px] font-telemetry uppercase border transition ${
                  chainBuildMode
                    ? 'bg-[#F2A65A]/22 border-[#F2A65A] text-[#F2A65A]'
                    : 'bg-[#10161E] border-[#EAE4D3]/15 text-[#8C96A4]'
                }`}
                aria-label="Mode construction en chaîne"
                title="Poser le dernier bâtiment en 1 tap sur chaque tuile libre"
              >
                <ChainIcon className="w-3 h-3" />
                <span>Chaîne</span>
              </button>
            </div>
          )}
          <div className="grid grid-cols-3 gap-1">
            {(['energy', 'industry', 'support'] as const).map((c) => {
              const Icon = c === 'energy' ? BoltIcon : c === 'industry' ? IndustryIcon : ShieldIcon;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`aero-btn py-1.5 text-[10px] font-telemetry uppercase tracking-wider transition flex items-center justify-center gap-1 border ${
                    cat === c
                      ? 'bg-[#F2A65A]/18 text-[#F2A65A] border-[#F2A65A]/55'
                      : 'bg-[#10161E] text-[#8C96A4] border-[#EAE4D3]/10 hover:text-[#EAE4D3]'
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
                  className={`snap-start shrink-0 w-[184px] text-left aero-card p-2.5 transition active:scale-[0.98] ${
                    check.ok ? 'aero-card-amber hover:border-[#F2A65A]' : 'opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#EAE4D3] leading-tight">
                      {b.shortName}
                    </span>
                    <span
                      className={`text-[10px] font-telemetry font-bold shrink-0 ${
                        hud.credits >= cost.credits ? 'text-[#F2A65A]' : 'text-[#FF3B30]'
                      }`}
                    >
                      {cost.credits}₡
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5 text-[10px] font-telemetry">
                    <span className={preview.mw >= 0 ? 'text-[#2CE6FF]' : 'text-[#EAE4D3]/75'}>
                      {preview.mw >= 0 ? `+${preview.mw}` : preview.mw}MW
                    </span>
                    <span className={preview.heat <= 0 ? 'text-[#9AD1E8]' : 'text-[#F2A65A]'}>
                      {preview.heat > 0 ? `+${preview.heat}` : preview.heat}°K
                    </span>
                  </div>
                  <div className="text-[9.5px] font-telemetry text-[#34D399] leading-tight mt-0.5">{preview.prodText}</div>

                  <div className="flex flex-wrap gap-1.5 mt-1.5 text-[9px] font-telemetry text-[#8C96A4]">
                    {Object.entries(cost.resources).map(([res, amt]) => (
                      <span
                        key={res}
                        className={hud.resources[res as ResourceId] >= (amt ?? 0) ? 'text-[#EAE4D3]/85' : 'text-[#FF3B30]'}
                      >
                        {amt} {ECONOMY_CONFIG.resources[res as ResourceId].symbol}
                      </span>
                    ))}
                  </div>

                  {!unlocked && (
                    <div className="text-[9px] font-telemetry text-[#FF3B30] mt-1 flex items-center gap-1 uppercase">
                      <LockIcon className="w-2.5 h-2.5" /> Tech requise
                    </div>
                  )}
                  {unlocked && !check.ok && check.reason && (
                    <div className="text-[9px] font-telemetry text-[#F2A65A] mt-1 leading-tight">{check.reason}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
