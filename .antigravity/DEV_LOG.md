# HELIOS GRID — DEV LOG

## Phases 0 à 2 — VALIDÉES
- Dépôt public isolé `Julau49/helios-grid`, Vite 6 + React 19 + TS strict + Tailwind v4 + Three.js + Zustand + Vitest.
- Données JSON complètes (22 bâtiments, 54 technologies, 10 événements, 24 dilemmes, 3 factions, 3 doctrines, 5 ères, 5 stades Dyson).
- Topologie Goldberg duale exacte (252 / 362 tuiles, tri CCW strict), solveur Dijkstra multi-sources exact, thermodynamique, production, marché OU, contrats, événements, dilemmes, Dyson, double slot de sauvegarde + Base64 + Offline Catch-Up 12 h.
- Tests unitaires : 4/4 suites, 11/11 tests PASS.

## Phase 3 — VALIDÉE
- Simulateur Monte-Carlo 300 runs (`scripts/simulate_economy.ts`) exécuté et documenté dans `docs/BALANCE_REPORT.md`.
- Calibration `storageCap` (600 → 850) et coûts Dyson. Softlock = 0/300, Ère 2 = 29,0 min (PASS).

## Phases 4 à 8 — VALIDÉES
- Pipeline 3D PBR procédural (Sobel normal maps), WebGL2 HDR `HalfFloatType` avec fallback automatique LDR / direct render iOS Safari, `webglcontextlost`/`restored`.
- Audit 3D : 22/22 modèles multi-éléments présents (`EnergyModels`, `IndustryModels`, `SupportModels`), 100 % des shaders en `precision highp float;`.
- VFX construction 1,5 s, arcs Bézier GLSL pulsants, drones orbitaux, météo/météorites/interception laser, Anneau de Dyson 5 stades, badges diégétiques cliquables.
- HUD tactile glassmorphism iOS (80 % planète visible, snapshot throttlé 4 Hz), audio Web Audio API procédural, onboarding 5 missions.

## Phase 9 — DÉPLOIEMENT
- Vérification `typecheck && test && build`, commit `release(v1.0.0)`, push `origin main`, activation GitHub Pages en mode GitHub Actions et vérification live.


## Campagne v3.0 — « Le Protocole Silence » — Passe 0 VALIDÉE
- Audit des 22 bâtiments, 54 techs, format de sauvegarde v4 et pipeline Atmosphère/3D.
- Création de `src/engine/narrative_types.ts` et extension rétrocompatible optionnelle de `GameState`.
- `typecheck` (0 erreur) et `vite build` (2,82 s) verts.
- Passe 1 VALIDÉE : 44 missions (5 Actes, fins A/B/C), 18 défis, 12 anomalies, 10 reliques, 20 médailles, 4 thèmes HUD, 93 transmissions radio cumulées (validation croisée 0 erreur).
- Passe 2 VALIDÉE : 6 moteurs headless + migration douce v4→v5 + 7/7 suites / 27/27 tests PASS + build 3,85 s.
- Passe 3 VALIDÉE : `AnomalyMarkers`, `OrbitalTrafficSystem`, `EquatorialRingVFX`, `EclipseVFX`, aurores I.R.I.S. (`AtmosphereMesh`), gradateur éclipse (`SceneManager`), mode Orbite Libre (`CameraRig`). Tests 27/27 PASS.
- Passe 4 VALIDÉE : signatures audio narratives dans `SoundEngine.ts` (I.R.I.S., sonar anomalie, carillon mission, grondement éclipse, 3 thèmes de fin). Tests 27/27 PASS.
- Passe 5 VALIDÉE : `MissionTrackerHUD`, `TerminatorClock`, `CampaignJournalModal` (5 onglets), `AnomalyExpeditionModal`, `EndingCinematicModal`, `RadioComms` 4e voix I.R.I.S., mode Orbite Libre, 4 thèmes HUD CSS. Tests 27/27 PASS.
- Passe 6 VALIDÉE : validation croisée complète des 44 missions / 12 anomalies / 10 reliques / 22 bâtiments / 54 techs, `EquatorialRingVFX` + `EclipseVFX` ajoutés aux garde-fous GLSL `highp`, `README.md` mis à jour sans spoiler.
- UX v3.1 Passe 1 VALIDÉE : `TopTelemetryBar` 1 ligne (~42px), `TopContextSlot` exclusif (auto-rétraction micro-pilule + file d'attente radio), `TileInspectorSheet` portrait 34vh/52vh + panneau latéral paysage, `CameraRig.setViewOffsetMode` amorti, halos de ciblage `PlanetMesh`. Tests 27/27 PASS.
- UX v3.1 Passe 2 VALIDÉE : 44 missions enrichies (`actionLabel`, `howToSteps`, `whyItMatters`, `hintContext`) dans `campaign_missions.json` + affichage dans `CampaignJournalModal.tsx`. Tests 27/27 PASS, build 4,82 s.
- UX v3.1 Passe 3 VALIDÉE : correction portrait tablette/paysage `TileInspectorSheet`, bouton `TECH`/anomalie intelligent dans `TopContextSlot`, reset propre file radio/surlignage dans `useGameStore`, suppression des anciens `MissionTrackerHUD.tsx` et `RadioComms.tsx`. Tests 27/27 PASS, build 5,57 s.
- UX v3.1 Passe 4 VALIDÉE (Release v3.1.0) : ajout `tests/mission_clarity.test.ts` (44 missions + hintContext + findBestEligibleTile + auto-rétraction/file radio `useGameStore`), audit des couches `fixed` (portrait/paysage/desktop) et zéro allocation `new THREE.*` dans `update()`. Tests 8/8 suites (31/31 tests PASS), build 4,37 s.
- Hardening v4.0 **H1.1** VALIDÉE (`BUG-01..04`) : `power_grid.ts` (RL-02 sans clipping, vraies composantes BFS/DFS isolées, `smartLoadShed` Tier 1 + `TICK_HOUR_SCALE = 1/30` unifié, orientation liens batterie/Q.G. avant mutation). Tests 9/9 suites (35/35 PASS), build 5,07 s.
- Hardening v4.0 **H1.2a** VALIDÉE (`BUG-05..07`, `BUG-08` partie 1) : `allocateTokamakFuel` D₂/He³ partagé, `telemetry_lab` dégradé 25 %, RL-09 `repairMult` + `getUpgradeCost` mods, tri déterministe catégorie + drones (`integMult`/`heatMult`/coût ₡) + usure Tokamak à sec 0.2. Tests 9/9 suites (39/39 PASS), build 4,71 s.
- Hardening v4.0 **H1.2b** VALIDÉE (`BUG-08` finalisé) : demande électrique proportionnelle `max(0.2, inputRatio)` pour raffineries/labos sans intrants dans `power_grid.ts`. Tests 9/9 suites (39/39 PASS), build 4,33 s.
- Hardening v4.0 **H1.3a** VALIDÉE (`BUG-09`, `BUG-10` données) : `thermal_engine.ts` (RL-06 `heatMult`, Tour Cryo 0 MW = 0 froid, division tuiles bâties, `globalAmbientDecay`), `ticksPerCycle=180`, Ère 2 `10` cycles, calibration thermique cluster fonderies/Tokamak. Tests 9/9 suites (41/41 PASS), build 4,76 s.
- Hardening v4.0 **H1.3b** VALIDÉE (**Phase H1 complète & poussée**) : `hv_pylon` `0.032` avant `hv_cabling` / `0.015` après, `storm_condenser` boost He³ ×4 en tempête, typage `droneRepairCostPerHP` / `eclipseDurationTicks` dans `types.ts`. Tests 9/9 suites (41/41 PASS), build 4,46 s.
- Hardening v4.0 **H2.1** VALIDÉE (`BUG-11`, `BUG-12`) : `market_engine.ts` (taxe D₂ dès `qty>=10`, surcoût D₂ manquant, RL-07 unique, `satPenalty` lissé), `dyson_engine.ts` (RL-10, retrait `*0.5` `minSurplusMW`, `depositToDyson` incrémental, blocage blackout, noms FR). Tests 9/9 suites (43/43 PASS), build 4,36 s.
- Hardening v4.0 **H2.2a** VALIDÉE (`BUG-13`, `BUG-14` partie 1) : `campaign_engine.ts` (`survive_night_no_blackout`, `revealedAnomalies`/`triggerIrisAurora`, éclipse 90s, `targetAnomalyId`), `anomaly_engine.ts` (`totalCreditsSpent`), `campaign_missions.json` (`m_1_06`, `m_2_04`, `m_2_05` °C, `m_5_08` Fin C masquée). Tests 9/9 suites (45/45 PASS), build 5,38 s.
- Hardening v4.0 **H2.2b** VALIDÉE (`BUG-14` finalisé) : `uiTarget: 'mission_choice'` dans `narrative_types.ts`/`campaign_missions.json`/`mission_clarity.test.ts` + unités `%` dans `dilemmas.json`. Tests 9/9 suites (45/45 PASS), build 4,64 s.
- Hardening v4.0 **H2.3a** VALIDÉE (`BUG-15..17`) : `simulation.ts` (`sunAngle` relatif ~70s crépuscule, `nightBlackoutsCount`, fin double prime Acte I, prêts hors-ligne exacts, `starterBuildings` par biome, 3e relais laser sans écrasement, fin double init prestige, upgrade sans réparation gratuite, demolish `upgradeCostMult`, `reqNoBlackout`, `°C`). Tests 9/9 suites (48/48 PASS), build 4,57 s.
- Hardening v4.0 **H2.3b** VALIDÉE (**Phase H2 complète & poussée**) : unités `°C`/`%` harmonisées dans `contract_engine.ts`, `dynamic_ops_engine.ts`, `QuickHelpModal.tsx`. Tests 9/9 suites (48/48 PASS), build 4,52 s.
- Hardening v4.0 **H3.1/H3.2** VALIDÉE (**Phase H3 complète & poussée**, `BUG-18`) : `simulate_economy.ts` 100 % `sim.tick()` sans raccourci, 9/9 runs Dyson 5/5 (0/9 softlock, 22/22 bâtiments, 8/8 ressources, 44,66 s, chaleur `aggressive` 69 % vs `prudent` 41–52 %), `docs/BALANCE_REPORT.md` honnête (médiane + P10/P90).
- Hardening v4.0 **H4.1** VALIDÉE (`BUG-19..22`) : `BuildingFactory.ts` (`MeshBasicMaterial` accents/anim, `gridMat` jour/nuit/blackout, `rebuildAllStatic` + `724` anneaux, `lvlHeight`/`elevY`, base locale `tiltSun`, `spinDrum` tambour excavatrice, `plumeMesh` 15 Hz, `.dispose()` complet). Tests 9/9 suites (49/49 PASS), build 4,35 s.
- Hardening v4.0 **H4.2** VALIDÉE (`BUG-23`, `BUG-24`) : `AtmosphereMesh.ts` (cloche Rayleigh `outerFade*innerFade` + `dt` exponentiel 60/120 Hz), `SceneManager.ts` (halo solaire additif OLED sans HalfFloat bloom iOS), `PlanetMesh.ts` (`vCenterNormal.y` anti-couture polaire). Tests 9/9 suites (49/49 PASS), build 4,39 s.
- Hardening v4.0 **H4.3** VALIDÉE (**Phase H4 complète & poussée**, `BUG-25`, `BUG-26`) : `PowerConduitSystem.ts` (arcs antipodaux stables, `nodeMat` brownout, `nodeMesh.dispose()`), `CameraRig.ts` (vélocité flick par vrai `dt`, `justPinched`, `offsetRatioY`, `clearViewOffset()`). Tests 9/9 suites (49/49 PASS), build 4,82 s.
- Hardening v4.0 **H5.1** VALIDÉE (`BUG-27`, `BUG-28`) : `index.css` (`--hg-*-rgb` sur les 4 thèmes + zéro hex parasite), `TopTelemetryBar.tsx` (`useRollingTextRef` via DOM ref, 0 re-render 60 Hz, KPI compacts, boutons `36px`). Tests 9/9 suites (49/49 PASS), build 4,47 s.
- Hardening v4.0 **H5.2** VALIDÉE (`BUG-29`, `BUG-30`) : `TileInspectorSheet.tsx` (`[selectedTileId]` seul, `--hg-*`, `°C`, `40×40px`, prérequis `Extr. Prof.`), `TopContextSlot.tsx` (`createPortal`, multi-objectifs, `--hg-*`, `mission_choice`). Tests 9/9 suites (49/49 PASS), build 4,59 s.
- Hardening v4.0 **H5.3** VALIDÉE (**Phase H5 complète & poussée**, `BUG-31`) : `useGameStore.ts` (erreurs `upgrade()`, timers/resets complets, mode chaîne sans ouvrir fiche, `saveGameState` sur `setTheme`, teinte thème cargo, `revealedAnomalies`/`triggerIrisAurora`, `depositDyson`), `DysonModal.tsx` (dépôt progressif + `minSurplusMW` exact), `App.tsx` (`helios:sheet-expanded` -> `offsetRatioY`). Tests 9/9 suites (49/49 PASS), build 4,28 s.
- Hardening v4.0 **H6.1/H6.2** VALIDÉE (**Release v4.0.0**, `BUG-32`) : `package.json` `4.0.0` + retrait `lucide-react` (`package-lock.json` synchronisé), `index.html` `#090C10`/`#EAE4D3`, `ContractsModal.tsx` `%`, icônes PWA 192/512 OK, 32/32 bugs `FIXED` dans `HARDENING_AUDIT.md`, `README.md` v4.0.
- Hardening v5.0 **H2.4** VALIDÉE (`BUG-33..36, BUG-38`, `BUG-01..17` vérifiés `ALREADY_FIXED + TESTED`) : `tidally_locked` face diurne, report `masteryCompleted` au Prestige, purge/déduplication contrats après offline, fin explicite au Prestige. Tests 10/10 suites (53/53 PASS), build 4,92 s.
- Hardening v5.0 **H2.5a** VALIDÉE (`BAL-01`, `BAL-02`) : verrou strict `1 Ère = 1 Acte` dans `checkEraTransitions` et `stepCampaign` (`ERA_REQUIRED_CLIMAX`), déclenchement unique d'événements dynamiques climax (`m_2_09` tempête X, `m_3_09` essaim météoritique). Fixtures `era` alignées dans `campaign_narrative.test.ts` et `hardening_v4.test.ts`. Tests 10/10 (53/53 PASS), build 5,01 s.
- Hardening v5.0 **H2.5b** VALIDÉE (`BAL-03`, `BUG-37`) : `tech_tree.json` T3–6 ×2.2, T7–9/Doctrine ×2.8–3, `buildings.json` (`telemetry_lab` `0.20`, `tokamak` `3400/38°C/[1,1.75,2.7]`, `quantum` `2900/28°C/[1,1.75,2.7]`, `space_elevator` `28000`), `economy_config.json` (`basePassiveCreditsPerCycle 20`, Ères 3–5 durcies, Dyson ×1.3). Tests 10/10 (53/53 PASS), build 5,39 s.
- Hardening v5.0 **H2.5c** VALIDÉE (**Phase H2 complète & poussée**, `BAL-04`) : seuils progressifs `campaign_missions.json` (`m_2_09` 320 MW/30s, `m_3_08` 12 techs, `m_3_09` 620 MW/35s, `m_4_06` 450 MWh, `m_4_08` 1150 MW/20 techs, `m_5_05` 1800 MW) + tests unitaires anti-skip/climax/25 min. Tests 10/10 (55/55 PASS), build 12,48 s.
