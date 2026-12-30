import { useEffect, useRef, useState } from 'react';
import { BoltIcon, HeatIcon, WrenchIcon } from './ui/Icons';
import { soundEngine } from './audio/SoundEngine';
import { ECONOMY_CONFIG, BUILDING_MAP } from './engine/data_registry';
import { getTilesWithinRadius } from './engine/planet_generator';
import { getSunDirection } from './engine/power_grid';
import { saveGameState } from './engine/save_manager';
import { AtmosphereMesh } from './render/AtmosphereMesh';
import { AnomalyMarkers } from './render/AnomalyMarkers';
import { BiomePropsMesh } from './render/BiomePropsMesh';
import { BuildingFactory } from './render/BuildingFactory';
import { CameraRig } from './render/CameraRig';
import { ConstructionVFX } from './render/ConstructionVFX';
import { computeDiegeticBadges } from './render/DiegeticBadges';
import { DroneSwarmSystem } from './render/DroneSwarmSystem';
import { DysonRingMesh } from './render/DysonRingMesh';
import { EclipseVFX } from './render/EclipseVFX';
import { EquatorialRingVFX } from './render/EquatorialRingVFX';
import { HQCoreMesh } from './render/HQCoreMesh';
import { LivingWorldSystem } from './render/LivingWorldSystem';
import { OrbitalEffects } from './render/OrbitalEffects';
import { OrbitalTrafficSystem } from './render/OrbitalTrafficSystem';
import { PlanetMesh } from './render/PlanetMesh';
import { PowerConduitSystem } from './render/PowerConduitSystem';
import { SceneManager } from './render/SceneManager';
import { WeatherVFX } from './render/WeatherVFX';
import { pushMwHistorySample, useGameStore } from './store/useGameStore';
import { AnomalyExpeditionModal } from './ui/AnomalyExpeditionModal';
import { BottomDock } from './ui/BottomDock';
import { CampaignJournalModal } from './ui/CampaignJournalModal';
import { ColonyLogModal } from './ui/ColonyLogModal';
import { ContractsModal } from './ui/ContractsModal';
import { DilemmaModal } from './ui/DilemmaModal';
import { DoctrineEraModal } from './ui/DoctrineEraModal';
import { DysonModal } from './ui/DysonModal';
import { EndingCinematicModal } from './ui/EndingCinematicModal';
import { EventBanner } from './ui/EventBanner';
import { MarketModal } from './ui/MarketModal';
import { OfflineReportModal } from './ui/OfflineReportModal';
import { QuickHelpModal } from './ui/QuickHelpModal';
import { SettingsSaveModal } from './ui/SettingsSaveModal';
import { TechTreeModal } from './ui/TechTreeModal';
import { TileInspectorSheet } from './ui/TileInspectorSheet';
import { TopContextSlot } from './ui/TopContextSlot';
import { TopTelemetryBar } from './ui/TopTelemetryBar';
import { TitleOverlay } from './ui/TitleOverlay';

function DiegeticBadgeOverlay() {
  const badges = useGameStore((s) => s.badges);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);

  if (badges.length === 0) return null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {badges.map((b) => (
        <button
          key={`${b.tileId}-${b.kind}`}
          type="button"
          onClick={() => focusAlertTile(b.tileId)}
          style={{ transform: `translate(${b.x - 14}px, ${b.y - 14}px)` }}
          className={`pointer-events-auto absolute top-0 left-0 w-7 h-7 aero-btn flex items-center justify-center border shadow-lg ${
            b.kind === 'power'
              ? 'bg-[#2A0E0C]/95 border-[#FF3B30] text-[#FFD1CE] animate-pulse'
              : b.kind === 'heat'
                ? 'bg-[#2A190C]/95 border-[#F2A65A] text-[#FBE0BC]'
                : 'bg-[#1B1A12]/95 border-[#E5B567] text-[#EAE4D3]'
          }`}
          aria-label={`Alerte tuile ${b.tileId}`}
        >
          {b.kind === 'power' ? (
            <BoltIcon className="w-3.5 h-3.5" />
          ) : b.kind === 'heat' ? (
            <HeatIcon className="w-3.5 h-3.5" />
          ) : (
            <WrenchIcon className="w-3.5 h-3.5" />
          )}
        </button>
      ))}
    </div>
  );
}

function FloatingCalloutsOverlay() {
  const callouts = useGameStore((s) => s.callouts);
  if (callouts.length === 0) return null;
  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {callouts.map((c) => (
        <div
          key={c.id}
          style={{
            transform: `translate(${c.x}px, ${c.y}px) translate(-50%, -100%)`,
            opacity: c.opacity,
            color: c.color,
          }}
          className="absolute top-0 left-0 text-[11px] font-telemetry font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
        >
          {c.label}
        </div>
      ))}
    </div>
  );
}

function CinematicBannerOverlay() {
  const ct = useGameStore((s) => s.cinematicTitle);
  if (!ct) return null;
  return (
    <div
      key={ct.id}
      className="fixed inset-x-0 top-[24%] z-40 pointer-events-none flex flex-col items-center px-4 cinematic-banner"
    >
      <div className="hud-bar-crisp aero-reticle px-6 py-3 text-center">
        <div className="text-[9.5px] font-telemetry uppercase tracking-[0.28em] text-[#F2A65A]">
          {ct.eyebrow}
        </div>
        <div className="text-lg sm:text-xl font-light uppercase tracking-[0.22em] text-[#EAE4D3] mt-0.5">
          {ct.title}
        </div>
      </div>
    </div>
  );
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeModal = useGameStore((s) => s.activeModal);
  const titleVisible = useGameStore((s) => s.titleVisible);
  const freeOrbitMode = useGameStore((s) => s.freeOrbitMode);
  const activeTheme = useGameStore((s) => s.activeTheme);
  const toggleFreeOrbit = useGameStore((s) => s.toggleFreeOrbit);
  const [isSidePanel, setIsSidePanel] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px), (orientation: landscape) and (min-width: 640px)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px), (orientation: landscape) and (min-width: 640px)');
    const onChange = () => setIsSidePanel(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const planetRadius = ECONOMY_CONFIG.planetRadius;
    const store = useGameStore.getState();

    const sceneMgr = new SceneManager(canvas);
    let planetMesh = new PlanetMesh(store.sim.tiles, planetRadius);
    let biomeProps = new BiomePropsMesh(store.sim.tiles, planetRadius);
    let atmosphere = new AtmosphereMesh(planetRadius);
    let buildingFactory = new BuildingFactory(store.sim.tiles, planetRadius);
    let constructionVfx = new ConstructionVFX(store.sim.tiles, planetRadius);
    let conduitSystem = new PowerConduitSystem(store.sim.tiles, planetRadius);
    let drones = new DroneSwarmSystem(planetRadius);
    let dysonRing = new DysonRingMesh(planetRadius);
    let anomalyMarkers = new AnomalyMarkers(store.sim.tiles, planetRadius);
    let trafficSystem = new OrbitalTrafficSystem(planetRadius);
    let eqRing = new EquatorialRingVFX(planetRadius);
    let eclipseFx = new EclipseVFX(planetRadius);
    let hqCore = new HQCoreMesh(store.sim.tiles, planetRadius, store.sim.getHQTileId(), () => {
      cameraRig.triggerShake(0.18);
      soundEngine.playSuccess();
    });
    let orbitalFx = new OrbitalEffects(store.sim.tiles, planetRadius);
    let livingWorld = new LivingWorldSystem(store.sim.tiles, planetRadius, store.sim.getHQTileId());
    let weatherVfx = new WeatherVFX(store.sim.tiles, planetRadius, (shake) => {
      cameraRig.triggerShake(shake);
    });

    const mountPlanetAssets = () => {
      sceneMgr.planetGroup.clear();
      sceneMgr.planetGroup.add(planetMesh.mesh);
      sceneMgr.planetGroup.add(biomeProps.group);
      sceneMgr.planetGroup.add(atmosphere.group);
      sceneMgr.planetGroup.add(eclipseFx.group);
      sceneMgr.planetGroup.add(eqRing.group);
      sceneMgr.planetGroup.add(anomalyMarkers.group);
      sceneMgr.planetGroup.add(hqCore.group);
      sceneMgr.planetGroup.add(buildingFactory.group);
      sceneMgr.planetGroup.add(constructionVfx.group);
      sceneMgr.planetGroup.add(conduitSystem.group);
      sceneMgr.planetGroup.add(orbitalFx.group);
      sceneMgr.planetGroup.add(livingWorld.group);
      sceneMgr.planetGroup.add(trafficSystem.group);
      sceneMgr.planetGroup.add(drones.mesh);
      sceneMgr.planetGroup.add(dysonRing.group);
      sceneMgr.planetGroup.add(weatherVfx.group);
    };

    const cameraRig = new CameraRig(sceneMgr.camera, canvas, planetRadius, store.sim.tiles, {
      onTileTap: (tileId) => {
        useGameStore.getState().selectTile(tileId);
      },
      onTileHover: (tileId) => {
        planetMesh.setHoveredTile(tileId);
      },
      onFirstInteract: () => {
        soundEngine.unlock();
      },
    });

    mountPlanetAssets();
    biomeProps.syncBuildings(store.sim.state.buildings, store.sim.state.hqTileId);
    buildingFactory.syncBuildings(store.sim.state.buildings);
    orbitalFx.syncPlumes(store.sim.state.buildings);
    livingWorld.syncWorld(store.sim.state.buildings, store.sim.lastPower.activeLinks, store.sim.getHQTileId(), store.sim.state.era);
    conduitSystem.syncLinks(store.sim.lastPower.activeLinks);
    anomalyMarkers.syncAnomalies(store.sim.state.anomalies, store.sim.getHQTileId());
    trafficSystem.setAct(store.sim.state.campaign?.currentAct ?? 1);
    eqRing.setActive(Boolean(store.sim.state.equatorialLoopFormed));
    dysonRing.setStage(store.sim.state.dysonStage);
    cameraRig.setTitleDrift(store.titleVisible, store.sim.state.sunAngle);

    // Enregistrer les callbacks d'interaction UI -> 3D
    useGameStore.getState().setCallbacks({
      onBuildTrigger: (tileId) => {
        constructionVfx.trigger(tileId);
        const curSim = useGameStore.getState().sim;
        biomeProps.syncBuildings(curSim.state.buildings, curSim.state.hqTileId);
        buildingFactory.syncBuildings(curSim.state.buildings);
        orbitalFx.syncPlumes(curSim.state.buildings);
        livingWorld.syncWorld(curSim.state.buildings, curSim.lastPower.activeLinks, curSim.getHQTileId(), curSim.state.era);
        conduitSystem.syncLinks(curSim.lastPower.activeLinks);
      },
      onWorldDirty: () => {
        const curSim = useGameStore.getState().sim;
        biomeProps.syncBuildings(curSim.state.buildings, curSim.state.hqTileId);
        buildingFactory.syncBuildings(curSim.state.buildings);
        orbitalFx.syncPlumes(curSim.state.buildings);
        livingWorld.syncWorld(curSim.state.buildings, curSim.lastPower.activeLinks, curSim.getHQTileId(), curSim.state.era);
        conduitSystem.syncLinks(curSim.lastPower.activeLinks);
        anomalyMarkers.syncAnomalies(curSim.state.anomalies, curSim.getHQTileId());
        trafficSystem.setAct(curSim.state.campaign?.currentAct ?? 1);
        eqRing.setActive(Boolean(curSim.state.equatorialLoopFormed));
      },
      onIrisAurora: () => {
        atmosphere.triggerIrisAurora();
      },
      onFreeOrbitChange: (active) => {
        cameraRig.setFreeOrbit(active);
      },
      onFocusTile: (tileId) => {
        cameraRig.setTitleDrift(false);
        cameraRig.focusTile(tileId);
      },
      onLandingTrigger: () => {
        const curSim = useGameStore.getState().sim;
        cameraRig.setTitleDrift(false);
        cameraRig.focusTile(curSim.getHQTileId(), 14.6, 1.1);
        hqCore.triggerLanding();
      },
      onCargoLaunch: (label, color) => {
        const curSim = useGameStore.getState().sim;
        const elev = Object.values(curSim.state.buildings).find((b) => b.typeId === 'space_elevator' && b.enabled);
        const pad = Object.values(curSim.state.buildings).find((b) => b.typeId === 'launch_pad' && b.enabled);
        const launchTile = elev?.tileId ?? pad?.tileId ?? curSim.getHQTileId();
        orbitalFx.triggerCargoLaunch(launchTile, label, Boolean(elev), color);
      },
      onTechPulse: () => {
        const curSim = useGameStore.getState().sim;
        orbitalFx.triggerTechPulse(curSim.getHQTileId());
      },
      onDysonStageUp: () => {
        const st = useGameStore.getState().sim.state.dysonStage;
        dysonRing.setStage(st);
        cameraRig.startOrbitalTour(3.0);
      },
      onPlanetReset: () => {
        const curSim = useGameStore.getState().sim;
        planetMesh.dispose();
        biomeProps.dispose();
        buildingFactory.dispose();
        constructionVfx.dispose();
        conduitSystem.dispose();
        weatherVfx.dispose();
        hqCore.dispose();
        orbitalFx.dispose();
        livingWorld.dispose();
        anomalyMarkers.dispose();

        planetMesh = new PlanetMesh(curSim.tiles, planetRadius);
        biomeProps = new BiomePropsMesh(curSim.tiles, planetRadius);
        buildingFactory = new BuildingFactory(curSim.tiles, planetRadius);
        constructionVfx = new ConstructionVFX(curSim.tiles, planetRadius);
        conduitSystem = new PowerConduitSystem(curSim.tiles, planetRadius);
        anomalyMarkers = new AnomalyMarkers(curSim.tiles, planetRadius);
        hqCore = new HQCoreMesh(curSim.tiles, planetRadius, curSim.getHQTileId(), () => {
          cameraRig.triggerShake(0.18);
          soundEngine.playSuccess();
        });
        orbitalFx = new OrbitalEffects(curSim.tiles, planetRadius);
        livingWorld = new LivingWorldSystem(curSim.tiles, planetRadius, curSim.getHQTileId());
        weatherVfx = new WeatherVFX(curSim.tiles, planetRadius, (shake) => cameraRig.triggerShake(shake));
        cameraRig.setTiles(curSim.tiles);
        dysonRing.setStage(curSim.state.dysonStage);
        trafficSystem.setAct(curSim.state.campaign?.currentAct ?? 1);
        eqRing.setActive(Boolean(curSim.state.equatorialLoopFormed));
        visualSunAngle = curSim.state.sunAngle;
        mountPlanetAssets();
        biomeProps.syncBuildings(curSim.state.buildings, curSim.state.hqTileId);
        buildingFactory.syncBuildings(curSim.state.buildings);
        orbitalFx.syncPlumes(curSim.state.buildings);
        livingWorld.syncWorld(curSim.state.buildings, curSim.lastPower.activeLinks, curSim.getHQTileId(), curSim.state.era);
        conduitSystem.syncLinks(curSim.lastPower.activeLinks);
        anomalyMarkers.syncAnomalies(curSim.state.anomalies, curSim.getHQTileId());
      },
    });

    // Synchroniser overlay, qualité, sélection
    const unsubOverlay = useGameStore.subscribe(
      (s) => s.overlay,
      (overlay) => planetMesh.setOverlay(overlay)
    );
    const unsubQuality = useGameStore.subscribe(
      (s) => s.quality,
      (q) => sceneMgr.setQuality(q)
    );
    let sheetExpanded = false;
    const updateViewOffset = () => {
      const tid = useGameStore.getState().selectedTileId;
      if (tid === null) {
        cameraRig.setViewOffsetMode('none');
        return;
      }
      const side = window.matchMedia('(min-width: 1024px), (orientation: landscape) and (min-width: 640px)').matches;
      cameraRig.setViewOffsetMode(side ? 'right' : 'bottom', sheetExpanded ? 0.24 : 0.14);
    };
    const onSheetExpanded = (ev: Event) => {
      sheetExpanded = Boolean((ev as CustomEvent<boolean>).detail);
      updateViewOffset();
    };
    window.addEventListener('helios:sheet-expanded', onSheetExpanded);

    const unsubSelect = useGameStore.subscribe(
      (s) => s.selectedTileId,
      (tid) => {
        updateViewOffset();
        if (tid === null) {
          planetMesh.setSelectedTile(null);
          return;
        }
        const curSim = useGameStore.getState().sim;
        const b = curSim.state.buildings[tid];
        const def = b ? BUILDING_MAP[b.typeId] : undefined;
        const radius = Math.max(
          def?.coolingRadius ?? 0,
          def?.defenseRadius ?? 0,
          def?.shieldRadius ?? 0,
          def?.droneRadius ?? 0
        );
        const rangeTiles = radius > 0 ? getTilesWithinRadius(curSim.tiles, tid, radius) : [];
        planetMesh.setSelectedTile(tid, rangeTiles);
      }
    );

    const unsubTarget = useGameStore.subscribe(
      (s) => s.targetHighlight,
      (th) => {
        planetMesh.setTargetHighlights(th.primaryTileId, th.hintTileIds);
      }
    );

    const onResize = () => {
      sceneMgr.resize();
      updateViewOffset();
    };
    window.addEventListener('resize', onResize);

    // Auto-save toutes les 30s + passage arrière-plan iOS
    const autoSaveId = window.setInterval(() => {
      saveGameState(useGameStore.getState().sim.state);
    }, 30_000);
    const onVisibility = () => {
      if (document.hidden) saveGameState(useGameStore.getState().sim.state);
    };
    const onPageHide = () => {
      saveGameState(useGameStore.getState().sim.state);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    // Boucle principale 60 FPS WebGL découplée de React (snapshot throttlé à 4 Hz)
    let rafId = 0;
    let lastTime = performance.now();
    let simAccum = 0;
    let hudAccum = 0;
    let texAccum = 0;
    let totalTime = 0;
    let visualSunAngle = store.sim.state.sunAngle;
    let prevBlackout = store.sim.lastPower.blackoutRemainingSec > 0;
    let prevHeatHigh = store.sim.state.globalHeat >= 65;
    let prevStormId = '';
    const sunRadPerSec = (Math.PI * 2) / ECONOMY_CONFIG.ticksPerCycle;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      totalTime += dt;

      const cur = useGameStore.getState();
      const sim = cur.sim;

      // Avance fluide 60 FPS du soleil (figé tant que l'écran titre est affiché)
      if (!cur.titleVisible && cur.speed > 0 && sim.state.planetModifier !== 'tidally_locked') {
        visualSunAngle = (visualSunAngle + dt * cur.speed * sunRadPerSec) % (Math.PI * 2);
      } else {
        visualSunAngle = sim.state.sunAngle;
      }

      // Simulation headless à pas fixe 1 Hz * speed (en pause sur l'écran titre)
      if (!cur.titleVisible && cur.speed > 0) {
        simAccum += dt * cur.speed;
        let ticksThisFrame = 0;
        while (simAccum >= 1 && ticksThisFrame < 4) {
          simAccum -= 1;
          ticksThisFrame++;
          const out = sim.tick();
          if (out.eraAdvancedTo) {
            soundEngine.playSuccess();
            const eraDef = ECONOMY_CONFIG.eras[out.eraAdvancedTo - 1];
            cur.showCinematicTitle(`TRANSITION // ÈRE 0${out.eraAdvancedTo}`, eraDef?.name ?? `Ère ${out.eraAdvancedTo}`);
            cur.showToast(`Ère ${out.eraAdvancedTo} atteinte !`, 'success');
            cur.triggerRadio(`era_${out.eraAdvancedTo}`);
          }
          if (out.campaignOut?.completedMission) {
            soundEngine.playMissionComplete();
            cur.pushSpeech(
              out.campaignOut.completedMission.speaker,
              out.campaignOut.completedMission.completionText
            );
            cur.showToast(`${out.campaignOut.completedMission.code} clos`, 'success');
          }
          if (out.campaignOut?.newAct) {
            cur.showCinematicTitle(`ACTE 0${out.campaignOut.newAct}`, 'LE PROTOCOLE SILENCE');
            cur.triggerRadio(`act_${out.campaignOut.newAct}_open`);
          }
          if (out.campaignOut?.triggerIrisAurora) {
            atmosphere.triggerIrisAurora();
            soundEngine.playIrisSignature();
          }
          if (out.campaignOut?.startEclipse) {
            cur.triggerRadio('eclipse_start');
            cur.triggerRadio('iris_eclipse');
          }
          if (out.eclipseEnded) {
            cur.triggerRadio('eclipse_end');
          }
          if (out.readyAnomalies && out.readyAnomalies.length > 0) {
            soundEngine.playAnomalySonar();
            cur.showToast('Rapport d’anomalie prêt', 'success');
          }
          if (out.equatorialLoopJustFormed) {
            eqRing.setActive(true);
            atmosphere.triggerIrisAurora();
            soundEngine.playMissionComplete();
            cur.showCinematicTitle('BOUCLE ÉQUATORIALE', 'PERTES RÉDUITES DE 25 %');
            cur.triggerRadio('equatorial_loop');
          }
          if (out.newMastery && out.newMastery.length > 0) {
            cur.triggerRadio('mastery_completed');
            cur.showToast('Défi d’ingénierie validé', 'success');
          }
          if (out.opSpawned) cur.triggerRadio('dynamic_op_spawn');
          if (out.opCompleted) cur.triggerRadio('dynamic_op_done');
          if (out.newDilemma) {
            soundEngine.playAlert();
          }
          for (const m of out.meteorEvents) {
            weatherVfx.spawnMeteor(m.targetTileId, m.intercepted, m.defenderTileId);
            if (m.intercepted) cur.triggerRadio('first_meteor_intercept', { tileId: m.targetTileId });
            else cur.triggerRadio('meteor_impact', { tileId: m.targetTileId });
          }
          // Déclencheurs radio organiques (premier crépuscule, première nuit, pannes, chaleur, tempêtes)
          const hqDot = sim.getHQSunDot();
          if (!sim.state.firstDuskWarned && sim.state.tick >= 4 && hqDot > 0.08 && hqDot < 0.42) {
            sim.state.firstDuskWarned = true;
            cur.triggerRadio('first_dusk_approach', { tileId: sim.getHQTileId() });
          }
          if (hqDot < -0.05) {
            sim.state.hasSeenFirstNight = true;
            if (!sim.hasBackupStorageBeyondHQ()) {
              cur.triggerRadio('first_night_emergency', { tileId: sim.getHQTileId() });
            }
          } else if (sim.state.hasSeenFirstNight && !sim.state.firstNightSurvived && hqDot > 0.15) {
            sim.state.firstNightSurvived = true;
            if (sim.state.stats.blackoutsCount === 0) {
              cur.triggerRadio('first_night_survived', { tileId: sim.getHQTileId() });
            }
          }
          const inBlackout = out.power.blackoutRemainingSec > 0;
          if (inBlackout && !prevBlackout) {
            cur.triggerRadio(sim.state.stats.blackoutsCount <= 1 ? 'first_blackout' : 'blackout_repeat');
          } else if (!inBlackout && prevBlackout) {
            cur.triggerRadio('grid_recovered');
          }
          prevBlackout = inBlackout;
          if (!inBlackout && out.power.brownoutTimerSec >= 4) {
            cur.triggerRadio('first_brownout');
          }
          if (sim.state.globalHeat >= 80) {
            cur.triggerRadio('heat_critical_80');
          } else if (sim.state.globalHeat >= 65) {
            prevHeatHigh = true;
            cur.triggerRadio('heat_high_65');
          } else if (prevHeatHigh && sim.state.globalHeat < 48) {
            prevHeatHigh = false;
            cur.triggerRadio('heat_cooled');
          }
          const ev = sim.state.activeEvents[0];
          if (ev && ev.id !== prevStormId) {
            prevStormId = ev.id;
            if (out.events.auroraActive) cur.triggerRadio('solar_flare', { tileId: ev.targetTileId });
            else if (out.events.isStormActive) cur.triggerRadio('storm_region', { tileId: ev.targetTileId });
          } else if (!ev) {
            prevStormId = '';
          }
          if (sim.state.tick % 2 === 0) {
            pushMwHistorySample(sim.lastPower.netFlowMW);
          }
        }
        if (ticksThisFrame > 0) {
          biomeProps.syncBuildings(sim.state.buildings, sim.state.hqTileId);
          buildingFactory.syncBuildings(sim.state.buildings);
          orbitalFx.syncPlumes(sim.state.buildings);
          livingWorld.syncWorld(sim.state.buildings, sim.lastPower.activeLinks, sim.getHQTileId(), sim.state.era);
          conduitSystem.syncLinks(sim.lastPower.activeLinks);
          anomalyMarkers.syncAnomalies(sim.state.anomalies, sim.getHQTileId());
          trafficSystem.setAct(sim.state.campaign?.currentAct ?? 1);
          eqRing.setActive(Boolean(sim.state.equatorialLoopFormed));
          dysonRing.setStage(sim.state.dysonStage);

          let hubs = 0;
          let pads = 0;
          for (const b of Object.values(sim.state.buildings)) {
            if (b.typeId === 'drone_hub') hubs++;
            else if (b.typeId === 'launch_pad') pads++;
          }
          drones.setDroneCount(hubs, pads);
        }
      }

      // Mise à jour caméra & visuels 60 FPS (zéro allocation React, soleil 100 % fluide)
      const eclipseActive = (sim.state.eclipseRemainingTicks ?? 0) > 0;
      cameraRig.update(dt);
      soundEngine.updateCameraDistance(cameraRig.getDistance());
      soundEngine.updateMood(
        sim.state.era,
        sim.lastPower.blackoutRemainingSec > 0 || sim.lastPower.brownoutTimerSec > 2 || sim.lastEvents.isStormActive,
        eclipseActive
      );

      eclipseFx.update(dt, totalTime, eclipseActive);
      const sunDir = getSunDirection(visualSunAngle, sim.state.planetModifier);
      const heatNorm = sim.state.globalHeat / 100;
      const stormNorm = sim.lastEvents.isStormActive ? 1.0 : 0.0;
      sceneMgr.updateSunDirection(sunDir, dt, eclipseFx.getDimFactor());
      planetMesh.update(sunDir, totalTime, heatNorm, stormNorm);
      biomeProps.update(totalTime, sunDir);
      eqRing.update(dt, totalTime);
      anomalyMarkers.update(totalTime, sim.state.tick);
      trafficSystem.update(totalTime);
      const hqNight = sim.getHQSunDot(visualSunAngle) < -0.05;
      const hqEmergency =
        sim.lastPower.blackoutRemainingSec > 0 ||
        sim.lastPower.globalEfficiency < 0.7 ||
        (hqNight && !sim.hasBackupStorageBeyondHQ());
      hqCore.setEmergency(hqEmergency);
      hqCore.update(dt, totalTime, sunDir);
      atmosphere.update(sunDir, totalTime, sim.lastEvents.auroraActive, sim.lastEvents.isStormActive, dt, heatNorm);
      const brownoutLevel =
        sim.lastPower.blackoutRemainingSec > 0
          ? 1
          : Math.max(0, Math.min(1, (0.85 - sim.lastPower.globalEfficiency) / 0.45));
      buildingFactory.setGridHealth(sim.lastPower.globalEfficiency, sim.lastPower.blackoutRemainingSec > 0);
      buildingFactory.update(totalTime, sunDir);
      constructionVfx.update(dt);
      conduitSystem.update(totalTime, brownoutLevel);
      orbitalFx.update(dt, totalTime);
      livingWorld.update(totalTime, sunDir, sim.lastPower.blackoutRemainingSec > 0);
      drones.update(totalTime);
      dysonRing.update(dt, totalTime);
      weatherVfx.update(dt);

      // Mise à jour DataTexture thermique/énergie (~4 Hz)
      texAccum += dt;
      if (texAccum >= 0.25) {
        texAccum = 0;
        planetMesh.updateTelemetryTexture(sim.state.tileHeat, sim.lastPower, sim.state.buildings);
      }

      // Économie de batterie iOS : sauter le rendu 3D lourd derrière une modale plein écran opaque
      const modalOpaque =
        cur.activeModal === 'tech' ||
        cur.activeModal === 'market' ||
        cur.activeModal === 'contracts' ||
        cur.activeModal === 'doctrine' ||
        cur.activeModal === 'dyson' ||
        cur.activeModal === 'journal';

      if (!modalOpaque) {
        sceneMgr.render();
        planetMesh.verifyCompiled(sceneMgr.renderer);
      }

      // Snapshot UI React throttlé strictement à 4 Hz (250 ms)
      hudAccum += dt;
      if (hudAccum >= 0.25) {
        hudAccum = 0;
        cur.refreshSnapshot();
        if (!modalOpaque) {
          const badges = computeDiegeticBadges(
            sim.tiles,
            planetRadius,
            sim.state.buildings,
            sim.lastPower,
            sceneMgr.camera,
            canvas.clientWidth,
            canvas.clientHeight
          );
          cur.setBadges(badges);
          cur.setCallouts(orbitalFx.projectCallouts(sceneMgr.camera, canvas.clientWidth, canvas.clientHeight));
        }
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(autoSaveId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('helios:sheet-expanded', onSheetExpanded);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      unsubOverlay();
      unsubQuality();
      unsubSelect();
      unsubTarget();
      cameraRig.dispose();
      planetMesh.dispose();
      biomeProps.dispose();
      atmosphere.dispose();
      buildingFactory.dispose();
      constructionVfx.dispose();
      conduitSystem.dispose();
      drones.dispose();
      dysonRing.dispose();
      anomalyMarkers.dispose();
      trafficSystem.dispose();
      eqRing.dispose();
      eclipseFx.dispose();
      hqCore.dispose();
      orbitalFx.dispose();
      livingWorld.dispose();
      weatherVfx.dispose();
      sceneMgr.dispose();
    };
  }, []);

  return (
    <div data-theme={activeTheme} className="relative w-full h-full overflow-hidden bg-[var(--hg-bg)]">
      <canvas
        ref={canvasRef}
        className="w-full h-full block touch-none outline-none"
        style={{ touchAction: 'none' }}
      />

      <div className="fixed inset-0 z-[5] diorama-vignette" />
      <div className="fixed inset-0 z-[6] grain-overlay" />

      {!freeOrbitMode && <DiegeticBadgeOverlay />}
      {!freeOrbitMode && <FloatingCalloutsOverlay />}
      {!freeOrbitMode && <CinematicBannerOverlay />}

      {/* Bande opaque solide sous la barre de statut iOS (z-30 < ModalShell z-[100]) */}
      <div
        className="fixed top-0 left-0 right-0 z-30 bg-[var(--hg-bg)] pointer-events-none"
        style={{ height: 'env(safe-area-inset-top)' }}
      />

      {/* Mode Orbite Libre (Diorama) : 1 tap restaure le HUD en fondu doux */}
      {!titleVisible && (
        <button
          type="button"
          onClick={toggleFreeOrbit}
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-40 safe-bottom hud-bar-crisp !rounded-full px-4 py-2 text-[11px] font-display tracking-[0.06em] text-[var(--hg-ivory)]/92 transition-opacity duration-300 ${
            freeOrbitMode ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          Toucher pour afficher l&apos;interface
        </button>
      )}

      {/* Stack haut : TopTelemetryBar (1 ligne) + Slot contextuel EXCLUSIF (Mission OU Radio) + alertes critiques */}
      {!titleVisible && (
        <div
          className={`fixed top-0 left-0 right-0 z-30 safe-top safe-left safe-right px-2 flex flex-col items-center gap-1 transition-opacity duration-300 pointer-events-none ${
            freeOrbitMode ? 'opacity-0 invisible' : 'opacity-100 visible'
          }`}
        >
          <TopTelemetryBar />
          <TopContextSlot />
          <EventBanner />
        </div>
      )}

      {/* Portrait mobile : TileInspectorSheet au-dessus de BottomDock. Paysage/tablette/desktop : panneau latéral droit */}
      {!titleVisible && !isSidePanel && (
        <div
          className={`fixed bottom-0 left-0 right-0 z-30 safe-bottom safe-left safe-right px-2 pb-1 flex flex-col items-stretch gap-1.5 transition-opacity duration-300 pointer-events-none ${
            freeOrbitMode ? 'opacity-0 invisible' : 'opacity-100 visible'
          }`}
        >
          <TileInspectorSheet />
          <BottomDock />
        </div>
      )}

      {!titleVisible && isSidePanel && (
        <>
          <div
            className={`fixed bottom-0 left-0 right-0 z-30 safe-bottom px-2 pb-2 flex justify-center transition-opacity duration-300 pointer-events-none ${
              freeOrbitMode ? 'opacity-0 invisible' : 'opacity-100 visible'
            }`}
          >
            <BottomDock />
          </div>
          <div
            className={`fixed right-3 top-16 safe-right z-30 transition-opacity duration-300 pointer-events-none ${
              freeOrbitMode ? 'opacity-0 invisible' : 'opacity-100 visible'
            }`}
          >
            <TileInspectorSheet />
          </div>
        </>
      )}

      {!titleVisible && !freeOrbitMode && activeModal === 'tech' && <TechTreeModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'market' && <MarketModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'contracts' && <ContractsModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'doctrine' && <DoctrineEraModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'dyson' && <DysonModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'settings' && <SettingsSaveModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'journal' && <CampaignJournalModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'help' && <QuickHelpModal />}
      {!titleVisible && !freeOrbitMode && activeModal === 'log' && <ColonyLogModal />}

      {!titleVisible && !freeOrbitMode && <DilemmaModal />}
      {!titleVisible && !freeOrbitMode && <AnomalyExpeditionModal />}
      {!titleVisible && <EndingCinematicModal />}
      {!titleVisible && <OfflineReportModal />}
      <TitleOverlay />
    </div>
  );
}
