# HELIOS GRID — Simulation Industrielle, Énergétique & Spatiale 3D

**HELIOS GRID** est une simulation industrielle, thermodynamique et énergétique temps réel sur une exoplanète **polyédrique de Goldberg exacte** (252 ou 362 tuiles), conçue en **100 % procédural** (géométries 3D multi-éléments, textures PBR Canvas2D avec normal maps de Sobel, shaders GLSL `highp`, audio Web Audio API génératif avec réverbération stéréo) et optimisée pour **iOS Safari PWA à 60 FPS**.

## Jouer en ligne (GitHub Pages)

- **URL directe :** https://julau49.github.io/helios-grid/

### Installer sur iPhone / iPad (Mode PWA Plein Écran)
1. Ouvrir https://julau49.github.io/helios-grid/ dans **Safari**.
2. Toucher le bouton **Partager** (carré avec flèche vers le haut).
3. Choisir **Sur l'écran d'accueil** → **Ajouter**.
4. Lancer l'icône **HELIOS GRID** : le jeu s'exécute en plein écran (`standalone`, gestion des *safe areas* iOS, sauvegarde automatique double slot avec migration transparente + hors-ligne jusqu'à 12 h).

## Nouveautés majeures (v7.0 — Âme, Vie & Diorama Habité)
- **Harmonie *Carte Postale Solaire* & frontières vivantes** (`StylizedShader.ts`, `PlanetMesh.ts`) : palette unifiée poudrée, lumière *Golden Hour* pêche-or-rosé, ombres pervenche-indigo vivantes, grain gouache discret, transitions réelles par voisin (rivages sablonneux, écume pastel animée, fondu doux 25 %, lueur géothermique voisine) et `applyMoodGrade`.
- **Ciel habité en portrait & atmosphère Ghibli** (`ProceduralTextures.ts`, `SceneManager.ts`, `AtmosphereMesh.ts`) : Voie Lactée diagonale pastel, géante gazeuse à anneaux et lune croissant crème cadrées en portrait, poussière d'étoiles orbitale, arche crépusculaire pêche et cumulus balancés.
- **Micro-vie & colonies habitées** (`LivingWorldSystem.ts`, `BiomePropsMesh.ts`, `BuildingFactory.ts`, `HQCoreMesh.ts`, `PowerConduitSystem.ts`, `ConstructionVFX.ts`) : végétation balancée par le vent, volées d'oiseaux ailés en V, mini-navettes sur les liens actifs, lucioles nocturnes, satellites évolutifs (Ère 1 → 5), ombres de contact directionnelles, rebond `easeOutBack`, mini-jardins sauge, lanternes de quai, chemins pierre-crème et poussière crème-menthe à la construction.
- **UI *Atlas Poétique* & audio chaleureux** (`index.css`, `TitleOverlay.tsx`, `CrewAvatar.tsx`, `TopContextSlot.tsx`, `BottomDock.tsx`, `SoundEngine.ts`) : typographie arrondie chaleureuse (chiffres en monospace tabulaire), Encrier Indigo & Or Crème, vignette douce, affiche titre étoilée, 4 portraits SVG illustrés, dock pilule, mode orbite libre en fondu doux et timbres kalimba / boîte à musique / Rhodes feutré.

## Nouveautés majeures (v6.0 — Shaders Diorama Unifiés & Production Live)
- **Noyau shader unifié (`StylizedShader.ts`)** : bruit 3D sphérique sans artefact Metal iOS (hash Dave Hoskins), rampe de couleur peinte anti-marron (ombres indigo veloutées, terminateur pêche-corail doux, AO indigo, contour Fresnel).
- **6 vrais shaders continus par biome** (`PlanetMesh.ts`) : dunes d'ocre & abricot, lagons azur à caustiques cellulaires animées et écume pastel, calderas volcaniques calmes domain-warpées, neige nacrée scintillante, terrasses émeraude & mousse, crêtes lavande à cimes rosées, ombres portées de nuages dérivantes et arêtes discrètes.
- **Atmosphère, décors, bâtiments & VFX cohérents** : halo Rayleigh collé géométriquement au limbe + voile `FrontSide`, nuages 3D opaques `16×12` sans vue rayons X, décors naturels miniatures sans artefact, suppression des socles épais au profit de plinthes basses fondues au biome, panneaux solaires saphir `2×3` anti-moiré, fenêtres nocturnes per-instance, halos additifs iOS doux, conduits `NormalBlending` pastel-saturés, Anneau de Dyson céramique/laiton/saphir et particules sphériques douces.
- **Télémétrie live des bâtiments & HUD compact** : bloc **« Production & Flux »** temps réel sur tous les bâtiments et le Q.G. (`MW`, pertes en ligne, batterie, productions/intrants en `/min` avec alerte famine, mode dégradé 25 % du labo, effets spéciaux, multiplicateurs actifs, aperçu niveau suivant), correction `/cycle` → `/min` et pilule mission non tronquée sur mobile 390 px.

## Nouveautés majeures (v5.0 — Diorama Peint & Doux, Anti-Skip & 38 Correctifs)
- **Direction artistique « Diorama Peint & Doux »** : ciel indigo velouté (`#0F1D3A`), lumière crème chaude & remplissage ciel bleu, 6 biomes pastel-vibrants (dunes dorées, lagons azur, bassins corail fumants, neige nacrée, bosquets émeraude, crêtes lavande), arêtes translucides lumineuses, **nuages blancs cotonneux 3D**, 14 planeurs/oiseaux planants, maquettes céramique crème / sarcelle / terracotta / laiton et **dézoom caméra large** adaptatif mobile portrait.
- **Courbe anti-skip `1 Ère = 1 Acte` & vrai rythme multi-heures** : aucune transition d'Ère possible sans achever le climax de l'Acte correspondant, événements climax réels déclenchés à l'entrée en mission, validation `firstNightSurvived` à l'aube, recalibrage `tech_tree.json` / `buildings.json` / `economy_config.json` / `campaign_missions.json` et simulation Monte-Carlo 100 % réelle jouant la campagne (Dyson 5/5 en 5,41 h, 0/9 softlock).
- **Correctifs Prestige & sauvegarde** : départ `tidally_locked` exclusivement sur la face ensoleillée, report de `masteryCompleted` au Prestige, purge/déduplication des contrats après absence hors-ligne, choix explicite de fin avant transit Prestige et **HUD Indigo doux & Crème** sans `backdrop-filter`.

## Hardening Studio (v4.0)
- **Simulation physique & économique fiabilisée** : vraies composantes connexes électriques isolées, délestage intelligent Tier 1, gestion complète D₂/He³ des Tokamaks, thermodynamique réaliste (Tours Cryo actives uniquement alimentées), taxe orbitale D₂ proportionnelle, dépôt incrémental vers l'Anneau de Dyson, cycles de 180 s et 100 % des reliques branchées.
- **Rendu 3D & tactile iOS durcis** : extinction réelle des bâtiments en blackout, hublots industriels jour/nuit, halo atmosphérique Rayleigh en cloche indépendant du taux de rafraîchissement, inertie caméra par vrai `dt`, anti-saut pinch, **4 thèmes HUD dynamiques** (`--hg-*`) et compteurs DOM sans re-render React.
- **Qualité & vérifications** : simulateur Monte-Carlo 100 % réel (`sim.tick()` sans raccourci), suite de régression dédiée (`tests/hardening_v4.test.ts`), espace mobile aéré (`TopContextSlot` exclusif) et **44 missions guidées**.

## Campagne & Systèmes Vivants (v3.0–v3.1)
- **Direction artistique NASA analogique** : instrumentation mate chanfreinée, icônes SVG sur mesure, horloge solaire du terminateur, mode **Orbite Libre** et **4 thèmes HUD débloquables**.
- **Campagne narrative en 5 Actes (44 missions)** : embranchements, jauges de confiance de l'équipage, opérations régionales dynamiques, **18 défis de maîtrise d'ingénierie** et **20 médailles d'orbite**.
- **Exploration & surprises planétaires** : balises d'anomalies et expéditions de drones avec scan conique, archives et **10 reliques permanentes**, trafic orbital évolutif, boucle équatoriale et phénomènes solaires exceptionnels.
- **Audio génératif adaptatif** : réverbération spatiale procédurale, nappe harmonique évoluant selon l'ère et les crises, signatures sonores dédiées aux événements narratifs et SFX mécaniques.

## Caractéristiques techniques
- **Topologie planétaire Goldberg duale exacte** : `F = 5` (252 tuiles : 12 pentagones + 240 hexagones) et `F = 6` (362 tuiles), orientation CCW stricte, sélection sphérique analytique Rayon-Sphère.
- **Solveur électrique Dijkstra multi-sources** : pertes en ligne par arête (`4 % → 2 % → 0,2 %`), Relais Laser Orbitaux (`0 %`), batteries (`85 % / 96 %`), délestage intelligent par priorité.
- **Profondeur stratégique** : 22 bâtiments 3D détaillés (3 niveaux) + Noyau Q.G., 8 ressources (3 tiers), marché Ornstein-Uhlenbeck, 3 factions (Hélios, Aegis, Vespera), 54 technologies, 3 Doctrines exclusives, 24 dilemmes, 5 Ères, Anneau de Dyson 3D en 5 stades et Prestige exoplanétaire.
- **Pipeline 3D blindé iOS Safari** : zéro dérivée écran instable, zéro `backdrop-filter`, rendu direct ACES Filmic sur iOS, zéro allocation `new THREE.*` dans les boucles `update()`.

## Commandes de développement

```bash
npm install
npm run dev          # Serveur local Vite
npm run typecheck    # Vérification TypeScript stricte
npm run test         # Tests unitaires Vitest
npm run sim:balance  # Audit économique Monte-Carlo 100 % réel (SIM_RUNS=3 pour 9 runs)
npm run build        # Build production (base: './')
```

## Rapport d'équilibrage
Voir [docs/BALANCE_REPORT.md](docs/BALANCE_REPORT.md).
