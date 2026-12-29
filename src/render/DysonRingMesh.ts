import * as THREE from 'three';

/**
 * Anneau de Dyson 3D monumental (5 stades constructibles progressifs) :
 * 1. 12 Ancres Orbitales articulées avec balises HDR
 * 2. Double Squelette Torique en treillis acier/titane
 * 3. 36 Collecteurs Photovoltaïques orientés vers l'étoile
 * 4. Conduits Supraconducteurs cyan pulsants
 * 5. Activation du Cœur Hélios (champ de résonance GLSL volumétrique Fresnel)
 */
export class DysonRingMesh {
  public group: THREE.Group;
  private stages: THREE.Group[] = [];
  private energyMat: THREE.ShaderMaterial;
  private currentStage = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    this.group.rotation.x = 0.22;
    this.group.rotation.z = -0.18;

    const ringR = planetRadius + 3.65;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3b4759,
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.6,
    });
    const tiMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.65,
      roughness: 0.30,
      envMapIntensity: 1.6,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: new THREE.Color(0xffb703),
      emissiveIntensity: 2.3,
      toneMapped: false,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: new THREE.Color(0x00e5ff),
      emissiveIntensity: 2.6,
      toneMapped: false,
    });
    const solarSailMat = new THREE.MeshStandardMaterial({
      color: 0x163963,
      emissive: new THREE.Color(0x071e38),
      emissiveIntensity: 0.9,
      metalness: 0.72,
      roughness: 0.16,
      side: THREE.DoubleSide,
    });

    // Stade 1 : 12 Ancres Orbitales doubles + balises
    const s1 = new THREE.Group();
    const anchorGeo = new THREE.BoxGeometry(0.55, 0.32, 0.48);
    const trussGeo = new THREE.BoxGeometry(0.18, 0.68, 0.18);
    const beaconGeo = new THREE.OctahedronGeometry(0.12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const node = new THREE.Group();
      node.position.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
      node.rotation.y = -a;
      node.add(new THREE.Mesh(anchorGeo, steelMat));
      const spire = new THREE.Mesh(trussGeo, tiMat);
      node.add(spire);
      const bTop = new THREE.Mesh(beaconGeo, amberMat);
      bTop.position.y = 0.42;
      const bBot = new THREE.Mesh(beaconGeo, amberMat);
      bBot.position.y = -0.42;
      node.add(bTop, bBot);
      s1.add(node);
    }
    this.stages.push(s1);

    // Stade 2 : Double Squelette Torique + entretoises radiales
    const s2 = new THREE.Group();
    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(ringR + 0.18, 0.08, 10, 128), steelMat);
    frameOuter.rotation.x = Math.PI * 0.5;
    const frameInner = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.18, 0.08, 10, 128), tiMat);
    frameInner.rotation.x = Math.PI * 0.5;
    s2.add(frameOuter, frameInner);
    const strutGeo = new THREE.BoxGeometry(0.38, 0.05, 0.05);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const st = new THREE.Mesh(strutGeo, steelMat);
      st.position.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
      st.rotation.y = -a;
      s2.add(st);
    }
    this.stages.push(s2);

    // Stade 3 : 36 Voiles / Collecteurs Photovoltaïques orientés
    const s3 = new THREE.Group();
    const sailGeo = new THREE.BoxGeometry(1.15, 0.035, 0.58);
    const frameGeo = new THREE.BoxGeometry(1.22, 0.045, 0.05);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const wg = new THREE.Group();
      wg.position.set(Math.cos(a) * (ringR + 0.52), 0, Math.sin(a) * (ringR + 0.52));
      wg.rotation.y = -a;
      wg.rotation.z = 0.28;
      wg.add(new THREE.Mesh(sailGeo, solarSailMat));
      wg.add(new THREE.Mesh(frameGeo, tiMat));
      s3.add(wg);
    }
    this.stages.push(s3);

    // Stade 4 : Double Conduit Supraconducteur cyan
    const s4 = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.055, 10, 128), cyanMat);
    c1.rotation.x = Math.PI * 0.5;
    c1.position.y = 0.14;
    const c2 = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.055, 10, 128), cyanMat);
    c2.rotation.x = Math.PI * 0.5;
    c2.position.y = -0.14;
    s4.add(c1, c2);
    this.stages.push(s4);

    // Stade 5 : Activation du Cœur Hélios (champ de résonance torique GLSL animé)
    const s5 = new THREE.Group();
    this.energyMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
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
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.x * 36.0 - uTime * 5.0);
          float pulse = 0.72 + 0.28 * sin(uTime * 2.6 + vUv.y * 12.0);
          vec3 col = mix(vec3(0.0, 1.45, 2.0), vec3(2.2, 1.45, 0.18), wave);
          gl_FragColor = vec4(clamp(col * pulse, vec3(0.0), vec3(2.0)), clamp(0.42 + 0.35 * wave, 0.0, 0.92));
        }
      `,
    });
    const energyTorus = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.26, 16, 128), this.energyMat);
    energyTorus.rotation.x = Math.PI * 0.5;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.62, 0.042, 8, 128), amberMat);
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
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
  }
}
