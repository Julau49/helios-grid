import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PowerGridSnapshot, TileData } from '../engine/types';

const _nodeNominalColor = new THREE.Color(0x1e9ac4);
const _nodeBrownoutColor = new THREE.Color(0xdc4c48);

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
  private pathMesh: THREE.Mesh;
  private pathMat: THREE.MeshBasicMaterial;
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

          // Base contrastée lisible sur socles clairs/sable ET lagons foncés + perle lumineuse nette
          vec3 col = mix(vec3(0.84, 0.24, 0.22), vec3(0.012, 0.285, 0.48), clamp(vLoad, 0.0, 1.0)); // #1D92B8 (linéaire)
          if (vFlowKind > 0.5 && vFlowKind < 1.5) {
            col = vec3(0.018, 0.38, 0.19); // #25A67A charge batterie (linéaire)
          } else if (vFlowKind > 1.5 && vFlowKind < 2.5) {
            col = vec3(0.63, 0.26, 0.024); // #D18D2A décharge batterie (linéaire)
          } else if (vFlowKind > 2.5) {
            col = vec3(0.025, 0.34, 0.42); // Relais laser
          }

          vec3 packetCol = vec3(0.58, 0.92, 1.0); // #C8F6FF perle de lumière nette (linéaire)
          vec3 beadCol = mix(col, packetCol, pulse * 0.62);
          float flicker = 1.0;
          if (uBrownout > 0.01) {
            float wave = abs(sin(uTime * 16.0 + vUv.x * 10.0) * cos(uTime * 6.5));
            flicker = mix(1.0, 0.42 + 0.58 * wave, uBrownout);
            beadCol = mix(beadCol, vec3(0.78, 0.16, 0.16), uBrownout * 0.75);
          }

          float alpha = clamp((0.74 + pulse * 0.22) * flicker, 0.30, 0.96);
          gl_FragColor = vec4(clamp(beadCol, vec3(0.0), vec3(1.10)), alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // Chemin de service pierre-crème ras du sol unissant visuellement la colonie
    this.pathMat = new THREE.MeshBasicMaterial({
      color: 0xe6decb,
      transparent: true,
      opacity: 0.56,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.pathMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.pathMat);
    this.pathMesh.frustumCulled = false;
    this.group.add(this.pathMesh);

    // Perles rondes douces aux extrémités des conduits
    this.nodeGeo = new THREE.SphereGeometry(0.042, 8, 6);
    this.nodeMat = new THREE.MeshBasicMaterial({
      color: 0x1e9ac4,
      transparent: true,
      opacity: 0.90,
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
      this.pathMesh.geometry.dispose();
      this.pathMesh.geometry = new THREE.BufferGeometry();
      this.nodeMesh.count = 0;
      return;
    }

    const parts: THREE.BufferGeometry[] = [];
    const pathParts: THREE.BufferGeometry[] = [];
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
      const tubeRadius = link.isLaser ? 0.026 : 0.020;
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

      // Chemin pierre-crème ras du sol uniquement entre tuiles adjacentes (hors laser orbital)
      if (!link.isLaser && ta.neighbors.includes(link.to)) {
        const gR = this.planetRadius + (ta.altitude + tb.altitude) * 0.5 + 0.032;
        const gStart = a.clone().multiplyScalar(gR);
        const gEnd = b.clone().multiplyScalar(gR);
        const gMid = a.clone().add(b);
        if (gMid.lengthSq() >= 0.0225) {
          gMid.normalize().multiplyScalar(gR + 0.014);
          const pCurve = new THREE.QuadraticBezierCurve3(gStart, gMid, gEnd);
          const pTube = new THREE.TubeGeometry(pCurve, 8, 0.040, 5, false);
          const pNonIdx = pTube.index ? pTube.toNonIndexed() : pTube;
          if (pNonIdx !== pTube) pTube.dispose();
          pathParts.push(pNonIdx);
        }
      }
    }

    if (parts.length > 0) {
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      if (merged) {
        this.mesh.geometry.dispose();
        this.mesh.geometry = merged;
      }
    }
    if (pathParts.length > 0) {
      const mergedPaths = mergeGeometries(pathParts, false);
      for (const p of pathParts) p.dispose();
      if (mergedPaths) {
        this.pathMesh.geometry.dispose();
        this.pathMesh.geometry = mergedPaths;
      }
    } else {
      this.pathMesh.geometry.dispose();
      this.pathMesh.geometry = new THREE.BufferGeometry();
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
    this.pathMesh.geometry.dispose();
    this.pathMat.dispose();
    this.nodeGeo.dispose();
    this.nodeMat.dispose();
    this.nodeMesh.dispose();
  }
}
