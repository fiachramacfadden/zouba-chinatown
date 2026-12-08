// Brake, tail and reverse lamps for the car being driven: soft additive glows over the rear lamp
// clusters, brightening with the brake pedal, white when reverse is selected, dim red tail lamps at night.
import * as THREE from 'three';

let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

const _box = new THREE.Box3();
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _b = new THREE.Box3();

/** The body's box in the vehicle group's own frame (wheels and riders included; good enough for lamp placement). */
export function localBodyBox(group: THREE.Object3D, out = new THREE.Box3()) {
  out.makeEmpty();
  group.updateWorldMatrix(true, true);
  _inv.copy(group.matrixWorld).invert();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || mesh.userData.zbLamp || !mesh.visible) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (!bb || bb.isEmpty()) return;
    _m.multiplyMatrices(_inv, mesh.matrixWorld);
    _b.copy(bb).applyMatrix4(_m);
    // ignore anything absurd (a stray helper far from the body)
    if (_b.max.z - _b.min.z > 30) return;
    out.union(_b);
  });
  return out;
}

export class DriveLights {
  private root = new THREE.Group();
  private brakeMat: THREE.MeshBasicMaterial;
  private revMat: THREE.MeshBasicMaterial;
  private headMat: THREE.MeshBasicMaterial;
  private brake = 0;
  private rev = 0;
  private night = false;
  private parent: THREE.Object3D | null = null;

  constructor() {
    const mk = (color: number) => new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.brakeMat = mk(0xff1408);
    this.revMat = mk(0xf4f6ff);
    this.headMat = mk(0xfff0d2);
    this.root.name = 'driveLights';
  }

  /** halfWid / halfLen: the body's collision half extents (the mesh box can include mirrors, shadows and door rigs). */
  attach(group: THREE.Object3D, kind: 'car' | 'bus' | 'lorry' | 'bike', halfWid: number, halfLen: number) {
    this.detach();
    localBodyBox(group, _box);
    if (_box.isEmpty()) return;
    // the tail and nose from the meshes where they agree with the collision box, else the box
    const zr = (Math.abs(-_box.min.z - halfLen) < 0.5 ? _box.min.z : -halfLen) - 0.02;
    const hw = halfWid;
    const H = Math.min(_box.max.y - _box.min.y, kind === 'bus' ? 4.6 : kind === 'lorry' ? 3.2 : 1.9);
    const y = _box.min.y + (kind === 'bus' ? 1.05 : kind === 'lorry' ? 0.95 : kind === 'bike' ? 0.78 : Math.min(0.95, 0.6 * H));
    const geo = new THREE.PlaneGeometry(1, 1);
    const zf = (Math.abs(_box.max.z - halfLen) < 0.5 ? _box.max.z : halfLen) + 0.02;
    const add = (mat: THREE.Material, x: number, yy: number, w: number, h: number, front = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, yy, front ? zf : zr);
      if (!front) m.rotation.y = Math.PI;
      m.scale.set(w, h, 1);
      m.userData.zbLamp = true;
      m.userData.zbNoDent = true;
      m.renderOrder = 3;
      this.root.add(m);
    };
    if (kind === 'bike') {
      add(this.brakeMat, 0, y, 0.34, 0.26);
      add(this.headMat, 0, y + 0.12, 0.5, 0.5, true);
    } else {
      const x = hw * (kind === 'bus' ? 0.84 : 0.74);
      const w = kind === 'bus' ? 0.42 : 0.46, h = kind === 'bus' ? 0.42 : 0.22;
      add(this.brakeMat, x, y, w, h);
      add(this.brakeMat, -x, y, w, h);
      // reverse lamps sit just inboard of / below the brake lamps
      add(this.revMat, x * 0.7, y - 0.05, 0.22, 0.16);
      add(this.revMat, -x * 0.7, y - 0.05, 0.22, 0.16);
      // headlamps (lit at night)
      const yh = _box.min.y + (kind === 'bus' ? 0.95 : kind === 'lorry' ? 0.9 : Math.min(0.78, 0.5 * H));
      add(this.headMat, x * 0.96, yh, 0.5, 0.34, true);
      add(this.headMat, -x * 0.96, yh, 0.5, 0.34, true);
      // high-mount stop lamp on cars
      if (kind === 'car') add(this.brakeMat, 0, _box.min.y + Math.min(1.25, 0.84 * H), 0.34, 0.1);
    }
    group.add(this.root);
    this.parent = group;
  }

  detach() {
    if (this.parent) this.parent.remove(this.root);
    this.parent = null;
    for (const c of [...this.root.children]) this.root.remove(c);
    this.brake = this.rev = 0;
    this.brakeMat.opacity = this.revMat.opacity = this.headMat.opacity = 0;
  }

  setNight(n: boolean) {
    this.night = n;
  }

  /** brake 0..1 (pedal), reverse = reverse gear selected. */
  update(dt: number, brake: number, reverse: boolean) {
    if (!this.parent) return;
    // filament-quick on, a touch slower off
    this.brake += (brake - this.brake) * Math.min(1, dt * (brake > this.brake ? 30 : 12));
    this.rev += ((reverse ? 1 : 0) - this.rev) * Math.min(1, dt * 14);
    const tail = this.night ? 0.3 : 0;
    this.brakeMat.opacity = Math.min(1, tail + (this.night ? 0.7 : 0.85) * Math.min(1, this.brake * 1.6));
    this.revMat.opacity = this.rev * (this.night ? 0.8 : 0.6);
    this.headMat.opacity = this.night ? 0.9 : 0;
    this.root.visible = this.night || this.brakeMat.opacity > 0.01 || this.revMat.opacity > 0.01;
  }
}
