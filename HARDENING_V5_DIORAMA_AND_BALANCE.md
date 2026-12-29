# HARDENING_V5_DIORAMA_AND_BALANCE.md — v5.0 (HARDENING + REBALANCE + DIORAMA)

## CONSTATS & OBJECTIFS
1. Éviter toute fin de partie en 25 min et tout saut direct **Ère 2 → Ère 4** (`BAL-01..04`).
2. Corriger tous les bugs techniques/économiques/Prestige-1 (`BUG-01..BUG-38`, avec vérification `ALREADY_FIXED + TESTED` pour les items déjà résolus sur `v4.0`).
3. Refondre entièrement la direction artistique vers **« Diorama Peint & Doux »** (`ART-01..ART-06`) avec un **dézoom caméra nettement plus large** (sans changer la taille géométrique de la planète).

## RÈGLES
- 1 à 3 fichiers métier modifiés par micro-étape, commit atomique `fix(v5-X.Y): ...` après `typecheck && test && build`.
- Tests de régression dans `tests/hardening_v5.test.ts` (et couverture vérifiée de `BUG-01..19`, `BUG-33..38`, `BAL-01..04`).
- Push sur `origin main` à la fin de chaque phase (`H1`..`H6`). Isolation stricte `Julau49/helios-grid`.

## PHASES
- **H1 (`BUG-01..10`)** : Audit + vérification par tests v5 des correctifs `power_grid.ts`, `production_engine.ts`, `tech_engine.ts`, `thermal_engine.ts`, `economy_config.json`, `buildings.json`.
- **H2.1–H2.3 (`BUG-11..17`)** : Vérification + tests v5 de `market_engine.ts`, `dyson_engine.ts`, `campaign_engine.ts`, `anomaly_engine.ts`, `simulation.ts`, `campaign_missions.json`.
- **H2.4 (`BUG-33..38`)** : Correctifs issus de la vraie sauvegarde Prestige 1 (`tidally_locked` face ensoleillée, `masteryCompleted` reporté au Prestige, purge/déduplication contrats offline, choix explicite de fin au Prestige).
- **H2.5 (`BAL-01..04`)** : Verrou strict `1 Ère = 1 Acte`, climax dynamiques déclenchés à l'entrée en mission (`m_2_09`, `m_3_09`, `m_4_07`), courbe multi-heures (`tech_tree.json`, `buildings.json`, `economy_config.json`, `campaign_missions.json`), tests anti-skip & anti-25-min.
- **H3 (`BUG-18`)** : Simulateur Monte-Carlo haute fidélité jouant la vraie campagne (`BAL-01..03`) + `docs/BALANCE_REPORT.md`.
- **H4 (`ART-01..06`, `BUG-19..26`)** : Refonte graphique complète « Diorama Peint & Doux » :
  - `H4.1` : `ProceduralTextures.ts` + `SceneManager.ts` (indigo velouté `#0F1D3A`, éclairage doux, textures gouache/céramique, halo solaire OLED iOS).
  - `H4.2` : `PlanetMesh.ts` + `AtmosphereMesh.ts` (palette pastel-vibrante 6 biomes, biseau cristallin doux, nuit lisible miel/aqua, halo Rayleigh azur éclatant, **nuages blancs cotonneux 3D `InstancedMesh`**).
  - `H4.3` : `BiomePropsMesh.ts` (arbres ronds/pins, dunes douces, cristaux lisses, icebergs doux, bassins corail, sommets lavande, **planeurs/oiseaux miniatures**).
  - `H4.4` : `BuildingFactory.ts` + `buildings/*.ts` (maquettes céramique crème / sarcelle côtier / corail terracotta / sauge / laiton mat, ombres indigo douces, Ascenseur Orbital élégant).
  - `H4.5` : `CameraRig.ts` + `PowerConduitSystem.ts` (**dézoom fort** : défaut `19.5` adaptatif portrait, `minRadius = 9.8`, `maxRadius = 38.0`, `titleDrift = 18.5`, `orbitalTour = 25.0`, rubans aqua-miel soyeux).
- **H5 (`BUG-27..31`)** : Thème `apollo` indigo doux & crème chaleureuse (`index.css`, `TopTelemetryBar.tsx`, `TileInspectorSheet.tsx`, `TopContextSlot.tsx`, `useGameStore.ts`, `DysonModal.tsx` — sans `backdrop-filter`).
- **H6 (`BUG-32`)** : Version `5.0.0`, `index.html` `#0F1D3A`/`#F7F3EA`, audit 48/48 items, `README.md`, release & vérification GitHub Pages live.


---

## Addendum v5.1 — Contrats Anti-Farm (`H2.6`) & Modales Fermables (`H5.1-bis`)

- **H2.6a (`BUG-43`, `BAL-05`)** : Recalibrage `factions_contracts.json` (`loan_micro` → `950 ₡`, 2e template T1 `vespera`, palette Diorama `#F4BE6B`/`#6CE0FF`/`#E47B5B`, récompenses T1 `180–340 ₡` / `8–22 Ω` / `+2..+4`, pente lissée T2–T5), champs optionnels `GameState` (`contractUidSeq`, `contractSlotCooldowns`, `contractDeliveryLog`) + migration douce `save_manager.ts`.
- **H2.6b (`BUG-39`, `BUG-40`, `BUG-41`, `BAL-05`, `BAL-06`)** : 4 slots à cooldown (`180–360` ticks), quota glissant `2` livraisons/faction/`360` ticks, purge offres expirées, débit prêt réel (`actual`), refus `acceptContract` expiré, `contractUidSeq` persisté, `minSurplusMW` sans `power` refusé, `eraCap = Math.min(5, state.era)`, caps de réputation par Ère (`30/50/75/100` + `aegisRepCap 70`), rendement décroissant T1 ×0.5 en Ère 2+, taxe de lancement `getLaunchCost` sur volume expédié, streak T1 plafonné à `+20 %`.
- **H2.6c** : Affichage cooldowns `MM:SS`, quota faction, cap réputation et taxe de lancement dans `ContractsModal.tsx` + cohérence `useGameStore.ts`.
- **H5.1-bis (`BUG-42`)** : `src/ui/ModalShell.tsx` (`createPortal` `z-[100]`, 4 safe areas iOS, `×` 44×44 px, corps scrollable isolé, footer `FERMER`, `Escape`), migration de toutes les modales hors header, `DilemmaModal` / `EndingCinematicModal` en portal `z-[110]`, barres permanentes ≤ `z-40`.
- **H6-delta** : Tests `BUG-39..42` & `BAL-05..06` dans `tests/hardening_v5.test.ts`, simulation `sim:balance`, release `v5.1.0` et déploiement GitHub Pages live.
