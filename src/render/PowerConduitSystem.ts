import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PowerGridSnapshot, TileData } from '../engine/types';

/**
 * Conduits d'énergie volumétriques ORIENTÉS EXACTEMENT selon le flux réel Dijkstra
 * (source/batterie décharge → consommateurs / batterie en charge).
 * Impulsions directionnelles en forme de comète lumineuse avec couleur sémantique :
 *  - Or solaire (#FFB703) : flux direct de production / décharge batterie
 *  - Émeraude (#00FF9D) : charge batterie / relais laser optique
 *  - Cyan (#00E5FF) : transit nominal
 *  - Orange-Rouge (#FF4D29) : surcharge / déficit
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
        attribute float aFlowKind; // 0=prod/cyan, 1=charge/emerald, 2=discharge/amber, 3=laser/emerald-cyan
        attribute float aLoad;
        varying vec2 vUv;
        varying float vFlowKind;
        varying float vLoad;
        void main() {
          vUv = uv;
          vFlowKind = aFlowKind;
          vLoad = aLoad;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec2 vUv;
        varying float vFlowKind;
        varying float vLoad;

        void main() {
          // Impulsion asymétrique en "comète" : tête nette + traîne décroissante allant STRICTEMENT de u=0 (from) à u=1 (to)
          float speed = mix(0.65, 1.35, clamp(vLoad, 0.0, 1.0));
          float phase = fract(vUv.x * 2.0 - uTime * speed);
          float head = smoothstep(0.68, 0.96, phase) * smoothstep(1.0, 0.95, phase);
          float tail = smoothstep(0.18, 0.95, phase) * 0.55;
          float packet = head * 1.45 + tail;

          // Base couleur sémantique
          vec3 col = mix(vec3(1.1, 0.25, 0.06), vec3(0.0, 0.85, 1.25), clamp(vLoad, 0.0, 1.0));
          if (vFlowKind > 0.5 && vFlowKind < 1.5) {
            col = vec3(0.0, 1.15, 0.68); // Charge batterie : Émeraude
          } else if (vFlowKind > 1.5 && vFlowKind < 2.5) {
            col = vec3(1.35, 0.78, 0.05); // Décharge batterie : Or solaire
          } else if (vFlowKind > 2.5) {
            col = vec3(0.0, 1.45, 1.05); // Relais Laser : Cyan-Émeraude
          }

          float alpha = 0.20 + packet * 0.62;
          gl_FragColor = vec4(col * (0.28 + packet * 0.95), clamp(alpha, 0.0, 0.95));
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  public syncLinks(links: PowerGridSnapshot['activeLinks']): void {
    const hash = links.map((l) => `${l.from}>${l.to}:${l.flowKind}`).join(',');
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
      const arch = link.isLaser ? 2.65 : 0.34;

      const pStart = a.clone().multiplyScalar(baseR);
      const pEnd = b.clone().multiplyScalar(baseR);
      mid.copy(a).lerp(b, 0.5).normalize().multiplyScalar(baseR + arch);

      const curve = new THREE.QuadraticBezierCurve3(pStart, mid, pEnd);
      const tubeRadius = link.isLaser ? 0.036 : 0.023;
      const tube = new THREE.TubeGeometry(curve, link.isLaser ? 20 : 12, tubeRadius, 6, false);
      const nonIdx = tube.index ? tube.toNonIndexed() : tube;
      if (nonIdx !== tube) tube.dispose();

      const kindCode =
        link.flowKind === 'charge'
          ? 1
          : link.flowKind === 'discharge'
            ? 2
            : link.flowKind === 'laser'
              ? 3
              : 0;

      const count = nonIdx.getAttribute('position').count;
      const kindArr = new Float32Array(count);
      const loadArr = new Float32Array(count);
      kindArr.fill(kindCode);
      loadArr.fill(link.loadRatio);
      nonIdx.setAttribute('aFlowKind', new THREE.BufferAttribute(kindArr, 1));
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
