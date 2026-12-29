import * as THREE from 'three';

const MAX_SATS = 14;
const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat = new THREE.Matrix4();

/**
 * Trafic spatial évolutif en orbite basse : micro-satellites relais et cargos de liaison
 * qui se multiplient à mesure que la colonie progresse (Actes I -> V).
 * Zéro allocation new THREE.* dans update().
 */
export class OrbitalTrafficSystem {
  public group: THREE.Group;
  private mesh: THREE.InstancedMesh;
  private geo: THREE.SphereGeometry;
  private mat: THREE.MeshStandardMaterial;
  private orbitR = new Float32Array(MAX_SATS);
  private speed = new Float32Array(MAX_SATS);
  private phase = new Float32Array(MAX_SATS);
  private incl = new Float32Array(MAX_SATS);
  private asc = new Float32Array(MAX_SATS);
  private activeCount = 1;

  constructor(planetRadius: number) {
    this.group = new THREE.Group();
    this.geo = new THREE.SphereGeometry(0.044, 8, 6);
    this.geo.scale(1.45, 0.72, 0.92);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      emissive: new THREE.Color(0xf4c772),
      emissiveIntensity: 0.32,
      metalness: 0.12,
      roughness: 0.55,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_SATS);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < MAX_SATS; i++) {
      this.orbitR[i] = planetRadius + 1.05 + (i % 5) * 0.42;
      this.speed[i] = 0.14 + (i % 4) * 0.06;
      this.phase[i] = (i / MAX_SATS) * Math.PI * 2;
      this.incl[i] = 0.25 + ((i % 6) - 2.5) * 0.34;
      this.asc[i] = i * 1.13;
    }
    this.mesh.count = this.activeCount;
    this.group.add(this.mesh);
  }

  public setAct(act: number): void {
    const target = act <= 1 ? 1 : act === 2 ? 3 : act === 3 ? 6 : act === 4 ? 10 : MAX_SATS;
    this.activeCount = target;
    this.mesh.count = target;
  }

  public update(timeSec: number): void {
    for (let i = 0; i < this.activeCount; i++) {
      const a = this.phase[i] + timeSec * this.speed[i];
      const r = this.orbitR[i];
      const inc = this.incl[i];
      const asc = this.asc[i];

      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const ly = Math.sin(a) * Math.sin(inc) * r;
      const cA = Math.cos(asc);
      const sA = Math.sin(asc);
      _pos.set(lx * cA - lz * sA, ly, lx * sA + lz * cA);

      _dir.set(-Math.sin(a), Math.cos(a) * Math.sin(inc), Math.cos(a)).normalize();
      _look.copy(_pos).add(_dir);
      _mat.lookAt(_pos, _look, _dir);
      _quat.setFromRotationMatrix(_mat);
      _mat.compose(_pos, _quat, _scale);
      this.mesh.setMatrixAt(i, _mat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
