# HARDENING_V4_STUDIO.md — CORRECTIFS STUDIO v4.0 (BUG-01 À BUG-32)

## RÈGLES D'EXÉCUTION
- Maximum 1 à 3 fichiers métier modifiés par micro-étape. Jamais de fusion entre deux sous-étapes dans un même commit.
- Avant chaque passage à l'étape suivante : `npm run typecheck && npm run test && npm run build` (0 erreur).
- Pour chaque bug logique/économique (`BUG-01` à `BUG-19`), test unitaire de régression réel dans `tests/hardening_v4.test.ts`.
- Mise à jour de `.antigravity/HARDENING_AUDIT.md`, `.antigravity/DEV_STATE.json` et `.antigravity/DEV_LOG.md`, puis commit atomique `fix(v4-X.Y): ...` à chaque sous-étape. Push sur `origin main` à la fin de chaque phase (`H1`..`H6`).
- Isolation stricte sur `Julau49/helios-grid`, compatibilité de sauvegarde préservée.

---

## PHASE H1 — PHYSIQUE ÉLECTRIQUE, RELIQUES & THERMODYNAMIQUE (VRAIE SIMULATION)

### Étape H1.1 — `src/engine/power_grid.ts`
- **BUG-01 (Fuite batterie relique RL-02) :** passer `relicMods.batteryNightMult` à `distributeBatteryStorage` pour utiliser exactement la même capacité que la phase d'agrégation (0 perte de charge fantôme entre ticks). Vérifier que `batteryNightMult` reste cohérent (ou renommer/documenter comme bonus de capacité & tenue nocturne conforme à `relics.json`).
- **BUG-02 (Vraies composantes connexes isolées) :** remplacer le pool global par un vrai BFS/DFS regroupant `builtIds` en composantes connexes `C_1..C_k`. Exécuter Dijkstra multi-sources, le calcul de `totalGrossDemandMW`, le stockage/charge/décharge batterie, le `smartLoadShed` (et le timer `blackout` par composante ou pondéré proprement), et la `cogeneration` **séparément par composante**. Un bâtiment sans aucun lien jusqu'à une source ou batterie doit avoir `tilePowerRatio = 0` sans drainer la grille principale, et une batterie déconnectée ne doit ni se charger ni se décharger sans fil.
- **BUG-03 (Délestage Intelligent & blackout) :** avec `smartLoadShed === true`, ne déclencher le blackout que si la demande de **Tier 1** elle-même ne peut pas être alimentée au-dessus de `brownoutRatioThreshold` pendant `brownoutTriggerTicks` (et non sur le ratio global incluant Tier 2/3 délestés). Unifier aussi la recharge pendant blackout sur `tickHourScale = 1 / 30` (au lieu de `1 / 60`).
- **BUG-04 (Orientation liens batterie & Q.G.) :** calculer `isBatteryCharging` / `isBatteryDischarging` sur l'état **avant** la mutation de fin de tick, et inclure le Q.G. (`hqTid`) comme batterie dans `flowKind` pour les liens directs.

### Étape H1.2 — `src/engine/production_engine.ts` + `src/engine/tech_engine.ts`
- **BUG-05 (Désync carburant Tokamak + mode Hélium-3) :** créer une étape de réservation/attribution cohérente du carburant `d2` (et mode alternatif `he3` si `doc_cryo_he3_fusion` est débloqué ou si `d2` est vide et `he3` dispo, au coût équilibré dans `buildings.json`) partagée entre `power_grid.ts` et `production_engine.ts`. Si `N` Tokamaks se partagent un stock suffisant pour `k < N`, seuls `k` Tokamaks produisent des MW. Utiliser `levelOutputMult` (ou un facteur `levelFuelMult` cohérent) pour la consommation de carburant afin qu'un Tokamak NV.3 ne produise pas 3,3× MW gratuitement au même coût en `d2`.
- **BUG-06 (Anti-softlock Science `telemetry_lab`) :** quand le stock de `micro` atteint `0`, ne pas couper le `telemetry_lab` à `0 Ω/s` : le faire tourner en mode dégradé à `25 %` (`0.085 Ω/tick`) avec message explicite dans `diagnoseBuilding` (*« Ralenti (25 %) : Micro-Circuits épuisés — construisez une Fabrique µC »*).
- **BUG-07 (Relique RL-09 `repairDiscount` + modificateurs upgrade) :** brancher `getRelicModifiers(state).repairMult` dans `getRepairCost` (`tech_engine.ts`). Dans `getUpgradeCost`, accepter `state`/`mods` optionnellement pour appliquer `inflationDiscount` / `foundryCostMult` de façon cohérente (ou documenter clairement).
- **BUG-08 (Usure, drones & ordre déterministe) :** appliquer `integMult` et `heatMult` au taux de réparation des Hubs de Drones + ajouter un petit coût d'entretien en crédits (`droneRepairCostPerHP` dans `economy_config.json`) pour créer un vrai puits économique. Ne pas appliquer 100 % d'usure à un Tokamak à sec (`eff === 0`) ni tirer 100 % de la demande électrique sur une raffinerie bloquée par manque d'intrants (demande proportionnelle à `Math.max(0.2, inputRatio)`). Trier le parcours des bâtiments par catégorie (extracteurs -> raffineries -> labos/support) au lieu de l'ordre numérique de `tileId`.

### Étape H1.3 — `src/engine/thermal_engine.ts` + `src/data/economy_config.json` + `src/data/buildings.json`
- **BUG-09 (Relique RL-06 `heatReduction` + pression thermique crédible) :** brancher `getRelicModifiers(state).heatMult` dans `stepThermal`. Supprimer le refroidissement gratuit de `20 %` des Tours Cryo à `0 MW` (`Math.max(0, power.tilePowerRatio[tid])`), et diviser la puissance cryo uniquement sur le nombre de **tuiles bâties** dans le rayon (au lieu de `targets.length` rempli de cases vides). Recalibrer les paramètres thermiques (`heatOutput` / `ambientCool` / `globalHeatScale`) dans `economy_config.json` et `buildings.json` pour qu'une colonie industrielle dense (fonderies + Tokamaks non refroidis) dépasse réellement `50 %` global / `80°` local et rende la `cryo_tower` indispensable ! Brancher ou retirer proprement `globalAmbientDecay`.
- **BUG-10 (`ticksPerCycle = 180`, `storm_condenser` & `hv_pylon`) :**
  - Passer `ticksPerCycle` à `180` (3 min par rotation réelle, plus lisible sur iPhone) en ajustant `reqCyclesSurvived` de l'Ère 2 (`10` cycles ≈ `30 min` au lieu de `28` cycles = `84 min`) et en conservant le rythme par seconde de la production/économie.
  - Ne produire `he3` sur `storm_condenser` qu'avec un petit rendement nominal et un fort boost en tempête (mettre le texte de `tech_tree.json` en exacte cohérence).
  - Ajuster `hv_pylon` (`transmissionLossOverride: 0.032` avant `hv_cabling`, abaissé à `0.015` après) afin de ne pas rendre la tech `hv_cabling` obsolète avant même de la débloquer.
  - Rendre le revenu passif `basePassiveCreditsPerCycle` modeste (plafonner l'inflation par Ère et empêcher `doc_arb_transit_tax` d'exploser par `×2.8` en Ère 5) pour un vrai équilibre des puits de dépenses.

---

## PHASE H2 — MARCHÉ, DYSON, CAMPAGNE, ANOMALIES & SIMULATION

### Étape H2.1 — `src/engine/market_engine.ts` + `src/engine/dyson_engine.ts`
- **BUG-11 (Lancement `d2`, auto-vente RL-07 & saturation) :**
  - Dans `sellResource`, facturer réellement `launch.d2` (si `state.resources.d2 < launch.d2`, refuser proprement ou facturer un surcoût équivalent en crédits clairement affiché).
  - Lier `launchTaxD2PerUnit` proportionnellement dès `qty >= 10` (empêcher l'exploit de fractionnement en lots de `33`). Vérifier `power.tilePowerRatio > 0.25` pour le bonus de réduction du `launch_pad`.
  - Appliquer `relicMods.tradeMult` (RL-07) **à l'intérieur de `sellResource`** (source unique, couvre aussi `applyAutoSell`, en supprimant le double comptage dans `simulation.ts` `sell()`).
  - Lisser `satPenalty` pour qu'une vente modérée fasse bouger le cours sans écraser instantanément au prix plancher.
- **BUG-12 (Dyson progressif, RL-10 & blackout) :**
  - Brancher `getRelicModifiers(state).dysonCreditMult` (RL-10) dans `getDysonStageCost`.
  - Supprimer le `* 0.5` caché sur `minSurplusMW` (aligner exactement moteur, `economy_config.json` et UI).
  - Activer `state.dysonProgress` (contribution incrémentale) : ajouter `depositToDyson(state, mods)` permettant de livrer n'importe quelle quantité de ressources en stock vers le stade courant sans exiger `2 100 Si` en une seule fois dans `storageCap`. Conserver le déclenchement final de `advanceDyson` dès que les quotas `dysonProgress` + `credits` + `dysonSustainedTicks` sont complets.
  - Dans `stepDysonCheck`, exiger `power.blackoutRemainingSec === 0` pour incrémenter `dysonSustainedTicks`.
  - Rendre `power` obligatoire (ou sûr) dans `contributeToDyson` et afficher le vrai nom français (`ECONOMY_CONFIG.resources[res].name`) au lieu de `QCORE insuffisant`.

### Étape H2.2 — `src/engine/campaign_engine.ts` + `src/engine/anomaly_engine.ts` + `src/data/campaign_missions.json`
- **BUG-13 (Validation `survive_night_no_blackout` & `resolveCampaignChoice`) :**
  - Corriger le ternaire cassé de `survive_night_no_blackout` : `state.firstNightSurvived && (state.nightBlackoutsCount ?? state.stats.blackoutsCount) === 0 ? 1 : 0` (et suivre proprement un indicateur de nuit courante sans blackout afin que le joueur ne soit jamais bloqué définitivement s'il a eu un blackout plus tôt).
  - Dans `resolveCampaignChoice`, propager `revealedAnomalies` et `triggerIrisAurora` dans la valeur de retour ET les traiter dans `useGameStore.ts`.
  - Aligner la durée de l'éclipse (`eclipseDurationTicks` dans `economy_config.json` = `90`, cohérent avec le lore et `radio_narrative.json`).
  - Pour les missions avec `targetAnomalyId` (`m_1_09`, `m_2_07`, `m_3_06`), vérifier que cette anomalie précise est résolue (`state.anomalies[targetAnomalyId].status === 'resolved'`, et garantir que le `CIBLER` pointe dessus).
- **BUG-14 (Anomalies & textes missions) :**
  - Dans `resolveAnomalyChoice`, incrémenter `state.stats.totalCreditsSpent` quand `creditsDelta < 0`.
  - Corriger `campaign_missions.json` : typo `(-25 ou 50 %)` dans `m_1_06`, phrase `m_2_04` cohérente avec `hv_pylon` + `hv_cabling`, masquer la formule exacte secrète de la Fin C dans `m_5_08` (indice narratif sobre plutôt que seuil numérique en clair) et corriger `uiTarget` pour ouvrir directement le choix de fin (`mission_choice`).
  - Harmoniser l'unité thermique partout en `°C` (local `0–150 °C`) et `%` (signature thermique globale `0–100 %`) — retirer les `°K` incorrects.

### Étape H2.3 — `src/engine/simulation.ts`
- **BUG-15 (Premier crépuscule cassé à `tick === 1`) :** remplacer `s.sunAngle = (s.tick / ticksPerCycle) * Math.PI * 2` par un incrément relatif `s.sunAngle = (s.sunAngle + (Math.PI * 2) / ticksPerCycle) % (Math.PI * 2)` ! Calculer l'angle initial pour placer le Q.G. en fin de matinée avec environ **65 à 75 secondes** avant le premier coucher de soleil (selon `ticksPerCycle`).
- **BUG-16 (Double récompense Acte I, prêts hors-ligne & `starterBuildings`) :**
  - Supprimer la double distribution de `+440 ₡ / +40 Ω` dans `updateOnboardingStep` (la campagne `campaign_engine.ts` gère déjà ces jalons et leurs récompenses ; garder `onboardingStep` uniquement comme repère d'UI si encore utilisé).
  - Dans `applyOfflineCatchUp`, ne soustraire que `actual` (ce qui a réellement été débité) à `loan.remainingCredits`, simuler la rotation moyenne jour/nuit proprement (sans figer un seul angle arbitraire), et plafonner l'usure à des bornes douces.
  - Dans `createNewGameState`, assigner chaque bâtiment de `starterBuildings` à une tuile voisine libre respectant `preferredBiome` en priorité.
- **BUG-17 (Relais Laser, prestige, upgrade/demolish, `reqNoBlackout`) :**
  - Permettre aux Relais Laser de former une chaîne ou maillage (sans écraser le `linkedTileId` du premier pair au 3e relais).
  - Retirer le double appel `initCampaignState` / `ensureAnomaliesSeeded` dans `startPrestige`.
  - Dans `upgradeBuilding`, recalculer `lastPower` immédiatement et garder `integrity` inchangée à l'upgrade (ne pas réparer gratuitement à `100 %`).
  - Dans `demolishBuilding`, lire `def.upgradeCostMult` au lieu de `1 / 2.2 / 4.2` codés en dur.
  - Dans `checkEraTransitions`, lire réellement `reqNoBlackout` si défini.
  - Corriger `diagnoseBuilding` et `getPreviewDelta` pour afficher `°C` (local) et `%` (global), et intégrer l'avertissement `telemetry_lab` à sec (`25 %`).

---

## PHASE H3 — SIMULATEUR MONTE-CARLO HAUTE FIDÉLITÉ & CALIBRATION

### Étape H3.1 — `scripts/simulate_economy.ts`
- **BUG-18 (Simulateur triché / non représentatif) :**
  - Supprimer la fausse projection `stride = ticksPerCycle` qui sautait `inputs`, `heat`, `wear` et `sunAngle`. Remplacer par des appels réels à `sim.tick()` / simulation fidèle en `< 90 s`.
  - Corriger le bot : ne plus vendre `si`/`fe`/`h2o` dès qu'ils servent aux constructions/Dyson ; utiliser `depositToDyson` progressivement ; corriger l'inversion `aggressive` vs `prudent` ; ne plus plafonner artificiellement `buildPlan` à ~30 bâtiments ; réagir au `cryo_tower` dès `65 °C` local ou `45 %` global.
  - Restaurer le vrai code de sortie `process.exitCode = 1` si l'invariant 1 (softlock > 0 %) échoue (et afficher clairement `PASS` / `FAIL` / `OUT_OF_RANGE` pour les 6 invariants sans jamais masquer un `0/100 Dyson`).

### Étape H3.2 — Calibration honnête & `docs/BALANCE_REPORT.md`
- Lancer `npm run sim:balance`, max 3 itérations honnêtes dans `src/data/*.json` uniquement si nécessaire, vérifier Dyson atteignable, `22/22` bâtiments (dont `cryo_tower`), `8/8` ressources, et mettre à jour `docs/BALANCE_REPORT.md` avec médiane + P10/P90 et temps d'exécution.

---

## PHASE H4 — RENDU 3D, SHADERS, CAMÉRA & ANIMATIONS

### Étape H4.1 — `src/render/BuildingFactory.ts` + `src/render/buildings/IndustryModels.ts`
- **BUG-19 (Emissive qui ignore blackout / brownout / dégâts) :** `accentMesh` et `animMesh` lumineux (non solaires) en `THREE.MeshBasicMaterial` (ou shader `highp` dédié), afin que `setColorAt` pilote directement la vraie luminance émise.
- **BUG-20 (`gridMat` émissif constant jour/nuit) :** piloter l'`emissiveMap` des bâtiments industriels pour qu'elle s'allume côté nuit et s'éteigne en blackout (safe iOS).
- **BUG-21 (`aoMesh` & `levelRingMesh` effacés pendant une construction) :** découpler leur reconstruction de `bucketStaticChanged` et augmenter la capacité de `levelRingMesh` à `724` (`2 * 362`).
- **BUG-22 (`animMesh` décalé aux NV.2–3, `tiltSun`, `plumeMesh`, `regolith_extractor`, `dispose`) :** `lvlHeight` sur `animMesh` et `elevY`, base locale `(east, normal, north)` pour `tiltSun`, `plumeMesh` à ~15 Hz / caché si `eff <= 0.05` ou blackout, animation cohérente `regolith_extractor`, `.dispose()` sur tous les `InstancedMesh`.

### Étape H4.2 — `src/render/AtmosphereMesh.ts` + `src/render/SceneManager.ts` + `src/render/PlanetMesh.ts`
- **BUG-23 (Atmosphère inversée & indépendante de `dt`) :** Fresnel Rayleigh doux culminant à l'horizon puis s'estompant vers `0` sur le bord extérieur ; `dt` passé à `AtmosphereMesh.update(...)` avec facteurs `1 - Math.exp(-k * dt)`.
- **BUG-24 (Halos OLED iOS sans bloom + couture polaire) :** sprites halo additifs légers autour du Soleil / contraste émissif adapté en `bloomMode === 'direct'` ; bascule `abs(vCenterNormal.y) < 0.88` dans `perturbNormalAnalytic` ; retrait des libellés `°K` restants.

### Étape H4.3 — `src/render/PowerConduitSystem.ts` + `src/render/CameraRig.ts`
- **BUG-25 (Arcs laser antipodaux, brownout nodes & `dispose`) :** gestion stable de `a + b` norme `< 0.15`, teinte `nodeMat` ambre/rouge en brownout, `this.nodeMesh.dispose()`.
- **BUG-26 (Inertie `dt`, pinch->1 doigt & `viewOffset` dynamique) :** vélocité flick divisée par `dt` clampé, flag `justPinched`, ratio `offsetRatioY` paramétrable (`0.14` réduit / `0.24` déplié), `clearViewOffset()` dans `dispose()`.

---

## PHASE H5 — UI, THÈMES DÉBLOQUABLES, TACTILE iOS & STORE

### Étape H5.1 — `src/index.css` + `src/ui/TopTelemetryBar.tsx`
- **BUG-27 (Thèmes CSS réellement dynamiques) :** remplacer les hex codés en dur dans `.glass-tactical`, `.aero-card`, `.aero-card-amber`, `.aero-reticle`, `.seg-track` et `TopTelemetryBar.tsx` par `var(--hg-*)` (`apollo`, `aegis`, `vespera`, `iris`).
- **BUG-28 (Tactile `44×44 px` & suppression des 3 `rAF` React) :** boutons d'action plus confortables sans casser `360 px`, formats compacts lisibles, `useRollingNumber` via `ref.current.textContent` (zéro re-render React à 60 Hz).

### Étape H5.2 — `src/ui/TileInspectorSheet.tsx` + `src/ui/TopContextSlot.tsx`
- **BUG-29 (`useEffect` cassé & thèmes + tactile) :** dépendances `[selectedTileId]` uniquement, `var(--hg-*)`, `°C`, boutons `Crosshair`/`Close` `>= 40px`, prérequis `Extraction Profonde` explicite sur upgrade NV.2 -> NV.3 industrie, liaison `expanded` -> `CameraRig` `offsetRatioY`.
- **BUG-30 (`createPortal`, multi-objectifs & `m_5_08`) :** `createPortal(..., document.body)` pour la carte détail mission, progression multi-objectifs dans la pilule compacte, `var(--hg-*)`, boutons fermeture `>= 36px`, `uiTarget: 'mission_choice'` pour `m_5_08`.

### Étape H5.3 — `src/store/useGameStore.ts` (+ `src/ui/DysonModal.tsx` dépôt progressif)
- **BUG-31 (Erreurs exactes, resets complets, mode chaîne, sauvegarde thème) :** vrai message dans `upgrade()`, nettoyage timers/cooldowns/flags dans `startNewColony`/`resetSave`/`importBase64`, pose en mode `chainBuildMode` sans ouvrir la fiche, `saveGameState(s)` dans `setTheme`, teinte thème pour `onCargoLaunch`, gestion de `revealedAnomalies` / `triggerIrisAurora` dans `resolveMissionChoice`, dépôt progressif `depositToDyson` dans `DysonModal.tsx`.

---

## PHASE H6 — AUDIT FINAL, PROOFS, RELEASE v4.0.0 & DÉPLOIEMENT

### Étape H6.1 — Vérification Complète & `HARDENING_AUDIT.md`
- **BUG-32 (Nettoyage `package.json` / `index.html` / `README.md` & audit zéro régression) :** version `"4.0.0"`, alignement fond `#090C10` / `#EAE4D3`, retrait éventuel de `lucide-react` si inutilisé, vérification `public/icons/icon-192.png` & `icon-512.png`, tous `BUG-01..BUG-32` marqués `FIXED`, `npm run typecheck && npm run test && npm run sim:balance && npm run build`.

### Étape H6.2 — Release & Vérification GitHub Pages Live
- Mise à jour `README.md` et `.antigravity/DEV_STATE.json`, commit `release(v4.0.0): studio hardening — 32 correctifs audités & tests de régression`, `git push origin main`, suivi workflow GitHub Actions jusqu'à `success` + `HTTP 200` live.
