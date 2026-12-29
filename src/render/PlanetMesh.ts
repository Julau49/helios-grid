import * as THREE from 'three';
import type { BiomeId, OverlayMode, PowerGridSnapshot, TileData } from '../engine/types';
import { getProceduralTextures } from './ProceduralTextures';

const BIOME_ID_MAP: Record<BiomeId, number> = {
  regolith: 0,
  silicon_crater: 1,
  geothermal_rift: 2,
  cryo_pole: 3,
  basalt_plateau: 4,
  stratosphere_peak: 5,
};

const OVERLAY_MAP: Record<OverlayMode, number> = {
  standard: 0,
  thermal: 1,
  power: 2,
  biome: 3,
};

/**
 * Maillage planétaire Goldberg fermé sans fissures :
 * chaque tuile est un prisme légèrement biseauté descendant jusqu'à R - 0.15.
 * Shader GLSL highp avec terminateur jour/nuit ambré, DataTexture 512x1 RGBA et 4 overlays instantanés.
 */
export class PlanetMesh {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private dataArray: Uint8Array;
  private dataTex: THREE.DataTexture;
  private planetRadius: number;
  private selectedTileId: number | null = null;
  private hoveredTileId: number | null = null;

  constructor(tiles: TileData[], planetRadius: number) {
    this.planetRadius = planetRadius;

    // DataTexture 1D (512x1 RGBA UnsignedByteType — universel sur iOS Safari)
    this.dataArray = new Uint8Array(512 * 4);
    this.dataTex = new THREE.DataTexture(this.dataArray, 512, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.dataTex.minFilter = THREE.NearestFilter;
    this.dataTex.magFilter = THREE.NearestFilter;
    this.dataTex.needsUpdate = true;

    const geo = this.buildGoldbergPrismGeometry(tiles, planetRadius);
    const atlas = getProceduralTextures();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uOverlayMode: { value: 0 },
        uTileData: { value: this.dataTex },
        uSurfaceMap: { value: atlas.planetSurface.albedo },
        uTime: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        attribute float aTileId;
        attribute float aBiomeId;
        attribute float aEdgeFactor;
        attribute vec3 aCenterNormal;

        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying vec3 vCenterNormal;
        varying vec2 vUv;
        varying float vTileId;
        varying float vBiomeId;
        varying float vEdgeFactor;

        void main() {
          vNormal = normalize(normal);
          vCenterNormal = normalize(aCenterNormal);
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          vUv = uv;
          vTileId = aTileId;
          vBiomeId = aBiomeId;
          vEdgeFactor = aEdgeFactor;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;

        uniform vec3 uSunDir;
        uniform int uOverlayMode;
        uniform sampler2D uTileData;
        uniform sampler2D uSurfaceMap;
        uniform float uTime;

        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying vec3 vCenterNormal;
        varying vec2 vUv;
        varying float vTileId;
        varying float vBiomeId;
        varying float vEdgeFactor;

        vec3 getBiomeColor(float bid) {
          if (bid < 0.5) return vec3(0.447, 0.286, 0.180); // regolith #72492E
          if (bid < 1.5) return vec3(0.227, 0.306, 0.388); // silicon_crater #3A4E63
          if (bid < 2.5) return vec3(0.180, 0.105, 0.095); // geothermal_rift basalte chaud
          if (bid < 3.5) return vec3(0.604, 0.820, 0.910); // cryo_pole #9AD1E8
          if (bid < 4.5) return vec3(0.145, 0.175, 0.225); // basalt_plateau #2A313D
          return vec3(0.265, 0.310, 0.385);                // stratosphere_peak
        }

        vec3 heatGradient(float h) {
          vec3 cold = vec3(0.06, 0.18, 0.45);
          vec3 warm = vec3(0.95, 0.72, 0.08);
          vec3 hot = vec3(1.0, 0.12, 0.22);
          return h < 0.5 ? mix(cold, warm, h * 2.0) : mix(warm, hot, (h - 0.5) * 2.0);
        }

        void main() {
          vec4 td = texture2D(uTileData, vec2((vTileId + 0.5) / 512.0, 0.5));
          float heat = td.r;
          float pEff = td.g;
          float selectState = td.b;
          float nightActivity = td.a;

          float surfaceNoise = texture2D(uSurfaceMap, vUv * 2.0).r;
          vec3 baseColor = getBiomeColor(vBiomeId) * (0.76 + surfaceNoise * 0.48);

          // Fissures magmatiques émissives HDR sur failles géothermiques
          float magmaGlow = 0.0;
          if (vBiomeId > 1.5 && vBiomeId < 2.5) {
            float crack = smoothstep(0.62, 0.78, sin(vUv.x * 16.0 + surfaceNoise * 4.0) * cos(vUv.y * 14.0 - surfaceNoise * 3.0));
            magmaGlow = crack * (0.65 + 0.35 * sin(uTime * 1.4 + vTileId));
          }

          float sunDot = dot(vCenterNormal, uSunDir);
          float faceLight = max(0.0, dot(vNormal, uSunDir));
          float dayFactor = smoothstep(-0.14, 0.22, sunDot);
          float twilight = exp(-pow(sunDot * 5.2, 2.0)) * 0.38;

          vec3 ambient = baseColor * 0.12;
          vec3 diffuse = baseColor * (0.22 + faceLight * 0.92) * dayFactor;
          vec3 terminator = vec3(1.0, 0.48, 0.16) * twilight;

          vec3 color = ambient + diffuse + terminator;

          // Reflets cristallins silicium / glace
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfDir = normalize(uSunDir + viewDir);
          float spec = pow(max(0.0, dot(vNormal, halfDir)), 28.0);
          if (vBiomeId > 0.5 && vBiomeId < 1.5) {
            color += vec3(0.42, 0.78, 1.0) * spec * 0.28 * dayFactor;
          } else if (vBiomeId > 2.5 && vBiomeId < 3.5) {
            color += vec3(0.75, 0.92, 1.0) * spec * 0.34 * dayFactor;
          }

          // Lueur magmatique et activité nocturne
          color += vec3(1.35, 0.32, 0.02) * magmaGlow;
          float nightFactor = smoothstep(0.15, -0.15, sunDot);
          color += vec3(0.95, 0.65, 0.18) * nightActivity * nightFactor * 0.22 * smoothstep(0.2, 0.8, 1.0 - vEdgeFactor);

          // Surchauffe subtile en mode standard
          if (uOverlayMode == 0 && heat > 0.5) {
            color += vec3(1.4, 0.18, 0.08) * (heat - 0.5) * 0.55;
          }

          // Overlays tactiques instantanés
          if (uOverlayMode == 1) {
            color = mix(color * 0.25, heatGradient(heat), 0.82);
          } else if (uOverlayMode == 2) {
            vec3 pCol = pEff < 0.05
              ? vec3(0.18, 0.22, 0.28)
              : pEff < 0.6
                ? vec3(1.0, 0.32, 0.12)
                : pEff < 0.88
                  ? vec3(1.0, 0.72, 0.05)
                  : vec3(0.0, 0.92, 0.78);
            color = mix(color * 0.25, pCol, 0.76);
          } else if (uOverlayMode == 3) {
            color = mix(getBiomeColor(vBiomeId) * 1.15, color, 0.25);
          }

          // Liseré hexagonal net entre tuiles
          float gridLine = smoothstep(0.84, 0.99, vEdgeFactor);
          color = mix(color, vec3(0.03, 0.05, 0.08), gridLine * 0.48);

          // Surbrillance hover / sélection (cyan HDR)
          if (selectState > 0.75) {
            float pulse = 0.75 + 0.25 * sin(uTime * 5.0);
            color += vec3(0.0, 1.35, 1.55) * (0.14 + gridLine * 0.72) * pulse;
          } else if (selectState > 0.35) {
            color += vec3(0.0, 0.9, 1.1) * (0.08 + gridLine * 0.35);
          }

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'HeliosPlanet';
  }

  private buildGoldbergPrismGeometry(tiles: TileData[], radius: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const tileIds: number[] = [];
    const biomeIds: number[] = [];
    const edgeFactors: number[] = [];
    const centerNormals: number[] = [];

    const pushVertex = (
      px: number,
      py: number,
      pz: number,
      nx: number,
      ny: number,
      nz: number,
      u: number,
      v: number,
      tid: number,
      bid: number,
      edge: number,
      cn: [number, number, number]
    ) => {
      positions.push(px, py, pz);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
      tileIds.push(tid);
      biomeIds.push(bid);
      edgeFactors.push(edge);
      centerNormals.push(cn[0], cn[1], cn[2]);
    };

    const skirtRadius = radius - 0.16;

    for (const tile of tiles) {
      const topR = radius + tile.altitude;
      const bevelR = topR - 0.035;
      const bid = BIOME_ID_MAP[tile.biome];
      const cn = tile.normal;
      const cx = cn[0] * topR;
      const cy = cn[1] * topR;
      const cz = cn[2] * topR;

      const k = tile.vertices.length;
      const innerVerts: [number, number, number][] = [];
      const outerVerts: [number, number, number][] = [];
      const bottomVerts: [number, number, number][] = [];

      for (let i = 0; i < k; i++) {
        const vx = tile.vertices[i][0];
        const vy = tile.vertices[i][1];
        const vz = tile.vertices[i][2];
        // Léger retrait pour créer un chanfrein visible sur chaque face
        const ix = cn[0] * 0.065 + vx * 0.935;
        const iy = cn[1] * 0.065 + vy * 0.935;
        const iz = cn[2] * 0.065 + vz * 0.935;
        const ilen = Math.hypot(ix, iy, iz) || 1;
        innerVerts.push([(ix / ilen) * topR, (iy / ilen) * topR, (iz / ilen) * topR]);
        outerVerts.push([vx * bevelR, vy * bevelR, vz * bevelR]);
        bottomVerts.push([vx * skirtRadius, vy * skirtRadius, vz * skirtRadius]);
      }

      for (let i = 0; i < k; i++) {
        const ni = (i + 1) % k;
        const a0 = (i / k) * Math.PI * 2;
        const a1 = ((i + 1) / k) * Math.PI * 2;

        // Face supérieure (eventail CCW strict)
        pushVertex(cx, cy, cz, cn[0], cn[1], cn[2], 0.5, 0.5, tile.id, bid, 0.0, cn);
        pushVertex(
          innerVerts[i][0], innerVerts[i][1], innerVerts[i][2],
          cn[0], cn[1], cn[2],
          0.5 + Math.cos(a0) * 0.45, 0.5 + Math.sin(a0) * 0.45,
          tile.id, bid, 0.85, cn
        );
        pushVertex(
          innerVerts[ni][0], innerVerts[ni][1], innerVerts[ni][2],
          cn[0], cn[1], cn[2],
          0.5 + Math.cos(a1) * 0.45, 0.5 + Math.sin(a1) * 0.45,
          tile.id, bid, 0.85, cn
        );

        // Chanfrein (2 triangles)
        const b1 = innerVerts[i];
        const b2 = innerVerts[ni];
        const o1 = outerVerts[i];
        const o2 = outerVerts[ni];
        const bn = computeFaceNormal(b1, o1, o2);
        pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn);
        pushVertex(o1[0], o1[1], o1[2], bn[0], bn[1], bn[2], 0, 1, tile.id, bid, 1.0, cn);
        pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn);

        pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn);
        pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn);
        pushVertex(b2[0], b2[1], b2[2], bn[0], bn[1], bn[2], 1, 0, tile.id, bid, 0.9, cn);

        // Jupe latérale fermée (anti-fissures)
        const d1 = bottomVerts[i];
        const d2 = bottomVerts[ni];
        const sn = computeFaceNormal(o1, d1, d2);
        pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn);
        pushVertex(d1[0], d1[1], d1[2], sn[0], sn[1], sn[2], 0, 1, tile.id, bid, 1.0, cn);
        pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn);

        pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn);
        pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn);
        pushVertex(o2[0], o2[1], o2[2], sn[0], sn[1], sn[2], 1, 0, tile.id, bid, 1.0, cn);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aTileId', new THREE.Float32BufferAttribute(tileIds, 1));
    geo.setAttribute('aBiomeId', new THREE.Float32BufferAttribute(biomeIds, 1));
    geo.setAttribute('aEdgeFactor', new THREE.Float32BufferAttribute(edgeFactors, 1));
    geo.setAttribute('aCenterNormal', new THREE.Float32BufferAttribute(centerNormals, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  public setOverlay(mode: OverlayMode): void {
    this.material.uniforms.uOverlayMode.value = OVERLAY_MAP[mode];
  }

  public setSelectedTile(tileId: number | null): void {
    this.selectedTileId = tileId;
  }

  public setHoveredTile(tileId: number | null): void {
    this.hoveredTileId = tileId;
  }

  public updateTelemetryTexture(
    tileHeat: number[],
    power: PowerGridSnapshot,
    buildings: Record<number, { enabled: boolean }>
  ): void {
    const count = Math.min(512, tileHeat.length);
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      this.dataArray[o] = Math.min(255, Math.max(0, Math.round((tileHeat[i] / 110) * 255)));
      this.dataArray[o + 1] = Math.min(255, Math.max(0, Math.round((power.tilePowerRatio[i] ?? 0) * 255)));
      let sel = 0;
      if (this.selectedTileId === i) sel = 255;
      else if (this.hoveredTileId === i) sel = 140;
      this.dataArray[o + 2] = sel;
      this.dataArray[o + 3] = buildings[i]?.enabled ? 255 : 0;
    }
    this.dataTex.needsUpdate = true;
  }

  public update(sunDir: [number, number, number], timeSec: number): void {
    this.material.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.material.uniforms.uTime.value = timeSec;
  }

  public getPlanetRadius(): number {
    return this.planetRadius;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.dataTex.dispose();
  }
}

function computeFaceNormal(
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number]
): [number, number, number] {
  const e1x = b[0] - a[0];
  const e1y = b[1] - a[1];
  const e1z = b[2] - a[2];
  const e2x = c[0] - a[0];
  const e2y = c[1] - a[1];
  const e2z = c[2] - a[2];
  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}
