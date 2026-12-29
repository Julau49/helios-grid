import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildProceduralEnvMap } from './ProceduralEnvMap';

export type RenderQuality = 'quality' | 'eco';
export type BloomMode = 'hdr' | 'ldr' | 'direct';

/**
 * Gestionnaire de scène Three.js studio :
 * - Environment Map HDR procédurale (PMREMGenerator) pour reflets métalliques réalistes
 * - WebGL2 HDR HalfFloatType + fallback automatique UnsignedByteType / rendu direct iOS
 * - Skybox Nébuleuse FBM multi-octave + Voie Lactée
 * - Soleil turbulent avec couronne solaire + rayons anamorphiques subtils
 * - Étoiles scintillantes par ShaderMaterial + Géante gazeuse à anneaux détaillés (ombre projetée)
 */
export class SceneManager {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public sunLight: THREE.DirectionalLight;
  public rimLight: THREE.DirectionalLight;
  public ambientLight: THREE.HemisphereLight;
  public sunGroup: THREE.Group;
  public planetGroup: THREE.Group;
  public bloomMode: BloomMode = 'direct';
  public quality: RenderQuality = 'quality';

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private canvas: HTMLCanvasElement;
  private gasGiant: THREE.Group;
  private starfield: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  private sunSurfaceMat: THREE.ShaderMaterial;
  private envMapTex: THREE.Texture | null = null;
  private contextLost = false;
  private timeSec = 0;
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
    this.renderer.toneMappingExposure = 0.90;
    this.renderer.setClearColor(0x05070c, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070c);

    // Environment Map HDR procédurale : transforme totalement le rendu PBR des métaux !
    this.envMapTex = buildProceduralEnvMap(this.renderer);
    if (this.envMapTex) {
      this.scene.environment = this.envMapTex;
    }

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.2, 460);
    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    // Éclairage 3 points orbital calibré cinéma (contraste franc, zéro hautes lumières brûlées)
    this.sunLight = new THREE.DirectionalLight(0xffead0, 2.15);
    this.sunLight.position.set(24, 8, 18);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x2897d4, 0.55);
    this.rimLight.position.set(-22, 12, -20);
    this.scene.add(this.rimLight);

    this.ambientLight = new THREE.HemisphereLight(0x416e99, 0x070b14, 0.36);
    this.scene.add(this.ambientLight);

    // Soleil HDR avec couronne animée & flare anamorphique
    const sunBuilt = this.createSunAssembly();
    this.sunGroup = sunBuilt.group;
    this.sunSurfaceMat = sunBuilt.surfaceMat;
    this.scene.add(this.sunGroup);

    // Étoiles scintillantes multi-tailles + Nébuleuse FBM + Géante gazeuse avec ombre sur anneaux
    const stars = this.createStarfield();
    this.starfield = stars.points;
    this.starMat = stars.mat;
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

      // Bloom cinématique ultra-sélectif : ne déclenche que sur le plasma/soleil/impulsions, zéro voile blanc
      this.bloomPass = hdrOk
        ? new UnrealBloomPass(new THREE.Vector2(width, height), 0.28, 0.28, 1.32)
        : new UnrealBloomPass(new THREE.Vector2(width, height), 0.18, 0.24, 0.95);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.bloomMode = hdrOk ? 'hdr' : 'ldr';
    } catch {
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
    this.timeSec += dt;
    this.sunLight.position.set(dir[0] * 48, dir[1] * 48, dir[2] * 48);
    this.rimLight.position.set(-dir[0] * 38, dir[1] * 18 + 10, -dir[2] * 38);
    this.sunGroup.position.set(dir[0] * 148, dir[1] * 148, dir[2] * 148);
    this.sunGroup.lookAt(this.camera.position);
    this.sunSurfaceMat.uniforms.uTime.value = this.timeSec;
    this.starMat.uniforms.uTime.value = this.timeSec;
    this.gasGiant.rotation.y += dt * 0.008;
    this.starfield.rotation.y += dt * 0.001;
  }

  public render(): void {
    if (this.contextLost) return;
    // Mode Éco : contourne réellement EffectComposer/Bloom pour économiser la batterie iPhone
    if (this.composer && this.quality === 'quality') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private createSunAssembly(): { group: THREE.Group; surfaceMat: THREE.ShaderMaterial } {
    const group = new THREE.Group();

    const geo = new THREE.SphereGeometry(5.2, 32, 24);
    const surfaceMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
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
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          float turb = 0.5 + 0.5 * sin(vPos.x * 1.4 + uTime * 1.2) * cos(vPos.y * 1.6 - uTime * 0.9) * sin(vPos.z * 1.5 + uTime);
          float rim = pow(max(0.0, vNormal.z), 0.6);
          vec3 edgeCol = vec3(1.65, 0.56, 0.08);
          vec3 coreCol = vec3(2.2, 1.75, 1.05);
          vec3 col = mix(edgeCol, coreCol, rim * (0.78 + turb * 0.22));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    group.add(new THREE.Mesh(geo, surfaceMat));

    // Couronne solaire radiale + reflet anamorphique subtil
    const coronaGeo = new THREE.PlaneGeometry(46, 46);
    const coronaMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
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
          vec2 p = vUv - vec2(0.5);
          float d = length(p) * 2.0;
          float glow = exp(-d * 4.8) * 0.85 + exp(-d * 2.1) * 0.16;
          // Rayons anamorphiques discrets
          float streak = exp(-abs(p.y) * 64.0) * exp(-abs(p.x) * 4.2) * 0.38;
          vec3 col = vec3(1.25, 0.76, 0.32) * glow + vec3(1.0, 0.68, 0.42) * streak;
          gl_FragColor = vec4(col, clamp(glow + streak, 0.0, 0.92));
        }
      `,
    });
    group.add(new THREE.Mesh(coronaGeo, coronaMat));

    return { group, surfaceMat };
  }

  private createNebulaSkybox(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(320, 40, 28);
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
            p *= 2.08;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          // Plan galactique incliné (Voie Lactée)
          float galPlane = vDir.y * 0.85 + vDir.x * 0.38 - vDir.z * 0.25;
          float band = exp(-pow(galPlane * 2.9, 2.0));
          float n1 = fbm(vDir * 3.8);
          float n2 = fbm(vDir * 7.5 + vec3(n1 * 1.4));
          float dustLane = smoothstep(0.32, 0.72, n2);

          vec3 base = vec3(0.010, 0.015, 0.030);
          vec3 coreBlue = vec3(0.03, 0.10, 0.18) * band * n1;
          vec3 nebulaCyan = vec3(0.02, 0.14, 0.22) * band * dustLane * 0.9;
          vec3 nebulaAmber = vec3(0.14, 0.065, 0.025) * band * pow(n1, 1.8) * smoothstep(-0.3, 0.8, vDir.x);
          vec3 deepViolet = vec3(0.045, 0.022, 0.075) * smoothstep(0.45, 0.9, fbm(vDir * 2.6 + 4.0)) * 0.55;

          gl_FragColor = vec4(base + coreBlue + nebulaCyan + nebulaAmber + deepViolet, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createStarfield(): { points: THREE.Points; mat: THREE.ShaderMaterial } {
    const count = 2400;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 175 + Math.random() * 115;
      const theta = Math.random() * Math.PI * 2;
      // Légère concentration près du plan galactique
      const u = Math.random() < 0.35 ? (Math.random() - 0.5) * 0.45 : Math.random() * 2 - 1;
      const phi = Math.acos(Math.max(-1, Math.min(1, u)));
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      const b = 0.55 + Math.pow(Math.random(), 2.2) * 0.85;
      if (tint < 0.25) {
        colors[i * 3] = 0.68 * b;
        colors[i * 3 + 1] = 0.88 * b;
        colors[i * 3 + 2] = 1.0 * b;
      } else if (tint > 0.82) {
        colors[i * 3] = 1.0 * b;
        colors[i * 3 + 1] = 0.84 * b;
        colors[i * 3 + 2] = 0.62 * b;
      } else {
        colors[i * 3] = b;
        colors[i * 3 + 1] = b;
        colors[i * 3 + 2] = b;
      }
      sizes[i] = Math.random() < 0.06 ? 4.8 + Math.random() * 3.0 : 1.4 + Math.random() * 2.4;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        precision highp float;
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.72 + 0.28 * sin(uTime * (1.2 + fract(aPhase) * 2.2) + aPhase);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          float a = exp(-d * d * 3.4);
          gl_FragColor = vec4(vColor * vTwinkle, a);
        }
      `,
    });
    return { points: new THREE.Points(geo, mat), mat };
  }

  private createGasGiant(): THREE.Group {
    const g = new THREE.Group();
    g.position.set(-76, 26, -114);
    g.rotation.z = 0.36;
    g.rotation.x = 0.22;

    const planetGeo = new THREE.SphereGeometry(16, 40, 32);
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        varying vec3 vWorldPos;
        void main() {
          vNormal = normalize(mat3(modelMatrix) * normal);
          vPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        varying vec3 vWorldPos;
        void main() {
          float swirl = sin(vPos.x * 0.24 + vPos.z * 0.2) * 1.4 + cos(vPos.y * 0.45) * 0.8;
          float bands = 0.5 + 0.5 * sin(vPos.y * 0.95 + swirl);
          float bands2 = 0.5 + 0.5 * cos(vPos.y * 2.1 - swirl * 0.5);
          vec3 c1 = vec3(0.06, 0.12, 0.21);
          vec3 c2 = vec3(0.22, 0.30, 0.38);
          vec3 c3 = vec3(0.38, 0.29, 0.22);
          vec3 col = mix(mix(c1, c2, bands), c3, bands2 * 0.32);

          vec3 L = normalize(vec3(0.8, 0.28, 0.55));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float light = smoothstep(-0.15, 0.65, dot(vNormal, L));
          float fres = pow(1.0 - max(0.0, dot(vNormal, V)), 3.5);
          vec3 finalCol = col * (0.04 + light * 0.96) + vec3(0.18, 0.48, 0.78) * fres * (0.15 + light * 0.65);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
    g.add(new THREE.Mesh(planetGeo, planetMat));

    // Anneaux avec multiples divisions de Cassini et ombre projetée de la planète
    const ringGeo = new THREE.RingGeometry(21, 35, 96);
    const ringMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        precision highp float;
        varying vec2 vUv;
        varying vec3 vLocalPos;
        void main() {
          vUv = uv;
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        varying vec3 vLocalPos;
        void main() {
          float r = length(vLocalPos.xy);
          float t = clamp((r - 21.0) / 14.0, 0.0, 1.0);
          float fine = 0.5 + 0.5 * sin(t * 95.0);
          float cassini = smoothstep(0.03, 0.06, abs(t - 0.58));
          float encke = smoothstep(0.012, 0.025, abs(t - 0.84));
          float density = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.9, t) * cassini * encke;

          // Ombre cylindrique projetée par la géante gazeuse derrière elle
          vec2 sun2d = normalize(vec2(0.8, 0.55));
          float along = dot(vLocalPos.xy, sun2d);
          float perp = length(vLocalPos.xy - sun2d * along);
          float shadow = along < 0.0 ? smoothstep(13.5, 16.8, perp) : 1.0;

          vec3 col = mix(vec3(0.42, 0.52, 0.64), vec3(0.76, 0.68, 0.56), fine);
          gl_FragColor = vec4(col * (0.14 + 0.86 * shadow), density * (0.18 + 0.34 * fine));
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
    this.envMapTex?.dispose();
    this.envMapTex = buildProceduralEnvMap(this.renderer);
    if (this.envMapTex) this.scene.environment = this.envMapTex;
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

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (obj.parent === this.planetGroup) return;
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m.dispose();
      }
    });

    this.envMapTex?.dispose();
    if (this.composer) {
      this.composer.renderTarget1?.dispose();
      this.composer.renderTarget2?.dispose();
      this.composer.dispose();
    }
    this.renderer.dispose();
  }
}
