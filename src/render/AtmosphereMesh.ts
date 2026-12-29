import * as THREE from 'three';
import { mergeParts } from './buildings/EnergyModels';
import { getProceduralTextures } from './ProceduralTextures';
import { STYLIZED_LIGHTING_GLSL } from './StylizedShader';

const _cUp = new THREE.Vector3(0, 1, 0);
const _cNorm = new THREE.Vector3();
const _cPos = new THREE.Vector3();
const _cQuat = new THREE.Quaternion();
const _cSpin = new THREE.Quaternion();
const _cScale = new THREE.Vector3();
const _cMat = new THREE.Matrix4();

/**
 * Atmosphère Diorama peinte & douce (v6.0, 100 % anti-NaN, 60 FPS iOS Safari) :
 * 1. Halo externe BackSide à 1.24 R dont la cloche Rayleigh culmine EXACTEMENT au limbe
 *    edgeNv = sqrt(1 - uPlanetRatio^2) (zéro anneau bleu décollé !)
 * 2. Voile atmosphérique interne FrontSide à 1.015 R (Fresnel doux liant la planète au halo)
 * 3. Grappes de nuages 3D opaques & lisses (16×12, depthWrite: true, applyDioramaLight)
 *    — zéro effet rayons X à travers les nuages !
 * 4. Voile nuageux 2D très subtil (<= 0.14 au calme, densifié en tempête) + aurores pastel
 */
export class AtmosphereMesh {
  public group: THREE.Group;
  private atmoMat: THREE.ShaderMaterial;
  private veilMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private auroraMat: THREE.ShaderMaterial;
  private cloudMesh: THREE.Mesh;
  private cloudPuffMeshA: THREE.InstancedMesh;
  private cloudPuffMeshB: THREE.InstancedMesh;
  private cloudPuffMat: THREE.ShaderMaterial;
  private cloudPuffGeoA: THREE.BufferGeometry;
  private cloudPuffGeoB: THREE.BufferGeometry;
  private irisPulse = 0;
  private lastTimeSec = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    const atlas = getProceduralTextures();

    // 1. Halo externe BackSide (R_a = 1.24 * R_p) collé géométriquement au limbe
    const atmoRadius = planetRadius * 1.24;
    const planetRatio = planetRadius / atmoRadius;
    const atmoGeo = new THREE.SphereGeometry(atmoRadius, 48, 36);
    this.atmoMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uPlanetRatio: { value: planetRatio },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec3 wn = mat3(modelMatrix) * normal;
          float wnLen = length(wn);
          vWorldNormal = wnLen > 0.0001 ? wn / wnLen : vec3(0.0, 1.0, 0.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        uniform float uPlanetRatio;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 vd = cameraPosition - vWorldPos;
          float vdLen = length(vd);
          vec3 V = vdLen > 0.0001 ? vd / vdLen : vec3(0.0, 0.0, 1.0);
          float lLen = length(uSunDir);
          vec3 L = lLen > 0.0001 ? uSunDir / lLen : vec3(1.0, 0.0, 0.0);
          float nLen = length(vWorldNormal);
          vec3 N = nLen > 0.0001 ? vWorldNormal / nLen : vec3(0.0, 1.0, 0.0);

          float nv = clamp(dot(-N, V), 0.0, 1.0);
          // Tangente exacte du limbe planétaire dans le repère de la sphère atmosphérique
          float edgeNv = sqrt(max(0.01, 1.0 - uPlanetRatio * uPlanetRatio));
          // Descente douce côté espace (nv -> 0) et intensité maximale collée au limbe (nv >= edgeNv)
          float outerRamp = pow(max(0.0001, smoothstep(0.0, edgeNv, nv)), 2.85);
          float innerRamp = smoothstep(0.99, edgeNv, nv);
          float halo = outerRamp * mix(0.28, 1.0, innerRamp);

          float sunDot = dot(N, L);
          float day = smoothstep(-0.34, 0.48, sunDot);
          float tDist = (sunDot + 0.02) * 3.8;
          float terminator = exp(-(tDist * tDist));

          vec3 nightCol = vec3(0.03, 0.11, 0.34);   // indigo profond (linéaire)
          vec3 dayCol = vec3(0.10, 0.56, 0.98);     // azur lumineux (linéaire)
          vec3 horizonCol = vec3(0.38, 0.82, 1.00); // ciel clair (linéaire)
          vec3 peachCol = vec3(0.92, 0.38, 0.22);   // pêche crépusculaire (linéaire)

          vec3 col = mix(nightCol, mix(dayCol, horizonCol, outerRamp * 0.52), day);
          col = mix(col, peachCol, terminator * 0.48);

          float alpha = clamp(halo * (0.24 + day * 0.46 + terminator * 0.12), 0.0, 0.72);
          gl_FragColor = vec4(clamp(col * halo * 0.96, vec3(0.0), vec3(1.15)), alpha);
        }
      `,
    });
    this.group.add(new THREE.Mesh(atmoGeo, this.atmoMat));

    // 1b. Voile atmosphérique FrontSide très doux (R_p * 1.015) qui soude l'horizon au halo
    const veilGeo = new THREE.SphereGeometry(planetRadius * 1.015, 44, 32);
    this.veilMat = new THREE.ShaderMaterial({
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec3 wn = mat3(modelMatrix) * normal;
          float wnLen = length(wn);
          vWorldNormal = wnLen > 0.0001 ? wn / wnLen : vec3(0.0, 1.0, 0.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 vd = cameraPosition - vWorldPos;
          float vdLen = length(vd);
          vec3 V = vdLen > 0.0001 ? vd / vdLen : vec3(0.0, 0.0, 1.0);
          float lLen = length(uSunDir);
          vec3 L = lLen > 0.0001 ? uSunDir / lLen : vec3(1.0, 0.0, 0.0);
          float nLen = length(vWorldNormal);
          vec3 N = nLen > 0.0001 ? vWorldNormal / nLen : vec3(0.0, 1.0, 0.0);

          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(max(0.0001, 1.0 - ndv), 4.2);
          float sunDot = dot(N, L);
          float day = smoothstep(-0.28, 0.42, sunDot);
          float tDist = (sunDot + 0.02) * 3.8;
          float terminator = exp(-(tDist * tDist));

          vec3 col = mix(vec3(0.04, 0.12, 0.36), vec3(0.28, 0.68, 0.96), day);
          col = mix(col, vec3(0.96, 0.44, 0.28), terminator * 0.50);
          float alpha = clamp(fresnel * (0.12 + day * 0.24), 0.0, 0.38);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), alpha);
        }
      `,
    });
    this.group.add(new THREE.Mesh(veilGeo, this.veilMat));

    // 2. Voile nuageux 2D très subtil (<= 0.14 au calme, s'épaissit en tempête)
    const cloudGeo = new THREE.SphereGeometry(planetRadius * 1.072, 40, 28);
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uCloudMap: { value: atlas.clouds },
        uTime: { value: 0 },
        uStormIntensity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vNormal;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 n = mat3(modelMatrix) * normal;
          float nLen = length(n);
          vNormal = nLen > 0.0001 ? n / nLen : vec3(0.0, 1.0, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        uniform sampler2D uCloudMap;
        uniform float uTime;
        uniform float uStormIntensity;
        varying vec3 vNormal;
        varying vec2 vUv;

        void main() {
          vec4 c = texture2D(uCloudMap, vec2(vUv.x, vUv.y));
          float alpha = c.a * (0.12 + uStormIntensity * 0.32);
          float nLen = length(vNormal);
          vec3 N = nLen > 0.0001 ? vNormal / nLen : vec3(0.0, 1.0, 0.0);
          float lLen = length(uSunDir);
          vec3 L = lLen > 0.0001 ? uSunDir / lLen : vec3(1.0, 0.0, 0.0);
          float sunDot = dot(N, L);
          float day = smoothstep(-0.26, 0.40, sunDot);
          float tDist = sunDot * 3.8;
          float twilight = exp(-(tDist * tDist));

          vec3 col = mix(vec3(0.46, 0.60, 0.82), vec3(0.99, 0.98, 0.96), day);
          col = mix(col, vec3(1.0, 0.78, 0.66), twilight * 0.48);

          if (uStormIntensity > 0.2) {
            float flash = pow(max(0.0001, sin(uTime * 15.0 + vUv.x * 28.0) * cos(uTime * 11.0 + vUv.y * 19.0)), 16.0);
            col += vec3(0.62, 0.90, 1.18) * flash * uStormIntensity;
          }

          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.2)), clamp(alpha, 0.0, 0.56));
        }
      `,
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, this.cloudMat);
    this.group.add(this.cloudMesh);

    // 2b. Grappes cumulus 3D OPAQUES rapprochées (2 variantes asymétriques 6+5 sphères 16×12, base plate)
    this.cloudPuffGeoA = mergeParts([
      new THREE.SphereGeometry(0.32, 16, 12).scale(1.18, 0.46, 0.94).translate(0, 0.01, 0),
      new THREE.SphereGeometry(0.24, 16, 12).scale(1.12, 0.48, 0.88).translate(-0.26, -0.02, 0.06),
      new THREE.SphereGeometry(0.22, 16, 12).scale(1.06, 0.46, 0.90).translate(0.26, -0.025, -0.04),
      new THREE.SphereGeometry(0.20, 16, 12).scale(1.0, 0.56, 0.92).translate(-0.08, 0.095, -0.08),
      new THREE.SphereGeometry(0.17, 16, 12).scale(1.05, 0.52, 0.88).translate(0.12, 0.08, 0.09),
      new THREE.SphereGeometry(0.16, 16, 12).scale(1.1, 0.42, 0.95).translate(-0.14, -0.03, 0.19),
    ]);
    this.cloudPuffGeoB = mergeParts([
      new THREE.SphereGeometry(0.29, 16, 12).scale(1.22, 0.44, 0.92).translate(0.02, 0.0, 0.0),
      new THREE.SphereGeometry(0.21, 16, 12).scale(1.08, 0.48, 0.86).translate(-0.23, -0.02, -0.07),
      new THREE.SphereGeometry(0.19, 16, 12).scale(1.05, 0.45, 0.92).translate(0.22, -0.02, 0.10),
      new THREE.SphereGeometry(0.18, 16, 12).scale(1.02, 0.58, 0.90).translate(0.06, 0.09, -0.06),
      new THREE.SphereGeometry(0.15, 16, 12).scale(1.05, 0.48, 0.86).translate(-0.10, 0.065, 0.08),
    ]);
    this.cloudPuffMat = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying float vLocalY;
        void main() {
          vec4 localP = instanceMatrix * vec4(position, 1.0);
          vec4 wp = modelMatrix * localP;
          vWorldPos = wp.xyz;
          vec3 wn = mat3(modelMatrix) * (mat3(instanceMatrix) * normal);
          float wnLen = length(wn);
          vWorldNormal = wnLen > 0.0001 ? wn / wnLen : vec3(0.0, 1.0, 0.0);
          vLocalY = position.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying float vLocalY;

        ${STYLIZED_LIGHTING_GLSL}

        void main() {
          vec3 N = safeNormalize(vWorldNormal);
          vec3 V = safeNormalize(cameraPosition - vWorldPos);
          vec3 L = safeNormalize(uSunDir);

          // Ombrage vaporeux enveloppé (crème #FAF6EE -> bleu ciel pâle #B4D6F5 + rebond pêche #FFD2B5)
          float ndl = dot(N, L);
          float wrap = smoothstep(-0.55, 0.45, ndl);
          float topMask = smoothstep(-0.14, 0.16, vLocalY);
          vec3 creamTop = vec3(0.95, 0.92, 0.85);     // #FAF6EE (linéaire)
          vec3 skyUnder = vec3(0.45, 0.68, 0.91);     // #B4D6F5 (linéaire)
          vec3 nightBlue = vec3(0.16, 0.28, 0.54);
          vec3 baseCol = mix(skyUnder, creamTop, topMask * 0.72 + wrap * 0.28);
          vec3 col = mix(nightBlue * mix(0.75, 1.0, topMask), baseCol, 0.34 + 0.66 * wrap);

          float tDist = (ndl + 0.05) * 3.2;
          float term = exp(-(tDist * tDist));
          col += vec3(0.96, 0.64, 0.44) * term * 0.14; // rebond chaud #FFD2B5

          float ndv = max(0.0, dot(N, V));
          float rim = pow(max(0.0001, 1.0 - ndv), 2.8) * 0.16;
          col += vec3(0.56, 0.82, 0.98) * rim;

          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.06)), 1.0);
        }
      `,
    });
    const puffTotal = 16;
    const countA = 8;
    const countB = puffTotal - countA;
    this.cloudPuffMeshA = new THREE.InstancedMesh(this.cloudPuffGeoA, this.cloudPuffMat, countA);
    this.cloudPuffMeshB = new THREE.InstancedMesh(this.cloudPuffGeoB, this.cloudPuffMat, countB);
    this.cloudPuffMeshA.frustumCulled = false;
    this.cloudPuffMeshB.frustumCulled = false;
    let ia = 0;
    let ib = 0;
    for (let i = 0; i < puffTotal; i++) {
      const golden = i * 2.3999632 + 0.3;
      const y = ((i / (puffTotal - 1)) * 1.42 - 0.71) * 0.88;
      const rXZ = Math.sqrt(Math.max(0.05, 1 - y * y));
      _cNorm.set(Math.cos(golden) * rXZ, y, Math.sin(golden) * rXZ).normalize();
      const alt = planetRadius * (1.058 + (i % 3) * 0.011);
      _cPos.copy(_cNorm).multiplyScalar(alt);
      _cQuat.setFromUnitVectors(_cUp, _cNorm);
      _cSpin.setFromAxisAngle(_cUp, golden * 1.7 + (i % 3) * 0.8);
      _cQuat.multiply(_cSpin);
      const sc = 0.76 + (i % 4) * 0.16;
      _cScale.set(sc * (1.05 + (i % 2) * 0.16), sc * 0.76, sc * (0.94 + ((i + 1) % 2) * 0.12));
      _cMat.compose(_cPos, _cQuat, _cScale);
      if (i % 2 === 0 && ia < countA) this.cloudPuffMeshA.setMatrixAt(ia++, _cMat);
      else if (ib < countB) this.cloudPuffMeshB.setMatrixAt(ib++, _cMat);
    }
    this.cloudPuffMeshA.instanceMatrix.needsUpdate = true;
    this.cloudPuffMeshB.instanceMatrix.needsUpdate = true;
    this.group.add(this.cloudPuffMeshA, this.cloudPuffMeshB);

    // 3. Aurores boréales pastel menthe / ciel / lavande
    const auroraGeo = new THREE.SphereGeometry(planetRadius * 1.132, 36, 24);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.16 },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vNormal;
        void main() {
          float nLen = length(normal);
          vNormal = nLen > 0.0001 ? normal / nLen : vec3(0.0, 1.0, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        void main() {
          float absY = abs(vNormal.y);
          float polar = smoothstep(0.64, 0.84, absY) * smoothstep(0.985, 0.87, absY);
          float ang = atan(vNormal.z, vNormal.x);
          float r1 = sin(ang * 7.0 + uTime * 0.9 + sin(ang * 3.0 - uTime * 0.5) * 1.3);
          float r2 = cos(ang * 11.0 - uTime * 1.2 + vNormal.y * 8.0);
          float curtain = pow(max(0.0001, 0.52 + 0.48 * r1 * r2), 2.1);
          float edgeFade = smoothstep(0.65, 0.80, absY);
          vec3 col = mix(vec3(0.45, 0.92, 0.78), vec3(0.48, 0.82, 1.00), edgeFade);
          col = mix(col, vec3(0.76, 0.62, 0.96), smoothstep(0.88, 0.96, absY) * 0.45);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.15)), clamp(polar * curtain * uIntensity, 0.0, 0.72));
        }
      `,
    });
    this.group.add(new THREE.Mesh(auroraGeo, this.auroraMat));
  }

  public triggerIrisAurora(): void {
    this.irisPulse = 1.0;
  }

  public update(
    sunDir: [number, number, number],
    timeSec: number,
    auroraActive: boolean,
    stormActive: boolean,
    dt?: number
  ): void {
    const frameDt = dt !== undefined ? Math.max(0, Math.min(0.1, dt)) : Math.max(0.001, Math.min(0.1, timeSec - this.lastTimeSec));
    this.lastTimeSec = timeSec;

    this.atmoMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.veilMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudPuffMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uTime.value = timeSec;
    this.cloudMesh.rotation.y = timeSec * 0.014;
    this.cloudPuffMeshA.rotation.y = timeSec * 0.012;
    this.cloudPuffMeshB.rotation.y = timeSec * 0.010;
    const targetStorm = stormActive ? 0.85 : 0.0;
    const stormAlpha = 1 - Math.exp(-3.2 * frameDt);
    this.cloudMat.uniforms.uStormIntensity.value +=
      (targetStorm - this.cloudMat.uniforms.uStormIntensity.value) * stormAlpha;

    this.auroraMat.uniforms.uTime.value = timeSec;
    if (this.irisPulse > 0.001) {
      this.irisPulse *= Math.exp(-0.42 * frameDt);
      if (this.irisPulse < 0.002) this.irisPulse = 0;
    }
    const targetAurora = Math.max(auroraActive ? 0.68 : 0.16, 0.16 + this.irisPulse * 0.72);
    const auroraAlpha = 1 - Math.exp(-5.0 * frameDt);
    this.auroraMat.uniforms.uIntensity.value +=
      (targetAurora - this.auroraMat.uniforms.uIntensity.value) * auroraAlpha;
  }

  public dispose(): void {
    this.cloudPuffGeoA.dispose();
    this.cloudPuffGeoB.dispose();
    this.cloudPuffMat.dispose();
    for (const child of this.group.children) {
      if (child instanceof THREE.Mesh && child !== this.cloudPuffMeshA && child !== this.cloudPuffMeshB) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }
}
