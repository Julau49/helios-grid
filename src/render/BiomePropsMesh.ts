import * as THREE from 'three';
import type { BuildingInstance, TileData } from '../engine/types';
import { mergeParts } from './buildings/EnergyModels';

const _up = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _gPos = new THREE.Vector3();
const _gDir = new THREE.Vector3();
const _gUp = new THREE.Vector3();
const _gQuat = new THREE.Quaternion();
const _gLookMat = new THREE.Matrix4();

const GLIDER_COUNT = 14;

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * ART-04 — Décors Diorama peints & doux sur les tuiles vides :
 * cristaux azur lisses, collines lavande arrondies, dômes de neige nacrée,
 * bassins corail fumants, bosquets émeraude, dunes dorées + 14 petits planeurs/oiseaux
 * planant doucement autour du globe. Disparaissent dès qu'un bâtiment est posé !
 */
export class BiomePropsMesh {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  private crystalMesh: THREE.InstancedMesh;
  private peakMesh: THREE.InstancedMesh;
  private iceMesh: THREE.InstancedMesh;
  private ventMesh: THREE.InstancedMesh;
  private treeMesh: THREE.InstancedMesh;
  private duneMesh: THREE.InstancedMesh;
  private ventSteamMesh: THREE.InstancedMesh;
  private gliderMesh: THREE.InstancedMesh;
  private ventSteamTiles: number[] = [];

  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // 1. Cristaux azur lisses façon lagon
    const crystalGeo = mergeParts([
      new THREE.CylinderGeometry(0.02, 0.065, 0.22, 6).rotateZ(0.22).translate(-0.08, 0.09, 0.05),
      new THREE.CylinderGeometry(0.025, 0.082, 0.31, 6).rotateX(-0.14).translate(0.04, 0.13, -0.04),
      new THREE.CylinderGeometry(0.018, 0.052, 0.16, 6).rotateZ(-0.30).translate(0.11, 0.06, 0.08),
    ]);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x68c7f0,
      emissive: new THREE.Color(0x1f6fa8),
      emissiveIntensity: 0.55,
      metalness: 0.12,
      roughness: 0.34,
      transparent: true,
      opacity: 0.94,
    });

    // 2. Collines & crêtes lavande arrondies
    const peakGeo = mergeParts([
      new THREE.SphereGeometry(0.20, 10, 8).scale(1.05, 1.45, 1.0).translate(0, 0.11, 0),
      new THREE.SphereGeometry(0.14, 9, 7).scale(1.0, 1.25, 0.95).translate(0.14, 0.07, 0.08),
      new THREE.SphereGeometry(0.11, 8, 6).scale(1.0, 1.15, 1.0).translate(-0.13, 0.06, -0.08),
    ]);
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x8696c9,
      roughness: 0.88,
      metalness: 0.05,
    });

    // 3. Dômes de neige nacrée & petits icebergs doux
    const iceGeo = mergeParts([
      new THREE.SphereGeometry(0.13, 10, 8).scale(1.25, 0.72, 1.15).translate(0.04, 0.04, 0.02),
      new THREE.SphereGeometry(0.09, 9, 7).scale(1.1, 1.15, 1.0).translate(-0.10, 0.05, -0.06),
      new THREE.SphereGeometry(0.07, 8, 6).scale(1.2, 0.65, 1.0).translate(-0.02, 0.03, 0.12),
    ]);
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xf2f8fe,
      emissive: new THREE.Color(0x4b8ec4),
      emissiveIntensity: 0.25,
      roughness: 0.52,
      metalness: 0.05,
    });

    // 4. Bassins corail & cheminées chaudes arrondies
    const ventGeo = mergeParts([
      new THREE.TorusGeometry(0.12, 0.045, 7, 12).rotateX(Math.PI * 0.5).translate(0.04, 0.035, -0.02),
      new THREE.CylinderGeometry(0.06, 0.11, 0.12, 8).translate(-0.12, 0.05, 0.09),
    ]);
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x674e7e,
      emissive: new THREE.Color(0xff7a45),
      emissiveIntensity: 0.52,
      roughness: 0.76,
      metalness: 0.06,
    });

    // 5. Petits arbres / sapins émeraude miniatures (basalt_plateau)
    const treeGeo = mergeParts([
      new THREE.CylinderGeometry(0.02, 0.028, 0.09, 6).translate(-0.09, 0.04, 0.04),
      new THREE.SphereGeometry(0.085, 8, 6).scale(1.0, 1.15, 1.0).translate(-0.09, 0.14, 0.04),
      new THREE.ConeGeometry(0.085, 0.24, 7).translate(0.10, 0.13, -0.06),
      new THREE.ConeGeometry(0.062, 0.16, 7).translate(0.10, 0.22, -0.06),
      new THREE.SphereGeometry(0.065, 7, 6).scale(1.15, 0.78, 1.05).translate(0.02, 0.04, 0.13),
    ]);
    const treeMat = new THREE.MeshStandardMaterial({
      color: 0x61b87d,
      roughness: 0.86,
      metalness: 0.04,
    });

    // 6. Dunes dorées arrondies & galets chauds (regolith)
    const duneGeo = mergeParts([
      new THREE.SphereGeometry(0.15, 10, 7).scale(1.45, 0.42, 1.05).translate(0.07, 0.01, -0.05),
      new THREE.SphereGeometry(0.10, 9, 6).scale(1.25, 0.48, 0.95).translate(-0.12, 0.01, 0.09),
      new THREE.SphereGeometry(0.055, 7, 5).scale(1.1, 0.7, 1.0).translate(0.02, 0.03, 0.14),
    ]);
    const duneMat = new THREE.MeshStandardMaterial({
      color: 0xe8b46d,
      roughness: 0.90,
      metalness: 0.04,
    });

    // 7. Volutes de vapeur pêche-crème très douces sur les bassins chauds
    const steamGeo = new THREE.SphereGeometry(0.07, 7, 6).scale(1.0, 1.6, 1.0);
    steamGeo.translate(0, 0.18, 0);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4cf,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    // 8. Petits planeurs / oiseaux crème au-dessus des nuages
    const gliderGeo = mergeParts([
      new THREE.BoxGeometry(0.24, 0.014, 0.05).rotateY(0.26).translate(-0.08, 0, -0.01),
      new THREE.BoxGeometry(0.24, 0.014, 0.05).rotateY(-0.26).translate(0.08, 0, -0.01),
      new THREE.ConeGeometry(0.025, 0.12, 5).rotateX(Math.PI * 0.5).translate(0, 0, 0.02),
    ]);
    const gliderMat = new THREE.MeshBasicMaterial({
      color: 0xfff8eb,
      transparent: true,
      opacity: 0.92,
    });

    this.geos.push(crystalGeo, peakGeo, iceGeo, ventGeo, treeGeo, duneGeo, steamGeo, gliderGeo);
    this.mats.push(crystalMat, peakMat, iceMat, ventMat, treeMat, duneMat, steamMat, gliderMat);

    const max = tiles.length;
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, max);
    this.peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, max);
    this.iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, max);
    this.ventMesh = new THREE.InstancedMesh(ventGeo, ventMat, max);
    this.treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, max);
    this.duneMesh = new THREE.InstancedMesh(duneGeo, duneMat, max);
    this.ventSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, max);
    this.gliderMesh = new THREE.InstancedMesh(gliderGeo, gliderMat, GLIDER_COUNT);

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.ventMesh,
      this.treeMesh,
      this.duneMesh,
      this.ventSteamMesh,
      this.gliderMesh,
    ]) {
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.gliderMesh.count = GLIDER_COUNT;

    this.syncBuildings({});
  }

  public syncBuildings(buildings: Record<number, BuildingInstance>, hqTileId?: number): void {
    let ci = 0;
    let pi = 0;
    let ii = 0;
    let vi = 0;
    let ti = 0;
    let di = 0;
    this.ventSteamTiles.length = 0;

    for (const t of this.tiles) {
      if (buildings[t.id] || (hqTileId !== undefined && t.id === hqTileId)) continue;
      const r1 = hash(t.id * 1.7 + 3.1);
      const r2 = hash(t.id * 2.9 + 7.4);
      const r3 = hash(t.id * 4.3 + 1.9);

      const baseR = this.planetRadius + t.altitude - 0.02;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      _p.copy(_n).multiplyScalar(baseR);
      _q.setFromUnitVectors(_up, _n);
      _spin.setFromAxisAngle(_up, r1 * Math.PI * 2);
      _q.multiply(_spin);
      const sc = 0.78 + r2 * 0.56;
      _s.set(sc, sc * (0.85 + r3 * 0.42), sc);
      _m.compose(_p, _q, _s);

      if (t.biome === 'silicon_crater' && r1 > 0.25) {
        this.crystalMesh.setMatrixAt(ci++, _m);
      } else if (t.biome === 'stratosphere_peak') {
        this.peakMesh.setMatrixAt(pi++, _m);
      } else if (t.biome === 'cryo_pole' && r1 > 0.30) {
        this.iceMesh.setMatrixAt(ii++, _m);
      } else if (t.biome === 'geothermal_rift' && r1 > 0.22) {
        this.ventMesh.setMatrixAt(vi++, _m);
        this.ventSteamTiles.push(t.id);
      } else if (t.biome === 'basalt_plateau' && r1 > 0.38) {
        this.treeMesh.setMatrixAt(ti++, _m);
      } else if (t.biome === 'regolith' && r1 > 0.42) {
        this.duneMesh.setMatrixAt(di++, _m);
      }
    }

    this.crystalMesh.count = ci;
    this.peakMesh.count = pi;
    this.iceMesh.count = ii;
    this.ventMesh.count = vi;
    this.treeMesh.count = ti;
    this.duneMesh.count = di;
    this.ventSteamMesh.count = this.ventSteamTiles.length;

    for (const m of [this.crystalMesh, this.peakMesh, this.iceMesh, this.ventMesh, this.treeMesh, this.duneMesh]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  public update(timeSec: number): void {
    // 1. Vapeur douce sur bassins chauds (objets temporaires pré-alloués)
    const count = this.ventSteamTiles.length;
    for (let i = 0; i < count; i++) {
      const tid = this.ventSteamTiles[i];
      const t = this.tiles[tid];
      if (!t) continue;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.15 + tid * 1.9);
      const lift = this.planetRadius + t.altitude + 0.04 + wave * 0.16;
      _p.copy(_n).multiplyScalar(lift);
      _q.setFromUnitVectors(_up, _n);
      const wScale = 0.72 + wave * 0.52;
      _s.set(wScale, 0.7 + wave * 0.75, wScale);
      _m.compose(_p, _q, _s);
      this.ventSteamMesh.setMatrixAt(i, _m);
    }
    if (count > 0) this.ventSteamMesh.instanceMatrix.needsUpdate = true;

    // 2. Planeurs / oiseaux blancs planant autour de l'atmosphère
    for (let i = 0; i < GLIDER_COUNT; i++) {
      const speed = 0.18 + (i % 4) * 0.04;
      const angle = timeSec * speed + i * 1.37;
      const inc = (i % 5 - 2) * 0.42;
      const r = this.planetRadius * (1.145 + (i % 3) * 0.024);
      const cx = Math.cos(angle);
      const cz = Math.sin(angle);
      const cy = Math.sin(angle * 1.0 + i) * inc;
      _gPos.set(cx, cy, cz).normalize().multiplyScalar(r);

      const angleNext = angle + 0.06;
      _gDir.set(Math.cos(angleNext), Math.sin(angleNext + i) * inc, Math.sin(angleNext)).normalize().multiplyScalar(r);
      _gUp.copy(_gPos).normalize();
      _gLookMat.lookAt(_gPos, _gDir, _gUp);
      _gQuat.setFromRotationMatrix(_gLookMat);
      const wingScale = 0.65 + (i % 3) * 0.18;
      _s.set(wingScale, 1, wingScale);
      _m.compose(_gPos, _gQuat, _s);
      this.gliderMesh.setMatrixAt(i, _m);
    }
    this.gliderMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
