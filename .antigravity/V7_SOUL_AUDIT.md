# V7 SOUL AUDIT — HELIOS GRID (`v7.0.0`)

| Pilier | Sous-étape | Statut | Fichier(s) | Description / Preuve |
|---|---|---|---|---|
| V7-1 | V7-1 | FIXED | `src/render/StylizedShader.ts` | Palette Carte Postale Solaire, Golden Hour, `applyMoodGrade`, `paintedGrain` (72/72 tests + build verts) |
| V7-2 | V7-2 | FIXED | `src/render/PlanetMesh.ts` | `aNeighborBiomeColor`/`aNeighborIsWater`/`aNeighborIsGeo`, rivages/écume, fondu 25 %, bombement `+0.011`, grain tactile, `uGlobalHeat`/`uStormFactor` (72/72 tests) |
| V7-3 | V7-3a | FIXED | `src/render/ProceduralTextures.ts`, `src/render/SceneManager.ts` | Voie Lactée diagonale pastel, géante gazeuse cadrée portrait, lune croissant crème, poussière d'étoiles (72/72 tests) |
| V7-3 | V7-3b | FIXED | `src/render/AtmosphereMesh.ts` | Arche crépusculaire pêche-rosée, cumulus Ghibli balancés, `uGlobalHeat`/`uStormFactor` (72/72 tests) |
| V7-4 | V7-4a | FIXED | `src/render/BiomePropsMesh.ts` | Balancement vent vertex shader, vignettes asymétriques propres (72/72 tests) |
| V7-4 | V7-4b | FIXED | `src/render/LivingWorldSystem.ts`, `src/App.tsx` | Volées d'oiseaux ailés en V, mini-navettes actives, lucioles, satellites évolutifs Ère 1..5, bouffées (`visual_v6` 221 ms, 72/72 tests) |
| V7-5 | V7-5a | FIXED | `src/render/BuildingFactory.ts`, `src/render/HQCoreMesh.ts` | Ombres directionnelles, `easeOutBack`, jardins & lanternes nocturnes Q.G./bâtiments (72/72 tests) |
| V7-5 | V7-5b | FIXED | `src/render/PowerConduitSystem.ts`, `src/render/ConstructionVFX.ts` | Chemins pierre-crème ras du sol, faisceau doré soyeux & poussière crème-menthe (72/72 tests) |
| V7-5 | V7-5c | ALREADY_FIXED | `src/render/OrbitalEffects.ts`, `src/render/DysonRingMesh.ts` | Déjà en sphères douces + palette céramique/laiton/saphir/miel ACES-safe (zéro octaèdre, zéro `toneMapped: false`) |
| V7-6 | V7-6a | FIXED | `src/index.css`, `src/ui/TitleOverlay.tsx` | `--hg-font-display`, thème `apollo` Indigo/Or Crème, `.diorama-vignette`, affiche titre (72/72 tests) |
| V7-6 | V7-6b | FIXED | `src/ui/CrewAvatar.tsx`, `src/ui/TopContextSlot.tsx` | Portraits illustrés 4 voix, cartes radio chaleureuses, `Acte I · 1` (72/72 tests) |
| V7-6 | V7-6c | FIXED | `src/ui/TopTelemetryBar.tsx`, `src/ui/BottomDock.tsx` | Dock & barre haute pilules arrondies *Atlas Poétique*, couleurs `--hg-*` (72/72 tests) |
| V7-6 | V7-6d | FIXED | `src/ui/TerminatorClock.tsx`, `src/App.tsx` | Pilule `Jour/Nuit` douce, `.diorama-vignette`, fondu `opacity` + `invisible` orbite libre (72/72 tests) |
| V7-7 | V7-7 | FIXED | `src/audio/SoundEngine.ts` | Timbres kalimba / boîte à musique / Rhodes feutré (72/72 tests) |
| V7-8 | V7-8 | FIXED | `tests/soul_v7.test.ts`, `package.json`, `README.md`, `.antigravity/*` | Audit GLSL ES 1.00, capture Chrome headless `390×844`, release `v7.0.0` & déploiement GH Pages |
