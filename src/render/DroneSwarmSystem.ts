import * as THREE from 'three';

const MAX_DRONES = 32;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _scale = new THREE.Vector3(1, 1, 1);
const _look = new THREE.Vector3();
const _dir = new THREE.Vector3();

/**
 * Essaim orbital de drones cargo et de maintenance (InstancedMesh, zéro allocation en boucle).
 */
export class DroneSwarmSystem {
  public mesh: THREE.InstancedMesh;
  private geo: THREE.BufferGeometry;
  private mat: THREE.MeshStandardMaterial;
  private orbitR: Float32Array;
  private speed: Float32Array;
  private phase: Float32Array;
  private incl: Float32Array;
  private asc: Float32Array;
  private count = 6;

  constructor(planetRadius: number) {
    this.geo = new THREE.OctahedronGeometry(0.065, 0);
    this.geo.scale(1.8, 0.55, 0.9);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(0x00e5ff),
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.7,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_DRONES);
    this.mesh.frustumCulled = false;

    this.orbitR = new Float32Array(MAX_DRONES);
    this.speed = new Float32Array(MAX_DRONES);
    this.phase = new Float32Array(MAX_DRONES);
    this.incl = new Float32Array(MAX_DRONES);
    this.asc = new Float32Array(MAX_DRONES);

    for (let i = 0; i < MAX_DRONES; i++) {
      this.orbitR[i] = planetRadius + 0.55 + (i % 6) * 0.22;
      this.speed[i] = 0.24 + (i % 5) * 0.08;
      this.phase[i] = (i / MAX_DRONES) * Math.PI * 2;
      this.incl[i] = ((i % 7) - 3) * 0.28;
      this.asc[i] = i * 0.618 * Math.PI;
    }
    this.mesh.count = this.count;
  }

  public setDroneCount(droneHubs: number, launchPads: number): void {
    this.count = Math.min(MAX_DRONES, Math.max(4, 4 + droneHubs * 4 + launchPads * 2));
    this.mesh.count = this.count;
  }

  public update(timeSec: number): void {
    for (let i = 0; i < this.count; i++) {
      const a = this.phase[i] + timeSec * this.speed[i];
      const r = this.orbitR[i];
      const inc = this.incl[i];
      const asc = this.asc[i];

      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const ly = Math.sin(a) * Math.sin(inc) * r;

      const cosA = Math.cos(asc);
      const sinA = Math.sin(asc);
      _pos.set(lx * cosA - lz * sinA, ly, lx * sinA + lz * cosA);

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
