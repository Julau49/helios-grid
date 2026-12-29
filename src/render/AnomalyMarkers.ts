import * as THREE from 'three';
import type { AnomalyInstance } from '../engine/narrative_types';
import type { TileData } from '../engine/types';

const MAX_MARKERS = 12;
const _up = new THREE.Vector3(0, 1, 0);
const _norm = new THREE.Vector3();
const _hqNorm = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();

/**
 * Balises sonar d'anomalies planétaires + drone d'exploration avec faisceau de scan conique.
 * Zéro allocation new THREE.* dans update().
 */
export class AnomalyMarkers {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  private ringMesh: THREE.InstancedMesh;
  private beamMesh: THREE.InstancedMesh;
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

    const ringGeo = new THREE.RingGeometry(0.18, 0.28, 20);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_MARKERS);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;

    const beamGeo = new THREE.CylinderGeometry(0.015, 0.045, 1.35, 6, 1, true);
    beamGeo.translate(0, 0.68, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, MAX_MARKERS);
    this.beamMesh.count = 0;
    this.beamMesh.frustumCulled = false;

    const droneGeo = new THREE.OctahedronGeometry(0.085, 0);
    droneGeo.scale(1.6, 0.5, 1.0);
    const droneMat = new THREE.MeshBasicMaterial({ color: 0x5bf0ff });
    this.droneMesh = new THREE.Mesh(droneGeo, droneMat);
    this.droneMesh.visible = false;

    const coneGeo = new THREE.ConeGeometry(0.32, 0.85, 12, 1, true);
    coneGeo.translate(0, -0.425, 0);
    this.scanConeMat = new THREE.MeshBasicMaterial({
      color: 0x5bf0ff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scanCone = new THREE.Mesh(coneGeo, this.scanConeMat);
    this.droneMesh.add(this.scanCone);

    this.geos.push(ringGeo, beamGeo, droneGeo, coneGeo);
    this.mats.push(ringMat, beamMat, droneMat, this.scanConeMat);
    this.group.add(this.ringMesh, this.beamMesh, this.droneMesh);
  }

  public syncAnomalies(
    anomalies: Record<string, AnomalyInstance> | undefined,
    hqTileId: number
  ): void {
    this.hqTileId = hqTileId;
    this.activeList.length = 0;
    if (!anomalies) {
      this.ringMesh.count = 0;
      this.beamMesh.count = 0;
      this.droneMesh.visible = false;
      return;
    }
    for (const inst of Object.values(anomalies)) {
      if (inst.revealed && this.activeList.length < MAX_MARKERS) {
        this.activeList.push(inst);
      }
    }
    this.ringMesh.count = this.activeList.length;
    this.beamMesh.count = this.activeList.length;
  }

  public update(timeSec: number, currentTick: number): void {
    const n = this.activeList.length;
    let scanTarget: AnomalyInstance | null = null;

    for (let i = 0; i < n; i++) {
      const inst = this.activeList[i];
      const tile = this.tiles[inst.tileId];
      if (!tile) continue;

      _norm.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
      const baseR = this.planetRadius + tile.altitude + 0.04;
      _quat.setFromUnitVectors(_up, _norm);

      const pulse = inst.status === 'resolved' ? 0.72 : 0.85 + 0.42 * (0.5 + 0.5 * Math.sin(timeSec * 3.8 + i));
      _pos.copy(_norm).multiplyScalar(baseR);
      _scale.set(pulse, pulse, pulse);
      _mat.compose(_pos, _quat, _scale);
      this.ringMesh.setMatrixAt(i, _mat);

      const beamH = inst.status === 'resolved' ? 0.25 : inst.status === 'scanning' ? 1.55 : 1.0 + 0.25 * Math.sin(timeSec * 2.5 + i);
      _scale.set(1, beamH, 1);
      _mat.compose(_pos, _quat, _scale);
      this.beamMesh.setMatrixAt(i, _mat);

      if (inst.status === 'scanning') {
        _col.setHex(0x5bf0ff);
        scanTarget = inst;
      } else if (inst.status === 'awaiting_choice') {
        _col.setHex(0x34d399);
      } else if (inst.status === 'resolved') {
        _col.setHex(0x506070).multiplyScalar(0.45);
      } else {
        _col.setHex(0xf2a65a);
      }
      this.ringMesh.setColorAt(i, _col);
      this.beamMesh.setColorAt(i, _col);
    }

    if (n > 0) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      this.beamMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
      if (this.beamMesh.instanceColor) this.beamMesh.instanceColor.needsUpdate = true;
    }

    // Drone éclaireur en vol vers l'anomalie scannée + faisceau de scan conique
    if (scanTarget) {
      const tt = this.tiles[scanTarget.tileId];
      const ht = this.tiles[this.hqTileId];
      if (tt && ht) {
        const start = scanTarget.scanStartedAtTick ?? currentTick;
        const end = scanTarget.scanEndsAtTick ?? start + 25;
        const prog = Math.max(0, Math.min(1, (currentTick - start) / Math.max(1, end - start)));
        // Aller (0..0.25), scan stationnaire (0.25..0.95), retour léger
        const arcP = Math.min(1, prog / 0.24);
        _hqNorm.set(ht.normal[0], ht.normal[1], ht.normal[2]).normalize();
        _norm.set(tt.normal[0], tt.normal[1], tt.normal[2]).normalize();
        _pos.copy(_hqNorm).lerp(_norm, arcP).normalize();
        const alt = this.planetRadius + 0.85 + Math.sin(arcP * Math.PI) * 1.15;
        _pos.multiplyScalar(alt);

        this.droneMesh.visible = true;
        this.droneMesh.position.copy(_pos);
        this.droneMesh.quaternion.setFromUnitVectors(_up, _norm);
        const scanning = prog >= 0.22;
        this.scanCone.visible = scanning;
        if (scanning) {
          this.scanConeMat.opacity = 0.22 + 0.22 * (0.5 + 0.5 * Math.sin(timeSec * 8.0));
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
