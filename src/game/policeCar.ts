// Singapore Police Force Next-Generation Fast Response Car (a white compact SUV of the Hyundai
// Tucson / Toyota RAV4 class), on the lofted body system (carModels.ts): white paint, two rows
// of blue/white checks over a red band along the lower doors, POLICE on the doors, bonnet and
// tailgate, crest on the rear wing, and a red/blue roof light bar. Geometry, textures and
// materials are shared across the pool; the lens materials are per car so each flashes on its own.
import * as THREE from 'three';
import { createPlateTexture } from './pbrTextures';
import { getBodyMaterial, getStyle, glassMaterial, paletteMaterial, shadowProxy, shellMaterial, wheelGeometry } from './carModels';

const WHITE = '#f3f5f7';

export interface PoliceCarParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  red: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  /** Roof height (m), for glow sprites. */
  barY: number;
  bar: THREE.Group;
}

let shared: {
  barBase: THREE.BufferGeometry;
  barLens: THREE.BufferGeometry;
  barMat: THREE.Material;
  shadow: THREE.BufferGeometry;
  shadowMat: THREE.Material;
  plate: THREE.BufferGeometry;
} | null = null;

function getShared() {
  if (shared) return shared;
  const st = getStyle('suv');
  const spec = st.shape.spec;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 64, 4, 32, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.6)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const shadowTex = new THREE.CanvasTexture(c);
  const fy = 0.53, ry = 0.86;
  const fz = spec.zMax + (spec.deform?.(spec.zMax, fy) ?? 0) + 0.012;
  const rz = spec.zMin + (spec.deform?.(spec.zMin, ry) ?? 0) - 0.012;
  const fp = new THREE.PlaneGeometry(0.52, 0.13).translate(0, fy, fz);
  const rp = new THREE.PlaneGeometry(0.52, 0.13).rotateY(Math.PI).translate(0, ry, rz);
  const plate = new THREE.BufferGeometry();
  const merged = [fp, rp].map((p) => p.toNonIndexed());
  const pos = new Float32Array([...(merged[0].getAttribute('position').array as Float32Array), ...(merged[1].getAttribute('position').array as Float32Array)]);
  const nor = new Float32Array([...(merged[0].getAttribute('normal').array as Float32Array), ...(merged[1].getAttribute('normal').array as Float32Array)]);
  const uv = new Float32Array([...(merged[0].getAttribute('uv').array as Float32Array), ...(merged[1].getAttribute('uv').array as Float32Array)]);
  plate.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  plate.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  plate.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  shared = {
    barBase: new THREE.BoxGeometry(1.15, 0.06, 0.28),
    barLens: new THREE.BoxGeometry(0.52, 0.1, 0.24),
    barMat: new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.45, metalness: 0.3 }),
    shadow: new THREE.PlaneGeometry(2.3, 4.9).rotateX(-Math.PI / 2),
    shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    plate,
  };
  return shared;
}

export function buildPoliceCar(plate: string): PoliceCarParts {
  const s = getShared();
  const st = getStyle('suv');
  const spec = st.shape.spec;
  const body = getBodyMaterial('suv', 'police', WHITE);
  const group = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  mesh(st.near, body);
  mesh(st.paintParts, body);
  group.add(shadowProxy(st));
  mesh(st.glass, glassMaterial()).renderOrder = 1;
  mesh(st.shell, shellMaterial());
  mesh(st.trim, paletteMaterial());
  const shadow = mesh(s.shadow, s.shadowMat);
  shadow.position.y = 0.02;
  shadow.receiveShadow = false;
  mesh(s.plate, new THREE.MeshBasicMaterial({ map: createPlateTexture(plate) }));

  const wheels: THREE.Object3D[] = [];
  const wg = wheelGeometry(spec.wheelR, 'five');
  for (const z of spec.axles) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wg, paletteMaterial());
      w.position.set(sx * (spec.hwMax[1][1] - 0.12), spec.wheelR, z);
      w.scale.x = sx;
      w.rotation.order = 'YXZ';
      w.userData.front = z > 0;
      group.add(w);
      wheels.push(w);
    }
  }

  // Roof light bar (lens materials are per car so each flashes on its own beat).
  const bar = new THREE.Group();
  const barY = st.shape.section(-0.1).yT + 0.03;
  bar.position.set(0, barY, -0.1);
  bar.add(new THREE.Mesh(s.barBase, s.barMat));
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.02, 0.02) });
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.05, 0.4) });
  const lr = new THREE.Mesh(s.barLens, red);
  lr.position.set(-0.29, 0.075, 0); // red on the driver's (right-hand) side is local -x
  const lb = new THREE.Mesh(s.barLens, blue);
  lb.position.set(0.29, 0.075, 0);
  bar.add(lr, lb);
  group.add(bar);
  return { group, wheels, red, blue, barY, bar };
}
