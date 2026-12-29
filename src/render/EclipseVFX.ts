import * as THREE from 'three';

/**
 * La Grande Éclipse : assombrit progressivement l'étoile solaire et fait apparaître
 * une couronne bleu-cuivre autour du disque occulté.
 * Zéro allocation new THREE.* dans update().
 */
export class EclipseVFX {
  public group: THREE.Group;
  private coronaMesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private blend = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    const geo = new THREE.SphereGeometry(planetRadius * 1.24, 32, 24);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uBlend: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec3 wn = mat3(modelMatrix) * normal;
          vNormal = wn / max(length(wn), 1e-5);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uBlend;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 vd = cameraPosition - vWorldPos;
          vec3 V = vd / max(length(vd), 1e-5);
          vec3 N = vNormal / max(length(vNormal), 1e-5);
          float rim = pow(max(0.0001, 0.72 - dot(-N, V)), 3.2);
          float shimmer = 0.85 + 0.15 * sin(uTime * 2.1 + N.y * 8.0);
          vec3 col = mix(vec3(0.08, 0.42, 0.85), vec3(0.95, 0.48, 0.22), rim);
          gl_FragColor = vec4(clamp(col * rim * shimmer, vec3(0.0), vec3(1.5)), clamp(rim * uBlend * 0.65, 0.0, 0.72));
        }
      `,
    });
    this.coronaMesh = new THREE.Mesh(geo, this.mat);
    this.coronaMesh.visible = false;
    this.group.add(this.coronaMesh);
  }

  public getDimFactor(): number {
    // 1.0 = soleil normal, 0.22 = pleine éclipse
    return 1 - this.blend * 0.78;
  }

  public update(dt: number, timeSec: number, eclipseActive: boolean): void {
    const target = eclipseActive ? 1 : 0;
    this.blend += (target - this.blend) * Math.min(1, dt * 1.2);
    this.mat.uniforms.uBlend.value = this.blend;
    this.mat.uniforms.uTime.value = timeSec;
    this.coronaMesh.visible = this.blend > 0.01;
  }

  public dispose(): void {
    this.coronaMesh.geometry.dispose();
    this.mat.dispose();
  }
}
