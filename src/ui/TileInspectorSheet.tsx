import { useEffect, useRef, useState } from 'react';
import { ANOMALY_MAP, getAnomalyByTile } from '../engine/anomaly_engine';
import { getActiveMission } from '../engine/campaign_engine';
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

const FRIENDLY_BIOME_DESC: Record<string, string> = {
  regolith: 'Régolithe — riche en Fer',
  silicon_crater: 'Cratère — riche en Silicium',
  geothermal_rift: 'Faille Géothermique — chaleur & MW continus',
  cryo_pole: 'Calotte Polaire — Glace & ×2 froid',
  basalt_plateau: 'Plateau Basaltique — solaire & fonderies',
  stratosphere_peak: 'Pic Stratosphérique — Hélium-3 & laser',
};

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
  const [expanded, setExpanded] = useState(false);
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const activeMission = getActiveMission(sim.state);
  const missionBuildingId = activeMission?.hintContext?.buildingTypeId;
  const missionBuildingDef = missionBuildingId ? BUILDING_MAP[missionBuildingId] : undefined;

  // Pré-sélectionner l'onglet du bâtiment de mission dès l'ouverture d'une tuile vide compatible
  useEffect(() => {
    if (selectedTileId === null) return;
    if (!sim.state.buildings[selectedTileId] && missionBuildingDef) {
      setCat(missionBuildingDef.category);
    }
    setConfirmDemolish(false);
    setExpanded(false);
  }, [selectedTileId, missionBuildingDef, sim.state.buildings]);

  useEffect(() => {
    if (carouselRef.current) carouselRef.current.scrollLeft = 0;
  }, [cat, selectedTileId]);

  if (selectedTileId === null || !hud.selectedTile) return null;

  const tile = hud.selectedTile;
  const biome = BIOME_LABELS[tile.biome];
  const regionName = getRegionNameForTile(sim.tiles, tile.id, sim.state.seed);
  const building = hud.selectedBuilding;
  const def = building ? BUILDING_MAP[building.typeId] : null;
  const isHQTile = sim.state.hqTileId !== undefined && tile.id === sim.state.hqTileId;
  const tileAnomaly = getAnomalyByTile(sim.state, tile.id);

  // Prioriser le bâtiment de mission en toute première position du carrousel
  const buildable = BUILDINGS.filter((b) => b.category === cat).sort((a, b) => {
    if (a.id === missionBuildingId) return -1;
    if (b.id === missionBuildingId) return 1;
    return 0;
  });

  const missionInCatAndIncompatible =
    !building &&
    missionBuildingDef &&
    missionBuildingDef.category === cat &&
    missionBuildingDef.allowedBiomes !== 'any' &&
    !missionBuildingDef.allowedBiomes.includes(tile.biome);

  return (
    <div
      className={`w-full max-w-lg mx-auto pointer-events-auto glass-tactical px-3 pb-2.5 pt-1 overflow-y-auto no-scrollbar transition-all duration-200 ${
        expanded ? 'max-h-[52vh]' : 'max-h-[34vh]'
      } [@media(orientation:landscape)_and_(min-width:640px)]:w-[292px] [@media(orientation:landscape)_and_(min-width:640px)]:max-w-none [@media(orientation:landscape)_and_(min-width:640px)]:max-h-[calc(100dvh-130px)] lg:w-[300px] lg:max-w-none lg:max-h-[calc(100dvh-130px)]`}
    >
      {/* Poignée tactile mobile (tap pour déplier / replier la fiche) */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full py-1.5 flex items-center justify-center [@media(orientation:landscape)_and_(min-width:640px)]:hidden lg:hidden"
        aria-label={expanded ? 'Réduire la fiche' : 'Déplier la fiche'}
      >
        <span className="w-9 h-1 rounded-full bg-[#EAE4D3]/30" />
      </button>

      {/* En-tête condensé et parfaitement lisible */}
      <div className="flex items-start justify-between gap-2 mb-1.5 pb-1.5 border-b border-[#EAE4D3]/10">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start gap-1.5">
            <span className="w-2 h-2 shrink-0 mt-1" style={{ backgroundColor: biome.color }} />
            <h3 className="text-[11.5px] font-bold uppercase tracking-wide text-[#EAE4D3] leading-tight">
              {regionName}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3.5 text-[9.5px] font-telemetry">
            <span className="text-[#F2A65A] font-semibold">
              {FRIENDLY_BIOME_DESC[tile.biome] ?? biome.name}
            </span>
            <span className="text-[#8C96A4]">{biome.bonus}</span>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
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

      {tileAnomaly && (
        <button
          type="button"
          onClick={() => openAnomaly(tileAnomaly.id)}
          className="w-full mb-2 aero-card p-2 border-[#5BF0FF]/55 flex items-center justify-between gap-2 text-left"
        >
          <div className="min-w-0">
            <div className="text-[9px] font-telemetry uppercase text-[#5BF0FF]">
              Anomalie // {ANOMALY_MAP[tileAnomaly.id]?.code}
            </div>
            <div className="text-[11px] font-bold text-[#EAE4D3]">{ANOMALY_MAP[tileAnomaly.id]?.title}</div>
          </div>
          <span className="text-[9.5px] font-telemetry uppercase text-[#5BF0FF] shrink-0">
            {tileAnomaly.status === 'scanning' ? 'Scan...' : tileAnomaly.status === 'awaiting_choice' ? 'Rapport' : tileAnomaly.status === 'resolved' ? 'Archive' : 'Explorer'}
          </span>
        </button>
      )}

      {isHQTile && !building ? (
        <div className="aero-card aero-card-amber p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#EAE4D3] flex items-center gap-1.5">
              <span className="led-dot led-amber" /> Noyau Q.G.
            </span>
            <span className="text-[9px] font-telemetry px-1.5 py-0.5 bg-[#34D399]/15 border border-[#34D399]/45 text-[#34D399]">
              INDESTRUCTIBLE
            </span>
          </div>
          <p className="text-[10.5px] text-[#EAE4D3]/80 leading-snug">
            Ancre électrique (+15 MW / {Math.round(sim.state.hqStoredMWh ?? 7)}/10 MWh). Pose tes bâtiments côte à côte pour les relier.
          </p>
        </div>
      ) : building && def ? (
        <div className="space-y-2">
          <div className="aero-card aero-card-amber p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-bold uppercase text-[#EAE4D3] leading-tight">{def.name}</span>
                <span className="text-[9px] font-telemetry px-1.5 py-0.5 bg-[#F2A65A]/15 border border-[#F2A65A]/45 text-[#F2A65A]">
                  NV.{building.level}
                </span>
              </div>
              <span className={`text-[10px] font-telemetry flex items-center gap-1 ${building.integrity < 50 ? 'text-[#FF3B30]' : 'text-[#34D399]'}`}>
                <i className={`led-dot ${building.integrity < 50 ? 'led-alarm' : 'led-ok'}`} />
                {Math.round(building.integrity)}%
              </span>
            </div>
            <div className="flex items-center gap-4 mt-1 text-[10px] font-telemetry text-[#EAE4D3]/85">
              <span className="flex items-center gap-1"><BoltIcon className="w-3 h-3 text-[#2CE6FF]" /> RDT {Math.round(building.lastEfficiency * 100)}%</span>
              <span className="flex items-center gap-1"><HeatIcon className={`w-3 h-3 ${building.localHeat > 80 ? 'text-[#FF3B30]' : 'text-[#F2A65A]'}`} /> {Math.round(building.localHeat)} °K</span>
            </div>
            {(() => {
              const diag = sim.diagnoseBuilding(tile.id);
              if (diag.status === 'ok') return null;
              return (
                <div className={`mt-1.5 px-2 py-1 text-[10px] font-telemetry border-l-2 ${diag.status === 'err' ? 'bg-[#FF3B30]/12 border-[#FF3B30] text-[#FFD1CE]' : 'bg-[#F2A65A]/12 border-[#F2A65A] text-[#FBE0BC]'}`}>
                  {diag.message}
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-[9.5px] font-telemetry uppercase">
            {(() => {
              const upCost = getUpgradeCost(def, building.level);
              const curLvl = building.level;
              const nextBonus = upCost && (curLvl === 1 || curLvl === 2) ? Math.round((def.levelOutputMult[curLvl] / def.levelOutputMult[curLvl - 1] - 1) * 100) : 0;
              const upResText = upCost ? Object.entries(upCost.resources).map(([r, a]) => `${a}${ECONOMY_CONFIG.resources[r as ResourceId].symbol}`).join(' ') : '';
              return (
                <button type="button" disabled={!upCost} onClick={() => upgrade(tile.id)} className="aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 bg-[#F2A65A]/14 border border-[#F2A65A]/45 text-[#F2A65A] disabled:opacity-30 leading-tight">
                  <UpgradeIcon className="w-3.5 h-3.5 mb-0.5" />
                  <span className="font-bold">{upCost ? `${upCost.credits}₡` : 'MAX'}</span>
                  {upCost && <span className="text-[8px] text-[#EAE4D3]/75 text-center">+{nextBonus}% {upResText}</span>}
                </button>
              );
            })()}
            {(() => {
              const rep = getRepairCost(sim.state, building.integrity);
              return (
                <button type="button" disabled={building.integrity >= 99} onClick={() => repair(tile.id)} className="aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 bg-[#34D399]/12 border border-[#34D399]/40 text-[#34D399] disabled:opacity-30">
                  <WrenchIcon className="w-3.5 h-3.5 mb-0.5" />
                  <span>{building.integrity >= 99 ? 'NOM.' : `${rep.credits}₡`}</span>
                </button>
              );
            })()}
            <button type="button" onClick={() => toggleBuilding(tile.id)} className={`aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 border ${building.enabled ? 'bg-[#2CE6FF]/12 border-[#2CE6FF]/40 text-[#2CE6FF]' : 'bg-[#10161E] border-[#EAE4D3]/20 text-[#8C96A4]'}`}>
              <PowerIcon className="w-3.5 h-3.5 mb-0.5" />
              <span>{building.enabled ? 'ACTIF' : 'VEILLE'}</span>
            </button>
            <button type="button" onClick={() => { if (!confirmDemolish) { setConfirmDemolish(true); return; } setConfirmDemolish(false); demolish(tile.id); }} className={`aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 border ${confirmDemolish ? 'bg-[#FF3B30] text-[#090C10] border-[#FF3B30] font-bold animate-pulse' : 'bg-[#FF3B30]/12 border-[#FF3B30]/40 text-[#FF3B30]'}`}>
              <TrashIcon className="w-3.5 h-3.5 mb-0.5" />
              <span>{confirmDemolish ? 'VALIDER' : 'RASER'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {lastBuiltTypeId && BUILDING_MAP[lastBuiltTypeId] && (
            <div className="flex items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => build(tile.id, lastBuiltTypeId)}
                className="flex-1 min-w-0 aero-btn py-1 px-2 bg-[#F2A65A]/14 border border-[#F2A65A]/45 text-[9.5px] font-telemetry uppercase flex items-center justify-between gap-2 text-[#EAE4D3]"
              >
                <span className="leading-tight text-left">
                  Rapide : <strong className="text-[#F2A65A]">{BUILDING_MAP[lastBuiltTypeId].shortName}</strong>
                </span>
                <span className="text-[#F2A65A] shrink-0">{getBuildingCost(sim.state, BUILDING_MAP[lastBuiltTypeId]).credits}₡</span>
              </button>
              <button
                type="button"
                onClick={toggleChainBuild}
                className={`shrink-0 px-2 aero-btn flex items-center gap-1 text-[9.5px] font-telemetry uppercase border ${chainBuildMode ? 'bg-[#F2A65A]/22 border-[#F2A65A] text-[#F2A65A]' : 'bg-[#10161E] border-[#EAE4D3]/15 text-[#8C96A4]'}`}
              >
                <ChainIcon className="w-3 h-3" />
                <span>Chaîne</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-3 gap-1">
            {(['energy', 'industry', 'support'] as const).map((c) => {
              const Icon = c === 'energy' ? BoltIcon : c === 'industry' ? IndustryIcon : ShieldIcon;
              const label = c === 'energy' ? 'Énergie' : c === 'industry' ? 'Extraction' : 'Support';
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`aero-btn py-1.5 text-[9.5px] font-telemetry uppercase tracking-wider flex items-center justify-center gap-1 border ${
                    cat === c ? 'bg-[#F2A65A]/18 text-[#F2A65A] border-[#F2A65A]/55' : 'bg-[#10161E] text-[#8C96A4] border-[#EAE4D3]/10'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {missionInCatAndIncompatible && missionBuildingDef && (
            <div className="px-2 py-1 text-[9.5px] font-telemetry bg-[#F2A65A]/12 border-l-2 border-[#F2A65A] text-[#FBE0BC] leading-snug">
              Requis pour la mission : {missionBuildingDef.shortName} sur{' '}
              {(missionBuildingDef.allowedBiomes as string[])
                .map((b) => BIOME_LABELS[b]?.name ?? b)
                .join(' / ')}{' '}
              — touche CIBLER dans la mission.
            </div>
          )}

          <div
            key={cat}
            ref={carouselRef}
            className="flex [@media(orientation:landscape)_and_(min-width:640px)]:flex-col lg:flex-col gap-2 overflow-x-auto [@media(orientation:landscape)_and_(min-width:640px)]:overflow-x-visible lg:overflow-x-visible no-scrollbar pb-0.5 snap-x scroll-smooth"
          >
            {buildable.map((b) => {
              const unlocked = isBuildingUnlocked(sim.state, b.id);
              const check = sim.canBuildOnTile(tile.id, b.id);
              const cost = getBuildingCost(sim.state, b);
              const preview = sim.getPreviewDelta(tile.id, b.id);
              const isMissionPick = b.id === missionBuildingId;

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => build(tile.id, b.id)}
                  className={`snap-start shrink-0 w-[184px] [@media(orientation:landscape)_and_(min-width:640px)]:w-full lg:w-full text-left aero-card p-2 transition active:scale-[0.98] ${
                    isMissionPick
                      ? 'border-[#F2A65A] shadow-[inset_0_1px_0_rgba(242,166,90,0.35)]'
                      : check.ok
                        ? 'aero-card-amber'
                        : 'opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[10.5px] font-bold uppercase text-[#EAE4D3] leading-tight">
                      {b.shortName}
                    </span>
                    <span className={`text-[10px] font-telemetry font-bold shrink-0 ${hud.credits >= cost.credits ? 'text-[#F2A65A]' : 'text-[#FF3B30]'}`}>
                      {cost.credits}₡
                    </span>
                  </div>
                  {isMissionPick && (
                    <span className="inline-block mt-0.5 text-[8px] font-telemetry font-bold uppercase px-1.5 py-0.5 bg-[#F2A65A]/22 border border-[#F2A65A]/60 text-[#F2A65A]">
                      Mission
                    </span>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[9.5px] font-telemetry">
                    <span className={preview.mw >= 0 ? 'text-[#2CE6FF]' : 'text-[#EAE4D3]/75'}>
                      {preview.mw >= 0 ? `+${preview.mw}` : preview.mw}MW
                    </span>
                    <span className={preview.heat <= 0 ? 'text-[#9AD1E8]' : 'text-[#F2A65A]'}>
                      {preview.heat > 0 ? `+${preview.heat}` : preview.heat}°K
                    </span>
                    <span className="text-[#34D399] leading-tight">{preview.prodText}</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-1 text-[9px] font-telemetry text-[#8C96A4]">
                    {Object.entries(cost.resources).map(([res, amt]) => {
                      const rId = res as ResourceId;
                      return (
                        <span key={res} className={hud.resources[rId] >= (amt ?? 0) ? 'text-[#EAE4D3]/85' : 'text-[#FF3B30]'}>
                          {amt} {ECONOMY_CONFIG.resources[rId].name} ({res})
                        </span>
                      );
                    })}
                  </div>

                  {!unlocked && (
                    <div className="text-[9px] font-telemetry text-[#FF3B30] mt-1 flex items-center gap-1 uppercase">
                      <LockIcon className="w-2.5 h-2.5" /> Tech requise
                    </div>
                  )}
                  {unlocked && !check.ok && check.reason && (
                    <div className="text-[9px] font-telemetry text-[#F2A65A] mt-0.5 leading-tight">{check.reason}</div>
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
