import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildProceduralEnvMap } from './ProceduralEnvMap';
import { getProceduralTextures } from './ProceduralTextures';
import { disposeSharedStylizedResources } from './StylizedShader';

export type RenderQuality = 'quality' | 'eco';
export type BloomMode = 'hdr' | 'ldr' | 'direct';

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Gestionnaire de scène Three.js studio, blindé contre les artefacts GPU Apple iOS Safari :
 * - Sur iOS WebKit : désactive HalfFloatType UnrealBloomPass (source connue de rectangles/traits noirs
 *   lors des drags) et utilise un rendu direct ACES Filmic ultra-rapide + DPR plafonné à 1.5
 * - Skybox Nébuleuse pré-cuite 512×256 (1 lookup texture au lieu de 8 fbm 3D par pixel !)
 * - Environment Map HDR procédurale (PMREMGenerator) pour reflets métalliques profonds
 * - Gestion webglcontextlost / webglcontextrestored et dispose() complet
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
  private crescentMoon: THREE.Mesh;
  private starfield: THREE.Points;
  private stardust: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  private stardustMat: THREE.ShaderMaterial;
  private sunSurfaceMat: THREE.ShaderMaterial;
  private envMapTex: THREE.Texture | null = null;
  private haloTex: THREE.CanvasTexture | null = null;
  private haloMat: THREE.SpriteMaterial | null = null;
  private haloSprite: THREE.Sprite | null = null;
  private contextLost = false;
  private timeSec = 0;
  private isIOS = isIOSDevice();
  private onContextRestoredCb?: () => void;

  constructor(canvas: HTMLCanvasElement, onContextRestored?: () => void) {
    this.canvas = canvas;
    this.onContextRestoredCb = onContextRestored;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isIOS, // plus rapide et évite bugs MSAA sur certains iOS WebGL2
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setClearColor(0x0f1d3a, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1d3a);

    // Environment Map HDR procédurale
    this.envMapTex = buildProceduralEnvMap(this.renderer);
    if (this.envMapTex) {
      this.scene.environment = this.envMapTex;
    }

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.2, 460);
    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    // Éclairage Diorama peint & doux (crème chaude + grand remplissage ciel bleu + ombres indigo veloutées)
    this.sunLight = new THREE.DirectionalLight(0xfff2d6, 2.15);
    this.sunLight.position.set(24, 10, 18);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x64e1ff, 0.85);
    this.rimLight.position.set(-22, 14, -20);
    this.scene.add(this.rimLight);

    this.ambientLight = new THREE.HemisphereLight(0x8cc8ff, 0x304d82, 0.95);
    this.scene.add(this.ambientLight);

    const sunBuilt = this.createSunAssembly();
    this.sunGroup = sunBuilt.group;
    this.sunSurfaceMat = sunBuilt.surfaceMat;
    this.scene.add(this.sunGroup);

    const stars = this.createStarfield();
    this.starfield = stars.points;
    this.starMat = stars.mat;
    this.scene.add(this.starfield);
    const dust = this.createOrbitalStardust();
    this.stardust = dust.points;
    this.stardustMat = dust.mat;
    this.scene.add(this.stardust);
    this.scene.add(this.createNebulaSkybox());
    this.gasGiant = this.createGasGiant();
    this.scene.add(this.gasGiant);
    this.crescentMoon = this.createCrescentMoon();
    this.scene.add(this.crescentMoon);

    this.setQuality('quality');
    this.initPostProcessing();
    // Compensation OLED / sans HalfFloat bloom sur iOS Safari : exposition légère + halo additif solaire doux
    if (this.bloomMode === 'direct') {
      this.renderer.toneMappingExposure = 1.04;
      const haloCanvas = document.createElement('canvas');
      haloCanvas.width = 128;
      haloCanvas.height = 128;
      const hCtx = haloCanvas.getContext('2d');
      if (hCtx) {
        const g = hCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
        g.addColorStop(0, 'rgba(255, 244, 214, 0.56)');
        g.addColorStop(0.32, 'rgba(255, 204, 152, 0.24)');
        g.addColorStop(0.7, 'rgba(255, 172, 132, 0.06)');
        g.addColorStop(1, 'rgba(255, 160, 128, 0.0)');
        hCtx.fillStyle = g;
        hCtx.fillRect(0, 0, 128, 128);
      }
      this.haloTex = new THREE.CanvasTexture(haloCanvas);
      this.haloMat = new THREE.SpriteMaterial({
        map: this.haloTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.66,
      });
      this.haloSprite = new THREE.Sprite(this.haloMat);
      this.haloSprite.scale.set(60, 60, 1);
      this.sunGroup.add(this.haloSprite);
    }
    this.resize();
    this.bindContextEvents();
  }

  private detectHdrSupport(): boolean {
    if (this.isIOS) return false;
    const gl = this.renderer.getContext();
    if (!this.renderer.capabilities.isWebGL2) return false;
    const extHalf = gl.getExtension('EXT_color_buffer_half_float');
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    return Boolean(extHalf || extFloat);
  }

  private initPostProcessing(): void {
    // Sur iOS Safari : rendu direct ACES Filmic (0 rectangle noir, 60 FPS stables, zéro overdraw HalfFloat)
    if (this.isIOS) {
      this.composer = null;
      this.bloomPass = null;
      this.bloomMode = 'direct';
      return;
    }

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
        ? new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.34, 1.28)
        : new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.24, 0.94);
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
    const maxDpr = q === 'quality' ? (this.isIOS ? 1.5 : 2) : 1.0;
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

  public updateSunDirection(dir: [number, number, number], dt: number, eclipseDim = 1.0): void {
    this.timeSec += dt;
    this.sunLight.position.set(dir[0] * 48, dir[1] * 48, dir[2] * 48);
    this.sunLight.intensity = 2.15 * eclipseDim;
    this.rimLight.position.set(-dir[0] * 38, dir[1] * 18 + 10, -dir[2] * 38);
    this.sunGroup.position.set(dir[0] * 148, dir[1] * 148, dir[2] * 148);
    this.sunGroup.lookAt(this.camera.position);
    this.sunSurfaceMat.uniforms.uTime.value = this.timeSec;
    this.starMat.uniforms.uTime.value = this.timeSec;
    this.stardustMat.uniforms.uTime.value = this.timeSec;
    this.gasGiant.rotation.y += dt * 0.008;
    this.crescentMoon.rotation.y += dt * 0.005;
    this.starfield.rotation.y += dt * 0.001;
    this.stardust.rotation.y += dt * 0.018;
  }

  public render(): void {
    if (this.contextLost) return;
    if (this.composer && this.quality === 'quality' && !this.isIOS) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private createSunAssembly(): { group: THREE.Group; surfaceMat: THREE.ShaderMaterial } {
    const group = new THREE.Group();

    const geo = new THREE.SphereGeometry(5.2, 28, 20);
    const surfaceMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vec3 n = normalMatrix * normal;
          vNormal = n / max(length(n), 1e-5);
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
          float rim = pow(max(0.0001, vNormal.z), 0.6);
          vec3 edgeCol = vec3(1.28, 0.76, 0.42);
          vec3 coreCol = vec3(1.65, 1.50, 1.18);
          vec3 col = mix(edgeCol, coreCol, rim * (0.78 + turb * 0.22));
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), 1.0);
        }
      `,
    });
    group.add(new THREE.Mesh(geo, surfaceMat));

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
          float glow = exp(-d * 4.4) * 0.76 + exp(-d * 2.0) * 0.14;
          float streak = exp(-abs(p.y) * 58.0) * exp(-abs(p.x) * 4.4) * 0.24;
          vec3 col = vec3(1.18, 0.90, 0.66) * glow + vec3(1.00, 0.78, 0.64) * streak;
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.35)), clamp(glow + streak, 0.0, 0.82));
        }
      `,
    });
    group.add(new THREE.Mesh(coronaGeo, coronaMat));

    return { group, surfaceMat };
  }

  private createNebulaSkybox(): THREE.Mesh {
    const atlas = getProceduralTextures();
    const geo = new THREE.SphereGeometry(320, 32, 20);
    const mat = new THREE.MeshBasicMaterial({
      map: atlas.nebula,
      side: THREE.BackSide,
      depthWrite: false,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createStarfield(): { points: THREE.Points; mat: THREE.ShaderMaterial } {
    const count = this.isIOS ? 1400 : 2200;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 175 + Math.random() * 115;
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() < 0.35 ? (Math.random() - 0.5) * 0.45 : Math.random() * 2 - 1;
      const phi = Math.acos(Math.max(-1, Math.min(1, u)));
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      const b = 0.55 + Math.pow(Math.random(), 2.2) * 0.85;
      if (tint < 0.25) {
        colors[i * 3] = 0.74 * b;
        colors[i * 3 + 1] = 0.90 * b;
        colors[i * 3 + 2] = 1.0 * b;
      } else if (tint > 0.72) {
        colors[i * 3] = 1.0 * b;
        colors[i * 3 + 1] = 0.85 * b;
        colors[i * 3 + 2] = 0.72 * b;
      } else if (tint > 0.55) {
        colors[i * 3] = 0.89 * b;
        colors[i * 3 + 1] = 0.83 * b;
        colors[i * 3 + 2] = 1.0 * b;
      } else {
        colors[i * 3] = 1.0 * b;
        colors[i * 3 + 1] = 0.96 * b;
        colors[i * 3 + 2] = 0.88 * b;
      }
      sizes[i] = Math.random() < 0.06 ? 4.4 + Math.random() * 2.5 : 1.4 + Math.random() * 2.2;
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
          gl_FragColor = vec4(clamp(vColor * vTwinkle, vec3(0.0), vec3(1.5)), clamp(a, 0.0, 1.0));
        }
      `,
    });
    return { points: new THREE.Points(geo, mat), mat };
  }

  private createOrbitalStardust(): { points: THREE.Points; mat: THREE.ShaderMaterial } {
    const count = 160;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const r = 7.4 + Math.random() * 14.5;
      const tilt = (Math.random() - 0.5) * 3.8;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = tilt + Math.sin(a * 2.0) * 0.9;
      pos[i * 3 + 2] = Math.sin(a) * r;

      const warm = i % 2 === 0;
      colors[i * 3] = warm ? 1.0 : 0.72;
      colors[i * 3 + 1] = warm ? 0.89 : 0.90;
      colors[i * 3 + 2] = warm ? 0.68 : 1.0;
      sizes[i] = 1.6 + Math.random() * 2.1;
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
        varying float vAlpha;
        void main() {
          vColor = color;
          vAlpha = 0.20 + 0.24 * (0.5 + 0.5 * sin(uTime * 1.1 + aPhase));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          float a = exp(-d * d * 3.8) * vAlpha;
          gl_FragColor = vec4(clamp(vColor, vec3(0.0), vec3(1.2)), clamp(a, 0.0, 0.55));
        }
      `,
    });
    return { points: new THREE.Points(geo, mat), mat };
  }

  private createCrescentMoon(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(2.8, 22, 16);
    const mat = new THREE.ShaderMaterial({
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 n = mat3(modelMatrix) * normal;
          float len = length(n);
          vNormal = len > 0.0001 ? n / len : vec3(0.0, 1.0, 0.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = vNormal / max(length(vNormal), 1e-5);
          vec3 V = (cameraPosition - vWorldPos) / max(length(cameraPosition - vWorldPos), 1e-5);
          vec3 L = normalize(vec3(0.82, 0.30, 0.48));
          float lit = smoothstep(-0.08, 0.48, dot(N, L));
          float rim = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 2.6) * 0.24;
          vec3 darkCol = vec3(0.10, 0.16, 0.34);
          vec3 creamCol = vec3(0.98, 0.93, 0.82);
          vec3 col = mix(darkCol, creamCol, lit) + vec3(0.98, 0.86, 0.68) * rim * lit;
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.15)), 1.0);
        }
      `,
    });
    const moon = new THREE.Mesh(geo, mat);
    moon.position.set(-59, -56, -78);
    return moon;
  }

  private createGasGiant(): THREE.Group {
    const g = new THREE.Group();
    // Cadrée en haut à droite du champ portrait sans masquer HELIOS GRID
    g.position.set(-48, -9, -106);
    g.rotation.z = 0.36;
    g.rotation.x = 0.24;

    const planetGeo = new THREE.SphereGeometry(10.5, 32, 24);
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        varying vec3 vWorldPos;
        void main() {
          vec3 n = mat3(modelMatrix) * normal;
          vNormal = n / max(length(n), 1e-5);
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
          vec3 c1 = vec3(0.28, 0.36, 0.62);
          vec3 c2 = vec3(0.54, 0.66, 0.86);
          vec3 c3 = vec3(0.88, 0.74, 0.68);
          vec3 col = mix(mix(c1, c2, bands), c3, bands2 * 0.42);

          vec3 L = normalize(vec3(0.8, 0.28, 0.55));
          vec3 vd = cameraPosition - vWorldPos;
          vec3 V = vd / max(length(vd), 1e-5);
          vec3 N = vNormal / max(length(vNormal), 1e-5);
          float light = smoothstep(-0.20, 0.72, dot(N, L));
          float fres = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 3.0);
          vec3 finalCol = col * (0.28 + light * 0.76) + vec3(0.55, 0.82, 1.0) * fres * (0.28 + light * 0.52);
          gl_FragColor = vec4(clamp(finalCol, vec3(0.0), vec3(1.5)), 1.0);
        }
      `,
    });
    g.add(new THREE.Mesh(planetGeo, planetMat));

    const ringGeo = new THREE.RingGeometry(13.8, 22.8, 72);
    const ringMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        precision highp float;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vLocalPos;
        void main() {
          float r = length(vLocalPos.xy);
          float t = clamp((r - 13.8) / 9.0, 0.0, 1.0);
          float fine = 0.5 + 0.5 * sin(t * 95.0);
          float cassini = smoothstep(0.03, 0.06, abs(t - 0.58));
          float encke = smoothstep(0.012, 0.025, abs(t - 0.84));
          float density = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.9, t) * cassini * encke;

          vec2 sun2d = normalize(vec2(0.8, 0.55));
          float along = dot(vLocalPos.xy, sun2d);
          float perp = length(vLocalPos.xy - sun2d * along);
          float shadow = along < 0.0 ? smoothstep(9.0, 11.2, perp) : 1.0;

          vec3 col = mix(vec3(0.74, 0.86, 0.98), vec3(0.96, 0.88, 0.78), fine);
          gl_FragColor = vec4(col * (0.36 + 0.64 * shadow), clamp(density * (0.22 + 0.34 * fine), 0.0, 0.82));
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
    this.haloTex?.dispose();
    this.haloTex = null;
    this.haloMat?.dispose();
    this.haloMat = null;
    this.haloSprite = null;
    disposeSharedStylizedResources();
    if (this.composer) {
      this.composer.renderTarget1?.dispose();
      this.composer.renderTarget2?.dispose();
      this.composer.dispose();
    }
    this.renderer.dispose();
  }
}
