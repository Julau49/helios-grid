import { boxPart, cylPart, hexBase, mergeParts, torusPart, type BuildingGeometrySpec } from './EnergyModels';
import * as THREE from 'three';

/**
 * Groupe B — 8 bâtiments Extraction & Raffinage PBR multi-éléments.
 */
export function buildIndustryModels(): Record<string, BuildingGeometrySpec> {
  // 7. Extracteur Régolithe
  const regStatic = mergeParts([
    hexBase(0.43, 0.08),
    boxPart(0.44, 0.18, 0.30, -0.04, 0.17, 0),
    boxPart(0.20, 0.16, 0.22, -0.14, 0.32, 0),
    cylPart(0.06, 0.06, 0.32, 10, 0.22, 0.19, 0, Math.PI * 0.5),
    cylPart(0.03, 0.03, 0.24, 6, -0.22, 0.42, 0.08),
  ]);
  const regAnim = mergeParts([
    cylPart(0.11, 0.11, 0.28, 8, 0.22, 0.21, 0, Math.PI * 0.5),
    boxPart(0.25, 0.03, 0.30, 0.22, 0.21, 0),
  ]);

  // 8. Foreuse Silicium
  const siStatic = mergeParts([
    hexBase(0.42, 0.08),
    boxPart(0.06, 0.56, 0.06, -0.16, 0.34, -0.16, 0, 0, -0.18),
    boxPart(0.06, 0.56, 0.06, 0.16, 0.34, -0.16, 0, 0, 0.18),
    boxPart(0.06, 0.56, 0.06, 0, 0.34, 0.18, -0.18, 0, 0),
    boxPart(0.22, 0.06, 0.22, 0, 0.60, 0),
  ]);
  const siAnim = mergeParts([
    cylPart(0.04, 0.08, 0.46, 8, 0, 0.32, 0),
    torusPart(0.11, 0.018, 0, 0.26, 0, Math.PI * 0.5),
  ]);

  // 9. Collecteur Cryo-Polaire
  const cryoColStatic = mergeParts([
    hexBase(0.42, 0.08),
    cylPart(0.22, 0.26, 0.24, 8, 0, 0.19, 0),
    cylPart(0.08, 0.12, 0.32, 8, -0.16, 0.34, 0.12),
    cylPart(0.08, 0.12, 0.32, 8, 0.16, 0.34, -0.12),
    boxPart(0.32, 0.06, 0.08, 0, 0.36, 0),
  ]);
  const cryoColAccent = mergeParts([
    torusPart(0.20, 0.022, 0, 0.30, 0, Math.PI * 0.5),
    new THREE.SphereGeometry(0.09, 10, 8).translate(0, 0.44, 0),
  ]);

  // 10. Fonderie Alliage TiC
  const foundryStatic = mergeParts([
    hexBase(0.46, 0.09),
    boxPart(0.52, 0.26, 0.38, 0, 0.22, 0),
    cylPart(0.07, 0.09, 0.50, 8, -0.16, 0.48, -0.10),
    cylPart(0.07, 0.09, 0.50, 8, 0.16, 0.48, -0.10),
    boxPart(0.26, 0.12, 0.18, 0, 0.38, 0.12),
  ]);
  const foundryAccent = mergeParts([
    boxPart(0.38, 0.05, 0.04, 0, 0.26, 0.20),
    torusPart(0.08, 0.018, -0.16, 0.72, -0.10, Math.PI * 0.5),
    torusPart(0.08, 0.018, 0.16, 0.72, -0.10, Math.PI * 0.5),
  ]);

  // 11. Fabrique Micro-Circuits
  const microStatic = mergeParts([
    hexBase(0.44, 0.08),
    boxPart(0.48, 0.22, 0.40, 0, 0.19, 0),
    boxPart(0.30, 0.14, 0.26, -0.05, 0.36, 0),
    boxPart(0.10, 0.24, 0.10, 0.18, 0.34, 0.12),
    boxPart(0.44, 0.02, 0.02, 0, 0.31, -0.19),
  ]);
  const microAccent = mergeParts([
    boxPart(0.26, 0.025, 0.04, -0.05, 0.44, 0.09),
    boxPart(0.26, 0.025, 0.04, -0.05, 0.44, -0.09),
  ]);

  // 12. Raffinerie Deutérium
  const d2Static = mergeParts([
    hexBase(0.45, 0.08),
    cylPart(0.13, 0.14, 0.44, 10, -0.14, 0.30, 0.04),
    cylPart(0.09, 0.10, 0.60, 10, 0.15, 0.38, -0.06),
    cylPart(0.035, 0.035, 0.30, 6, 0, 0.30, 0, 0, Math.PI * 0.5),
    boxPart(0.22, 0.10, 0.22, 0.08, 0.13, 0.16),
  ]);
  const d2Accent = mergeParts([
    torusPart(0.14, 0.02, -0.14, 0.40, 0.04, Math.PI * 0.5),
    torusPart(0.10, 0.02, 0.15, 0.56, -0.06, Math.PI * 0.5),
  ]);

  // 13. Usine Quantique
  const qStatic = mergeParts([
    hexBase(0.46, 0.10),
    boxPart(0.42, 0.14, 0.42, 0, 0.17, 0),
    cylPart(0.05, 0.08, 0.42, 6, 0.20, 0.36, 0.20),
    cylPart(0.05, 0.08, 0.42, 6, -0.20, 0.36, 0.20),
    cylPart(0.05, 0.08, 0.42, 6, 0.20, 0.36, -0.20),
    cylPart(0.05, 0.08, 0.42, 6, -0.20, 0.36, -0.20),
    torusPart(0.24, 0.028, 0, 0.56, 0, Math.PI * 0.5),
  ]);
  const qAnim = mergeParts([
    new THREE.IcosahedronGeometry(0.13, 0).translate(0, 0.40, 0),
    torusPart(0.19, 0.018, 0, 0.40, 0, 0.7),
  ]);

  // 14. Récolteur Stratosphérique (Hélium-3)
  const he3Static = mergeParts([
    hexBase(0.43, 0.09),
    cylPart(0.06, 0.18, 0.68, 8, 0, 0.42, 0),
    boxPart(0.38, 0.05, 0.08, 0, 0.72, 0),
    boxPart(0.08, 0.05, 0.38, 0, 0.72, 0),
  ]);
  const he3Anim = mergeParts([
    torusPart(0.25, 0.028, 0, 0.76, 0, Math.PI * 0.5),
    boxPart(0.46, 0.02, 0.08, 0, 0.78, 0),
  ]);

  return {
    regolith_extractor: { staticGeo: regStatic, animGeo: regAnim, animType: 'bobY', accentColor: 0xb8734b, emissiveIntensity: 0.6, materialKind: 'steel' },
    silicon_drill: { staticGeo: siStatic, animGeo: siAnim, animType: 'spinY', accentColor: 0x7fd8ff, emissiveIntensity: 1.4, materialKind: 'steel' },
    cryo_collector: { staticGeo: cryoColStatic, accentGeo: cryoColAccent, accentColor: 0x9ad1e8, emissiveIntensity: 1.3, materialKind: 'steel' },
    alloy_foundry: { staticGeo: foundryStatic, accentGeo: foundryAccent, accentColor: 0xff4d00, emissiveIntensity: 2.0, materialKind: 'grid' },
    micro_fab: { staticGeo: microStatic, accentGeo: microAccent, accentColor: 0x38bdf8, emissiveIntensity: 1.7, materialKind: 'grid' },
    deuterium_refinery: { staticGeo: d2Static, accentGeo: d2Accent, accentColor: 0x00e5ff, emissiveIntensity: 1.9, materialKind: 'steel' },
    quantum_factory: { staticGeo: qStatic, animGeo: qAnim, animType: 'spinY', accentColor: 0x00ff9d, emissiveIntensity: 2.6, materialKind: 'steel' },
    stratosphere_harvester: { staticGeo: he3Static, animGeo: he3Anim, animType: 'spinY', accentColor: 0xffb703, emissiveIntensity: 2.2, materialKind: 'steel' },
  };
}
