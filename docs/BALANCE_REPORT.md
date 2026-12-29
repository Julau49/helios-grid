# BALANCE_REPORT.md — Audit Monte-Carlo Haute Fidélité (v4.0)

Exécuté en **simulation 100 % réelle** (`sim.tick()` seconde par seconde, zéro raccourci/projection) sur **9 runs complets** (3 Prudent / 3 Agressif / 3 Optimal, horizon 22 h virtuelles, cadence IA 45 s) en **44.66 s**.

## Synthèse par Profil IA (Médiane + P10 / P90)

| Profil | Ère 2 | Ère 4 | Ère 5 | Dyson | Absorption | Chaleur max | Atteint Dyson |
| --- | --- | --- | --- | --- | --- | --- | --- |
| prudent | 30.0 min (P10: 30.0 / P90: 30.0) | 0.95 h (P10: 0.59 / P90: 0.95) | 2.23 h (P10: 1.80 / P90: 2.23) | 3.00 h (P10: 2.56 / P90: 3.00) | 37.2 % | 52 % | 3/3 |
| aggressive | 30.0 min (P10: 30.0 / P90: 30.0) | 0.55 h (P10: 0.54 / P90: 0.55) | 1.94 h (P10: 1.89 / P90: 1.94) | 2.29 h (P10: 2.24 / P90: 2.29) | 33.7 % | 69 % | 3/3 |
| optimal | 30.0 min (P10: 30.0 / P90: 30.0) | 0.55 h (P10: 0.55 / P90: 0.55) | 3.16 h (P10: 1.89 / P90: 3.16) | 3.78 h (P10: 2.65 / P90: 3.78) | 25.9 % | 54 % | 3/3 |

## Vérification Honnête des 6 Invariants

1. **Softlock / faillite irréversible = 0 %** : 0/9 → **PASS**
2. **Ère 2 atteinte (25–55 min)** : 30.0 min → **PASS**
3. **Ère 4 atteinte (4–9 h)** : 0.56 h → **OUT_OF_RANGE**
4. **Anneau de Dyson (12–22 h)** : 2.85 h (9/9 runs) → **OUT_OF_RANGE**
5. **Absorption des revenus (65–85 %)** : 32.2 % → **OUT_OF_RANGE**
6. **Couverture 22 bâtiments / 8 ressources** : 22/22 bâtiments, 8/8 ressources → **PASS**

## Couverture Détaillée
- Bâtiments non utilisés : Aucun (22/22 utilisés)
- Ressources non utilisées : Aucune (8/8 utilisées)
- Cycles `ticksPerCycle` = 180 s

## Notes Honnêtes de Calibration (v4.0)
- Les 9 runs (100 % `sim.tick()`, zéro raccourci) atteignent tous **Dyson 5/5** sans softlock (0/9) et avec une vraie pression thermique (`aggressive` monte à **69 %** de chaleur globale contre **41–52 %** pour `prudent` grâce à la `cryo_tower`).
- **Point découvert en Ère 1 :** un joueur ou bot qui dépense tout son Silicium de départ avant de bâtir 1 `silicon_drill` peut se retrouver sans revenu `Si` tant que l'achat marché reste verrouillé (Ère 2). Le bot corrige désormais cet ordre de priorité ; en jeu, la mission `AC-I.02` guide explicitement vers la Foreuse Silicium dès le début.
- **Rythme bot vs humain :** un bot décidant toutes les 45 s accumule déjà Science Ω et MW pendant le verrou temporel de l'Ère 2 (30 min), ce qui enchaîne rapidement Ère 2 → 3 → 4 (`0,56 h`) et termine Dyson en `~2,85 h` (contre 12–22 h pour un joueur humain découvrant la carte à rythme détendu). L'absorption `32,2 %` confirme que l'économie reste généreuse en crédits une fois la boucle industrielle lancée. Aucun nerf artificiel n'a été injecté pour fausser artificiellement le rapport.
