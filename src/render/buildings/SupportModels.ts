import * as THREE from 'three';
import { boxPart, cylPart, hexFoundation, mergeParts, spherePart, torusPart, type BuildingGeometrySpec } from './EnergyModels';

/**
 * Groupe C — 8 bâtiments Support, Défense, Thermodynamique, Science & Ascenseur Orbital Monumental.
 */
export function buildSupportModels(): Record<string, BuildingGeometrySpec> {
  // 15. Tour de Refroidissement Cryo (radiateurs en croix + coiffe givrée + anneau bleu glacé)
  const cryoStatic = mergeParts([
    hexFoundation(0.45, 0.10),
    cylPart(0.15, 0.26, 0.36, 14, 0, 0.26, 0),
    cylPart(0.23, 0.15, 0.28, 14, 0, 0.56, 0),
  ]);
  const cryoTi = mergeParts([
    boxPart(0.56, 0.30, 0.028, 0, 0.38, 0),
    boxPart(0.028, 0.30, 0.56, 0, 0.38, 0),
    boxPart(0.42, 0.28, 0.028, 0, 0.38, 0, 0, Math.PI * 0.25),
    boxPart(0.42, 0.28, 0.028, 0, 0.38, 0, 0, -Math.PI * 0.25),
    torusPart(0.20, 0.02, 0, 0.38, 0, Math.PI * 0.5),
  ]);
  const cryoAccent = mergeParts([
    torusPart(0.225, 0.026, 0, 0.69, 0, Math.PI * 0.5),
    spherePart(0.06, 0, 0.64, 0, 10),
  ]);

  // 16. Batterie Défense Laser (bunker octogonal + tourelle double canon orientable)
  const defStatic = mergeParts([
    hexFoundation(0.44, 0.11),
    cylPart(0.21, 0.28, 0.22, 8, 0, 0.20, 0),
  ]);
  const defTi = mergeParts([
    boxPart(0.28, 0.14, 0.28, 0, 0.34, 0),
    torusPart(0.22, 0.022, 0, 0.26, 0, Math.PI * 0.5),
  ]);
  const defAnim = mergeParts([
    cylPart(0.028, 0.042, 0.48, 8, -0.06, 0.50, 0.14, 0.58),
    cylPart(0.028, 0.042, 0.48, 8, 0.06, 0.50, 0.14, 0.58),
    boxPart(0.18, 0.08, 0.18, 0, 0.44, 0.02),
  ]);

  // 17. Bouclier Magnétique Régional (pylône multipolaire + anneaux gyroscopiques cyan)
  const shStatic = mergeParts([
    hexFoundation(0.45, 0.105),
    cylPart(0.15, 0.24, 0.30, 12, 0, 0.24, 0),
    cylPart(0.036, 0.048, 0.48, 8, 0, 0.54, 0),
  ]);
  const shTi = mergeParts([
    boxPart(0.38, 0.06, 0.09, 0, 0.20, 0),
    boxPart(0.09, 0.06, 0.38, 0, 0.20, 0),
    cylPart(0.12, 0.14, 0.08, 12, 0, 0.40, 0),
  ]);
  const shAnim = mergeParts([
    torusPart(0.32, 0.020, 0, 0.44, 0, Math.PI * 0.5),
    torusPart(0.28, 0.018, 0, 0.44, 0, 0.15),
    spherePart(0.115, 0, 0.72, 0, 14),
  ]);

  // 18. Pylône Haute Tension (treillis effilé + isolateurs doubles + sphères conductrices)
  const pyStatic = mergeParts([
    hexFoundation(0.36, 0.085),
    cylPart(0.035, 0.11, 0.72, 4, 0, 0.43, 0),
    boxPart(0.50, 0.038, 0.045, 0, 0.58, 0),
    boxPart(0.34, 0.038, 0.045, 0, 0.70, 0),
  ]);
  const pyTi = mergeParts([
    torusPart(0.10, 0.015, 0, 0.42, 0, Math.PI * 0.5),
    torusPart(0.075, 0.014, 0, 0.54, 0, Math.PI * 0.5),
  ]);
  const pyAccent = mergeParts([
    spherePart(0.046, 0.25, 0.56, 0, 10),
    spherePart(0.046, -0.25, 0.56, 0, 10),
    spherePart(0.052, 0, 0.80, 0, 10),
  ]);

  // 19. Plateforme de Lancement Spatial (pas circulaire + tour ombilicale + lanceur orbital blanc)
  const padStatic = mergeParts([
    hexFoundation(0.47, 0.115),
    cylPart(0.36, 0.40, 0.06, 16, 0, 0.14, 0),
    boxPart(0.075, 0.68, 0.075, -0.27, 0.46, -0.14),
    boxPart(0.28, 0.05, 0.05, -0.14, 0.62, -0.14),
    boxPart(0.22, 0.04, 0.04, -0.16, 0.42, -0.14),
  ]);
  const padTi = mergeParts([
    cylPart(0.058, 0.088, 0.48, 12, 0.02, 0.42, 0.02),
    new THREE.ConeGeometry(0.058, 0.16, 12).translate(0.02, 0.74, 0.02),
    cylPart(0.032, 0.038, 0.26, 8, 0.10, 0.30, 0.02),
    cylPart(0.032, 0.038, 0.26, 8, -0.06, 0.30, 0.02),
  ]);
  const padAccent = mergeParts([
    torusPart(0.32, 0.020, 0, 0.175, 0, Math.PI * 0.5),
    spherePart(0.032, -0.27, 0.82, -0.14, 8),
  ]);

  // 20. Laboratoire de Télémétrie (dôme observatoire blanc + aile communication + parabole orientable)
  const labStatic = mergeParts([
    hexFoundation(0.45, 0.10),
    boxPart(0.46, 0.22, 0.34, 0, 0.20, 0),
    cylPart(0.022, 0.028, 0.28, 6, 0.17, 0.44, 0.12),
  ]);
  const labTi = mergeParts([
    new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.31, 0),
    boxPart(0.14, 0.16, 0.24, -0.22, 0.24, 0.06),
  ]);
  const labAnim = mergeParts([
    new THREE.CylinderGeometry(0.18, 0.032, 0.065, 16, 1, true).rotateX(0.92).translate(-0.14, 0.49, -0.08),
    spherePart(0.04, -0.14, 0.52, -0.04, 8),
  ]);

  // 21. Hub de Drones Maintenance (hangar hexagonal avec piste éclairée + antenne télémétrie)
  const hubStatic = mergeParts([
    hexFoundation(0.45, 0.10),
    cylPart(0.26, 0.32, 0.18, 6, 0, 0.18, 0),
    cylPart(0.025, 0.025, 0.30, 6, 0, 0.56, 0),
  ]);
  const hubTi = mergeParts([
    boxPart(0.20, 0.18, 0.20, 0, 0.34, 0),
    boxPart(0.32, 0.04, 0.10, 0, 0.42, 0),
    boxPart(0.10, 0.04, 0.32, 0, 0.42, 0),
  ]);
  const hubAccent = mergeParts([
    torusPart(0.28, 0.022, 0, 0.275, 0, Math.PI * 0.5),
    spherePart(0.055, 0, 0.72, 0, 10),
  ]);

  // 22. Ascenseur Orbital Monumental (socle gigantesque + 4 arcs haubans + câble carbone + station contrepoids)
  const elevStatic = mergeParts([
    hexFoundation(0.49, 0.15),
    cylPart(0.26, 0.38, 0.38, 16, 0, 0.30, 0),
    boxPart(0.095, 0.72, 0.095, 0.25, 0.45, 0, 0, 0, -0.26),
    boxPart(0.095, 0.72, 0.095, -0.25, 0.45, 0, 0, 0, 0.26),
    boxPart(0.095, 0.72, 0.095, 0, 0.45, 0.25, 0.26, 0, 0),
    boxPart(0.095, 0.72, 0.095, 0, 0.45, -0.25, -0.26, 0, 0),
    // Câble carbone géostationnaire montant très haut dans l'espace
    cylPart(0.032, 0.032, 8.6, 10, 0, 4.9, 0),
    // Contrepoids / Station orbitale de transfert
    boxPart(0.84, 0.24, 0.84, 0, 9.2, 0),
    boxPart(1.65, 0.05, 0.24, 0, 9.2, 0),
  ]);
  const elevTi = mergeParts([
    torusPart(0.36, 0.048, 0, 0.72, 0, Math.PI * 0.5),
    torusPart(0.68, 0.042, 0, 9.2, 0, Math.PI * 0.5),
    torusPart(0.42, 0.028, 0, 4.6, 0, Math.PI * 0.5),
  ]);
  const elevAnim = mergeParts([
    cylPart(0.125, 0.125, 0.24, 10, 0, 1.0, 0),
    torusPart(0.16, 0.026, 0, 1.0, 0, Math.PI * 0.5),
  ]);

  return {
    cryo_tower: { staticGeo: cryoStatic, titaniumGeo: cryoTi, accentGeo: cryoAccent, accentColor: 0xa8e8ff, emissiveIntensity: 1.35, materialKind: 'steel' },
    laser_defense: { staticGeo: defStatic, titaniumGeo: defTi, animGeo: defAnim, animType: 'spinY', accentColor: 0xff7070, emissiveIntensity: 1.4, materialKind: 'steel' },
    magnetic_shield: { staticGeo: shStatic, titaniumGeo: shTi, animGeo: shAnim, animType: 'pulse', accentColor: 0x6ce0ff, emissiveIntensity: 1.5, materialKind: 'steel' },
    hv_pylon: { staticGeo: pyStatic, titaniumGeo: pyTi, accentGeo: pyAccent, accentColor: 0xf4be6b, emissiveIntensity: 1.4, materialKind: 'steel' },
    launch_pad: { staticGeo: padStatic, titaniumGeo: padTi, accentGeo: padAccent, accentColor: 0xf4be6b, emissiveIntensity: 1.35, materialKind: 'steel' },
    telemetry_lab: { staticGeo: labStatic, titaniumGeo: labTi, animGeo: labAnim, animType: 'spinY', accentColor: 0x6ce0ff, emissiveIntensity: 1.4, materialKind: 'grid' },
    drone_hub: { staticGeo: hubStatic, titaniumGeo: hubTi, accentGeo: hubAccent, accentColor: 0x67d8a8, emissiveIntensity: 1.35, materialKind: 'steel' },
    space_elevator: { staticGeo: elevStatic, titaniumGeo: elevTi, animGeo: elevAnim, animType: 'elevator', accentColor: 0x67d8a8, emissiveIntensity: 1.55, materialKind: 'steel' },
  };
}
