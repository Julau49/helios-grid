import * as THREE from 'three';

/**
 * Anneau de Dyson 3D autour de la planète — 5 stades constructibles visibles progressivement :
 * 1. Ancres Orbitales  2. Squelette Torique  3. Collecteurs Photovoltaïques
 * 4. Relais Supraconducteurs  5. Activation du Cœur Hélios
 */
export class DysonRingMesh {
  public group: THREE.Group;
  private stages: THREE.Group[] = [];
  private currentStage = 0;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    this.group.rotation.x = 0.22;
    this.group.rotation.z = -0.18;

    const ringR = planetRadius + 3.4;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3b4555,
      metalness: 0.85,
      roughness: 0.3,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: new THREE.Color(0xffb703),
      emissiveIntensity: 1.9,
      toneMapped: false,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: new THREE.Color(0x00e5ff),
      emissiveIntensity: 2.3,
      toneMapped: false,
    });
    const solarSailMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      emissive: new THREE.Color(0x0a2540),
      emissiveIntensity: 0.8,
      metalness: 0.7,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });

    // Stade 1 : 12 Ancres Orbitales
    const s1 = new THREE.Group();
    const anchorGeo = new THREE.BoxGeometry(0.45, 0.28, 0.45);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = new THREE.Mesh(anchorGeo, steelMat);
      m.position.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
      m.rotation.y = -a;
      s1.add(m);
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), amberMat);
      beacon.position.set(Math.cos(a) * ringR, 0.26, Math.sin(a) * ringR);
      s1.add(beacon);
    }
    this.stages.push(s1);

    // Stade 2 : Squelette Torique
    const s2 = new THREE.Group();
    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(ringR + 0.14, 0.065, 8, 96), steelMat);
    frameOuter.rotation.x = Math.PI * 0.5;
    const frameInner = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.14, 0.065, 8, 96), steelMat);
    frameInner.rotation.x = Math.PI * 0.5;
    s2.add(frameOuter, frameInner);
    this.stages.push(s2);

    // Stade 3 : Collecteurs Photovoltaïques
    const s3 = new THREE.Group();
    const sailGeo = new THREE.BoxGeometry(1.1, 0.04, 0.65);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const sail = new THREE.Mesh(sailGeo, solarSailMat);
      sail.position.set(Math.cos(a) * (ringR + 0.45), 0, Math.sin(a) * (ringR + 0.45));
      sail.rotation.y = -a;
      sail.rotation.z = 0.25;
      s3.add(sail);
    }
    this.stages.push(s3);

    // Stade 4 : Relais Supraconducteurs
    const s4 = new THREE.Group();
    const conduit = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.045, 8, 96), cyanMat);
    conduit.rotation.x = Math.PI * 0.5;
    s4.add(conduit);
    this.stages.push(s4);

    // Stade 5 : Activation du Cœur Hélios
    const s5 = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.11, 10, 96), amberMat);
    halo.rotation.x = Math.PI * 0.5;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.55, 0.035, 8, 96), cyanMat);
    innerRing.rotation.x = Math.PI * 0.5;
    s5.add(halo, innerRing);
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
    this.group.rotation.y += dt * 0.09;
    if (this.currentStage >= 5) {
      const s = 1 + Math.sin(timeSec * 2.2) * 0.012;
      this.stages[4].scale.set(s, 1, s);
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
