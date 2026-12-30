# SOUL_REBUILD_V7.md — v7.0.0 (« Âme, Vie & Diorama Habité »)

Objectif : transformer `helios-grid` en un jeu diorama vivant, chaleureux, poétique et unifié (esprit *Dorfromantik* × *Monument Valley* × *Timber Hearth* / *Le Petit Prince*), sans casser la logique métier, les sauvegardes, `CameraRig.ts`, `ModalShell.tsx` ni les verrous iOS Safari 60 FPS.

## Piliers (1 à 2 fichiers métier par commit atomique, `typecheck && test && build` vert)
1. **V7-1 — Harmonie Chromatique, Golden Hour & Grain Peint** (`src/render/StylizedShader.ts`)
   - Palette unifiée « Carte Postale Solaire » (`BIOME_PALETTE`)
   - Lumière Golden Hour pêche-or-rosé + ombres pervenche-indigo vivantes + `applyMoodGrade(col, sunDot, globalHeat, stormFactor)`
   - Grain tactile gouache/céramique `paintedGrain(p)` atténué par distance caméra
2. **V7-2 — Frontières Organiques entre Biomes & Relief Vivant** (`src/render/PlanetMesh.ts`)
   - Attributs de transitions réelles par voisin (`aNeighborBiomeColor`, `aNeighborIsWater`, `aNeighborIsGeo`)
   - Rivage sablonneux + écume pastel animée, fondu doux 22–28 % entre biomes terrestres, lueur géothermique voisine, fini néon cyan
   - Variation tonale par tuile (`±3.5 %`), courbure bombée `+0.011`, chanfreins/jupes propres (`aAo 0.90–0.98` / `0.80–0.85`), ombres nuages, lueur village nocturne, uniformes `uGlobalHeat`/`uStormFactor`
3. **V7-3 — Ciel Habité & Cadré en Portrait** (`src/render/ProceduralTextures.ts`, `src/render/SceneManager.ts`, `src/render/AtmosphereMesh.ts`)
   - Nébuleuse Voie Lactée diagonale pastel `512×256` orientée pour portrait & écran titre
   - Géante gazeuse à anneaux pastel / croissant lunaire crème cadrés en portrait + voile poussière d'étoiles (~160 pts)
   - Atmosphère Ghibli : arche crépusculaire pêche-rosée, cumulus opaques balancés doucement, aurores pastel, `uGlobalHeat`/`uStormFactor`
4. **V7-4 — Micro-Vie & Kinetics** (`src/render/BiomePropsMesh.ts`, `src/render/LivingWorldSystem.ts` NOUVEAU)
   - Balancement vent dans le vertex shader de `BiomePropsMesh`, vignettes soignées (crête asymétrique, récifs pleins, dunes dégagées 72 %, bouquets multi-boules, blocs glace, calderas propres)
   - `LivingWorldSystem.ts` : volées d'oiseaux ailés en V (animation vertex), 2–12 mini-navettes de colonie le long des liens actifs, lucioles/pollen nocturnes, satellites miniatures évolutifs Ère 1..5, bouffées d'atmosphère
5. **V7-5 — Bâtiments Habités, Chemins de Colonie & Juice Tactile** (`src/render/BuildingFactory.ts`, `src/render/HQCoreMesh.ts`, `src/render/PowerConduitSystem.ts`, `src/render/ConstructionVFX.ts`, `src/render/OrbitalEffects.ts`, `src/render/DysonRingMesh.ts`)
   - Ombres de contact directionnelles (`aoMesh` décalée `-sunTangent * 0.045`), touches de vie (mini-jardins sauge & lanternes de quai nocturnes), micro-rebond `easeOutBack` à la pose
   - Trottoir/fil de service pierre-crème sous les conduits actifs
   - `ConstructionVFX` poussière crème-menthe + faisceau doré soyeux ; Q.G. jardins & lueur miel nocturne
6. **V7-6 — UI « Atlas Poétique »** (`src/index.css`, `src/ui/TitleOverlay.tsx`, `src/ui/CrewAvatar.tsx` NOUVEAU, `src/ui/TopTelemetryBar.tsx`, `src/ui/TopContextSlot.tsx`, `src/ui/BottomDock.tsx`, `src/ui/TileInspectorSheet.tsx`)
   - `--hg-font-display` chaleureuse arrondie, `font-telemetry` réservée aux chiffres
   - Thème `apollo` Encrier Indigo Velouté & Or Crème (`#102042`/`#182B52`/`#F5C36E`/`#FAF4E8`), coins `16/14/12px`, reflet interne doux, `.diorama-vignette`, zéro `aero-reticle` agressif
   - Écran titre affiche poétique, portraits SVG `CrewAvatar.tsx` (Elena, Kaelen, Marek, I.R.I.S.), badges humains (`Acte I · 1`, `Jour 54s`), mode orbite libre avec fondu doux
7. **V7-7 — Finition Sonore Chaleureuse** (`src/audio/SoundEngine.ts`)
   - Timbres boîte à musique / kalimba / Rhodes feutré (tap doux filtré, arpège 2 notes + pouf feutré, carillon pentatonique majeur, toc sourd grave)
8. **V7-8 — Audit, Tests GLSL & Déploiement `v7.0.0`** (`tests/soul_v7.test.ts`, `package.json`, `README.md`, `.antigravity/*`)
   - Compile-safety GLSL ES 1.00 sur tous les shaders, zéro `new THREE.` dans `update()`, zéro `backdrop-filter`/`HalfFloatType` ajouté, vérif Chrome headless portrait `390×844` (0 erreur WebGL), push & GH Pages live.
