# UX_BREATHING_AND_MISSION_CLARITY.md — ESPACE VITAL & MISSIONS LIMPIDES (v3.1.0)

## PROBLÈMES CONSTATÉS
1. Sur mobile, l'affichage simultané du dialogue radio, du tracker de mission et de la fiche de case sélectionnée réduit fortement la place laissée à la planète 3D.
2. Les libellés de missions sont trop secs/abstraits : un nouveau joueur ne comprend pas clairement quelle action effectuer, sur quel biome, où cliquer ni quel est l'intérêt immédiat.

## PASSE 1 — ARCHITECTURE ANTI-EMPILEMENT (LIBÉRER LA PLANÈTE 3D)
- **Slot contextuel unique en haut (`useGameStore.ts`)** :
  - `TopTelemetryBar` compactée (`~44 px` hors safe-area) avec 4 KPIs (`MW`, `₡`, `Ω`, `°K`), vitesse, mute et œil (*Orbite Libre*).
  - Un seul bandeau secondaire sous la barre du haut (`max-height ~58 px`) : `MissionTrackerHUD` compact par défaut ; une transmission `RadioComms` remplace temporairement le tracker (fondu 220 ms) avec file d'attente anti-superposition et bouton `×` pour rendre la place instantanément.
  - Le détail complet de mission s'ouvre en carte flottante éphémère qui ferme automatiquement `TileInspectorSheet`.
- **Auto-rétraction intelligente à la sélection d'une tuile** :
  - Quand `TileInspectorSheet` est ouvert, le slot du haut se rétracte en micro-pilule (`AC-I.01 · 0/1` ou pastille portrait clignotante douce, ~28–32 px) ; les nouvelles radios passent en file d'attente.
- **`TileInspectorSheet` aéré + mode paysage latéral** :
  - Portrait mobile : hauteur par défaut ~30–34 % de l'écran (poignée drag/tap dépliable jusqu'à ~52 % max).
  - Paysage / tablette / desktop : panneau latéral droit (`280–310 px`).
  - Tap sur zone vide / espace ferme la fiche.
- **Recadrage dynamique caméra (`CameraRig.ts`)** :
  - Décalage progressif amorti (`setViewOffset`) quand la fiche est ouverte afin que la tuile sélectionnée reste centrée dans la zone libre.

## PASSE 2 — REFONTE PÉDAGOGIQUE & ACTIONNABLE DES 44 MISSIONS
- Enrichir de façon rétrocompatible `narrative_types.ts` et `campaign_missions.json` avec :
  - `title` (2 à 5 mots clairs), `actionLabel` (verbe + quantité + nom exact), `howToSteps` (2–3 étapes concrètes), `whyItMatters` (1 phrase d'impact concret), `hintContext` (`buildingTypeId`, `biomeIds`, `techId`, `resourceId`, `uiTarget`).
- Libellés clairs des ressources (`Fer (fe)`, `Silicium (si)`, etc.) et prérequis manquants explicites (`VOIR LA TECH`, `MARCHÉ` si manque de crédits).

## PASSE 3 — GUIDAGE VISUEL ACTIF SUR LA PLANÈTE
- Bouton `CIBLER` : trouve la tuile libre éligible la plus proche du Q.G., pivote la caméra en `slerp` amorti, illumine la tuile cible (halo pulsant ambre/or) + jusqu'à 4 tuiles compatibles voisines, sans ouvrir le drawer automatiquement.
- Si `hintContext.uiTarget` est un écran (`tech`, `market`, `contracts`, `doctrine`, `dyson`), ouvre directement l'onglet exact.
- Priorisation du bâtiment de mission en 1re position du carrousel de `TileInspectorSheet` avec liseré ambre et pastille `MISSION`.
- Micro-indice doux non bloquant pour les 3 premières missions de l'Acte I.

## PASSE 4 — TESTS, AUDIT RESPONSIVE & DÉPLOIEMENT LIVE
- `tests/mission_clarity.test.ts` validant les 44 missions, les références `hintContext`, l'auto-rétraction et la file d'attente radio.
- Audit responsive portrait 360×740 / 393×852, paysage 852×393, desktop ; zéro `new THREE.*` dans `update()`.
- `typecheck && test && build`, commit `release(v3.1.0)`, push `origin main`, suivi GitHub Pages live.
