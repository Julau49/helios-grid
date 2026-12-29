import * as THREE from 'three';
import { boxPart, cylPart, hexBase, mergeParts, torusPart, type BuildingGeometrySpec } from './EnergyModels';

/**
 * Groupe C — 8 bâtiments Support, Défense, Thermodynamique, Science & Ascenseur Orbital.
 */
export function buildSupportModels(): Record<string, BuildingGeometrySpec> {
  // 15. Tour de Refroidissement Cryo
  const cryoTowerStatic = mergeParts([
    hexBase(0.43, 0.08),
    cylPart(0.16, 0.25, 0.34, 12, 0, 0.24, 0),
    cylPart(0.22, 0.16, 0.26, 12, 0, 0.52, 0),
    boxPart(0.48, 0.28, 0.025, 0, 0.36, 0),
    boxPart(0.025, 0.28, 0.48, 0, 0.36, 0),
  ]);
  const cryoTowerAccent = mergeParts([
    torusPart(0.21, 0.024, 0, 0.65, 0, Math.PI * 0.5),
  ]);

  // 16. Batterie Défense Laser
  const laserDefStatic = mergeParts([
    hexBase(0.42, 0.09),
    cylPart(0.20, 0.25, 0.20, 8, 0, 0.18, 0),
    boxPart(0.22, 0.16, 0.24, 0, 0.33, 0),
  ]);
  const laserDefAnim = mergeParts([
    cylPart(0.032, 0.045, 0.44, 8, 0, 0.48, 0.12, 0.55),
    boxPart(0.08, 0.08, 0.16, 0, 0.42, 0.04),
  ]);

  // 17. Bouclier Magnétique Régional
  const shieldStatic = mergeParts([
    hexBase(0.44, 0.09),
    cylPart(0.14, 0.22, 0.28, 10, 0, 0.22, 0),
    cylPart(0.03, 0.03, 0.42, 6, 0, 0.50, 0),
  ]);
  const shieldAnim = mergeParts([
    torusPart(0.30, 0.018, 0, 0.38, 0, Math.PI * 0.5),
    torusPart(0.26, 0.016, 0, 0.38, 0, 0),
    new THREE.SphereGeometry(0.11, 12, 10).translate(0, 0.66, 0),
  ]);

  // 18. Pylône Haute Tension
  const pylonStatic = mergeParts([
    hexBase(0.34, 0.07),
    cylPart(0.035, 0.10, 0.66, 4, 0, 0.39, 0),
    boxPart(0.44, 0.035, 0.04, 0, 0.54, 0),
    boxPart(0.30, 0.035, 0.04, 0, 0.66, 0),
  ]);
  const pylonAccent = mergeParts([
    new THREE.SphereGeometry(0.04, 8, 8).translate(0.22, 0.52, 0),
    new THREE.SphereGeometry(0.04, 8, 8).translate(-0.22, 0.52, 0),
    new THREE.SphereGeometry(0.045, 8, 8).translate(0, 0.74, 0),
  ]);

  // 19. Plateforme de Lancement Spatial
  const padStatic = mergeParts([
    hexBase(0.46, 0.11),
    cylPart(0.34, 0.38, 0.06, 12, 0, 0.13, 0),
    boxPart(0.07, 0.62, 0.07, -0.26, 0.42, -0.14),
    boxPart(0.24, 0.05, 0.06, -0.14, 0.60, -0.14),
    cylPart(0.055, 0.08, 0.44, 10, 0.02, 0.38, 0.02),
    new THREE.ConeGeometry(0.055, 0.14, 10).translate(0.02, 0.67, 0.02),
  ]);
  const padAccent = mergeParts([
    torusPart(0.30, 0.018, 0, 0.17, 0, Math.PI * 0.5),
  ]);

  // 20. Laboratoire de Télémétrie (Science Ω)
  const labStatic = mergeParts([
    hexBase(0.44, 0.08),
    boxPart(0.44, 0.22, 0.32, 0, 0.19, 0),
    new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.30, 0),
    cylPart(0.02, 0.025, 0.24, 6, 0.16, 0.40, 0.12),
  ]);
  const labAnim = mergeParts([
    new THREE.CylinderGeometry(0.16, 0.03, 0.06, 12, 1, true).rotateX(0.9).translate(-0.14, 0.44, -0.06),
  ]);

  // 21. Hub de Drones Maintenance
  const hubStatic = mergeParts([
    hexBase(0.44, 0.08),
    cylPart(0.24, 0.30, 0.18, 6, 0, 0.17, 0),
    boxPart(0.16, 0.18, 0.16, 0, 0.34, 0),
    cylPart(0.025, 0.025, 0.22, 6, 0, 0.52, 0),
  ]);
  const hubAccent = mergeParts([
    torusPart(0.26, 0.02, 0, 0.26, 0, Math.PI * 0.5),
    new THREE.SphereGeometry(0.05, 8, 8).translate(0, 0.64, 0),
  ]);

  // 22. Ascenseur Orbital (Câble carbone géostationnaire montant dans l'espace !)
  const elevStatic = mergeParts([
    hexBase(0.48, 0.14),
    cylPart(0.26, 0.36, 0.34, 12, 0, 0.26, 0),
    boxPart(0.09, 0.62, 0.09, 0.24, 0.40, 0, 0, 0, -0.25),
    boxPart(0.09, 0.62, 0.09, -0.24, 0.40, 0, 0, 0, 0.25),
    boxPart(0.09, 0.62, 0.09, 0, 0.40, 0.24, 0.25, 0, 0),
    boxPart(0.09, 0.62, 0.09, 0, 0.40, -0.24, -0.25, 0, 0),
    torusPart(0.32, 0.04, 0, 0.66, 0, Math.PI * 0.5),
    // Câble vertical vers le contrepoids orbital
    cylPart(0.028, 0.028, 7.6, 8, 0, 4.4, 0),
    // Contrepoids orbital
    boxPart(0.64, 0.22, 0.64, 0, 8.2, 0),
    torusPart(0.58, 0.032, 0, 8.2, 0, Math.PI * 0.5),
  ]);
  const elevAnim = mergeParts([
    cylPart(0.11, 0.11, 0.18, 8, 0, 0.9, 0),
    torusPart(0.14, 0.022, 0, 0.9, 0, Math.PI * 0.5),
  ]);

  return {
    cryo_tower: { staticGeo: cryoTowerStatic, accentGeo: cryoTowerAccent, accentColor: 0x7fd8ff, emissiveIntensity: 1.6, materialKind: 'steel' },
    laser_defense: { staticGeo: laserDefStatic, animGeo: laserDefAnim, animType: 'spinY', accentColor: 0xff1e42, emissiveIntensity: 1.9, materialKind: 'steel' },
    magnetic_shield: { staticGeo: shieldStatic, animGeo: shieldAnim, animType: 'pulse', accentColor: 0x00e5ff, emissiveIntensity: 2.2, materialKind: 'steel' },
    hv_pylon: { staticGeo: pylonStatic, accentGeo: pylonAccent, accentColor: 0xffb703, emissiveIntensity: 2.0, materialKind: 'steel' },
    launch_pad: { staticGeo: padStatic, accentGeo: padAccent, accentColor: 0xffb703, emissiveIntensity: 1.5, materialKind: 'steel' },
    telemetry_lab: { staticGeo: labStatic, animGeo: labAnim, animType: 'spinY', accentColor: 0x00e5ff, emissiveIntensity: 1.9, materialKind: 'grid' },
    drone_hub: { staticGeo: hubStatic, accentGeo: hubAccent, accentColor: 0x00ff9d, emissiveIntensity: 1.8, materialKind: 'steel' },
    space_elevator: { staticGeo: elevStatic, animGeo: elevAnim, animType: 'elevator', accentColor: 0x00ff9d, emissiveIntensity: 2.5, materialKind: 'steel' },
  };
}
