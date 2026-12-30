import * as THREE from 'three';
import type { BuildingInstance, PowerGridSnapshot, TileData } from '../engine/types';
import { createDioramaGlowTexture } from './StylizedShader';

const MAX_BIRDS = 16; // 4 volées de 4 oiseaux en V
const MAX_SHUTTLES = 12;
const MAX_FIREFLIES = 36;
const MAX_SATS = 4;
const MAX_PUFFS = 36;

const _up = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _look = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();

interface LinkRoute {
  from: number;
  to: number;
  isLaser: boolean;
}

interface PuffSource {
  tileId: number;
  kind: 'frost' | 'warm' | 'aqua';
}

function buildBirdWingGeometry(): THREE.BufferGeometry {
  // Silhouette ailée courbe (corps central + 2 ailes effilées balayées vers l'arrière)
  const verts = new Float32Array([
    // Corps
    0.0, 0.008, 0.055,   -0.018, 0.0, -0.04,   0.018, 0.0, -0.04,
    // Aile gauche
    -0.012, 0.004, 0.025,  -0.115, 0.018, -0.032,  -0.014, 0.0, -0.035,
    // Aile droite
    0.012, 0.004, 0.025,   0.014, 0.0, -0.035,    0.115, 0.018, -0.032,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildSatelliteGeometry(): THREE.BufferGeometry {
  const parts: Float32Array[] = [];
  const pushBox = (sx: number, sy: number, sz: number, tx: number, ty: number, tz: number) => {
    const b = new THREE.BoxGeometry(sx, sy, sz);
    b.translate(tx, ty, tz);
    const nonIdx = b.index ? b.toNonIndexed() : b;
    parts.push(new Float32Array(nonIdx.getAttribute('position').array));
    if (nonIdx !== b) nonIdx.dispose();
    b.dispose();
  };
  // Corps crème-laiton + deux mini-ailes solaires fines
  pushBox(0.055, 0.048, 0.072, 0, 0, 0);
  pushBox(0.11, 0.01, 0.042, -0.088, 0, 0);
  pushBox(0.11, 0.01, 0.042, 0.088, 0, 0);
  let total = 0;
  for (const p of parts) total += p.length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Micro-vie & poésie cinétique du diorama (v7.0) :
 * - 4 volées de 4 oiseaux ailés en V (battement vertex shader sin)
 * - 2 à 12 mini-navettes de colonie glissant sur les liens actifs entre Q.G. et bâtiments
 * - 36 lucioles / pollen doré nocturne au-dessus des prairies et du jardin Q.G.
 * - 1 à 4 satellites miniatures évolutifs selon l'Ère (1..5)
 * - Bouffées d'atmosphère rondes (givre cryo, nuage pêche fonderie, ondes aqua labo)
 * Zéro allocation `new THREE.*` dans `update()`.
 */
export class LivingWorldSystem {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;

  // 1. Oiseaux ailés en V
  private birdMesh: THREE.InstancedMesh;
  private birdGeo: THREE.BufferGeometry;
  private birdMat: THREE.ShaderMaterial;
  private birdPhaseArr: Float32Array;
  private flockOrbitR = new Float32Array([0.62, 0.68, 0.74, 0.60]);
  private flockLat = new Float32Array([0.18, -0.22, 0.34, -0.36]);
  private flockSpeed = new Float32Array([0.16, -0.14, 0.12, -0.18]);
  private flockStart = new Float32Array([0.2, 1.9, 3.6, 5.1]);

  // 2. Mini-navettes de colonie + traînées pastel
  private shuttleMesh: THREE.InstancedMesh;
  private shuttleGeo: THREE.SphereGeometry;
  private shuttleMat: THREE.MeshBasicMaterial;
  private trailMesh: THREE.InstancedMesh;
  private trailGeo: THREE.SphereGeometry;
  private trailMat: THREE.MeshBasicMaterial;
  private routes: LinkRoute[] = [];
  private shuttleCount = 2;
  private hqTileId = 0;

  // 3. Lucioles / pollen doré nocturne
  private fireflies: THREE.Points;
  private fireflyGeo: THREE.BufferGeometry;
  private fireflyMat: THREE.ShaderMaterial;
  private fireflyPos: Float32Array;
  private fireflyNorm: Float32Array;
  private fireflyPhase: Float32Array;

  // 4. Satellites miniatures évolutifs (Ère 1..5)
  private satMesh: THREE.InstancedMesh;
  private satGeo: THREE.BufferGeometry;
  private satMat: THREE.MeshBasicMaterial;
  private satBeaconMesh: THREE.InstancedMesh;
  private satBeaconGeo: THREE.SphereGeometry;
  private satBeaconMat: THREE.MeshBasicMaterial;
  private era = 1;

  // 5. Bouffées d'atmosphère
  private puffMesh: THREE.InstancedMesh;
  private puffGeo: THREE.SphereGeometry;
  private puffMat: THREE.MeshBasicMaterial;
  private puffSources: PuffSource[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(tiles: TileData[], planetRadius: number, hqTileId = 0) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.hqTileId = hqTileId;
    this.group = new THREE.Group();

    // 1. Oiseaux
    this.birdGeo = buildBirdWingGeometry();
    this.birdPhaseArr = new Float32Array(MAX_BIRDS);
    for (let i = 0; i < MAX_BIRDS; i++) {
      this.birdPhaseArr[i] = i * 1.15;
    }
    this.birdGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.birdPhaseArr, 1));
    this.birdMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        precision highp float;
        attribute float aPhase;
        uniform float uTime;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 6.0 + aPhase) * abs(p.x) * 0.42;
          vec4 wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        void main() {
          gl_FragColor = vec4(0.98, 0.95, 0.89, 1.0);
        }
      `,
    });
    this.birdMesh = new THREE.InstancedMesh(this.birdGeo, this.birdMat, MAX_BIRDS);
    this.birdMesh.frustumCulled = false;
    this.group.add(this.birdMesh);
    this.geos.push(this.birdGeo);
    this.mats.push(this.birdMat);

    // 2. Navettes de colonie + mini halo pastel arrière
    this.shuttleGeo = new THREE.SphereGeometry(0.032, 8, 6);
    this.shuttleGeo.scale(1.1, 0.72, 1.65);
    this.shuttleMat = new THREE.MeshBasicMaterial({ color: 0xfbf4e4 });
    this.shuttleMesh = new THREE.InstancedMesh(this.shuttleGeo, this.shuttleMat, MAX_SHUTTLES);
    this.shuttleMesh.count = 2;
    this.shuttleMesh.frustumCulled = false;
    this.group.add(this.shuttleMesh);

    this.trailGeo = new THREE.SphereGeometry(0.022, 6, 5);
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0x6ce0ff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailMesh = new THREE.InstancedMesh(this.trailGeo, this.trailMat, MAX_SHUTTLES);
    this.trailMesh.count = 2;
    this.trailMesh.frustumCulled = false;
    this.group.add(this.trailMesh);
    this.geos.push(this.shuttleGeo, this.trailGeo);
    this.mats.push(this.shuttleMat, this.trailMat);

    // 3. Lucioles / pollen doré nocturne
    this.fireflyPos = new Float32Array(MAX_FIREFLIES * 3);
    this.fireflyNorm = new Float32Array(MAX_FIREFLIES * 3);
    this.fireflyPhase = new Float32Array(MAX_FIREFLIES);
    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPos, 3));
    this.fireflyGeo.setAttribute('aNorm', new THREE.BufferAttribute(this.fireflyNorm, 3));
    this.fireflyGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.fireflyPhase, 1));

    const glowTex = createDioramaGlowTexture();
    this.fireflyMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uGlowTex: { value: glowTex },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        attribute vec3 aNorm;
        attribute float aPhase;
        uniform float uTime;
        uniform vec3 uSunDir;
        varying float vAlpha;
        void main() {
          float sunDot = dot(aNorm, uSunDir);
          float night = smoothstep(0.18, -0.15, sunDot);
          float pulse = 0.45 + 0.55 * sin(uTime * 2.4 + aPhase * 6.2831);
          vAlpha = night * pulse * 0.85;
          vec3 p = position + aNorm * (0.045 * sin(uTime * 1.4 + aPhase * 12.0));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = 4.5 + pulse * 3.0;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uGlowTex;
        varying float vAlpha;
        void main() {
          vec4 g = texture2D(uGlowTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.48), clamp(g.a * vAlpha, 0.0, 0.85));
        }
      `,
    });
    this.fireflies = new THREE.Points(this.fireflyGeo, this.fireflyMat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
    this.geos.push(this.fireflyGeo);
    this.mats.push(this.fireflyMat);
    this.populateFireflies();

    // 4. Satellites miniatures évolutifs
    this.satGeo = buildSatelliteGeometry();
    this.satMat = new THREE.MeshBasicMaterial({ color: 0xf4e8cb });
    this.satMesh = new THREE.InstancedMesh(this.satGeo, this.satMat, MAX_SATS);
    this.satMesh.count = 1;
    this.satMesh.frustumCulled = false;
    this.group.add(this.satMesh);

    this.satBeaconGeo = new THREE.SphereGeometry(0.022, 6, 5);
    this.satBeaconMat = new THREE.MeshBasicMaterial({ color: 0xffd782 });
    this.satBeaconMesh = new THREE.InstancedMesh(this.satBeaconGeo, this.satBeaconMat, MAX_SATS);
    this.satBeaconMesh.count = 1;
    this.satBeaconMesh.frustumCulled = false;
    this.group.add(this.satBeaconMesh);
    this.geos.push(this.satGeo, this.satBeaconGeo);
    this.mats.push(this.satMat, this.satBeaconMat);

    // 5. Bouffées d'atmosphère
    this.puffGeo = new THREE.SphereGeometry(0.036, 8, 6);
    this.puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.puffMesh = new THREE.InstancedMesh(this.puffGeo, this.puffMat, MAX_PUFFS);
    this.puffMesh.count = 0;
    this.puffMesh.frustumCulled = false;
    this.group.add(this.puffMesh);
    this.geos.push(this.puffGeo);
    this.mats.push(this.puffMat);
  }

  private populateFireflies(): void {
    const candidates: TileData[] = [];
    const hq = this.tiles[this.hqTileId];
    if (hq) candidates.push(hq);
    for (const t of this.tiles) {
      if (t.biome === 'basalt_plateau' && t.id !== this.hqTileId) {
        candidates.push(t);
      }
    }
    if (candidates.length === 0) return;

    for (let i = 0; i < MAX_FIREFLIES; i++) {
      const t = candidates[i % candidates.length];
      const ang = i * 2.39996;
      const spread = 0.08 + (i % 5) * 0.055;
      _norm.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      _pA.set(Math.abs(_norm.y) < 0.85 ? 0 : 1, Math.abs(_norm.y) < 0.85 ? 1 : 0, 0).cross(_norm).normalize();
      _pB.crossVectors(_norm, _pA).normalize();
      const baseR = this.planetRadius + t.altitude + 0.14 + (i % 3) * 0.09;
      _pos
        .copy(_norm)
        .multiplyScalar(baseR)
        .addScaledVector(_pA, Math.cos(ang) * spread)
        .addScaledVector(_pB, Math.sin(ang) * spread);
      this.fireflyPos[i * 3] = _pos.x;
      this.fireflyPos[i * 3 + 1] = _pos.y;
      this.fireflyPos[i * 3 + 2] = _pos.z;
      this.fireflyNorm[i * 3] = _norm.x;
      this.fireflyNorm[i * 3 + 1] = _norm.y;
      this.fireflyNorm[i * 3 + 2] = _norm.z;
      this.fireflyPhase[i] = (i * 0.37) % 1;
    }
    this.fireflyGeo.attributes.position.needsUpdate = true;
    this.fireflyGeo.attributes.aNorm.needsUpdate = true;
    this.fireflyGeo.attributes.aPhase.needsUpdate = true;
  }

  public syncWorld(
    buildings: Record<number, BuildingInstance>,
    links: PowerGridSnapshot['activeLinks'],
    hqTileId: number,
    era: number
  ): void {
    this.hqTileId = hqTileId;
    this.era = Math.max(1, Math.min(5, era));
    this.routes.length = 0;
    for (let i = 0; i < links.length && this.routes.length < 24; i++) {
      this.routes.push({ from: links[i].from, to: links[i].to, isLaser: links[i].isLaser });
    }
    const bCount = Object.keys(buildings).length;
    this.shuttleCount = Math.max(2, Math.min(MAX_SHUTTLES, 2 + Math.floor(bCount / 2)));
    this.shuttleMesh.count = this.shuttleCount;
    this.trailMesh.count = this.shuttleCount;

    this.satMesh.count = Math.min(MAX_SATS, this.era <= 1 ? 1 : this.era === 2 ? 2 : this.era === 3 ? 3 : 4);
    this.satBeaconMesh.count = this.satMesh.count;

    this.puffSources.length = 0;
    for (const b of Object.values(buildings)) {
      if (!b.enabled || b.integrity <= 0 || b.lastEfficiency < 0.25) continue;
      if (b.typeId === 'cryo_tower') this.puffSources.push({ tileId: b.tileId, kind: 'frost' });
      else if (b.typeId === 'alloy_foundry' || b.typeId === 'geothermal_plant') {
        this.puffSources.push({ tileId: b.tileId, kind: 'warm' });
      } else if (b.typeId === 'telemetry_lab') {
        this.puffSources.push({ tileId: b.tileId, kind: 'aqua' });
      }
      if (this.puffSources.length >= MAX_PUFFS) break;
    }
    this.puffMesh.count = this.puffSources.length;
    this.populateFireflies();
  }

  public update(
    timeSec: number,
    sunDir: [number, number, number],
    inBlackout: boolean
  ): void {
    this.birdMat.uniforms.uTime.value = timeSec;
    this.fireflyMat.uniforms.uTime.value = timeSec;
    this.fireflyMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();

    // 1. 4 volées de 4 oiseaux en V au-dessus des côtes
    let bi = 0;
    for (let f = 0; f < 4; f++) {
      const rBase = this.planetRadius + this.flockOrbitR[f];
      const baseAngle = this.flockStart[f] + timeSec * this.flockSpeed[f];
      const lat = this.flockLat[f] + Math.sin(timeSec * 0.22 + f * 1.4) * 0.08;
      const cosL = Math.cos(lat);
      const dirSign = this.flockSpeed[f] >= 0 ? 1 : -1;

      for (let m = 0; m < 4 && bi < MAX_BIRDS; m++) {
        // Formation en V : leader puis gauche/droite décalés
        const backOffset = m === 0 ? 0 : m <= 2 ? 0.042 : 0.078;
        const sideOffset = m === 0 ? 0 : m === 1 ? -0.052 : m === 2 ? 0.052 : -0.095;
        const ang = baseAngle - dirSign * backOffset;
        const mLat = lat + sideOffset * 0.7;
        const cM = Math.cos(mLat);
        const sM = Math.sin(mLat);
        const r = rBase + (m % 2) * 0.025;

        _pos.set(Math.cos(ang) * cM * r, sM * r, Math.sin(ang) * cM * r);
        _dir.set(-Math.sin(ang) * cosL * dirSign, 0, Math.cos(ang) * cosL * dirSign).normalize();
        _norm.copy(_pos).normalize();
        _look.copy(_pos).add(_dir);
        _mat.lookAt(_pos, _look, _norm);
        _quat.setFromRotationMatrix(_mat);
        _scale.set(1.0 + (m === 0 ? 0.14 : 0), 1.0, 1.0);
        _mat.compose(_pos, _quat, _scale);
        this.birdMesh.setMatrixAt(bi++, _mat);
      }
    }
    this.birdMesh.instanceMatrix.needsUpdate = true;

    // 2. Mini-navettes de colonie glissant le long des liens actifs (ou orbite douce Q.G.)
    const activeLinks = this.routes.length;
    for (let i = 0; i < this.shuttleCount; i++) {
      if (activeLinks > 0 && !inBlackout) {
        const route = this.routes[i % activeLinks];
        const ta = this.tiles[route.from];
        const tb = this.tiles[route.to];
        if (ta && tb) {
          const cycle = (timeSec * (0.28 + (i % 3) * 0.09) + i * 0.31) % 2;
          const u = cycle <= 1 ? cycle : 2 - cycle;
          const fwd = cycle <= 1 ? 1 : -1;
          const baseR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5 + 0.18;
          const arch = route.isLaser ? 2.4 : 0.34;
          _pA.set(ta.normal[0], ta.normal[1], ta.normal[2]).normalize().multiplyScalar(baseR);
          _pB.set(tb.normal[0], tb.normal[1], tb.normal[2]).normalize().multiplyScalar(baseR);
          _mid.copy(_pA).add(_pB);
          if (_mid.lengthSq() < 0.02) _mid.set(0, baseR + arch, 0);
          else _mid.normalize().multiplyScalar(baseR + arch);
          const inv = 1 - u;
          _pos
            .set(0, 0, 0)
            .addScaledVector(_pA, inv * inv)
            .addScaledVector(_mid, 2 * inv * u)
            .addScaledVector(_pB, u * u);
          _dir.copy(_pB).sub(_pA).multiplyScalar(fwd).normalize();
        }
      } else {
        const hq = this.tiles[this.hqTileId];
        if (hq) {
          _norm.set(hq.normal[0], hq.normal[1], hq.normal[2]).normalize();
          _pA.set(Math.abs(_norm.y) < 0.85 ? 0 : 1, Math.abs(_norm.y) < 0.85 ? 1 : 0, 0).cross(_norm).normalize();
          _pB.crossVectors(_norm, _pA).normalize();
          const a = timeSec * 0.8 + i * Math.PI * (2 / Math.max(1, this.shuttleCount));
          _pos
            .copy(_norm)
            .multiplyScalar(this.planetRadius + hq.altitude + 0.42 + (i % 2) * 0.14)
            .addScaledVector(_pA, Math.cos(a) * 0.72)
            .addScaledVector(_pB, Math.sin(a) * 0.72);
          _dir.copy(_pA).multiplyScalar(-Math.sin(a)).addScaledVector(_pB, Math.cos(a)).normalize();
        }
      }
      _norm.copy(_pos).normalize();
      _look.copy(_pos).add(_dir);
      _mat.lookAt(_pos, _look, _norm);
      _quat.setFromRotationMatrix(_mat);
      _scale.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scale);
      this.shuttleMesh.setMatrixAt(i, _mat);

      _pA.copy(_pos).addScaledVector(_dir, -0.055);
      _scale.set(0.85, 0.85, 0.85);
      _mat.compose(_pA, _quat, _scale);
      this.trailMesh.setMatrixAt(i, _mat);
    }
    this.shuttleMesh.instanceMatrix.needsUpdate = true;
    this.trailMesh.instanceMatrix.needsUpdate = true;

    // 4. Satellites miniatures évolutifs (Ère 1..5)
    const satCount = this.satMesh.count;
    const blink = 0.45 + 0.55 * Math.sin(timeSec * 3.8);
    for (let i = 0; i < satCount; i++) {
      const a = timeSec * (0.20 + i * 0.05) + i * 1.8;
      const r = this.planetRadius + 1.24 + i * 0.42;
      const inc = 0.34 + i * 0.32;
      _pos.set(Math.cos(a) * r, Math.sin(a) * Math.sin(inc) * r, Math.sin(a) * r);
      _dir.set(-Math.sin(a), Math.cos(a) * Math.sin(inc), Math.cos(a)).normalize();
      _norm.copy(_pos).normalize();
      _look.copy(_pos).add(_dir);
      _mat.lookAt(_pos, _look, _norm);
      _quat.setFromRotationMatrix(_mat);
      _scale.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scale);
      this.satMesh.setMatrixAt(i, _mat);

      _pA.copy(_pos).addScaledVector(_norm, 0.04);
      const bs = 0.75 + blink * 0.45;
      _scale.set(bs, bs, bs);
      _mat.compose(_pA, _quat, _scale);
      this.satBeaconMesh.setMatrixAt(i, _mat);
    }
    this.satMesh.instanceMatrix.needsUpdate = true;
    this.satBeaconMesh.instanceMatrix.needsUpdate = true;

    // 5. Bouffées d'atmosphère douces (coupées si blackout)
    const pCount = this.puffSources.length;
    for (let i = 0; i < pCount; i++) {
      const src = this.puffSources[i];
      const t = this.tiles[src.tileId];
      if (!t || inBlackout) {
        _scale.set(0, 0, 0);
        _pos.set(0, 0, 0);
        _quat.identity();
      } else {
        const phase = (timeSec * 0.36 + src.tileId * 0.29) % 1;
        _norm.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
        _pos.copy(_norm).multiplyScalar(this.planetRadius + t.altitude + 0.46 + phase * 0.42);
        _quat.setFromUnitVectors(_up, _norm);
        const s = (0.55 + Math.sin(phase * Math.PI) * 0.85) * (1 - phase * 0.2);
        _scale.set(s, s, s);
      }
      _mat.compose(_pos, _quat, _scale);
      this.puffMesh.setMatrixAt(i, _mat);
      _col.setHex(src.kind === 'frost' ? 0xd4f1ff : src.kind === 'aqua' ? 0x9aeaf5 : 0xffe4ce);
      this.puffMesh.setColorAt(i, _col);
    }
    this.puffMesh.count = pCount;
    if (pCount > 0) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
