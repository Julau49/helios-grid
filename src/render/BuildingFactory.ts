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

interface BuildingBucket {
  spec: BuildingGeometrySpec;
  staticMesh: THREE.InstancedMesh;
  accentMesh?: THREE.InstancedMesh;
  animMesh?: THREE.InstancedMesh;
  tiles: number[];
  levels: number[];
  progress: number[];
  integrities: number[];
  efficiencies: number[];
}

/**
 * Fabrique et rendu instancié des 22 bâtiments 3D détaillés.
 * <= 25 draw calls statiques pour toute la planète, alignement sphérique exact, zéro allocation en frame.
 */
export class BuildingFactory {
  public group: THREE.Group;
  private buckets = new Map<string, BuildingBucket>();
  private planetRadius: number;
  private tiles: TileData[];
  private materials: THREE.Material[] = [];

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    const atlas = getProceduralTextures();
    const steelMat = new THREE.MeshStandardMaterial({
      map: atlas.steel.albedo,
      normalMap: atlas.steel.normal,
      roughnessMap: atlas.steel.roughness,
      metalness: 0.72,
      roughness: 0.48,
    });
    const gridMat = new THREE.MeshStandardMaterial({
      map: atlas.industrialGrid.albedo,
      normalMap: atlas.industrialGrid.normal,
      roughnessMap: atlas.industrialGrid.roughness,
      emissiveMap: atlas.industrialGrid.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.55,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      map: atlas.solar.albedo,
      normalMap: atlas.solar.normal,
      roughnessMap: atlas.solar.roughness,
      metalness: 0.45,
      roughness: 0.22,
    });
    this.materials.push(steelMat, gridMat, solarMat);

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

      let accentMesh: THREE.InstancedMesh | undefined;
      if (spec.accentGeo) {
        const aMat = new THREE.MeshStandardMaterial({
          color: spec.accentColor,
          emissive: new THREE.Color(spec.accentColor),
          emissiveIntensity: spec.emissiveIntensity,
          roughness: 0.28,
          metalness: 0.35,
          toneMapped: false,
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
              emissiveIntensity: spec.emissiveIntensity,
              roughness: 0.25,
              metalness: 0.5,
              toneMapped: false,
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

    for (const b of Object.values(buildings)) {
      const bucket = this.buckets.get(b.typeId);
      if (!bucket || bucket.tiles.length >= MAX_INSTANCES) continue;
      bucket.tiles.push(b.tileId);
      bucket.levels.push(b.level);
      bucket.progress.push(b.buildProgress);
      bucket.integrities.push(b.integrity);
      bucket.efficiencies.push(b.enabled ? b.lastEfficiency : 0);
    }

    for (const bucket of this.buckets.values()) {
      const count = bucket.tiles.length;
      bucket.staticMesh.count = count;
      if (bucket.accentMesh) bucket.accentMesh.count = count;
      if (bucket.animMesh) bucket.animMesh.count = count;
    }
  }

  public update(timeSec: number, sunDir: [number, number, number]): void {
    _sunVec.set(sunDir[0], sunDir[1], sunDir[2]).normalize();

    for (const [typeId, bucket] of this.buckets) {
      const count = bucket.tiles.length;
      if (count === 0) continue;

      for (let i = 0; i < count; i++) {
        const tid = bucket.tiles[i];
        const tile = this.tiles[tid];
        if (!tile) continue;

        const r = this.planetRadius + tile.altitude - 0.015;
        _normal.set(tile.normal[0], tile.normal[1], tile.normal[2]).normalize();
        _pos.copy(_normal).multiplyScalar(r);
        _quat.setFromUnitVectors(_up, _normal);

        const lvlScale = 0.92 + (bucket.levels[i] - 1) * 0.14;
        const bp = Math.max(0.05, Math.min(1, bucket.progress[i]));
        // Montée progressive du bâtiment à la construction
        _scale.set(lvlScale, lvlScale * bp, lvlScale);
        _mat4.compose(_pos, _quat, _scale);
        bucket.staticMesh.setMatrixAt(i, _mat4);

        const integrity = bucket.integrities[i];
        const sunDot = _normal.dot(_sunVec);
        const nightFactor = Math.max(0, Math.min(1, (0.15 - sunDot) / 0.3));
        const eff = bucket.efficiencies[i];

        if (bucket.accentMesh) {
          bucket.accentMesh.setMatrixAt(i, _mat4);
          const glowBoost = (0.35 + nightFactor * 0.85) * (0.35 + eff * 0.65);
          if (integrity < 45) {
            _color.setHex(0xff1e42).multiplyScalar(0.75 + 0.25 * Math.sin(timeSec * 8 + tid));
          } else {
            _color.setHex(bucket.spec.accentColor).multiplyScalar(glowBoost);
          }
          bucket.accentMesh.setColorAt(i, _color);
        }

        if (bucket.animMesh) {
          const at = bucket.spec.animType;
          if (at === 'spinY') {
            _spinQuat.setFromAxisAngle(_up, timeSec * (0.85 + eff * 1.1) + tid);
            _quat.multiply(_spinQuat);
          } else if (at === 'pulse') {
            const p = 1 + 0.08 * Math.sin(timeSec * 3.2 + tid);
            _scale.set(lvlScale * p, lvlScale * bp, lvlScale * p);
          } else if (at === 'bobY') {
            const bob = 0.035 * Math.sin(timeSec * 4.5 + tid);
            _pos.addScaledVector(_normal, bob);
          } else if (at === 'elevator') {
            const cycle = (timeSec * 0.22 + tid * 0.1) % 2;
            const elevY = cycle <= 1 ? cycle * 6.4 : (2 - cycle) * 6.4;
            _pos.addScaledVector(_normal, elevY);
          } else if (at === 'tiltSun') {
            const tilt = Math.max(-0.4, Math.min(0.4, sunDot * 0.4));
            _spinQuat.setFromAxisAngle(_up, Math.atan2(sunDir[2], sunDir[0]) + tilt * 0.2);
            _quat.multiply(_spinQuat);
          }
          _mat4.compose(_pos, _quat, _scale);
          bucket.animMesh.setMatrixAt(i, _mat4);
          if (typeId !== 'solar_panel') {
            const glowBoost = (0.4 + nightFactor * 0.9) * (0.4 + eff * 0.7);
            _color.setHex(bucket.spec.accentColor).multiplyScalar(glowBoost);
            bucket.animMesh.setColorAt(i, _color);
          }
        }
      }

      bucket.staticMesh.instanceMatrix.needsUpdate = true;
      if (bucket.accentMesh) {
        bucket.accentMesh.instanceMatrix.needsUpdate = true;
        if (bucket.accentMesh.instanceColor) bucket.accentMesh.instanceColor.needsUpdate = true;
      }
      if (bucket.animMesh) {
        bucket.animMesh.instanceMatrix.needsUpdate = true;
        if (bucket.animMesh.instanceColor) bucket.animMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    for (const bucket of this.buckets.values()) {
      bucket.spec.staticGeo.dispose();
      bucket.spec.accentGeo?.dispose();
      bucket.spec.animGeo?.dispose();
    }
    for (const m of this.materials) m.dispose();
  }
}
