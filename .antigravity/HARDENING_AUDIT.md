# HARDENING AUDIT v4.0 — HELIOS GRID (`BUG-01` à `BUG-32`)

| ID | Phase | Statut | Fichier(s) & lignes modifiées | Résumé du diff | Test / Vérification |
|---|---|---|---|---|---|
| BUG-01 | H1.1 | FIXED | `src/engine/power_grid.ts:46,456-481` | `batteryNightMult` (`rel_zero_capacitor`) transmis à `distributeBatteryStorage` (zéro clipping) | `tests/hardening_v4.test.ts` (BUG-01) |
| BUG-02 | H1.1 | FIXED | `src/engine/power_grid.ts:189-374` | Partition BFS en vraies composantes connexes isolées (Dijkstra, batteries, cogen, charge/décharge) | `tests/hardening_v4.test.ts` (BUG-02) |
| BUG-03 | H1.1 | FIXED | `src/engine/power_grid.ts:11,303-321,419-443` | `smartLoadShed` déclenche blackout uniquement si Tier 1 en défaut ; `TICK_HOUR_SCALE = 1/30` unifié | `tests/hardening_v4.test.ts` (BUG-03) |
| BUG-04 | H1.1 | FIXED | `src/engine/power_grid.ts:335-338,383-408` | `compIsCharging`/`compIsDischarging` calculés avant mutation + Q.G. inclus dans `isBatFlag`/`flowKind` | `tests/hardening_v4.test.ts` (BUG-04) |
| BUG-05 | H1.2 | FIXED | `src/engine/production_engine.ts:22-71,182-194`, `src/engine/simulation.ts:154-174` | `allocateTokamakFuel` partagé D₂/He³, facteur `levelOutputMult` | `tests/hardening_v4.test.ts` (BUG-05) |
| BUG-06 | H1.2 | FIXED | `src/engine/production_engine.ts:195-218`, `src/engine/simulation.ts:670-677` | `telemetry_lab` dégradé à 25 % sans `micro` + message `diagnoseBuilding` | `tests/hardening_v4.test.ts` (BUG-06) |
| BUG-07 | H1.2 | FIXED | `src/engine/tech_engine.ts:2,237-285` | `getRepairCost` inclut `rel_alloy_stamp`, `getUpgradeCost` accepte `state`/`mods` | `tests/hardening_v4.test.ts` (BUG-07) |
| BUG-08 | H1.2 | FIXED | `src/engine/production_engine.ts:73-145,253-279`, `src/engine/power_grid.ts:173-192` | Tri déterministe, drones (`integMult`/`heatMult`/coût ₡), Tokamak à sec 0.2x usure, demande proportionnelle `max(0.2, inputRatio)` | `tests/hardening_v4.test.ts` (BUG-08) |
| BUG-09 | H1.3 | FIXED | `src/engine/thermal_engine.ts:25-120`, `src/data/economy_config.json`, `src/data/buildings.json` | RL-06 `heatMult`, Tour Cryo 0 MW = 0 froid, division sur tuiles bâties, `globalAmbientDecay` actif, calibration surchauffe cluster | `tests/hardening_v4.test.ts` (BUG-09) |
| BUG-10 | H1.3 | FIXED | `src/data/economy_config.json`, `src/data/buildings.json`, `src/engine/power_grid.ts:216-220`, `src/engine/production_engine.ts:157,231-233`, `src/engine/types.ts` | `ticksPerCycle=180`, Ère 2 `10` cycles, `storm_condenser` `he3=0.0015` (×4 tempête), `hv_pylon` `0.032`→`0.015` après `hv_cabling` | `tests/hardening_v4.test.ts` (BUG-10) |
| BUG-11 | H2.1 | FIXED | `src/engine/market_engine.ts:40-44,86-187`, `src/engine/simulation.ts:176,483-496` | Taxe D₂ dès `qty>=10`, surcoût réel si D₂=0, `launch_pad` alimenté, RL-07 unique dans `sellResource` (`applyAutoSell`), `satPenalty` lissé | `tests/hardening_v4.test.ts` (BUG-11) |
| BUG-12 | H2.1 | FIXED | `src/engine/dyson_engine.ts:10-128`, `src/engine/simulation.ts:538-544` | RL-10 dans `getDysonStageCost`, retrait `*0.5` sur `minSurplusMW`, `depositToDyson` incrémental, blocage blackout, noms FR | `tests/hardening_v4.test.ts` (BUG-12) |
| BUG-13 | H2.2 | FIXED | `src/engine/campaign_engine.ts:4,132-136,193-204,274-335` | `survive_night_no_blackout` corrigé, `resolveCampaignChoice` propage `revealedAnomalies`/`triggerIrisAurora`, éclipse `90s`, `targetAnomalyId` vérifié | `tests/hardening_v4.test.ts` (BUG-13) |
| BUG-14 | H2.2 | FIXED | `src/engine/anomaly_engine.ts:114-119`, `src/data/campaign_missions.json`, `src/engine/narrative_types.ts:65`, `src/data/dilemmas.json`, `tests/mission_clarity.test.ts` | `totalCreditsSpent` anomalies, typos `m_1_06`/`m_2_04`/`m_2_05` (`°C`), Fin C discrète, `uiTarget: mission_choice`, `%` dans `dilemmas.json` | `tests/hardening_v4.test.ts` (BUG-14) + `tests/mission_clarity.test.ts` |
| BUG-15 | H2.3 | FIXED | `src/engine/simulation.ts:144-156,796-805`, `src/engine/types.ts:156` | `sunAngle` relatif (fin saut tick 1), ~70s avant 1er coucher, `nightBlackoutsCount` suivi par nuit | `tests/hardening_v4.test.ts` (BUG-15) |
| BUG-16 | H2.3 | FIXED | `src/engine/simulation.ts:253-286,808-830,854-872` | Fin double récompense onboarding, prêts hors-ligne exacts (`actual`), `starterBuildings` sur `preferredBiome` | `tests/hardening_v4.test.ts` (BUG-16) |
| BUG-17 | H2.3 | FIXED | `src/engine/simulation.ts:365-450,584-592,684,739,842` | 3e relais laser préserve paire 1-2, fin double init prestige, upgrade sans réparation gratuite, demolish `upgradeCostMult`, `reqNoBlackout`, `°C` | `tests/hardening_v4.test.ts` (BUG-17) |
| BUG-18 | H3.1 | FIXED | `scripts/simulate_economy.ts:1-405`, `docs/BALANCE_REPORT.md` | Simulation 100 % réelle (`sim.tick()` sans raccourci), bots honnêtes (`depositDyson`, `cryo_tower` 65°C/45%, `aggressive` vs `prudent`, priorité Si), vrai `exitCode=1` si softlock, médiane+P10/P90 | `SIM_RUNS=3 npx tsx scripts/simulate_economy.ts` (9/9 Dyson, 0/9 softlock, 22/22 blds, 8/8 res, 44.66s) |
| BUG-19 | H4.1 | TODO | - | `accentMesh`/`animMesh` lumineux en `MeshBasicMaterial` (blackout/brownout/dégâts visibles) | - |
| BUG-20 | H4.1 | TODO | - | `gridMat` émissif modulé jour/nuit et éteint en blackout | - |
| BUG-21 | H4.1 | TODO | - | `aoMesh` & `levelRingMesh` découplés de `bucketStaticChanged`, capacité `724` | - |
| BUG-22 | H4.1 | TODO | - | `lvlHeight` sur `animMesh`/`elevY`, base locale `tiltSun`, `plumeMesh` 15 Hz, `regolith_extractor`, `.dispose()` | - |
| BUG-23 | H4.2 | TODO | - | Fresnel Rayleigh atmosphère corrigé + `dt` exponentiel dans `AtmosphereMesh.update` | - |
| BUG-24 | H4.2 | TODO | - | Halos additifs iOS sans bloom + `vCenterNormal` dans `perturbNormalAnalytic` + `°C` | - |
| BUG-25 | H4.3 | TODO | - | Arcs laser antipodaux stables, teinte `nodeMat` brownout, `nodeMesh.dispose()` | - |
| BUG-26 | H4.3 | TODO | - | Vélocité flick par vrai `dt`, flag `justPinched`, `offsetRatioY` dynamique, `clearViewOffset()` | - |
| BUG-27 | H5.1 | TODO | - | Variables CSS `--hg-*` dans `index.css` et `TopTelemetryBar.tsx` (4 thèmes actifs) | - |
| BUG-28 | H5.1 | TODO | - | Boutons tactiles confortables, KPI compacts sans coupure, `useRollingNumber` via `ref` (0 re-render React) | - |
| BUG-29 | H5.2 | TODO | - | `useEffect` `[selectedTileId]` seul, thèmes CSS, `°C`, boutons `>= 40px`, prérequis `Extraction Profonde`, `offsetRatioY` | - |
| BUG-30 | H5.2 | TODO | - | `createPortal` détail mission, multi-objectifs pilule, thèmes CSS, fermeture `>= 36px`, `mission_choice` | - |
| BUG-31 | H5.3 | TODO | - | Erreurs exactes `upgrade()`, resets complets, mode chaîne sans ouvrir fiche, `saveGameState` `setTheme`, `DysonModal` dépôt progressif | - |
| BUG-32 | H6.1 | TODO | - | Version `4.0.0`, fond `index.html`, nettoyage `lucide-react` inutilisé, icônes PWA, audit complet zéro régression | - |
