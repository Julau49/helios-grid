import * as THREE from 'three';
import type { TileData } from '../engine/types';

interface DustPuff {
  mesh: THREE.Mesh;
  angle: number;
  dist: number;
  height: number;
}

interface ActiveBuildFX {
  tileId: number;
  elapsed: number;
  duration: number;
  group: THREE.Group;
  beam: THREE.Mesh;
  ring: THREE.Mesh;
  puffs: DustPuff[];
}

const _up = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();

/**
 * Séquence de construction 3D poétique (« Juice » v7.0, 1,4 s) :
 * faisceau doré soyeux d'arrivée + éclatement doux de nuages crème-menthe à la base
 * + fin anneau de validation pastel (zéro wireframe froid).
 */
export class ConstructionVFX {
  public group: THREE.Group;
  private active: ActiveBuildFX[] = [];
  private tiles: TileData[];
  private planetRadius: number;

  private beamGeo: THREE.CylinderGeometry;
  private ringGeo: THREE.TorusGeometry;
  private puffGeo: THREE.SphereGeometry;

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();
    this.beamGeo = new THREE.CylinderGeometry(0.032, 0.088, 7.6, 10, 1, true);
    this.beamGeo.translate(0, 3.8, 0);
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.024, 6, 24);
    this.ringGeo.rotateX(Math.PI * 0.5);
    this.puffGeo = new THREE.SphereGeometry(0.078, 8, 6);
  }

  public trigger(tileId: number): void {
    const tile = this.tiles[tileId];
    if (!tile) return;

    const g = new THREE.Group();
    _n.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
    g.position.copy(_n).multiplyScalar(this.planetRadius + tile.altitude);
    g.quaternion.setFromUnitVectors(_up, _n);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfbe3a4,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8ce2b9,
      transparent: true,
      opacity: 0.68,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.05;
    g.add(beam, ring);

    // 6 petites bouffées de poussière crème-menthe s'épanouissant à la base
    const puffs: DustPuff[] = [];
    for (let i = 0; i < 6; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf7efe0 : 0xc6f0da,
        transparent: true,
        opacity: 0.62,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.puffGeo, pMat);
      g.add(mesh);
      puffs.push({
        mesh,
        angle: (i / 6) * Math.PI * 2 + 0.3,
        dist: 0.36 + (i % 2) * 0.14,
        height: 0.16 + (i % 3) * 0.06,
      });
    }

    this.group.add(g);
    this.active.push({ tileId, elapsed: 0, duration: 1.4, group: g, beam, ring, puffs });
  }

  public update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.elapsed += dt;
      const p = Math.min(1, fx.elapsed / fx.duration);
      const easeOut = 1 - Math.pow(1 - p, 3);

      const bMat = fx.beam.material as THREE.MeshBasicMaterial;
      const rMat = fx.ring.material as THREE.MeshBasicMaterial;

      bMat.opacity = p < 0.7 ? 0.44 * (1 - p * 0.45) : 0.44 * ((1 - p) / 0.3);
      fx.beam.scale.set(1 - p * 0.55, 1, 1 - p * 0.55);

      const ringExpand = 1 + easeOut * 1.15;
      fx.ring.scale.set(ringExpand, ringExpand, 1);
      rMat.opacity = (1 - p) * 0.68;

      for (let k = 0; k < fx.puffs.length; k++) {
        const pf = fx.puffs[k];
        const r = 0.16 + easeOut * pf.dist;
        pf.mesh.position.set(
          Math.cos(pf.angle) * r,
          0.04 + Math.sin(p * Math.PI) * pf.height,
          Math.sin(pf.angle) * r
        );
        const s = (0.65 + Math.sin(p * Math.PI) * 0.75) * (1 - p * 0.35);
        pf.mesh.scale.set(s, s * 0.85, s);
        (pf.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.62;
      }

      if (p >= 1) {
        bMat.dispose();
        rMat.dispose();
        for (const pf of fx.puffs) (pf.mesh.material as THREE.Material).dispose();
        this.group.remove(fx.group);
        this.active.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    for (const fx of this.active) {
      (fx.beam.material as THREE.Material).dispose();
      (fx.ring.material as THREE.Material).dispose();
      for (const pf of fx.puffs) (pf.mesh.material as THREE.Material).dispose();
    }
    this.active.length = 0;
    this.beamGeo.dispose();
    this.ringGeo.dispose();
    this.puffGeo.dispose();
  }
}
