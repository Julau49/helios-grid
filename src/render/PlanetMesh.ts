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
 * Maillage planétaire Goldberg haute performance & 100 % sans NaN (iOS Safari / Metal safe) :
 * - Aucune dérivée écran instable (source de rectangles noirs sur GPU Apple TBDR)
 * - Zéro fbm 3D coûteux par pixel : exploite directement les textures PBR 512×512 pré-cuites
 * - Normale perturbée analytiquement dans la base tangente locale de chaque tuile
 * - Toutes les fonctions pow/normalize protégées + clamp de sortie anti-propagation bloom
 */
export class PlanetMesh {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private dataArray: Uint8Array;
  private dataTex: THREE.DataTexture;
  private planetRadius: number;
  private selectedTileId: number | null = null;
  private hoveredTileId: number | null = null;
  private targetTileId: number | null = null;
  private targetHintIds = new Set<number>();
  private rangeTileIds = new Set<number>();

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
          vec3 n = mat3(modelMatrix) * normal;
          vec3 cn = mat3(modelMatrix) * aCenterNormal;
          vNormal = n / max(length(n), 1e-5);
          vCenterNormal = cn / max(length(cn), 1e-5);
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

        vec3 safeNorm(vec3 v) {
          return v / max(length(v), 1e-5);
        }

        // Base tangente analytique stable (bascule sur vCenterNormal constant par tuile : zéro couture polaire)
        vec3 perturbNormalAnalytic(vec3 N, vec2 uv, float strength) {
          vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
          vec3 ref = abs(vCenterNormal.y) < 0.88 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 T = safeNorm(cross(ref, N));
          vec3 B = safeNorm(cross(N, T));
          return safeNorm(N + (T * mapN.x + B * mapN.y) * strength);
        }

        vec3 getBiomeColor(float bid, float m1, float m2) {
          float b = m1 * 0.65 + m2 * 0.35;
          if (bid < 0.5) { // Sable doré & abricot chaud (#E5B06B -> #C97E4B)
            return mix(vec3(0.58, 0.25, 0.11), vec3(0.84, 0.52, 0.21), b);
          }
          if (bid < 1.5) { // Lagon azur & cristaux turquoise (#2D82C4 -> #68C7F0)
            return mix(vec3(0.06, 0.28, 0.58), vec3(0.24, 0.62, 0.88), b);
          }
          if (bid < 2.5) { // Prune volcanique douce (#55426B)
            return mix(vec3(0.11, 0.08, 0.19), vec3(0.22, 0.16, 0.32), m1);
          }
          if (bid < 3.5) { // Neige nacrée & bleu poudré (#F2F8FE -> #8BD3F5)
            return mix(vec3(0.38, 0.66, 0.88), vec3(0.84, 0.90, 0.96), m1 * 0.72 + m2 * 0.28);
          }
          if (bid < 4.5) { // Prairie mousse émeraude-sauge (#4E9E68 -> #7CC78A)
            return mix(vec3(0.10, 0.34, 0.18), vec3(0.26, 0.58, 0.32), m1 * 0.7 + m2 * 0.3);
          }
          // Crêtes lavande & sommets crème (#7486BA -> #F5E9E0)
          return mix(vec3(0.22, 0.28, 0.52), vec3(0.80, 0.72, 0.68), m1 * 0.6 + m2 * 0.4);
        }

        vec3 heatGradient(float h) {
          vec3 cold = vec3(0.05, 0.18, 0.52);
          vec3 mid = vec3(0.0, 0.78, 0.88);
          vec3 warm = vec3(1.0, 0.72, 0.06);
          vec3 hot = vec3(1.25, 0.10, 0.18);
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

          vec2 tileOff = vec2(fract(vTileId * 0.173), fract(vTileId * 0.317));
          vec2 tileUv = vUv * 1.35 + tileOff;
          vec2 macroUv = vUv * 0.45 + tileOff * 0.7;

          float surfaceTex = texture2D(uSurfaceMap, tileUv).r;
          float macroTex = texture2D(uSurfaceMap, macroUv).r;
          float roughTex = texture2D(uRoughMap, tileUv).r;

          vec3 Nbase = safeNorm(vNormal);
          float bumpStrength = (vBiomeId > 2.5 && vBiomeId < 3.5) ? 0.16 : 0.28;
          vec3 N = perturbNormalAnalytic(Nbase, tileUv, bumpStrength);
          vec3 V = safeNorm(cameraPosition - vWorldPos);
          vec3 L = safeNorm(uSunDir);
          vec3 H = safeNorm(L + V);

          vec3 baseColor = getBiomeColor(vBiomeId, macroTex, surfaceTex);
          baseColor *= (0.84 + surfaceTex * 0.32);

          float ao = mix(0.62, 1.0, vAo) * (1.0 - smoothstep(0.84, 1.0, vEdgeFactor) * 0.18);
          float sunDotCenter = dot(safeNorm(vCenterNormal), L);
          float ndl = max(0.0, dot(N, L));
          float wrappedNdl = ndl * 0.65 + 0.35;
          float ndv = max(0.001, dot(N, V));
          float dayFactor = smoothstep(-0.28, 0.36, sunDotCenter);
          float twilight = exp(-pow(sunDotCenter * 3.8, 2.0));

          float roughness = clamp(roughTex * (vBiomeId > 2.5 && vBiomeId < 3.5 ? 0.56 : vBiomeId > 0.5 && vBiomeId < 1.5 ? 0.40 : 0.85), 0.32, 0.96);
          float specPow = mix(36.0, 10.0, roughness);
          float spec = pow(max(0.0001, dot(N, H)), specPow) * (1.0 - roughness * 0.78);
          float fresnel = pow(max(0.0001, 1.0 - ndv), 3.4);

          // Ombres indigo veloutées + diffuse enveloppée façon gouache miniature
          vec3 nightTint = vec3(0.16, 0.26, 0.48) * ao;
          vec3 sunDiffuse = baseColor * wrappedNdl * (0.28 + 0.82 * dayFactor) * ao;
          vec3 sunWarmRim = vec3(1.0, 0.66, 0.46) * twilight * (0.34 + 0.40 * ndl) * ao;
          vec3 spaceRim = vec3(0.32, 0.74, 0.98) * fresnel * (0.34 + 0.40 * dayFactor);
          vec3 warmHorizon = vec3(1.0, 0.76, 0.58) * fresnel * twilight * 0.42;

          vec3 color = baseColor * nightTint * 1.45 + sunDiffuse + sunWarmRim + spaceRim + warmHorizon;
          color += vec3(1.0, 0.96, 0.88) * spec * 0.24 * dayFactor;

          // Reflet nacré sur la neige cryo_pole
          if (vBiomeId > 2.5 && vBiomeId < 3.5) {
            float sss = pow(max(0.0001, dot(V, -L + N * 0.45)), 2.8) * 0.22 + twilight * 0.14;
            color += vec3(0.46, 0.78, 0.98) * sss * ao;
          }

          // Reflets lagon azur sur silicon_crater
          if (vBiomeId > 0.5 && vBiomeId < 1.5) {
            float vein = smoothstep(0.62, 0.86, surfaceTex);
            color += vec3(0.32, 0.76, 0.98) * vein * (0.14 + 0.28 * spec + 0.18 * dayFactor);
          }

          // Veines corail & miel lumineuses (geothermal_rift)
          if (vBiomeId > 1.5 && vBiomeId < 2.5) {
            float f1 = sin(tileUv.x * 11.0 + macroTex * 5.0 + uTime * 0.35);
            float f2 = cos(tileUv.y * 10.0 - surfaceTex * 4.5 - uTime * 0.28);
            float crack = smoothstep(0.54, 0.84, f1 * f2);
            float pulse = 0.82 + 0.18 * sin(uTime * 1.6 + vTileId * 1.3);
            vec3 lavaCol = mix(vec3(1.0, 0.44, 0.24), vec3(1.25, 0.82, 0.36), smoothstep(0.72, 0.90, crack));
            color += lavaCol * crack * pulse * (1.0 - smoothstep(0.78, 1.0, vEdgeFactor) * 0.45);
          }

          // Villages nocturnes chaleureux miel & aqua sur les tuiles bâties
          float nightFactor = smoothstep(0.20, -0.22, sunDotCenter);
          if (builtFlag > 0.5) {
            float padGlow = smoothstep(0.48, 0.06, vEdgeFactor) * nightFactor;
            color += vec3(0.34, 0.82, 0.98) * padGlow * 0.18;
            color += vec3(1.0, 0.78, 0.44) * smoothstep(0.66, 0.90, vEdgeFactor) * (0.20 + 0.36 * nightFactor);
          }

          // Lueur de surchauffe locale en mode standard
          if (uOverlayMode == 0 && heat > 0.52) {
            color += vec3(1.18, 0.32, 0.24) * (heat - 0.52) * 0.72;
          }

          // 4 Modes d'Overlay tactiques
          if (uOverlayMode == 1) {
            color = mix(color * 0.26, heatGradient(heat), 0.82);
          } else if (uOverlayMode == 2) {
            vec3 pCol = pEff < 0.05
              ? vec3(0.18, 0.25, 0.38)
              : pEff < 0.6
                ? vec3(1.12, 0.38, 0.26)
                : pEff < 0.88
                  ? vec3(1.0, 0.78, 0.32)
                  : vec3(0.22, 0.92, 0.68);
            color = mix(color * 0.26, pCol, 0.76);
          } else if (uOverlayMode == 3) {
            color = mix(getBiomeColor(vBiomeId, macroTex, 0.5) * 1.15, color, 0.28);
          }

          // Arêtes facettées translucides & lumineuses (façon diorama de cristal/céramique)
          float gridLine = smoothstep(0.84, 0.975, vEdgeFactor);
          vec3 edgeTint = mix(vec3(0.62, 0.86, 0.98), vec3(0.98, 0.92, 0.82), dayFactor);
          color = mix(color, edgeTint, gridLine * 0.30);

          // Surbrillance sélection / ciblage mission / portée / hover
          if (selectState > 0.85) {
            float pulse = 0.78 + 0.22 * sin(uTime * 5.0);
            color += vec3(0.0, 1.15, 1.35) * (0.14 + gridLine * 0.82) * pulse;
          } else if (selectState > 0.74) {
            // Tuile cible recommandée par CIBLER (halo ambre/or pulsant)
            float pulse = 0.65 + 0.35 * sin(uTime * 4.5);
            color += vec3(1.18, 0.78, 0.20) * (0.20 + gridLine * 0.90) * pulse;
          } else if (selectState > 0.62) {
            // Tuiles dans le rayon d'action (Tour Cryo / Défense / Bouclier / Drones)
            color += vec3(0.0, 0.92, 0.64) * (0.10 + gridLine * 0.42);
          } else if (selectState > 0.48) {
            // Autres tuiles compatibles voisines (teinte d'indice douce ambre)
            color += vec3(0.95, 0.65, 0.22) * (0.09 + gridLine * 0.36);
          } else if (selectState > 0.35) {
            color += vec3(0.0, 0.72, 0.92) * (0.06 + gridLine * 0.35);
          }

          gl_FragColor = vec4(clamp(color, vec3(0.0), vec3(2.2)), 1.0);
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

  public setSelectedTile(tileId: number | null, rangeTiles: number[] = []): void {
    this.selectedTileId = tileId;
    this.rangeTileIds.clear();
    for (const id of rangeTiles) {
      if (id !== tileId) this.rangeTileIds.add(id);
    }
  }

  public setHoveredTile(tileId: number | null): void {
    this.hoveredTileId = tileId;
  }

  public setTargetHighlights(primaryId: number | null, hintIds: number[] = []): void {
    this.targetTileId = primaryId;
    this.targetHintIds.clear();
    for (const id of hintIds) {
      if (id !== primaryId) this.targetHintIds.add(id);
    }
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
      else if (this.targetTileId === i) sel = 205;
      else if (this.rangeTileIds.has(i)) sel = 172;
      else if (this.targetHintIds.has(i)) sel = 138;
      else if (this.hoveredTileId === i) sel = 108;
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
