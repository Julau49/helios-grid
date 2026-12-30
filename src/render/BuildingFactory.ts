import * as THREE from 'three';
import { BUILDING_MAP } from '../engine/data_registry';
import type { BuildingInstance, TileData } from '../engine/types';
import { buildEnergyModels, type BuildingGeometrySpec } from './buildings/EnergyModels';
import { buildIndustryModels } from './buildings/IndustryModels';
import { buildSupportModels } from './buildings/SupportModels';
import {
  createDioramaGlowTexture,
  getBlendedFoundationColor,
  STYLIZED_LIGHTING_GLSL,
} from './StylizedShader';

const MAX_INSTANCES = 180;
const MAX_TILES = 362;
const MAX_LEVEL_RINGS = 724; // 2 * 362 : couvre une Grande Planète entière en NV.3
const MAX_GLOW_SPRITES = 48;

const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _normal = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _tmpMatA = new THREE.Matrix4();
const _tmpMatB = new THREE.Matrix4();
const _basisMat = new THREE.Matrix4();
// Aligné sur seatOnPlinth(-0.055) : 0.20 - 0.055 = 0.145
const _drumPivot = new THREE.Matrix4().makeTranslation(0.25, 0.145, 0);
const _drumNegPivot = new THREE.Matrix4().makeTranslation(-0.25, -0.145, 0);
const _color = new THREE.Color();
const _sunVec = new THREE.Vector3();
const _sunTangent = new THREE.Vector3();
const _east = new THREE.Vector3();
const _north = new THREE.Vector3();
const _refAxis = new THREE.Vector3();

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  // Ombre de contact indigo douce directionnelle façon illustration gouache
  grad.addColorStop(0, 'rgba(18, 36, 78, 0.30)');
  grad.addColorStop(0.55, 'rgba(24, 52, 98, 0.13)');
  grad.addColorStop(1, 'rgba(24, 52, 98, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const GARDEN_TYPES = new Set([
  'telemetry_lab',
  'battery_ls',
  'battery_ss',
  'drone_hub',
  'cryo_tower',
]);

function easeOutBackPop(p: number): number {
  if (p >= 0.999) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = p - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
}

const PLUME_TYPES = new Set([
  'geothermal_plant',
  'alloy_foundry',
  'cryo_tower',
  'tokamak_fusion',
  'quantum_factory',
]);

const GLOW_CONFIG: Record<string, { hex: number; height: number; scale: number; opacity: number }> = {
  tokamak_fusion: { hex: 0x62dcff, height: 0.42, scale: 0.92, opacity: 0.44 },
  quantum_factory: { hex: 0x6de0a8, height: 0.48, scale: 0.88, opacity: 0.42 },
  laser_relay: { hex: 0x7ce8ff, height: 0.72, scale: 0.82, opacity: 0.38 },
  space_elevator: { hex: 0x6de0a8, height: 1.05, scale: 1.05, opacity: 0.40 },
  geothermal_plant: { hex: 0xffa66b, height: 0.62, scale: 0.78, opacity: 0.34 },
  alloy_foundry: { hex: 0xffa266, height: 0.56, scale: 0.76, opacity: 0.32 },
};

interface BuildingBucket {
  spec: BuildingGeometrySpec;
  staticMesh: THREE.InstancedMesh;
  titaniumMesh?: THREE.InstancedMesh;
  accentMesh?: THREE.InstancedMesh;
  animMesh?: THREE.InstancedMesh;
  staticNormalAttr: THREE.InstancedBufferAttribute;
  staticTintAttr: THREE.InstancedBufferAttribute;
  staticPowerAttr: THREE.InstancedBufferAttribute;
  staticIntegAttr: THREE.InstancedBufferAttribute;
  tiNormalAttr?: THREE.InstancedBufferAttribute;
  tiTintAttr?: THREE.InstancedBufferAttribute;
  tiPowerAttr?: THREE.InstancedBufferAttribute;
  tiIntegAttr?: THREE.InstancedBufferAttribute;
  animNormalAttr?: THREE.InstancedBufferAttribute;
  animTintAttr?: THREE.InstancedBufferAttribute;
  animPowerAttr?: THREE.InstancedBufferAttribute;
  animIntegAttr?: THREE.InstancedBufferAttribute;
  tiles: number[];
  levels: number[];
  progress: number[];
  integrities: number[];
  efficiencies: number[];
}

interface GlowEntry {
  tileId: number;
  typeId: string;
  eff: number;
  lvlHeight: number;
}

function makeBuildingShaderMaterial(
  sunUniform: { value: THREE.Vector3 },
  timeUniform: { value: number },
  kind: 'body' | 'accentTrim' | 'grid' | 'solar' | 'plinth'
): THREE.ShaderMaterial {
  const isSolar = kind === 'solar';
  const isGrid = kind === 'grid';
  const isPlinth = kind === 'plinth';
  const isTrim = kind === 'accentTrim';
  const specVal = isSolar ? 0.30 : isTrim ? 0.24 : isPlinth ? 0.06 : 0.12;
  const shineVal = isSolar ? 22.0 : isTrim ? 28.0 : 18.0;
  const rimVal = isPlinth ? 0.16 : isSolar ? 0.22 : 0.26;

  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sunUniform,
      uTime: timeUniform,
      uSpec: { value: specVal },
      uShine: { value: shineVal },
      uRim: { value: rimVal },
      uIsGrid: { value: isGrid ? 1.0 : 0.0 },
      uIsSolar: { value: isSolar ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      attribute vec3 aTileNormal;
      attribute vec3 aTintColor;
      attribute float aPowerState;
      attribute float aIntegrity;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vTileNormal;
      varying vec3 vTintColor;
      varying float vPowerState;
      varying float vIntegrity;
      varying float vLocalY;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vLocalY = position.y;
        vTintColor = aTintColor;
        vPowerState = aPowerState;
        vIntegrity = aIntegrity;

        vec4 lp = instanceMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * lp;
        vWorldPos = wp.xyz;

        vec3 wn = mat3(modelMatrix) * (mat3(instanceMatrix) * normal);
        float wnLen = length(wn);
        vWorldNormal = wnLen > 0.0001 ? wn / wnLen : vec3(0.0, 1.0, 0.0);

        vec3 tn = mat3(modelMatrix) * aTileNormal;
        float tnLen = length(tn);
        vTileNormal = tnLen > 0.0001 ? tn / tnLen : vec3(0.0, 1.0, 0.0);

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uSpec;
      uniform float uShine;
      uniform float uRim;
      uniform float uIsGrid;
      uniform float uIsSolar;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vTileNormal;
      varying vec3 vTintColor;
      varying float vPowerState;
      varying float vIntegrity;
      varying float vLocalY;
      varying vec2 vUv;

      ${STYLIZED_LIGHTING_GLSL}

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 L = safeNormalize(uSunDir);
        vec3 TN = safeNormalize(vTileNormal);

        vec3 albedo = vTintColor;
        vec3 glowAdd = vec3(0.0);

        // Panneaux solaires satinés saphir avec cadre laiton 2x3 net (zéro moiré 8x8 !)
        if (uIsSolar > 0.5) {
          float gx = abs(fract(vUv.x * 2.0) - 0.5);
          float gy = abs(fract(vUv.y * 3.0) - 0.5);
          float frame = smoothstep(0.42, 0.48, max(gx, gy));
          vec3 glassDark = vec3(0.016, 0.12, 0.38);  // #2261A5 (linéaire)
          vec3 glassLight = vec3(0.058, 0.33, 0.74); // #449CE0 (linéaire)
          vec3 brass = vec3(0.81, 0.48, 0.11);       // #E8B85C (linéaire)
          float sheen = clamp(0.35 + 0.65 * dot(N, L), 0.0, 1.0);
          albedo = mix(mix(glassDark, glassLight, sheen), brass, frame * 0.92);
        }

        // Hublots nocturnes per-instance (calculés sur vTileNormal réel, éteints en blackout !)
        if (uIsGrid > 0.5) {
          float sunDot = dot(TN, L);
          float nightMask = smoothstep(0.18, -0.22, sunDot);
          float wy = abs(fract(vUv.y * 3.0) - 0.5);
          float wx = abs(fract(vUv.x * 4.0) - 0.5);
          float win = (1.0 - smoothstep(0.20, 0.28, wy)) * (1.0 - smoothstep(0.22, 0.30, wx));
          float sideMask = 1.0 - smoothstep(0.55, 0.85, abs(dot(N, TN)));
          float lit = win * sideMask * nightMask * clamp(vPowerState, 0.0, 1.0);
          if (vPowerState > 0.15 && vPowerState < 0.75) {
            lit *= 0.45 + 0.55 * abs(sin(uTime * 14.0 + vWorldPos.x * 9.0));
          }
          glowAdd += vec3(1.00, 0.84, 0.51) * lit * 0.65; // #FFD682 miel chaleureux
        }

        // Patine douce si intégrité < 50 %
        if (vIntegrity < 0.5) {
          float wear = (0.5 - vIntegrity) * 0.75;
          albedo = mix(albedo, vec3(0.56, 0.42, 0.42), wear);
        }

        float ao = mix(0.76, 1.0, smoothstep(0.0, 0.30, vLocalY));
        vec3 rimCol = uIsSolar > 0.5 ? vec3(0.50, 0.78, 0.98) : vec3(0.96, 0.92, 0.84);
        vec3 col = applyDioramaLight(albedo, N, V, L, uSpec, uShine, uRim, rimCol, ao) + glowAdd;
        if (uIsSolar > 0.5) {
          col = col / (vec3(1.0) + col * 0.12);
          col = clamp(col, vec3(0.0), vec3(0.92));
        }
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.30)), 1.0);
      }
    `,
  });
}

function getCategoryPalette(typeId: string): { body: number; trim: number } {
  const cat = BUILDING_MAP[typeId]?.category;
  if (cat === 'energy') {
    return { body: 0xf4efe4, trim: 0xe8b85c }; // Céramique crème + laiton solaire
  }
  if (cat === 'industry') {
    return { body: 0xefe5d6, trim: 0xde8462 }; // Crème chaud + terre cuite
  }
  return { body: 0xeff2f0, trim: 0x4bafa8 }; // Albâtre + sarcelle côtière
}

function createInstancedAttrs(geo: THREE.BufferGeometry) {
  const normArr = new Float32Array(MAX_INSTANCES * 3);
  const tintArr = new Float32Array(MAX_INSTANCES * 3);
  const powerArr = new Float32Array(MAX_INSTANCES);
  const integArr = new Float32Array(MAX_INSTANCES);
  powerArr.fill(1);
  integArr.fill(1);

  const normalAttr = new THREE.InstancedBufferAttribute(normArr, 3);
  const tintAttr = new THREE.InstancedBufferAttribute(tintArr, 3);
  const powerAttr = new THREE.InstancedBufferAttribute(powerArr, 1);
  const integAttr = new THREE.InstancedBufferAttribute(integArr, 1);

  geo.setAttribute('aTileNormal', normalAttr);
  geo.setAttribute('aTintColor', tintAttr);
  geo.setAttribute('aPowerState', powerAttr);
  geo.setAttribute('aIntegrity', integAttr);

  return { normalAttr, tintAttr, powerAttr, integAttr };
}

/**
 * Fabrique et rendu instancié Diorama unifié des 22 bâtiments 3D (v6.0) :
 * - Zéro PBR sombre / Sobel / texte HG-05 : shader maquette unifié applyDioramaLight
 * - Plinthes basses biseautées fondues au biome (65 % biome + 35 % #EFE9DE)
 * - Solaires saphir satiné à cadres laiton 2×3 anti-moiré
 * - Fenêtres nocturnes per-instance (#FFD682, éteintes en blackout, zéro bug avgNight)
 * - Halos additifs iOS doux (glowSprites) sur bâtiments clés
 * - Panaches ronds cotonneux (SphereGeometry)
 * - Préserve intégralement BUG-19 (MeshBasicMaterial sur accentMesh et animMesh lumineux)
 */
export class BuildingFactory {
  public group: THREE.Group;
  private buckets = new Map<string, BuildingBucket>();
  private planetRadius: number;
  private tiles: TileData[];
  private materials: THREE.Material[] = [];
  private sunUniform = { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() };
  private timeUniform = { value: 0 };

  private bodyMat: THREE.ShaderMaterial;
  private trimMat: THREE.ShaderMaterial;
  private gridMat: THREE.ShaderMaterial;
  private solarMat: THREE.ShaderMaterial;
  private plinthMat: THREE.ShaderMaterial;

  private foundationMesh: THREE.InstancedMesh;
  private foundationGeo: THREE.CylinderGeometry;
  private plinthNormalAttr: THREE.InstancedBufferAttribute;
  private plinthColorAttr: THREE.InstancedBufferAttribute;
  private plinthPowerAttr: THREE.InstancedBufferAttribute;
  private plinthIntegAttr: THREE.InstancedBufferAttribute;

  private aoMesh: THREE.InstancedMesh;
  private aoGeo: THREE.PlaneGeometry;
  private aoTex: THREE.CanvasTexture;
  private aoMat: THREE.MeshBasicMaterial;

  private plumeMesh: THREE.InstancedMesh;
  private plumeGeo: THREE.SphereGeometry;
  private plumeMat: THREE.MeshBasicMaterial;
  private plumeTiles: Array<{ tileId: number; isCool: boolean; eff: number }> = [];

  private levelRingMesh: THREE.InstancedMesh;
  private levelRingGeo: THREE.TorusGeometry;
  private levelRingMat: THREE.MeshBasicMaterial;

  private lanternMesh: THREE.InstancedMesh;
  private lanternGeo: THREE.SphereGeometry;
  private lanternMat: THREE.MeshBasicMaterial;

  private gardenMesh: THREE.InstancedMesh;
  private gardenGeo: THREE.SphereGeometry;
  private gardenMat: THREE.MeshBasicMaterial;

  private glowSprites: THREE.Sprite[] = [];
  private glowMats: THREE.SpriteMaterial[] = [];
  private glowEntries: GlowEntry[] = [];

  private gridEff = 1;
  private inBlackout = false;
  private staticDirty = true;
  private colorUpdateAccum = 0;
  private plumeAccum = 0;
  private lastTimeSec = 0;

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    this.bodyMat = makeBuildingShaderMaterial(this.sunUniform, this.timeUniform, 'body');
    this.trimMat = makeBuildingShaderMaterial(this.sunUniform, this.timeUniform, 'accentTrim');
    this.gridMat = makeBuildingShaderMaterial(this.sunUniform, this.timeUniform, 'grid');
    this.solarMat = makeBuildingShaderMaterial(this.sunUniform, this.timeUniform, 'solar');
    this.plinthMat = makeBuildingShaderMaterial(this.sunUniform, this.timeUniform, 'plinth');

    this.materials.push(this.bodyMat, this.trimMat, this.gridMat, this.solarMat, this.plinthMat);

    // Plinthe basse chanfreinée fondue au biome (65 % biome + 35 % céramique #EFE9DE)
    this.foundationGeo = new THREE.CylinderGeometry(0.415, 0.455, 0.058, 6);
    this.foundationGeo.translate(0, 0.015, 0);
    const pNormArr = new Float32Array(MAX_TILES * 3);
    const pColArr = new Float32Array(MAX_TILES * 3);
    const pPowArr = new Float32Array(MAX_TILES);
    const pIntArr = new Float32Array(MAX_TILES);
    pPowArr.fill(1);
    pIntArr.fill(1);
    this.plinthNormalAttr = new THREE.InstancedBufferAttribute(pNormArr, 3);
    this.plinthColorAttr = new THREE.InstancedBufferAttribute(pColArr, 3);
    this.plinthPowerAttr = new THREE.InstancedBufferAttribute(pPowArr, 1);
    this.plinthIntegAttr = new THREE.InstancedBufferAttribute(pIntArr, 1);
    this.foundationGeo.setAttribute('aTileNormal', this.plinthNormalAttr);
    this.foundationGeo.setAttribute('aTintColor', this.plinthColorAttr);
    this.foundationGeo.setAttribute('aPowerState', this.plinthPowerAttr);
    this.foundationGeo.setAttribute('aIntegrity', this.plinthIntegAttr);
    this.foundationMesh = new THREE.InstancedMesh(this.foundationGeo, this.plinthMat, MAX_TILES);
    this.foundationMesh.count = 0;
    this.foundationMesh.frustumCulled = false;
    this.group.add(this.foundationMesh);

    // Ombres de contact AO indigo très douces
    this.aoGeo = new THREE.PlaneGeometry(1.10, 1.10);
    this.aoGeo.rotateX(-Math.PI * 0.5);
    this.aoTex = createContactShadowTexture();
    this.aoMat = new THREE.MeshBasicMaterial({
      map: this.aoTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.aoMesh = new THREE.InstancedMesh(this.aoGeo, this.aoMat, MAX_TILES);
    this.aoMesh.count = 0;
    this.aoMesh.frustumCulled = false;
    this.group.add(this.aoMesh);

    // Panaches cotonneux ronds (SphereGeometry, zéro ConeGeometry anguleux)
    this.plumeGeo = new THREE.SphereGeometry(0.11, 10, 8);
    this.plumeMat = new THREE.MeshBasicMaterial({
      color: 0xfbf7ee,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });
    this.plumeMesh = new THREE.InstancedMesh(this.plumeGeo, this.plumeMat, 128);
    this.plumeMesh.count = 0;
    this.plumeMesh.frustumCulled = false;
    this.group.add(this.plumeMesh);

    // Colliers hexagonaux NV.2 / NV.3 (capacité 724 pour Grande Planète complète)
    this.levelRingGeo = new THREE.TorusGeometry(0.43, 0.015, 6, 6);
    this.levelRingGeo.rotateX(Math.PI * 0.5);
    this.levelRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    });
    this.levelRingMesh = new THREE.InstancedMesh(this.levelRingGeo, this.levelRingMat, MAX_LEVEL_RINGS);
    this.levelRingMesh.count = 0;
    this.levelRingMesh.frustumCulled = false;
    this.group.add(this.levelRingMesh);

    // Lanternes de quai miniatures (allumées au crépuscule/nuit tuile par tuile)
    this.lanternGeo = new THREE.SphereGeometry(0.025, 7, 5);
    this.lanternMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.lanternMesh = new THREE.InstancedMesh(this.lanternGeo, this.lanternMat, MAX_TILES);
    this.lanternMesh.count = 0;
    this.lanternMesh.frustumCulled = false;
    this.group.add(this.lanternMesh);

    // Petits buissons sauge sur labos, batteries et hubs
    this.gardenGeo = new THREE.SphereGeometry(0.056, 8, 6);
    this.gardenGeo.scale(1.22, 0.65, 1.0);
    this.gardenMat = new THREE.MeshBasicMaterial({ color: 0x67b37c });
    this.gardenMesh = new THREE.InstancedMesh(this.gardenGeo, this.gardenMat, MAX_TILES);
    this.gardenMesh.count = 0;
    this.gardenMesh.frustumCulled = false;
    this.group.add(this.gardenMesh);

    // Pool pré-alloué de halos additifs doux iOS (remplace UnrealBloomPass sur bâtiments clés)
    const glowTex = createDioramaGlowTexture();
    for (let i = 0; i < MAX_GLOW_SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.glowMats.push(mat);
      this.glowSprites.push(sp);
      this.group.add(sp);
    }

    const allSpecs: Record<string, BuildingGeometrySpec> = {
      ...buildEnergyModels(),
      ...buildIndustryModels(),
      ...buildSupportModels(),
    };

    for (const [typeId, spec] of Object.entries(allSpecs)) {
      const baseMat = spec.materialKind === 'grid' ? this.gridMat : this.bodyMat;
      const staticAttrs = createInstancedAttrs(spec.staticGeo);
      const staticMesh = new THREE.InstancedMesh(spec.staticGeo, baseMat, MAX_INSTANCES);
      staticMesh.count = 0;
      staticMesh.frustumCulled = false;
      this.group.add(staticMesh);

      let titaniumMesh: THREE.InstancedMesh | undefined;
      let tiAttrs: ReturnType<typeof createInstancedAttrs> | undefined;
      if (spec.titaniumGeo) {
        tiAttrs = createInstancedAttrs(spec.titaniumGeo);
        titaniumMesh = new THREE.InstancedMesh(spec.titaniumGeo, this.trimMat, MAX_INSTANCES);
        titaniumMesh.count = 0;
        titaniumMesh.frustumCulled = false;
        this.group.add(titaniumMesh);
      }

      // BUG-19 : MeshBasicMaterial pour que setColorAt contrôle directement la vraie luminance émise
      let accentMesh: THREE.InstancedMesh | undefined;
      if (spec.accentGeo) {
        const aMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          toneMapped: true,
        });
        this.materials.push(aMat);
        accentMesh = new THREE.InstancedMesh(spec.accentGeo, aMat, MAX_INSTANCES);
        accentMesh.count = 0;
        accentMesh.frustumCulled = false;
        this.group.add(accentMesh);
      }

      let animMesh: THREE.InstancedMesh | undefined;
      let animAttrs: ReturnType<typeof createInstancedAttrs> | undefined;
      if (spec.animGeo) {
        const isSolar = typeId === 'solar_panel';
        if (isSolar) animAttrs = createInstancedAttrs(spec.animGeo);
        const anMat = isSolar
          ? this.solarMat
          : new THREE.MeshBasicMaterial({
              color: 0xffffff,
              toneMapped: true,
            });
        if (!isSolar) this.materials.push(anMat);
        animMesh = new THREE.InstancedMesh(spec.animGeo, anMat, MAX_INSTANCES);
        animMesh.count = 0;
        animMesh.frustumCulled = false;
        this.group.add(animMesh);
      }

      this.buckets.set(typeId, {
        spec,
        staticMesh,
        titaniumMesh,
        accentMesh,
        animMesh,
        staticNormalAttr: staticAttrs.normalAttr,
        staticTintAttr: staticAttrs.tintAttr,
        staticPowerAttr: staticAttrs.powerAttr,
        staticIntegAttr: staticAttrs.integAttr,
        tiNormalAttr: tiAttrs?.normalAttr,
        tiTintAttr: tiAttrs?.tintAttr,
        tiPowerAttr: tiAttrs?.powerAttr,
        tiIntegAttr: tiAttrs?.integAttr,
        animNormalAttr: animAttrs?.normalAttr,
        animTintAttr: animAttrs?.tintAttr,
        animPowerAttr: animAttrs?.powerAttr,
        animIntegAttr: animAttrs?.integAttr,
        tiles: [],
        levels: [],
        progress: [],
        integrities: [],
        efficiencies: [],
      });
    }
  }

  public getRegisteredTypes(): string[] {
    return Array.from(this.buckets.keys());
  }

  public syncBuildings(buildings: Record<number, BuildingInstance>): void {
    for (const bucket of this.buckets.values()) {
      bucket.tiles.length = 0;
      bucket.levels.length = 0;
      bucket.progress.length = 0;
      bucket.integrities.length = 0;
      bucket.efficiencies.length = 0;
    }

    this.plumeTiles.length = 0;
    this.glowEntries.length = 0;

    for (const b of Object.values(buildings)) {
      const bucket = this.buckets.get(b.typeId);
      if (!bucket || bucket.tiles.length >= MAX_INSTANCES) continue;
      const eff = b.enabled ? b.lastEfficiency : 0;
      bucket.tiles.push(b.tileId);
      bucket.levels.push(b.level);
      bucket.progress.push(b.buildProgress);
      bucket.integrities.push(b.integrity);
      bucket.efficiencies.push(eff);
      if (b.enabled && b.integrity > 0 && PLUME_TYPES.has(b.typeId) && this.plumeTiles.length < 128) {
        this.plumeTiles.push({
          tileId: b.tileId,
          isCool: b.typeId === 'cryo_tower' || b.typeId === 'tokamak_fusion' || b.typeId === 'quantum_factory',
          eff,
        });
      }
      if (GLOW_CONFIG[b.typeId] && b.enabled && b.integrity > 0 && this.glowEntries.length < MAX_GLOW_SPRITES) {
        const lvlScale = 0.94 + (b.level - 1) * 0.16;
        this.glowEntries.push({
          tileId: b.tileId,
          typeId: b.typeId,
          eff,
          lvlHeight: lvlScale * (1 + (b.level - 1) * 0.08),
        });
      }
    }

    for (const bucket of this.buckets.values()) {
      const count = bucket.tiles.length;
      bucket.staticMesh.count = count;
      if (bucket.titaniumMesh) bucket.titaniumMesh.count = count;
      if (bucket.accentMesh) bucket.accentMesh.count = count;
      if (bucket.animMesh) bucket.animMesh.count = count;
    }
    this.plumeMesh.count = this.plumeTiles.length;
    this.staticDirty = true;
    this.plumeAccum = 1;
  }

  public setGridHealth(globalEfficiency: number, inBlackout: boolean): void {
    this.gridEff = globalEfficiency;
    this.inBlackout = inBlackout;
  }

  public update(timeSec: number, sunDir: [number, number, number]): void {
    const dt = Math.max(0, Math.min(0.2, timeSec - this.lastTimeSec));
    this.lastTimeSec = timeSec;
    _sunVec.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.sunUniform.value.copy(_sunVec);
    this.timeUniform.value = timeSec;

    const isBrownout = this.inBlackout || this.gridEff < 0.82;
    const flickerWave = isBrownout
      ? 0.22 + 0.78 * Math.abs(Math.sin(timeSec * (this.inBlackout ? 16 : 10)) * Math.cos(timeSec * 5.3))
      : 1;
    this.colorUpdateAccum += 1;
    const refreshColors = this.staticDirty || isBrownout || this.colorUpdateAccum >= 6;
    if (refreshColors) this.colorUpdateAccum = 0;

    let anyBuildingUp = false;
    for (const bucket of this.buckets.values()) {
      for (let i = 0; i < bucket.tiles.length; i++) {
        if (bucket.progress[i] < 1) {
          anyBuildingUp = true;
          break;
        }
      }
      if (anyBuildingUp) break;
    }
    const rebuildAllStatic = this.staticDirty || anyBuildingUp;

    let aoIdx = 0;
    let plinthIdx = 0;
    let ringIdx = 0;
    let lanternIdx = 0;
    let gardenIdx = 0;

    for (const [typeId, bucket] of this.buckets) {
      const count = bucket.tiles.length;
      if (count === 0) continue;

      const hasAnim = Boolean(bucket.animMesh);
      const catPal = getCategoryPalette(typeId);
      const bodyRgb = _color.setHex(catPal.body);
      const bodyR = bodyRgb.r;
      const bodyG = bodyRgb.g;
      const bodyB = bodyRgb.b;
      const trimRgb = _color.setHex(catPal.trim);
      const trimR = trimRgb.r;
      const trimG = trimRgb.g;
      const trimB = trimRgb.b;

      for (let i = 0; i < count; i++) {
        const tid = bucket.tiles[i];
        const tile = this.tiles[tid];
        if (!tile) continue;

        const bp = Math.max(0.05, Math.min(1, bucket.progress[i]));
        const popY = easeOutBackPop(bp);
        const squashXZ = bp < 1 ? 1 + (1 - bp) * 0.08 * Math.sin(bp * Math.PI * 2.0) : 1;
        const r = this.planetRadius + tile.altitude - 0.012;
        _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
        const lvl = bucket.levels[i];
        const lvlScale = 0.94 + (lvl - 1) * 0.16;
        const lvlHeight = lvlScale * (1 + (lvl - 1) * 0.08);
        const eff = bucket.efficiencies[i];
        const integrity = bucket.integrities[i];
        const pState = this.inBlackout || eff <= 0.001 ? 0.0 : isBrownout ? 0.5 : 1.0;
        const sunDot = _normal.dot(_sunVec);
        const nightFactor = Math.max(0, Math.min(1, (0.18 - sunDot) / 0.34));

        if (rebuildAllStatic) {
          _pos.copy(_normal).multiplyScalar(r);
          _quat.setFromUnitVectors(_up, _normal);
          _scale.set(lvlScale * squashXZ, lvlHeight * popY, lvlScale * squashXZ);
          _mat4.compose(_pos, _quat, _scale);
          bucket.staticMesh.setMatrixAt(i, _mat4);
          if (bucket.titaniumMesh) bucket.titaniumMesh.setMatrixAt(i, _mat4);
          if (bucket.accentMesh) bucket.accentMesh.setMatrixAt(i, _mat4);

          bucket.staticNormalAttr.setXYZ(i, _normal.x, _normal.y, _normal.z);
          bucket.staticTintAttr.setXYZ(i, bodyR, bodyG, bodyB);
          if (bucket.tiNormalAttr && bucket.tiTintAttr) {
            bucket.tiNormalAttr.setXYZ(i, _normal.x, _normal.y, _normal.z);
            bucket.tiTintAttr.setXYZ(i, trimR, trimG, trimB);
          }
          if (bucket.animNormalAttr && bucket.animTintAttr) {
            bucket.animNormalAttr.setXYZ(i, _normal.x, _normal.y, _normal.z);
            bucket.animTintAttr.setXYZ(i, 1, 1, 1);
          }

          if (plinthIdx < MAX_TILES) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude - 0.006);
            _scale.set(lvlScale * (0.86 + bp * 0.14), 1, lvlScale * (0.86 + bp * 0.14));
            _mat4.compose(_pos, _quat, _scale);
            this.foundationMesh.setMatrixAt(plinthIdx, _mat4);
            this.plinthNormalAttr.setXYZ(plinthIdx, _normal.x, _normal.y, _normal.z);
            getBlendedFoundationColor(tile.biome, _color);
            this.plinthColorAttr.setXYZ(plinthIdx, _color.r, _color.g, _color.b);
            plinthIdx++;
          }

          if (GARDEN_TYPES.has(typeId) && gardenIdx < MAX_TILES) {
            if (Math.abs(_normal.y) < 0.9) _refAxis.set(0, 1, 0);
            else _refAxis.set(1, 0, 0);
            _east.crossVectors(_refAxis, _normal).normalize();
            _north.crossVectors(_east, _normal).normalize();
            _pos
              .copy(_normal)
              .multiplyScalar(this.planetRadius + tile.altitude + 0.052)
              .addScaledVector(_east, -0.26 * lvlScale)
              .addScaledVector(_north, 0.24 * lvlScale);
            _scale.set(lvlScale * 0.92, lvlScale * 0.92, lvlScale * 0.92);
            _mat4.compose(_pos, _quat, _scale);
            this.gardenMesh.setMatrixAt(gardenIdx++, _mat4);
          }

          if (lvl >= 2 && ringIdx < MAX_LEVEL_RINGS) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.075);
            _scale.set(lvlScale * 0.94, 1, lvlScale * 0.94);
            _mat4.compose(_pos, _quat, _scale);
            this.levelRingMesh.setMatrixAt(ringIdx, _mat4);
            _color.setHex(lvl >= 3 ? 0x6ce0ff : 0xf4be6b);
            this.levelRingMesh.setColorAt(ringIdx, _color);
            ringIdx++;
          }
          if (lvl >= 3 && ringIdx < MAX_LEVEL_RINGS) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.21);
            _scale.set(lvlScale * 0.72, 1, lvlScale * 0.72);
            _mat4.compose(_pos, _quat, _scale);
            this.levelRingMesh.setMatrixAt(ringIdx, _mat4);
            _color.setHex(0x67d8a8);
            this.levelRingMesh.setColorAt(ringIdx, _color);
            ringIdx++;
          }
        }

        // Ombre de contact directionnelle (-sunTangent * 0.045, adoucie au terminateur)
        if (refreshColors && aoIdx < MAX_TILES) {
          _sunTangent.copy(_sunVec).addScaledVector(_normal, -sunDot);
          const tLen = _sunTangent.length();
          if (tLen > 0.001) _sunTangent.multiplyScalar(1 / tLen);
          const shadowShift = 0.045 * Math.max(0.15, Math.min(1, 0.55 + sunDot * 0.65));
          _pos
            .copy(_normal)
            .multiplyScalar(this.planetRadius + tile.altitude + 0.006)
            .addScaledVector(_sunTangent, -shadowShift);
          _quat.setFromUnitVectors(_up, _normal);
          _scale.set(lvlScale * (0.82 + bp * 0.18), 1, lvlScale * (0.82 + bp * 0.18));
          _mat4.compose(_pos, _quat, _scale);
          this.aoMesh.setMatrixAt(aoIdx++, _mat4);
        }

        // Lanterne de quai nocturne progressive par tuile
        if (refreshColors && lanternIdx < MAX_TILES) {
          if (Math.abs(_normal.y) < 0.9) _refAxis.set(0, 1, 0);
          else _refAxis.set(1, 0, 0);
          _east.crossVectors(_refAxis, _normal).normalize();
          _north.crossVectors(_east, _normal).normalize();
          _pos
            .copy(_normal)
            .multiplyScalar(this.planetRadius + tile.altitude + 0.092)
            .addScaledVector(_east, 0.30 * lvlScale)
            .addScaledVector(_north, -0.22 * lvlScale);
          _quat.setFromUnitVectors(_up, _normal);
          const lit = !this.inBlackout && eff > 0.05 && nightFactor > 0.08;
          const ls = lit ? 0.85 + nightFactor * 0.45 : 0.001;
          _scale.set(ls, ls, ls);
          _mat4.compose(_pos, _quat, _scale);
          this.lanternMesh.setMatrixAt(lanternIdx, _mat4);
          _color.setRGB(1.0, 0.84, 0.50).multiplyScalar(0.65 + nightFactor * 0.55);
          this.lanternMesh.setColorAt(lanternIdx, _color);
          lanternIdx++;
        }

        if (refreshColors) {
          bucket.staticPowerAttr.setX(i, pState);
          bucket.staticIntegAttr.setX(i, integrity / 100);
          if (bucket.tiPowerAttr && bucket.tiIntegAttr) {
            bucket.tiPowerAttr.setX(i, pState);
            bucket.tiIntegAttr.setX(i, integrity / 100);
          }
        }

        if (bucket.accentMesh && refreshColors) {
          if (this.inBlackout || eff <= 0.001) {
            _color.setHex(0x523438).multiplyScalar(0.42 + 0.38 * flickerWave);
          } else if (isBrownout) {
            _color.setHex(0xf4be6b).multiplyScalar((0.50 + nightFactor * 0.45) * flickerWave);
          } else if (integrity < 45) {
            _color.setHex(0xf26b6b).multiplyScalar(0.68 + 0.36 * Math.abs(Math.sin(timeSec * 7.5 + tid)));
          } else {
            const glowBoost = (0.68 + nightFactor * 0.42) * (0.48 + eff * 0.56);
            _color.setHex(bucket.spec.accentColor).multiplyScalar(Math.min(1.18, glowBoost));
          }
          bucket.accentMesh.setColorAt(i, _color);
        }

        if (hasAnim && bucket.animMesh) {
          _pos.copy(_normal).multiplyScalar(r);
          _quat.setFromUnitVectors(_up, _normal);
          _scale.set(lvlScale, lvlHeight * bp, lvlScale);
          const at = bucket.spec.animType;

          if (at === 'spinY') {
            _spinQuat.setFromAxisAngle(_up, timeSec * (0.85 + eff * 1.1) + tid);
            _quat.multiply(_spinQuat);
            _mat4.compose(_pos, _quat, _scale);
          } else if (at === 'spinDrum') {
            _tmpMatA.compose(_pos, _quat, _scale);
            _spinQuat.setFromAxisAngle(_zAxis, -timeSec * (1.1 + eff * 2.0) - tid);
            _tmpMatB.makeRotationFromQuaternion(_spinQuat);
            _mat4.copy(_tmpMatA).multiply(_drumPivot).multiply(_tmpMatB).multiply(_drumNegPivot);
          } else if (at === 'pulse') {
            const p = 1 + 0.07 * Math.sin(timeSec * 3.1 + tid);
            _scale.set(lvlScale * p, lvlHeight * bp, lvlScale * p);
            _mat4.compose(_pos, _quat, _scale);
          } else if (at === 'bobY') {
            const bob = 0.032 * Math.sin(timeSec * 4.2 + tid);
            _pos.addScaledVector(_normal, bob);
            _mat4.compose(_pos, _quat, _scale);
          } else if (at === 'elevator') {
            const cycle = (timeSec * 0.22 + tid * 0.1) % 2;
            const elevY = (cycle <= 1 ? cycle * 7.2 : (2 - cycle) * 7.2) * lvlHeight;
            _pos.addScaledVector(_normal, elevY);
            _mat4.compose(_pos, _quat, _scale);
          } else if (at === 'tiltSun') {
            if (Math.abs(_normal.y) < 0.9) _refAxis.set(0, 1, 0);
            else _refAxis.set(1, 0, 0);
            _east.crossVectors(_refAxis, _normal).normalize();
            _north.crossVectors(_east, _normal).normalize();
            _basisMat.makeBasis(_east, _normal, _north);
            _quat.setFromRotationMatrix(_basisMat);
            _sunTangent.copy(_sunVec).addScaledVector(_normal, -sunDot);
            if (_sunTangent.lengthSq() > 1e-4) {
              const yaw = Math.atan2(_sunTangent.dot(_east), _sunTangent.dot(_north));
              _spinQuat.setFromAxisAngle(_up, yaw);
              _quat.multiply(_spinQuat);
            }
            _mat4.compose(_pos, _quat, _scale);
          } else {
            _mat4.compose(_pos, _quat, _scale);
          }

          bucket.animMesh.setMatrixAt(i, _mat4);
          if (typeId !== 'solar_panel' && refreshColors) {
            if (this.inBlackout || eff <= 0.001) {
              _color.setHex(0x4c2e32).multiplyScalar(0.38 + 0.34 * flickerWave);
            } else if (isBrownout) {
              _color.setHex(0xf4be6b).multiplyScalar((0.48 + nightFactor * 0.42) * flickerWave);
            } else if (integrity < 45) {
              _color.setHex(0xf26b6b).multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(timeSec * 7.5 + tid)));
            } else {
              const glowBoost = (0.72 + nightFactor * 0.38) * (0.48 + eff * 0.56);
              _color.setHex(bucket.spec.accentColor).multiplyScalar(Math.min(1.18, glowBoost));
            }
            bucket.animMesh.setColorAt(i, _color);
          }
        }
      }

      if (rebuildAllStatic) {
        bucket.staticMesh.instanceMatrix.needsUpdate = true;
        bucket.staticNormalAttr.needsUpdate = true;
        bucket.staticTintAttr.needsUpdate = true;
        if (bucket.titaniumMesh && bucket.tiNormalAttr && bucket.tiTintAttr) {
          bucket.titaniumMesh.instanceMatrix.needsUpdate = true;
          bucket.tiNormalAttr.needsUpdate = true;
          bucket.tiTintAttr.needsUpdate = true;
        }
        if (bucket.accentMesh) bucket.accentMesh.instanceMatrix.needsUpdate = true;
        if (bucket.animNormalAttr && bucket.animTintAttr) {
          bucket.animNormalAttr.needsUpdate = true;
          bucket.animTintAttr.needsUpdate = true;
        }
      }
      if (refreshColors) {
        bucket.staticPowerAttr.needsUpdate = true;
        bucket.staticIntegAttr.needsUpdate = true;
        if (bucket.tiPowerAttr && bucket.tiIntegAttr) {
          bucket.tiPowerAttr.needsUpdate = true;
          bucket.tiIntegAttr.needsUpdate = true;
        }
      }
      if (bucket.accentMesh && refreshColors && bucket.accentMesh.instanceColor) {
        bucket.accentMesh.instanceColor.needsUpdate = true;
      }
      if (bucket.animMesh) {
        bucket.animMesh.instanceMatrix.needsUpdate = true;
        if (refreshColors && bucket.animMesh.instanceColor) bucket.animMesh.instanceColor.needsUpdate = true;
      }
    }

    if (rebuildAllStatic) {
      this.foundationMesh.count = plinthIdx;
      this.foundationMesh.instanceMatrix.needsUpdate = true;
      this.plinthNormalAttr.needsUpdate = true;
      this.plinthColorAttr.needsUpdate = true;
      this.gardenMesh.count = gardenIdx;
      this.gardenMesh.instanceMatrix.needsUpdate = true;
      this.levelRingMesh.count = ringIdx;
      this.levelRingMesh.instanceMatrix.needsUpdate = true;
      if (this.levelRingMesh.instanceColor) this.levelRingMesh.instanceColor.needsUpdate = true;
      this.staticDirty = false;
    }
    if (refreshColors) {
      this.aoMesh.count = aoIdx;
      this.aoMesh.instanceMatrix.needsUpdate = true;
      this.lanternMesh.count = lanternIdx;
      this.lanternMesh.instanceMatrix.needsUpdate = true;
      if (this.lanternMesh.instanceColor) this.lanternMesh.instanceColor.needsUpdate = true;
    }

    // Halos additifs doux iOS (sans allocation)
    for (let i = 0; i < MAX_GLOW_SPRITES; i++) {
      const sp = this.glowSprites[i];
      if (i >= this.glowEntries.length || this.inBlackout) {
        sp.visible = false;
        continue;
      }
      const entry = this.glowEntries[i];
      const cfg = GLOW_CONFIG[entry.typeId];
      const tile = this.tiles[entry.tileId];
      if (!cfg || !tile || entry.eff <= 0.05) {
        sp.visible = false;
        continue;
      }
      _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
      _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + cfg.height * entry.lvlHeight);
      sp.position.copy(_pos);
      const pulse = 0.88 + 0.14 * Math.sin(timeSec * 2.4 + entry.tileId);
      sp.scale.set(cfg.scale * pulse, cfg.scale * pulse, 1);
      const mat = this.glowMats[i];
      mat.color.setHex(isBrownout ? 0xf4be6b : cfg.hex);
      mat.opacity = cfg.opacity * Math.min(1, entry.eff) * flickerWave;
      sp.visible = true;
    }

    // Panaches ronds cotonneux ~15 Hz
    this.plumeAccum += dt;
    if (this.plumeAccum >= 0.066) {
      this.plumeAccum = 0;
      for (let i = 0; i < this.plumeTiles.length; i++) {
        const pt = this.plumeTiles[i];
        const tile = this.tiles[pt.tileId];
        if (!tile) continue;
        if (this.inBlackout || pt.eff <= 0.05) {
          _scale.set(0, 0, 0);
          _pos.set(0, 0, 0);
          _quat.identity();
        } else {
          const phase = (timeSec * 0.42 + pt.tileId * 0.37) % 1;
          _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
          _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.56 + phase * 0.34);
          _quat.setFromUnitVectors(_up, _normal);
          const sz = (0.55 + Math.sin(phase * Math.PI) * 0.85) * (1 - phase * 0.25);
          _scale.set(sz, sz, sz);
        }
        _mat4.compose(_pos, _quat, _scale);
        this.plumeMesh.setMatrixAt(i, _mat4);
        _color.setHex(pt.isCool ? 0xdff4ff : 0xffe8d6);
        this.plumeMesh.setColorAt(i, _color);
      }
      this.plumeMesh.instanceMatrix.needsUpdate = true;
      if (this.plumeMesh.instanceColor) this.plumeMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const bucket of this.buckets.values()) {
      bucket.spec.staticGeo.dispose();
      bucket.spec.titaniumGeo?.dispose();
      bucket.spec.accentGeo?.dispose();
      bucket.spec.animGeo?.dispose();
      bucket.staticMesh.dispose();
      bucket.titaniumMesh?.dispose();
      bucket.accentMesh?.dispose();
      bucket.animMesh?.dispose();
    }
    this.foundationGeo.dispose();
    this.foundationMesh.dispose();
    this.aoGeo.dispose();
    this.aoTex.dispose();
    this.aoMat.dispose();
    this.aoMesh.dispose();
    this.plumeGeo.dispose();
    this.plumeMat.dispose();
    this.plumeMesh.dispose();
    this.levelRingGeo.dispose();
    this.levelRingMat.dispose();
    this.levelRingMesh.dispose();
    this.lanternGeo.dispose();
    this.lanternMat.dispose();
    this.lanternMesh.dispose();
    this.gardenGeo.dispose();
    this.gardenMat.dispose();
    this.gardenMesh.dispose();
    for (const m of this.glowMats) m.dispose();
    this.glowMats.length = 0;
    this.glowSprites.length = 0;
    for (const m of this.materials) m.dispose();
  }
}
