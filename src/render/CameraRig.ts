import * as THREE from 'three';
import type { TileData } from '../engine/types';

// Objets temporaires pré-alloués (zéro allocation dans la boucle requestAnimationFrame)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpTargetPos = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _ndc = new THREE.Vector2();

export interface CameraRigCallbacks {
  onTileTap: (tileId: number | null) => void;
  onTileHover?: (tileId: number | null) => void;
  onFirstInteract?: () => void;
}

/**
 * Contrôleur de caméra orbitale tactile iOS + sélection sphérique analytique Rayon-Sphère.
 * Tap valide si déplacement < 8 px et durée < 280 ms.
 */
export class CameraRig {
  public camera: THREE.PerspectiveCamera;
  private dom: HTMLElement;
  private planetRadius: number;
  private tiles: TileData[];
  private callbacks: CameraRigCallbacks;

  private theta = 0.55;
  private phi = 1.25;
  private radius = 19.5;
  private targetRadius = 19.5;
  private minRadius = 9.8;
  private maxRadius = 38.0;

  private velTheta = 0;
  private velPhi = 0;

  // Cinématique slerp vers une tuile ou travelling Dyson
  private slerpActive = false;
  private slerpFromTheta = 0;
  private slerpFromPhi = 1.2;
  private slerpToTheta = 0;
  private slerpToPhi = 1.2;
  private slerpToRadius = 14.0;
  private slerpProgress = 0;
  private slerpDuration = 0.7;

  private orbitTourTimer = 0;
  private titleDriftActive = false;
  private freeOrbitActive = false;
  private shakeIntensity = 0;
  private viewOffsetMode: 'none' | 'bottom' | 'right' = 'none';
  private offsetRatioY = 0.14;
  private curOffsetX = 0;
  private curOffsetY = 0;

  private pointers = new Map<number, { x: number; y: number; t: number }>();
  private pointerDownPos = { x: 0, y: 0, t: 0 };
  private isDragging = false;
  private justPinched = false;
  private lastPinchDist = 0;
  private firstInteracted = false;

  constructor(
    camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
    planetRadius: number,
    tiles: TileData[],
    callbacks: CameraRigCallbacks
  ) {
    this.camera = camera;
    this.dom = dom;
    this.planetRadius = planetRadius;
    this.tiles = tiles;
    this.callbacks = callbacks;

    const initialR = this.computeDefaultRadius(19.5);
    this.radius = initialR;
    this.targetRadius = initialR;

    this.applyCameraTransform();
    this.bindEvents();
  }

  private computeDefaultRadius(baseRadius: number): number {
    const w = this.dom.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1);
    const h = this.dom.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 1);
    const aspect = w / Math.max(1, h);
    if (aspect < 0.9) {
      // Sur mobile portrait étroit, reculer davantage pour encadrer le globe + nuages + halo azur
      return Math.min(this.maxRadius - 6, baseRadius / Math.max(0.68, aspect));
    }
    return baseRadius;
  }

  public setTiles(tiles: TileData[]): void {
    this.tiles = tiles;
  }

  public getDistance(): number {
    return this.radius;
  }

  public triggerShake(amount = 0.22): void {
    this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, amount));
  }

  public focusTile(tileId: number, desiredRadius = 15.2, duration = 0.65): void {
    const t = this.tiles[tileId];
    if (!t) return;
    const [nx, ny, nz] = t.normal;
    const targetPhi = Math.acos(Math.max(-0.98, Math.min(0.98, ny)));
    const targetTheta = Math.atan2(nx, nz);

    this.slerpActive = true;
    this.slerpFromTheta = this.theta;
    this.slerpFromPhi = this.phi;
    this.slerpToPhi = Math.max(0.18, Math.min(Math.PI - 0.18, targetPhi));

    // Plus court chemin angulaire sur theta
    let dTheta = targetTheta - this.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;
    this.slerpToTheta = this.theta + dTheta;
    this.slerpToRadius = Math.max(this.minRadius, Math.min(this.maxRadius, desiredRadius));
    this.slerpProgress = 0;
    this.slerpDuration = duration;
    this.velTheta = 0;
    this.velPhi = 0;
  }

  public startOrbitalTour(durationSec = 3.0): void {
    this.orbitTourTimer = durationSec;
    this.targetRadius = this.computeDefaultRadius(25.0);
  }

  public setTitleDrift(active: boolean, sunAngle = 0): void {
    this.titleDriftActive = active;
    if (active) {
      // Cadrage large et respirant sur le terminateur doux + halo azur + nuages 3D
      this.theta = Math.atan2(Math.cos(sunAngle), Math.sin(sunAngle)) + 1.05;
      this.phi = 1.28;
      const r = this.computeDefaultRadius(18.5);
      this.radius = r;
      this.targetRadius = r;
      this.slerpActive = false;
      this.velTheta = 0;
      this.velPhi = 0;
    }
  }

  public setFreeOrbit(active: boolean): void {
    this.freeOrbitActive = active;
    if (active) {
      this.slerpActive = false;
      this.velTheta = 0;
      this.velPhi = 0;
    }
  }

  /** Décalage progressif amorti du cadre de vue pour garder la tuile sélectionnée hors des panneaux */
  public setViewOffsetMode(mode: 'none' | 'bottom' | 'right', offsetRatioY = 0.14): void {
    this.viewOffsetMode = mode;
    this.offsetRatioY = offsetRatioY;
  }

  public update(dt: number): void {
    if (this.titleDriftActive) {
      const driftR = this.computeDefaultRadius(18.5);
      this.theta += dt * 0.075;
      this.phi += (1.28 - this.phi) * Math.min(1, dt * 1.5);
      this.radius += (driftR - this.radius) * Math.min(1, dt * 2.0);
    } else if (this.freeOrbitActive && !this.isDragging) {
      this.theta += dt * 0.14;
      this.phi += (1.22 - this.phi) * Math.min(1, dt * 0.8);
    } else if (this.orbitTourTimer > 0) {
      this.orbitTourTimer = Math.max(0, this.orbitTourTimer - dt);
      this.theta += dt * 0.58;
      this.phi += (1.15 - this.phi) * Math.min(1, dt * 1.8);
    } else if (this.slerpActive) {
      this.slerpProgress = Math.min(1, this.slerpProgress + dt / this.slerpDuration);
      const e = 1 - Math.pow(1 - this.slerpProgress, 3);
      this.theta = this.slerpFromTheta + (this.slerpToTheta - this.slerpFromTheta) * e;
      this.phi = this.slerpFromPhi + (this.slerpToPhi - this.slerpFromPhi) * e;
      this.radius += (this.slerpToRadius - this.radius) * Math.min(1, dt * 7);
      this.targetRadius = this.slerpToRadius;
      if (this.slerpProgress >= 1) this.slerpActive = false;
    } else {
      if (!this.isDragging) {
        this.theta += this.velTheta * dt;
        this.phi = Math.max(0.16, Math.min(Math.PI - 0.16, this.phi + this.velPhi * dt));
        const damp = Math.exp(-5.8 * dt);
        this.velTheta *= damp;
        this.velPhi *= damp;
      }
      this.radius += (this.targetRadius - this.radius) * Math.min(1, dt * 9);
    }

    this.applyCameraTransform();

    // Interpolation fluide du viewOffset sans aucune allocation
    const w = this.dom.clientWidth || 1;
    const h = this.dom.clientHeight || 1;
    const targetX = this.viewOffsetMode === 'right' ? 135 : 0;
    const targetY = this.viewOffsetMode === 'bottom' ? Math.round(h * this.offsetRatioY) : 0;
    const k = Math.min(1, dt * 8);
    this.curOffsetX += (targetX - this.curOffsetX) * k;
    this.curOffsetY += (targetY - this.curOffsetY) * k;
    if (Math.abs(this.curOffsetX) > 0.5 || Math.abs(this.curOffsetY) > 0.5) {
      this.camera.setViewOffset(w, h, this.curOffsetX, this.curOffsetY, w, h);
    } else if (this.camera.view) {
      this.camera.clearViewOffset();
    }

    if (this.shakeIntensity > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-8 * dt);
    }
  }

  private applyCameraTransform(): void {
    const sinPhi = Math.sin(this.phi);
    _tmpTargetPos.set(
      this.radius * sinPhi * Math.sin(this.theta),
      this.radius * Math.cos(this.phi),
      this.radius * sinPhi * Math.cos(this.theta)
    );
    this.camera.position.copy(_tmpTargetPos);
    this.camera.lookAt(0, 0, 0);
  }

  /** Intersection analytique Rayon-Sphère + argmax dot(P_hit, tile.normal) */
  public pickTile(clientX: number, clientY: number): number | null {
    const rect = this.dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    _rayOrigin.copy(this.camera.position);
    _tmpVecA.set(_ndc.x, _ndc.y, 0.5).unproject(this.camera);
    _rayDir.copy(_tmpVecA).sub(_rayOrigin).normalize();

    const r = this.planetRadius;
    const b = _rayOrigin.dot(_rayDir);
    const c = _rayOrigin.dot(_rayOrigin) - r * r;
    const disc = b * b - c;
    if (disc < 0) return null;

    const t = -b - Math.sqrt(disc);
    if (t < 0) return null;

    _tmpVecB.copy(_rayOrigin).addScaledVector(_rayDir, t).normalize();
    const hx = _tmpVecB.x;
    const hy = _tmpVecB.y;
    const hz = _tmpVecB.z;

    let bestId = 0;
    let bestDot = -2;
    for (let i = 0; i < this.tiles.length; i++) {
      const n = this.tiles[i].normal;
      const d = hx * n[0] + hy * n[1] + hz * n[2];
      if (d > bestDot) {
        bestDot = d;
        bestId = i;
      }
    }
    return bestId;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.firstInteracted) {
      this.firstInteracted = true;
      this.callbacks.onFirstInteract?.();
    }
    this.dom.setPointerCapture?.(e.pointerId);
    const now = performance.now();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now });
    this.slerpActive = false;
    this.orbitTourTimer = 0;

    if (this.pointers.size === 1) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY, t: now };
      this.isDragging = true;
      this.justPinched = false;
      this.velTheta = 0;
      this.velPhi = 0;
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.justPinched = true;
      this.velTheta = 0;
      this.velPhi = 0;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && this.callbacks.onTileHover) {
        this.callbacks.onTileHover(this.pickTile(e.clientX, e.clientY));
      }
      return;
    }
    const prev = this.pointers.get(e.pointerId)!;
    const now = performance.now();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    const dtMove = Math.max(0.008, Math.min(0.1, (now - prev.t) / 1000));
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now });

    if (this.pointers.size === 1) {
      if (this.justPinched) return; // éviter le saut brutal lors du passage 2 doigts -> 1 doigt
      const sens = 0.0052 * (this.radius / 19.5);
      this.theta -= dx * sens;
      this.phi = Math.max(0.16, Math.min(Math.PI - 0.16, this.phi - dy * sens));
      this.velTheta = Math.max(-8, Math.min(8, (-dx * sens) / dtMove));
      this.velPhi = Math.max(-8, Math.min(8, (-dy * sens) / dtMove));
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist > 0) {
        const delta = this.lastPinchDist - dist;
        this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius + delta * 0.032));
      }
      this.lastPinchDist = dist;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) {
      const wasPinch = this.justPinched;
      this.justPinched = false;
      this.isDragging = false;
      this.lastPinchDist = 0;
      if (wasPinch) return; // aucun faux tap en fin de pinch
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      const elapsed = performance.now() - this.pointerDownPos.t;
      if (dist < 8 && elapsed < 280) {
        const tid = this.pickTile(e.clientX, e.clientY);
        this.callbacks.onTileTap(tid);
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.slerpActive = false;
    this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius + e.deltaY * 0.009));
  };

  private bindEvents(): void {
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    this.dom.addEventListener('pointermove', this.onPointerMove);
    this.dom.addEventListener('pointerup', this.onPointerUp);
    this.dom.addEventListener('pointercancel', this.onPointerUp);
    this.dom.addEventListener('wheel', this.onWheel, { passive: false });
  }

  public dispose(): void {
    this.camera.clearViewOffset();
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    this.dom.removeEventListener('pointermove', this.onPointerMove);
    this.dom.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('pointercancel', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
  }
}

export function getTileQuaternion(normal: [number, number, number], target: THREE.Quaternion): THREE.Quaternion {
  _tmpVecA.set(0, 1, 0);
  _tmpVecB.set(normal[0], normal[1], normal[2]).normalize();
  return target.setFromUnitVectors(_tmpVecA, _tmpVecB);
}

export { _tmpQuat };
