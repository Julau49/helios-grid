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

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Peint une géométrie non indexée avec une couleur sRGB unie (maquettes multi-tons en 1 draw call). */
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
  sunUniform: { value: THREE.Vector3 },
  timeUniform: { value: number },
  swayStrength = 0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sunUniform,
      uTime: timeUniform,
      uSway: { value: swayStrength },
      uSpec: { value: specStrength },
      uShine: { value: shininess },
      uRim: { value: rimStrength },
      uRimCol: { value: new THREE.Vector3(rimRgb[0], rimRgb[1], rimRgb[2]) },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uSway;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vColor = aColor;
        vLocalY = position.y;
        vec3 pLocal = position;
        // Balancement doux dans le vent (racines ancrées à y <= 0.02)
        if (uSway > 0.0001) {
          float bend = smoothstep(0.02, 0.16, position.y);
          float phase = instanceMatrix[3][0] * 2.1 + instanceMatrix[3][2] * 1.7 + instanceMatrix[3][1] * 1.3;
          pLocal.x += sin(uTime * 1.65 + phase) * uSway * bend;
          pLocal.z += cos(uTime * 1.35 + phase * 1.1) * uSway * 0.65 * bend;
        }
        vec4 lp = instanceMatrix * vec4(pLocal, 1.0);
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
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.25)), 1.0);
      }
    `,
  });
}

/**
 * Décors Diorama habités & vivants sur les tuiles vides (v7.0) :
 * - Balancement doux dans le vent (arbres, palmes, touffes sauge — racines fixes)
 * - Vignettes asymétriques poétiques (crête rocheuse, récifs pleins, dunes dégagées 72 %,
 *   bouquets multi-boules + petit conifère, bancs de glace nacrée, calderas sans galets)
 * - Zéro allocation `new THREE.*` dans `update()`.
 */
export class BiomePropsMesh {
  public group: THREE.Group;
  private tiles: TileData[];
  private planetRadius: number;
  private sunUniform = { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() };
  private timeUniform = { value: 0 };

  private crystalMesh: THREE.InstancedMesh;
  private peakMesh: THREE.InstancedMesh;
  private iceMesh: THREE.InstancedMesh;
  private treeMesh: THREE.InstancedMesh;
  private duneRockMesh: THREE.InstancedMesh;
  private succulentMesh: THREE.InstancedMesh;
  private ventSteamMesh: THREE.InstancedMesh;
  private ventSteamTiles: number[] = [];

  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // 1. silicon_crater (~20 %, décentré) : récif plein asymétrique + cristal aqua lisse incliné
    const crystalGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.088, 0.125, 0.028, 7).scale(1.22, 1.0, 0.86).translate(0.14, 0.008, -0.09), '#CFE2EE'),
      tintPart(new THREE.CylinderGeometry(0.036, 0.056, 0.022, 6).translate(0.07, 0.006, -0.02), '#B9D6E6'),
      tintPart(new THREE.CylinderGeometry(0.024, 0.042, 0.115, 6).rotateZ(0.14).translate(0.14, 0.062, -0.09), '#6AD0EC'),
    ]);
    const crystalMat = makePropShaderMaterial(0.30, 24.0, 0.24, [0.70, 0.92, 1.0], this.sunUniform, this.timeUniform);

    // 2. stratosphere_peak : 1 vraie crête rocheuse asymétrique + épaule sans neige + assises (zéro sphère !)
    const peakGeo = mergeParts([
      // Pic principal pyramidal facetté à calotte neige épousant la pente (H=0.29, coupe nette 60 %)
      tintPart(new THREE.CylinderGeometry(0.086, 0.215, 0.174, 7).translate(-0.04, 0.087, -0.02), '#6772A1'),
      tintPart(new THREE.ConeGeometry(0.086, 0.116, 7).translate(-0.04, 0.232, -0.02), '#F0ECEE'),
      // Épaule rocheuse brute sans neige
      tintPart(new THREE.ConeGeometry(0.132, 0.175, 6).rotateZ(-0.10).translate(0.13, 0.085, 0.06), '#7984B2'),
      // Petit bloc d'assise
      tintPart(new THREE.CylinderGeometry(0.042, 0.068, 0.050, 6).translate(-0.15, 0.022, 0.10), '#8792BF'),
    ]);
    const peakMat = makePropShaderMaterial(0.05, 10.0, 0.20, [0.86, 0.84, 0.96], this.sunUniform, this.timeUniform);

    // 3. cryo_pole (~26 %, décentré) : petits bancs de glace plats biseautés + bloc turquoise nacré
    const iceGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.082, 0.112, 0.036, 6).scale(1.25, 1.0, 0.82).translate(0.13, 0.014, 0.08), '#F4FAFF'),
      tintPart(new THREE.CylinderGeometry(0.046, 0.068, 0.062, 6).rotateZ(-0.08).translate(-0.09, 0.026, -0.05), '#99CBEB'),
    ]);
    const iceMat = makePropShaderMaterial(0.18, 22.0, 0.22, [0.82, 0.94, 1.0], this.sunUniform, this.timeUniform);

    // 4. basalt_plateau (~55 %) : bouquet asymétrique (arbres ronds multi-boules + petit conifère + galet mousse)
    const treeGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.017, 0.024, 0.082, 7).translate(-0.09, 0.039, 0.035), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.076, 10, 8).scale(1.06, 0.94, 1.0).translate(-0.09, 0.128, 0.035), '#64B07A'),
      tintPart(new THREE.SphereGeometry(0.050, 8, 6).translate(-0.135, 0.105, 0.05), '#448C63'),
      tintPart(new THREE.CylinderGeometry(0.013, 0.019, 0.056, 7).translate(0.095, 0.027, -0.045), '#8C6248'),
      tintPart(new THREE.ConeGeometry(0.062, 0.145, 7).translate(0.095, 0.118, -0.045), '#3E7A62'),
      tintPart(new THREE.CylinderGeometry(0.013, 0.018, 0.048, 7).translate(0.015, 0.023, 0.11), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.052, 9, 7).scale(1.12, 0.88, 1.02).translate(0.015, 0.078, 0.11), '#A4D48B'),
      tintPart(new THREE.SphereGeometry(0.032, 7, 5).scale(1.25, 0.56, 1.0).translate(-0.01, 0.012, -0.09), '#7C9482'),
    ]);
    const treeMat = makePropShaderMaterial(0.05, 12.0, 0.22, [0.76, 0.94, 0.78], this.sunUniform, this.timeUniform, 0.018);

    // 5a. regolith (~14 %) : petite arche/strate sculptée en grès ton sur ton
    const duneRockGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.088, 0.138, 0.054, 7).scale(1.48, 1.0, 0.68).translate(0.08, 0.020, -0.04), '#D9AC74'),
      tintPart(new THREE.CylinderGeometry(0.052, 0.082, 0.044, 6).scale(1.28, 1.0, 0.74).translate(-0.05, 0.016, 0.03), '#E3BA86'),
      tintPart(new THREE.BoxGeometry(0.11, 0.022, 0.048).rotateY(0.3).translate(0.02, 0.048, -0.01), '#F2DCBA'),
    ]);
    const duneRockMat = makePropShaderMaterial(0.04, 10.0, 0.14, [0.98, 0.90, 0.76], this.sunUniform, this.timeUniform);

    // 5b. regolith (~14 %) : rocher plat ton sur ton + mini-palmes/succulente sauge balancée au vent
    const succulentGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.068, 0.096, 0.042, 7).scale(1.25, 1.0, 0.92).translate(0.06, 0.015, 0.04), '#DFB682'),
      tintPart(new THREE.CylinderGeometry(0.010, 0.015, 0.068, 6).rotateZ(0.16).translate(-0.015, 0.038, 0.06), '#8D6E4F'),
      tintPart(new THREE.SphereGeometry(0.044, 9, 7).scale(1.18, 0.74, 0.98).translate(-0.022, 0.072, 0.06), '#64A682'),
      tintPart(new THREE.SphereGeometry(0.028, 7, 5).scale(1.15, 0.80, 0.95).translate(0.012, 0.052, 0.082), '#84BE92'),
    ]);
    const succulentMat = makePropShaderMaterial(0.05, 10.0, 0.16, [0.80, 0.94, 0.84], this.sunUniform, this.timeUniform, 0.012);

    // 6. Volutes de vapeur rondes pêche-crème ascendantes douces (geothermal_rift propre, zéro galet noir)
    const steamGeo = new THREE.SphereGeometry(0.046, 9, 7);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffebd6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    this.geos.push(crystalGeo, peakGeo, iceGeo, treeGeo, duneRockGeo, succulentGeo, steamGeo);
    this.mats.push(crystalMat, peakMat, iceMat, treeMat, duneRockMat, succulentMat, steamMat);

    const max = tiles.length;
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, max);
    this.peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, max);
    this.iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, max);
    this.treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, max);
    this.duneRockMesh = new THREE.InstancedMesh(duneRockGeo, duneRockMat, max);
    this.succulentMesh = new THREE.InstancedMesh(succulentGeo, succulentMat, max);
    this.ventSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, max * 2);

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.treeMesh,
      this.duneRockMesh,
      this.succulentMesh,
      this.ventSteamMesh,
    ]) {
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

      if (t.biome === 'silicon_crater' && r1 > 0.80) {
        this.crystalMesh.setMatrixAt(ci++, _m);
      } else if (t.biome === 'stratosphere_peak' && r1 > 0.52) {
        this.peakMesh.setMatrixAt(pi++, _m);
      } else if (t.biome === 'cryo_pole' && r1 > 0.74) {
        this.iceMesh.setMatrixAt(ii++, _m);
      } else if (t.biome === 'geothermal_rift' && r1 > 0.72) {
        this.ventSteamTiles.push(t.id);
      } else if (t.biome === 'basalt_plateau' && r1 > 0.45) {
        this.treeMesh.setMatrixAt(ti++, _m);
      } else if (t.biome === 'regolith' && r1 > 0.72) {
        if (r2 > 0.50) this.duneRockMesh.setMatrixAt(dri++, _m);
        else this.succulentMesh.setMatrixAt(sui++, _m);
      }
    }

    this.crystalMesh.count = ci;
    this.peakMesh.count = pi;
    this.iceMesh.count = ii;
    this.treeMesh.count = ti;
    this.duneRockMesh.count = dri;
    this.succulentMesh.count = sui;
    this.ventSteamMesh.count = this.ventSteamTiles.length * 2;

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.treeMesh,
      this.duneRockMesh,
      this.succulentMesh,
    ]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  public update(timeSec: number, sunDir?: [number, number, number]): void {
    this.timeUniform.value = timeSec;
    if (sunDir) {
      this.sunUniform.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    }

    // 2 douces sphères de vapeur pêche-crème ascendantes par caldera (décalées en bordure)
    const count = this.ventSteamTiles.length;
    let si = 0;
    for (let i = 0; i < count; i++) {
      const tid = this.ventSteamTiles[i];
      const t = this.tiles[tid];
      if (!t) continue;
      _n.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
      for (let k = 0; k < 2; k++) {
        const phase = (timeSec * 0.24 + tid * 0.37 + k * 0.5) % 1;
        const lift = this.planetRadius + t.altitude + 0.05 + phase * 0.36;
        _p.copy(_n).multiplyScalar(lift);
        _q.setFromUnitVectors(_up, _n);
        const wScale = (0.42 + Math.sin(phase * Math.PI) * 0.72) * (1 - phase * 0.22);
        _s.set(wScale, wScale, wScale);
        _m.compose(_p, _q, _s);
        this.ventSteamMesh.setMatrixAt(si++, _m);
      }
    }
    this.ventSteamMesh.count = si;
    if (si > 0) this.ventSteamMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
