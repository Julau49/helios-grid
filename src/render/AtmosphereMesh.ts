import * as THREE from 'three';

/**
 * Atmosphère Fresnel Rayleigh (BackSide additif) + couche nuageuse FBM + aurores boréales polaires.
 * Tous les shaders déclarent explicitement precision highp float;.
 */
export class AtmosphereMesh {
  public group: THREE.Group;
  private atmoMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private auroraMat: THREE.ShaderMaterial;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();

    // 1. Limbe atmosphérique Fresnel Rayleigh
    const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.155, 48, 36);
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
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rim = pow(max(0.0, 0.68 - dot(-vWorldNormal, viewDir)), 3.2);
          float sunDot = dot(vWorldNormal, uSunDir);
          float day = smoothstep(-0.35, 0.55, sunDot);
          float terminator = exp(-pow(sunDot * 4.0, 2.0));
          vec3 col = mix(vec3(0.02, 0.08, 0.16), vec3(0.18, 0.68, 0.96), day);
          col = mix(col, vec3(1.0, 0.48, 0.14), terminator * 0.62);
          gl_FragColor = vec4(col * rim * 1.3, rim * (0.28 + day * 0.55));
        }
      `,
    });
    this.group.add(new THREE.Mesh(atmoGeo, this.atmoMat));

    // 2. Nuages fins FBM en orbite lente
    const cloudGeo = new THREE.SphereGeometry(planetRadius * 1.072, 40, 28);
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
        varying vec3 vPos;
        varying vec3 vNormal;
        void main() {
          vPos = position;
          vNormal = normalize(normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uStormIntensity;
        varying vec3 vPos;
        varying vec3 vNormal;

        float cloudNoise(vec3 p) {
          float n = sin(p.x * 1.3 + uTime * 0.08) * cos(p.z * 1.2 - uTime * 0.06);
          n += 0.5 * sin(p.y * 2.4 + p.x * 1.8 - uTime * 0.11);
          n += 0.25 * cos(p.z * 3.8 - p.y * 2.6 + uTime * 0.15);
          return n;
        }

        void main() {
          float c = cloudNoise(vPos);
          float alpha = smoothstep(0.62 - uStormIntensity * 0.25, 1.32, c) * (0.14 + uStormIntensity * 0.22);
          float day = smoothstep(-0.2, 0.35, dot(vNormal, uSunDir));
          vec3 col = mix(vec3(0.08, 0.14, 0.24), vec3(0.88, 0.94, 1.0), day);
          // Éclairs locaux pendant les tempêtes ioniques
          if (uStormIntensity > 0.2) {
            float flash = pow(max(0.0, sin(uTime * 19.0 + vPos.x * 4.0) * cos(uTime * 13.0 + vPos.z * 5.0)), 18.0);
            col += vec3(0.6, 1.2, 2.2) * flash * uStormIntensity;
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.group.add(new THREE.Mesh(cloudGeo, this.cloudMat));

    // 3. Rideaux d'aurores boréales aux pôles (actifs lors d'éruptions solaires)
    const auroraGeo = new THREE.SphereGeometry(planetRadius * 1.11, 36, 24);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.12 },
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
          float polar = smoothstep(0.68, 0.88, abs(vNormal.y)) * smoothstep(0.99, 0.88, abs(vNormal.y));
          float angle = atan(vNormal.z, vNormal.x);
          float waves = 0.5 + 0.5 * sin(angle * 9.0 + uTime * 1.8) * cos(angle * 5.0 - uTime * 1.1);
          vec3 col = mix(vec3(0.0, 1.4, 0.88), vec3(0.0, 1.1, 1.65), waves);
          gl_FragColor = vec4(col, polar * waves * uIntensity);
        }
      `,
    });
    this.group.add(new THREE.Mesh(auroraGeo, this.auroraMat));
  }

  public update(sunDir: [number, number, number], timeSec: number, auroraActive: boolean, stormActive: boolean): void {
    this.atmoMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    this.cloudMat.uniforms.uTime.value = timeSec;
    const targetStorm = stormActive ? 0.85 : 0.0;
    this.cloudMat.uniforms.uStormIntensity.value += (targetStorm - this.cloudMat.uniforms.uStormIntensity.value) * 0.05;

    this.auroraMat.uniforms.uTime.value = timeSec;
    const targetAurora = auroraActive ? 0.72 : 0.12;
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
