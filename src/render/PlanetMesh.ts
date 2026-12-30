import * as THREE from 'three';
import type { BiomeId, OverlayMode, PowerGridSnapshot, TileData } from '../engine/types';
import { getProceduralTextures } from './ProceduralTextures';
import { BIOME_PALETTE, STYLIZED_LIGHTING_GLSL, STYLIZED_NOISE_GLSL } from './StylizedShader';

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

export const PLANET_VERTEX_SHADER = /* glsl */ `
  precision highp float;
  attribute float aTileId;
  attribute float aBiomeId;
  attribute float aEdgeFactor;
  attribute vec3 aCenterNormal;
  attribute vec3 aLocalPos;
  attribute float aAo;
  attribute vec3 aNeighborBiomeColor;
  attribute float aNeighborIsWater;
  attribute float aNeighborIsGeo;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vCenterNormal;
  varying vec3 vLocalDir;
  varying vec2 vUv;
  varying float vTileId;
  varying float vBiomeId;
  varying float vEdgeFactor;
  varying float vAo;
  varying vec3 vNeighborBiomeColor;
  varying float vNeighborIsWater;
  varying float vNeighborIsGeo;

  void main() {
    vec3 n = mat3(modelMatrix) * normal;
    vec3 cn = mat3(modelMatrix) * aCenterNormal;
    float nLen = length(n);
    float cnLen = length(cn);
    float lLen = length(aLocalPos);
    vNormal = nLen > 0.0001 ? n / nLen : vec3(0.0, 1.0, 0.0);
    vCenterNormal = cnLen > 0.0001 ? cn / cnLen : vec3(0.0, 1.0, 0.0);
    vLocalDir = lLen > 0.0001 ? aLocalPos / lLen : vec3(0.0, 1.0, 0.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vUv = uv;
    vTileId = aTileId;
    vBiomeId = aBiomeId;
    vEdgeFactor = aEdgeFactor;
    vAo = aAo;
    vNeighborBiomeColor = aNeighborBiomeColor;
    vNeighborIsWater = aNeighborIsWater;
    vNeighborIsGeo = aNeighborIsGeo;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANET_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uSunDir;
  uniform int uOverlayMode;
  uniform sampler2D uTileData;
  uniform sampler2D uCloudMap;
  uniform float uTime;
  uniform float uGlobalHeat;
  uniform float uStormFactor;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vCenterNormal;
  varying vec3 vLocalDir;
  varying vec2 vUv;
  varying float vTileId;
  varying float vBiomeId;
  varying float vEdgeFactor;
  varying float vAo;
  varying vec3 vNeighborBiomeColor;
  varying float vNeighborIsWater;
  varying float vNeighborIsGeo;

  ${STYLIZED_NOISE_GLSL}
  ${STYLIZED_LIGHTING_GLSL}

  vec3 toLinear(vec3 c) {
    return pow(max(c, vec3(0.0001)), vec3(2.2));
  }

  vec3 getOverlayBiomeColor(float bid) {
    if (bid < 0.5) return vec3(${BIOME_PALETTE.regolith.base.map((v) => v.toFixed(3)).join(', ')});
    if (bid < 1.5) return vec3(${BIOME_PALETTE.silicon_crater.base.map((v) => v.toFixed(3)).join(', ')});
    if (bid < 2.5) return vec3(${BIOME_PALETTE.geothermal_rift.secondary.map((v) => v.toFixed(3)).join(', ')});
    if (bid < 3.5) return vec3(${BIOME_PALETTE.cryo_pole.base.map((v) => v.toFixed(3)).join(', ')});
    if (bid < 4.5) return vec3(${BIOME_PALETTE.basalt_plateau.base.map((v) => v.toFixed(3)).join(', ')});
    return vec3(${BIOME_PALETTE.stratosphere_peak.base.map((v) => v.toFixed(3)).join(', ')});
  }

  vec3 heatGradient(float h) {
    vec3 cold = vec3(0.18, 0.42, 0.78);
    vec3 mid = vec3(0.32, 0.80, 0.86);
    vec3 warm = vec3(0.98, 0.74, 0.34);
    vec3 hot = vec3(0.96, 0.34, 0.32);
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

    vec3 N = safeNormalize(vNormal);
    vec3 CN = safeNormalize(vCenterNormal);
    vec3 V = safeNormalize(cameraPosition - vWorldPos);
    vec3 L = safeNormalize(uSunDir);
    vec3 pDir = safeNormalize(vLocalDir);

    float sunDotCenter = dot(CN, L);
    float dayFactor = smoothstep(-0.24, 0.38, sunDotCenter);
    float nightFactor = smoothstep(0.18, -0.24, sunDotCenter);
    float camDist = length(cameraPosition - vWorldPos);
    float grainFade = 1.0 - smoothstep(14.0, 32.0, camDist);

    // Ombre portée douce des nuages dérivant lentement le long de -uSunDir côté jour
    vec3 shadowDir = safeNormalize(pDir - L * 0.045);
    float cLon = atan(shadowDir.z, shadowDir.x) * 0.15915494 + 0.5;
    float cLat = clamp(shadowDir.y * 0.5 + 0.5, 0.02, 0.98);
    float cloudAlpha = texture2D(uCloudMap, vec2(fract(cLon - uTime * 0.012), cLat)).a;
    float cloudShadow = mix(1.0, 0.86, cloudAlpha * dayFactor * 0.85);

    // Variation tonale artisanale par tuile (±3.5 %, effet céramique peinte à la main)
    float tileTone = 1.0 + (hgHash31(CN * 13.7 + vec3(vTileId * 0.37)) - 0.5) * 0.07;

    vec3 albedo = vec3(0.8);
    vec3 emissiveAdd = vec3(0.0);
    float specStrength = 0.08;
    float shininess = 18.0;
    float rimStrength = 0.22;
    vec3 rimColor = vec3(0.62, 0.86, 1.0);

    if (vBiomeId < 0.5) {
      // 1. Sable miel-abricot doux (zéro rayure, zéro fract, dunes larges et soyeuses)
      float m1 = fbm3(pDir * 1.9 + vec3(2.1, 0.7, 1.3));
      float m2 = fbm3(pDir * 4.2 + vec3(m1 * 0.9, -m1 * 0.6, 0.4));
      float dune = 0.5 + 0.5 * sin(dot(pDir, safeNormalize(vec3(0.78, 0.30, 0.54))) * 4.8 + m1 * 2.4);
      float softDune = smoothstep(0.18, 0.82, dune);
      vec3 sandLow = vec3(0.788, 0.588, 0.392);  // #C99664 creux
      vec3 sandMid = vec3(0.890, 0.729, 0.525);  // #E3BA86 corps
      vec3 sandHi = vec3(0.961, 0.878, 0.722);   // #F5E0B8 crête
      vec3 sand = mix(sandLow, sandMid, smoothstep(0.24, 0.76, m1 * 0.65 + m2 * 0.35));
      sand = mix(sand, sandHi, softDune * 0.34);
      albedo = sand;
      specStrength = 0.04;
      shininess = 10.0;
      rimColor = vec3(0.98, 0.89, 0.75);
    } else if (vBiomeId < 1.5) {
      // 2. Lagon céruléen lumineux (eau + caustiques + écume pastel)
      float shore = smoothstep(0.56, 0.92, vEdgeFactor);
      vec3 deepAzur = vec3(0.122, 0.392, 0.651);     // #1F64A6 profond
      vec3 midCerulean = vec3(0.208, 0.620, 0.831);  // #359ED4 moyen
      vec3 shallowTurq = vec3(0.416, 0.816, 0.925);  // #6AD0EC haut-fond
      vec3 baseWater = mix(deepAzur, midCerulean, smoothstep(0.22, 0.78, fbm3(pDir * 5.6)));
      albedo = mix(baseWater, shallowTurq, shore * 0.78);

      vec3 cCoord1 = pDir * 14.5 + vec3(uTime * 0.12, uTime * 0.05, -uTime * 0.09);
      vec3 cCoord2 = pDir * 21.0 + vec3(-uTime * 0.10, uTime * 0.08, uTime * 0.11);
      float caustic = cellCaustic3D(cCoord1) * 0.60 + cellCaustic3D(cCoord2) * 0.40;
      albedo += vec3(0.52, 0.88, 0.96) * smoothstep(0.48, 0.92, caustic) * 0.16;

      // Écume pastel qui respire très lentement près du bord
      float tideWave = 0.5 + 0.5 * sin(uTime * 1.4 + dot(pDir, vec3(7.0)));
      float foamBand = smoothstep(0.84, 0.97, vEdgeFactor) * mix(0.45, 1.0, tideWave);
      albedo = mix(albedo, vec3(0.898, 0.973, 1.0), foamBand * 0.14);

      specStrength = 0.58;
      shininess = 42.0;
      rimStrength = 0.28;
      rimColor = vec3(0.68, 0.92, 1.0);
    } else if (vBiomeId < 2.5) {
      // 3. Basalte prune-velours (~62 %) + rivières continues corail-miel (~38 %)
      vec3 lp = pDir * 6.2;
      float lq = fbm3(lp + vec3(uTime * 0.025, 0.0, -uTime * 0.022));
      float vein = fbm3(lp * 1.45 + vec3(lq * 1.8, -lq * 1.2, uTime * 0.036));
      float ridgeVein = 1.0 - abs(vein * 2.0 - 1.0);
      float flowField = ridgeVein * 0.82 + fbm3(lp * 0.9 + vec3(2.4, -1.7, lq * 0.7)) * 0.22;

      vec3 crustDark = vec3(0.290, 0.231, 0.349);  // #4A3B59
      vec3 crustWarm = vec3(0.388, 0.306, 0.439);  // #634E70
      vec3 crustCol = mix(crustDark, crustWarm, smoothstep(0.26, 0.74, lq));
      float rockWarm = smoothstep(0.56, 0.76, flowField);
      crustCol += vec3(0.46, 0.19, 0.15) * rockWarm * 0.30;

      float riverMask = smoothstep(0.67, 0.82, flowField);
      float heatCore = smoothstep(0.70, 0.97, flowField);

      vec3 lavaBurgundy = vec3(0.561, 0.180, 0.263); // #8F2E43
      vec3 lavaCoral = vec3(0.910, 0.369, 0.212);    // #E85E36
      vec3 lavaApricot = vec3(1.000, 0.620, 0.310);  // #FF9E4F
      vec3 lavaHoney = vec3(1.000, 0.878, 0.541);    // #FFE08A

      vec3 lavaCol = mix(lavaBurgundy, lavaCoral, smoothstep(0.05, 0.38, heatCore));
      lavaCol = mix(lavaCol, lavaApricot, smoothstep(0.36, 0.72, heatCore));
      lavaCol = mix(lavaCol, lavaHoney, smoothstep(0.76, 0.99, heatCore));

      albedo = mix(crustCol, lavaCol * 0.58, riverMask);
      emissiveAdd = clamp(lavaCol * riverMask * 0.68, vec3(0.0), vec3(1.08));

      specStrength = mix(0.06, 0.20, riverMask);
      shininess = 16.0;
      rimColor = vec3(1.0, 0.72, 0.58);
    } else if (vBiomeId < 3.5) {
      // 4. Neige lait-nacré & glace ciel (#99CBEB -> #DCEDF9 -> #F8FBFF)
      float drift = fbm3(pDir * 9.0 + vec3(0.0, 2.3, 1.1));
      vec3 snowShade = vec3(0.600, 0.796, 0.922);  // #99CBEB
      vec3 snowMid = vec3(0.863, 0.929, 0.976);    // #DCEDF9
      vec3 snowBright = vec3(0.973, 0.984, 1.000); // #F8FBFF
      albedo = mix(snowShade, snowMid, smoothstep(0.18, 0.60, drift));
      albedo = mix(albedo, snowBright, smoothstep(0.55, 0.88, drift) * 0.85);
      float sparkle = smoothstep(0.72, 0.88, fbm3(pDir * 29.0)) * dayFactor * smoothstep(0.30, 0.86, dot(N, L));
      emissiveAdd += vec3(0.90, 0.97, 1.0) * sparkle * 0.22;
      specStrength = 0.26;
      shininess = 30.0;
      rimColor = vec3(0.78, 0.94, 1.0);
    } else if (vBiomeId < 4.5) {
      // 5. Prairie sauge-émeraude ensoleillée (#448C63 -> #64B07A -> #A4D48B + fleurs crème)
      float broadMeadow = fbm3(pDir * 3.8);
      float hill = fbm3(pDir * 7.8 + vec3(1.2, 0.5, 2.4));
      vec3 mossDeep = vec3(0.267, 0.549, 0.388);  // #448C63
      vec3 meadow = vec3(0.392, 0.690, 0.478);    // #64B07A
      vec3 limeSun = vec3(0.643, 0.831, 0.545);   // #A4D48B
      albedo = mix(mossDeep, meadow, smoothstep(0.22, 0.74, broadMeadow));
      albedo = mix(albedo, limeSun, smoothstep(0.50, 0.86, hill * 0.6 + broadMeadow * 0.4) * 0.48);
      // Douces mouchetures florales crème/pétale visibles au zoom
      float blossom = smoothstep(0.69, 0.86, fbm3(pDir * 24.0 + vec3(2.1, 6.3, 1.7)));
      float zoomIn = 1.0 - smoothstep(13.0, 26.0, camDist);
      albedo = mix(albedo, vec3(0.965, 0.941, 0.847), blossom * dayFactor * (0.14 + zoomIn * 0.24));
      specStrength = 0.04;
      shininess = 10.0;
      rimColor = vec3(0.70, 0.94, 0.78);
    } else {
      // 6. Ardoise bruyère-lavande (#6772A1 -> #8792BF -> #C4C8E3 + givre #F0ECEE)
      float rockNoise = fbm3(pDir * 5.2);
      float strata = 0.5 + 0.5 * sin(pDir.y * 18.0 + fbm3(pDir * 4.0) * 2.6);
      vec3 lavSlate = vec3(0.404, 0.447, 0.631); // #6772A1
      vec3 lavMid = vec3(0.529, 0.573, 0.749);   // #8792BF
      vec3 lavMist = vec3(0.769, 0.784, 0.890);  // #C4C8E3
      albedo = mix(lavSlate, lavMid, smoothstep(0.20, 0.78, rockNoise));
      albedo = mix(albedo, lavMist, smoothstep(0.42, 0.88, strata) * 0.42);
      float frost = smoothstep(0.76, 0.94, strata * rockNoise) * 0.35;
      albedo = mix(albedo, vec3(0.941, 0.925, 0.933), frost);
      specStrength = 0.06;
      shininess = 14.0;
      rimColor = vec3(0.86, 0.84, 0.96);
    }

    // Variation artisanale par tuile + grain tactile gouache/céramique
    albedo *= tileTone;
    albedo += vec3(paintedGrain(pDir)) * grainFade;

    // Frontières organiques réelles entre biomes (mode standard)
    bool isWater = vBiomeId > 0.5 && vBiomeId < 1.5;
    bool isIce = vBiomeId > 2.5 && vBiomeId < 3.5;
    float borderBlend = smoothstep(0.68, 0.99, vEdgeFactor);
    if (uOverlayMode == 0 && !isWater) {
      if (vNeighborIsWater > 0.5) {
        // Rivage sablonneux pâle côté terre + fin liséré d'écume pastel animé
        float tide = 0.5 + 0.5 * sin(uTime * 1.4 + dot(pDir, vec3(7.0)));
        float beachMask = smoothstep(0.68, 0.92, vEdgeFactor);
        float foamLine = smoothstep(0.88, 0.98, vEdgeFactor) * mix(0.35, 0.92, tide);
        albedo = mix(albedo, vec3(0.941, 0.875, 0.722), beachMask * 0.42);
        albedo = mix(albedo, vec3(0.898, 0.973, 1.000), foamLine * 0.34);
      } else {
        // Fondu doux 22-28 % vers le biome voisin réel (zéro effet jetons découpés)
        albedo = mix(albedo, vNeighborBiomeColor, borderBlend * 0.25);
      }
      if (vNeighborIsGeo > 0.5) {
        // Discret reflet chaud rose-corail reçu d'une faille géothermique voisine
        emissiveAdd += vec3(1.00, 0.56, 0.44) * smoothstep(0.64, 0.98, vEdgeFactor) * 0.16;
      }
    }

    float ao = mix(0.90, 1.0, vAo);
    vec3 color = applyDioramaLight(
      toLinear(clamp(albedo, vec3(0.02), vec3(1.0))),
      N,
      V,
      L,
      specStrength,
      shininess,
      rimStrength * 0.58,
      toLinear(rimColor),
      ao
    );
    color *= cloudShadow;
    color += toLinear(clamp(emissiveAdd, vec3(0.0), vec3(1.12))) * 0.92;

    // Lueur douce de village nocturne miel rayonnant depuis les tuiles bâties
    if (builtFlag > 0.5) {
      float lanternGlow = smoothstep(0.68, 0.08, vEdgeFactor) * nightFactor;
      color += toLinear(vec3(1.0, 0.83, 0.50)) * lanternGlow * 0.28;
      color += toLinear(vec3(0.46, 0.84, 0.98)) * smoothstep(0.72, 0.94, vEdgeFactor) * nightFactor * 0.10;
    }

    // Anneau corail fin & pulsant en cas de surchauffe locale (mode standard)
    if (uOverlayMode == 0 && heat > 0.56) {
      float heatLvl = clamp((heat - 0.56) / 0.44, 0.0, 1.0);
      float hPulse = 0.65 + 0.35 * sin(uTime * 4.2 + vTileId);
      float hRing = smoothstep(0.70, 0.88, vEdgeFactor) * (1.0 - smoothstep(0.95, 1.0, vEdgeFactor));
      color = mix(color, toLinear(vec3(0.98, 0.42, 0.34)), hRing * heatLvl * hPulse * 0.82);
    }

    // 4 Modes d'Overlay tactiques
    if (uOverlayMode == 1) {
      color = mix(color * 0.30, toLinear(heatGradient(heat)), 0.80);
    } else if (uOverlayMode == 2) {
      vec3 pCol = pEff < 0.05
        ? vec3(0.24, 0.31, 0.46)
        : pEff < 0.6
          ? vec3(0.96, 0.44, 0.36)
          : pEff < 0.88
            ? vec3(0.98, 0.78, 0.40)
            : vec3(0.36, 0.86, 0.66);
      color = mix(color * 0.30, toLinear(pCol), 0.74);
    } else if (uOverlayMode == 3) {
      color = mix(toLinear(getOverlayBiomeColor(vBiomeId)) * 1.05, color, 0.26);
    }

    // Arêtes d'hexagones unifiées, sans fissures ni néon
    float gridLine = smoothstep(0.87, 0.98, vEdgeFactor);
    if (isWater) {
      float softEdge = smoothstep(0.85, 0.97, vEdgeFactor);
      color = mix(color, toLinear(vec3(0.82, 0.94, 0.99)), softEdge * 0.11);
    } else if (isIce) {
      float softEdge = smoothstep(0.85, 0.97, vEdgeFactor);
      color = mix(color, toLinear(vec3(0.88, 0.95, 0.99)), softEdge * 0.09);
    } else {
      vec3 edgeTone = mix(color * 0.90, color * 1.04 + vec3(0.012), dayFactor);
      color = mix(color, edgeTone, gridLine * 0.12);
    }
    if (uOverlayMode == 0 && vEdgeFactor > 0.95) {
      vec3 skirtTarget = isWater ? albedo : mix(albedo, vNeighborBiomeColor, 0.36);
      color = mix(color, toLinear(clamp(skirtTarget, vec3(0.02), vec3(1.0))) * 0.88, (vEdgeFactor - 0.95) * 3.0);
    }

    // Surbrillance sélection / ciblage mission / portée / hover
    if (selectState > 0.85) {
      float pulse = 0.78 + 0.22 * sin(uTime * 5.0);
      color += toLinear(vec3(0.38, 0.88, 1.0)) * (0.16 + gridLine * 0.72) * pulse;
    } else if (selectState > 0.74) {
      float pulse = 0.65 + 0.35 * sin(uTime * 4.5);
      color += toLinear(vec3(0.98, 0.80, 0.36)) * (0.20 + gridLine * 0.80) * pulse;
    } else if (selectState > 0.62) {
      color += toLinear(vec3(0.42, 0.88, 0.68)) * (0.10 + gridLine * 0.42);
    } else if (selectState > 0.48) {
      color += toLinear(vec3(0.96, 0.75, 0.38)) * (0.09 + gridLine * 0.36);
    } else if (selectState > 0.35) {
      color += toLinear(vec3(0.50, 0.86, 0.98)) * (0.06 + gridLine * 0.32);
    }

    color = applyMoodGrade(color, sunDotCenter, uGlobalHeat, uStormFactor);
    gl_FragColor = vec4(clamp(color, vec3(0.0), vec3(1.45)), 1.0);
  }
`;

/** Géométrie prismatique Goldberg exportée pour vérification unitaire anti-NaN et attributs. */
export function buildGoldbergPrismGeometry(tiles: TileData[], radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const tileIds: number[] = [];
  const biomeIds: number[] = [];
  const edgeFactors: number[] = [];
  const centerNormals: number[] = [];
  const localPositions: number[] = [];
  const aos: number[] = [];
  const neighborColors: number[] = [];
  const neighborIsWater: number[] = [];
  const neighborIsGeo: number[] = [];

  const pushVertex = (
    px: number, py: number, pz: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    tid: number, bid: number, edge: number,
    cn: [number, number, number], ao: number,
    rgb: [number, number, number],
    nbRgb: [number, number, number],
    nbWater: number,
    nbGeo: number
  ) => {
    positions.push(px, py, pz);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    colors.push(rgb[0] * ao, rgb[1] * ao, rgb[2] * ao);
    tileIds.push(tid);
    biomeIds.push(bid);
    edgeFactors.push(edge);
    centerNormals.push(cn[0], cn[1], cn[2]);
    localPositions.push(px, py, pz);
    aos.push(ao);
    neighborColors.push(nbRgb[0], nbRgb[1], nbRgb[2]);
    neighborIsWater.push(nbWater);
    neighborIsGeo.push(nbGeo);
  };

  const skirtRadius = radius - 0.18;

  for (const tile of tiles) {
    const topR = radius + tile.altitude;
    const centerTopR = topR + 0.011;
    const bevelR = topR - 0.036;
    const bid = BIOME_ID_MAP[tile.biome];
    const rgb = BIOME_PALETTE[tile.biome].base;
    const cn = tile.normal;
    const cx = cn[0] * centerTopR;
    const cy = cn[1] * centerTopR;
    const cz = cn[2] * centerTopR;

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

      // Identifier le voisin réel partageant cette arête (dot max avec le milieu d'arête)
      const mx = (innerVerts[i][0] + innerVerts[ni][0]) * 0.5;
      const my = (innerVerts[i][1] + innerVerts[ni][1]) * 0.5;
      const mz = (innerVerts[i][2] + innerVerts[ni][2]) * 0.5;
      const mLen = Math.hypot(mx, my, mz) || 1;
      const mnx = mx / mLen;
      const mny = my / mLen;
      const mnz = mz / mLen;

      let bestNb = tile;
      let bestDot = -2;
      for (const nbId of tile.neighbors) {
        const cand = tiles[nbId];
        if (!cand) continue;
        const d = cand.normal[0] * mnx + cand.normal[1] * mny + cand.normal[2] * mnz;
        if (d > bestDot) {
          bestDot = d;
          bestNb = cand;
        }
      }
      const nbRgb = BIOME_PALETTE[bestNb.biome].base;
      const nbWater = bestNb.biome === 'silicon_crater' ? 1.0 : 0.0;
      const nbGeo = bestNb.biome === 'geothermal_rift' ? 1.0 : 0.0;

      // Triangle supérieur légèrement bombé (+0.011 au centre)
      pushVertex(cx, cy, cz, cn[0], cn[1], cn[2], 0.5, 0.5, tile.id, bid, 0.0, cn, 0.98, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(
        innerVerts[i][0], innerVerts[i][1], innerVerts[i][2],
        cn[0], cn[1], cn[2],
        0.5 + Math.cos(a0) * 0.45, 0.5 + Math.sin(a0) * 0.45,
        tile.id, bid, 0.85, cn, 0.95, rgb, nbRgb, nbWater, nbGeo
      );
      pushVertex(
        innerVerts[ni][0], innerVerts[ni][1], innerVerts[ni][2],
        cn[0], cn[1], cn[2],
        0.5 + Math.cos(a1) * 0.45, 0.5 + Math.sin(a1) * 0.45,
        tile.id, bid, 0.85, cn, 0.95, rgb, nbRgb, nbWater, nbGeo
      );

      const b1 = innerVerts[i];
      const b2 = innerVerts[ni];
      const o1 = outerVerts[i];
      const o2 = outerVerts[ni];
      const bn = computeFaceNormal(b1, o1, o2);
      pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn, 0.94, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(o1[0], o1[1], o1[2], bn[0], bn[1], bn[2], 0, 1, tile.id, bid, 1.0, cn, 0.90, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn, 0.90, rgb, nbRgb, nbWater, nbGeo);

      pushVertex(b1[0], b1[1], b1[2], bn[0], bn[1], bn[2], 0, 0, tile.id, bid, 0.9, cn, 0.94, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(o2[0], o2[1], o2[2], bn[0], bn[1], bn[2], 1, 1, tile.id, bid, 1.0, cn, 0.90, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(b2[0], b2[1], b2[2], bn[0], bn[1], bn[2], 1, 0, tile.id, bid, 0.9, cn, 0.94, rgb, nbRgb, nbWater, nbGeo);

      const d1 = bottomVerts[i];
      const d2 = bottomVerts[ni];
      const sn = computeFaceNormal(o1, d1, d2);
      pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn, 0.85, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(d1[0], d1[1], d1[2], sn[0], sn[1], sn[2], 0, 1, tile.id, bid, 1.0, cn, 0.80, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn, 0.80, rgb, nbRgb, nbWater, nbGeo);

      pushVertex(o1[0], o1[1], o1[2], sn[0], sn[1], sn[2], 0, 0, tile.id, bid, 1.0, cn, 0.85, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(d2[0], d2[1], d2[2], sn[0], sn[1], sn[2], 1, 1, tile.id, bid, 1.0, cn, 0.80, rgb, nbRgb, nbWater, nbGeo);
      pushVertex(o2[0], o2[1], o2[2], sn[0], sn[1], sn[2], 1, 0, tile.id, bid, 1.0, cn, 0.85, rgb, nbRgb, nbWater, nbGeo);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aTileId', new THREE.Float32BufferAttribute(tileIds, 1));
  geo.setAttribute('aBiomeId', new THREE.Float32BufferAttribute(biomeIds, 1));
  geo.setAttribute('aEdgeFactor', new THREE.Float32BufferAttribute(edgeFactors, 1));
  geo.setAttribute('aCenterNormal', new THREE.Float32BufferAttribute(centerNormals, 3));
  geo.setAttribute('aLocalPos', new THREE.Float32BufferAttribute(localPositions, 3));
  geo.setAttribute('aAo', new THREE.Float32BufferAttribute(aos, 1));
  geo.setAttribute('aNeighborBiomeColor', new THREE.Float32BufferAttribute(neighborColors, 3));
  geo.setAttribute('aNeighborIsWater', new THREE.Float32BufferAttribute(neighborIsWater, 1));
  geo.setAttribute('aNeighborIsGeo', new THREE.Float32BufferAttribute(neighborIsGeo, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Maillage planétaire Goldberg « Carte Postale Solaire » (v7.0) :
 * - Transitions organiques réelles par voisin (rivage/écume, fondu 25 %, lueur volcanique)
 * - Variation tonale artisanale (±3.5 %), bombement +0.011, grain tactile gouache
 * - Filet anti-disparition : bascule sur MeshLambertMaterial vertexColors si erreur GPU
 */
export class PlanetMesh {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private fallbackMaterial: THREE.MeshLambertMaterial;
  private usedFallback = false;
  private programChecked = false;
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

    const geo = buildGoldbergPrismGeometry(tiles, planetRadius);
    const atlas = getProceduralTextures();

    this.fallbackMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
      transparent: false,
      depthWrite: true,
    });

    this.material = new THREE.ShaderMaterial({
      side: THREE.FrontSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uOverlayMode: { value: 0 },
        uTileData: { value: this.dataTex },
        uCloudMap: { value: atlas.clouds },
        uTime: { value: 0 },
        uGlobalHeat: { value: 0.2 },
        uStormFactor: { value: 0 },
      },
      vertexShader: PLANET_VERTEX_SHADER,
      fragmentShader: PLANET_FRAGMENT_SHADER,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'HeliosPlanet';
    this.mesh.visible = true;
    this.mesh.renderOrder = 0;
  }

  /** Vérifie le link GLSL réel après premier rendu et bascule sur fallback vertexColors si erreur GPU. */
  public verifyCompiled(renderer: THREE.WebGLRenderer): void {
    if (this.programChecked || this.usedFallback) return;
    const matProps = renderer.properties.get(this.material) as {
      programs?: Map<string, { program?: WebGLProgram; diagnostics?: { runnable?: boolean; programLog?: string } }>;
      currentProgram?: { program?: WebGLProgram; diagnostics?: { runnable?: boolean; programLog?: string } };
    };
    const candidates = matProps.programs
      ? Array.from(matProps.programs.values())
      : matProps.currentProgram
        ? [matProps.currentProgram]
        : [];
    if (candidates.length === 0) return;

    this.programChecked = true;
    const gl = renderer.getContext();
    for (const p of candidates) {
      const ok = p.program ? Boolean(gl.getProgramParameter(p.program, gl.LINK_STATUS)) : p.diagnostics?.runnable !== false;
      if (!ok) {
        const log = p.program
          ? gl.getProgramInfoLog(p.program) ?? 'LINK_STATUS false'
          : p.diagnostics?.programLog ?? 'Shader compilation failed';
        console.error('[PlanetMesh] Erreur shader détectée — bascule fallback MeshLambertMaterial:', log);
        this.usedFallback = true;
        this.mesh.material = this.fallbackMaterial;
        break;
      }
    }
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

  public update(sunDir: [number, number, number], timeSec: number, globalHeat = 0.2, stormFactor = 0): void {
    this.material.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.material.uniforms.uTime.value = timeSec;
    this.material.uniforms.uGlobalHeat.value = Math.max(0, Math.min(1, globalHeat));
    this.material.uniforms.uStormFactor.value = Math.max(0, Math.min(1, stormFactor));
  }

  public getPlanetRadius(): number {
    return this.planetRadius;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.fallbackMaterial.dispose();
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
