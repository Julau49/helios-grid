import * as THREE from 'three';
import type { BuildingInstance, TileData } from '../engine/types';

export interface FloatingCallout {
  id: number;
  label: string;
  x: number;
  y: number;
  opacity: number;
  color: string;
}

interface CargoLaunchSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  isElevator: boolean;
  origin: THREE.Vector3;
  normal: THREE.Vector3;
  tangent: THREE.Vector3;
  currentPos: THREE.Vector3;
  label: string;
  color: string;
}

interface PlumeSource {
  tileId: number;
  isCool: boolean;
}

const MAX_CARGOS = 8;
const MAX_PARTICLES = 140;
const _up = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();
const _proj = new THREE.Vector3();

/**
 * Manifestations 3D physiques de l'économie (zéro allocation new THREE.* dans update) :
 * - Décollages physiques de cargos lumineux sur vente marché / livraison contrat (+ pop-ups)
 * - Onde lumineuse radiale depuis le Q.G. lors du déblocage d'une technologie
 * - Particules industrielles montantes (vapeur cryo bleutée / étincelles fonderies), coupées si hors tension
 */
export class OrbitalEffects {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  // Cargos spatiaux pré-alloués
  private cargoSlots: CargoLaunchSlot[] = [];
  private cargoMeshes: THREE.Group[] = [];

  // Onde radiale de recherche technologique
  private pulseRing: THREE.Mesh;
  private pulseMat: THREE.MeshBasicMaterial;
  private pulseActive = false;
  private pulseElapsed = 0;
  private pulseOriginNorm = new THREE.Vector3(0, 1, 0);

  // Pool de particules industrielles rondes (vapeur cryo / chaleur douce)
  private particleMesh: THREE.InstancedMesh;
  private particleGeo: THREE.SphereGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private partLife = new Float32Array(MAX_PARTICLES);
  private partSpeed = new Float32Array(MAX_PARTICLES);
  private partDrift = new Float32Array(MAX_PARTICLES);
  private partSeed = new Float32Array(MAX_PARTICLES);
  private partSourceIdx = new Int16Array(MAX_PARTICLES);
  private plumeSources: PlumeSource[] = [];

  private calloutSeq = 1;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    const hullGeo = new THREE.ConeGeometry(0.065, 0.24, 6);
    const plumeGeo = new THREE.ConeGeometry(0.08, 0.56, 6, 1, true);
    plumeGeo.rotateX(Math.PI);
    plumeGeo.translate(0, -0.36, 0);
    const hullMat = new THREE.MeshBasicMaterial({ color: 0xf6efe2 });
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0xf8c97e,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.geos.push(hullGeo, plumeGeo);
    this.mats.push(hullMat, plumeMat);

    for (let i = 0; i < MAX_CARGOS; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(hullGeo, hullMat));
      g.add(new THREE.Mesh(plumeGeo, plumeMat));
      g.visible = false;
      this.group.add(g);
      this.cargoMeshes.push(g);
      this.cargoSlots.push({
        active: false,
        elapsed: 0,
        duration: 2.2,
        isElevator: false,
        origin: new THREE.Vector3(),
        normal: new THREE.Vector3(0, 1, 0),
        tangent: new THREE.Vector3(1, 0, 0),
        currentPos: new THREE.Vector3(),
        label: '',
        color: '#F2A65A',
      });
    }

    // Onde radiale tech depuis le Q.G.
    const ringGeo = new THREE.TorusGeometry(1, 0.05, 8, 64);
    ringGeo.rotateX(Math.PI * 0.5);
    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0x62dcff,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.geos.push(ringGeo);
    this.mats.push(this.pulseMat);
    this.pulseRing = new THREE.Mesh(ringGeo, this.pulseMat);
    this.pulseRing.visible = false;
    this.group.add(this.pulseRing);

    // Particules industrielles rondes et douces (zéro OctahedronGeometry anguleux)
    this.particleGeo = new THREE.SphereGeometry(0.036, 7, 5);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, MAX_PARTICLES);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    this.group.add(this.particleMesh);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.partLife[i] = Math.random();
      this.partSpeed[i] = 0.28 + Math.random() * 0.32;
      this.partDrift[i] = (Math.random() - 0.5) * 0.22;
      this.partSeed[i] = Math.random() * Math.PI * 2;
      this.partSourceIdx[i] = -1;
    }
  }

  public syncPlumes(buildings: Record<number, BuildingInstance>): void {
    this.plumeSources.length = 0;
    for (const b of Object.values(buildings)) {
      if (!b.enabled || b.integrity <= 0 || b.lastEfficiency < 0.25) continue;
      if (b.typeId === 'cryo_tower') {
        this.plumeSources.push({ tileId: b.tileId, isCool: true });
      } else if (b.typeId === 'alloy_foundry' || b.typeId === 'geothermal_plant' || b.typeId === 'tokamak_fusion') {
        this.plumeSources.push({ tileId: b.tileId, isCool: false });
      }
    }
    const n = this.plumeSources.length;
    if (n === 0) {
      this.particleMesh.count = 0;
      return;
    }
    const activeCount = Math.min(MAX_PARTICLES, n * 6);
    for (let i = 0; i < activeCount; i++) {
      this.partSourceIdx[i] = i % n;
    }
    this.particleMesh.count = activeCount;
  }

  public triggerCargoLaunch(
    tileId: number,
    label: string,
    isElevator = false,
    color = '#F2A65A'
  ): void {
    const t = this.tiles[tileId];
    if (!t) return;
    const slotIdx = this.cargoSlots.findIndex((s) => !s.active);
    const idx = slotIdx >= 0 ? slotIdx : 0;
    const slot = this.cargoSlots[idx];
    const mesh = this.cargoMeshes[idx];

    slot.active = true;
    slot.elapsed = 0;
    slot.duration = isElevator ? 1.85 : 2.5;
    slot.isElevator = isElevator;
    slot.normal.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
    slot.origin.copy(slot.normal).multiplyScalar(this.planetRadius + t.altitude + 0.18);
    _norm.set(Math.abs(slot.normal.y) < 0.85 ? 0 : 1, Math.abs(slot.normal.y) < 0.85 ? 1 : 0, 0);
    slot.tangent.crossVectors(_norm, slot.normal).normalize();
    slot.currentPos.copy(slot.origin);
    slot.label = label;
    slot.color = color;
    mesh.visible = true;
  }

  public triggerTechPulse(originTileId: number): void {
    const t = this.tiles[originTileId];
    if (!t) return;
    this.pulseOriginNorm.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
    this.pulseActive = true;
    this.pulseElapsed = 0;
    this.pulseRing.visible = true;
  }

  public update(dt: number, timeSec: number): void {
    // 1. Cargos orbitaux
    for (let i = 0; i < MAX_CARGOS; i++) {
      const slot = this.cargoSlots[i];
      if (!slot.active) continue;
      slot.elapsed += dt;
      const p = Math.min(1, slot.elapsed / slot.duration);
      const ease = p * p;

      if (slot.isElevator) {
        slot.currentPos.copy(slot.origin).addScaledVector(slot.normal, ease * 8.5);
        _dir.copy(slot.normal);
      } else {
        const upDist = ease * 6.8;
        const arcDist = Math.pow(p, 1.8) * 3.8;
        slot.currentPos
          .copy(slot.origin)
          .addScaledVector(slot.normal, upDist)
          .addScaledVector(slot.tangent, arcDist);
        _dir.copy(slot.normal).addScaledVector(slot.tangent, p * 0.9).normalize();
      }

      const mesh = this.cargoMeshes[i];
      mesh.position.copy(slot.currentPos);
      mesh.quaternion.setFromUnitVectors(_up, _dir);
      const sc = 0.95 + Math.sin(p * Math.PI) * 0.45;
      mesh.scale.set(sc, sc * (1 + ease * 0.9), sc);

      if (p >= 1) {
        slot.active = false;
        mesh.visible = false;
      }
    }

    // 2. Onde de recherche technologique balayant le globe depuis le Q.G.
    if (this.pulseActive) {
      this.pulseElapsed += dt;
      const p = Math.min(1, this.pulseElapsed / 1.9);
      const phi = p * Math.PI * 0.92;
      const rSphere = this.planetRadius + 0.34;
      const ringRadius = Math.max(0.25, Math.sin(phi) * rSphere);
      const heightOffset = Math.cos(phi) * rSphere;

      this.pulseRing.position.copy(this.pulseOriginNorm).multiplyScalar(heightOffset);
      this.pulseRing.quaternion.setFromUnitVectors(_up, this.pulseOriginNorm);
      this.pulseRing.scale.set(ringRadius, ringRadius, ringRadius);
      this.pulseMat.opacity = Math.sin(p * Math.PI) * 0.64;

      if (p >= 1) {
        this.pulseActive = false;
        this.pulseRing.visible = false;
      }
    }

    // 3. Particules industrielles montantes
    const pCount = this.particleMesh.count;
    if (pCount > 0 && this.plumeSources.length > 0) {
      for (let i = 0; i < pCount; i++) {
        const srcIdx = this.partSourceIdx[i];
        const src = this.plumeSources[srcIdx];
        if (!src) continue;
        const t = this.tiles[src.tileId];
        if (!t) continue;

        this.partLife[i] = (this.partLife[i] + dt * this.partSpeed[i]) % 1;
        const life = this.partLife[i];

        _norm.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
        const alt = this.planetRadius + t.altitude + 0.42 + life * 0.88;
        const wobble = Math.sin(timeSec * 2.1 + this.partSeed[i] + life * 5.0) * this.partDrift[i] * life;
        _pos.copy(_norm).multiplyScalar(alt);
        _pos.x += wobble;
        _pos.z -= wobble * 0.7;

        const sz = (1 - life * 0.55) * (0.7 + Math.sin(life * Math.PI) * 0.7);
        _quat.setFromUnitVectors(_up, _norm);
        _scale.set(sz, sz * 1.4, sz);
        _mat.compose(_pos, _quat, _scale);
        this.particleMesh.setMatrixAt(i, _mat);

        _col.setHex(src.isCool ? 0xb4e6fb : 0xfad2a6).multiplyScalar(1 - life * 0.45);
        this.particleMesh.setColorAt(i, _col);
      }
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  public projectCallouts(
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ): FloatingCallout[] {
    const out: FloatingCallout[] = [];
    for (let i = 0; i < MAX_CARGOS; i++) {
      const slot = this.cargoSlots[i];
      if (!slot.active || !slot.label) continue;
      const p = slot.elapsed / slot.duration;
      if (p > 0.88) continue;
      _proj.copy(slot.currentPos).project(camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height - 18;
      if (sx < 10 || sx > width - 10 || sy < 40 || sy > height - 40) continue;
      out.push({
        id: this.calloutSeq + i,
        label: slot.label,
        x: sx,
        y: sy,
        opacity: p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.55) / 0.33),
        color: slot.color,
      });
    }
    return out;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
  }
}
