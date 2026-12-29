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

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Décors géologiques procéduraux instanciés sur les tuiles vides :
 * cristaux de silicium, pics stratosphériques, aiguilles de glace polaire,
 * cheminées magmatiques et affleurements rocheux. Disparaissent dès qu'un bâtiment est construit !
 */
export class BiomePropsMesh {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  private crystalMesh: THREE.InstancedMesh;
  private peakMesh: THREE.InstancedMesh;
  private iceMesh: THREE.InstancedMesh;
  private ventMesh: THREE.InstancedMesh;
  private rockMesh: THREE.InstancedMesh;
  private ventSteamMesh: THREE.InstancedMesh;
  private ventSteamTiles: number[] = [];

  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // 1. Grappes de cristaux silicium translucides bleutés
    const crystalGeo = mergeParts([
      new THREE.ConeGeometry(0.055, 0.24, 5).rotateZ(0.22).translate(-0.08, 0.1, 0.05),
      new THREE.ConeGeometry(0.075, 0.34, 6).rotateX(-0.15).translate(0.04, 0.14, -0.04),
      new THREE.ConeGeometry(0.045, 0.18, 5).rotateZ(-0.34).translate(0.11, 0.07, 0.09),
    ]);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x3f8ec4,
      emissive: new THREE.Color(0x0c4a6e),
      emissiveIntensity: 0.9,
      metalness: 0.25,
      roughness: 0.14,
      transparent: true,
      opacity: 0.92,
    });

    // 2. Pics rocheux stratosphériques étagés
    const peakGeo = mergeParts([
      new THREE.ConeGeometry(0.24, 0.42, 6).translate(0, 0.18, 0),
      new THREE.ConeGeometry(0.15, 0.28, 5).rotateY(0.7).translate(0.14, 0.11, 0.08),
      new THREE.ConeGeometry(0.12, 0.22, 5).translate(-0.14, 0.09, -0.09),
    ]);
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.88,
      metalness: 0.1,
    });

    // 3. Flèches de glace cryo-polaire
    const iceGeo = mergeParts([
      new THREE.ConeGeometry(0.09, 0.26, 4).rotateZ(0.18).translate(-0.09, 0.1, -0.06),
      new THREE.ConeGeometry(0.12, 0.36, 5).rotateX(0.12).translate(0.06, 0.15, 0.05),
      new THREE.BoxGeometry(0.18, 0.07, 0.14).rotateY(0.4).translate(-0.04, 0.03, 0.12),
    ]);
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xcbeafe,
      emissive: new THREE.Color(0x164e63),
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.12,
    });

    // 4. Cheminées / cônes magmatiques luminescents
    const ventGeo = mergeParts([
      new THREE.CylinderGeometry(0.08, 0.18, 0.18, 7).translate(0.06, 0.08, -0.04),
      new THREE.CylinderGeometry(0.04, 0.09, 0.12, 6).translate(-0.13, 0.05, 0.09),
    ]);
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x1c1412,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: 0.85,
      roughness: 0.82,
      metalness: 0.15,
    });

    // 5. Rochers / cratères basaltiques & régolithe
    const rockGeo = mergeParts([
      new THREE.DodecahedronGeometry(0.10, 0).scale(1.3, 0.55, 1.0).translate(0.14, 0.04, -0.10),
      new THREE.DodecahedronGeometry(0.07, 0).scale(1.0, 0.7, 1.2).translate(-0.16, 0.03, 0.08),
    ]);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x5c4030,
      roughness: 0.92,
      metalness: 0.08,
    });

    // 6. Volutes légères de vapeur sur les cheminées géothermiques vides (vie naturelle de la planète)
    const steamGeo = new THREE.ConeGeometry(0.08, 0.42, 6, 1, true);
    steamGeo.translate(0, 0.28, 0);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xf2a65a,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.geos.push(crystalGeo, peakGeo, iceGeo, ventGeo, rockGeo, steamGeo);
    this.mats.push(crystalMat, peakMat, iceMat, ventMat, rockMat, steamMat);

    const max = tiles.length;
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, max);
    this.peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, max);
    this.iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, max);
    this.ventMesh = new THREE.InstancedMesh(ventGeo, ventMat, max);
    this.rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, max);
    this.ventSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, max);

    for (const m of [this.crystalMesh, this.peakMesh, this.iceMesh, this.ventMesh, this.rockMesh, this.ventSteamMesh]) {
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }

    this.syncBuildings({});
  }

  public syncBuildings(buildings: Record<number, BuildingInstance>, hqTileId?: number): void {
    let ci = 0;
    let pi = 0;
    let ii = 0;
    let vi = 0;
    let ri = 0;
    this.ventSteamTiles.length = 0;

    for (const t of this.tiles) {
      if (buildings[t.id] || (hqTileId !== undefined && t.id === hqTileId)) continue;
      const r1 = hash(t.id * 1.7 + 3.1);
      const r2 = hash(t.id * 2.9 + 7.4);
      const r3 = hash(t.id * 4.3 + 1.9);

      const baseR = this.planetRadius + t.altitude - 0.025;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      _p.copy(_n).multiplyScalar(baseR);
      _q.setFromUnitVectors(_up, _n);
      _spin.setFromAxisAngle(_up, r1 * Math.PI * 2);
      _q.multiply(_spin);
      const sc = 0.72 + r2 * 0.58;
      _s.set(sc, sc * (0.85 + r3 * 0.45), sc);
      _m.compose(_p, _q, _s);

      if (t.biome === 'silicon_crater' && r1 > 0.25) {
        this.crystalMesh.setMatrixAt(ci++, _m);
      } else if (t.biome === 'stratosphere_peak') {
        this.peakMesh.setMatrixAt(pi++, _m);
      } else if (t.biome === 'cryo_pole' && r1 > 0.35) {
        this.iceMesh.setMatrixAt(ii++, _m);
      } else if (t.biome === 'geothermal_rift' && r1 > 0.2) {
        this.ventMesh.setMatrixAt(vi++, _m);
        this.ventSteamTiles.push(t.id);
      } else if ((t.biome === 'regolith' || t.biome === 'basalt_plateau') && r1 > 0.48) {
        this.rockMesh.setMatrixAt(ri++, _m);
      }
    }

    this.crystalMesh.count = ci;
    this.peakMesh.count = pi;
    this.iceMesh.count = ii;
    this.ventMesh.count = vi;
    this.rockMesh.count = ri;
    this.ventSteamMesh.count = this.ventSteamTiles.length;

    for (const m of [this.crystalMesh, this.peakMesh, this.iceMesh, this.ventMesh, this.rockMesh]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  public update(timeSec: number): void {
    const count = this.ventSteamTiles.length;
    if (count === 0) return;
    for (let i = 0; i < count; i++) {
      const tid = this.ventSteamTiles[i];
      const t = this.tiles[tid];
      if (!t) continue;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.4 + tid * 1.9);
      const lift = this.planetRadius + t.altitude + 0.04 + wave * 0.14;
      _p.copy(_n).multiplyScalar(lift);
      _q.setFromUnitVectors(_up, _n);
      const wScale = 0.8 + wave * 0.45;
      _s.set(wScale, 0.75 + wave * 0.85, wScale);
      _m.compose(_p, _q, _s);
      this.ventSteamMesh.setMatrixAt(i, _m);
    }
    this.ventSteamMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
