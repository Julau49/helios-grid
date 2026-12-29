import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type RenderQuality = 'quality' | 'eco';
export type BloomMode = 'hdr' | 'ldr' | 'direct';

/**
 * Gestionnaire de scène Three.js avec détection HDR WebGL2 et fallback strict iOS Safari
 * (HalfFloatType → UnsignedByteType → rendu direct sans EffectComposer).
 * Gère également webglcontextlost / webglcontextrestored.
 */
export class SceneManager {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public sunLight: THREE.DirectionalLight;
  public ambientLight: THREE.HemisphereLight;
  public sunMesh: THREE.Mesh;
  public planetGroup: THREE.Group;
  public bloomMode: BloomMode = 'direct';
  public quality: RenderQuality = 'quality';

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private canvas: HTMLCanvasElement;
  private gasGiant: THREE.Group;
  private starfield: THREE.Points;
  private contextLost = false;
  private onContextRestoredCb?: () => void;

  constructor(canvas: HTMLCanvasElement, onContextRestored?: () => void) {
    this.canvas = canvas;
    this.onContextRestoredCb = onContextRestored;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x05070c, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070c);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.2, 420);
    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    // Éclairage principal solaire + lumière ambiante spatiale froide
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.75);
    this.sunLight.position.set(24, 8, 18);
    this.scene.add(this.sunLight);

    this.ambientLight = new THREE.HemisphereLight(0x4f7ea8, 0x0b111b, 0.52);
    this.scene.add(this.ambientLight);

    // Soleil lointain + halo procédural HDR
    this.sunMesh = this.createSunMesh();
    this.scene.add(this.sunMesh);

    // Champ d'étoiles multi-tailles + nébuleuse skybox + géante gazeuse à anneaux
    this.starfield = this.createStarfield();
    this.scene.add(this.starfield);
    this.scene.add(this.createNebulaSkybox());
    this.gasGiant = this.createGasGiant();
    this.scene.add(this.gasGiant);

    this.setQuality('quality');
    this.initPostProcessing();
    this.resize();
    this.bindContextEvents();
  }

  private detectHdrSupport(): boolean {
    const gl = this.renderer.getContext();
    if (!this.renderer.capabilities.isWebGL2) return false;
    const extHalf = gl.getExtension('EXT_color_buffer_half_float');
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    return Boolean(extHalf || extFloat);
  }

  private initPostProcessing(): void {
    const width = Math.max(2, this.canvas.clientWidth || window.innerWidth);
    const height = Math.max(2, this.canvas.clientHeight || window.innerHeight);

    try {
      const hdrOk = this.detectHdrSupport();
      const rt = new THREE.WebGLRenderTarget(width, height, {
        type: hdrOk ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: 0,
      });

      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = hdrOk
        ? new UnrealBloomPass(new THREE.Vector2(width, height), 0.58, 0.42, 1.08)
        : new UnrealBloomPass(new THREE.Vector2(width, height), 0.32, 0.32, 0.88);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.bloomMode = hdrOk ? 'hdr' : 'ldr';
    } catch {
      // Fallback ultime sans EffectComposer (0 écran noir garanti sur iOS)
      this.composer = null;
      this.bloomPass = null;
      this.bloomMode = 'direct';
    }
  }

  public setQuality(q: RenderQuality): void {
    this.quality = q;
    const maxDpr = q === 'quality' ? 2 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.resize();
  }

  public resize(): void {
    const w = Math.max(2, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(2, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  }

  public updateSunDirection(dir: [number, number, number], dt: number): void {
    this.sunLight.position.set(dir[0] * 48, dir[1] * 48, dir[2] * 48);
    this.sunMesh.position.set(dir[0] * 145, dir[1] * 145, dir[2] * 145);
    this.gasGiant.rotation.y += dt * 0.008;
    this.starfield.rotation.y += dt * 0.0012;
  }

  public render(): void {
    if (this.contextLost) return;
    if (this.composer && this.quality === 'quality') {
      this.composer.render();
    } else if (this.composer && this.bloomMode === 'hdr') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private createSunMesh(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(4.8, 24, 16);
    const mat = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vNormal;
        void main() {
          float rim = pow(max(0.0, vNormal.z), 0.7);
          vec3 col = mix(vec3(1.6, 0.75, 0.15), vec3(2.8, 2.35, 1.65), rim);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthWrite: true,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createNebulaSkybox(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(280, 32, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        precision highp float;
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vDir;
        void main() {
          float band = exp(-pow(vDir.y * 2.6 + sin(vDir.x * 3.0) * 0.25, 2.0));
          float n = 0.5 + 0.5 * sin(vDir.x * 6.0 + vDir.z * 5.0) * cos(vDir.y * 7.0 - vDir.x * 3.0);
          vec3 base = vec3(0.015, 0.022, 0.042);
          vec3 dustCyan = vec3(0.02, 0.09, 0.14) * band * n;
          vec3 dustAmber = vec3(0.11, 0.055, 0.025) * band * (1.0 - n) * smoothstep(0.0, 1.0, vDir.x * 0.5 + 0.5);
          gl_FragColor = vec4(base + dustCyan + dustAmber, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createStarfield(): THREE.Points {
    const count = 1400;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 165 + Math.random() * 90;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      const b = 0.45 + Math.random() * 0.55;
      if (tint < 0.25) {
        colors[i * 3] = 0.72 * b;
        colors[i * 3 + 1] = 0.88 * b;
        colors[i * 3 + 2] = 1.0 * b;
      } else if (tint > 0.82) {
        colors[i * 3] = 1.0 * b;
        colors[i * 3 + 1] = 0.86 * b;
        colors[i * 3 + 2] = 0.68 * b;
      } else {
        colors[i * 3] = b;
        colors[i * 3 + 1] = b;
        colors[i * 3 + 2] = b;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private createGasGiant(): THREE.Group {
    const g = new THREE.Group();
    g.position.set(-72, 24, -108);
    g.rotation.z = 0.34;
    g.rotation.x = 0.22;

    const planetGeo = new THREE.SphereGeometry(14, 32, 24);
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          float bands = 0.5 + 0.5 * sin(vPos.y * 0.9 + sin(vPos.x * 0.22) * 1.4);
          vec3 col = mix(vec3(0.08, 0.13, 0.20), vec3(0.24, 0.30, 0.36), bands);
          float light = max(0.08, dot(vNormal, normalize(vec3(0.8, 0.3, 0.5))));
          gl_FragColor = vec4(col * light, 1.0);
        }
      `,
    });
    g.add(new THREE.Mesh(planetGeo, planetMat));

    const ringGeo = new THREE.RingGeometry(19, 31, 64);
    const ringMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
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
        varying vec2 vUv;
        void main() {
          float d = length(vUv - vec2(0.5)) * 2.0;
          float rings = 0.5 + 0.5 * sin(d * 42.0);
          float alpha = smoothstep(0.58, 0.65, d) * smoothstep(1.0, 0.92, d) * (0.14 + 0.22 * rings);
          gl_FragColor = vec4(vec3(0.55, 0.66, 0.78), alpha);
        }
      `,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.5;
    g.add(ring);
    return g;
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onRestored = () => {
    this.contextLost = false;
    this.initPostProcessing();
    this.resize();
    this.onContextRestoredCb?.();
  };

  private bindContextEvents(): void {
    this.canvas.addEventListener('webglcontextlost', this.onLost);
    this.canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  public dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
