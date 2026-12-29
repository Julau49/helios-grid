import * as THREE from 'three';
import type { AnomalyInstance } from '../engine/narrative_types';
import type { TileData } from '../engine/types';

const MAX_MARKERS = 12;
const _up = new THREE.Vector3(0, 1, 0);
const _norm = new THREE.Vector3();
const _hqNorm = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();

/**
 * Balises d'anomalies Diorama (v6.0.1) :
 * - Petit losange/octaèdre lumineux aqua-miel flottant doucement au-dessus de la tuile
 * - Fin halo plat ras du sol pulsant tranquillement (aucun anneau épais ni tige grise rigide)
 * - Drone éclaireur + cône de scan doux pendant l'expédition
 * Zéro allocation new THREE.* dans update().
 */
export class AnomalyMarkers {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  private ringMesh: THREE.InstancedMesh;
  private gemMesh: THREE.InstancedMesh;
  private droneMesh: THREE.Mesh;
  private scanCone: THREE.Mesh;
  private scanConeMat: THREE.MeshBasicMaterial;
  private activeList: AnomalyInstance[] = [];
  private hqTileId = 0;

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // Fin halo plat ras du sol
    const ringGeo = new THREE.RingGeometry(0.16, 0.21, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_MARKERS);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;

    // Petit cristal/octaèdre flottant aqua-miel (remplace la tige rigide)
    const gemGeo = new THREE.OctahedronGeometry(0.088, 0);
    gemGeo.scale(0.92, 1.35, 0.92);
    const gemMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    });
    this.gemMesh = new THREE.InstancedMesh(gemGeo, gemMat, MAX_MARKERS);
    this.gemMesh.count = 0;
    this.gemMesh.frustumCulled = false;

    // Drone éclaireur arrondi doux
    const droneGeo = new THREE.SphereGeometry(0.052, 10, 8);
    droneGeo.scale(1.45, 0.62, 0.95);
    const droneMat = new THREE.MeshBasicMaterial({ color: 0x7ce8ff });
    this.droneMesh = new THREE.Mesh(droneGeo, droneMat);
    this.droneMesh.visible = false;

    const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 14, 1, true);
    coneGeo.translate(0, -0.36, 0);
    this.scanConeMat = new THREE.MeshBasicMaterial({
      color: 0x7ce8ff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.scanCone = new THREE.Mesh(coneGeo, this.scanConeMat);
    this.droneMesh.add(this.scanCone);

    this.geos.push(ringGeo, gemGeo, droneGeo, coneGeo);
    this.mats.push(ringMat, gemMat, droneMat, this.scanConeMat);
    this.group.add(this.ringMesh, this.gemMesh, this.droneMesh);
  }

  public syncAnomalies(
    anomalies: Record<string, AnomalyInstance> | undefined,
    hqTileId: number
  ): void {
    this.hqTileId = hqTileId;
    this.activeList.length = 0;
    if (!anomalies) {
      this.ringMesh.count = 0;
      this.gemMesh.count = 0;
      this.droneMesh.visible = false;
      return;
    }
    for (const inst of Object.values(anomalies)) {
      if (inst.revealed && this.activeList.length < MAX_MARKERS) {
        this.activeList.push(inst);
      }
    }
    this.ringMesh.count = this.activeList.length;
    this.gemMesh.count = this.activeList.length;
  }

  public update(timeSec: number, currentTick: number): void {
    const n = this.activeList.length;
    let scanTarget: AnomalyInstance | null = null;

    for (let i = 0; i < n; i++) {
      const inst = this.activeList[i];
      const tile = this.tiles[inst.tileId];
      if (!tile) continue;

      _norm.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
      const groundR = this.planetRadius + tile.altitude + 0.025;
      _quat.setFromUnitVectors(_up, _norm);

      // Fin halo plat pulsant tranquillement
      const pulse = inst.status === 'resolved' ? 0.68 : 0.88 + 0.28 * (0.5 + 0.5 * Math.sin(timeSec * 2.6 + i));
      _pos.copy(_norm).multiplyScalar(groundR);
      _scale.set(pulse, pulse, pulse);
      _mat.compose(_pos, _quat, _scale);
      this.ringMesh.setMatrixAt(i, _mat);

      // Petit losange lumineux flottant au-dessus de la tuile
      const bob = inst.status === 'resolved' ? 0.14 : 0.24 + 0.06 * Math.sin(timeSec * 2.3 + i * 1.4);
      const gemScale = inst.status === 'resolved' ? 0.55 : inst.status === 'scanning' ? 1.05 : 0.92;
      _pos.copy(_norm).multiplyScalar(groundR + bob);
      _spin.setFromAxisAngle(_up, timeSec * 1.1 + i * 0.9);
      _quat.multiply(_spin);
      _scale.set(gemScale, gemScale, gemScale);
      _mat.compose(_pos, _quat, _scale);
      this.gemMesh.setMatrixAt(i, _mat);

      if (inst.status === 'scanning') {
        _col.setHex(0x62dcff);
        scanTarget = inst;
      } else if (inst.status === 'awaiting_choice') {
        _col.setHex(0x6de0a8);
      } else if (inst.status === 'resolved') {
        _col.setHex(0x88a4be);
      } else {
        // Alterne douceur miel/aqua pour repère immédiatement lisible sans agressivité
        _col.setHex(i % 2 === 0 ? 0xf4c772 : 0x62dcff);
      }
      this.ringMesh.setColorAt(i, _col);
      this.gemMesh.setColorAt(i, _col);
    }

    if (n > 0) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      this.gemMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
      if (this.gemMesh.instanceColor) this.gemMesh.instanceColor.needsUpdate = true;
    }

    if (scanTarget) {
      const tt = this.tiles[scanTarget.tileId];
      const ht = this.tiles[this.hqTileId];
      if (tt && ht) {
        const start = scanTarget.scanStartedAtTick ?? currentTick;
        const end = scanTarget.scanEndsAtTick ?? start + 25;
        const prog = Math.max(0, Math.min(1, (currentTick - start) / Math.max(1, end - start)));
        const arcP = Math.min(1, prog / 0.24);
        _hqNorm.set(ht.normal[0], ht.normal[1], ht.normal[2]).normalize();
        _norm.set(tt.normal[0], tt.normal[1], tt.normal[2]).normalize();
        _pos.copy(_hqNorm).lerp(_norm, arcP).normalize();
        const alt = this.planetRadius + 0.78 + Math.sin(arcP * Math.PI) * 1.05;
        _pos.multiplyScalar(alt);

        this.droneMesh.visible = true;
        this.droneMesh.position.copy(_pos);
        this.droneMesh.quaternion.setFromUnitVectors(_up, _norm);
        const scanning = prog >= 0.22;
        this.scanCone.visible = scanning;
        if (scanning) {
          this.scanConeMat.opacity = 0.18 + 0.16 * (0.5 + 0.5 * Math.sin(timeSec * 6.0));
        }
      }
    } else {
      this.droneMesh.visible = false;
    }
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
