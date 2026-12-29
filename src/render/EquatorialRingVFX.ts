import * as THREE from 'three';

/**
 * Sillage lumineux cyan continu autour de l'équateur, allumé dès que le joueur
 * ferme une boucle électrique équatoriale de 360°.
 */
export class EquatorialRingVFX {
  public group: THREE.Group;
  private mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private active = false;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    const geo = new THREE.TorusGeometry(planetRadius + 0.14, 0.035, 8, 96);
    geo.rotateX(Math.PI * 0.5);

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        precision highp float;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.x * 25.1327 - uTime * 2.4);
          float pulse = pow(max(0.0001, wave), 3.0);
          vec3 col = mix(vec3(0.05, 0.72, 0.92), vec3(0.45, 1.15, 1.0), pulse);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.6)), clamp((0.35 + pulse * 0.55) * uOpacity, 0.0, 0.9));
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.group.add(this.mesh);
  }

  public setActive(flag: boolean): void {
    this.active = flag;
    if (flag) this.mesh.visible = true;
  }

  public update(dt: number, timeSec: number): void {
    if (!this.active && this.mat.uniforms.uOpacity.value <= 0.001) return;
    this.mat.uniforms.uTime.value = timeSec;
    const target = this.active ? 1.0 : 0.0;
    const cur = this.mat.uniforms.uOpacity.value as number;
    const next = cur + (target - cur) * Math.min(1, dt * 1.4);
    this.mat.uniforms.uOpacity.value = next;
    if (!this.active && next <= 0.002) this.mesh.visible = false;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
