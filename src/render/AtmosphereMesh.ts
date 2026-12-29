import * as THREE from 'three';
import { getProceduralTextures } from './ProceduralTextures';

/**
 * Atmosphère cinématique ultra-rapide et 100 % anti-NaN (60 FPS garantis sur iPhone) :
 * 1. Diffusion Rayleigh + Mie contenue
 * 2. Nuages haute résolution pré-cuits (1 seul texture2D() au lieu de 16 noise3 par pixel !)
 * 3. Aurores boréales multi-rideaux légères et organiques
 */
export class AtmosphereMesh {
  public group: THREE.Group;
  private atmoMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private auroraMat: THREE.ShaderMaterial;
  private cloudMesh: THREE.Mesh;
  private irisPulse = 0;
  private lastTimeSec = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    const atlas = getProceduralTextures();

    // 1. Limbe atmosphérique Rayleigh + Mie fin et saturé
    const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.165, 44, 32);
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

          vec3 nightCol = vec3(0.02, 0.06, 0.17);
          vec3 dayCol = vec3(0.14, 0.56, 0.96);
          vec3 sunsetCol = vec3(0.98, 0.42, 0.12);
          vec3 col = mix(nightCol, dayCol, day);
          col = mix(col, sunsetCol, terminator * 0.62);
          col += vec3(0.98, 0.62, 0.26) * mie;

          float alpha = clamp(halo * (0.18 + day * 0.46 + mie * 0.18), 0.0, 0.72);
          gl_FragColor = vec4(clamp(col * halo * 1.05, vec3(0.0), vec3(1.5)), alpha);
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
          float alpha = c.a * (0.34 + uStormIntensity * 0.34);
          vec3 N = vNormal / max(length(vNormal), 1e-5);
          vec3 L = uSunDir / max(length(uSunDir), 1e-5);
          float sunDot = dot(N, L);
          float day = smoothstep(-0.22, 0.38, sunDot);
          float twilight = exp(-pow(sunDot * 4.5, 2.0));

          vec3 col = mix(vec3(0.05, 0.09, 0.16), vec3(0.72, 0.78, 0.86), day);
          col = mix(col, vec3(0.92, 0.48, 0.22), twilight * 0.46);

          if (uStormIntensity > 0.2) {
            float flash = pow(max(0.0001, sin(uTime * 15.0 + vUv.x * 28.0) * cos(uTime * 11.0 + vUv.y * 19.0)), 16.0);
            col += vec3(0.45, 1.15, 1.95) * flash * uStormIntensity;
          }

          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.6)), clamp(alpha, 0.0, 0.82));
        }
      `,
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, this.cloudMat);
    this.group.add(this.cloudMesh);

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
    for (const child of this.group.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }
}
