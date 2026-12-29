import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PowerGridSnapshot, TileData } from '../engine/types';

const _nodeNominalColor = new THREE.Color(0x3fc8f0);
const _nodeBrownoutColor = new THREE.Color(0xf46b6b);

/**
 * Conduits d'énergie Diorama soyeux (v6.0) :
 * - NormalBlending semi-translucide (zéro trait blanc brûlé sur tuiles crème/pastel !)
 * - Tube affiné (0.017 / laser 0.025) + impulsions directionnelles pastel-saturées
 * - Perles rondes aux nœuds (SphereGeometry au lieu d'OctahedronGeometry)
 * - Arche orthogonale anti-antipodale préservée
 */
export class PowerConduitSystem {
  public group: THREE.Group;
  private material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private nodeMesh: THREE.InstancedMesh;
  private nodeGeo: THREE.SphereGeometry;
  private nodeMat: THREE.MeshBasicMaterial;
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
      blending: THREE.NormalBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBrownout: { value: 0 },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        attribute float aFlowKind; // 0=prod/aqua, 1=charge/mint, 2=discharge/honey, 3=laser/aqua-mint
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
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uBrownout;
        varying vec2 vUv;
        varying float vFlowKind;
        varying float vLoad;

        void main() {
          // Impulsion lisse directionnelle (u=0 -> u=1), jamais cramée en blanc pur
          float speed = mix(0.60, 1.25, clamp(vLoad, 0.0, 1.0));
          float phase = fract(vUv.x * 2.0 - uTime * speed);
          float pulse = smoothstep(0.25, 0.90, phase) * smoothstep(1.0, 0.92, phase);

          // Palette pastel-saturée lisible sur fond sable, neige ou mousse
          vec3 col = mix(vec3(0.96, 0.48, 0.42), vec3(0.25, 0.78, 0.94), clamp(vLoad, 0.0, 1.0)); // #3FC8F0
          if (vFlowKind > 0.5 && vFlowKind < 1.5) {
            col = vec3(0.33, 0.85, 0.62); // #54D89F charge batterie
          } else if (vFlowKind > 1.5 && vFlowKind < 2.5) {
            col = vec3(0.96, 0.72, 0.35); // #F4B858 décharge batterie
          } else if (vFlowKind > 2.5) {
            col = vec3(0.42, 0.88, 0.84); // Relais laser
          }

          vec3 beadCol = mix(col, vec3(1.00, 0.98, 0.92), pulse * 0.42);
          float flicker = 1.0;
          if (uBrownout > 0.01) {
            float wave = abs(sin(uTime * 16.0 + vUv.x * 10.0) * cos(uTime * 6.5));
            flicker = mix(1.0, 0.40 + 0.60 * wave, uBrownout);
            beadCol = mix(beadCol, vec3(0.96, 0.42, 0.42), uBrownout * 0.72); // #F46B6B
          }

          float alpha = clamp((0.36 + pulse * 0.44) * flicker, 0.16, 0.78);
          gl_FragColor = vec4(clamp(beadCol, vec3(0.0), vec3(1.05)), alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // Perles rondes douces aux extrémités des conduits
    this.nodeGeo = new THREE.SphereGeometry(0.038, 8, 6);
    this.nodeMat = new THREE.MeshBasicMaterial({
      color: 0x3fc8f0,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.nodeMesh = new THREE.InstancedMesh(this.nodeGeo, this.nodeMat, 362);
    this.nodeMesh.count = 0;
    this.nodeMesh.frustumCulled = false;
    this.group.add(this.nodeMesh);
  }

  public syncLinks(links: PowerGridSnapshot['activeLinks']): void {
    const hash = links.map((l) => `${l.from}>${l.to}:${l.flowKind}`).join(',');
    if (hash === this.lastHash) return;
    this.lastHash = hash;

    if (links.length === 0) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = new THREE.BufferGeometry();
      this.nodeMesh.count = 0;
      return;
    }

    const parts: THREE.BufferGeometry[] = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const nodeTiles = new Set<number>();

    for (const link of links) {
      const ta = this.tiles[link.from];
      const tb = this.tiles[link.to];
      if (!ta || !tb) continue;
      nodeTiles.add(link.from);
      nodeTiles.add(link.to);

      a.set(ta.normal[0], ta.normal[1], ta.normal[2]).normalize();
      b.set(tb.normal[0], tb.normal[1], tb.normal[2]).normalize();
      const baseR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5 + 0.14;
      const arch = link.isLaser ? 2.5 : 0.30;

      const pStart = a.clone().multiplyScalar(baseR);
      const pEnd = b.clone().multiplyScalar(baseR);
      mid.copy(a).add(b);
      if (mid.lengthSq() < 0.0225) {
        const refX = Math.abs(a.y) < 0.85 ? 0 : 1;
        const refY = Math.abs(a.y) < 0.85 ? 1 : 0;
        mid.set(refX, refY, 0).cross(a).normalize();
      } else {
        mid.normalize();
      }
      mid.multiplyScalar(baseR + arch);

      const curve = new THREE.QuadraticBezierCurve3(pStart, mid, pEnd);
      const tubeRadius = link.isLaser ? 0.025 : 0.017;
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

    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    let ni = 0;
    for (const tid of nodeTiles) {
      if (ni >= 362) break;
      const t = this.tiles[tid];
      if (!t) continue;
      pos.set(t.normal[0], t.normal[1], t.normal[2]).normalize().multiplyScalar(this.planetRadius + t.altitude + 0.14);
      mat4.makeTranslation(pos.x, pos.y, pos.z);
      this.nodeMesh.setMatrixAt(ni++, mat4);
    }
    this.nodeMesh.count = ni;
    this.nodeMesh.instanceMatrix.needsUpdate = true;
  }

  public update(timeSec: number, brownoutLevel = 0): void {
    this.material.uniforms.uTime.value = timeSec;
    this.material.uniforms.uBrownout.value = brownoutLevel;
    this.nodeMat.color.copy(_nodeNominalColor).lerp(_nodeBrownoutColor, Math.max(0, Math.min(1, brownoutLevel)));
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.nodeGeo.dispose();
    this.nodeMat.dispose();
    this.nodeMesh.dispose();
  }
}
