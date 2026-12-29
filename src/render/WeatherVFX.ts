import * as THREE from 'three';
import type { TileData } from '../engine/types';

interface MeteorFX {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  target: THREE.Vector3;
  elapsed: number;
  duration: number;
  intercepted: boolean;
  defenderPos?: THREE.Vector3;
  laserLine?: THREE.Line;
}

interface ShockwaveFX {
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
}

const _up = new THREE.Vector3(0, 1, 0);
const _tmpPos = new THREE.Vector3();
const _tmpNorm = new THREE.Vector3();

/**
 * Effets météorologiques : météorites, lasers d'interception pré-alloués (zéro new THREE.* en update),
 * ondes de choc d'impact et camera shake. Dispose complet des géométries et matériaux.
 */
export class WeatherVFX {
  public group: THREE.Group;
  private meteors: MeteorFX[] = [];
  private waves: ShockwaveFX[] = [];
  private tiles: TileData[];
  private planetRadius: number;
  private meteorGeo: THREE.DodecahedronGeometry;
  private meteorMat: THREE.MeshStandardMaterial;
  private waveGeo: THREE.RingGeometry;
  private onImpactCb?: (shake: number) => void;

  constructor(tiles: TileData[], planetRadius: number, onImpact?: (shake: number) => void) {
    this.tiles = tiles;
    this.planetRadius = planetRadius;
    this.onImpactCb = onImpact;
    this.group = new THREE.Group();

    this.meteorGeo = new THREE.DodecahedronGeometry(0.14, 0);
    this.meteorMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c25,
      emissive: new THREE.Color(0xff4d00),
      emissiveIntensity: 1.65,
      roughness: 0.72,
    });
    this.waveGeo = new THREE.RingGeometry(0.12, 0.24, 24);
    this.waveGeo.rotateX(-Math.PI * 0.5);
  }

  public spawnMeteor(targetTileId: number, intercepted: boolean, defenderTileId?: number): void {
    const t = this.tiles[targetTileId];
    if (!t) return;
    const n = new THREE.Vector3(t.normal[0], t.normal[1], t.normal[2]).normalize();
    const target = n.clone().multiplyScalar(this.planetRadius + t.altitude + 0.08);
    const tangent = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const start = n.clone().multiplyScalar(this.planetRadius + 6.5).addScaledVector(tangent, 2.5);

    const mesh = new THREE.Mesh(this.meteorGeo, this.meteorMat);
    mesh.position.copy(start);
    this.group.add(mesh);

    let defenderPos: THREE.Vector3 | undefined;
    let laserLine: THREE.Line | undefined;
    if (intercepted && defenderTileId !== undefined && this.tiles[defenderTileId]) {
      const dt = this.tiles[defenderTileId];
      defenderPos = new THREE.Vector3(dt.normal[0], dt.normal[1], dt.normal[2])
        .normalize()
        .multiplyScalar(this.planetRadius + dt.altitude + 0.55);
      // Pré-allouer la ligne laser hors boucle update()
      const mid = start.clone().lerp(target, 0.55);
      const lGeo = new THREE.BufferGeometry().setFromPoints([defenderPos, mid]);
      const lMat = new THREE.LineBasicMaterial({
        color: 0x00ff9d,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
      });
      laserLine = new THREE.Line(lGeo, lMat);
      laserLine.visible = false;
      this.group.add(laserLine);
    }

    this.meteors.push({
      mesh,
      start,
      target,
      elapsed: 0,
      duration: 1.05,
      intercepted,
      defenderPos,
      laserLine,
    });
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.waveGeo, mat);
    mesh.position.copy(pos);
    _tmpNorm.copy(pos).normalize();
    mesh.quaternion.setFromUnitVectors(_up, _tmpNorm);
    this.group.add(mesh);
    this.waves.push({ mesh, elapsed: 0, duration: 0.75 });
  }

  public update(dt: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.elapsed += dt;
      const p = Math.min(1, m.elapsed / m.duration);
      m.mesh.position.lerpVectors(m.start, m.target, p);
      m.mesh.rotation.x += dt * 6;
      m.mesh.rotation.y += dt * 4;

      if (m.intercepted && m.laserLine && p >= 0.55 && !m.laserLine.visible) {
        m.laserLine.visible = true;
        _tmpPos.copy(m.mesh.position);
        this.spawnShockwave(_tmpPos, 0x00ff9d);
        this.group.remove(m.mesh);
        m.elapsed = m.duration - 0.16;
      }

      if (p >= 1) {
        if (!m.intercepted) {
          this.spawnShockwave(m.target, 0xff1e42);
          this.onImpactCb?.(0.24);
          this.group.remove(m.mesh);
        }
        if (m.laserLine) {
          this.group.remove(m.laserLine);
          m.laserLine.geometry.dispose();
          (m.laserLine.material as THREE.Material).dispose();
        }
        this.meteors.splice(i, 1);
      }
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.elapsed += dt;
      const p = Math.min(1, w.elapsed / w.duration);
      const s = 1 + p * 5.2;
      w.mesh.scale.set(s, s, s);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
      if (p >= 1) {
        (w.mesh.material as THREE.Material).dispose();
        this.group.remove(w.mesh);
        this.waves.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    for (const m of this.meteors) {
      this.group.remove(m.mesh);
      if (m.laserLine) {
        this.group.remove(m.laserLine);
        m.laserLine.geometry.dispose();
        (m.laserLine.material as THREE.Material).dispose();
      }
    }
    this.meteors.length = 0;

    for (const w of this.waves) {
      this.group.remove(w.mesh);
      (w.mesh.material as THREE.Material).dispose();
    }
    this.waves.length = 0;

    this.meteorGeo.dispose();
    this.meteorMat.dispose();
    this.waveGeo.dispose();
  }
}
