# HELIOS GRID — Simulation Industrielle, Énergétique & Spatiale 3D

**HELIOS GRID** est une simulation industrielle, thermodynamique et énergétique temps réel sur une exoplanète **polyédrique de Goldberg exacte** (252 ou 362 tuiles), conçue en **100 % procédural** (géométries 3D multi-éléments, textures PBR Canvas2D avec normal maps de Sobel, shaders GLSL `highp`, audio Web Audio API génératif avec réverbération stéréo) et optimisée pour **iOS Safari PWA à 60 FPS**.

## Jouer en ligne (GitHub Pages)

- **URL directe :** https://julau49.github.io/helios-grid/

### Installer sur iPhone / iPad (Mode PWA Plein Écran)
1. Ouvrir https://julau49.github.io/helios-grid/ dans **Safari**.
2. Toucher le bouton **Partager** (carré avec flèche vers le haut).
3. Choisir **Sur l'écran d'accueil** → **Ajouter**.
4. Lancer l'icône **HELIOS GRID** : le jeu s'exécute en plein écran (`standalone`, gestion des *safe areas* iOS, sauvegarde automatique double slot avec migration transparente + hors-ligne jusqu'à 12 h).

## Nouveautés majeures (v3.0 — Campagne & Systèmes Vivants)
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
npm run sim:balance  # Audit économique Monte-Carlo (300 runs)
npm run build        # Build production (base: './')
```

## Rapport d'équilibrage
Voir [docs/BALANCE_REPORT.md](docs/BALANCE_REPORT.md).
