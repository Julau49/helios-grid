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
 * Maillage planétaire Goldberg haute précision :
 * prismes biseautés fermés + normal mapping PBR (derivative tangent frame)
 * + fissures magmatiques ridged-FBM + SSS cryo-polaire + AO de chanfrein + DataTexture 512x1 RGBA.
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
        uNormalMap: { value: atlas.planetSurface.normal },
        uRoughMap: { value: atlas.planetSurface.roughness },
        uTime: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        attribute float aTileId;
        attribute float aBiomeId;
        attribute float aEdgeFactor;
        attribute vec3 aCenterNormal;
        attribute float aAo;

        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying vec3 vCenterNormal;
        varying vec2 vUv;
        varying float vTileId;
        varying float vBiomeId;
        varying float vEdgeFactor;
        varying float vAo;

        void main() {
          vNormal = normalize(mat3(modelMatrix) * normal);
          vCenterNormal = normalize(mat3(modelMatrix) * aCenterNormal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vUv = uv;
          vTileId = aTileId;
          vBiomeId = aBiomeId;
          vEdgeFactor = aEdgeFactor;
          vAo = aAo;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;

        uniform vec3 uSunDir;
        uniform int uOverlayMode;
        uniform sampler2D uTileData;
        uniform sampler2D uSurfaceMap;
        uniform sampler2D uNormalMap;
        uniform sampler2D uRoughMap;
        uniform float uTime;

        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying vec3 vCenterNormal;
        varying vec2 vUv;
        varying float vTileId;
        varying float vBiomeId;
        varying float vEdgeFactor;
        varying float vAo;

        // Hash & noise 3D rapide pour fissures volcaniques & micro-variations organiques
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
                mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
                mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float ridgedFbm(vec3 p) {
          float sum = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
            sum += amp * n * n;
            p *= 2.15;
            amp *= 0.5;
          }
          return sum;
        }

        // Perturbation de normale tangent-space sans attribut tangent CPU (screen-space derivatives)
        vec3 perturbNormal(vec3 N, vec3 worldPos, vec2 uv, float strength) {
          vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
          mapN.xy *= strength;
          vec3 dp1 = dFdx(worldPos);
          vec3 dp2 = dFdy(worldPos);
          vec2 duv1 = dFdx(uv);
          vec2 duv2 = dFdy(uv);
          vec3 dp2perp = cross(dp2, N);
          vec3 dp1perp = cross(N, dp1);
          vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
          vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
          float invmax = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-6));
          mat3 TBN = mat3(T * invmax, B * invmax, N);
          return normalize(TBN * mapN);
        }

        vec3 getBiomeColor(float bid, float nMacro, float nDetail) {
          if (bid < 0.5) { // Régolithe Ferreux riche et profond (Dune / Mars)
            return mix(vec3(0.24, 0.13, 0.08), vec3(0.46, 0.27, 0.15), nMacro * 0.7 + nDetail * 0.3);
          }
          if (bid < 1.5) { // Cratère Silicium ardoise sombre + reflets bleus
            return mix(vec3(0.09, 0.14, 0.21), vec3(0.24, 0.35, 0.46), nMacro * 0.65 + nDetail * 0.35);
          }
          if (bid < 2.5) { // Faille Géothermique obsidienne noire/basalte chaud
            return mix(vec3(0.05, 0.04, 0.04), vec3(0.16, 0.10, 0.08), nMacro);
          }
          if (bid < 3.5) { // Calotte Cryo-Polaire calibrée (bleuté/gris-glace, zéro blanc brûlé)
            return mix(vec3(0.32, 0.50, 0.64), vec3(0.62, 0.72, 0.80), nMacro * 0.75 + nDetail * 0.25);
          }
          if (bid < 4.5) { // Plateau Basaltique acier sombre structuré
            return mix(vec3(0.08, 0.10, 0.14), vec3(0.16, 0.20, 0.26), nMacro * 0.7 + nDetail * 0.3);
          }
          // Pic Stratosphérique roche grise haute altitude
          return mix(vec3(0.16, 0.19, 0.24), vec3(0.34, 0.39, 0.46), nMacro * 0.6 + nDetail * 0.4);
        }

        vec3 heatGradient(float h) {
          vec3 cold = vec3(0.05, 0.18, 0.52);
          vec3 mid = vec3(0.0, 0.78, 0.88);
          vec3 warm = vec3(1.0, 0.72, 0.06);
          vec3 hot = vec3(1.35, 0.10, 0.18);
          if (h < 0.33) return mix(cold, mid, h * 3.0);
          if (h < 0.66) return mix(mid, warm, (h - 0.33) * 3.0);
          return mix(warm, hot, (h - 0.66) * 3.0);
        }

        void main() {
          vec4 td = texture2D(uTileData, vec2((vTileId + 0.5) / 512.0, 0.5));
          float heat = td.r;
          float pEff = td.g;
          float selectState = td.b;
          float builtFlag = td.a;

          vec3 pSample = normalize(vWorldPos) * 4.5;
          vec2 tileUv = vUv * 1.45 + vec2(fract(vTileId * 0.173), fract(vTileId * 0.317));
          float surfaceTex = texture2D(uSurfaceMap, tileUv).r;
          float roughTex = texture2D(uRoughMap, tileUv).r;
          float nMacro = noise3(pSample * 1.6);
          float nDetail = surfaceTex;

          // Normale perturbée PBR plus ciselée pour micro-relief rasante
          vec3 N = perturbNormal(normalize(vNormal), vWorldPos, tileUv, vBiomeId > 2.5 && vBiomeId < 3.5 ? 0.68 : 1.18);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          vec3 H = normalize(L + V);

          vec3 baseColor = getBiomeColor(vBiomeId, nMacro, nDetail);
          baseColor *= (0.74 + surfaceTex * 0.52);

          // Occlusion ambiante chanfrein + jupes hexagonales
          float ao = vAo * (1.0 - smoothstep(0.82, 1.0, vEdgeFactor) * 0.42);

          // Éclairage PBR calibré ACES (contraste franc, zéro hautes lumières saturées)
          float sunDotCenter = dot(vCenterNormal, L);
          float ndl = max(0.0, dot(N, L));
          float ndv = max(0.001, dot(N, V));
          float dayFactor = smoothstep(-0.20, 0.26, sunDotCenter);
          float twilight = exp(-pow(sunDotCenter * 4.8, 2.0));

          float roughness = clamp(roughTex * (vBiomeId > 2.5 && vBiomeId < 3.5 ? 0.42 : vBiomeId > 0.5 && vBiomeId < 1.5 ? 0.50 : 0.88), 0.22, 0.96);
          float specPow = mix(72.0, 14.0, roughness);
          float spec = pow(max(0.0, dot(N, H)), specPow) * (1.0 - roughness * 0.82);
          float fresnel = pow(1.0 - ndv, 4.2);

          vec3 skyAmbient = vec3(0.042, 0.068, 0.115) * ao;
          vec3 sunDiffuse = baseColor * ndl * (0.14 + 0.86 * dayFactor) * ao;
          vec3 sunWarmRim = vec3(0.95, 0.40, 0.12) * twilight * (0.28 + 0.42 * ndl) * ao;
          vec3 spaceRim = vec3(0.10, 0.36, 0.58) * fresnel * (0.18 + 0.35 * dayFactor);

          vec3 color = baseColor * skyAmbient * 1.9 + sunDiffuse + sunWarmRim + spaceRim;
          color += vec3(0.95, 0.88, 0.78) * spec * 0.30 * dayFactor;

          // Sub-surface scattering glacé contenu (cryo_pole)
          if (vBiomeId > 2.5 && vBiomeId < 3.5) {
            float sss = pow(max(0.0, dot(V, -L + N * 0.45)), 3.2) * 0.22 + twilight * 0.14;
            color += vec3(0.20, 0.52, 0.76) * sss * ao;
          }

          // Reflets cristallins iridescents (silicon_crater)
          if (vBiomeId > 0.5 && vBiomeId < 1.5) {
            float vein = smoothstep(0.68, 0.86, ridgedFbm(pSample * 2.6));
            color += vec3(0.18, 0.56, 0.88) * vein * (0.14 + 0.35 * spec + 0.18 * dayFactor);
          }

          // Fissures magmatiques ridged-FBM vivantes (geothermal_rift)
          if (vBiomeId > 1.5 && vBiomeId < 2.5) {
            float crack = smoothstep(0.64, 0.86, ridgedFbm(pSample * 3.0 + vec3(0.0, uTime * 0.05, uTime * 0.03)));
            float pulse = 0.78 + 0.22 * sin(uTime * 1.9 + vTileId * 1.3);
            vec3 lavaCol = mix(vec3(1.1, 0.16, 0.0), vec3(1.9, 0.92, 0.14), smoothstep(0.76, 0.92, crack));
            color += lavaCol * crack * pulse * (1.0 - smoothstep(0.78, 1.0, vEdgeFactor) * 0.5);
          }

          // Activité nocturne industrielle subtile sur les tuiles bâties
          float nightFactor = smoothstep(0.16, -0.18, sunDotCenter);
          if (builtFlag > 0.5) {
            float padGlow = smoothstep(0.45, 0.05, vEdgeFactor) * nightFactor;
            color += vec3(0.0, 0.65, 0.85) * padGlow * 0.22;
            color += vec3(1.0, 0.68, 0.18) * smoothstep(0.72, 0.9, vEdgeFactor) * (0.18 + 0.24 * nightFactor);
          }

          // Lueur de surchauffe locale en mode standard
          if (uOverlayMode == 0 && heat > 0.52) {
            color += vec3(1.65, 0.20, 0.06) * (heat - 0.52) * 0.85;
          }

          // 4 Modes d'Overlay tactiques
          if (uOverlayMode == 1) {
            color = mix(color * 0.22, heatGradient(heat), 0.84);
          } else if (uOverlayMode == 2) {
            vec3 pCol = pEff < 0.05
              ? vec3(0.12, 0.16, 0.22)
              : pEff < 0.6
                ? vec3(1.3, 0.28, 0.08)
                : pEff < 0.88
                  ? vec3(1.15, 0.76, 0.06)
                  : vec3(0.0, 1.15, 0.86);
            color = mix(color * 0.22, pCol, 0.78);
          } else if (uOverlayMode == 3) {
            color = mix(getBiomeColor(vBiomeId, nMacro, 0.5) * 1.25, color, 0.25);
          }

          // Liseré technique hexagonal très net entre tuiles
          float gridLine = smoothstep(0.86, 0.985, vEdgeFactor);
          color = mix(color, vec3(0.02, 0.04, 0.07), gridLine * 0.58);

          // Surbrillance sélection / hover HDR nette
          if (selectState > 0.75) {
            float pulse = 0.75 + 0.25 * sin(uTime * 5.2);
            color += vec3(0.0, 1.75, 2.0) * (0.14 + gridLine * 0.88) * pulse;
          } else if (selectState > 0.35) {
            color += vec3(0.0, 1.1, 1.35) * (0.08 + gridLine * 0.42);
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
    const aos: number[] = [];

    const pushVertex = (
      px: number, py: number, pz: number,
      nx: number, ny: number, nz: number,
      u: number, v: number,
      tid: number, bid: number, edge: number,
      cn: [number, number, number], ao: number
    ) => {
      positions.push(px, py, pz);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
      tileIds.push(tid);
      biomeIds.push(bid);
      edgeFactors.push(edge);
      centerNormals.push(cn[0], cn[1], cn[2]);
      aos.push(ao);
    };

    const skirtRadius = radius - 0.18;

    for (const tile of tiles) {
      const topR = radius + tile.altitude;
      const bevelR = topR - 0.042;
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
        const ix = cn[0] * 0.072 + vx * 0.928;
        const iy = cn[1] * 0.072 + vy * 0.928;
        const iz = cn[2] * 0.072 + vz * 0.928;
        const ilen = Math.hypot(ix, iy, iz) || 1;
        innerVerts.push([(ix / ilen) * topR, (iy / ilen) * topR, (iz / ilen) * topR]);
        outerVerts.push([vx * bevelR, vy * bevelR, vz * bevelR]);
        bottomVerts.push([vx * skirtRadius, vy * skirtRadius, vz * skirtRadius]);
      }

      for (let i = 0; i < k; i++) {
        const ni = (i + 1) % k;
        const a0 = (i / k) * Math.PI * 2;
        const a1 = ((i + 1) / k) * Math.PI * 2;

        // Face supérieure (AO maximal au centre, léger assombrissement en périphérie)
        pushVertex(cx, cy, cz, cn[0], cn[1], cn[2], 0.5, 0.5, tile.id, bid, 0.0, cn, 1.0);
        pushVertex(
          innerVerts[i][0], innerVerts[i][1], innerVerts[i][2],
          cn[0], cn[1], cn[2],
          0.5 + Math.cos(a0) * 0.45, 0.5 + Math.sin(a0) * 0.45,
          tile.id, bid, 0.85, cn, 0.92
        );
        pushVertex(
          innerVerts[ni][0], innerVerts[ni][1], innerVerts[ni][2],
          cn[0], cn[1], cn[2],
          0.5 + Math.cos(a1) * 0.45, 0.5 + Math.sin(a1) * 0.45,
          tile.id, bid, 0.85, cn, 0.92
        );

        // Chanfrein biseauté (capte un beau liseré de soleil)
        const b1 = innerVerts[i];
        const b2 = innerVerts[ni];
        const o1 = outerVerts[i];
        const o2 = outerVerts[ni];
        const bn = computeFaceNormal(b1, o1, o2);
        pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn, 0.88);
        pushVertex(o1[0], o1[1], o1[2], bn[0], bn[1], bn[2], 0, 1, tile.id, bid, 1.0, cn, 0.62);
        pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn, 0.62);

        pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn, 0.88);
        pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn, 0.62);
        pushVertex(b2[0], b2[1], b2[2], bn[0], bn[1], bn[2], 1, 0, tile.id, bid, 0.9, cn, 0.88);

        // Jupe latérale fermée (AO profond en bas)
        const d1 = bottomVerts[i];
        const d2 = bottomVerts[ni];
        const sn = computeFaceNormal(o1, d1, d2);
        pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn, 0.62);
        pushVertex(d1[0], d1[1], d1[2], sn[0], sn[1], sn[2], 0, 1, tile.id, bid, 1.0, cn, 0.25);
        pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn, 0.25);

        pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn, 0.62);
        pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn, 0.25);
        pushVertex(o2[0], o2[1], o2[2], sn[0], sn[1], sn[2], 1, 0, tile.id, bid, 1.0, cn, 0.62);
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
    geo.setAttribute('aAo', new THREE.Float32BufferAttribute(aos, 1));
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
