// Singapore Police Force Fast Response Car: a white Hyundai Elantra (MD) saloon on the lofted body
// system (carModels.ts), in the SPF livery: navy bands sweeping over the bonnet, red-orange
// slashes across the bumper corners, navy / red-orange chevrons over the rear quarters, POLICE on
// the front doors and bonnet, a stylised badge (not the SPF crest) on the rear doors, black plates,
// and a slim low-profile LED light bar (black base, smoked lens over red and blue LED modules, white
// takedown lights in the middle) with an antenna and the number-plate camera dome. Geometry, textures and materials are shared
// across the pool; the lens materials are per car so each flashes on its own beat.
import * as THREE from 'three';
import { plateGeometry, plateTexture } from './sedan';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { addCockpit } from './vehicles/cockpit';
import { STYLE_CFG, cockpitSpec, getBodyMaterial, getStyle, glassMaterial, lodShadowBody, paletteMaterial, wheelGeometry } from './carModels';

const WHITE = '#f3f5f7';
const STYLE = 'sedan' as const;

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
  /** Black bar base, mounting feet + antenna (bar space). */
  barBase: THREE.BufferGeometry;
  /** One side's row of LED modules (red or blue). */
  barLens: THREE.BufferGeometry;
  /** White takedown modules + camera dome (bar space). */
  barMid: THREE.BufferGeometry;
  /** Smoked lens cover over the whole bar. */
  barShell: THREE.BufferGeometry;
  whiteLens: THREE.Material;
  barMat: THREE.Material;
  shellMat: THREE.Material;
  shadow: THREE.BufferGeometry;
  shadowMat: THREE.Material;
  plate: THREE.BufferGeometry;
} | null = null;

function getShared() {
  if (shared) return shared;
  const st = getStyle(STYLE);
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
  // Bar space: the bar sits at (0, barY, -0.35) turned by pi, so car (x, y, z) -> (-x, y - barY, -(z + 0.35)).
  const barY = st.shape.section(-0.35).yT + 0.025;
  const toBar = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(-x, y - barY, -(z + 0.35));
  const strip = (g: THREE.BufferGeometry) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    return g.index ? g.toNonIndexed() : g;
  };
  // Low-profile bar: a rounded slab ~1.12 m x 0.26 m x 6 cm on two roof feet.
  const shell = new RoundedBoxGeometry(1.12, 0.062, 0.26, 3, 0.028).translate(0, 0.062, 0);
  const modules = (n: number, w: number, gap: number) => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) parts.push(strip(new THREE.BoxGeometry(w, 0.03, 0.222).translate((i - (n - 1) / 2) * (w + gap), 0.063, 0)));
    return mergeGeometries(parts)!;
  };
  shared = {
    barBase: mergeGeometries([
      strip(new THREE.BoxGeometry(1.1, 0.026, 0.24).translate(0, 0.022, 0)),
      // black LED housing behind the modules, so the gaps between them read dark through the lens
      strip(new THREE.BoxGeometry(1.06, 0.032, 0.215).translate(0, 0.053, 0)),
      strip(new THREE.BoxGeometry(0.06, 0.03, 0.2).translate(-0.42, 0.005, 0)),
      strip(new THREE.BoxGeometry(0.06, 0.03, 0.2).translate(0.42, 0.005, 0)),
      strip(toBar(new THREE.CylinderGeometry(0.004, 0.006, 0.2, 5), -0.3, st.shape.section(-0.65).yT + 0.1, -0.65)),
    ])!,
    barLens: modules(3, 0.112, 0.03),
    barMid: mergeGeometries([
      strip(modules(2, 0.07, 0.01)),
      strip(toBar(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.25, st.shape.section(-0.75).yT - 0.005, -0.75)),
    ])!,
    barShell: shell,
    whiteLens: new THREE.MeshPhysicalMaterial({ color: '#d4d9de', roughness: 0.12, clearcoat: 1, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    barMat: new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.45, metalness: 0.2 }),
    shellMat: new THREE.MeshPhysicalMaterial({ color: '#3a3f46', roughness: 0.05, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.32, depthWrite: false }),
    shadow: new THREE.PlaneGeometry(2.3, 4.9).rotateX(-Math.PI / 2),
    shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    plate,
  };
  return shared;
}

export function buildPoliceCar(plate: string): PoliceCarParts {
  const s = getShared();
  const st = getStyle(STYLE);
  const spec = st.shape.spec;
  const body = getBodyMaterial(STYLE, 'police', WHITE);
  const group = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  mesh(st.near, body);
  // coarse body: shadow caster (no colour) - the police car is always shown in full detail
  group.add(lodShadowBody(st.far, body));
  mesh(st.glass, glassMaterial()).renderOrder = 1;
  mesh(st.trim, paletteMaterial());
  const shadow = mesh(s.shadow, s.shadowMat);
  shadow.position.y = 0.02;
  shadow.receiveShadow = false;
  mesh(plateGeometry(STYLE), new THREE.MeshStandardMaterial({ map: plateTexture(plate, 'black'), roughness: 0.35, metalness: 0.1 }));

  addCockpit(group, cockpitSpec(STYLE));
  const wheels: THREE.Object3D[] = [];
  const wg = wheelGeometry(spec.wheelR, 'twin', true, STYLE_CFG.sedan.rim);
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

  // Roof light bar: blue on the driver's (right, -x) side, white centre, red on the left. The bar
  // is turned round so its local -x (where the chase code hangs the red glow) is the car's left.
  const bar = new THREE.Group();
  const barY = st.shape.section(-0.35).yT + 0.025;
  bar.position.set(0, barY, -0.35);
  bar.rotation.y = Math.PI;
  bar.add(new THREE.Mesh(s.barBase, s.barMat));
  // tinted lenses: dark red / dark navy until the chase code flashes them
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.02, 0.025) });
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.04, 0.2) });
  const lr = new THREE.Mesh(s.barLens, red);
  lr.position.set(-0.32, 0, 0);
  const lb = new THREE.Mesh(s.barLens, blue);
  lb.position.set(0.32, 0, 0);
  const cover = new THREE.Mesh(s.barShell, s.shellMat);
  cover.renderOrder = 2;
  bar.add(lr, lb, new THREE.Mesh(s.barMid, s.whiteLens), cover);
  group.add(bar);
  return { group, wheels, red, blue, barY, bar };
}
