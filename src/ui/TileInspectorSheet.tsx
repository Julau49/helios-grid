import { useEffect, useRef, useState } from 'react';
import { ANOMALY_MAP, getAnomalyByTile } from '../engine/anomaly_engine';
import { getActiveMission } from '../engine/campaign_engine';
import { BIOME_LABELS, BUILDING_MAP, BUILDINGS, ECONOMY_CONFIG } from '../engine/data_registry';
import {
  computeModifiers,
  getBuildingCost,
  getRepairCost,
  getUpgradeCost,
  isBuildingUnlocked,
} from '../engine/tech_engine';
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

  // BUG-29 : dépendance STRICTEMENT [selectedTileId] pour ne jamais replier la fiche en cours de jeu !
  useEffect(() => {
    if (selectedTileId === null) return;
    const state = useGameStore.getState().sim.state;
    const curMission = getActiveMission(state);
    const mDef = curMission?.hintContext?.buildingTypeId
      ? BUILDING_MAP[curMission.hintContext.buildingTypeId]
      : undefined;
    if (!state.buildings[selectedTileId] && mDef) {
      setCat(mDef.category);
    }
    setConfirmDemolish(false);
    setExpanded(false);
  }, [selectedTileId]);

  // Synchroniser CameraRig offsetRatioY (34vh = 0.14, 52vh = 0.24)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('helios:sheet-expanded', { detail: expanded }));
  }, [expanded]);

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
  const mods = computeModifiers(sim.state);
  const liveStats = isHQTile || building ? sim.getBuildingLiveStats(tile.id) : null;

  const renderLiveStatsBlock = () => {
    if (!liveStats) return null;
    const isReducedPower =
      liveStats.powerProdNominalMW > 0 && liveStats.powerProdMW < liveStats.powerProdNominalMW * 0.97;
    const showPowerRow = liveStats.powerProdNominalMW > 0 || liveStats.powerDemandMW > 0;
    const storagePct = liveStats.storage
      ? Math.max(0, Math.min(100, (liveStats.storage.storedMWh / Math.max(0.1, liveStats.storage.capMWh)) * 100))
      : 0;
    const storageLabel =
      liveStats.storage?.state === 'charge'
        ? 'Charge'
        : liveStats.storage?.state === 'discharge'
          ? 'Décharge'
          : 'Veille';

    return (
      <div className="aero-card p-2 space-y-1.5 border-[var(--hg-line-dim)]">
        <div className="flex items-center justify-between gap-2 text-[9px] font-telemetry uppercase tracking-wider text-[var(--hg-muted)]">
          <span>Production & Flux</span>
          {liveStats.powerDemandMW > 0 && (
            <span className={liveStats.transmissionEffPct < 75 ? 'text-[var(--hg-amber)]' : 'text-[var(--hg-ivory)]/80'}>
              Rendu ligne {liveStats.transmissionEffPct}%
            </span>
          )}
        </div>

        {showPowerRow && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-telemetry">
            {liveStats.powerProdNominalMW > 0 && (
              <span className="text-[#2CE6FF] font-semibold">
                +{liveStats.powerProdMW.toFixed(1)} MW
                {isReducedPower && (
                  <span className="text-[var(--hg-muted)] font-normal"> / {liveStats.powerProdNominalMW.toFixed(0)} nom.</span>
                )}
              </span>
            )}
            {liveStats.powerDemandMW > 0 && (
              <span className="text-[var(--hg-ivory)]/85">
                -{liveStats.powerDemandMW.toFixed(1)} MW
              </span>
            )}
            {liveStats.lineLossMW > 0.05 && (
              <span className="text-[var(--hg-amber)]">
                Pertes -{liveStats.lineLossMW.toFixed(1)} MW
              </span>
            )}
          </div>
        )}

        {liveStats.storage && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] font-telemetry">
              <span className="text-[#34D399]">
                {liveStats.storage.storedMWh.toFixed(1)} / {liveStats.storage.capMWh.toFixed(1)} MWh
              </span>
              <span
                className={
                  liveStats.storage.state === 'charge'
                    ? 'text-[#34D399]'
                    : liveStats.storage.state === 'discharge'
                      ? 'text-[var(--hg-amber)]'
                      : 'text-[var(--hg-muted)]'
                }
              >
                {storageLabel}
              </span>
            </div>
            <div className="h-1.5 w-full bg-[var(--hg-bg)] border border-[var(--hg-line-dim)] overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${storagePct}%`,
                  backgroundColor:
                    liveStats.storage.state === 'discharge' ? 'var(--hg-amber)' : '#34D399',
                }}
              />
            </div>
          </div>
        )}

        {(liveStats.outputsPerMin.length > 0 || liveStats.sciencePerMin) && (
          <div className="flex flex-wrap gap-1.5">
            {liveStats.outputsPerMin.map((o) => {
              const reduced = o.nominal > 0 && o.current < o.nominal * 0.96;
              return (
                <span
                  key={o.resourceId}
                  className="text-[9.5px] font-telemetry px-1.5 py-0.5 bg-[#34D399]/12 border border-[#34D399]/35 text-[#34D399]"
                >
                  +{o.current.toFixed(1)} {o.symbol}/min
                  {reduced && <span className="text-[var(--hg-muted)]"> (nom. {o.nominal.toFixed(1)})</span>}
                </span>
              );
            })}
            {liveStats.sciencePerMin && (
              <span
                className={`text-[9.5px] font-telemetry px-1.5 py-0.5 border ${
                  liveStats.sciencePerMin.degraded
                    ? 'bg-[rgba(var(--hg-amber-rgb),0.14)] border-[rgba(var(--hg-amber-rgb),0.55)] text-[var(--hg-amber)]'
                    : 'bg-[#2CE6FF]/12 border-[#2CE6FF]/35 text-[#2CE6FF]'
                }`}
              >
                +{liveStats.sciencePerMin.current.toFixed(1)} Ω/min
                {liveStats.sciencePerMin.degraded
                  ? ' (ralenti 25 %)'
                  : liveStats.sciencePerMin.current < liveStats.sciencePerMin.nominal * 0.96
                    ? ` (nom. ${liveStats.sciencePerMin.nominal.toFixed(1)})`
                    : ''}
              </span>
            )}
          </div>
        )}

        {liveStats.inputsPerMin.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {liveStats.inputsPerMin.map((inp) => (
              <span
                key={inp.resourceId}
                className={`text-[9.5px] font-telemetry px-1.5 py-0.5 border ${
                  inp.starving
                    ? 'bg-[#FF3B30]/14 border-[#FF3B30]/55 text-[#FFD1CE]'
                    : 'bg-[var(--hg-panel)] border-[var(--hg-line-dim)] text-[var(--hg-ivory)]/82'
                }`}
              >
                -{inp.rate.toFixed(1)} {inp.symbol}/min · stock {inp.stock.toFixed(0)}
              </span>
            ))}
          </div>
        )}

        {liveStats.specialEffects.length > 0 && (
          <div className="flex flex-col gap-0.5 text-[9.5px] text-[var(--hg-ivory)]/80 leading-snug">
            {liveStats.specialEffects.map((eff, idx) => (
              <span key={idx}>• {eff}</span>
            ))}
          </div>
        )}

        {liveStats.multipliers.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {liveStats.multipliers.map((m, idx) => (
              <span
                key={idx}
                className={`text-[8.5px] font-telemetry px-1.5 py-0.5 border ${
                  m.positive
                    ? 'bg-[#34D399]/10 border-[#34D399]/35 text-[#34D399]'
                    : 'bg-[#FF3B30]/12 border-[#FF3B30]/40 text-[#FFD1CE]'
                }`}
              >
                {m.label} {m.value}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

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
      {/* Poignée tactile mobile */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full py-1.5 flex items-center justify-center [@media(orientation:landscape)_and_(min-width:640px)]:hidden lg:hidden"
        aria-label={expanded ? 'Réduire la fiche' : 'Déplier la fiche'}
      >
        <span className="w-9 h-1 rounded-full bg-[rgba(var(--hg-ivory-rgb),0.3)]" />
      </button>

      {/* En-tête condensé avec boutons 40x40 px */}
      <div className="flex items-start justify-between gap-2 mb-1.5 pb-1.5 border-b border-[var(--hg-line-dim)]">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start gap-1.5">
            <span className="w-2 h-2 shrink-0 mt-1" style={{ backgroundColor: biome.color }} />
            <h3 className="text-[11.5px] font-bold uppercase tracking-wide text-[var(--hg-ivory)] leading-tight">
              {regionName}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3.5 text-[9.5px] font-telemetry">
            <span className="text-[var(--hg-amber)] font-semibold">
              {FRIENDLY_BIOME_DESC[tile.biome] ?? biome.name}
            </span>
            <span className="text-[var(--hg-muted)]">{biome.bonus}</span>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => focusAlertTile(tile.id)}
            className="min-w-[40px] min-h-[40px] aero-btn flex items-center justify-center text-[var(--hg-ivory)]/80 hover:bg-white/5"
            aria-label="Centrer la caméra"
          >
            <CrosshairIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => selectTile(null)}
            className="min-w-[40px] min-h-[40px] aero-btn flex items-center justify-center text-[var(--hg-ivory)]/80 hover:bg-white/5"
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
            <div className="text-[11px] font-bold text-[var(--hg-ivory)]">{ANOMALY_MAP[tileAnomaly.id]?.title}</div>
          </div>
          <span className="text-[9.5px] font-telemetry uppercase text-[#5BF0FF] shrink-0">
            {tileAnomaly.status === 'scanning' ? 'Scan...' : tileAnomaly.status === 'awaiting_choice' ? 'Rapport' : tileAnomaly.status === 'resolved' ? 'Archive' : 'Explorer'}
          </span>
        </button>
      )}

      {isHQTile && !building ? (
        <div className="space-y-2">
          <div className="aero-card aero-card-amber p-2.5 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--hg-ivory)] flex items-center gap-1.5">
                <span className="led-dot led-amber" /> Noyau Q.G.
              </span>
              <span className="text-[9px] font-telemetry px-1.5 py-0.5 bg-[#34D399]/15 border border-[#34D399]/45 text-[#34D399]">
                INDESTRUCTIBLE
              </span>
            </div>
            <p className="text-[10px] text-[var(--hg-ivory)]/80 leading-snug">
              Pose tes bâtiments côte à côte pour les relier automatiquement au Q.G.
            </p>
          </div>
          {renderLiveStatsBlock()}
        </div>
      ) : building && def ? (
        <div className="space-y-2">
          <div className="aero-card aero-card-amber p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-bold uppercase text-[var(--hg-ivory)] leading-tight">{def.name}</span>
                <span className="text-[9px] font-telemetry px-1.5 py-0.5 bg-[rgba(var(--hg-amber-rgb),0.15)] border border-[rgba(var(--hg-amber-rgb),0.45)] text-[var(--hg-amber)]">
                  NV.{building.level}
                </span>
              </div>
              <span className={`text-[10px] font-telemetry flex items-center gap-1 ${building.integrity < 50 ? 'text-[#FF3B30]' : 'text-[#34D399]'}`}>
                <i className={`led-dot ${building.integrity < 50 ? 'led-alarm' : 'led-ok'}`} />
                {Math.round(building.integrity)}%
              </span>
            </div>
            <div className="flex items-center gap-4 mt-1 text-[10px] font-telemetry text-[var(--hg-ivory)]/85">
              <span className="flex items-center gap-1"><BoltIcon className="w-3 h-3 text-[#2CE6FF]" /> RDT {Math.round(building.lastEfficiency * 100)}%</span>
              <span className="flex items-center gap-1"><HeatIcon className={`w-3 h-3 ${building.localHeat > 80 ? 'text-[#FF3B30]' : 'text-[var(--hg-amber)]'}`} /> {Math.round(building.localHeat)} °C</span>
            </div>
            {(() => {
              const diag = sim.diagnoseBuilding(tile.id);
              if (diag.status === 'ok') return null;
              return (
                <div className={`mt-1.5 px-2 py-1 text-[10px] font-telemetry border-l-2 ${diag.status === 'err' ? 'bg-[#FF3B30]/12 border-[#FF3B30] text-[#FFD1CE]' : 'bg-[rgba(var(--hg-amber-rgb),0.12)] border-[var(--hg-amber)] text-[var(--hg-ivory)]'}`}>
                  {diag.message}
                </div>
              );
            })()}
          </div>

          {renderLiveStatsBlock()}

          <div className="grid grid-cols-4 gap-1.5 text-[9.5px] font-telemetry uppercase">
            {(() => {
              const upCost = getUpgradeCost(def, building.level, sim.state, mods);
              const curLvl = building.level;
              const needsDeepTech =
                curLvl === 2 && def.category === 'industry' && !mods.unlockLevel3Extractors;
              const nextLabel = liveStats?.nextLevelPreview?.gainLabel ?? '';
              const upResText = upCost ? Object.entries(upCost.resources).map(([r, a]) => `${a}${ECONOMY_CONFIG.resources[r as ResourceId].symbol}`).join(' ') : '';
              return (
                <button
                  type="button"
                  disabled={!upCost || needsDeepTech}
                  onClick={() => upgrade(tile.id)}
                  className="aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 bg-[rgba(var(--hg-amber-rgb),0.14)] border border-[rgba(var(--hg-amber-rgb),0.45)] text-[var(--hg-amber)] disabled:opacity-45 leading-tight"
                >
                  {needsDeepTech ? <LockIcon className="w-3.5 h-3.5 mb-0.5 text-[#FF3B30]" /> : <UpgradeIcon className="w-3.5 h-3.5 mb-0.5" />}
                  <span className="font-bold">{!upCost ? 'MAX' : needsDeepTech ? 'NV.3' : `${upCost.credits}₡`}</span>
                  {needsDeepTech ? (
                    <span className="text-[7.5px] text-[#FFD1CE] text-center">Extr. Prof.</span>
                  ) : (
                    upCost && <span className="text-[8px] text-[var(--hg-ivory)]/75 text-center">{nextLabel}{upResText ? ` · ${upResText}` : ''}</span>
                  )}
                </button>
              );
            })()}
            {(() => {
              const rep = getRepairCost(sim.state, building.integrity, mods);
              return (
                <button type="button" disabled={building.integrity >= 99} onClick={() => repair(tile.id)} className="aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 bg-[#34D399]/12 border border-[#34D399]/40 text-[#34D399] disabled:opacity-30">
                  <WrenchIcon className="w-3.5 h-3.5 mb-0.5" />
                  <span>{building.integrity >= 99 ? 'NOM.' : `${rep.credits}₡`}</span>
                </button>
              );
            })()}
            <button type="button" onClick={() => toggleBuilding(tile.id)} className={`aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 border ${building.enabled ? 'bg-[#2CE6FF]/12 border-[#2CE6FF]/40 text-[#2CE6FF]' : 'bg-[var(--hg-panel)] border-[var(--hg-line-dim)] text-[var(--hg-muted)]'}`}>
              <PowerIcon className="w-3.5 h-3.5 mb-0.5" />
              <span>{building.enabled ? 'ACTIF' : 'VEILLE'}</span>
            </button>
            <button type="button" onClick={() => { if (!confirmDemolish) { setConfirmDemolish(true); return; } setConfirmDemolish(false); demolish(tile.id); }} className={`aero-btn min-h-[44px] flex flex-col items-center justify-center py-1 px-1 border ${confirmDemolish ? 'bg-[#FF3B30] text-[var(--hg-bg)] border-[#FF3B30] font-bold animate-pulse' : 'bg-[#FF3B30]/12 border-[#FF3B30]/40 text-[#FF3B30]'}`}>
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
                className="flex-1 min-w-0 aero-btn min-h-[36px] py-1 px-2 bg-[rgba(var(--hg-amber-rgb),0.14)] border border-[rgba(var(--hg-amber-rgb),0.45)] text-[9.5px] font-telemetry uppercase flex items-center justify-between gap-2 text-[var(--hg-ivory)]"
              >
                <span className="leading-tight text-left">
                  Rapide : <strong className="text-[var(--hg-amber)]">{BUILDING_MAP[lastBuiltTypeId].shortName}</strong>
                </span>
                <span className="text-[var(--hg-amber)] shrink-0">{getBuildingCost(sim.state, BUILDING_MAP[lastBuiltTypeId], mods).credits}₡</span>
              </button>
              <button
                type="button"
                onClick={toggleChainBuild}
                className={`shrink-0 min-h-[36px] px-2 aero-btn flex items-center gap-1 text-[9.5px] font-telemetry uppercase border ${chainBuildMode ? 'bg-[rgba(var(--hg-amber-rgb),0.22)] border-[var(--hg-amber)] text-[var(--hg-amber)]' : 'bg-[var(--hg-panel)] border-[var(--hg-line-dim)] text-[var(--hg-muted)]'}`}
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
                  className={`aero-btn min-h-[36px] py-1.5 text-[9.5px] font-telemetry uppercase tracking-wider flex items-center justify-center gap-1 border ${
                    cat === c ? 'bg-[rgba(var(--hg-amber-rgb),0.18)] text-[var(--hg-amber)] border-[rgba(var(--hg-amber-rgb),0.55)]' : 'bg-[var(--hg-panel)] text-[var(--hg-muted)] border-[var(--hg-line-dim)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {missionInCatAndIncompatible && missionBuildingDef && (
            <div className="px-2 py-1 text-[9.5px] font-telemetry bg-[rgba(var(--hg-amber-rgb),0.12)] border-l-2 border-[var(--hg-amber)] text-[var(--hg-ivory)] leading-snug">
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
              const cost = getBuildingCost(sim.state, b, mods);
              const preview = sim.getPreviewDelta(tile.id, b.id);
              const isMissionPick = b.id === missionBuildingId;

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => build(tile.id, b.id)}
                  className={`snap-start shrink-0 w-[184px] [@media(orientation:landscape)_and_(min-width:640px)]:w-full lg:w-full text-left aero-card p-2 transition active:scale-[0.98] ${
                    isMissionPick
                      ? 'border-[var(--hg-amber)] shadow-[inset_0_1px_0_rgba(var(--hg-amber-rgb),0.35)]'
                      : check.ok
                        ? 'aero-card-amber'
                        : 'opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[10.5px] font-bold uppercase text-[var(--hg-ivory)] leading-tight">
                      {b.shortName}
                    </span>
                    <span className={`text-[10px] font-telemetry font-bold shrink-0 ${hud.credits >= cost.credits ? 'text-[var(--hg-amber)]' : 'text-[#FF3B30]'}`}>
                      {cost.credits}₡
                    </span>
                  </div>
                  {isMissionPick && (
                    <span className="inline-block mt-0.5 text-[8px] font-telemetry font-bold uppercase px-1.5 py-0.5 bg-[rgba(var(--hg-amber-rgb),0.22)] border border-[rgba(var(--hg-amber-rgb),0.6)] text-[var(--hg-amber)]">
                      Mission
                    </span>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[9.5px] font-telemetry">
                    <span className={preview.mw >= 0 ? 'text-[#2CE6FF]' : 'text-[var(--hg-ivory)]/75'}>
                      {preview.mw >= 0 ? `+${preview.mw}` : preview.mw}MW
                    </span>
                    <span className={preview.heat <= 0 ? 'text-[#9AD1E8]' : 'text-[var(--hg-amber)]'}>
                      {preview.heat > 0 ? `+${preview.heat}` : preview.heat}°C
                    </span>
                    <span className="text-[#34D399] leading-tight">{preview.prodText}</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-1 text-[9px] font-telemetry text-[var(--hg-muted)]">
                    {Object.entries(cost.resources).map(([res, amt]) => {
                      const rId = res as ResourceId;
                      return (
                        <span key={res} className={hud.resources[rId] >= (amt ?? 0) ? 'text-[var(--hg-ivory)]/85' : 'text-[#FF3B30]'}>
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
                    <div className="text-[9px] font-telemetry text-[var(--hg-amber)] mt-0.5 leading-tight">{check.reason}</div>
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
