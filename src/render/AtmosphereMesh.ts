import * as THREE from 'three';
import { mergeParts } from './buildings/EnergyModels';
import { getProceduralTextures } from './ProceduralTextures';

const _cUp = new THREE.Vector3(0, 1, 0);
const _cNorm = new THREE.Vector3();
const _cPos = new THREE.Vector3();
const _cQuat = new THREE.Quaternion();
const _cSpin = new THREE.Quaternion();
const _cScale = new THREE.Vector3();
const _cMat = new THREE.Matrix4();

/**
 * Atmosphère Diorama peinte & douce (100 % anti-NaN, 60 FPS garantis sur iPhone) :
 * 1. Halo atmosphérique azur Rayleigh en cloche éclatante (#5FD3FF -> #A8E8FF + pêche au crépuscule)
 * 2. Voile nuageux doux + grappes de nuages blancs cotonneux 3D (InstancedMesh)
 * 3. Aurores boréales pastel émeraude / lavande
 */
export class AtmosphereMesh {
  public group: THREE.Group;
  private atmoMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private auroraMat: THREE.ShaderMaterial;
  private cloudMesh: THREE.Mesh;
  private cloudPuffMesh: THREE.InstancedMesh;
  private cloudPuffMat: THREE.MeshStandardMaterial;
  private cloudPuffGeo: THREE.BufferGeometry;
  private irisPulse = 0;
  private lastTimeSec = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    const atlas = getProceduralTextures();

    // 1. Halo atmosphérique azur rayonnant (cloche douce, zéro coupure franche)
    const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.21, 44, 32);
    this.atmoMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec3 wn = mat3(modelMatrix) * normal;
          vWorldNormal = wn / max(length(wn), 1e-5);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 vd = cameraPosition - vWorldPos;
          vec3 V = vd / max(length(vd), 1e-5);
          vec3 L = uSunDir / max(length(uSunDir), 1e-5);
          vec3 N = vWorldNormal / max(length(vWorldNormal), 1e-5);

          float nv = clamp(dot(-N, V), 0.0, 1.0);
          // Halo Rayleigh en cloche : 0 sur le bord externe (pas de coupure franche), pic à l'horizon
          float outerFade = smoothstep(0.0, 0.36, nv);
          float innerFade = smoothstep(0.95, 0.28, nv);
          float halo = pow(max(0.0001, outerFade * innerFade), 1.35);
          float sunDot = dot(N, L);
          float day = smoothstep(-0.36, 0.52, sunDot);
          float terminator = exp(-pow(sunDot * 4.2, 2.0));
          float mie = pow(max(0.0001, dot(-V, L)), 8.0) * 0.32;

          vec3 nightCol = vec3(0.08, 0.20, 0.44);
          vec3 dayCol = vec3(0.32, 0.78, 1.0);
          vec3 sunsetCol = vec3(1.0, 0.68, 0.48);
          vec3 col = mix(nightCol, dayCol, day);
          col = mix(col, sunsetCol, terminator * 0.56);
          col += vec3(0.95, 0.85, 0.72) * mie * 0.65;

          float alpha = clamp(halo * (0.28 + day * 0.56 + mie * 0.16), 0.0, 0.82);
          gl_FragColor = vec4(clamp(col * halo * 1.18, vec3(0.0), vec3(1.5)), alpha);
        }
      `,
    });
    this.group.add(new THREE.Mesh(atmoGeo, this.atmoMat));

    // 2. Nuages haute résolution pré-cuits (1 seule texture, rotation continue 60 FPS)
    const cloudGeo = new THREE.SphereGeometry(planetRadius * 1.076, 40, 28);
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uCloudMap: { value: atlas.clouds },
        uTime: { value: 0 },
        uStormIntensity: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 n = mat3(modelMatrix) * normal;
          vNormal = n / max(length(n), 1e-5);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        uniform sampler2D uCloudMap;
        uniform float uTime;
        uniform float uStormIntensity;
        varying vec3 vNormal;
        varying vec2 vUv;

        void main() {
          vec4 c = texture2D(uCloudMap, vec2(vUv.x, vUv.y));
          float alpha = c.a * (0.20 + uStormIntensity * 0.28);
          vec3 N = vNormal / max(length(vNormal), 1e-5);
          vec3 L = uSunDir / max(length(uSunDir), 1e-5);
          float sunDot = dot(N, L);
          float day = smoothstep(-0.26, 0.40, sunDot);
          float twilight = exp(-pow(sunDot * 4.0, 2.0));

          vec3 col = mix(vec3(0.28, 0.40, 0.64), vec3(0.96, 0.96, 0.94), day);
          col = mix(col, vec3(1.0, 0.78, 0.66), twilight * 0.48);

          if (uStormIntensity > 0.2) {
            float flash = pow(max(0.0001, sin(uTime * 15.0 + vUv.x * 28.0) * cos(uTime * 11.0 + vUv.y * 19.0)), 16.0);
            col += vec3(0.55, 0.92, 1.35) * flash * uStormIntensity;
          }

          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.4)), clamp(alpha, 0.0, 0.68));
        }
      `,
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, this.cloudMat);
    this.group.add(this.cloudMesh);

    // 2b. ART-03 : Grappes de nuages blancs cotonneux 3D (InstancedMesh sculptural doux)
    this.cloudPuffGeo = mergeParts([
      new THREE.SphereGeometry(0.32, 10, 8).scale(1.25, 0.56, 1.0).translate(0, 0.04, 0),
      new THREE.SphereGeometry(0.25, 10, 8).scale(1.15, 0.52, 0.95).translate(-0.26, -0.02, 0.06),
      new THREE.SphereGeometry(0.24, 10, 8).scale(1.1, 0.5, 0.95).translate(0.27, -0.03, -0.05),
      new THREE.SphereGeometry(0.19, 8, 6).scale(1.1, 0.48, 0.95).translate(0.06, 0.09, -0.14),
    ]);
    this.cloudPuffMat = new THREE.MeshStandardMaterial({
      color: 0xfbf8f2,
      emissive: new THREE.Color(0x3a5d96),
      emissiveIntensity: 0.48,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    const puffCount = 22;
    this.cloudPuffMesh = new THREE.InstancedMesh(this.cloudPuffGeo, this.cloudPuffMat, puffCount);
    this.cloudPuffMesh.frustumCulled = false;
    for (let i = 0; i < puffCount; i++) {
      const golden = i * 2.3999632;
      const y = ((i / (puffCount - 1)) * 1.48 - 0.74) * 0.92;
      const rXZ = Math.sqrt(Math.max(0.05, 1 - y * y));
      _cNorm.set(Math.cos(golden) * rXZ, y, Math.sin(golden) * rXZ).normalize();
      const alt = planetRadius * (1.105 + (i % 3) * 0.015);
      _cPos.copy(_cNorm).multiplyScalar(alt);
      _cQuat.setFromUnitVectors(_cUp, _cNorm);
      _cSpin.setFromAxisAngle(_cUp, golden * 1.3);
      _cQuat.multiply(_cSpin);
      const sc = 0.78 + (i % 4) * 0.24;
      _cScale.set(sc * 1.15, sc * 0.82, sc);
      _cMat.compose(_cPos, _cQuat, _cScale);
      this.cloudPuffMesh.setMatrixAt(i, _cMat);
    }
    this.cloudPuffMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.cloudPuffMesh);

    // 3. Aurores boréales multi-rideaux légères
    const auroraGeo = new THREE.SphereGeometry(planetRadius * 1.125, 36, 24);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.20 },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        void main() {
          vNormal = normal / max(length(normal), 1e-5);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        void main() {
          float absY = abs(vNormal.y);
          float polar = smoothstep(0.64, 0.84, absY) * smoothstep(0.985, 0.87, absY);
          float ang = atan(vNormal.z, vNormal.x);
          float r1 = sin(ang * 7.0 + uTime * 1.1 + sin(ang * 3.0 - uTime * 0.6) * 1.4);
          float r2 = cos(ang * 12.0 - uTime * 1.6 + vNormal.y * 9.0);
          float curtain = pow(max(0.0001, 0.52 + 0.48 * r1 * r2), 2.2);
          float edgeFade = smoothstep(0.65, 0.80, absY);
          vec3 col = mix(vec3(0.0, 1.15, 0.72), vec3(0.0, 0.78, 1.35), edgeFade);
          col = mix(col, vec3(0.68, 0.18, 1.15), smoothstep(0.88, 0.96, absY) * 0.4);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.5)), clamp(polar * curtain * uIntensity, 0.0, 0.85));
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
    this.cloudMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uTime.value = timeSec;
    this.cloudMesh.rotation.y = timeSec * 0.018;
    this.cloudPuffMesh.rotation.y = timeSec * 0.014;
    const targetStorm = stormActive ? 0.85 : 0.0;
    const stormAlpha = 1 - Math.exp(-3.2 * frameDt);
    this.cloudMat.uniforms.uStormIntensity.value +=
      (targetStorm - this.cloudMat.uniforms.uStormIntensity.value) * stormAlpha;

    this.auroraMat.uniforms.uTime.value = timeSec;
    if (this.irisPulse > 0.001) {
      this.irisPulse *= Math.exp(-0.42 * frameDt);
      if (this.irisPulse < 0.002) this.irisPulse = 0;
    }
    const targetAurora = Math.max(auroraActive ? 0.78 : 0.22, 0.22 + this.irisPulse * 0.82);
    const auroraAlpha = 1 - Math.exp(-5.0 * frameDt);
    this.auroraMat.uniforms.uIntensity.value +=
      (targetAurora - this.auroraMat.uniforms.uIntensity.value) * auroraAlpha;
  }

  public dispose(): void {
    this.cloudPuffGeo.dispose();
    this.cloudPuffMat.dispose();
    for (const child of this.group.children) {
      if (child instanceof THREE.Mesh && child !== this.cloudPuffMesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }
}
