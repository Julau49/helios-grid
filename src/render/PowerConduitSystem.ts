import * as THREE from 'three';
import type { PowerGridSnapshot, TileData } from '../engine/types';

/**
 * Système d'arcs Bézier sphériques GLSL (highp) pulsants selon la charge électrique
 * + faisceaux Laser Orbitaux sans perte.
 */
export class PowerConduitSystem {
  public group: THREE.Group;
  private material: THREE.ShaderMaterial;
  private mesh: THREE.LineSegments;
  private tiles: TileData[];
  private planetRadius: number;
  private lastHash = '';

  constructor(tiles: TileData[], planetRadius: number) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.group = new THREE.Group();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(new Float32Array(0), 1));
    geo.setAttribute('aIsLaser', new THREE.Float32BufferAttribute(new Float32Array(0), 1));
    geo.setAttribute('aLoad', new THREE.Float32BufferAttribute(new Float32Array(0), 1));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        attribute float aT;
        attribute float aIsLaser;
        attribute float aLoad;
        varying float vT;
        varying float vIsLaser;
        varying float vLoad;
        void main() {
          vT = aT;
          vIsLaser = aIsLaser;
          vLoad = aLoad;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying float vT;
        varying float vIsLaser;
        varying float vLoad;
        void main() {
          float pulse = 0.55 + 0.45 * sin(vT * 18.0 - uTime * (4.0 + vLoad * 6.0));
          vec3 wireCol = mix(vec3(1.0, 0.35, 0.08), vec3(0.0, 1.3, 1.65), clamp(vLoad, 0.0, 1.0));
          vec3 laserCol = vec3(0.0, 1.85, 1.25);
          vec3 col = mix(wireCol, laserCol, vIsLaser) * pulse;
          float alpha = mix(0.55, 0.92, vIsLaser);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.mesh = new THREE.LineSegments(geo, this.material);
    this.group.add(this.mesh);
  }

  public syncLinks(links: PowerGridSnapshot['activeLinks']): void {
    const hash = links.map((l) => `${l.from}-${l.to}-${l.isLaser ? 1 : 0}`).join(',');
    if (hash === this.lastHash) return;
    this.lastHash = hash;

    const segmentsPerLink = 8;
    const totalVerts = links.length * segmentsPerLink * 2;
    const positions = new Float32Array(totalVerts * 3);
    const ts = new Float32Array(totalVerts);
    const lasers = new Float32Array(totalVerts);
    const loads = new Float32Array(totalVerts);

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    let vi = 0;
    for (const link of links) {
      const ta = this.tiles[link.from];
      const tb = this.tiles[link.to];
      if (!ta || !tb) continue;
      a.set(ta.normal[0], ta.normal[1], ta.normal[2]).normalize();
      b.set(tb.normal[0], tb.normal[1], tb.normal[2]).normalize();
      const baseR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5;
      const archHeight = link.isLaser ? 2.4 : 0.28;

      for (let s = 0; s < segmentsPerLink; s++) {
        const t0 = s / segmentsPerLink;
        const t1 = (s + 1) / segmentsPerLink;

        p0.copy(a).lerp(b, t0).normalize();
        tmp.copy(p0).multiplyScalar(baseR + 0.14 + Math.sin(t0 * Math.PI) * archHeight);
        positions[vi * 3] = tmp.x;
        positions[vi * 3 + 1] = tmp.y;
        positions[vi * 3 + 2] = tmp.z;
        ts[vi] = t0;
        lasers[vi] = link.isLaser ? 1 : 0;
        loads[vi] = link.loadRatio;
        vi++;

        p1.copy(a).lerp(b, t1).normalize();
        tmp.copy(p1).multiplyScalar(baseR + 0.14 + Math.sin(t1 * Math.PI) * archHeight);
        positions[vi * 3] = tmp.x;
        positions[vi * 3 + 1] = tmp.y;
        positions[vi * 3 + 2] = tmp.z;
        ts[vi] = t1;
        lasers[vi] = link.isLaser ? 1 : 0;
        loads[vi] = link.loadRatio;
        vi++;
      }
    }

    this.mesh.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.mesh.geometry.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
    this.mesh.geometry.setAttribute('aIsLaser', new THREE.BufferAttribute(lasers, 1));
    this.mesh.geometry.setAttribute('aLoad', new THREE.BufferAttribute(loads, 1));
    this.mesh.geometry.computeBoundingSphere();
  }

  public update(timeSec: number): void {
    this.material.uniforms.uTime.value = timeSec;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
