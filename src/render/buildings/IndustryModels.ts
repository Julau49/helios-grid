import * as THREE from 'three';
import { boxPart, cylPart, hexFoundation, mergeParts, spherePart, torusPart, type BuildingGeometrySpec } from './EnergyModels';

/**
 * Groupe B — 8 bâtiments Extraction & Raffinage haute finition multi-matériaux.
 */
export function buildIndustryModels(): Record<string, BuildingGeometrySpec> {
  // 7. Extracteur Régolithe (châssis excavatrice lourde + trémie + tambour rotatif denté)
  const regStatic = mergeParts([
    hexFoundation(0.45, 0.095),
    boxPart(0.46, 0.18, 0.30, -0.05, 0.18, 0),
    boxPart(0.22, 0.16, 0.24, -0.15, 0.34, 0),
    boxPart(0.26, 0.05, 0.08, 0.16, 0.28, 0.14, 0, 0, -0.35),
    boxPart(0.26, 0.05, 0.08, 0.16, 0.28, -0.14, 0, 0, -0.35),
    cylPart(0.025, 0.025, 0.28, 6, -0.24, 0.48, 0.09),
  ]);
  const regTi = mergeParts([
    boxPart(0.24, 0.06, 0.28, -0.15, 0.43, 0),
    boxPart(0.14, 0.12, 0.26, 0.06, 0.26, 0),
    cylPart(0.06, 0.08, 0.12, 8, -0.14, 0.46, -0.07),
  ]);
  const regAnim = mergeParts([
    cylPart(0.11, 0.11, 0.32, 10, 0.25, 0.20, 0, Math.PI * 0.5),
    boxPart(0.25, 0.032, 0.34, 0.25, 0.20, 0),
    boxPart(0.032, 0.25, 0.34, 0.25, 0.20, 0),
  ]);
  const regAccent = mergeParts([
    spherePart(0.028, -0.24, 0.62, 0.09, 8),
    boxPart(0.04, 0.04, 0.18, -0.27, 0.34, 0),
  ]);

  // 8. Foreuse Silicium (derrick tripode treillis + tête de carottage tournante + éclats cristallins)
  const siStatic = mergeParts([
    hexFoundation(0.44, 0.095),
    boxPart(0.055, 0.62, 0.055, -0.17, 0.38, -0.17, 0, 0, -0.19),
    boxPart(0.055, 0.62, 0.055, 0.17, 0.38, -0.17, 0, 0, 0.19),
    boxPart(0.055, 0.62, 0.055, 0, 0.38, 0.20, -0.20, 0, 0),
    boxPart(0.26, 0.07, 0.26, 0, 0.66, 0),
    boxPart(0.14, 0.14, 0.14, 0.22, 0.16, 0.14),
  ]);
  const siTi = mergeParts([
    torusPart(0.18, 0.022, 0, 0.36, 0, Math.PI * 0.5),
    torusPart(0.13, 0.02, 0, 0.52, 0, Math.PI * 0.5),
    cylPart(0.06, 0.09, 0.14, 8, -0.22, 0.17, 0.12),
  ]);
  const siAnim = mergeParts([
    cylPart(0.045, 0.09, 0.52, 8, 0, 0.36, 0),
    torusPart(0.115, 0.018, 0, 0.28, 0, Math.PI * 0.5),
    new THREE.ConeGeometry(0.08, 0.14, 6).translate(0, 0.74, 0),
  ]);

  // 9. Collecteur Cryo-Polaire (dôme condenseur + 3 citernes cryogéniques blanches + serpentins)
  const cryoStatic = mergeParts([
    hexFoundation(0.45, 0.10),
    cylPart(0.22, 0.28, 0.22, 12, 0, 0.20, 0),
    boxPart(0.36, 0.05, 0.09, 0, 0.36, 0),
    boxPart(0.09, 0.05, 0.36, 0, 0.36, 0),
  ]);
  const cryoTi = mergeParts([
    spherePart(0.12, -0.17, 0.28, 0.12),
    spherePart(0.12, 0.17, 0.28, 0.12),
    spherePart(0.12, 0, 0.28, -0.18),
    cylPart(0.09, 0.11, 0.22, 10, 0, 0.38, 0),
  ]);
  const cryoAccent = mergeParts([
    torusPart(0.22, 0.022, 0, 0.32, 0, Math.PI * 0.5),
    spherePart(0.085, 0, 0.52, 0, 12),
  ]);

  // 10. Fonderie Alliage TiC (haut-fourneau massif + 2 cheminées industrielles + lingotière incandescente)
  const foundryStatic = mergeParts([
    hexFoundation(0.47, 0.11),
    boxPart(0.54, 0.26, 0.40, 0, 0.23, 0),
    cylPart(0.075, 0.10, 0.56, 10, -0.17, 0.52, -0.11),
    cylPart(0.075, 0.10, 0.56, 10, 0.17, 0.52, -0.11),
    boxPart(0.28, 0.14, 0.22, 0, 0.42, 0.10),
  ]);
  const foundryTi = mergeParts([
    boxPart(0.56, 0.045, 0.42, 0, 0.37, 0),
    cylPart(0.095, 0.095, 0.05, 10, -0.17, 0.62, -0.11),
    cylPart(0.095, 0.095, 0.05, 10, 0.17, 0.62, -0.11),
    cylPart(0.045, 0.045, 0.32, 8, 0, 0.22, 0.22, 0, 0, Math.PI * 0.5),
  ]);
  const foundryAccent = mergeParts([
    boxPart(0.42, 0.05, 0.04, 0, 0.25, 0.21),
    torusPart(0.085, 0.02, -0.17, 0.78, -0.11, Math.PI * 0.5),
    torusPart(0.085, 0.02, 0.17, 0.78, -0.11, Math.PI * 0.5),
  ]);

  // 11. Fabrique Micro-Circuits (salle blanche étagée haute précision + tour HVAC + rubans lumineux)
  const microStatic = mergeParts([
    hexFoundation(0.46, 0.10),
    boxPart(0.50, 0.20, 0.42, 0, 0.19, 0),
    boxPart(0.12, 0.30, 0.14, 0.19, 0.38, 0.12),
  ]);
  const microTi = mergeParts([
    boxPart(0.36, 0.15, 0.30, -0.05, 0.36, -0.02),
    boxPart(0.48, 0.03, 0.40, 0, 0.30, 0),
    boxPart(0.30, 0.035, 0.22, -0.05, 0.45, -0.02),
    cylPart(0.05, 0.05, 0.18, 8, 0.19, 0.56, 0.12),
  ]);
  const microAccent = mergeParts([
    boxPart(0.32, 0.024, 0.03, -0.05, 0.44, 0.13),
    boxPart(0.32, 0.024, 0.03, -0.05, 0.44, -0.17),
    boxPart(0.46, 0.022, 0.025, 0, 0.22, 0.215),
  ]);

  // 12. Raffinerie Deutérium (colonnes de distillation + réservoir sphérique sous pression + passerelles)
  const d2Static = mergeParts([
    hexFoundation(0.46, 0.10),
    cylPart(0.095, 0.11, 0.68, 12, 0.15, 0.42, -0.05),
    cylPart(0.08, 0.09, 0.50, 12, -0.03, 0.34, -0.15),
    cylPart(0.032, 0.032, 0.34, 8, 0.02, 0.32, 0.02, 0, 0, Math.PI * 0.5),
  ]);
  const d2Ti = mergeParts([
    spherePart(0.155, -0.16, 0.28, 0.08, 16),
    torusPart(0.17, 0.015, -0.16, 0.28, 0.08, Math.PI * 0.5),
    torusPart(0.11, 0.018, 0.15, 0.34, -0.05, Math.PI * 0.5),
    torusPart(0.11, 0.018, 0.15, 0.56, -0.05, Math.PI * 0.5),
  ]);
  const d2Accent = mergeParts([
    torusPart(0.108, 0.018, 0.15, 0.68, -0.05, Math.PI * 0.5),
    torusPart(0.092, 0.018, -0.03, 0.52, -0.15, Math.PI * 0.5),
    spherePart(0.035, 0.15, 0.78, -0.05, 10),
  ]);

  // 13. Usine Quantique (cage de confinement tétra-pilier + cœur icosaédrique lévitant HDR)
  const qStatic = mergeParts([
    hexFoundation(0.47, 0.11),
    boxPart(0.46, 0.14, 0.46, 0, 0.18, 0),
    cylPart(0.055, 0.085, 0.50, 6, 0.21, 0.42, 0.21),
    cylPart(0.055, 0.085, 0.50, 6, -0.21, 0.42, 0.21),
    cylPart(0.055, 0.085, 0.50, 6, 0.21, 0.42, -0.21),
    cylPart(0.055, 0.085, 0.50, 6, -0.21, 0.42, -0.21),
  ]);
  const qTi = mergeParts([
    torusPart(0.28, 0.032, 0, 0.66, 0, Math.PI * 0.5),
    torusPart(0.24, 0.022, 0, 0.26, 0, Math.PI * 0.5),
    boxPart(0.48, 0.04, 0.08, 0, 0.66, 0),
    boxPart(0.08, 0.04, 0.48, 0, 0.66, 0),
  ]);
  const qAnim = mergeParts([
    new THREE.IcosahedronGeometry(0.145, 0).translate(0, 0.46, 0),
    torusPart(0.21, 0.020, 0, 0.46, 0, 0.72),
    torusPart(0.21, 0.020, 0, 0.46, 0, -0.72),
  ]);

  // 14. Récolteur Stratosphérique (mât télescopique + turbine de collecte haute altitude + anneau ambré)
  const he3Static = mergeParts([
    hexFoundation(0.45, 0.11),
    cylPart(0.065, 0.20, 0.78, 10, 0, 0.48, 0),
    boxPart(0.46, 0.05, 0.09, 0, 0.80, 0),
    boxPart(0.09, 0.05, 0.46, 0, 0.80, 0),
  ]);
  const he3Ti = mergeParts([
    cylPart(0.14, 0.16, 0.12, 12, 0, 0.22, 0),
    torusPart(0.22, 0.022, 0, 0.54, 0, Math.PI * 0.5),
    cylPart(0.03, 0.03, 0.42, 6, 0.16, 0.34, 0, 0, 0.26),
    cylPart(0.03, 0.03, 0.42, 6, -0.16, 0.34, 0, 0, -0.26),
  ]);
  const he3Anim = mergeParts([
    torusPart(0.29, 0.030, 0, 0.86, 0, Math.PI * 0.5),
    boxPart(0.54, 0.022, 0.09, 0, 0.88, 0),
    boxPart(0.09, 0.022, 0.54, 0, 0.88, 0),
  ]);

  return {
    regolith_extractor: { staticGeo: regStatic, titaniumGeo: regTi, accentGeo: regAccent, animGeo: regAnim, animType: 'spinDrum', accentColor: 0xf4be6b, emissiveIntensity: 1.25, materialKind: 'steel' },
    silicon_drill: { staticGeo: siStatic, titaniumGeo: siTi, animGeo: siAnim, animType: 'spinY', accentColor: 0x8ad8ff, emissiveIntensity: 1.35, materialKind: 'steel' },
    cryo_collector: { staticGeo: cryoStatic, titaniumGeo: cryoTi, accentGeo: cryoAccent, accentColor: 0xa8e8ff, emissiveIntensity: 1.3, materialKind: 'steel' },
    alloy_foundry: { staticGeo: foundryStatic, titaniumGeo: foundryTi, accentGeo: foundryAccent, accentColor: 0xff7a59, emissiveIntensity: 1.45, materialKind: 'grid' },
    micro_fab: { staticGeo: microStatic, titaniumGeo: microTi, accentGeo: microAccent, accentColor: 0x6ce0ff, emissiveIntensity: 1.35, materialKind: 'grid' },
    deuterium_refinery: { staticGeo: d2Static, titaniumGeo: d2Ti, accentGeo: d2Accent, accentColor: 0x7ce8ff, emissiveIntensity: 1.4, materialKind: 'steel' },
    quantum_factory: { staticGeo: qStatic, titaniumGeo: qTi, animGeo: qAnim, animType: 'spinY', accentColor: 0x67d8a8, emissiveIntensity: 1.55, materialKind: 'steel' },
    stratosphere_harvester: { staticGeo: he3Static, titaniumGeo: he3Ti, animGeo: he3Anim, animType: 'spinY', accentColor: 0xf4be6b, emissiveIntensity: 1.45, materialKind: 'steel' },
  };
}
