import * as THREE from 'three';
import type { BuildingInstance, PowerGridSnapshot, TileData } from '../engine/types';

export interface ProjectedBadge {
  tileId: number;
  x: number;
  y: number;
  kind: 'power' | 'heat' | 'damage';
}

const _pos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _norm = new THREE.Vector3();

/**
 * Projection world-space -> screen-space pour les badges diégétiques cliquables
 * (sans aucune allocation d'objet Three.js dans la boucle 60 FPS).
 */
export function computeDiegeticBadges(
  tiles: TileData[],
  planetRadius: number,
  buildings: Record<number, BuildingInstance>,
  power: PowerGridSnapshot,
  camera: THREE.Camera,
  width: number,
  height: number
): ProjectedBadge[] {
  const badges: ProjectedBadge[] = [];
  if (width <= 0 || height <= 0) return badges;

  camera.getWorldPosition(_camDir).normalize();

  for (const b of Object.values(buildings)) {
    let kind: ProjectedBadge['kind'] | null = null;
    if (b.enabled && (power.tilePowerRatio[b.tileId] ?? 0) < 0.25) kind = 'power';
    else if (b.localHeat > 80) kind = 'heat';
    else if (b.integrity < 50) kind = 'damage';
    if (!kind) continue;

    const tile = tiles[b.tileId];
    if (!tile) continue;
    _norm.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
    // Masquer les badges sur la face cachée de la planète
    if (_norm.dot(_camDir) < 0.12) continue;

    _pos.copy(_norm).multiplyScalar(planetRadius + tile.altitude + 0.85);
    _pos.project(camera);
    if (_pos.z > 1 || _pos.z < -1) continue;

    const x = (_pos.x * 0.5 + 0.5) * width;
    const y = (-_pos.y * 0.5 + 0.5) * height;
    if (x < 16 || x > width - 16 || y < 56 || y > height - 80) continue;

    badges.push({ tileId: b.tileId, x, y, kind });
    if (badges.length >= 12) break;
  }
  return badges;
}
