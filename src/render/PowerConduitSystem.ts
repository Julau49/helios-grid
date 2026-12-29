import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PowerGridSnapshot, TileData } from '../engine/types';

/**
 * Conduits d'énergie volumétriques (vrais TubeGeometry arcs Bézier sphériques,
 * jamais de simples lignes 1 px plates !) avec impulsions GLSL highp voyageant le long des câbles.
 */
export class PowerConduitSystem {
  public group: THREE.Group;
  private material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private tiles: TileData[];
  private planetRadius: number;
  private lastHash = '';

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    const geo = new THREE.BufferGeometry();
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        attribute float aIsLaser;
        attribute float aLoad;
        varying vec2 vUv;
        varying float vIsLaser;
        varying float vLoad;
        void main() {
          vUv = uv;
          vIsLaser = aIsLaser;
          vLoad = aLoad;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec2 vUv;
        varying float vIsLaser;
        varying float vLoad;
        void main() {
          float speed = mix(1.4, 2.8, vLoad);
          float packet = pow(max(0.0, sin(vUv.x * 16.0 - uTime * (3.5 + speed * 2.5))), 6.0);
          float core = 0.35 + 0.65 * sin(vUv.x * 8.0 - uTime * 2.0);
          vec3 wireLow = vec3(1.25, 0.32, 0.06);
          vec3 wireNom = vec3(0.0, 1.35, 1.85);
          vec3 wireCol = mix(wireLow, wireNom, clamp(vLoad, 0.0, 1.0));
          vec3 laserCol = vec3(0.0, 2.25, 1.45);
          vec3 col = mix(wireCol, laserCol, vIsLaser) * (0.45 + core * 0.4 + packet * 1.45);
          float alpha = mix(0.45 + packet * 0.45, 0.72 + packet * 0.28, vIsLaser);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  public syncLinks(links: PowerGridSnapshot['activeLinks']): void {
    const hash = links.map((l) => `${l.from}-${l.to}-${l.isLaser ? 1 : 0}`).join(',');
    if (hash === this.lastHash) return;
    this.lastHash = hash;

    if (links.length === 0) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = new THREE.BufferGeometry();
      return;
    }

    const parts: THREE.BufferGeometry[] = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();

    for (const link of links) {
      const ta = this.tiles[link.from];
      const tb = this.tiles[link.to];
      if (!ta || !tb) continue;

      a.set(ta.normal[0], ta.normal[1], ta.normal[2]).normalize();
      b.set(tb.normal[0], tb.normal[1], tb.normal[2]).normalize();
      const baseR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5 + 0.16;
      const arch = link.isLaser ? 2.65 : 0.32;

      const pStart = a.clone().multiplyScalar(baseR);
      const pEnd = b.clone().multiplyScalar(baseR);
      mid.copy(a).lerp(b, 0.5).normalize().multiplyScalar(baseR + arch);

      const curve = new THREE.QuadraticBezierCurve3(pStart, mid, pEnd);
      const tubeRadius = link.isLaser ? 0.036 : 0.022;
      const tube = new THREE.TubeGeometry(curve, link.isLaser ? 18 : 10, tubeRadius, 5, false);
      const nonIdx = tube.index ? tube.toNonIndexed() : tube;
      if (nonIdx !== tube) tube.dispose();

      const count = nonIdx.getAttribute('position').count;
      const laserArr = new Float32Array(count);
      const loadArr = new Float32Array(count);
      laserArr.fill(link.isLaser ? 1 : 0);
      loadArr.fill(link.loadRatio);
      nonIdx.setAttribute('aIsLaser', new THREE.BufferAttribute(laserArr, 1));
      nonIdx.setAttribute('aLoad', new THREE.BufferAttribute(loadArr, 1));
      parts.push(nonIdx);
    }

    if (parts.length > 0) {
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      if (merged) {
        this.mesh.geometry.dispose();
        this.mesh.geometry = merged;
      }
    }
  }

  public update(timeSec: number): void {
    this.material.uniforms.uTime.value = timeSec;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
