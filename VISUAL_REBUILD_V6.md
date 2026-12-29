# VISUAL_REBUILD_V6.md — Shaders Diorama Unifiés, Props, VFX & Production Live (v6.0)

Base : `v5.1.0` (`3bb5262`). Toutes les règles métier, `ModalShell.tsx`, `BUG-01..43`, `BAL-01..06`, `CameraRig.ts` (`19.5` / `maxRadius: 38`), sauvegardes, campagne 44 missions et contrats anti-farm sont préservés intégralement.

## Blocs
- **V6-1** : Noyau shader diorama partagé `src/render/StylizedShader.ts` (`STYLIZED_NOISE_GLSL`, `STYLIZED_LIGHTING_GLSL`, `BIOME_PALETTE`, `createDioramaGlowTexture()`).
- **V6-2** : Vrais shaders illustrés continus par biome dans `src/render/PlanetMesh.ts` (`regolith`, `silicon_crater` eau/caustiques, `geothermal_rift` calderas calmes sans `sin*cos`, `cryo_pole`, `basalt_plateau`, `stratosphere_peak`, arêtes discrètes, ombres de nuages, anneau de surchauffe fin, `aLocalPos`).
- **V6-3** : `AtmosphereMesh.ts` (halo collé au limbe `edgeNv = sqrt(1 - ratio^2)` + voile `FrontSide` + nuages 3D opaques lisses `16×12`), `SceneManager.ts` (cleanup `haloSprite` + couronne douce), `ProceduralEnvMap.ts` (indigo/crème/azur), `BiomePropsMesh.ts` (refonte totale zéro donut/patate/escargot).
- **V6-4** : Suppression `hexFoundation` sur les 22 modèles (`EnergyModels.ts`, `IndustryModels.ts`, `SupportModels.ts`), refonte `HQCoreMesh.ts` (céramique/sarcelle/miel), shader unifié + plinthes fondues au biome + solaires 2×3 anti-moiré + fenêtres per-instance + halos additifs iOS + vapeurs rondes dans `BuildingFactory.ts`.
- **V6-5** : Conduits soyeux `NormalBlending` + perles rondes (`PowerConduitSystem.ts`), `DysonRingMesh.ts` (céramique/laiton/saphir), `ConstructionVFX.ts`, `WeatherVFX.ts`, `OrbitalEffects.ts`.
- **V6-6** : Fix `/min` (`×3`) + `getBuildingLiveStats` (`simulation.ts`), bloc « Production & Flux » live (`TileInspectorSheet.tsx`), résumé compact non tronqué (`TopContextSlot.tsx`).
- **V6-7** : Verrous qualité & tests unitaires (`tests/visual_v6.test.ts`).
- **V6-8** : Release `v6.0.0`, `typecheck && test && build`, push `origin main` et vérification GitHub Pages live.
