# CAMPAIGN_AND_NARRATIVE_OVERHAUL.md — « LE PROTOCOLE SILENCE » (v3.0)

## 0. BIBLE D'ÉCRITURE FRANÇAISE (« ANTI-CLICHÉ IA »)
Ton : hard sci-fi adulte (*The Expanse*, *Subnautica*, *Frostpunk*, *Citizen Sleeper*).
- Interdits : « Bienvenue Commandant ! », « Le destin de l'humanité repose sur vos épaules », « Vous avez prouvé votre valeur », « Ensemble nous irons plus loin », « Une nouvelle ère commence ».
- Exigé : phrases courtes, vocabulaire technique crédible, sous-texte humain, fatigue, ironie sèche, tensions non résolues, silences qui comptent.
- 4 Voix incarnées avec Confiance `0..100` :
  1. **Elena Vance** *(Ingénieure en Chef — Ambre)*
  2. **Dr. Kaelen Sorel** *(Institut Aegis — Glace/Émeraude)*
  3. **Marek « Le Courtier »** *(Syndicat Vespera — Cuivre/Or)*
  4. **I.R.I.S.** *(Signal / Archive Fantôme — Cyan Spectral)*

## 1. L'HISTOIRE PRINCIPALE — « LE PROTOCOLE SILENCE » (5 ACTES, 44 MISSIONS)
- Acte I — *Premiers Feux* (10 missions)
- Acte II — *Les Failles de Verre* (9 missions)
- Acte III — *L'Écho sous la Glace* (9 missions)
- Acte IV — *Lignes de Fracture* (8 missions)
- Acte V — *Ignition* (8 missions) → 3 Fins Distinctes (`A` Le Phare d'Hélio, `B` La Voûte Silencieuse, `C` L'Équation Libre).

## 2. SYSTÈMES SUPPLÉMENTAIRES
- 18 Défis de Maîtrise d'Ingénierie (`src/data/mastery_challenges.json`)
- Opérations Régionales Dynamiques (`src/engine/dynamic_ops_engine.ts`)
- 12 Sites d'Anomalies + Expéditions de Drones (`src/data/anomalies.json`, `src/engine/anomaly_engine.ts`, `src/render/AnomalyMarkers.ts`)
- 10 Reliques Permanentes (`src/data/relics.json`, `src/engine/relic_engine.ts`)
- Trafic Spatial Évolutif (`src/render/OrbitalTrafficSystem.ts`)
- Boucle Équatoriale (`src/engine/equatorial_loop_detector.ts`, `src/render/EquatorialRingVFX.ts`)
- La Grande Éclipse (`src/render/EclipseVFX.ts`)
- Continuité Narrative de Prestige (`previousColonies`)
- Mode Orbite Libre (Œil) + Horloge du Terminateur (`TerminatorClock.tsx`)
- 20 Médailles d'Orbite (`src/data/achievements.json`) + 4 Thèmes HUD CSS débloquables (`apollo`, `aegis`, `vespera`, `iris`)

## 3. PASSES D'EXÉCUTION (ZERO-STOP)
- **Passe 0** : Audit & `narrative_types.ts` + extension rétrocompatible `GameState`.
- **Passe 1** : 6 JSON complets (`campaign_missions.json`, `mastery_challenges.json`, `anomalies.json`, `relics.json`, `achievements.json`, `radio_narrative.json`).
- **Passe 2** : Moteurs headless (`campaign_engine`, `anomaly_engine`, `relic_engine`, `equatorial_loop_detector`, `dynamic_ops_engine`, `achievement_engine`), migration `save_manager.ts`, tests `campaign_narrative.test.ts`.
- **Passe 3** : Rendu 3D (`AnomalyMarkers`, `OrbitalTrafficSystem`, `EquatorialRingVFX`, `EclipseVFX`, aurores I.R.I.S. dans `AtmosphereMesh.ts`).
- **Passe 4** : Signatures audio dans `SoundEngine.ts`.
- **Passe 5** : UI (`MissionTrackerHUD`, `TerminatorClock`, `CampaignJournalModal`, `AnomalyExpeditionModal`, `EndingCinematicModal`, `RadioComms` 4 voix, Orbite Libre, 4 thèmes CSS).
- **Passe 6** : Validation croisée des IDs, audit complet, `README.md`, `release(v3.0.0)`, déploiement GitHub Pages vérifié.
