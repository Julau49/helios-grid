import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PowerGridSnapshot, TileData } from '../engine/types';

const _nodeNominalColor = new THREE.Color(0x6ce0ff);
const _nodeBrownoutColor = new THREE.Color(0xff6b6b);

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
  private nodeMesh: THREE.InstancedMesh;
  private nodeGeo: THREE.OctahedronGeometry;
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
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBrownout: { value: 0 },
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
        uniform float uBrownout;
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

          // Palette Diorama douce soyeuse (aqua, menthe, miel doré, corail en brownout)
          vec3 col = mix(vec3(1.0, 0.45, 0.38), vec3(0.42, 0.88, 1.0), clamp(vLoad, 0.0, 1.0));
          if (vFlowKind > 0.5 && vFlowKind < 1.5) {
            col = vec3(0.40, 0.88, 0.68); // Charge batterie : Menthe sauge
          } else if (vFlowKind > 1.5 && vFlowKind < 2.5) {
            col = vec3(0.98, 0.78, 0.42); // Décharge batterie : Miel laiton
          } else if (vFlowKind > 2.5) {
            col = vec3(0.54, 0.94, 0.86); // Relais Laser : Aqua-menthe nacré
          }

          // Vacillement physique et glissement vers le corail en brownout
          float flicker = 1.0;
          if (uBrownout > 0.01) {
            float wave = abs(sin(uTime * 19.0 + vUv.x * 11.0) * cos(uTime * 7.3));
            flicker = mix(1.0, 0.28 + 0.72 * wave, uBrownout);
            col = mix(col, vec3(1.0, 0.42, 0.42), uBrownout * 0.68);
          }

          float alpha = (0.24 + packet * 0.54) * flicker;
          gl_FragColor = vec4(clamp(col * (0.36 + packet * 0.72) * flicker, vec3(0.0), vec3(1.4)), clamp(alpha, 0.0, 0.86));
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // Connecteurs / nœuds lumineux aux extrémités des arcs électriques
    this.nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.nodeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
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
      const baseR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5 + 0.16;
      const arch = link.isLaser ? 2.65 : 0.34;

      const pStart = a.clone().multiplyScalar(baseR);
      const pEnd = b.clone().multiplyScalar(baseR);
      mid.copy(a).add(b);
      if (mid.lengthSq() < 0.0225) {
        // BUG-25 : lien quasi antipodal (norme a+b < 0.15) -> arche orthogonale stable hors du noyau
        const refX = Math.abs(a.y) < 0.85 ? 0 : 1;
        const refY = Math.abs(a.y) < 0.85 ? 1 : 0;
        mid.set(refX, refY, 0).cross(a).normalize();
      } else {
        mid.normalize();
      }
      mid.multiplyScalar(baseR + arch);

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

    // Positionner les connecteurs lumineux aux nœuds connectés
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    let ni = 0;
    for (const tid of nodeTiles) {
      if (ni >= 362) break;
      const t = this.tiles[tid];
      if (!t) continue;
      pos.set(t.normal[0], t.normal[1], t.normal[2]).normalize().multiplyScalar(this.planetRadius + t.altitude + 0.16);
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
