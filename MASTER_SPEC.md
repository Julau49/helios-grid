# MASTER_SPEC.md — HELIOS GRID (V4 FULL-AUTOPILOT — iOS PWA / GITHUB PAGES)

## 0. RÈGLES D'OR, SÉCURITÉ GITHUB & PROTOCOLE ANTI-COUPURE (OBLIGATOIRE)

Architecte principal, directeur artistique 3D/Shaders, game designer économique et développeur senior de **HELIOS GRID**.

Interdictions absolues :
- Aucun placeholder, aucun `TODO`, aucune fonction vide, aucune donnée factice.
- Aucun chiffre économique codé en dur dans `src/engine/` : 100 % des paramètres vivent dans `src/data/*.json`.
- Aucun asset externe dépendant d'URL tierces : 100 % procédural (géométrie 3D, textures PBR Canvas2D, shaders GLSL, audio Web Audio API).
- Aucune géométrie « programmer art » simpliste (pas de simples cubes/cylindres bruts non texturés) et aucun bloom néon aveuglant.
- Intégralité de l'interface, des événements et des textes en français (ton hard sci-fi crédible, sobre, précis).

### Règle de Sécurité GitHub Stricte (Isolation Absolue des Autres Dépôts)
- Travailler exclusivement dans un **nouveau dépôt dédié** (nom souhaité : `helios-grid`).
- **INTERDICTION FORMELLE** de modifier, supprimer, réinitialiser ou pousser sur un quelconque autre dépôt existant du compte GitHub de l'utilisateur.
- Vérifier si `helios-grid` existe déjà sur le compte (`gh repo view <owner>/helios-grid`). S'il existe déjà, choisir automatiquement un nom libre (`helios-grid-game`, `helios-grid-app`, etc.).
- Créer le nouveau dépôt en mode **public** (requis pour GitHub Pages gratuit) et configurer uniquement `origin` sur ce nouveau dépôt.

### Protocole de Sauvegarde Atomique au Fil de l'Eau
Maintenir trois fichiers dans `.antigravity/` :
1. `.antigravity/DEV_STATE.json`
2. `.antigravity/DEV_LOG.md`
3. `.antigravity/FILE_MANIFEST.json`

Cycle strict :
1. Lire `DEV_STATE.json` et `DEV_LOG.md`.
2. Écrire des fichiers complets et propres.
3. Vérifier obligatoirement : `npm run typecheck && npm run build` (+ `npm run test` dès la Phase 1).
4. Mettre à jour `.antigravity/` puis commit Git atomique.
5. À la fin de chaque Phase majeure (0..9), exécuter `git push origin main`.

## 1. STACK TECHNIQUE, CIBLAGE iOS PWA 60 FPS & GITHUB PAGES
- Vite 6 + TypeScript (`strict: true`, `noUnusedLocals: true`, `noImplicitAny: true`).
- Three.js (WebGL2 avec détection HDR `HalfFloatType` et fallback automatique iOS Safari `UnsignedByteType` / direct render) + Post-processing (`EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, `ACESFilmicToneMapping`).
- React 19 + Tailwind CSS v4 (`@tailwindcss/vite`) + Zustand (`subscribeWithSelector`, snapshot throttlé à 4 Hz max).
- Vitest + `tsx` (`npm run sim:balance`).
- `vite.config.ts` avec `base: './'`.
- `.github/workflows/deploy.yml` sur push `main`.
- PWA iOS (`manifest.webmanifest`, icônes PNG 192/512, safe areas, anti-rebond, DPR adaptatif, zéro allocation dans `requestAnimationFrame`).
- Double slot de sauvegarde (`helios_save_v4_a`, `helios_save_v4_b`) + checksum + export/import Base64 + Offline Catch-Up 12 h.

## 2. DIRECTION ARTISTIQUE & PIPELINE 3D PRODUCTION-GRADE
Thème : « Solarpunk Brutaliste & Télémétrie Orbitale ».
Palette : Vide `#05070C`, Acier `#1A1E26`/`#2A313D`, Régolithe `#72492E`, Silicium `#3A4E63`/`#7FD8FF`, Glace `#9AD1E8`–`#E2F6FF`, Magma `#FF4D00`, Solaire `#FFB703`, Cyan `#00E5FF`, Alerte `#FF1E42`, Émeraude `#00FF9D`, Verre HUD `rgba(8,13,22,0.78)`.
- `ProceduralTextures.ts` : Canvas2D 512×512 avec Sobel normal maps (`albedoMap`, `normalMap`, `roughnessMap`, `emissiveMap`) pour Acier Riveté, Photovoltaïque, Grilles/Fenêtres Nocturnes, Surface Planétaire.
- `SceneManager.ts` : détection WebGL2 / `EXT_color_buffer_half_float` / `EXT_color_buffer_float`, selective bloom HDR (`threshold 1.08, strength 0.58, radius 0.42`), fallback LDR / direct render, `webglcontextlost`/`webglcontextrestored`.
- `planet_generator.ts` + `PlanetMesh.ts` : polyèdre dual de Goldberg exact (F=5 → 252 tuiles, F=6 → 362 tuiles), tri CCW strict, prismes biseautés fermés, `DataTexture` 512×1 RGBA, 4 overlays (`standard`, `thermal`, `power`, `biome`).
- `CameraRig.ts` : intersection analytique Rayon-Sphère + max `dot(P_hit, normal)`, tap < 8 px & < 280 ms, orbite inertielle, pinch-zoom, `slerp` cinématique.
- `AtmosphereMesh.ts` : Fresnel Rayleigh + nuages FBM + aurores boréales, `precision highp float;`.
- 22 bâtiments 3D détaillés multi-éléments (`EnergyModels`, `IndustryModels`, `SupportModels`), `InstancedMesh`, animations mobiles / vertex shader, construction laser 1,5 s, effet ville nocturne.
- `SoundEngine.ts` : Web Audio API 100 % procédural.

## 3. CONTRATS TYPESCRIPT FIGÉS (`src/engine/types.ts`)
Types : `ResourceId`, `BiomeId`, `FactionId`, `DoctrineId`, `OverlayMode`, `PriorityTier`, `TileData`, `BuildingInstance`, `PowerGridSnapshot`, `MarketEntry`, `ActiveContract`, `ActiveDilemma`, `GameState`.

## 4. SYSTÈMES ÉCONOMIQUES, SOLVEUR ÉLECTRIQUE EXACT & 22 BÂTIMENTS
- Solveur Dijkstra multi-sources par composante connexe avec pertes `lambda` (0.04 → 0.02 → 0.002) et Relais Laser (0 %).
- Batteries (rendement 85 %, 96 % avec tech) et délestage par `PriorityTier`.
- 8 ressources (T1: `fe`, `si`, `h2o`; T2: `tic`, `micro`, `d2`; T3: `qcore`, `he3`).
- 22 bâtiments (6 Énergie, 8 Extraction/Raffinage, 8 Support/Défense/Mégastructure).
- Marché Ornstein-Uhlenbeck, 3 factions (Hélios, Aegis, Vespera), thermodynamique locale/globale, maintenance manuelle + drones.

## 5. PROFONDEUR STRATÉGIQUE
- 5 Ères avec épreuves de transition.
- 3 Doctrines exclusives (Ère 2) : `heavy_industry`, `cryo_balance`, `orbital_arbitrage`.
- 24 dilemmes interactifs (`dilemmas.json`).
- Prestige / Nouvelles Exoplanètes (`balanced`, `tidally_locked`, `volcanic`, `cryo_desert`).

## 6. ARBRE DE COMPÉTENCES — 54 NŒUDS
5 branches × 9 + 9 Doctrine (3 par doctrine) dans `src/data/tech_tree.json`.

## 7. ERGONOMIE MOBILE iOS STRICTE (80 % PLANÈTE VISIBLE)
- TopTelemetryBar (4 KPIs + vitesse + mute, dépliable).
- BottomDock (5 boutons >= 44×44 px).
- DiegeticBadges world-space cliquables.
- TileInspectorSheet (max 42 % hauteur, preview delta MW/chaleur/prod).
- TechTreeModal (pan/pinch-zoom, onglets, preview avant achat).

## 8. SIMULATEUR MONTE-CARLO (`scripts/simulate_economy.ts`)
300 runs (100 Prudent / 100 Agressif / 100 Optimal, 22 h max) :
1. Softlock = 0 %
2. Ère 2 : 25–55 min
3. Ère 4 : 4–9 h
4. Dyson complété : 12–22 h
5. Absorption revenus : 65–85 % avant Ère 5
6. Toutes ressources (8) et tous bâtiments (22) utilisés
Max 3 itérations de calibration documentées dans `docs/BALANCE_REPORT.md`.

## 9. PHASES 0 À 9
Exécution autonome complète jusqu'au déploiement GitHub Pages vérifié (`https://<owner>.github.io/<repo>/`).
