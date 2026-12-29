# HELIOS GRID — Simulation Industrielle, Énergétique & Spatiale 3D

**HELIOS GRID** est une simulation industrielle, thermodynamique et énergétique temps réel sur une exoplanète **polyédrique de Goldberg exacte** (252 ou 362 tuiles), conçue en **100 % procédural** (géométries 3D multi-éléments, textures PBR Canvas2D avec normal maps de Sobel, shaders GLSL `highp`, audio Web Audio API) et optimisée pour **iOS Safari PWA à 60 FPS**.

## Jouer en ligne (GitHub Pages)

- **URL directe :** https://julau49.github.io/helios-grid/

### Installer sur iPhone / iPad (Mode PWA Plein Écran)
1. Ouvrir https://julau49.github.io/helios-grid/ dans **Safari**.
2. Toucher le bouton **Partager** (carré avec flèche vers le haut).
3. Choisir **Sur l'écran d'accueil** → **Ajouter**.
4. Lancer l'icône **HELIOS GRID** : le jeu s'exécute en plein écran (`standalone`, gestion des *safe areas* iOS, sauvegarde automatique double slot + hors-ligne jusqu'à 12 h).

## Caractéristiques techniques
- **Topologie planétaire Goldberg duale exacte** : `F = 5` (252 tuiles : 12 pentagones + 240 hexagones) et `F = 6` (362 tuiles), orientation CCW stricte, sélection sphérique analytique Rayon-Sphère.
- **Pipeline 3D Production-Grade** : Three.js WebGL2 HDR (`HalfFloatType`, `ACESFilmicToneMapping`, bloom sélectif `threshold = 1.08`), fallback automatique LDR / rendu direct iOS Safari, résilience `webglcontextlost`/`restored`.
- **Solveur électrique Dijkstra multi-sources** : pertes en ligne par arête (`4 % → 2 % → 0,2 %`), Relais Laser Orbitaux (`0 %`), batteries (`85 % / 96 %`), délestage intelligent par priorité.
- **Profondeur stratégique** : 22 bâtiments 3D détaillés (3 niveaux), 8 ressources (3 tiers), marché Ornstein-Uhlenbeck, 3 factions (Hélios, Aegis, Vespera), 54 technologies (5 branches + 9 Doctrine), 3 Doctrines exclusives, 24 dilemmes interactifs, 5 Ères, Anneau de Dyson 3D en 5 stades et Prestige exoplanétaire.
- **Ergonomie mobile 80 % planète visible** : HUD glassmorphism throttlé à 4 Hz (la boucle WebGL 60 FPS ne déclenche aucun re-render React).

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
