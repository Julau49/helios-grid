import * as THREE from 'three';
import type { BuildingInstance, TileData } from '../engine/types';
import { mergeParts } from './buildings/EnergyModels';
import { STYLIZED_LIGHTING_GLSL } from './StylizedShader';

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
const _gBank = new THREE.Quaternion();
const _gLookMat = new THREE.Matrix4();
const _zAxis = new THREE.Vector3(0, 0, 1);

const BIRD_COUNT = 12;

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Peint une géométrie non indexée avec une couleur sRGB unie (pour maquettes multi-tons en 1 draw call). */
function tintPart(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const count = g.getAttribute('position').count;
  const col = new THREE.Color(hex);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  g.setAttribute('aColor', new THREE.BufferAttribute(arr, 3));
  return g;
}

function makePropShaderMaterial(
  specStrength: number,
  shininess: number,
  rimStrength: number,
  rimRgb: [number, number, number],
  sunUniform: { value: THREE.Vector3 }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sunUniform,
      uSpec: { value: specStrength },
      uShine: { value: shininess },
      uRim: { value: rimStrength },
      uRimCol: { value: new THREE.Vector3(rimRgb[0], rimRgb[1], rimRgb[2]) },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vColor = aColor;
        vLocalY = position.y;
        vec4 lp = instanceMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * lp;
        vWorldPos = wp.xyz;
        vec3 wn = mat3(modelMatrix) * (mat3(instanceMatrix) * normal);
        float wnLen = length(wn);
        vWorldNormal = wnLen > 0.0001 ? wn / wnLen : vec3(0.0, 1.0, 0.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir;
      uniform float uSpec;
      uniform float uShine;
      uniform float uRim;
      uniform vec3 uRimCol;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;

      ${STYLIZED_LIGHTING_GLSL}

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 L = safeNormalize(uSunDir);
        float ao = mix(0.76, 1.0, smoothstep(-0.02, 0.16, vLocalY));
        vec3 col = applyDioramaLight(vColor, N, V, L, uSpec, uShine, uRim, uRimCol, ao);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.28)), 1.0);
      }
    `,
  });
}

/**
 * Décors Diorama peints & doux sur les tuiles vides (v6.0) :
 * - Zéro tore/donut rose sur la lave, zéro patate identique, zéro escargot gris,
 *   zéro bonhomme-de-neige, zéro pic acéré sur l'eau, zéro tige blanche dépassante !
 * - 100 % applyDioramaLight (StylizedShader.ts), disparaissent quand on construit.
 */
export class BiomePropsMesh {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;
  private sunUniform = { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() };

  private crystalMesh: THREE.InstancedMesh;
  private peakMesh: THREE.InstancedMesh;
  private iceMesh: THREE.InstancedMesh;
  private pebbleMesh: THREE.InstancedMesh;
  private treeMesh: THREE.InstancedMesh;
  private duneRockMesh: THREE.InstancedMesh;
  private succulentMesh: THREE.InstancedMesh;
  private ventSteamMesh: THREE.InstancedMesh;
  private birdMesh: THREE.InstancedMesh;
  private ventSteamTiles: number[] = [];

  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // 1. silicon_crater : petits îlots sable-bleu + 2–3 prismes hexagonaux lisses aqua
    const crystalGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.11, 0.15, 0.045, 8).translate(-0.05, 0.015, 0.04), '#DCE8F2'),
      tintPart(new THREE.CylinderGeometry(0.036, 0.055, 0.14, 6).rotateZ(0.14).translate(-0.07, 0.085, 0.04), '#5CD0F2'),
      tintPart(new THREE.CylinderGeometry(0.042, 0.062, 0.19, 6).rotateX(-0.10).translate(0.04, 0.105, -0.04), '#8DE4FA'),
      tintPart(new THREE.CylinderGeometry(0.032, 0.046, 0.11, 6).rotateZ(-0.18).translate(0.10, 0.06, 0.08), '#4ABEE6'),
    ]);
    const crystalMat = makePropShaderMaterial(0.45, 36.0, 0.34, [0.68, 0.92, 1.0], this.sunUniform);

    // 2. stratosphere_peak : duo asymétrique de mini-montagnes arrondies lavande + chapeau neige mate dès ~60 %
    const peakGeo = mergeParts([
      // Montagne principale : base large violet-ardoise + calotte lisse crème-rosé
      tintPart(new THREE.CylinderGeometry(0.102, 0.215, 0.145, 12).translate(-0.03, 0.068, 0.0), '#6E7BA9'),
      tintPart(new THREE.CylinderGeometry(0.056, 0.104, 0.072, 12).translate(-0.03, 0.175, 0.0), '#F2EAE8'),
      tintPart(new THREE.SphereGeometry(0.057, 12, 8).scale(1.0, 0.56, 1.0).translate(-0.03, 0.208, 0.0), '#F2EAE8'),
      // Épaule secondaire douce sans pointe isolée
      tintPart(new THREE.CylinderGeometry(0.072, 0.145, 0.105, 10).translate(0.135, 0.048, 0.065), '#7C89BA'),
      tintPart(new THREE.CylinderGeometry(0.040, 0.073, 0.046, 10).translate(0.135, 0.122, 0.065), '#F2EAE8'),
      tintPart(new THREE.SphereGeometry(0.041, 10, 7).scale(1.0, 0.54, 1.0).translate(0.135, 0.142, 0.065), '#F2EAE8'),
    ]);
    const peakMat = makePropShaderMaterial(0.06, 12.0, 0.20, [0.86, 0.84, 0.98], this.sunUniform);

    // 3. cryo_pole : petits monticules de neige doux + iceberg turquoise pastel (pas de bonhomme-de-neige)
    const iceGeo = mergeParts([
      tintPart(new THREE.SphereGeometry(0.12, 10, 8).scale(1.35, 0.42, 1.1).translate(0.06, 0.015, 0.02), '#F2F9FF'),
      tintPart(new THREE.CylinderGeometry(0.04, 0.085, 0.16, 6).rotateZ(0.12).translate(-0.10, 0.07, -0.05), '#8AD2F4'),
      tintPart(new THREE.CylinderGeometry(0.028, 0.062, 0.11, 6).rotateX(-0.14).translate(-0.04, 0.05, 0.09), '#B8E5FB'),
    ]);
    const iceMat = makePropShaderMaterial(0.24, 28.0, 0.30, [0.76, 0.93, 1.0], this.sunUniform);

    // 4. geothermal_rift : galets volcaniques lisses sur la croûte prune externe (hors du bassin de lave !)
    const pebbleGeo = mergeParts([
      tintPart(new THREE.SphereGeometry(0.068, 9, 7).scale(1.2, 0.52, 0.95).translate(0.32, 0.016, 0.12), '#524264'),
      tintPart(new THREE.SphereGeometry(0.056, 9, 7).scale(1.1, 0.58, 1.05).translate(-0.30, 0.014, -0.15), '#463756'),
      tintPart(new THREE.SphereGeometry(0.045, 8, 6).scale(1.3, 0.50, 0.9).translate(-0.12, 0.012, 0.33), '#685278'),
    ]);
    const pebbleMat = makePropShaderMaterial(0.10, 14.0, 0.24, [1.0, 0.72, 0.54], this.sunUniform);

    // 5. basalt_plateau : 2–3 arbres ronds / sapins émeraude avec tronc brun chaud
    const treeGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.018, 0.026, 0.08, 6).translate(-0.09, 0.04, 0.04), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.078, 9, 7).scale(1.05, 0.98, 1.0).translate(-0.09, 0.13, 0.04), '#6CC484'),
      tintPart(new THREE.CylinderGeometry(0.016, 0.022, 0.065, 6).translate(0.10, 0.032, -0.05), '#8C6248'),
      tintPart(new THREE.ConeGeometry(0.078, 0.16, 7).translate(0.10, 0.115, -0.05), '#4E9E6C'),
      tintPart(new THREE.ConeGeometry(0.056, 0.12, 7).translate(0.10, 0.195, -0.05), '#78CC86'),
      tintPart(new THREE.SphereGeometry(0.052, 8, 6).scale(1.15, 0.76, 1.05).translate(0.02, 0.032, 0.12), '#A4DA8A'),
    ]);
    const treeMat = makePropShaderMaterial(0.06, 12.0, 0.22, [0.74, 0.94, 0.78], this.sunUniform);

    // 6a. regolith (variante rare ~17 %) : petit rocher stratifié / arche en grès pâle
    const duneRockGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.068, 0.115, 0.095, 7).scale(1.25, 1.0, 0.92).translate(0.0, 0.042, 0.0), '#E1B77A'),
      tintPart(new THREE.CylinderGeometry(0.052, 0.072, 0.068, 7).scale(1.15, 1.0, 0.88).translate(0.02, 0.115, -0.01), '#C7935F'),
      tintPart(new THREE.SphereGeometry(0.042, 8, 6).scale(1.3, 0.58, 1.0).translate(-0.08, 0.018, 0.06), '#E1B77A'),
    ]);
    const duneRockMat = makePropShaderMaterial(0.08, 14.0, 0.18, [1.0, 0.90, 0.74], this.sunUniform);

    // 6b. regolith (variante rare ~16 %) : minuscule duo de succulentes/palmes sauge-sarcelle
    const succulentGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.016, 0.022, 0.065, 6).rotateZ(0.24).translate(-0.03, 0.03, 0.0), '#B38E68'),
      tintPart(new THREE.SphereGeometry(0.044, 8, 6).scale(1.2, 0.72, 0.95).translate(-0.045, 0.075, 0.0), '#5FA686'),
      tintPart(new THREE.CylinderGeometry(0.012, 0.018, 0.048, 6).rotateZ(-0.28).translate(0.045, 0.022, 0.035), '#B38E68'),
      tintPart(new THREE.SphereGeometry(0.032, 8, 6).scale(1.15, 0.72, 0.95).translate(0.06, 0.055, 0.04), '#74B999'),
    ]);
    const succulentMat = makePropShaderMaterial(0.06, 12.0, 0.22, [0.76, 0.96, 0.88], this.sunUniform);

    // 7. Volutes de vapeur rondes corail-crème montant doucement depuis les calderas
    const steamGeo = new THREE.SphereGeometry(0.052, 9, 7);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffebd6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    // 8. Petits oiseaux crème à silhouette courbe (envergure ~0.18, zéro tige droite !)
    const birdGeo = mergeParts([
      tintPart(new THREE.BoxGeometry(0.09, 0.012, 0.042).rotateZ(0.24).rotateY(0.22).translate(-0.045, 0.008, 0), '#FFFBF2'),
      tintPart(new THREE.BoxGeometry(0.09, 0.012, 0.042).rotateZ(-0.24).rotateY(-0.22).translate(0.045, 0.008, 0), '#FFFBF2'),
      tintPart(new THREE.SphereGeometry(0.020, 6, 5).scale(0.85, 0.72, 1.6).translate(0, 0, 0.01), '#F2E7D5'),
    ]);
    const birdMat = makePropShaderMaterial(0.08, 12.0, 0.28, [1.0, 0.96, 0.90], this.sunUniform);

    this.geos.push(crystalGeo, peakGeo, iceGeo, pebbleGeo, treeGeo, duneRockGeo, succulentGeo, steamGeo, birdGeo);
    this.mats.push(crystalMat, peakMat, iceMat, pebbleMat, treeMat, duneRockMat, succulentMat, steamMat, birdMat);

    const max = tiles.length;
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, max);
    this.peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, max);
    this.iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, max);
    this.pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, max);
    this.treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, max);
    this.duneRockMesh = new THREE.InstancedMesh(duneRockGeo, duneRockMat, max);
    this.succulentMesh = new THREE.InstancedMesh(succulentGeo, succulentMat, max);
    this.ventSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, max * 2);
    this.birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_COUNT);

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.pebbleMesh,
      this.treeMesh,
      this.duneRockMesh,
      this.succulentMesh,
      this.ventSteamMesh,
      this.birdMesh,
    ]) {
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.birdMesh.count = BIRD_COUNT;

    this.syncBuildings({});
  }

  public syncBuildings(buildings: Record<number, BuildingInstance>, hqTileId?: number): void {
    let ci = 0;
    let pi = 0;
    let ii = 0;
    let vi = 0;
    let ti = 0;
    let dri = 0;
    let sui = 0;
    this.ventSteamTiles.length = 0;

    for (const t of this.tiles) {
      if (buildings[t.id] || (hqTileId !== undefined && t.id === hqTileId)) continue;
      const r1 = hash(t.id * 1.7 + 3.1);
      const r2 = hash(t.id * 2.9 + 7.4);
      const r3 = hash(t.id * 4.3 + 1.9);

      const baseR = this.planetRadius + t.altitude - 0.012;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      _p.copy(_n).multiplyScalar(baseR);
      _q.setFromUnitVectors(_up, _n);
      _spin.setFromAxisAngle(_up, r1 * Math.PI * 2);
      _q.multiply(_spin);
      const sc = 0.78 + r2 * 0.44;
      _s.set(sc, sc * (0.86 + r3 * 0.34), sc);
      _m.compose(_p, _q, _s);

      if (t.biome === 'silicon_crater' && r1 > 0.55) {
        this.crystalMesh.setMatrixAt(ci++, _m);
      } else if (t.biome === 'stratosphere_peak' && r1 > 0.49) {
        this.peakMesh.setMatrixAt(pi++, _m);
      } else if (t.biome === 'cryo_pole' && r1 > 0.62) {
        this.iceMesh.setMatrixAt(ii++, _m);
      } else if (t.biome === 'geothermal_rift' && r1 > 0.25) {
        this.pebbleMesh.setMatrixAt(vi++, _m);
        this.ventSteamTiles.push(t.id);
      } else if (t.biome === 'basalt_plateau' && r1 > 0.38) {
        this.treeMesh.setMatrixAt(ti++, _m);
      } else if (t.biome === 'regolith' && r1 > 0.67) {
        if (r2 > 0.48) this.duneRockMesh.setMatrixAt(dri++, _m);
        else this.succulentMesh.setMatrixAt(sui++, _m);
      }
    }

    this.crystalMesh.count = ci;
    this.peakMesh.count = pi;
    this.iceMesh.count = ii;
    this.pebbleMesh.count = vi;
    this.treeMesh.count = ti;
    this.duneRockMesh.count = dri;
    this.succulentMesh.count = sui;
    this.ventSteamMesh.count = this.ventSteamTiles.length * 2;

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.pebbleMesh,
      this.treeMesh,
      this.duneRockMesh,
      this.succulentMesh,
    ]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  public update(timeSec: number, sunDir?: [number, number, number]): void {
    if (sunDir) {
      this.sunUniform.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    }

    // 1. 2 douces sphères de vapeur corail-crème montant par caldera
    const count = this.ventSteamTiles.length;
    let si = 0;
    for (let i = 0; i < count; i++) {
      const tid = this.ventSteamTiles[i];
      const t = this.tiles[tid];
      if (!t) continue;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      for (let k = 0; k < 2; k++) {
        const phase = (timeSec * 0.28 + tid * 0.37 + k * 0.5) % 1;
        const lift = this.planetRadius + t.altitude + 0.05 + phase * 0.34;
        _p.copy(_n).multiplyScalar(lift);
        _q.setFromUnitVectors(_up, _n);
        const wScale = (0.45 + Math.sin(phase * Math.PI) * 0.72) * (1 - phase * 0.25);
        _s.set(wScale, wScale, wScale);
        _m.compose(_p, _q, _s);
        this.ventSteamMesh.setMatrixAt(si++, _m);
      }
    }
    this.ventSteamMesh.count = si;
    if (si > 0) this.ventSteamMesh.instanceMatrix.needsUpdate = true;

    // 2. Petits oiseaux crème planant calmement autour de l'atmosphère
    for (let i = 0; i < BIRD_COUNT; i++) {
      const speed = 0.16 + (i % 4) * 0.032;
      const angle = timeSec * speed + i * 1.48;
      const inc = (i % 5 - 2) * 0.38;
      const r = this.planetRadius * (1.132 + (i % 3) * 0.018);
      _gPos.set(Math.cos(angle), Math.sin(angle + i) * inc, Math.sin(angle)).normalize().multiplyScalar(r);

      const angleNext = angle + 0.06;
      _gDir.set(Math.cos(angleNext), Math.sin(angleNext + i) * inc, Math.sin(angleNext)).normalize().multiplyScalar(r);
      _gUp.copy(_gPos).normalize();
      _gLookMat.lookAt(_gPos, _gDir, _gUp);
      _gQuat.setFromRotationMatrix(_gLookMat);
      _gBank.setFromAxisAngle(_zAxis, Math.sin(timeSec * 3.8 + i * 2.1) * 0.22);
      _gQuat.multiply(_gBank);
      const wingScale = 0.76 + (i % 3) * 0.16;
      _s.set(wingScale, 1 + Math.sin(timeSec * 4.5 + i) * 0.22, wingScale);
      _m.compose(_gPos, _gQuat, _s);
      this.birdMesh.setMatrixAt(i, _m);
    }
    this.birdMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
