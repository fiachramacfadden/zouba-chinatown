// Singapore Police Force Fast Response Car: a white Toyota Corolla Altis (E210) saloon on the lofted body
// system, its near level cut into panels (carPanels.ts, vehicles/altisBody.ts), in the game's SPF livery: navy
// bands sweeping over the bonnet, red-orange slashes across the bumper corners, navy / red-orange chevrons over
// the rear quarters, POLICE on the front doors and bonnet, a stylised badge (not the SPF crest) on the rear
// doors, black plates, and a slim low-profile LED light bar (black base, smoked lens over red and blue LED
// modules, white takedown lights in the middle) with an aerial and the number-plate camera dome. Geometry,
// textures and materials are shared across the pool; the lens materials are per car so each flashes on its own
// beat. Three levels of detail, chosen by distance from the camera (or forced with setLod).
import * as THREE from 'three';
import { plateGeometry, plateTexture } from './sedan';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { addCockpit } from './vehicles/cockpit';
import { PAL, STYLE_CFG, cockpitSpec, farWheelGeometry, getBodyMaterial, getStyle, glassMaterial, lodShadowBody, paletteMaterial, part, wheelGeometry } from './carModels';

const WHITE = '#f3f5f7';
const STYLE = 'altis' as const;
/** Past these distances (m) the car drops to its mid and far levels. */
const LOD_MID = 45, LOD_FAR = 95;

export interface PoliceCarParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  red: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  /** Roof height (m), for glow sprites. */
  barY: number;
  bar: THREE.Group;
  /** Force a level (0 near, 1 mid, 2 far) instead of the car choosing by distance itself. */
  setLod: (level: 0 | 1 | 2) => void;
}

let shared: {
  /** Everything on the roof that does not flash, near level (bar space, palette material). */
  barStatic: THREE.BufferGeometry;
  /** The same for the lighter levels: tray, feet, white centre. */
  barStaticLow: THREE.BufferGeometry;
  /** One colour's LED modules; [0] hangs at bar x = -0.32, [1] at +0.32 (each with its end module outboard). */
  barLens: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** One colour as three plain blocks (lighter levels). */
  barLensLow: THREE.BufferGeometry;
  /** Smoked lens cover over the whole bar. */
  barShell: THREE.BufferGeometry;
  shellMat: THREE.Material;
  shadow: THREE.BufferGeometry;
  shadowMat: THREE.Material;
} | null = null;

function getShared() {
  if (shared) return shared;
  const st = getStyle(STYLE);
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
  // Bar space: the bar sits at (0, barY, -0.35) turned by pi, so car (x, y, z) -> (-x, y - barY, -(z + 0.35)).
  const barY = st.shape.section(-0.35).yT + 0.025;
  const roofAt = (x: number, z: number) => {
    // roof height above car point (x, z)
    const sec = st.shape.section(z);
    const p = { x: 0, y: 0 };
    let lo = 0, hi = 0.46;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      st.shape.point(sec, mid, p);
      if (p.x < Math.abs(x)) lo = mid;
      else hi = mid;
    }
    st.shape.point(sec, lo, p);
    return p.y;
  };
  const toBar = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(-x, y - barY, -(z + 0.35));
  const strip = (g: THREE.BufferGeometry) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    return g.index ? g.toNonIndexed() : g;
  };
  const BLACK = '#131517', ALU = '#aeb3b8';
  // Low-profile bar: a rounded slab 1.12 m x 0.26 m x 6 cm on two roof feet.
  const shell = new RoundedBoxGeometry(1.12, 0.062, 0.26, 3, 0.028).translate(0, 0.062, 0);
  // ---- lighter levels: plain blocks, as the bar was before it had internals
  const blocks = (n: number, w: number, gap: number) => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) parts.push(strip(new THREE.BoxGeometry(w, 0.03, 0.222).translate((i - (n - 1) / 2) * (w + gap), 0.063, 0)));
    return mergeGeometries(parts)!;
  };
  const whip = (seg: number) => part(toBar(new THREE.CylinderGeometry(0.0035, 0.0055, 0.2, seg), -0.3, st.shape.section(-0.65).yT + 0.1, -0.65), '#0c0d0e', PAL.satin);
  const dome = (seg: number) => part(toBar(new THREE.SphereGeometry(0.07, seg, Math.max(4, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2), 0.25, st.shape.section(-0.75).yT - 0.005, -0.75), '#d4d9de', PAL.gloss);
  const barStaticLow = mergeGeometries([
    part(new THREE.BoxGeometry(1.1, 0.026, 0.24).translate(0, 0.022, 0), BLACK, PAL.satin),
    part(new THREE.BoxGeometry(1.06, 0.032, 0.215).translate(0, 0.053, 0), BLACK, PAL.satin),
    part(new THREE.BoxGeometry(0.06, 0.03, 0.2).translate(-0.42, 0.005, 0), BLACK, PAL.rubber),
    part(new THREE.BoxGeometry(0.06, 0.03, 0.2).translate(0.42, 0.005, 0), BLACK, PAL.rubber),
    part(blocks(2, 0.07, 0.01), '#d4d9de', PAL.lens),
    whip(4), dome(8),
  ])!;
  // ---- near level
  const stat: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, col: string, pal: number) => stat.push(part(g, col, pal));
  // tray: black moulded base, an aluminium extrusion showing as a bright edge front and back, end caps
  add(new RoundedBoxGeometry(1.1, 0.024, 0.24, 1, 0.008).translate(0, 0.022, 0), BLACK, PAL.satin);
  for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1.0, 0.007, 0.006).translate(0, 0.036, sz * 0.119), ALU, PAL.alloy);
  for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.03, 0.04, 0.236, 1, 0.01).translate(sx * 0.542, 0.056, 0), BLACK, PAL.satin);
  // spine between the front and rear rows of modules, with the dividers between modules
  add(new THREE.BoxGeometry(1.04, 0.034, 0.1).translate(0, 0.054, 0), '#0b0c0d', PAL.satin);
  // feet: a rubber pad under each end, a bracket up to the tray, a strap out to the roof's edge
  for (const sx of [-1, 1]) {
    const fx = sx * 0.42;
    const ry = roofAt(fx, -0.35) - barY;
    add(new RoundedBoxGeometry(0.085, 0.014, 0.2, 1, 0.005).translate(fx, ry + 0.002, 0), '#0a0a0b', PAL.rubber);
    add(new THREE.BoxGeometry(0.06, Math.max(0.01, 0.012 - ry), 0.16).translate(fx, (ry + 0.012) / 2 + 0.006, 0), BLACK, PAL.satin);
    const ex = sx * 0.585, ey = roofAt(ex, -0.35) - barY;
    const len = Math.hypot(ex - fx, ey - ry);
    const strap = new THREE.BoxGeometry(len, 0.003, 0.035).rotateZ(Math.atan2(ey - ry, ex - fx)).translate((fx + ex) / 2, (ry + ey) / 2 + 0.008, 0);
    add(strap, '#3a3d40', PAL.alloy);
    add(new THREE.BoxGeometry(0.012, 0.02, 0.04).translate(ex, ey - 0.004, 0), '#3a3d40', PAL.alloy);
  }
  // LED modules: [bar x of the module's centre, which way its face looks (0 front, 1 rear, 2 / 3 the ends)]
  const cell = (cx: number, face: number, flash: THREE.BufferGeometry[] | null, w = 0.112) => {
    // a module: black frame, bright reflector tray, a row of LED optics (the optics flash; the rest is fixed)
    const place = (g: THREE.BufferGeometry) => {
      if (face === 1) g.rotateY(Math.PI);
      else if (face >= 2) g.rotateY(face === 2 ? -Math.PI / 2 : Math.PI / 2);
      return g.translate(face >= 2 ? (face === 2 ? -0.51 : 0.51) : cx, 0.056, face === 0 ? 0.096 : face === 1 ? -0.096 : 0);
    };
    if (!flash) {
      for (const sy of [-1, 1]) add(place(new THREE.BoxGeometry(w, 0.004, 0.02).translate(0, sy * 0.015, 0.008)), '#08090a', PAL.satin);
      for (const sx of [-1, 1]) add(place(new THREE.BoxGeometry(0.004, 0.034, 0.02).translate(sx * (w / 2 - 0.002), 0, 0.008)), '#08090a', PAL.satin);
      add(place(new THREE.PlaneGeometry(w - 0.008, 0.026).translate(0, 0, 0.002)), '#dfe3e6', PAL.chrome);
      return;
    }
    const n = w > 0.1 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const lx = (i - (n - 1) / 2) * ((w - 0.03) / (n - 1));
      flash.push(strip(place(new THREE.SphereGeometry(0.0105, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.7).translate(lx, 0, 0.003))));
    }
    // the lens over the module, lit from behind when it fires
    flash.push(strip(place(new THREE.PlaneGeometry(w - 0.01, 0.007).translate(0, -0.0095, 0.0025))));
  };
  const lensFor = (outer: -1 | 1) => {
    const flash: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) for (const face of [0, 1]) cell((i - 1) * 0.142, face, flash);
    // the coloured filter over this side's modules, under the smoked cover: what the bar shows from above
    flash.push(strip(new THREE.BoxGeometry(0.4, 0.003, 0.215).translate(0, 0.0745, 0)));
    const g = mergeGeometries(flash)!;
    // end module, looking outboard
    const end: THREE.BufferGeometry[] = [];
    cell(0, outer < 0 ? 2 : 3, end, 0.16);
    const e = mergeGeometries(end)!.translate(-outer * 0.32, 0, 0);
    return mergeGeometries([g, e])!;
  };
  for (const side of [-0.32, 0.32]) for (let i = 0; i < 3; i++) for (const face of [0, 1]) cell(side + (i - 1) * 0.142, face, null);
  cell(0, 2, null, 0.16);
  cell(0, 3, null, 0.16);
  // white centre: two takedown lamps to the front and two to the rear, each a reflector with its LED optics
  for (const face of [0, 1]) {
    for (const cx of [-0.04, 0.04]) {
      cell(cx, face, null, 0.07);
      const lens: THREE.BufferGeometry[] = [];
      cell(cx, face, lens, 0.07);
      for (const l of lens) add(l, '#f4f8ff', PAL.lens);
    }
  }
  add(new THREE.BoxGeometry(0.15, 0.003, 0.215).translate(0, 0.0745, 0), '#d4d9de', PAL.lens);
  // aerial: a sprung base and whip on the roof behind the bar; the number-plate camera's dome on its ring
  stat.push(whip(6), dome(14));
  add(toBar(new THREE.CylinderGeometry(0.011, 0.016, 0.022, 10), -0.3, st.shape.section(-0.65).yT + 0.009, -0.65), '#0c0d0e', PAL.satin);
  add(toBar(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6), -0.3, st.shape.section(-0.65).yT + 0.032, -0.65), '#5b6066', PAL.chrome);
  add(toBar(new THREE.CylinderGeometry(0.076, 0.08, 0.012, 16), 0.25, st.shape.section(-0.75).yT + 0.0, -0.75), '#101113', PAL.satin);
  shared = {
    barStatic: mergeGeometries(stat)!,
    barStaticLow,
    barLens: [lensFor(-1), lensFor(1)],
    barLensLow: blocks(3, 0.112, 0.03),
    barShell: shell,
    shellMat: new THREE.MeshPhysicalMaterial({ color: '#3a3f46', roughness: 0.05, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.32, depthWrite: false }),
    shadow: new THREE.PlaneGeometry(2.3, 4.9).rotateX(-Math.PI / 2),
    shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  };
  return shared;
}

export function buildPoliceCar(plate: string): PoliceCarParts {
  const s = getShared();
  const st = getStyle(STYLE);
  const spec = st.shape.spec;
  const body = getBodyMaterial(STYLE, 'police', WHITE);
  const group = new THREE.Group();
  const near: THREE.Object3D[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, list?: THREE.Object3D[]) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = false;
    o.receiveShadow = true;
    group.add(o);
    list?.push(o);
    return o;
  };
  // Near: the cut body (painted parts merged in), its panes and lamp covers, cabin and trim. The coarse body
  // casts the shadow at every distance and is what the mid and far levels show.
  mesh(st.near, body, near);
  mesh(st.glass, st.glassMat ?? glassMaterial(), near).renderOrder = 1;
  mesh(st.trim, paletteMaterial(), near);
  const farBody = lodShadowBody(st.far, body);
  group.add(farBody);
  const shadow = mesh(s.shadow, s.shadowMat);
  shadow.position.y = 0.02;
  shadow.receiveShadow = false;
  const plates = mesh(plateGeometry(STYLE), new THREE.MeshStandardMaterial({ map: plateTexture(plate, 'black'), roughness: 0.35, metalness: 0.1 }));

  addCockpit(group, cockpitSpec(STYLE));
  near.push(group.getObjectByName('zbSteeringColumn')!);
  const wheels: THREE.Object3D[] = [];
  const cfg = STYLE_CFG[STYLE];
  const wg = wheelGeometry(spec.wheelR, cfg.wheel, true, cfg.rim);
  // right-side wheels are the same wheel mirrored: they get a copy whose sidewall lettering is mirrored back
  const wgR = wheelGeometry(spec.wheelR, cfg.wheel, true, cfg.rim, true);
  const wMid = wheelGeometry(spec.wheelR, cfg.wheel, false, cfg.rim), wFar = farWheelGeometry(spec.wheelR);
  for (const z of spec.axles) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(sx < 0 ? wgR : wg, paletteMaterial());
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
  const barStatic = new THREE.Mesh(s.barStatic, paletteMaterial());
  // tinted lenses: dark red / dark navy until the chase code flashes them
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.02, 0.025) });
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.04, 0.2) });
  const lr = new THREE.Mesh(s.barLens[0], red);
  lr.position.set(-0.32, 0, 0);
  const lb = new THREE.Mesh(s.barLens[1], blue);
  lb.position.set(0.32, 0, 0);
  const cover = new THREE.Mesh(s.barShell, s.shellMat);
  cover.renderOrder = 2;
  bar.add(barStatic, lr, lb, cover);
  group.add(bar);

  // Levels: 0 near; 1 mid (coarse body, light wheels, the bar as plain blocks); 2 far (a low hull, drum wheels,
  // no plates or lens cover). The coarse body is drawn every frame (as the body or as the shadow caster), so
  // its render callback keeps the level.
  let level = 0, forced = -1;
  const apply = (l: number) => {
    if (l === level) return;
    level = l;
    for (const m of near) m.visible = l === 0;
    farBody.visible = l !== 0;
    farBody.geometry = l === 2 ? st.far2 : st.far;
    for (const w of wheels) (w as THREE.Mesh).geometry = l === 0 ? (w.scale.x < 0 ? wgR : wg) : l === 1 ? wMid : wFar;
    barStatic.geometry = l === 0 ? s.barStatic : s.barStaticLow;
    lr.geometry = l === 0 ? s.barLens[0] : s.barLensLow;
    lb.geometry = l === 0 ? s.barLens[1] : s.barLensLow;
    cover.visible = l !== 2;
    plates.visible = l !== 2;
  };
  const wp = new THREE.Vector3();
  farBody.onBeforeRender = (_r, _s, camera) => {
    if (forced >= 0 || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    const d = group.getWorldPosition(wp).distanceTo(camera.position);
    // a little slack either side of each threshold, so a car pacing the camera does not flicker between levels
    const k = level === 0 ? 1.08 : 1, k2 = level === 2 ? 1 : 1.08;
    apply(d > LOD_FAR * k2 ? 2 : d > LOD_MID * k ? 1 : 0);
  };
  const setLod = (l: 0 | 1 | 2) => {
    forced = l;
    apply(l);
  };
  return { group, wheels, red, blue, barY, bar, setLod };
}
