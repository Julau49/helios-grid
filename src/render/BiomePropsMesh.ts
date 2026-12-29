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
  private ventSteamTiles: number[] = [];

  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    // 1. silicon_crater (~22 %, décentré) : petit îlot plat sable-bleu + 1 cristal lagon discret
    const crystalGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.095, 0.125, 0.028, 7).translate(0.14, 0.008, -0.09), '#CFE2EE'),
      tintPart(new THREE.CylinderGeometry(0.028, 0.044, 0.11, 6).rotateZ(0.10).translate(0.14, 0.062, -0.09), '#68C8EA'),
    ]);
    const crystalMat = makePropShaderMaterial(0.32, 26.0, 0.24, [0.68, 0.90, 0.98], this.sunUniform);

    // 2. stratosphere_peak : montagnes coniques 8 côtés à calotte de neige mate épousant EXACTEMENT la pente (0 sphère !)
    const peakGeo = mergeParts([
      // Sommet principal (H=0.28, R=0.22, coupe nette à 62 % : rTop = 0.0836)
      tintPart(new THREE.CylinderGeometry(0.0836, 0.22, 0.1736, 8).translate(-0.04, 0.0868, -0.02), '#6B78A6'),
      tintPart(new THREE.ConeGeometry(0.0836, 0.1064, 8).translate(-0.04, 0.2268, -0.02), '#F0ECEB'),
      // Épaule secondaire asymétrique (H=0.19, R=0.145, coupe nette à 62 % : rTop = 0.0551)
      tintPart(new THREE.CylinderGeometry(0.0551, 0.145, 0.1178, 8).translate(0.125, 0.0589, 0.065), '#7885B2'),
      tintPart(new THREE.ConeGeometry(0.0551, 0.0722, 8).translate(0.125, 0.1539, 0.065), '#F0ECEB'),
    ]);
    const peakMat = makePropShaderMaterial(0.05, 10.0, 0.18, [0.84, 0.82, 0.96], this.sunUniform);

    // 3. cryo_pole (~27 %, décentré) : petits blocs de banquise biseautés bas pastel (zéro œuf poché centré)
    const iceGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.078, 0.105, 0.042, 6).translate(0.14, 0.018, 0.08), '#EEF7FE'),
      tintPart(new THREE.CylinderGeometry(0.048, 0.068, 0.058, 6).translate(-0.10, 0.025, -0.06), '#BFE4F8'),
    ]);
    const iceMat = makePropShaderMaterial(0.18, 22.0, 0.22, [0.80, 0.93, 1.0], this.sunUniform);

    // 4. geothermal_rift : 1 seul petit rocher volcanique arrondi près du bord extérieur (zéro galet en plein magma)
    const pebbleGeo = mergeParts([
      tintPart(new THREE.SphereGeometry(0.068, 9, 7).scale(1.22, 0.52, 0.92).translate(0.31, 0.015, 0.14), '#5B496B'),
    ]);
    const pebbleMat = makePropShaderMaterial(0.07, 12.0, 0.20, [1.0, 0.72, 0.54], this.sunUniform);

    // 5. basalt_plateau : bouquet de 3 petits arbres arrondis propres (tronc brun chaud + feuillage émeraude/menthe)
    const treeGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.018, 0.025, 0.078, 7).translate(-0.09, 0.038, 0.035), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.080, 10, 8).scale(1.04, 0.96, 1.0).translate(-0.09, 0.125, 0.035), '#66BE80'),
      tintPart(new THREE.CylinderGeometry(0.016, 0.023, 0.068, 7).translate(0.095, 0.032, -0.045), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.068, 10, 8).scale(1.06, 1.0, 1.02).translate(0.095, 0.105, -0.045), '#4E9E6C'),
      tintPart(new THREE.CylinderGeometry(0.014, 0.020, 0.052, 7).translate(0.015, 0.025, 0.105), '#8C6248'),
      tintPart(new THREE.SphereGeometry(0.054, 9, 7).scale(1.12, 0.88, 1.04).translate(0.015, 0.082, 0.105), '#8AD08E'),
    ]);
    const treeMat = makePropShaderMaterial(0.06, 12.0, 0.22, [0.74, 0.94, 0.78], this.sunUniform);

    // 6a. regolith (~12 %) : très basse crête/arche en grès couleur sable (ton sur ton)
    const duneRockGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.088, 0.135, 0.052, 7).scale(1.45, 1.0, 0.72).translate(0.08, 0.020, -0.04), '#DFB884'),
      tintPart(new THREE.CylinderGeometry(0.048, 0.078, 0.038, 6).scale(1.25, 1.0, 0.78).translate(-0.04, 0.015, 0.03), '#E5C38F'),
    ]);
    const duneRockMat = makePropShaderMaterial(0.04, 10.0, 0.12, [0.98, 0.90, 0.76], this.sunUniform);

    // 6b. regolith (~13 %) : mini-rocher plat ton sur ton + 1 touffe sauge posée contre lui
    const succulentGeo = mergeParts([
      tintPart(new THREE.CylinderGeometry(0.068, 0.095, 0.042, 7).scale(1.25, 1.0, 0.92).translate(0.06, 0.016, 0.04), '#DFB884'),
      tintPart(new THREE.SphereGeometry(0.046, 9, 7).scale(1.12, 0.85, 0.96).translate(-0.01, 0.042, 0.065), '#6BA682'),
    ]);
    const succulentMat = makePropShaderMaterial(0.05, 10.0, 0.16, [0.80, 0.94, 0.84], this.sunUniform);

    // 7. Volutes de vapeur rondes corail-crème montant doucement depuis les calderas
    const steamGeo = new THREE.SphereGeometry(0.048, 9, 7);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffebd6,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    this.geos.push(crystalGeo, peakGeo, iceGeo, pebbleGeo, treeGeo, duneRockGeo, succulentGeo, steamGeo);
    this.mats.push(crystalMat, peakMat, iceMat, pebbleMat, treeMat, duneRockMat, succulentMat, steamMat);

    const max = tiles.length;
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, max);
    this.peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, max);
    this.iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, max);
    this.pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, max);
    this.treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, max);
    this.duneRockMesh = new THREE.InstancedMesh(duneRockGeo, duneRockMat, max);
    this.succulentMesh = new THREE.InstancedMesh(succulentGeo, succulentMat, max);
    this.ventSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, max * 2);

    for (const m of [
      this.crystalMesh,
      this.peakMesh,
      this.iceMesh,
      this.pebbleMesh,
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

      if (t.biome === 'silicon_crater' && r1 > 0.78) {
        this.crystalMesh.setMatrixAt(ci++, _m);
      } else if (t.biome === 'stratosphere_peak' && r1 > 0.52) {
        this.peakMesh.setMatrixAt(pi++, _m);
      } else if (t.biome === 'cryo_pole' && r1 > 0.73) {
        this.iceMesh.setMatrixAt(ii++, _m);
      } else if (t.biome === 'geothermal_rift' && r1 > 0.75) {
        this.pebbleMesh.setMatrixAt(vi++, _m);
        this.ventSteamTiles.push(t.id);
      } else if (t.biome === 'basalt_plateau' && r1 > 0.45) {
        this.treeMesh.setMatrixAt(ti++, _m);
      } else if (t.biome === 'regolith' && r1 > 0.75) {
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
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
