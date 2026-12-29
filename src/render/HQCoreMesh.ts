import * as THREE from 'three';
import type { TileData } from '../engine/types';
import { getProceduralTextures } from './ProceduralTextures';
import { mergeParts } from './buildings/EnergyModels';

const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _norm = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

/**
 * Noyau de Commandement Orbital (Q.G. de Colonie) + Séquence d'Atterrissage :
 * - Dôme habitable pressurisé illuminé (bascule en éclairage de secours rouge/ambre à l'alerte/nuit)
 * - Socle hexagonal brutaliste + 4 pieds amortisseurs + balises d'angle + phare radar rotatif
 * - 2 drones éclaireurs orbitant autour du Q.G.
 * - Capsule d'atterrissage incandescente avec traînée plasma et onde de poussière au toucher
 * Zéro allocation `new THREE.*` dans `update()`.
 */
export class HQCoreMesh {
  public group: THREE.Group;
  private coreGroup: THREE.Group;
  private beaconPivot: THREE.Group;
  private droneA: THREE.Mesh;
  private droneB: THREE.Mesh;
  private domeMat: THREE.MeshStandardMaterial;
  private beaconMat: THREE.MeshStandardMaterial;
  private ringMat: THREE.MeshStandardMaterial;

  // Séquence de descente atmosphérique
  private capsuleGroup: THREE.Group;
  private dustRing: THREE.Mesh;
  private dustMat: THREE.MeshBasicMaterial;
  private landingActive = false;
  private landingTime = 0;
  private touchdownDone = false;
  private dustTime = 99;
  private onTouchdown?: () => void;

  private tileNormal = new THREE.Vector3(0, 1, 0);
  private tileRadius = 5.0;
  private emergency = false;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(tiles: TileData[], planetRadius: number, hqTileId: number, onTouchdown?: () => void) {
    this.group = new THREE.Group();
    this.coreGroup = new THREE.Group();
    this.onTouchdown = onTouchdown;

    const atlas = getProceduralTextures();

    const steelMat = new THREE.MeshStandardMaterial({
      map: atlas.steel.albedo,
      normalMap: atlas.steel.normal,
      roughnessMap: atlas.steel.roughness,
      metalness: 0.85,
      roughness: 0.42,
      envMapIntensity: 1.5,
    });
    const titMat = new THREE.MeshStandardMaterial({
      map: atlas.titanium.albedo,
      normalMap: atlas.titanium.normal,
      roughnessMap: atlas.titanium.roughness,
      metalness: 0.65,
      roughness: 0.32,
      envMapIntensity: 1.6,
    });
    this.domeMat = new THREE.MeshStandardMaterial({
      color: 0xeae4d3,
      emissive: new THREE.Color(0xf2a65a),
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.22,
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0x2ce6ff,
      emissive: new THREE.Color(0x2ce6ff),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.ringMat = new THREE.MeshStandardMaterial({
      color: 0xf2a65a,
      emissive: new THREE.Color(0xf2a65a),
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });

    this.mats.push(steelMat, titMat, this.domeMat, this.beaconMat, this.ringMat);

    // Socle hexagonal + contreforts + 4 vérins d'atterrissage
    const baseGeo = mergeParts([
      new THREE.CylinderGeometry(0.46, 0.56, 0.14, 6).translate(0, 0.06, 0),
      new THREE.CylinderGeometry(0.32, 0.40, 0.12, 8).translate(0, 0.16, 0),
      new THREE.BoxGeometry(0.08, 0.22, 0.16).translate(0.38, 0.08, 0).rotateY(0.4),
      new THREE.BoxGeometry(0.08, 0.22, 0.16).translate(0.38, 0.08, 0).rotateY(1.97),
      new THREE.BoxGeometry(0.08, 0.22, 0.16).translate(0.38, 0.08, 0).rotateY(3.54),
      new THREE.BoxGeometry(0.08, 0.22, 0.16).translate(0.38, 0.08, 0).rotateY(5.11),
    ]);
    const superGeo = mergeParts([
      new THREE.TorusGeometry(0.31, 0.032, 6, 16).rotateX(Math.PI * 0.5).translate(0, 0.22, 0),
      new THREE.CylinderGeometry(0.035, 0.055, 0.54, 6).translate(-0.18, 0.42, -0.14),
      new THREE.CylinderGeometry(0.09, 0.11, 0.18, 6).translate(0.22, 0.24, 0.14),
      new THREE.BoxGeometry(0.14, 0.09, 0.28).translate(0, 0.16, 0.34),
    ]);
    const domeGeo = new THREE.SphereGeometry(0.25, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    domeGeo.translate(0, 0.21, 0);

    const ringGeo = new THREE.TorusGeometry(0.44, 0.018, 6, 6);
    ringGeo.rotateX(Math.PI * 0.5);
    ringGeo.translate(0, 0.12, 0);

    const beaconBarGeo = new THREE.BoxGeometry(0.26, 0.032, 0.04);
    const beaconBulbGeo = new THREE.SphereGeometry(0.045, 8, 8);
    beaconBulbGeo.translate(0, 0.04, 0);

    this.geos.push(baseGeo, superGeo, domeGeo, ringGeo, beaconBarGeo, beaconBulbGeo);

    this.coreGroup.add(new THREE.Mesh(baseGeo, steelMat));
    this.coreGroup.add(new THREE.Mesh(superGeo, titMat));
    this.coreGroup.add(new THREE.Mesh(domeGeo, this.domeMat));
    this.coreGroup.add(new THREE.Mesh(ringGeo, this.ringMat));

    this.beaconPivot = new THREE.Group();
    this.beaconPivot.position.set(-0.18, 0.71, -0.14);
    this.beaconPivot.add(new THREE.Mesh(beaconBarGeo, this.beaconMat));
    this.beaconPivot.add(new THREE.Mesh(beaconBulbGeo, this.beaconMat));
    this.coreGroup.add(this.beaconPivot);

    // 2 drones éclaireurs dédiés au Q.G.
    const droneGeo = new THREE.OctahedronGeometry(0.042, 0);
    droneGeo.scale(1.6, 0.5, 0.9);
    const droneMat = new THREE.MeshStandardMaterial({
      color: 0xeae4d3,
      emissive: new THREE.Color(0xf2a65a),
      emissiveIntensity: 1.25,
      metalness: 0.7,
      roughness: 0.25,
    });
    this.geos.push(droneGeo);
    this.mats.push(droneMat);
    this.droneA = new THREE.Mesh(droneGeo, droneMat);
    this.droneB = new THREE.Mesh(droneGeo, droneMat);
    this.coreGroup.add(this.droneA, this.droneB);

    this.group.add(this.coreGroup);

    // Capsule incandescente d'atterrissage
    this.capsuleGroup = new THREE.Group();
    const podGeo = new THREE.ConeGeometry(0.18, 0.42, 8);
    const podMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    const trailGeo = new THREE.ConeGeometry(0.24, 2.2, 8, 1, true);
    trailGeo.translate(0, 1.15, 0);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xff6b2b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.geos.push(podGeo, trailGeo);
    this.mats.push(podMat, trailMat);
    this.capsuleGroup.add(new THREE.Mesh(podGeo, podMat));
    this.capsuleGroup.add(new THREE.Mesh(trailGeo, trailMat));
    this.capsuleGroup.visible = false;
    this.group.add(this.capsuleGroup);

    // Onde de poussière au toucher
    const dustGeo = new THREE.RingGeometry(0.18, 0.36, 24);
    dustGeo.rotateX(-Math.PI * 0.5);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xf2a65a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.geos.push(dustGeo);
    this.mats.push(this.dustMat);
    this.dustRing = new THREE.Mesh(dustGeo, this.dustMat);
    this.dustRing.visible = false;
    this.coreGroup.add(this.dustRing);

    this.setTile(tiles, planetRadius, hqTileId);
  }

  public setTile(tiles: TileData[], planetRadius: number, hqTileId: number): void {
    const t = tiles[hqTileId];
    if (!t) return;
    this.tileNormal.set(t.normal[0], t.normal[1], t.normal[2]).normalize();
    this.tileRadius = planetRadius + t.altitude - 0.015;
    this.coreGroup.position.copy(this.tileNormal).multiplyScalar(this.tileRadius);
    this.coreGroup.quaternion.setFromUnitVectors(_up, this.tileNormal);
  }

  public triggerLanding(): void {
    this.landingActive = true;
    this.landingTime = 0;
    this.touchdownDone = false;
    this.coreGroup.scale.set(0.08, 0.08, 0.08);
    this.capsuleGroup.visible = true;
  }

  public setEmergency(flag: boolean): void {
    this.emergency = flag;
  }

  public update(dt: number, timeSec: number): void {
    this.beaconPivot.rotation.y = timeSec * 1.9;

    // 2 drones éclaireurs autour du dôme Q.G.
    const a1 = timeSec * 1.1;
    this.droneA.position.set(Math.cos(a1) * 0.68, 0.58 + Math.sin(a1 * 2) * 0.06, Math.sin(a1) * 0.68);
    this.droneA.rotation.y = -a1;
    const a2 = timeSec * 0.85 + Math.PI;
    this.droneB.position.set(Math.cos(a2) * 0.54, 0.72 + Math.cos(a2 * 1.7) * 0.07, Math.sin(a2) * 0.54);
    this.droneB.rotation.y = -a2;

    // Éclairage nominal vs éclairage de secours rouge/ambre au premier crépuscule / panne
    if (this.emergency) {
      const strobe = 0.55 + 0.45 * Math.sin(timeSec * 7.5);
      this.domeMat.emissive.setHex(0xff3b30);
      this.domeMat.emissiveIntensity = 0.55 + strobe * 0.85;
      this.beaconMat.emissive.setHex(0xff3b30);
      this.beaconMat.color.setHex(0xff3b30);
      this.ringMat.emissive.setHex(0xff3b30);
    } else {
      const breath = 0.78 + 0.16 * Math.sin(timeSec * 1.6);
      this.domeMat.emissive.setHex(0xf2a65a);
      this.domeMat.emissiveIntensity = breath;
      this.beaconMat.emissive.setHex(0x2ce6ff);
      this.beaconMat.color.setHex(0x2ce6ff);
      this.ringMat.emissive.setHex(0xf2a65a);
    }

    // Descente atmosphérique de la capsule d'atterrissage
    if (this.landingActive) {
      this.landingTime += dt;
      const t = Math.min(1, this.landingTime / 1.45);
      const ease = t * t * (3 - 2 * t);
      const alt = (1 - ease) * 6.8;
      // Tangent léger pour un angle de rentrée cinématographique
      _norm.set(Math.abs(this.tileNormal.y) < 0.85 ? 0 : 1, Math.abs(this.tileNormal.y) < 0.85 ? 1 : 0, 0);
      _tan.crossVectors(_norm, this.tileNormal).normalize();
      _pos.copy(this.tileNormal).multiplyScalar(this.tileRadius + alt).addScaledVector(_tan, (1 - ease) * 1.8);
      this.capsuleGroup.position.copy(_pos);
      _quat.setFromUnitVectors(_up, this.tileNormal);
      _spin.setFromAxisAngle(_zAxis, -0.22);
      _quat.multiply(_spin);
      this.capsuleGroup.quaternion.copy(_quat);

      if (t >= 1 && !this.touchdownDone) {
        this.touchdownDone = true;
        this.landingActive = false;
        this.capsuleGroup.visible = false;
        this.dustTime = 0;
        this.dustRing.visible = true;
        this.onTouchdown?.();
      }
    }

    // Déploiement fluide du Q.G. après impact
    if (this.dustTime < 1.2) {
      this.dustTime += dt;
      const p = Math.min(1, this.dustTime / 1.0);
      const deploy = Math.min(1, this.dustTime / 0.65);
      const s = 0.08 + (1 - Math.pow(1 - deploy, 3)) * 0.92;
      this.coreGroup.scale.set(s, s, s);
      const ringS = 1 + p * 4.4;
      this.dustRing.scale.set(ringS, ringS, ringS);
      this.dustMat.opacity = (1 - p) * 0.72;
      if (p >= 1) this.dustRing.visible = false;
    } else if (!this.landingActive) {
      _scale.set(1, 1, 1);
      this.coreGroup.scale.copy(_scale);
    }
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
