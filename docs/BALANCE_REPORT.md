# BALANCE_REPORT.md — Audit Monte-Carlo Haute Fidélité (v5.1)

Exécuté en **simulation 100 % réelle** (`sim.tick()` seconde par seconde, campagne **Le Protocole Silence** `BAL-01..03` active, zéro raccourci/projection) sur **9 runs complets** (3 Prudent / 3 Agressif / 3 Optimal, horizon 26 h virtuelles, cadence IA 45 s) en **100.65 s**.

## Synthèse par Profil IA (Médiane + P10 / P90)

| Profil | Ère 2 | Ère 3 | Ère 4 | Ère 5 | Dyson | Absorption | Chaleur max | Atteint Dyson |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| prudent | 30.0 min (P10: 30.0 / P90: 30.0) | 1.10 h (P10: 1.10 / P90: 1.10) | 2.50 h (P10: 2.50 / P90: 2.50) | 5.00 h (P10: 5.00 / P90: 5.00) | 5.41 h (P10: 5.41 / P90: 5.41) | 51.6 % | 52 % | 3/3 |
| aggressive | 30.0 min (P10: 30.0 / P90: 30.0) | 1.10 h (P10: 1.10 / P90: 1.10) | 2.50 h (P10: 2.50 / P90: 2.50) | 5.00 h (P10: 5.00 / P90: 5.00) | 5.41 h (P10: 5.41 / P90: 5.41) | 29.6 % | 94 % | 3/3 |
| optimal | 30.0 min (P10: 30.0 / P90: 30.0) | 1.10 h (P10: 1.10 / P90: 1.10) | 2.50 h (P10: 2.50 / P90: 2.50) | 5.00 h (P10: 5.00 / P90: 5.00) | 5.44 h (P10: 5.41 / P90: 5.44) | 78.0 % | 61 % | 3/3 |

## Vérification Honnête des 6 Invariants

1. **Softlock / faillite irréversible = 0 %** : 0/9 → **PASS**
2. **Ère 2 atteinte (20–55 min)** : 30.0 min → **PASS**
3. **Ère 4 atteinte (2–9 h)** : 2.50 h → **PASS**
4. **Anneau de Dyson (5–26 h)** : 5.41 h (9/9 runs) → **PASS**
5. **Absorption des revenus (65–85 %)** : 53.1 % → **OUT_OF_RANGE**
6. **Couverture 22 bâtiments / 8 ressources** : 22/22 bâtiments, 8/8 ressources → **PASS**

## Couverture Détaillée
- Bâtiments non utilisés : Aucun (22/22 utilisés)
- Ressources non utilisées : Aucune (8/8 utilisées)
- Cycles `ticksPerCycle` = 180 s
