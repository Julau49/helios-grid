import * as THREE from 'three';

/**
 * Atmosphère cinématique :
 * 1. Diffusion Rayleigh + Mie solaire (halo doré face au soleil, limbe cyan sur le terminateur)
 * 2. Nuages FBM 3D multi-octave avec domain warping et éclairs volumétriques pendant les tempêtes
 * 3. Aurores boréales polaires multi-rideaux (émeraude → cyan → magenta subtil)
 */
export class AtmosphereMesh {
  public group: THREE.Group;
  private atmoMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private auroraMat: THREE.ShaderMaterial;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();

    // 1. Limbe atmosphérique Rayleigh + Mie
    const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.18, 56, 42);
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
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          float fresnel = pow(max(0.0, 0.72 - dot(-vWorldNormal, V)), 3.0);
          float sunDot = dot(vWorldNormal, L);
          float day = smoothstep(-0.38, 0.52, sunDot);
          float terminator = exp(-pow(sunDot * 3.8, 2.0));

          // Diffusion de Mie (forward scattering doré quand on regarde vers le soleil)
          float mie = pow(max(0.0, dot(-V, L)), 6.0) * 0.75;

          vec3 nightCol = vec3(0.02, 0.08, 0.22);
          vec3 dayCol = vec3(0.14, 0.66, 1.05);
          vec3 sunsetCol = vec3(1.25, 0.52, 0.14);
          vec3 col = mix(nightCol, dayCol, day);
          col = mix(col, sunsetCol, terminator * 0.68);
          col += vec3(1.4, 0.85, 0.42) * mie * fresnel;

          float alpha = fresnel * (0.24 + day * 0.62 + mie * 0.35);
          gl_FragColor = vec4(col * fresnel * 1.45, clamp(alpha, 0.0, 1.0));
        }
      `,
    });
    this.group.add(new THREE.Mesh(atmoGeo, this.atmoMat));

    // 2. Nuages volumétriques FBM 3D + domain warping
    const cloudGeo = new THREE.SphereGeometry(planetRadius * 1.078, 48, 36);
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() },
        uTime: { value: 0 },
        uStormIntensity: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uStormIntensity;
        varying vec3 vNormal;
        varying vec3 vDir;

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

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise3(p);
            p = p * 2.05 + vec3(0.1, 0.2, 0.3);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          // Rotation douce des masses nuageuses + domain warping
          float ang = uTime * 0.025;
          float ca = cos(ang);
          float sa = sin(ang);
          vec3 p = vec3(vDir.x * ca - vDir.z * sa, vDir.y, vDir.x * sa + vDir.z * ca) * 3.4;
          vec3 warp = vec3(fbm(p + vec3(1.7, 0.0, 3.2)), fbm(p + vec3(5.2, 1.3, 0.8)), fbm(p));
          float density = fbm(p + warp * 1.15);

          float thresh = 0.56 - uStormIntensity * 0.16;
          float alpha = smoothstep(thresh, thresh + 0.24, density) * (0.28 + uStormIntensity * 0.30);

          float sunDot = dot(vNormal, normalize(uSunDir));
          float day = smoothstep(-0.22, 0.35, sunDot);
          float twilight = exp(-pow(sunDot * 4.5, 2.0));

          vec3 col = mix(vec3(0.06, 0.10, 0.18), vec3(0.92, 0.96, 1.0), day);
          col = mix(col, vec3(1.0, 0.58, 0.30), twilight * 0.52);

          // Éclairs ioniques localisés pendant les tempêtes
          if (uStormIntensity > 0.15) {
            float cell = noise3(p * 3.2 + vec3(uTime * 1.6));
            float flash = smoothstep(0.84, 0.95, cell) * pow(max(0.0, sin(uTime * 16.0 + vDir.x * 9.0)), 14.0);
            col += vec3(0.55, 1.35, 2.5) * flash * uStormIntensity;
          }

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.group.add(new THREE.Mesh(cloudGeo, this.cloudMat));

    // 3. Aurores boréales multi-rideaux aux pôles
    const auroraGeo = new THREE.SphereGeometry(planetRadius * 1.125, 48, 32);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.22 },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        void main() {
          float polar = smoothstep(0.62, 0.84, abs(vNormal.y)) * smoothstep(0.985, 0.86, abs(vNormal.y));
          float ang = atan(vNormal.z, vNormal.x);
          float r1 = sin(ang * 7.0 + uTime * 1.1 + sin(ang * 3.0 - uTime * 0.6) * 1.5);
          float r2 = cos(ang * 13.0 - uTime * 1.7 + vNormal.y * 10.0);
          float curtain = pow(max(0.0, 0.55 + 0.45 * r1 * r2), 2.2);
          float edgeFade = smoothstep(0.64, 0.78, abs(vNormal.y));
          vec3 col = mix(vec3(0.0, 1.55, 0.92), vec3(0.0, 0.95, 1.95), edgeFade);
          col = mix(col, vec3(0.85, 0.22, 1.45), smoothstep(0.88, 0.96, abs(vNormal.y)) * 0.45);
          gl_FragColor = vec4(col, polar * curtain * uIntensity);
        }
      `,
    });
    this.group.add(new THREE.Mesh(auroraGeo, this.auroraMat));
  }

  public update(sunDir: [number, number, number], timeSec: number, auroraActive: boolean, stormActive: boolean): void {
    this.atmoMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uTime.value = timeSec;
    const targetStorm = stormActive ? 0.9 : 0.0;
    this.cloudMat.uniforms.uStormIntensity.value += (targetStorm - this.cloudMat.uniforms.uStormIntensity.value) * 0.05;

    this.auroraMat.uniforms.uTime.value = timeSec;
    const targetAurora = auroraActive ? 0.85 : 0.24;
    this.auroraMat.uniforms.uIntensity.value += (targetAurora - this.auroraMat.uniforms.uIntensity.value) * 0.05;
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
