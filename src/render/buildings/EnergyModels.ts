import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface BuildingGeometrySpec {
  staticGeo: THREE.BufferGeometry;
  accentGeo?: THREE.BufferGeometry;
  animGeo?: THREE.BufferGeometry;
  animType?: 'spinY' | 'pulse' | 'bobY' | 'tiltSun' | 'elevator';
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

export function hexBase(radius = 0.42, height = 0.08): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius * 0.94, radius, height, 6);
  g.translate(0, height * 0.5, 0);
  return g;
}

export function boxPart(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function cylPart(rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function torusPart(r: number, tube: number, x = 0, y = 0, z = 0, rx = 0): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 8, 24);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}

/**
 * Groupe A — 6 bâtiments Énergie détaillés multi-éléments.
 */
export function buildEnergyModels(): Record<string, BuildingGeometrySpec> {
  // 1. Panneau Solaire orientable
  const solarStatic = mergeParts([
    hexBase(0.38, 0.07),
    cylPart(0.055, 0.085, 0.24, 8, 0, 0.16, 0),
    boxPart(0.18, 0.06, 0.14, 0, 0.28, 0),
  ]);
  const solarAnim = mergeParts([
    boxPart(0.56, 0.025, 0.34, 0, 0.34, 0, 0.42, 0, 0),
    boxPart(0.58, 0.018, 0.03, 0, 0.34, 0, 0.42, 0, 0),
  ]);

  // 2. Batterie Lithium-Soufre
  const batStatic = mergeParts([
    hexBase(0.41, 0.08),
    cylPart(0.11, 0.11, 0.34, 10, -0.15, 0.25, -0.1),
    cylPart(0.11, 0.11, 0.34, 10, 0.15, 0.25, -0.1),
    cylPart(0.11, 0.11, 0.34, 10, 0, 0.25, 0.15),
    boxPart(0.38, 0.05, 0.32, 0, 0.43, 0.01),
  ]);
  const batAccent = mergeParts([
    torusPart(0.12, 0.016, -0.15, 0.34, -0.1, Math.PI * 0.5),
    torusPart(0.12, 0.016, 0.15, 0.34, -0.1, Math.PI * 0.5),
    torusPart(0.12, 0.016, 0, 0.34, 0.15, Math.PI * 0.5),
  ]);

  // 3. Centrale Géothermique
  const geoStatic = mergeParts([
    hexBase(0.44, 0.09),
    cylPart(0.16, 0.24, 0.52, 12, -0.06, 0.32, 0),
    boxPart(0.24, 0.24, 0.28, 0.18, 0.20, 0),
    cylPart(0.04, 0.04, 0.32, 8, 0.18, 0.40, 0.08),
    cylPart(0.035, 0.035, 0.38, 8, 0.08, 0.26, -0.16, 0, Math.PI * 0.5),
  ]);
  const geoAccent = mergeParts([
    torusPart(0.18, 0.025, -0.06, 0.54, 0, Math.PI * 0.5),
    boxPart(0.14, 0.06, 0.14, 0.18, 0.33, 0),
  ]);

  // 4. Réacteur Fusion Tokamak
  const tokStatic = mergeParts([
    hexBase(0.46, 0.1),
    cylPart(0.32, 0.36, 0.12, 12, 0, 0.15, 0),
    boxPart(0.08, 0.36, 0.08, 0.26, 0.34, 0),
    boxPart(0.08, 0.36, 0.08, -0.26, 0.34, 0),
    boxPart(0.08, 0.36, 0.08, 0, 0.34, 0.26),
    boxPart(0.08, 0.36, 0.08, 0, 0.34, -0.26),
    cylPart(0.16, 0.22, 0.12, 12, 0, 0.54, 0),
  ]);
  const tokAnim = mergeParts([
    torusPart(0.25, 0.055, 0, 0.34, 0, Math.PI * 0.5),
    torusPart(0.18, 0.022, 0, 0.46, 0, Math.PI * 0.5),
  ]);

  // 5. Condensateur de Tempête
  const stormStatic = mergeParts([
    hexBase(0.42, 0.08),
    cylPart(0.04, 0.11, 0.72, 8, 0, 0.42, 0),
    cylPart(0.03, 0.05, 0.44, 6, 0.19, 0.26, 0.12, 0, 0.35),
    cylPart(0.03, 0.05, 0.44, 6, -0.19, 0.26, 0.12, 0, -0.35),
    cylPart(0.03, 0.05, 0.44, 6, 0, 0.26, -0.21, 0.35, 0),
  ]);
  const stormAccent = mergeParts([
    torusPart(0.22, 0.022, 0, 0.52, 0, Math.PI * 0.5),
    torusPart(0.14, 0.02, 0, 0.68, 0, Math.PI * 0.5),
    new THREE.OctahedronGeometry(0.075).translate(0, 0.82, 0),
  ]);

  // 6. Relais Laser Orbital
  const laserStatic = mergeParts([
    hexBase(0.42, 0.09),
    cylPart(0.18, 0.26, 0.22, 8, 0, 0.2, 0),
    boxPart(0.09, 0.46, 0.09, 0.14, 0.42, 0),
    boxPart(0.09, 0.46, 0.09, -0.14, 0.42, 0),
    torusPart(0.22, 0.028, 0, 0.62, 0, 0),
  ]);
  const laserAnim = mergeParts([
    new THREE.OctahedronGeometry(0.11).translate(0, 0.62, 0),
    cylPart(0.02, 0.02, 0.34, 8, 0, 0.78, 0),
  ]);

  return {
    solar_panel: { staticGeo: solarStatic, animGeo: solarAnim, animType: 'tiltSun', accentColor: 0x38bdf8, emissiveIntensity: 0.4, materialKind: 'solar' },
    battery_ls: { staticGeo: batStatic, accentGeo: batAccent, accentColor: 0x00ff9d, emissiveIntensity: 1.5, materialKind: 'steel' },
    geothermal_plant: { staticGeo: geoStatic, accentGeo: geoAccent, accentColor: 0xff4d00, emissiveIntensity: 2.1, materialKind: 'grid' },
    tokamak_fusion: { staticGeo: tokStatic, animGeo: tokAnim, animType: 'pulse', accentColor: 0x00e5ff, emissiveIntensity: 2.6, materialKind: 'steel' },
    storm_condenser: { staticGeo: stormStatic, accentGeo: stormAccent, accentColor: 0xffb703, emissiveIntensity: 2.0, materialKind: 'steel' },
    laser_relay: { staticGeo: laserStatic, animGeo: laserAnim, animType: 'spinY', accentColor: 0x00e5ff, emissiveIntensity: 2.8, materialKind: 'steel' },
  };
}
