import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface BuildingGeometrySpec {
  staticGeo: THREE.BufferGeometry;
  titaniumGeo?: THREE.BufferGeometry;
  accentGeo?: THREE.BufferGeometry;
  animGeo?: THREE.BufferGeometry;
  animType?: 'spinY' | 'pulse' | 'bobY' | 'tiltSun' | 'elevator' | 'spinDrum';
  accentColor: number;
  emissiveIntensity: number;
  materialKind: 'steel' | 'solar' | 'grid';
}

function normalizeGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = g.index ? g.toNonIndexed() : g.clone();
  if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
  if (!nonIndexed.getAttribute('uv')) {
    const count = nonIndexed.getAttribute('position').count;
    nonIndexed.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  return nonIndexed;
}

export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeGeo);
  const merged = mergeGeometries(normalized, false);
  for (const p of normalized) p.dispose();
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Échec de mergeGeometries pour un modèle 3D');
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Socle hexagonal chanfreiné à double étage avec contreforts radiaux */
export function hexFoundation(radius = 0.44, height = 0.1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    cylPart(radius * 0.94, radius, height * 0.65, 6, 0, height * 0.325, 0),
    cylPart(radius * 0.80, radius * 0.86, height * 0.42, 6, 0, height * 0.82, 0),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * radius * 0.84;
    const z = Math.sin(a) * radius * 0.84;
    const b = new THREE.BoxGeometry(0.055, height * 0.95, 0.085);
    b.rotateY(-a + Math.PI * 0.5);
    b.translate(x, height * 0.48, z);
    parts.push(b);
  }
  return mergeParts(parts);
}

export function boxPart(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function cylPart(rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function torusPart(r: number, tube: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, seg = 28): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 10, seg);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export function spherePart(r: number, x = 0, y = 0, z = 0, seg = 14): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.75)));
  g.translate(x, y, z);
  return g;
}

/**
 * Groupe A — 6 bâtiments Énergie haute finition multi-matériaux (Acier + Titane + HDR).
 */
export function buildEnergyModels(): Record<string, BuildingGeometrySpec> {
  // 1. Panneau Solaire double-aile orientable avec vérin hydraulique et cadre titane
  const solarStatic = mergeParts([
    hexFoundation(0.40, 0.085),
    cylPart(0.06, 0.095, 0.24, 10, 0, 0.18, 0),
    boxPart(0.24, 0.07, 0.16, 0, 0.30, 0),
    cylPart(0.025, 0.025, 0.22, 6, -0.09, 0.20, 0.08, 0, 0, 0.25),
    cylPart(0.025, 0.025, 0.22, 6, 0.09, 0.20, -0.08, 0, 0, -0.25),
  ]);
  const solarTi = mergeParts([
    boxPart(0.18, 0.04, 0.18, 0, 0.11, 0),
    boxPart(0.05, 0.16, 0.05, 0, 0.22, -0.07),
    torusPart(0.10, 0.015, 0, 0.28, 0, Math.PI * 0.5),
  ]);
  const solarAnim = mergeParts([
    boxPart(0.62, 0.024, 0.36, 0, 0.36, 0, 0.44, 0, 0),
    boxPart(0.64, 0.028, 0.028, 0, 0.36, 0, 0.44, 0, 0),
    boxPart(0.028, 0.028, 0.38, 0.30, 0.36, 0, 0.44, 0, 0),
    boxPart(0.028, 0.028, 0.38, -0.30, 0.36, 0, 0.44, 0, 0),
  ]);
  const solarAccent = mergeParts([
    boxPart(0.10, 0.018, 0.025, 0, 0.34, 0.09),
  ]);

  // 2. Batterie Lithium-Soufre (4 cellules blindées, collecteur supérieur, barres bus, anneaux de charge HDR)
  const batStatic = mergeParts([
    hexFoundation(0.43, 0.095),
    cylPart(0.105, 0.115, 0.36, 12, -0.15, 0.27, -0.12),
    cylPart(0.105, 0.115, 0.36, 12, 0.15, 0.27, -0.12),
    cylPart(0.105, 0.115, 0.36, 12, -0.15, 0.27, 0.12),
    cylPart(0.105, 0.115, 0.36, 12, 0.15, 0.27, 0.12),
    boxPart(0.44, 0.06, 0.38, 0, 0.46, 0),
    cylPart(0.025, 0.025, 0.22, 6, 0, 0.56, 0),
  ]);
  const batTi = mergeParts([
    cylPart(0.12, 0.12, 0.05, 12, -0.15, 0.14, -0.12),
    cylPart(0.12, 0.12, 0.05, 12, 0.15, 0.14, -0.12),
    cylPart(0.12, 0.12, 0.05, 12, -0.15, 0.14, 0.12),
    cylPart(0.12, 0.12, 0.05, 12, 0.15, 0.14, 0.12),
    boxPart(0.36, 0.04, 0.14, 0, 0.50, 0),
    boxPart(0.14, 0.04, 0.32, 0, 0.50, 0),
  ]);
  const batAccent = mergeParts([
    torusPart(0.112, 0.014, -0.15, 0.33, -0.12, Math.PI * 0.5),
    torusPart(0.112, 0.014, 0.15, 0.33, -0.12, Math.PI * 0.5),
    torusPart(0.112, 0.014, -0.15, 0.33, 0.12, Math.PI * 0.5),
    torusPart(0.112, 0.014, 0.15, 0.33, 0.12, Math.PI * 0.5),
    spherePart(0.032, 0, 0.68, 0, 10),
  ]);

  // 3. Centrale Géothermique (tour hyperboloïde + échangeurs tubulaires + salle turbines + panaches thermiques)
  const geoStatic = mergeParts([
    hexFoundation(0.46, 0.11),
    cylPart(0.14, 0.23, 0.30, 14, -0.09, 0.25, -0.03),
    cylPart(0.19, 0.14, 0.26, 14, -0.09, 0.52, -0.03),
    boxPart(0.26, 0.24, 0.32, 0.19, 0.22, 0.04),
    cylPart(0.042, 0.042, 0.38, 8, 0.22, 0.44, 0.11),
    cylPart(0.032, 0.032, 0.30, 8, 0.14, 0.38, -0.09),
  ]);
  const geoTi = mergeParts([
    torusPart(0.16, 0.024, -0.09, 0.40, -0.03, Math.PI * 0.5),
    cylPart(0.045, 0.045, 0.36, 8, 0.05, 0.26, -0.18, 0, 0, Math.PI * 0.5),
    cylPart(0.045, 0.045, 0.34, 8, 0.05, 0.18, 0.16, 0, 0, Math.PI * 0.5),
    boxPart(0.28, 0.04, 0.34, 0.19, 0.35, 0.04),
  ]);
  const geoAccent = mergeParts([
    torusPart(0.175, 0.024, -0.09, 0.64, -0.03, Math.PI * 0.5),
    boxPart(0.18, 0.035, 0.04, 0.19, 0.25, 0.21),
    boxPart(0.04, 0.035, 0.18, 0.33, 0.25, 0.04),
  ]);

  // 4. Réacteur Fusion Tokamak (enceinte de confinement à 8 bobines toroïdales + cœur plasma HDR)
  const tokParts: THREE.BufferGeometry[] = [
    hexFoundation(0.47, 0.115),
    cylPart(0.32, 0.37, 0.12, 16, 0, 0.16, 0),
    cylPart(0.12, 0.16, 0.46, 12, 0, 0.38, 0),
    cylPart(0.18, 0.26, 0.12, 16, 0, 0.60, 0),
    cylPart(0.05, 0.08, 0.26, 8, 0, 0.78, 0),
  ];
  const tokTiParts: THREE.BufferGeometry[] = [
    torusPart(0.24, 0.025, 0, 0.22, 0, Math.PI * 0.5),
    torusPart(0.24, 0.025, 0, 0.52, 0, Math.PI * 0.5),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * 0.27;
    const z = Math.sin(a) * 0.27;
    const arch = boxPart(0.055, 0.36, 0.11, x, 0.37, z, 0, -a, 0);
    tokTiParts.push(arch);
  }
  const tokStatic = mergeParts(tokParts);
  const tokTi = mergeParts(tokTiParts);
  const tokAnim = mergeParts([
    torusPart(0.24, 0.056, 0, 0.37, 0, Math.PI * 0.5, 0, 32),
    torusPart(0.17, 0.020, 0, 0.49, 0, Math.PI * 0.5),
    spherePart(0.055, 0, 0.92, 0, 10),
  ]);

  // 5. Condensateur de Tempête (flèche paratonnerre tripode + bobines Tesla étagées + condensateurs sphériques)
  const stormStatic = mergeParts([
    hexFoundation(0.44, 0.1),
    cylPart(0.045, 0.13, 0.80, 10, 0, 0.48, 0),
    cylPart(0.032, 0.055, 0.52, 6, 0.22, 0.28, 0.13, 0, 0, 0.42),
    cylPart(0.032, 0.055, 0.52, 6, -0.22, 0.28, 0.13, 0, 0, -0.42),
    cylPart(0.032, 0.055, 0.52, 6, 0, 0.28, -0.24, 0.42, 0, 0),
    spherePart(0.095, 0.22, 0.20, -0.14),
    spherePart(0.095, -0.22, 0.20, -0.14),
  ]);
  const stormTi = mergeParts([
    cylPart(0.16, 0.19, 0.08, 12, 0, 0.24, 0),
    torusPart(0.24, 0.020, 0, 0.44, 0, Math.PI * 0.5),
    torusPart(0.17, 0.018, 0, 0.62, 0, Math.PI * 0.5),
  ]);
  const stormAccent = mergeParts([
    torusPart(0.21, 0.020, 0, 0.54, 0, Math.PI * 0.5),
    torusPart(0.13, 0.018, 0, 0.72, 0, Math.PI * 0.5),
    new THREE.OctahedronGeometry(0.095).translate(0, 0.92, 0),
  ]);

  // 6. Relais Laser Orbital (cardan double axe + anneau optique de focalisation + cristal émetteur)
  const laserStatic = mergeParts([
    hexFoundation(0.45, 0.11),
    cylPart(0.18, 0.27, 0.22, 12, 0, 0.21, 0),
    boxPart(0.08, 0.52, 0.11, 0.18, 0.48, 0),
    boxPart(0.08, 0.52, 0.11, -0.18, 0.48, 0),
  ]);
  const laserTi = mergeParts([
    torusPart(0.26, 0.032, 0, 0.68, 0, 0),
    torusPart(0.22, 0.022, 0, 0.34, 0, Math.PI * 0.5),
    boxPart(0.46, 0.04, 0.12, 0, 0.68, 0),
  ]);
  const laserAnim = mergeParts([
    new THREE.OctahedronGeometry(0.12).translate(0, 0.68, 0),
    cylPart(0.022, 0.022, 0.46, 8, 0, 0.88, 0),
    torusPart(0.15, 0.016, 0, 0.68, 0, Math.PI * 0.5),
  ]);

  return {
    solar_panel: { staticGeo: solarStatic, titaniumGeo: solarTi, accentGeo: solarAccent, animGeo: solarAnim, animType: 'tiltSun', accentColor: 0x6ce0ff, emissiveIntensity: 1.25, materialKind: 'solar' },
    battery_ls: { staticGeo: batStatic, titaniumGeo: batTi, accentGeo: batAccent, accentColor: 0x67d8a8, emissiveIntensity: 1.35, materialKind: 'steel' },
    geothermal_plant: { staticGeo: geoStatic, titaniumGeo: geoTi, accentGeo: geoAccent, accentColor: 0xff7a59, emissiveIntensity: 1.45, materialKind: 'grid' },
    tokamak_fusion: { staticGeo: tokStatic, titaniumGeo: tokTi, animGeo: tokAnim, animType: 'pulse', accentColor: 0x6ce0ff, emissiveIntensity: 1.55, materialKind: 'steel' },
    storm_condenser: { staticGeo: stormStatic, titaniumGeo: stormTi, accentGeo: stormAccent, accentColor: 0xf4be6b, emissiveIntensity: 1.4, materialKind: 'steel' },
    laser_relay: { staticGeo: laserStatic, titaniumGeo: laserTi, animGeo: laserAnim, animType: 'spinY', accentColor: 0x7ce8ff, emissiveIntensity: 1.5, materialKind: 'steel' },
  };
}
