# HARDENING AUDIT v5.0 — HELIOS GRID (`BUG-01..38`, `BAL-01..04`, `ART-01..06`)

| ID | Phase | Statut | Fichier(s) & lignes | Résumé du diff | Preuve de test / vérif |
|---|---|---|---|---|---|
| BUG-01 | H1.1 | ALREADY_FIXED + TESTED | `src/engine/power_grid.ts` (v4) | RL-02 `batteryNightMult` dans `distributeBatteryStorage` | `tests/hardening_v4.test.ts` (BUG-01) |
| BUG-02 | H1.1 | ALREADY_FIXED + TESTED | `src/engine/power_grid.ts` (v4) | Vraies composantes connexes BFS/DFS isolées | `tests/hardening_v4.test.ts` (BUG-02) |
| BUG-03 | H1.1 | ALREADY_FIXED + TESTED | `src/engine/power_grid.ts` (v4) | `smartLoadShed` Tier 1 + blackout recharge `1/30` | `tests/hardening_v4.test.ts` (BUG-03) |
| BUG-04 | H1.1 | ALREADY_FIXED + TESTED | `src/engine/power_grid.ts` (v4) | Orientation batterie avant mutation + Q.G. inclus | `tests/hardening_v4.test.ts` (BUG-04) |
| BUG-05 | H1.2 | ALREADY_FIXED + TESTED | `src/engine/production_engine.ts` (v4) | Réservation carburant Tokamak `d2`/`he3` + niveau | `tests/hardening_v4.test.ts` (BUG-05) |
| BUG-06 | H1.2 | ALREADY_FIXED + TESTED | `src/engine/production_engine.ts`, `simulation.ts` (v4) | Anti-softlock `telemetry_lab` 25 % sans `micro` | `tests/hardening_v4.test.ts` (BUG-06) |
| BUG-07 | H1.2 | ALREADY_FIXED + TESTED | `src/engine/tech_engine.ts` (v4) | RL-09 `repairMult` + `getUpgradeCost` mods | `tests/hardening_v4.test.ts` (BUG-07) |
| BUG-08 | H1.2 | ALREADY_FIXED + TESTED | `src/engine/production_engine.ts`, `power_grid.ts` (v4) | Drones (`integMult`/`heatMult`/coût `₡`), Tokamak à sec, demande prop., ordre | `tests/hardening_v4.test.ts` (BUG-08) |
| BUG-09 | H1.3 | ALREADY_FIXED + TESTED | `src/engine/thermal_engine.ts` (v4) | RL-06 `heatMult`, Tour Cryo 0 MW = 0 froid, tuiles bâties, calibration thermique | `tests/hardening_v4.test.ts` (BUG-09) |
| BUG-10 | H1.3 | ALREADY_FIXED + TESTED | `src/data/economy_config.json`, `buildings.json` (v4) | `ticksPerCycle=180`, `storm_condenser`, `hv_pylon` vs `hv_cabling`, revenu passif | `tests/hardening_v4.test.ts` (BUG-10) |
| BUG-11 | H2.1 | ALREADY_FIXED + TESTED | `src/engine/market_engine.ts` (v4) | Taxe `d2` dès `qty>=10`, surcoût D₂, `launch_pad` alimenté, RL-07 unique, saturation | `tests/hardening_v4.test.ts` (BUG-11) |
| BUG-12 | H2.1 | ALREADY_FIXED + TESTED | `src/engine/dyson_engine.ts` (v4) | RL-10 Dyson, retrait `*0.5`, `depositToDyson`, blocage blackout, noms FR | `tests/hardening_v4.test.ts` (BUG-12) |
| BUG-13 | H2.2 | ALREADY_FIXED + TESTED | `src/engine/campaign_engine.ts` (v4) | `survive_night_no_blackout`, `revealedAnomalies`/`triggerIrisAurora`, éclipse 90s, `targetAnomalyId` | `tests/hardening_v4.test.ts` (BUG-13) |
| BUG-14 | H2.2 | ALREADY_FIXED + TESTED | `src/engine/anomaly_engine.ts`, `campaign_missions.json` (v4) | `totalCreditsSpent` anomalies, typos/cohérence missions, Fin C secrète, `°C`/`%` | `tests/hardening_v4.test.ts` (BUG-14) |
| BUG-15 | H2.3 | ALREADY_FIXED + TESTED | `src/engine/simulation.ts` (v4) | `sunAngle` relatif ~70s avant 1er coucher | `tests/hardening_v4.test.ts` (BUG-15) |
| BUG-16 | H2.3 | ALREADY_FIXED + TESTED | `src/engine/simulation.ts` (v4) | Fin double prime Acte I, prêts hors-ligne exacts, `starterBuildings` par biome | `tests/hardening_v4.test.ts` (BUG-16) |
| BUG-17 | H2.3 | ALREADY_FIXED + TESTED | `src/engine/simulation.ts` (v4) | Relais Laser maillage, prestige sans double init, upgrade sans réparation, demolish `upgradeCostMult`, `reqNoBlackout` | `tests/hardening_v4.test.ts` (BUG-17) |
| BUG-18 | H3.1 | FIXED | `scripts/simulate_economy.ts`, `src/data/economy_config.json`, `buildings.json`, `docs/BALANCE_REPORT.md` | Simulation 100 % réelle jouant la campagne `BAL-01..03` (9/9 Dyson 5/5 en 5,41 h, 0/9 softlock, 22/22 bâtiments, 8/8 ressources, chaleur 35–81 %) | `SIM_RUNS=3 npx tsx scripts/simulate_economy.ts` (98,32 s) |
| BUG-19 | H4.4a | ALREADY_FIXED + TESTED | `src/render/BuildingFactory.ts` | `MeshBasicMaterial` accents/anim préservés en style céramique Diorama | `tests/hardening_v4.test.ts` (BUG-19) |
| BUG-20 | H4.4a | ALREADY_FIXED + TESTED | `src/render/BuildingFactory.ts` | `gridMat` fenêtres miel/aqua nuit uniquement, éteint en blackout | `tests/hardening_v4.test.ts` + build 4,78 s |
| BUG-21 | H4.4a | ALREADY_FIXED + TESTED | `src/render/BuildingFactory.ts` | `aoMesh` (ombre indigo douce) & `levelRingMesh` (`724`) découplés | `tests/hardening_v4.test.ts` (BUG-19) |
| BUG-22 | H4.4a | ALREADY_FIXED + TESTED | `src/render/BuildingFactory.ts` | `lvlHeight`/`elevY`, `tiltSun` base locale, `plumeMesh` doux, `spinDrum`, `.dispose()` | `tests/shader_safety.test.ts` + build 4,78 s |
| BUG-23 | H4.2 | FIXED | `src/render/AtmosphereMesh.ts` | Halo Rayleigh doux + `dt` exponentiel `AtmosphereMesh.update` préservé | `tests/shader_safety.test.ts` + build 4,65 s |
| BUG-24 | H4.1/H4.2 | FIXED | `src/render/SceneManager.ts`, `PlanetMesh.ts` | Halo solaire OLED iOS sans HalfFloat + `vCenterNormal.y` polaire préservés en style Diorama | `tests/shader_safety.test.ts` PASS |
| BUG-25 | H4.5 | ALREADY_FIXED + TESTED | `src/render/PowerConduitSystem.ts` | Arcs antipodaux stables, conduits aqua-menthe-miel doux, `nodeMat` brownout/corail, `.dispose()` | `tests/shader_safety.test.ts` + build 4,92 s |
| BUG-26 | H4.5 | ALREADY_FIXED + TESTED | `src/render/CameraRig.ts` | Vélocité flick vrai `dt`, `justPinched`, `offsetRatioY`, `clearViewOffset()` préservés | `tests/shader_safety.test.ts` + build 4,92 s |
| BUG-27 | H5.1 | FIXED | `src/index.css` | Thème `apollo` Indigo doux & Crème (`#0F1D3A`, `#142444`, `#F4BE6B`, `#F7F3EA`, `#6CE0FF`, `#67D8A8`, `#FF6B6B`), coins adoucis, zéro `backdrop-filter` | `tests/shader_safety.test.ts` PASS |
| BUG-28 | H5.1 | ALREADY_FIXED + TESTED | `src/ui/TopTelemetryBar.tsx` | Tactile `>= 36px`, KPI compacts, `useRollingTextRef` DOM ref, 0 hex sombre résiduel | Vérifié grep + build |
| BUG-29 | H5.2 | ALREADY_FIXED + TESTED | `src/ui/TileInspectorSheet.tsx` | `[selectedTileId]` seul, thèmes `--hg-*`, `°C`, `Extr. Prof.`, `offsetRatioY`, 0 hex sombre résiduel | Vérifié grep + build |
| BUG-30 | H5.2 | ALREADY_FIXED + TESTED | `src/ui/TopContextSlot.tsx` | `createPortal`, multi-objectifs, thèmes `--hg-*`, `mission_choice`, 0 hex sombre résiduel | Vérifié grep + build |
| BUG-31 | H5.3 | FIXED | `src/store/useGameStore.ts`, `src/ui/DysonModal.tsx` | Erreurs exactes, resets, mode chaîne, `saveGameState`, `THEME_ACCENT_HEX.apollo='#F4BE6B'`, choix de fin explicite avant Prestige (`BUG-36`) | Tests 10/10 (`56/56` PASS), build 4,62 s |
| BUG-32 | H6.1 | FIXED | `package.json`, `index.html`, `public/manifest.webmanifest`, `README.md`, `HARDENING_AUDIT.md` | Version `5.0.0`, `#0F1D3A`/`#F7F3EA` (`content="black"` préservé), icônes PWA OK, 48/48 IDs clos (`0 TODO`) | Tests 10/10 (`56/56` PASS), `typecheck` + `build` verts |
| BUG-33 | H2.4 | FIXED | `src/engine/simulation.ts:816-845` | Spawn `tidally_locked` exclusivement sur la face ensoleillée (`dot 0.45..0.85`) | `tests/hardening_v5.test.ts` (BUG-33, 20 seeds >40 MW) |
| BUG-34 | H2.4 | FIXED | `src/engine/simulation.ts:588-602` | Report `masteryCompleted` au Prestige (bloque `mc_relic_6` à `tick: 1`) | `tests/hardening_v5.test.ts` (BUG-34) |
| BUG-35 | H2.4 | FIXED | `src/engine/simulation.ts:282-292`, `src/engine/contract_engine.ts:44-84` | Purge/regénération `availableContracts` expirés après offline + zéro doublon `(faction, title)` | `tests/hardening_v5.test.ts` (BUG-35) |
| BUG-36 | H2.4 | FIXED | `src/engine/simulation.ts:563-595` | `startPrestige` exige fin explicite + enregistre toujours dans `endingsSeen` | `tests/hardening_v5.test.ts` (BUG-36) |
| BUG-37 | H2.5b | FIXED | `src/data/tech_tree.json`, `buildings.json`, `economy_config.json` | Recalibrage global multi-heures (T3–T6 ×2.2, T7–T9/Keystones/Doctrine ×2.8–3, labo `0.20`, coûts/chaleur T3, Dyson ×1.3) | Tests 10/10 (`53/53` PASS) + `sim:balance` en H3.1 |
| BUG-38 | H2.4 | FIXED | `tests/hardening_v5.test.ts:1-79` | Tests de régression sauvegarde réelle Prestige 1 (`BUG-33..36`) | `tests/hardening_v5.test.ts` (4/4 PASS) |
| BAL-01 | H2.5a | FIXED | `src/engine/simulation.ts:893-918`, `src/engine/campaign_engine.ts:195-210` | Verrou strict `1 Ère = 1 Acte` (climax requis `m_1_10..m_4_08` + `mission.act <= state.era`) | `tests/hardening_v5.test.ts` (BAL-01 & BAL-02) |
| BAL-02 | H2.5a | FIXED | `src/engine/narrative_types.ts:99-103`, `src/engine/campaign_engine.ts:195-235` | Événements climax réels (`solar_storm_class_x` sur `m_2_09`, `meteor_shower` sur `m_3_09`, éclipse sur `m_4_07`) via `climaxTriggeredIds` | `tests/hardening_v5.test.ts` (BAL-01 & BAL-02) |
| BAL-03 | H2.5b/c | FIXED | `src/data/tech_tree.json`, `buildings.json`, `economy_config.json`, `campaign_missions.json` | Courbe multi-heures (`basePassiveCreditsPerCycle 20`, `eras` durcies, Dyson ×1.3, seuils missions Actes II–V) | `tests/hardening_v5.test.ts` (BAL-04) + `sim:balance` H3.1 |
| BAL-04 | H2.5c | FIXED | `tests/hardening_v5.test.ts:85-145` | Tests unitaires anti-skip (2000 MW Acte I bloqué), climax uniques et 25 min (`era <= 2`, `dyson === 0`) | `tests/hardening_v5.test.ts` (6/6 PASS) |
| ART-01 | H4.1 | FIXED | `src/render/ProceduralTextures.ts`, `src/render/SceneManager.ts` | Textures céramique/gouache, ciel indigo `#0F1D3A`, éclairage doux crème/azur, étoiles pastel & géante gazeuse peinte | Tests 10/10 (`56/56` PASS), build 6,23 s |
| ART-02 | H4.2 | FIXED | `src/render/PlanetMesh.ts` | 6 biomes pastel-vibrants (sable doré, lagon azur, prune/corail, neige nacrée, émeraude, lavande), diffuse enveloppée, biseaux lumineux | `tests/shader_safety.test.ts` + build 4,65 s |
| ART-03 | H4.2 | FIXED | `src/render/AtmosphereMesh.ts` | Halo Rayleigh azur éclatant + 22 grappes de nuages blancs cotonneux 3D (`InstancedMesh`) | `tests/shader_safety.test.ts` + build 4,65 s |
| ART-04 | H4.3 | FIXED | `src/render/BiomePropsMesh.ts` | Décors miniatures arrondis (cristaux azur, collines lavande, neige nacrée, bassins corail fumants, bosquets émeraude, dunes dorées) + 14 planeurs/oiseaux blancs | `tests/shader_safety.test.ts` + build 4,85 s |
| ART-05 | H4.4a/b | FIXED | `src/render/BuildingFactory.ts`, `buildings/*Models.ts` | Maquettes céramique crème / sarcelle / corail terracotta / sauge / laiton, ombres indigo, panaches doux, accents Diorama sur 22 modèles | Tests 10/10 (`56/56` PASS), build 5,07 s |
| ART-06 | H4.5 | FIXED | `src/render/CameraRig.ts` | Dézoom caméra large (`19.5` adaptatif portrait, `min 9.8`, `max 38.0`, `title 18.5`, `tour 25.0`, `focusTile 15.2`) | `tests/shader_safety.test.ts` + build 4,92 s |
| BUG-39 | H2.6b | TODO | - | Contrats infinis : cooldowns 4 slots (`180–360` ticks), quota glissant `2`/faction/`360` ticks, purge expirés | - |
| BUG-40 | H2.6b | TODO | - | Prêts online débit réel `actual` + `acceptContract` refuse offre expirée | - |
| BUG-41 | H2.6b | TODO | - | `contractUidSeq` persisté, `minSurplusMW` si `power` absent, libellé FR, `eraCap = Math.min(5, era)` | - |
| BUG-42 | H5.1-bis | TODO | - | `ModalShell` portal `z-[100]` 4 safe areas + toutes modales fermables + `Dilemma`/`Ending` `z-[110]` | - |
| BUG-43 | H2.6a | FIXED | `src/data/factions_contracts.json`, `types.ts`, `save_manager.ts` | `loan_micro` `950 ₡`, 2e template T1 `vespera`, palette factions Diorama (`#F4BE6B`/`#6CE0FF`/`#E47B5B`), migration champs contrats | Tests 10/10 (`56/56` PASS), build 4,54 s |
| BAL-05 | H2.6a/b | TODO | - | Récompenses T1–T5 recalibrées + caps réputation Ère (`30/50/75/100`) + T1 ×0.5 en Ère 2+ | - |
| BAL-06 | H2.6b | TODO | - | Taxe de lancement `getLaunchCost` sur contrats + streak T1 plafonné à `+20 %` | - |
