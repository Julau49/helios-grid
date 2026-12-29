# V6 VISUAL AUDIT — HELIOS GRID (`V6-1` à `V6-8`)

| Étape | Statut | Fichier(s) | Suppress./Refonte clé | Preuve |
|---|---|---|---|---|
| V6-1 | FIXED | `src/render/StylizedShader.ts` | Noise 3D Dave Hoskins, rampe peinte anti-marron, `BIOME_PALETTE`, `createDioramaGlowTexture()` | Créé + typecheck/test/build verts |
| V6-2 | FIXED | `src/render/PlanetMesh.ts` | Retrait `uSurfaceMap`/`uNormalMap`/`uRoughMap` & `sin*cos` magma, 6 shaders biome, ombres nuages, arêtes `0.06–0.11`, `aLocalPos` | Typecheck/test/build verts |
| V6-3a | FIXED | `src/render/AtmosphereMesh.ts` | Halo `edgeNv = sqrt(1 - ratio^2)` + voile `FrontSide`, nuages 3D `16×12` opaques `depthWrite: true`, aurores pastel | Typecheck/test/build verts |
| V6-3b | FIXED | `src/render/SceneManager.ts`, `src/render/ProceduralEnvMap.ts` | EnvMap indigo/crème/azur, couronne douce, `dispose()` de `haloTex`/`haloMat` | Typecheck/test/build verts |
| V6-3c | FIXED | `src/render/BiomePropsMesh.ts` | Retrait `Torus`/donuts, patates, escargot, pics acérés, bonhomme-de-neige, tige blanche ; miniatures `applyDioramaLight` | Typecheck/test/build verts |
| V6-4a | FIXED | `buildings/EnergyModels.ts`, `IndustryModels.ts`, `SupportModels.ts`, `HQCoreMesh.ts` | Retrait `hexFoundation` (22 modèles), modèles adoucis, Q.G. céramique/sarcelle/miel | Typecheck/test/build verts |
| V6-4b | FIXED | `src/render/BuildingFactory.ts` | Retrait 4 PBR `MeshStandardMaterial`/Sobel/`HG-05`, shader diorama unifié, plinthes fondues, solaires 2×3, fenêtres per-instance, halos iOS, vapeurs rondes | Typecheck/test/build verts |
| V6-5a | FIXED | `src/render/PowerConduitSystem.ts` | Conduits `NormalBlending` pastel-saturés non brûlés, perles rondes (`SphereGeometry`) | Typecheck/test/build verts |
| V6-5b | FIXED | `src/render/DysonRingMesh.ts` | Retrait `metalness: 0.88` / `toneMapped: false` / `emissiveIntensity: 2.3+`, céramique/laiton/saphir | Typecheck/test/build verts |
| V6-5c | FIXED | `src/render/ConstructionVFX.ts`, `WeatherVFX.ts`, `OrbitalEffects.ts` | Particules sphériques douces, échafaudage crème-aqua, météo ambre-corail pastel | Typecheck/test/build verts |
| V6-6a | FIXED | `src/engine/simulation.ts` | Fix `/cycle` → `/min` dans `getPreviewDelta`, ajout `getBuildingLiveStats` (22 bât. + Q.G.) | Typecheck/test/build verts |
| V6-6b | FIXED | `src/ui/TileInspectorSheet.tsx` | Bloc « Production & Flux » live (`/min`, `MW`, `°C`, effets, multiplicateurs, `nextLevelPreview`) | Typecheck/test/build verts |
| V6-6c | FIXED | `src/ui/TopContextSlot.tsx`, `src/ui/TerminatorClock.tsx` | Pilule mission lisible sans troncature sur 390 px, horloge compacte `J 57s`/`N 42s` | Typecheck/test/build verts |
| V6-7 | FIXED | `tests/visual_v6.test.ts` | Verrous statiques GLSL/PBR/`hexFoundation` + tests unitaires `getBuildingLiveStats` | Vitest vert |
| V6-8 | FIXED | `package.json`, `README.md`, `.antigravity/*` | Release `v6.0.0`, `typecheck && test && build`, push & GH Pages live | Release déployée (`8d715b8`) |
| V6.0.1 | FIXED | `PlanetMesh.ts`, `AnomalyMarkers.ts`, `OrbitalTrafficSystem.ts`, `DroneSwarmSystem.ts`, `AtmosphereMesh.ts`, `BiomePropsMesh.ts`, `ProceduralEnvMap.ts`, `App.tsx`, `tests/visual_v6.test.ts` | **Cause racine exacte** : `PlanetMesh.ts:262` déclarait `float patch = fbm3(...)` — mot réservé GLSL (`ERROR: 0:352: 'patch' : Illegal use of reserved word`). Renommé `mossPatch` + filet fallback `MeshLambertMaterial` (`verifyCompiled`) + retrait warning `sigmaRadians` (`0.045 -> 0.035`) + marqueurs d'anomalies gemme/halo plat sans tige + micro-satellites/drones arrondis + nuages crème doux + ondulations `regolith` adoucies | Capture Chrome headless + 0 erreur WebGL + Vitest |
