# SOUL_OVERHAUL.md — HELIOS GRID (INJECTION D'ÂME, DE CARACTÈRE & DE GAME FEEL)

## CE QUI EST STRICTEMENT INTERDIT (« ANTI-AI-SLOP »)
- INTERDIT de garder une UI « dashboard Tailwind générique » (cartes `rounded-2xl` molles, dégradés cyan/violet partout, emojis décoratifs dans l'UI, textes froids façon notice technique).
- INTERDIT de laisser une action économique majeure se produire uniquement par un chiffre qui change dans un coin : chaque événement majeur doit avoir une **manifestation physique sur la planète 3D**.
- INTERDIT de laisser des bips sinusoïdaux secs sans enveloppe ni réverbération.
- INTERDIT d'afficher des pavés de texte : chaque ligne écrite dans le jeu doit être concise, humaine, incisive et incarnée.

---

## PASSE 1 — DIRECTION ARTISTIQUE « NASA ANALOGIQUE × DIORAMA ORBITAL »

### 1.1 Nouvelle Identité Graphique & Typographique (`src/index.css` + composants UI)
Instrumentation de vol aérospatiale (*Alien: Isolation*, *Frostpunk*, *Highfleet*, consoles Apollo modernisées) :
- Palette recalibrée :
  - Fond instruments : `#090C10` / `#10161E` (mat, subtil grain de bruit CSS en overlay à 3 % d'opacité).
  - Couleur principale d'interface : **Ambre Tungstène** `#F2A65A` et **Ivoire Instrument** `#EAE4D3`.
  - **Cyan Plasma `#2CE6FF`** réservé STRICTEMENT à l'énergie électrique active et au plasma.
  - **Rouge Alarme Aviation `#FF3B30`** réservé aux alertes critiques.
  - **Vert Télémétrie `#34D399`** réservé aux validations nominales.
- Géométrie UI : panneaux à coins chanfreinés (`clip-path` subtil 8–10 px), micro-repères d'angle (`+` / crochets fins `1px`), typographie tabulaire monospace (`tabular-nums`), LED à halo doux, barres segmentées de précision.
- Zéro emoji dans le HUD : icônes SVG vectorielles fines dessinées sur mesure (`src/ui/Icons.tsx`).
- Zéro `backdrop-filter` / `backdrop-blur` (contrainte iOS Safari PWA).

### 1.2 Éclairage Cinématographique & Vie Naturelle sur la Planète
- Nuit façon ISS : éclairage de remplissage lunaire/stellaire bleu-ardoise `#101D2E` + rim light atmosphérique chaud sur le terminateur crépusculaire.
- Décor naturel en `InstancedMesh` selon le biome (roches basaltiques, cristaux silicium, cheminées fumantes géothermiques, arêtes de glace), rasé à la construction.
- Toponymie procédurale (`src/engine/toponymy.ts`) : nom d'exoplanète unique généré depuis le seed + 5 régions géographiques réparties sur le globe, affichées dans l'inspecteur et les alertes radio.

---

## PASSE 2 — OUVERTURE CINÉMATIQUE, AVANT-POSTE ZÉRO & PREMIER CRÉPUSCULE

### 2.1 Écran Titre Live (`src/ui/TitleOverlay.tsx`)
- Planète 3D tournant lentement en plein écran, caméra basse cadrée sur le terminateur crépusculaire.
- Typographie spacieuse et sobre : **HELIOS GRID**, sous-titre `SYSTÈME D'EXPLOITATION ORBITAL // [NOM PLANÈTE]`.
- Boutons : **ÉTABLIR L'ORBITE** (nouvelle colonie) / **REPRENDRE LA COLONIE** (si sauvegarde existante).

### 2.2 Séquence d'Atterrissage & Noyau de Commandement (Q.G.)
- Nouvelle partie : glissement caméra vers une tuile équatoriale baignée de soleil matinal, capsule de commandement incandescente traversant l'atmosphère (traînée + onde de poussière + camera shake subtil), déploiement du **Noyau d'Atterrissage (Q.G. de Colonie)** :
  - Unique, non destructible, dôme éclairé, phare rotatif discret, générateur de secours 15 MW + micro-batterie 10 MWh + 2 drones éclaireurs orbitaux.
- **Premier Crépuscule** : nouvelle partie démarre avec le soleil à ~90 s du coucher sur le Q.G. ; sans stockage ou relais ajouté avant la nuit, les projecteurs passent en éclairage de secours rouge ambré + appel radio tendu.

---

## PASSE 3 — VOIX HUMAINE, PERSONNAGES RADIO & CARNET DE COLONIE

### 3.1 Trois Personnages Incarnés (`src/data/radio_transmissions.json` + `src/ui/RadioComms.tsx`)
Bandeau radio compact non bloquant en haut à gauche avec portrait vectoriel radar monochrome + mini-oscillogramme animé (4 s) :
1. **Elena Vance — Ingénieure en Chef de Grille** *(Ambre)*
2. **Dr. Kaelen Sorel — Institut Aegis** *(Émeraude/Glace)*
3. **Marek « Le Courtier » — Syndicat Vespera** *(Or/Cuivre)*

### 3.2 Réactivité Contextuelle (>= 45 Transmissions Uniques) & Carnet de Bord
- Jalon uniques ou cooldown long : atterrissage, premier crépuscule, première nuit sans blackout, premier brownout/blackout, vente rentable, météorite interceptée, premier Tokamak, chaleur > 65 %, choix de Doctrine, stades Dyson, retour hors-ligne, tempêtes régionales nommées.
- Carnet de Bord de Colonie (`src/ui/ColonyLogModal.tsx`) accessible depuis la barre supérieure.

---

## PASSE 4 — MANIFESTATION 3D DE L'ÉCONOMIE & SCULPTURE DES BÂTIMENTS

### 4.1 L'Économie Visible dans l'Espace (`src/render/OrbitalEffects.ts`)
- Décollages physiques de cargos lumineux (vente marché / livraison contrat) avec panache ambré + trajectoire courbée vers l'orbite + pop-up diégétique `+X ₡`.
- Onde lumineuse radiale depuis le Q.G. lors du déblocage d'une technologie.
- Vacillement physique (flicker ambre/rouge) des fenêtres nocturnes et conduits en brownout.
- Panaches industriels actifs (vapeur cryo bleutée / chaleur & étincelles ambrées fonderies) coupés si non alimenté.

### 4.2 Rehaussement Architectural des Modèles (`src/render/buildings/`)
- Socles hexagonaux + balises d'angle + proportions maquette industrielle sur les 22 modèles + Q.G.
- Évolution visuelle nette des niveaux 2 et 3 (anneaux lumineux additionnels, antennes / modules supplémentaires, harmonie d'échelle).

---

## PASSE 5 — SOUND DESIGN ORGANIQUE & MUSIQUE GÉNÉRATIVE ÉVOLUTIVE (`src/audio/SoundEngine.ts`)
- Réverbération spatiale procédurale `ConvolverNode` (IR stéréo 2,4 s décroissance exponentielle filtrée).
- Musique générative évolutive (nappes désaccordées + filtre passe-bas LFO, Dm9 / Bbmaj7 / Fsus2, arpèges cristallins espacés), adaptative à l'Ère (1–2 vs 3–5) et aux crises (brownout/tempête).
- SFX tactiles organiques : clic mécanique filtré, ancrage construction + laser + accord, décollage cargo bruit rose ascendant, squelch radio analogique 40 ms.
- Réglages séparés persistants : Volume Musique / Volume SFX / Mute 1 tap.

---

## PASSE 6 — FLUIDITÉ TACTILE (QOL), AUDIT FINAL & DÉPLOIEMENT v2.0.0
- Mode construction en chaîne (`Chaîne`) dans `TileInspectorSheet.tsx` + raccourci dernier bâtiment.
- Bouton « Réparation Globale » dès que >= 2 bâtiments ont intégrité < 85 % (coût exact `₡` + `tic`).
- Compteurs roulants (interpolation ~300 ms), pulse couleur gain/dépense, haptique `navigator.vibrate?.(10)`, transition cinématique 2,5 s changement d'Ère / stade Dyson.
- Carnet de mission organique repliable porté par Elena Vance.
- Audit complet (`typecheck`, `test`, `build`, zéro allocation `new THREE.*` dans `update()`, `precision highp float;`, fallback WebGL2/LDR iOS intact, zéro `backdrop-filter`).
- Release `release(v2.0.0): Soul Overhaul — DA, narration, audio génératif & game feel`, push `origin main`, suivi workflow GitHub Pages jusqu'à `success`.
