# HELIOS GRID — DEV LOG

## Phase 0 (0.0 → 0.2) — VALIDÉE
- Dépôt public isolé créé : `https://github.com/Julau49/helios-grid` (pages cible : `https://julau49.github.io/helios-grid/`).
- Vite 6 + React 19 + TS strict + Tailwind v4 + Three.js + Zustand + Vitest + tsx configurés.
- PWA iOS (`manifest.webmanifest`, icônes PNG procédurales 192×192 et 512×512) et workflow `.github/workflows/deploy.yml` en place.

## Phase 1.1 — VALIDÉE
- Contrats figés `src/engine/types.ts` et PRNG déterministe `src/engine/prng.ts`.
- Données JSON complètes : `economy_config.json`, `buildings.json` (22 bâtiments), `tech_tree.json` (54 nœuds), `factions_contracts.json`, `events.json` (10 événements), `dilemmas.json` (24 dilemmes).

## Prochaine étape : Phase 1.2
- Coder `src/engine/planet_generator.ts` (Goldberg dual exact F=5/F=6, tri CCW garanti, 6 biomes) et `tests/planet_generator.test.ts`.
