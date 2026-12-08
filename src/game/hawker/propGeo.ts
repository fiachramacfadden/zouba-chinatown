// Procedural prop geometry for the hawker stalls, shops and street stalls: lathe profiles with real
// wall thickness and rolled rims (crockery, cups, cans, bottles, pots, woks, gas cylinders), swept
// profiles (counters with bullnose edges), and a few organic shapes (roast ducks, char siew).
// Every builder is cached by its arguments: the same geometry is shared by all instances.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    g.computeBoundingSphere();
    if (!g.name) g.name = key.slice(0, 24);
    cache.set(key, g);
  }
  return g;
}
/** Drop every cached geometry (the dressing calls this when it is disposed). */
export function disposePropGeometry() {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}

type P = [number, number];

/**
 * A lathe from a (radius, height) outline with smooth normals except at points listed in `creases`
 * (index into pts), where the outline turns sharply. v runs 0..1 along the outline's length,
 * u 0..1 round the axis.
 */
export function lathe(pts: P[], segs = 24, creases: number[] = []): THREE.BufferGeometry {
  // split the outline at creases so each run gets its own smooth normals
  const runs: P[][] = [];
  let cur: P[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    cur.push(pts[i]);
    if (creases.includes(i) && i < pts.length - 1) {
      runs.push(cur);
      cur = [pts[i]];
    }
  }
  runs.push(cur);
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const parts: THREE.BufferGeometry[] = [];
  let acc = 0;
  for (const run of runs) {
    const n = run.length;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    // 2D outline normals (outward), averaged at interior points of the run
    const n2: P[] = [];
    for (let i = 0; i < n; i++) {
      const a = run[Math.max(0, i - 1)], b = run[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.hypot(dx, dy) || 1;
      n2.push([dy / L, -dx / L]);
    }
    const vv: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i > 0) acc += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]);
      vv.push(total ? acc / total : 0);
    }
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      for (let i = 0; i < n; i++) {
        const [r, y] = run[i];
        pos.push(r * sn, y, r * c);
        nor.push(n2[i][0] * sn, n2[i][1], n2[i][0] * c);
        uv.push(s / segs, vv[i]);
      }
    }
    for (let s = 0; s < segs; s++)
      for (let i = 0; i < n - 1; i++) {
        const a = s * n + i, b = (s + 1) * n + i;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    parts.push(g);
  }
  // normals point "right" of the outline direction: outlines are given outside-bottom -> up -> inside
  const out = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)!;
  return out;
}

/** Offset outline for wall thickness: outer profile going up, then back down inside. */
function shell(outer: P[], t: number, lip = true): { pts: P[]; creases: number[] } {
  const inner: P[] = [];
  for (let i = outer.length - 1; i >= 0; i--) {
    const a = outer[Math.max(0, i - 1)], b = outer[Math.min(outer.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    inner.push([Math.max(0.0005, outer[i][0] - (dy / L) * t), outer[i][1] + (dx / L) * t]);
  }
  const top = outer[outer.length - 1];
  const rim: P[] = lip ? [[top[0] - t * 0.15, top[1] + t * 0.45], [top[0] - t * 0.85, top[1] + t * 0.45]] : [];
  const pts = [...outer, ...rim, ...inner];
  return { pts, creases: [] };
}

// ------------------------------------------------------------------ crockery
/** Hawker melamine bowl, ~0.17 m across: foot ring, flared wall, rolled rim. Origin at the base. */
export function bowlGeo(r = 0.085, h = 0.07): THREE.BufferGeometry {
  return cached(`bowl${r}:${h}`, () => {
    const outer: P[] = [[0.0005, 0.004], [r * 0.42, 0.004], [r * 0.44, 0], [r * 0.5, 0], [r * 0.52, 0.006]];
    for (let k = 1; k <= 7; k++) {
      const t = k / 7;
      outer.push([r * (0.52 + 0.48 * Math.sin((t * Math.PI) / 2)), 0.006 + (h - 0.006) * (1 - Math.cos((t * Math.PI) / 2)) ** 0.85]);
    }
    const { pts } = shell(outer, 0.0035);
    return lathe(pts, 20, [2, 3]);
  });
}
/** Melamine plate (~0.25 m): foot, shallow well, rim. */
export function plateGeo(r = 0.125): THREE.BufferGeometry {
  return cached(`plate${r}`, () => {
    const outer: P[] = [[0.0005, 0.003], [r * 0.55, 0.003], [r * 0.57, 0], [r * 0.62, 0], [r * 0.66, 0.006], [r * 0.78, 0.012], [r * 0.92, 0.018], [r, 0.022]];
    const { pts } = shell(outer, 0.003);
    return lathe(pts, 22, [2, 3]);
  });
}
/** Kopi saucer. */
export function saucerGeo(): THREE.BufferGeometry {
  return cached('saucer', () => {
    const outer: P[] = [[0.0005, 0.002], [0.03, 0.002], [0.032, 0], [0.036, 0], [0.04, 0.004], [0.055, 0.009], [0.068, 0.014]];
    return lathe(shell(outer, 0.003).pts, 20, [2, 3]);
  });
}
/** Thick Nanyang kopi cup (no handle). Origin at the base. */
export function kopiCupGeo(): THREE.BufferGeometry {
  return cached('kopicup', () => {
    const outer: P[] = [[0.0005, 0.003], [0.024, 0.003], [0.026, 0], [0.03, 0], [0.033, 0.01], [0.038, 0.04], [0.042, 0.068], [0.044, 0.074]];
    return lathe(shell(outer, 0.005).pts, 18, [2, 3]);
  });
}
export function cupHandleGeo(): THREE.BufferGeometry {
  return cached('cuphandle', () => {
    const g = new THREE.TorusGeometry(0.017, 0.0045, 6, 12, Math.PI * 1.25);
    g.rotateZ(-Math.PI * 0.62);
    g.translate(0.047, 0.042, 0);
    return g;
  });
}
/** Liquid surface disc for cups and bowls (UV centred, radius 1 in UV space). */
export function discGeo(r: number, segs = 24): THREE.BufferGeometry {
  return cached(`disc${r}:${segs}`, () => new THREE.CircleGeometry(r, segs).rotateX(-Math.PI / 2));
}
/** Clear PP takeaway cup (the "kopi peng" cup) with a domed lid and a hole. */
export function plasticCupGeo(): THREE.BufferGeometry {
  return cached('ppcup', () => {
    const outer: P[] = [[0.0005, 0.001], [0.026, 0.001], [0.028, 0], [0.03, 0.004], [0.044, 0.125], [0.046, 0.128]];
    return lathe(shell(outer, 0.0012).pts, 24, [2]);
  });
}
export function cupLidGeo(): THREE.BufferGeometry {
  return cached('pplid', () => {
    const pts: P[] = [[0.047, 0.124], [0.048, 0.131], [0.046, 0.134], [0.04, 0.136], [0.03, 0.146], [0.012, 0.15], [0.0005, 0.15]];
    return lathe(pts, 24, [1, 2, 3]);
  });
}
/** A straw from the origin up `len` along +y. */
export function strawGeo(len = 0.22, r = 0.0024): THREE.BufferGeometry {
  return cached(`straw${len}:${r}`, () => new THREE.CylinderGeometry(r, r, len, 6, 1, true).translate(0, len / 2, 0));
}
/** Small sauce dish (chilli, dark soy). */
export function sauceDishGeo(): THREE.BufferGeometry {
  return cached('sauce', () => lathe(shell([[0.0005, 0.002], [0.018, 0.002], [0.02, 0], [0.024, 0.004], [0.034, 0.016], [0.036, 0.018]], 0.0025).pts, 20, [2]));
}
/** Condiment jar with a screw lid (sambal, pickled chilli). */
export function jarGeo(): THREE.BufferGeometry {
  return cached('jar', () => lathe([[0.0005, 0], [0.034, 0], [0.036, 0.004], [0.036, 0.08], [0.03, 0.09], [0.024, 0.094], [0.024, 0.1]], 20, [1, 2, 3, 4]));
}
export function jarLidGeo(): THREE.BufferGeometry {
  return cached('jarlid', () => lathe([[0.026, 0.096], [0.027, 0.098], [0.027, 0.118], [0.024, 0.121], [0.0005, 0.121]], 20, [1, 2, 3]));
}
/** Soy / chilli squeeze bottle. */
export function squeezeBottleGeo(): THREE.BufferGeometry {
  return cached('squeeze', () => lathe([[0.0005, 0], [0.026, 0], [0.028, 0.006], [0.028, 0.14], [0.024, 0.155], [0.012, 0.165], [0.009, 0.172], [0.006, 0.19], [0.002, 0.205], [0.0005, 0.206]], 18, [1, 2]));
}

// ------------------------------------------------------------------ drinks
/** 330 ml can, label part: the straight body, u round, v 0..1 bottom to top. */
export function canBodyGeo(): THREE.BufferGeometry {
  return cached('canbody', () => new THREE.CylinderGeometry(0.033, 0.033, 0.09, 16, 1, true).translate(0, 0.057, 0));
}
/** 330 ml can, aluminium part: domed base, necked top with the lid and ring pull. */
export function canEndsGeo(): THREE.BufferGeometry {
  return cached('canends', () => {
    const base = lathe([[0.0005, 0.006], [0.02, 0.003], [0.026, 0], [0.03, 0.003], [0.033, 0.012]], 14, [2]);
    const top = lathe([[0.033, 0.102], [0.03, 0.11], [0.027, 0.116], [0.027, 0.119], [0.025, 0.12], [0.022, 0.116], [0.0005, 0.116]], 14, [2, 4]);
    const tab = new THREE.BoxGeometry(0.012, 0.0015, 0.02).translate(0, 0.117, 0.004);
    return mergeGeometries([base.toNonIndexed(), top.toNonIndexed(), tab.toNonIndexed()], false)!;
  });
}
/** 500 ml PET bottle shell (clear). */
export function bottleGeo(): THREE.BufferGeometry {
  return cached('pet', () => {
    const r = 0.032;
    const pts: P[] = [[0.0005, 0.004], [0.018, 0.0], [r, 0.006], [r, 0.03], [r - 0.002, 0.038], [r, 0.046], [r, 0.165], [r - 0.004, 0.18], [0.02, 0.2], [0.0135, 0.212], [0.0135, 0.216], [0.016, 0.217], [0.016, 0.219], [0.0135, 0.22], [0.0135, 0.222]];
    return lathe(pts, 14, [10, 12]);
  });
}
/** The drink inside a PET bottle (filled to the shoulder). */
export function bottleLiquidGeo(): THREE.BufferGeometry {
  return cached('petliq', () => lathe([[0.0005, 0.006], [0.018, 0.003], [0.0305, 0.008], [0.0305, 0.165], [0.027, 0.178], [0.0005, 0.178]], 12, [3, 4]));
}
/** The printed sleeve round a PET bottle. */
export function bottleLabelGeo(): THREE.BufferGeometry {
  return cached('petlabel', () => new THREE.CylinderGeometry(0.0326, 0.0326, 0.085, 14, 1, true).translate(0, 0.105, 0));
}
export function bottleCapGeo(): THREE.BufferGeometry {
  return cached('petcap', () => lathe([[0.0148, 0.221], [0.0152, 0.222], [0.0152, 0.238], [0.0145, 0.24], [0.0005, 0.24]], 10, [1, 3]));
}

// ------------------------------------------------------------------ kitchen
/** Carbon-steel wok, ~0.5 m, with a short loop handle and a long hollow handle (+x). */
export function wokGeo(r = 0.25): THREE.BufferGeometry {
  return cached(`wok${r}`, () => {
    const pts: P[] = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k / 10) * 1.05;
      pts.push([Math.sin(a) * r * 1.05, (1 - Math.cos(a)) * r * 0.9]);
    }
    const bowl = lathe(shell(pts, 0.003).pts, 32);
    const handle = new THREE.CylinderGeometry(0.014, 0.018, 0.3, 8).rotateZ(Math.PI / 2 - 0.25).translate(r + 0.14, r * 0.45 + 0.03, 0);
    const grip = new THREE.CylinderGeometry(0.019, 0.019, 0.16, 8).rotateZ(Math.PI / 2 - 0.25).translate(r + 0.28, r * 0.45 + 0.07, 0);
    const loop = new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).translate(-r - 0.02, r * 0.45, 0);
    return mergeGeometries([bowl, handle, grip, loop].map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}
/** Ring burner: cast-iron trivet with three arms. */
export function burnerGeo(): THREE.BufferGeometry {
  return cached('burner', () => {
    const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.2, 0.014, 6, 28).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.09, 0.1, 0.05, 16).translate(0, -0.03, 0)];
    for (let k = 0; k < 3; k++) parts.push(new THREE.BoxGeometry(0.2, 0.02, 0.025).translate(0.12, 0.01, 0).rotateY((k * Math.PI * 2) / 3));
    return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}
/** Blue flame crown for a burner: a ring of small cones (emissive, additive). */
export function flameGeo(): THREE.BufferGeometry {
  return cached('flame', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      parts.push(new THREE.ConeGeometry(0.008, 0.035, 5, 1, true).translate(0, 0.0175, 0).rotateZ(-0.35).translate(0.085, 0, 0).rotateY(a));
    }
    return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}
/** Tall aluminium stockpot with rolled rim, two handles. */
export function stockpotGeo(r = 0.22, h = 0.4): THREE.BufferGeometry {
  return cached(`pot${r}:${h}`, () => {
    const body = lathe(shell([[0.0005, 0.002], [r - 0.01, 0.002], [r, 0.012], [r, h]], 0.003).pts, 32, [2]);
    const parts = [body];
    for (const s of [-1, 1]) parts.push(new THREE.TorusGeometry(0.035, 0.008, 6, 10, Math.PI).rotateY(s > 0 ? 0 : Math.PI).rotateZ(-Math.PI / 2 * s).translate(s * (r + 0.004), h - 0.06, 0));
    return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}
export function potLidGeo(r = 0.22): THREE.BufferGeometry {
  return cached(`lid${r}`, () => {
    const lid = lathe([[r + 0.006, 0], [r + 0.004, 0.006], [r * 0.8, 0.02], [r * 0.35, 0.035], [0.03, 0.038], [0.03, 0.05], [0.026, 0.056], [0.0005, 0.057]], 32, [1, 4, 5]);
    return lid;
  });
}
/** Hawker ladle (long handle along +y from the cup). */
export function ladleGeo(): THREE.BufferGeometry {
  return cached('ladle', () => {
    const cup = lathe(shell([[0.0005, 0], [0.03, 0.002], [0.042, 0.02], [0.045, 0.035]], 0.002, false).pts, 16);
    const handle = new THREE.CylinderGeometry(0.006, 0.006, 0.42, 6).translate(0, 0.24, -0.04).rotateX(-0.12);
    return mergeGeometries([cup.toNonIndexed(), handle.toNonIndexed()], false)!;
  });
}
/** Wok spatula (chan): flat scoop and a long handle, lying along +x. */
export function spatulaGeo(): THREE.BufferGeometry {
  return cached('chan', () => {
    const head = new THREE.BoxGeometry(0.1, 0.004, 0.09).translate(0.05, 0, 0);
    const neck = new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6).rotateZ(Math.PI / 2).translate(0.16, 0.01, 0);
    const handle = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8).rotateZ(Math.PI / 2).translate(0.32, 0.015, 0);
    return mergeGeometries([head, neck, handle].map((g) => g.toNonIndexed()), false)!;
  });
}
/** 12.7 kg LPG cylinder (~0.6 m) with foot ring, shoulder collar and valve. */
export function gasCylinderGeo(): THREE.BufferGeometry {
  return cached('lpg', () => {
    const r = 0.15;
    const body = lathe([[r - 0.01, 0], [r - 0.008, 0.06], [r, 0.075], [r, 0.47], [r * 0.9, 0.53], [r * 0.6, 0.565], [0.03, 0.575], [0.0005, 0.576]], 28, [1, 2]);
    const foot = lathe([[r - 0.012, 0], [r - 0.002, 0], [r - 0.002, 0.07], [r - 0.012, 0.07]], 28, [1, 2]);
    const collar = lathe([[0.07, 0.56], [0.075, 0.56], [0.075, 0.66], [0.07, 0.66]], 20, [1, 2]);
    const valve = new THREE.CylinderGeometry(0.018, 0.022, 0.07, 10).translate(0, 0.61, 0);
    const knob = new THREE.CylinderGeometry(0.03, 0.03, 0.015, 12).translate(0, 0.65, 0);
    return mergeGeometries([body, foot, collar, valve, knob].map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}

// ------------------------------------------------------------------ roast meats
/** Stainless S-hook from the rail (y 0) down to y -0.07, where the meat hangs. */
function sHook(): THREE.BufferGeometry {
  const top = new THREE.TorusGeometry(0.014, 0.0025, 4, 10, Math.PI * 1.4).rotateZ(-0.2).translate(0, -0.012, 0);
  const bot = new THREE.TorusGeometry(0.014, 0.0025, 4, 10, Math.PI * 1.4).rotateZ(Math.PI - 0.2).translate(0, -0.06, 0);
  const mid = new THREE.CylinderGeometry(0.0025, 0.0025, 0.03, 4).translate(0.014, -0.036, 0);
  return mergeGeometries([top.toNonIndexed(), bot.toNonIndexed(), mid.toNonIndexed()], false)!;
}
/** Roast duck hanging from a hook (origin at the hook top, body below). */
export function roastDuckGeo(): THREE.BufferGeometry {
  return cached('duck', () => {
    const body = new THREE.SphereGeometry(0.1, 18, 14);
    const pos = body.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // pear shape: wide at the bottom (breast/legs hang), narrow toward the neck; flattened front-back
      const t = (y + 0.1) / 0.2;
      const w = 1.05 - 0.4 * t * t;
      pos.setXYZ(i, x * w, y * 1.45, z * w * 0.72);
    }
    body.computeVertexNormals();
    body.translate(0, -0.25, 0);
    const neck = new THREE.CylinderGeometry(0.018, 0.03, 0.14, 8).translate(0, -0.08, 0);
    // head and bill at the top of the neck, through the hook
    const head = new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1.2, 1.3).translate(0, -0.08, 0.005);
    const wings = [-1, 1].map((s) => new THREE.SphereGeometry(0.06, 10, 8).scale(0.4, 1.3, 0.8).rotateZ(s * 0.2).translate(s * 0.085, -0.25, -0.01).toNonIndexed());
    const legs = [-1, 1].map((s) => new THREE.CylinderGeometry(0.012, 0.022, 0.09, 6).rotateZ(s * 0.5).translate(s * 0.06, -0.42, 0.02).toNonIndexed());
    body.translate(0, -0.02, 0);
    neck.translate(0, -0.06, 0);
    return mergeGeometries([body.toNonIndexed(), neck.toNonIndexed(), head.toNonIndexed(), ...wings, ...legs, sHook()], false)!;
  });
}
/** A smoothstep-free spline through (t, value) keys, t in 0..1. */
function curve(keys: [number, number][], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      const u = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * (u * u * (3 - 2 * u));
    }
  return keys[keys.length - 1][1];
}
/** A tapered limb from a to b: radius keys along it, round ends, UV around and along. */
function limb(a: THREE.Vector3, b: THREE.Vector3, radii: [number, number][], squash = 1, seg = 10, rings = 10): THREE.BufferGeometry {
  const L = a.distanceTo(b);
  const g = new THREE.SphereGeometry(1, seg, rings);
  const pa = g.getAttribute('position');
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const t = (1 - y) / 2; // 0 at a, 1 at b
    const r = curve(radii, t);
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const k = ring > 1e-4 ? Math.pow(ring, 0.35) : 0;
    // round caps: pull the poles in by the cap radius so the ends are domes, not points
    const yy = t < 0.5 ? t * L - (1 - k) * r * 0 : t * L;
    pa.setXYZ(i, (x / (ring || 1)) * r * k, -yy, (z / (ring || 1)) * r * squash * k);
  }
  // round the ends: pull pole rings in (sphere poles already close the shape)
  g.computeVertexNormals();
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  g.applyQuaternion(q).translate(a.x, a.y, a.z);
  return g.toNonIndexed();
}
/**
 * A whole poached / roast chicken hanging by the neck from an S-hook: long body pulled down by its
 * own weight, a keel ridge down the breast, wings folded tight, thighs and drumsticks hanging with
 * tapering shanks and knuckles. Hook at y 0, everything below. Front (breast) faces +z.
 */
export function hangingChickenGeo(): THREE.BufferGeometry {
  return cached('chicken2', () => {
    // body: a sphere deformed along y (top = neck end)
    const body = new THREE.SphereGeometry(1, 28, 22);
    const pa = body.getAttribute('position');
    const top = -0.1, bot = -0.37;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const t = (1 - y) / 2; // 0 neck, 1 vent
      const w = curve([[0, 0.018], [0.07, 0.045], [0.22, 0.074], [0.55, 0.09], [0.8, 0.084], [0.95, 0.058], [1, 0.035]], t);
      const ring0 = Math.sqrt(Math.max(1e-6, 1 - y * y));
      const ring = Math.pow(ring0, 0.45);
      const nx = x / ring0, nz = z / ring0;
      // breast deeper than back; keel ridge on the breast midline
      let d = w * (nz > 0 ? 1.0 : 0.72);
      const keel = nz > 0 ? 0.012 * Math.exp(-(nx * nx) / 0.04) * Math.sin(Math.PI * Math.min(1, t * 1.3)) : 0;
      // gravity: the lower half sags forward and the vent droops
      const sag = 0.012 * t * t;
      pa.setXYZ(i, nx * w * ring, top + (bot - top) * t, nz * (d * ring + keel * ring) + sag);
    }
    body.computeVertexNormals();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const parts: THREE.BufferGeometry[] = [body.toNonIndexed()];
    // long neck up to the hook, the head hanging just past it
    parts.push(limb(V(0, -0.035, 0.006), V(0, -0.115, 0.0), [[0, 0.011], [0.5, 0.013], [1, 0.019]], 1, 8, 8));
    parts.push(limb(V(0.0, -0.02, 0.006), V(0, -0.05, 0.022), [[0, 0.008], [0.4, 0.013], [1, 0.006]], 1.1, 8, 6));
    for (const s of [-1, 1]) {
      // wing folded tight against the shoulder: a flat upper wing, the tip tucked back
      parts.push(limb(V(s * 0.06, -0.125, -0.005), V(s * 0.077, -0.235, -0.015), [[0, 0.016], [0.3, 0.022], [0.7, 0.02], [1, 0.011]], 0.55, 12, 10));
      parts.push(limb(V(s * 0.074, -0.225, -0.02), V(s * 0.058, -0.28, -0.042), [[0, 0.013], [0.4, 0.014], [1, 0.004]], 0.4, 10, 8));
      // thigh as a bulge on the lower body, drumstick hanging below, then the shank and three toes
      const hip = V(s * 0.05, -0.27, 0.03), knee = V(s * 0.072, -0.37, 0.05), ankle = V(s * 0.07, -0.46, 0.055);
      parts.push(limb(hip, knee, [[0, 0.034], [0.45, 0.042], [1, 0.028]], 0.95, 12, 10));
      parts.push(limb(knee.clone().add(V(0, 0.015, -0.005)), ankle, [[0, 0.028], [0.25, 0.027], [0.75, 0.014], [1, 0.0095]], 0.95, 12, 10));
      const foot = ankle.clone().add(V(0, -0.045, 0.01));
      parts.push(limb(ankle.clone().add(V(0, 0.004, 0)), foot, [[0, 0.0095], [0.15, 0.011], [1, 0.0075]], 1, 8, 8));
      for (const k of [-1, 0, 1]) parts.push(limb(foot, foot.clone().add(V(k * 0.016 + s * 0.004, -0.032, 0.012 - Math.abs(k) * 0.006)), [[0, 0.006], [1, 0.0028]], 1, 6, 6));
    }
    return mergeGeometries([...parts, sHook()].map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  });
}
/** Skin micro-relief for poultry: fine wrinkles, pores and dimples, as a normal map. */
export function skinNormalTex(seed = 3): THREE.DataTexture {
  const N = 256;
  const h = new Float32Array(N * N);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // wrinkles: wavy lines in a loose diagonal flow
  for (let k = 0; k < 140; k++) {
    let x = r() * N, y = r() * N;
    const a = (r() - 0.5) * 0.8 + 0.4;
    const L = 20 + r() * 60;
    for (let i = 0; i < L; i++) {
      x += Math.cos(a + Math.sin(i * 0.2) * 0.4);
      y += Math.sin(a + Math.sin(i * 0.2) * 0.4);
      const xi = ((Math.round(x) % N) + N) % N, yi = ((Math.round(y) % N) + N) % N;
      h[yi * N + xi] -= 0.8;
    }
  }
  // pores / feather follicles
  for (let k = 0; k < 2600; k++) h[Math.floor(r() * N) * N + Math.floor(r() * N)] -= 0.6 + r() * 0.6;
  // soft dimples
  for (let k = 0; k < 60; k++) {
    const cx = r() * N, cy = r() * N, rr = 4 + r() * 10;
    for (let y = -rr; y <= rr; y++)
      for (let x = -rr; x <= rr; x++) {
        const d = Math.hypot(x, y) / rr;
        if (d > 1) continue;
        const xi = ((Math.round(cx + x) % N) + N) % N, yi = ((Math.round(cy + y) % N) + N) % N;
        h[yi * N + xi] -= 0.25 * (1 + Math.cos(Math.PI * d));
      }
  }
  // blur once
  const b = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let t = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += h[((y + dy + N) % N) * N + ((x + dx + N) % N)];
      b[y * N + x] = t / 9;
    }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = b[y * N + ((x + 1) % N)] - b[y * N + ((x - 1 + N) % N)];
      const dy = b[((y + 1) % N) * N + x] - b[((y - 1 + N) % N) * N + x];
      const nx = -dx * 1.5, ny = -dy * 1.5, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * N + x) * 4;
      data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
/** A strip of char siew on a hook. */
export function charSiewGeo(): THREE.BufferGeometry {
  return cached('charsiew', () => {
    const g = new THREE.BoxGeometry(0.05, 0.26, 0.035, 2, 8, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const bend = Math.sin((y + 0.13) * 9) * 0.006;
      pos.setX(i, pos.getX(i) * (1 - Math.abs(y) * 0.8) + bend);
    }
    g.computeVertexNormals();
    g.translate(0, -0.17, 0);
    return mergeGeometries([g.toNonIndexed(), sHook()], false)!;
  });
}

// ------------------------------------------------------------------ sweeps
/**
 * Sweep a closed 2D profile (z, y) along +x from 0 to `len`, u = x / uScale (brush along the length),
 * v = arc length / vScale. Flat end caps. Smooth normals except at `creases`.
 */
export function sweepX(profile: P[], len: number, creases: number[] = [], uScale = 1, vScale = 1): THREE.BufferGeometry {
  const n = profile.length;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let acc = 0;
  const verts: { p: P; n: P; v: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    if (i > 0) acc += Math.hypot(profile[k][0] - profile[i - 1][0], profile[k][1] - profile[i - 1][1]);
    const prev = profile[(k - 1 + n) % n], next = profile[(k + 1) % n], cur = profile[k];
    const e1: P = [cur[0] - prev[0], cur[1] - prev[1]], e2: P = [next[0] - cur[0], next[1] - cur[1]];
    const n1: P = norm([e1[1], -e1[0]]), n2: P = norm([e2[1], -e2[0]]);
    if (creases.includes(k)) {
      verts.push({ p: cur, n: n1, v: acc / vScale });
      verts.push({ p: cur, n: n2, v: acc / vScale });
    } else {
      const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
      verts.push({ p: cur, n: m, v: acc / vScale });
      verts.push({ p: cur, n: m, v: acc / vScale });
    }
  }
  // each profile vertex is doubled (in/out); quads join out(i) -> in(i+1)
  const ring = verts.length;
  for (const x of [0, len])
    for (const vt of verts) {
      pos.push(x, vt.p[1], vt.p[0]);
      nor.push(0, vt.n[1], vt.n[0]);
      uv.push(x / uScale, vt.v);
    }
  for (let i = 0; i < n; i++) {
    const a = i * 2 + 1, b = (i + 1) * 2;
    idx.push(a, ring + a, b, b, ring + a, ring + b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // end caps: the profile as a flat shape, facing -x at 0 and +x at len
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const cap = new THREE.ShapeGeometry(shape, 4).rotateY(-Math.PI / 2);
  const c0 = cap.toNonIndexed();
  const c1 = cap.toNonIndexed();
  flipFaces(c1);
  c1.translate(len, 0, 0);
  for (const c of [c0, c1]) {
    const p = c.attributes.position;
    const uvs: number[] = [];
    for (let i = 0; i < p.count; i++) uvs.push(p.getZ(i) / uScale, p.getY(i) / vScale);
    c.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    c.computeVertexNormals();
  }
  return mergeGeometries([g.toNonIndexed(), c0, c1], false)!;
}
function norm(v: P): P {
  const L = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / L, v[1] / L];
}
function flipFaces(g: THREE.BufferGeometry) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
}

/** Rounded-rectangle outline (z, y) with corner radius rc, `seg` points per corner, counter-clockwise. */
export function roundRectProfile(z0: number, y0: number, z1: number, y1: number, rc: number | [number, number, number, number], seg = 4): P[] {
  const [r0, r1, r2, r3] = typeof rc === 'number' ? [rc, rc, rc, rc] : rc;
  const out: P[] = [];
  const corner = (cz: number, cy: number, r: number, a0: number) => {
    if (r <= 0) {
      out.push([cz + Math.cos(a0 + Math.PI / 4) * 0, cy]);
      return;
    }
    for (let k = 0; k <= seg; k++) {
      const a = a0 + (k / seg) * (Math.PI / 2);
      out.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  // counter-clockwise starting bottom-right (z1, y0)
  if (r0 > 0) corner(z1 - r0, y0 + r0, r0, -Math.PI / 2);
  else out.push([z1, y0]);
  if (r1 > 0) corner(z1 - r1, y1 - r1, r1, 0);
  else out.push([z1, y1]);
  if (r2 > 0) corner(z0 + r2, y1 - r2, r2, Math.PI / 2);
  else out.push([z0, y1]);
  if (r3 > 0) corner(z0 + r3, y0 + r3, r3, Math.PI);
  else out.push([z0, y0]);
  return out;
}

/** Rounded box (bevelled edges), for fridge bodies, trays, plates of glass frames. */
export function roundBoxGeo(w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry {
  return cached(`rbox${w}:${h}:${d}:${r}:${seg}`, () => {
    const prof = roundRectProfile(-d / 2, -h / 2, d / 2, h / 2, r, seg);
    const g = sweepX(prof, w, [], 1, 1);
    g.translate(-w / 2, 0, 0);
    return g;
  });
}

/** Wire shelf grid (fridges, racks): front and back rails plus cross wires, lying in x-z. */
export function wireShelfGeo(w: number, d: number, wires = 14): THREE.BufferGeometry {
  return cached(`wire${w}:${d}:${wires}`, () => {
    const parts: THREE.BufferGeometry[] = [];
    for (const z of [-d / 2, d / 2]) parts.push(new THREE.CylinderGeometry(0.004, 0.004, w, 5).rotateZ(Math.PI / 2).translate(0, 0, z).toNonIndexed());
    for (let k = 0; k <= wires; k++) parts.push(new THREE.CylinderGeometry(0.0022, 0.0022, d, 4).rotateX(Math.PI / 2).translate(-w / 2 + (k / wires) * w, 0, 0).toNonIndexed());
    return mergeGeometries(parts, false)!;
  });
}

/** Tissue packet: a soft pillow-ish box (pocket pack). */
export function tissuePackGeo(): THREE.BufferGeometry {
  return cached('tissue', () => {
    const g = new THREE.BoxGeometry(0.105, 0.026, 0.055, 6, 2, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / 0.0525, z = pos.getZ(i) / 0.0275, y = pos.getY(i);
      const puff = (1 - x * x * 0.5) * (1 - z * z * 0.6);
      pos.setY(i, y * (0.55 + 0.45 * puff));
    }
    g.computeVertexNormals();
    g.translate(0, 0.013, 0);
    return g;
  });
}

/** Cylinder of chopsticks standing in a holder: n sticks fanned slightly, merged. */
export function chopstickBundleGeo(n = 18): THREE.BufferGeometry {
  return cached(`chops${n}`, () => {
    const parts: THREE.BufferGeometry[] = [];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.028;
      const g = new THREE.CylinderGeometry(0.0028, 0.0038, 0.235, 4).translate(0, 0.1175, 0);
      g.rotateX((r() - 0.5) * 0.12).rotateZ((r() - 0.5) * 0.12);
      g.translate(Math.cos(a) * d, 0.01 + r() * 0.02, Math.sin(a) * d);
      parts.push(g.toNonIndexed());
    }
    return mergeGeometries(parts, false)!;
  });
}

/** Simple tube along a polyline (cables, pipes), merged into one geometry. */
export function tubeAlong(points: THREE.Vector3[], r: number, segs = 24): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.2);
  return new THREE.TubeGeometry(curve, segs, r, 5, false);
}

/** Merge any mix of indexed / non-indexed parts (position, normal, uv only). */
export function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(clean, false)!;
}
