import * as THREE from 'three';
import type { TileData } from '../engine/types';

interface ActiveBuildFX {
  tileId: number;
  elapsed: number;
  duration: number;
  group: THREE.Group;
  holo: THREE.Mesh;
  beam: THREE.Mesh;
  ring: THREE.Mesh;
}

const _up = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();

/**
 * Séquence de construction 3D (« Juice ») de 1,5 s :
 * échafaudage holographique cyan -> faisceau laser orbital vertical -> flash émeraude.
 */
export class ConstructionVFX {
  public group: THREE.Group;
  private active: ActiveBuildFX[] = [];
  private tiles: TileData[];
  private planetRadius: number;

  private holoGeo: THREE.CylinderGeometry;
  private beamGeo: THREE.CylinderGeometry;
  private ringGeo: THREE.TorusGeometry;

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();
    this.holoGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.72, 6, 1, true);
    this.holoGeo.translate(0, 0.36, 0);
    this.beamGeo = new THREE.CylinderGeometry(0.035, 0.08, 9.0, 8, 1, true);
    this.beamGeo.translate(0, 4.5, 0);
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.025, 6, 20);
    this.ringGeo.rotateX(Math.PI * 0.5);
  }

  public trigger(tileId: number): void {
    const tile = this.tiles[tileId];
    if (!tile) return;

    const g = new THREE.Group();
    _n.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
    g.position.copy(_n).multiplyScalar(this.planetRadius + tile.altitude);
    g.quaternion.setFromUnitVectors(_up, _n);

    const holoMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00ff9d,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const holo = new THREE.Mesh(this.holoGeo, holoMat);
    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.05;
    g.add(holo, beam, ring);
    this.group.add(g);

    this.active.push({ tileId, elapsed: 0, duration: 1.5, group: g, holo, beam, ring });
  }

  public update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.elapsed += dt;
      const p = Math.min(1, fx.elapsed / fx.duration);

      const hMat = fx.holo.material as THREE.MeshBasicMaterial;
      const bMat = fx.beam.material as THREE.MeshBasicMaterial;
      const rMat = fx.ring.material as THREE.MeshBasicMaterial;

      fx.holo.rotation.y += dt * 1.6;
      hMat.opacity = (1 - p) * 0.75;
      bMat.opacity = p < 0.75 ? 0.65 * (1 - p * 0.4) : 0.65 * ((1 - p) / 0.25);
      fx.beam.scale.set(1 - p * 0.5, 1, 1 - p * 0.5);

      const ringExpand = 1 + p * 1.4;
      fx.ring.scale.set(ringExpand, ringExpand, 1);
      rMat.opacity = p > 0.65 ? ((1 - p) / 0.35) * 0.95 : 0.35 + p * 0.6;
      if (p > 0.6) {
        rMat.color.setHex(0x00ff9d);
      }

      if (p >= 1) {
        hMat.dispose();
        bMat.dispose();
        rMat.dispose();
        this.group.remove(fx.group);
        this.active.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    for (const fx of this.active) {
      (fx.holo.material as THREE.Material).dispose();
      (fx.beam.material as THREE.Material).dispose();
      (fx.ring.material as THREE.Material).dispose();
    }
    this.active.length = 0;
    this.holoGeo.dispose();
    this.beamGeo.dispose();
    this.ringGeo.dispose();
  }
}
