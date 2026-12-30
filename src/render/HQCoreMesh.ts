import * as THREE from 'three';
import type { TileData } from '../engine/types';
import { mergeParts } from './buildings/EnergyModels';
import { getBlendedFoundationColor, STYLIZED_LIGHTING_GLSL } from './StylizedShader';

const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _norm = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

function makeHQMat(
  hex: string,
  spec: number,
  shine: number,
  rim: number,
  rimRgb: [number, number, number],
  sunUniform: { value: THREE.Vector3 },
  glowUniform?: { value: THREE.Vector3 }
): THREE.ShaderMaterial {
  const c = new THREE.Color(hex);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uSunDir: sunUniform,
      uSpec: { value: spec },
      uShine: { value: shine },
      uRim: { value: rim },
      uRimCol: { value: new THREE.Vector3(rimRgb[0], rimRgb[1], rimRgb[2]) },
      uGlow: glowUniform ?? { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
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
      uniform vec3 uGlow;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;

      ${STYLIZED_LIGHTING_GLSL}

      void main() {
        vec3 N = safeNormalize(vWorldNormal);
        vec3 V = safeNormalize(cameraPosition - vWorldPos);
        vec3 L = safeNormalize(uSunDir);
        float ao = mix(0.76, 1.0, smoothstep(0.0, 0.28, vLocalY));
        vec3 col = applyDioramaLight(uColor, N, V, L, uSpec, uShine, uRim, uRimCol, ao) + uGlow;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.30)), 1.0);
      }
    `,
  });
}

/**
 * Noyau de Commandement Orbital (Q.G. de Colonie — v6.0 Diorama Maquette) :
 * - Céramique crème (#F4EFE4), contreforts sarcelle (#4BAFA8), laiton doux (#E8B85C)
 * - Dôme habitable crème-miel chaleureux (zéro plastique rosé, zéro métal sombre)
 * - Plinthe basse fondue au biome du Q.G.
 * - 2 drones éclaireurs + capsule d'atterrissage douce crème/abricot
 * Zéro allocation `new THREE.*` dans `update()`.
 */
export class HQCoreMesh {
  public group: THREE.Group;
  private coreGroup: THREE.Group;
  private beaconPivot: THREE.Group;
  private droneA: THREE.Mesh;
  private droneB: THREE.Mesh;
  private sunUniform = { value: new THREE.Vector3(0.8, 0.25, 0.5).normalize() };
  private domeGlow = { value: new THREE.Vector3(0.26, 0.20, 0.09) };
  private ringGlow = { value: new THREE.Vector3(0.18, 0.14, 0.05) };
  private beaconMat: THREE.MeshBasicMaterial;
  private lanternMat: THREE.MeshBasicMaterial;
  private plinthMat: THREE.ShaderMaterial;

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

    const creamMat = makeHQMat('#F4EFE4', 0.10, 18.0, 0.26, [0.96, 0.94, 0.88], this.sunUniform);
    const tealMat = makeHQMat('#4BAFA8', 0.18, 24.0, 0.28, [0.68, 0.94, 0.92], this.sunUniform);
    const domeMat = makeHQMat('#EDE5D2', 0.16, 20.0, 0.22, [0.96, 0.88, 0.72], this.sunUniform, this.domeGlow);
    const ringMat = makeHQMat('#E0AE50', 0.22, 26.0, 0.24, [1.0, 0.88, 0.62], this.sunUniform, this.ringGlow);
    const windowBandMat = makeHQMat('#62C8DF', 0.36, 32.0, 0.30, [0.70, 0.94, 1.0], this.sunUniform);
    this.plinthMat = makeHQMat('#E9DFC9', 0.06, 12.0, 0.16, [0.95, 0.92, 0.86], this.sunUniform);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0x62dcff });
    const gardenMat = makeHQMat('#64B07A', 0.06, 12.0, 0.20, [0.76, 0.94, 0.80], this.sunUniform);
    const soilMat = makeHQMat('#8C6248', 0.05, 10.0, 0.12, [0.90, 0.82, 0.72], this.sunUniform);
    this.lanternMat = new THREE.MeshBasicMaterial({ color: 0xffd782 });

    this.mats.push(creamMat, tealMat, domeMat, ringMat, windowBandMat, this.plinthMat, this.beaconMat, gardenMat, soilMat, this.lanternMat);

    // Plinthe basse chanfreinée fondue au biome
    const plinthGeo = new THREE.CylinderGeometry(0.45, 0.49, 0.055, 6);
    plinthGeo.translate(0, 0.02, 0);

    // Base céramique crème + 4 contreforts doux
    const baseGeo = mergeParts([
      new THREE.CylinderGeometry(0.38, 0.43, 0.11, 14).translate(0, 0.09, 0),
      new THREE.CylinderGeometry(0.30, 0.36, 0.11, 14).translate(0, 0.18, 0),
      new THREE.BoxGeometry(0.08, 0.17, 0.14).translate(0.34, 0.10, 0).rotateY(0.4),
      new THREE.BoxGeometry(0.08, 0.17, 0.14).translate(0.34, 0.10, 0).rotateY(1.97),
      new THREE.BoxGeometry(0.08, 0.17, 0.14).translate(0.34, 0.10, 0).rotateY(3.54),
      new THREE.BoxGeometry(0.08, 0.17, 0.14).translate(0.34, 0.10, 0).rotateY(5.11),
    ]);

    // Superstructure sarcelle (collier, antenne radar, sas latéral, modules)
    const superGeo = mergeParts([
      new THREE.TorusGeometry(0.28, 0.028, 8, 22).rotateX(Math.PI * 0.5).translate(0, 0.23, 0),
      new THREE.CylinderGeometry(0.032, 0.048, 0.50, 10).translate(-0.18, 0.42, -0.14),
      new THREE.CylinderGeometry(0.085, 0.10, 0.16, 12).translate(0.22, 0.24, 0.14),
      new THREE.BoxGeometry(0.14, 0.09, 0.24).translate(0, 0.16, 0.30),
    ]);

    // Dôme habitable crème chaud mat (zéro bille blanche lumineuse) + 3 nervures méridiennes & collier
    const domeGeo = new THREE.SphereGeometry(0.235, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
    domeGeo.translate(0, 0.22, 0);

    const domeRibGeo = mergeParts([
      new THREE.TorusGeometry(0.242, 0.013, 6, 18, Math.PI).rotateY(0).translate(0, 0.22, 0),
      new THREE.TorusGeometry(0.242, 0.013, 6, 18, Math.PI).rotateY(Math.PI / 3).translate(0, 0.22, 0),
      new THREE.TorusGeometry(0.242, 0.013, 6, 18, Math.PI).rotateY((2 * Math.PI) / 3).translate(0, 0.22, 0),
      new THREE.TorusGeometry(0.115, 0.018, 6, 18).rotateX(Math.PI * 0.5).translate(0, 0.43, 0),
      new THREE.CylinderGeometry(0.065, 0.088, 0.055, 14).translate(0, 0.445, 0),
    ]);

    const windowBandGeo = new THREE.TorusGeometry(0.228, 0.018, 6, 20);
    windowBandGeo.rotateX(Math.PI * 0.5);
    windowBandGeo.translate(0, 0.275, 0);

    // Anneau laiton doux autour de la base
    const ringGeo = new THREE.TorusGeometry(0.41, 0.018, 8, 18);
    ringGeo.rotateX(Math.PI * 0.5);
    ringGeo.translate(0, 0.125, 0);

    const beaconBarGeo = new THREE.BoxGeometry(0.24, 0.028, 0.036);
    const beaconBulbGeo = new THREE.SphereGeometry(0.044, 10, 8);
    beaconBulbGeo.translate(0, 0.038, 0);

    // Mini-jardins sauge & 2 lanternes de quai nocturnes chaleureuses
    const gardenGeo = mergeParts([
      new THREE.SphereGeometry(0.072, 10, 8).scale(1.18, 0.64, 0.95).translate(-0.27, 0.065, 0.25),
      new THREE.SphereGeometry(0.054, 9, 7).scale(1.08, 0.72, 0.96).translate(-0.21, 0.072, 0.31),
      new THREE.SphereGeometry(0.062, 10, 8).scale(1.15, 0.62, 0.92).translate(0.28, 0.062, -0.22),
    ]);
    const lampPostGeo = mergeParts([
      new THREE.CylinderGeometry(0.010, 0.014, 0.14, 6).translate(-0.18, 0.11, 0.35),
      new THREE.CylinderGeometry(0.010, 0.014, 0.14, 6).translate(0.18, 0.11, 0.35),
    ]);
    const lanternGeo = mergeParts([
      new THREE.SphereGeometry(0.028, 8, 6).translate(-0.18, 0.19, 0.35),
      new THREE.SphereGeometry(0.028, 8, 6).translate(0.18, 0.19, 0.35),
    ]);

    this.geos.push(plinthGeo, baseGeo, superGeo, domeGeo, domeRibGeo, windowBandGeo, ringGeo, beaconBarGeo, beaconBulbGeo, gardenGeo, lampPostGeo, lanternGeo);

    this.coreGroup.add(new THREE.Mesh(plinthGeo, this.plinthMat));
    this.coreGroup.add(new THREE.Mesh(baseGeo, creamMat));
    this.coreGroup.add(new THREE.Mesh(superGeo, tealMat));
    this.coreGroup.add(new THREE.Mesh(domeGeo, domeMat));
    this.coreGroup.add(new THREE.Mesh(domeRibGeo, ringMat));
    this.coreGroup.add(new THREE.Mesh(windowBandGeo, windowBandMat));
    this.coreGroup.add(new THREE.Mesh(ringGeo, ringMat));
    this.coreGroup.add(new THREE.Mesh(gardenGeo, gardenMat));
    this.coreGroup.add(new THREE.Mesh(lampPostGeo, soilMat));
    this.coreGroup.add(new THREE.Mesh(lanternGeo, this.lanternMat));

    this.beaconPivot = new THREE.Group();
    this.beaconPivot.position.set(-0.18, 0.69, -0.14);
    this.beaconPivot.add(new THREE.Mesh(beaconBarGeo, this.beaconMat));
    this.beaconPivot.add(new THREE.Mesh(beaconBulbGeo, this.beaconMat));
    this.coreGroup.add(this.beaconPivot);

    // 2 petits drones éclaireurs arrondis crème & miel
    const droneGeo = new THREE.SphereGeometry(0.038, 8, 6);
    droneGeo.scale(1.5, 0.62, 0.95);
    const droneMat = new THREE.MeshBasicMaterial({ color: 0xffe4aa });
    this.geos.push(droneGeo);
    this.mats.push(droneMat);
    this.droneA = new THREE.Mesh(droneGeo, droneMat);
    this.droneB = new THREE.Mesh(droneGeo, droneMat);
    this.coreGroup.add(this.droneA, this.droneB);

    this.group.add(this.coreGroup);

    // Capsule d'atterrissage douce crème/abricot
    this.capsuleGroup = new THREE.Group();
    const podGeo = new THREE.ConeGeometry(0.16, 0.38, 12);
    const podMat = new THREE.MeshBasicMaterial({ color: 0xfff0cf });
    const trailGeo = new THREE.ConeGeometry(0.20, 2.0, 10, 1, true);
    trailGeo.translate(0, 1.05, 0);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffb078,
      transparent: true,
      opacity: 0.62,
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

    // Onde de poussière pêche-crème douce au toucher
    const dustGeo = new THREE.RingGeometry(0.18, 0.34, 24);
    dustGeo.rotateX(-Math.PI * 0.5);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xf4cf95,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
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
    this.tileRadius = planetRadius + t.altitude - 0.012;
    this.coreGroup.position.copy(this.tileNormal).multiplyScalar(this.tileRadius);
    this.coreGroup.quaternion.setFromUnitVectors(_up, this.tileNormal);

    const blended = getBlendedFoundationColor(t.biome);
    this.plinthMat.uniforms.uColor.value.set(blended.r, blended.g, blended.b);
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

  public update(dt: number, timeSec: number, sunDir?: [number, number, number]): void {
    if (sunDir) {
      this.sunUniform.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    }
    this.beaconPivot.rotation.y = timeSec * 1.65;

    const a1 = timeSec * 1.05;
    this.droneA.position.set(Math.cos(a1) * 0.66, 0.56 + Math.sin(a1 * 2) * 0.05, Math.sin(a1) * 0.66);
    this.droneA.rotation.y = -a1;
    const a2 = timeSec * 0.82 + Math.PI;
    this.droneB.position.set(Math.cos(a2) * 0.52, 0.70 + Math.cos(a2 * 1.7) * 0.06, Math.sin(a2) * 0.52);
    this.droneB.rotation.y = -a2;

    const sunDot = sunDir ? this.tileNormal.x * sunDir[0] + this.tileNormal.y * sunDir[1] + this.tileNormal.z * sunDir[2] : 0.4;
    const nightBoost = Math.max(0, Math.min(1, (0.14 - sunDot) / 0.34));
    if (this.emergency) {
      const strobe = 0.55 + 0.45 * Math.sin(timeSec * 6.5);
      this.domeGlow.value.set(0.20 * strobe + 0.06, 0.05 * strobe, 0.04 * strobe);
      this.ringGlow.value.set(0.22 * strobe, 0.06 * strobe, 0.04 * strobe);
      this.beaconMat.color.setHex(0xf26b6b);
      this.lanternMat.color.setHex(0xf26b6b);
    } else {
      const breath = 0.85 + 0.15 * Math.sin(timeSec * 1.5);
      const nightGlow = 0.055 + nightBoost * 0.14;
      this.domeGlow.value.set(nightGlow * breath, nightGlow * 0.78 * breath, nightGlow * 0.36 * breath);
      this.ringGlow.value.set((0.04 + nightBoost * 0.08) * breath, (0.03 + nightBoost * 0.06) * breath, 0.015 * breath);
      this.beaconMat.color.setHex(0x62dcff);
      this.lanternMat.color.setRGB(
        0.72 + nightBoost * 0.28,
        0.58 + nightBoost * 0.28,
        0.34 + nightBoost * 0.18
      );
    }

    if (this.landingActive) {
      this.landingTime += dt;
      const t = Math.min(1, this.landingTime / 1.45);
      const ease = t * t * (3 - 2 * t);
      const alt = (1 - ease) * 6.8;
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

    if (this.dustTime < 1.2) {
      this.dustTime += dt;
      const p = Math.min(1, this.dustTime / 1.0);
      const deploy = Math.min(1, this.dustTime / 0.65);
      const s = 0.08 + (1 - Math.pow(1 - deploy, 3)) * 0.92;
      this.coreGroup.scale.set(s, s, s);
      const ringS = 1 + p * 4.2;
      this.dustRing.scale.set(ringS, ringS, ringS);
      this.dustMat.opacity = (1 - p) * 0.56;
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
