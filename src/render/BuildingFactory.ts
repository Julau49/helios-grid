import * as THREE from 'three';
import type { BuildingInstance, TileData } from '../engine/types';
import { getProceduralTextures } from './ProceduralTextures';
import { buildEnergyModels, type BuildingGeometrySpec } from './buildings/EnergyModels';
import { buildIndustryModels } from './buildings/IndustryModels';
import { buildSupportModels } from './buildings/SupportModels';

const MAX_INSTANCES = 180;
const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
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
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const PLUME_TYPES = new Set(['geothermal_plant', 'alloy_foundry', 'cryo_tower', 'tokamak_fusion', 'quantum_factory']);

interface BuildingBucket {
  spec: BuildingGeometrySpec;
  staticMesh: THREE.InstancedMesh;
  titaniumMesh?: THREE.InstancedMesh;
  accentMesh?: THREE.InstancedMesh;
  animMesh?: THREE.InstancedMesh;
  tiles: number[];
  levels: number[];
  progress: number[];
  integrities: number[];
  efficiencies: number[];
}

/**
 * Fabrique et rendu instancié multi-matériaux des 22 bâtiments 3D :
 * Acier brutaliste sombre + Titane aérospatial clair + Grilles nocturnes + Silicium + Accents HDR.
 */
export class BuildingFactory {
  public group: THREE.Group;
  private buckets = new Map<string, BuildingBucket>();
  private planetRadius: number;
  private tiles: TileData[];
  private materials: THREE.Material[] = [];
  private aoMesh: THREE.InstancedMesh;
  private aoGeo: THREE.PlaneGeometry;
  private aoTex: THREE.CanvasTexture;
  private aoMat: THREE.MeshBasicMaterial;
  private plumeMesh: THREE.InstancedMesh;
  private plumeGeo: THREE.ConeGeometry;
  private plumeMat: THREE.MeshBasicMaterial;
  private plumeTiles: Array<{ tileId: number; isCool: boolean }> = [];
  private levelRingMesh: THREE.InstancedMesh;
  private levelRingGeo: THREE.TorusGeometry;
  private levelRingMat: THREE.MeshBasicMaterial;
  private gridEff = 1;
  private inBlackout = false;
  private staticDirty = true;
  private colorUpdateAccum = 0;

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    const atlas = getProceduralTextures();

    const steelMat = new THREE.MeshStandardMaterial({
      map: atlas.steel.albedo,
      normalMap: atlas.steel.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: atlas.steel.roughness,
      metalnessMap: atlas.steel.metalness,
      metalness: 0.84,
      roughness: 0.44,
      envMapIntensity: 1.45,
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      map: atlas.titanium.albedo,
      normalMap: atlas.titanium.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: atlas.titanium.roughness,
      metalness: 0.62,
      roughness: 0.34,
      envMapIntensity: 1.55,
    });

    const gridMat = new THREE.MeshStandardMaterial({
      map: atlas.industrialGrid.albedo,
      normalMap: atlas.industrialGrid.normal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: atlas.industrialGrid.roughness,
      emissiveMap: atlas.industrialGrid.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.95,
      metalness: 0.72,
      roughness: 0.48,
      envMapIntensity: 1.35,
    });

    const solarMat = new THREE.MeshStandardMaterial({
      map: atlas.solar.albedo,
      normalMap: atlas.solar.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: atlas.solar.roughness,
      metalness: 0.55,
      roughness: 0.16,
      envMapIntensity: 1.85,
    });

    this.materials.push(steelMat, titaniumMat, gridMat, solarMat);

    // Ombres de contact AO sous chaque bâtiment (ancrage physique immédiat sur le sol)
    this.aoGeo = new THREE.PlaneGeometry(1.12, 1.12);
    this.aoGeo.rotateX(-Math.PI * 0.5);
    this.aoTex = createContactShadowTexture();
    this.aoMat = new THREE.MeshBasicMaterial({
      map: this.aoTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    this.aoMesh = new THREE.InstancedMesh(this.aoGeo, this.aoMat, 362);
    this.aoMesh.count = 0;
    this.aoMesh.frustumCulled = false;
    this.group.add(this.aoMesh);

    // Panaches discrets de vapeur / énergie (Fonderies, Géothermie, Tours Cryo, Tokamak, Quantique)
    this.plumeGeo = new THREE.ConeGeometry(0.14, 0.72, 8, 1, true);
    this.plumeGeo.translate(0, 0.36, 0);
    this.plumeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.plumeMesh = new THREE.InstancedMesh(this.plumeGeo, this.plumeMat, 128);
    this.plumeMesh.count = 0;
    this.plumeMesh.frustumCulled = false;
    this.group.add(this.plumeMesh);

    // Colliers hexagonaux lumineux rendant visibles les améliorations Niveau 2 & Niveau 3
    this.levelRingGeo = new THREE.TorusGeometry(0.45, 0.017, 6, 6);
    this.levelRingGeo.rotateX(Math.PI * 0.5);
    this.levelRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.levelRingMesh = new THREE.InstancedMesh(this.levelRingGeo, this.levelRingMat, 362);
    this.levelRingMesh.count = 0;
    this.levelRingMesh.frustumCulled = false;
    this.group.add(this.levelRingMesh);

    const allSpecs: Record<string, BuildingGeometrySpec> = {
      ...buildEnergyModels(),
      ...buildIndustryModels(),
      ...buildSupportModels(),
    };

    for (const [typeId, spec] of Object.entries(allSpecs)) {
      const baseMat = spec.materialKind === 'solar' ? solarMat : spec.materialKind === 'grid' ? gridMat : steelMat;
      const staticMesh = new THREE.InstancedMesh(spec.staticGeo, baseMat, MAX_INSTANCES);
      staticMesh.count = 0;
      staticMesh.frustumCulled = false;
      this.group.add(staticMesh);

      let titaniumMesh: THREE.InstancedMesh | undefined;
      if (spec.titaniumGeo) {
        titaniumMesh = new THREE.InstancedMesh(spec.titaniumGeo, titaniumMat, MAX_INSTANCES);
        titaniumMesh.count = 0;
        titaniumMesh.frustumCulled = false;
        this.group.add(titaniumMesh);
      }

      let accentMesh: THREE.InstancedMesh | undefined;
      if (spec.accentGeo) {
        const aMat = new THREE.MeshStandardMaterial({
          color: spec.accentColor,
          emissive: new THREE.Color(spec.accentColor),
          emissiveIntensity: Math.min(1.65, spec.emissiveIntensity * 0.68),
          roughness: 0.28,
          metalness: 0.25,
        });
        this.materials.push(aMat);
        accentMesh = new THREE.InstancedMesh(spec.accentGeo, aMat, MAX_INSTANCES);
        accentMesh.count = 0;
        accentMesh.frustumCulled = false;
        this.group.add(accentMesh);
      }

      let animMesh: THREE.InstancedMesh | undefined;
      if (spec.animGeo) {
        const isSolar = typeId === 'solar_panel';
        const anMat = isSolar
          ? solarMat
          : new THREE.MeshStandardMaterial({
              color: spec.accentColor,
              emissive: new THREE.Color(spec.accentColor),
              emissiveIntensity: Math.min(1.8, spec.emissiveIntensity * 0.72),
              roughness: 0.24,
              metalness: 0.35,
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
    for (const b of Object.values(buildings)) {
      const bucket = this.buckets.get(b.typeId);
      if (!bucket || bucket.tiles.length >= MAX_INSTANCES) continue;
      bucket.tiles.push(b.tileId);
      bucket.levels.push(b.level);
      bucket.progress.push(b.buildProgress);
      bucket.integrities.push(b.integrity);
      bucket.efficiencies.push(b.enabled ? b.lastEfficiency : 0);
      if (b.enabled && b.integrity > 0 && PLUME_TYPES.has(b.typeId) && this.plumeTiles.length < 128) {
        this.plumeTiles.push({
          tileId: b.tileId,
          isCool: b.typeId === 'cryo_tower' || b.typeId === 'tokamak_fusion' || b.typeId === 'quantum_factory',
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
  }

  public setGridHealth(globalEfficiency: number, inBlackout: boolean): void {
    this.gridEff = globalEfficiency;
    this.inBlackout = inBlackout;
  }

  public update(timeSec: number, sunDir: [number, number, number]): void {
    _sunVec.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    let aoIdx = 0;
    let ringIdx = 0;
    let anyBuildingUp = false;
    const isBrownout = this.inBlackout || this.gridEff < 0.82;
    const flickerWave = isBrownout
      ? 0.25 + 0.75 * Math.abs(Math.sin(timeSec * (this.inBlackout ? 18 : 11)) * Math.cos(timeSec * 5.7))
      : 1;
    this.colorUpdateAccum += 1;
    const refreshColors = this.staticDirty || isBrownout || this.colorUpdateAccum >= 6; // ~10 Hz nominal, live si brownout
    if (refreshColors) this.colorUpdateAccum = 0;

    for (const [typeId, bucket] of this.buckets) {
      const count = bucket.tiles.length;
      if (count === 0) continue;

      const hasAnim = Boolean(bucket.animMesh);
      let bucketStaticChanged = this.staticDirty;

      for (let i = 0; i < count; i++) {
        const tid = bucket.tiles[i];
        const tile = this.tiles[tid];
        if (!tile) continue;

        const bp = Math.max(0.05, Math.min(1, bucket.progress[i]));
        if (bp < 1) {
          anyBuildingUp = true;
          bucketStaticChanged = true;
        }

        const r = this.planetRadius + tile.altitude - 0.018;
        _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
        const lvl = bucket.levels[i];
        const lvlScale = 0.94 + (lvl - 1) * 0.16;
        const lvlHeight = lvlScale * (1 + (lvl - 1) * 0.08);

        if (bucketStaticChanged) {
          _pos.copy(_normal).multiplyScalar(r);
          _quat.setFromUnitVectors(_up, _normal);
          _scale.set(lvlScale, lvlHeight * bp, lvlScale);
          _mat4.compose(_pos, _quat, _scale);
          bucket.staticMesh.setMatrixAt(i, _mat4);
          if (bucket.titaniumMesh) bucket.titaniumMesh.setMatrixAt(i, _mat4);
          if (bucket.accentMesh) bucket.accentMesh.setMatrixAt(i, _mat4);

          if (aoIdx < 362) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.008);
            _scale.set(lvlScale * (0.8 + bp * 0.2), 1, lvlScale * (0.8 + bp * 0.2));
            _mat4.compose(_pos, _quat, _scale);
            this.aoMesh.setMatrixAt(aoIdx++, _mat4);
          }

          // Anneau de grade lumineux visible pour les structures NV.2 et NV.3
          if (lvl >= 2 && ringIdx < 362) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.09);
            _scale.set(lvlScale * 0.95, 1, lvlScale * 0.95);
            _mat4.compose(_pos, _quat, _scale);
            this.levelRingMesh.setMatrixAt(ringIdx, _mat4);
            _color.setHex(lvl >= 3 ? 0x2ce6ff : 0xf2a65a);
            this.levelRingMesh.setColorAt(ringIdx, _color);
            ringIdx++;
          }
          if (lvl >= 3 && ringIdx < 362) {
            _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.24);
            _scale.set(lvlScale * 0.72, 1, lvlScale * 0.72);
            _mat4.compose(_pos, _quat, _scale);
            this.levelRingMesh.setMatrixAt(ringIdx, _mat4);
            _color.setHex(0x34d399);
            this.levelRingMesh.setColorAt(ringIdx, _color);
            ringIdx++;
          }
        }

        const sunDot = _normal.dot(_sunVec);
        const nightFactor = Math.max(0, Math.min(1, (0.16 - sunDot) / 0.34));
        const eff = bucket.efficiencies[i];

        if (bucket.accentMesh && refreshColors) {
          const integrity = bucket.integrities[i];
          const glowBoost = (0.42 + nightFactor * 0.95) * (0.28 + eff * 0.78) * flickerWave;
          if (eff <= 0.001 || this.inBlackout) {
            _color.setHex(0xff3b30).multiplyScalar(0.25 + 0.35 * flickerWave);
          } else if (isBrownout) {
            _color.setHex(0xf2a65a).multiplyScalar(glowBoost * 1.1);
          } else if (integrity < 45) {
            _color.setHex(0xff1e42).multiplyScalar(0.85 + 0.35 * Math.sin(timeSec * 8.5 + tid));
          } else {
            _color.setHex(bucket.spec.accentColor).multiplyScalar(glowBoost);
          }
          bucket.accentMesh.setColorAt(i, _color);
        }

        if (hasAnim && bucket.animMesh) {
          _pos.copy(_normal).multiplyScalar(r);
          _quat.setFromUnitVectors(_up, _normal);
          _scale.set(lvlScale, lvlScale * bp, lvlScale);
          const at = bucket.spec.animType;
          if (at === 'spinY') {
            _spinQuat.setFromAxisAngle(_up, timeSec * (0.9 + eff * 1.15) + tid);
            _quat.multiply(_spinQuat);
          } else if (at === 'pulse') {
            const p = 1 + 0.08 * Math.sin(timeSec * 3.4 + tid);
            _scale.set(lvlScale * p, lvlScale * bp, lvlScale * p);
          } else if (at === 'bobY') {
            const bob = 0.036 * Math.sin(timeSec * 4.8 + tid);
            _pos.addScaledVector(_normal, bob);
          } else if (at === 'elevator') {
            const cycle = (timeSec * 0.22 + tid * 0.1) % 2;
            const elevY = cycle <= 1 ? cycle * 7.2 : (2 - cycle) * 7.2;
            _pos.addScaledVector(_normal, elevY);
          } else if (at === 'tiltSun') {
            _refAxis.set(Math.abs(_normal.y) < 0.9 ? 0 : 1, Math.abs(_normal.y) < 0.9 ? 1 : 0, 0);
            _east.crossVectors(_refAxis, _normal).normalize();
            _north.crossVectors(_normal, _east).normalize();
            _sunTangent.copy(_sunVec).addScaledVector(_normal, -sunDot);
            if (_sunTangent.lengthSq() > 1e-4) {
              const yaw = Math.atan2(_sunTangent.dot(_east), _sunTangent.dot(_north));
              _spinQuat.setFromAxisAngle(_up, yaw);
              _quat.multiply(_spinQuat);
            }
          }
          _mat4.compose(_pos, _quat, _scale);
          bucket.animMesh.setMatrixAt(i, _mat4);
          if (typeId !== 'solar_panel' && refreshColors) {
            const glowBoost = (0.48 + nightFactor * 1.05) * (0.42 + eff * 0.75);
            _color.setHex(bucket.spec.accentColor).multiplyScalar(glowBoost);
            bucket.animMesh.setColorAt(i, _color);
          }
        }
      }

      if (bucketStaticChanged) {
        bucket.staticMesh.instanceMatrix.needsUpdate = true;
        if (bucket.titaniumMesh) bucket.titaniumMesh.instanceMatrix.needsUpdate = true;
        if (bucket.accentMesh) bucket.accentMesh.instanceMatrix.needsUpdate = true;
      }
      if (bucket.accentMesh && refreshColors && bucket.accentMesh.instanceColor) {
        bucket.accentMesh.instanceColor.needsUpdate = true;
      }
      if (bucket.animMesh) {
        bucket.animMesh.instanceMatrix.needsUpdate = true;
        if (refreshColors && bucket.animMesh.instanceColor) bucket.animMesh.instanceColor.needsUpdate = true;
      }
    }

    if (this.staticDirty || anyBuildingUp) {
      this.aoMesh.count = aoIdx;
      this.aoMesh.instanceMatrix.needsUpdate = true;
      this.levelRingMesh.count = ringIdx;
      this.levelRingMesh.instanceMatrix.needsUpdate = true;
      if (this.levelRingMesh.instanceColor) this.levelRingMesh.instanceColor.needsUpdate = true;
      this.staticDirty = anyBuildingUp;
    }

    // Mise à jour des panaches thermiques / halos plasma
    for (let i = 0; i < this.plumeTiles.length; i++) {
      const pt = this.plumeTiles[i];
      const tile = this.tiles[pt.tileId];
      if (!tile) continue;
      _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
      _pos.copy(_normal).multiplyScalar(this.planetRadius + tile.altitude + 0.56);
      _quat.setFromUnitVectors(_up, _normal);
      const pulse = 0.85 + 0.28 * Math.sin(timeSec * 3.1 + pt.tileId * 1.7);
      _scale.set(pulse, 0.9 + 0.35 * Math.sin(timeSec * 2.4 + pt.tileId), pulse);
      _mat4.compose(_pos, _quat, _scale);
      this.plumeMesh.setMatrixAt(i, _mat4);
      _color.setHex(pt.isCool ? 0x38bdf8 : 0xff7b29).multiplyScalar(0.8);
      this.plumeMesh.setColorAt(i, _color);
    }
    this.plumeMesh.instanceMatrix.needsUpdate = true;
    if (this.plumeMesh.instanceColor) this.plumeMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    for (const bucket of this.buckets.values()) {
      bucket.spec.staticGeo.dispose();
      bucket.spec.titaniumGeo?.dispose();
      bucket.spec.accentGeo?.dispose();
      bucket.spec.animGeo?.dispose();
    }
    this.aoGeo.dispose();
    this.aoTex.dispose();
    this.aoMat.dispose();
    this.plumeGeo.dispose();
    this.plumeMat.dispose();
    this.levelRingGeo.dispose();
    this.levelRingMat.dispose();
    for (const m of this.materials) m.dispose();
  }
}
