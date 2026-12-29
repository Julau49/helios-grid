import * as THREE from 'three';
import { STYLIZED_LIGHTING_GLSL } from './StylizedShader';

function makeDysonMat(
  hex: string,
  spec: number,
  shine: number,
  rim: number,
  rimRgb: [number, number, number],
  sunUniform: { value: THREE.Vector3 },
  doubleSide = false
): THREE.ShaderMaterial {
  const c = new THREE.Color(hex);
  return new THREE.ShaderMaterial({
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uSunDir: sunUniform,
      uSpec: { value: spec },
      uShine: { value: shine },
      uRim: { value: rim },
      uRimCol: { value: new THREE.Vector3(rimRgb[0], rimRgb[1], rimRgb[2]) },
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
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uSpec;
      uniform float uShine;
      uniform float uRim;
      uniform vec3 uRimCol;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      ${STYLIZED_LIGHTING_GLSL}

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 L = safeNormalize(uSunDir);
        vec3 col = applyDioramaLight(uColor, N, V, L, uSpec, uShine, uRim, uRimCol, 0.96);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.22)), 1.0);
      }
    `,
  });
}

/**
 * Anneau de Dyson 3D Diorama monumental (v6.0, 5 stades progressifs) :
 * - Céramique crème (#F4EFE4), laiton satiné (#E8B85C), voiles saphir lisses (#337BC0)
 * - Conduits aqua/miel doux ACES-safe (zéro metalness 0.88, zéro toneMapped: false !)
 * - Stade 5 : halo de résonance torique pastel soyeux
 */
export class DysonRingMesh {
  public group: THREE.Group;
  private stages: THREE.Group[] = [];
  private energyMat: THREE.ShaderMaterial;
  private sunUniform = { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() };
  private currentStage = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    this.group.rotation.x = 0.22;
    this.group.rotation.z = -0.18;

    const ringR = planetRadius + 3.65;

    const ceramicMat = makeDysonMat('#F4EFE4', 0.14, 20.0, 0.26, [0.98, 0.94, 0.88], this.sunUniform);
    const brassMat = makeDysonMat('#E8B85C', 0.28, 30.0, 0.28, [1.0, 0.88, 0.62], this.sunUniform);
    const solarSailMat = makeDysonMat('#337BC0', 0.54, 38.0, 0.34, [0.68, 0.90, 1.0], this.sunUniform, true);
    const honeyMat = new THREE.MeshBasicMaterial({ color: 0xf4c772 });
    const aquaMat = new THREE.MeshBasicMaterial({ color: 0x5cd2f2 });

    // Stade 1 : 12 Ancres Orbitales céramique/laiton + balises rondes miel
    const s1 = new THREE.Group();
    const anchorGeo = new THREE.BoxGeometry(0.55, 0.30, 0.46);
    const trussGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.68, 10);
    const beaconGeo = new THREE.SphereGeometry(0.11, 10, 8);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const node = new THREE.Group();
      node.position.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
      node.rotation.y = -a;
      node.add(new THREE.Mesh(anchorGeo, ceramicMat));
      node.add(new THREE.Mesh(trussGeo, brassMat));
      const bTop = new THREE.Mesh(beaconGeo, honeyMat);
      bTop.position.y = 0.42;
      const bBot = new THREE.Mesh(beaconGeo, honeyMat);
      bBot.position.y = -0.42;
      node.add(bTop, bBot);
      s1.add(node);
    }
    this.stages.push(s1);

    // Stade 2 : Double Squelette Torique céramique/laiton + entretoises radiales
    const s2 = new THREE.Group();
    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(ringR + 0.18, 0.08, 10, 128), brassMat);
    frameOuter.rotation.x = Math.PI * 0.5;
    const frameInner = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.18, 0.08, 10, 128), ceramicMat);
    frameInner.rotation.x = Math.PI * 0.5;
    s2.add(frameOuter, frameInner);
    const strutGeo = new THREE.BoxGeometry(0.38, 0.05, 0.05);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const st = new THREE.Mesh(strutGeo, ceramicMat);
      st.position.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
      st.rotation.y = -a;
      s2.add(st);
    }
    this.stages.push(s2);

    // Stade 3 : 36 Voiles / Collecteurs Saphir orientés
    const s3 = new THREE.Group();
    const sailGeo = new THREE.BoxGeometry(1.15, 0.032, 0.58);
    const frameGeo = new THREE.BoxGeometry(1.22, 0.045, 0.055);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const wg = new THREE.Group();
      wg.position.set(Math.cos(a) * (ringR + 0.52), 0, Math.sin(a) * (ringR + 0.52));
      wg.rotation.y = -a;
      wg.rotation.z = 0.28;
      wg.add(new THREE.Mesh(sailGeo, solarSailMat));
      wg.add(new THREE.Mesh(frameGeo, brassMat));
      s3.add(wg);
    }
    this.stages.push(s3);

    // Stade 4 : Double Conduit Aqua doux
    const s4 = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.05, 10, 128), aquaMat);
    c1.rotation.x = Math.PI * 0.5;
    c1.position.y = 0.14;
    const c2 = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.05, 10, 128), aquaMat);
    c2.rotation.x = Math.PI * 0.5;
    c2.position.y = -0.14;
    s4.add(c1, c2);
    this.stages.push(s4);

    // Stade 5 : Activation du Cœur Hélios (champ de résonance pastel aqua/miel)
    const s5 = new THREE.Group();
    this.energyMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.x * 28.0 - uTime * 3.8);
          float pulse = 0.78 + 0.22 * sin(uTime * 2.2 + vUv.y * 8.0);
          vec3 col = mix(vec3(0.40, 0.86, 0.98), vec3(0.98, 0.82, 0.48), wave);
          gl_FragColor = vec4(clamp(col * pulse, vec3(0.0), vec3(1.15)), clamp(0.28 + 0.30 * wave, 0.0, 0.64));
        }
      `,
    });
    const energyTorus = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.22, 14, 128), this.energyMat);
    energyTorus.rotation.x = Math.PI * 0.5;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.62, 0.04, 8, 128), honeyMat);
    innerRing.rotation.x = Math.PI * 0.5;
    s5.add(energyTorus, innerRing);
    this.stages.push(s5);

    for (const s of this.stages) {
      s.visible = false;
      this.group.add(s);
    }
  }

  public setStage(stage: number): void {
    this.currentStage = Math.max(0, Math.min(5, stage));
    for (let i = 0; i < this.stages.length; i++) {
      this.stages[i].visible = i < this.currentStage;
    }
  }

  public update(dt: number, timeSec: number): void {
    if (this.currentStage <= 0) return;
    this.group.rotation.y += dt * 0.085;
    if (this.currentStage >= 5) {
      this.energyMat.uniforms.uTime.value = timeSec;
    }
  }

  public dispose(): void {
    const disposedMats = new Set<THREE.Material>();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mat = obj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
        } else if (!disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      }
    });
  }
}
