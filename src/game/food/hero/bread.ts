import * as THREE from 'three';
import { CRUMB_GLSL, NOISE_GLSL, crumbTexture, holeDepth, poreDepth } from './crumbVolume';
import { lin, patch } from './heroMaterial';
import { fbm2, fbm3, rng } from './noise';

// Toasted white bread. A slice is a volume of dough (crumbVolume.ts) with a skin: two toasted
// faces, crust sides and cut sides. The mesh is a dense lattice over the piece's surface whose
// pits are pushed in from the same bubble field the shader reads, so the open crumb is in the
// silhouette as well as in the shading. Colour is not painted: it is computed per pixel from how
// far below the toasted face the point lies (pits stay pale, ridges brown first), the heat the
// face took (even griddle heat, edge burn, grill bars) and the crust's distance.
//
// Units: the builder works in millimetres of dough; the mesh comes out in metres.

export interface SlabSpec {
  /** half size of the whole slice (mm) and its thickness */
  hx: number;
  hz: number;
  t: number;
  /** the piece cut from it, in slice coordinates (mm) */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** lattice spacing (mm) on the faces; the sides use the same along the edge and `resY` through the thickness */
  res: number;
  resY?: number;
  seed: number;
  /** heat on the top and bottom face: 0 raw bread, 0.5 golden, 0.8 brown, 1.1 scorched */
  toastTop: number;
  toastBottom: number;
  /** grill bars on the top / bottom face: darkness 0..1, pitch and width (mm), angle (rad) */
  grillTop?: number;
  grillBottom?: number;
  grillPitch?: number;
  grillAngle?: number;
  /** how far the corners of the slice are rounded (mm) */
  corner?: number;
  /** edges lifting as the slice dries (mm at the corners) */
  bow?: number;
  /** extra height (mm) at a point of the slice: what the slice lies on (butter pats, the slice below) */
  lift?: (x: number, z: number) => number;
  /** squash of the thickness at the cut sides (knife pressure), 0..0.3 */
  squash?: number;
  /** leave the crust off these sides (trimmed loaf): by default every side on the slice's outline has crust */
  noCrust?: boolean;
  /** a scorched crust side: which one and how much extra heat it took */
  burn?: { side: 'x0' | 'x1' | 'z0' | 'z1'; amount: number };
}

export interface Slab {
  geometry: THREE.BufferGeometry;
  /** height of the top surface above the slice's mid-plane at a point (mm), for stacking things on it */
  topAt: (x: number, z: number) => number;
  tris: number;
}

const _n = new THREE.Vector3();

export function buildSlab(s: SlabSpec): Slab {
  const r = rng(s.seed);
  const off = [r() * 400, r() * 400, r() * 400]; // where in the dough volume this slice was cut
  const resY = s.resY ?? s.res;
  const nx = Math.max(2, Math.round((s.x1 - s.x0) / s.res)), nz = Math.max(2, Math.round((s.z1 - s.z0) / s.res)), ny = Math.max(2, Math.round(s.t / resY));
  const corner = s.corner ?? 5, bow = s.bow ?? 0.8, squash = s.squash ?? 0.12;
  const eps = 0.01;
  // which sides of the piece are crust (on the slice outline) and which are cuts
  const crustSide = { x0: !s.noCrust && s.x0 <= -s.hx + eps, x1: !s.noCrust && s.x1 >= s.hx - eps, z0: !s.noCrust && s.z0 <= -s.hz + eps, z1: !s.noCrust && s.z1 >= s.hz - eps };
  const R = Math.min(1.3, s.t * 0.2); // rounding of the crust edge in profile
  const wseed = Math.floor(r() * 1000);
  const gAng = s.grillAngle ?? 0, gPitch = s.grillPitch ?? 24, gPhase = r() * gPitch;

  // lattice point -> shaped position (mm), with the data the shader needs
  const shape = (x: number, y: number, z: number, out: number[]) => {
    // distances to crust and cut sides (mm)
    let dCrust = 99, dCut = 99, ox = 0, oz = 0;
    const side = (d: number, isCrust: boolean, ax: number, az: number) => {
      if (isCrust) { if (d < dCrust) { dCrust = d; ox = ax; oz = az; } } else if (d < dCut) dCut = d;
    };
    side(x - s.x0, crustSide.x0, -1, 0);
    side(s.x1 - x, crustSide.x1, 1, 0);
    side(z - s.z0, crustSide.z0, 0, -1);
    side(s.z1 - z, crustSide.z1, 0, 1);
    const dFace = s.t / 2 - Math.abs(y);
    let px = x, py = y, pz = z;
    // rounded outline of the whole slice (a squircle: corners pulled in)
    const m = Math.max(Math.abs(x) / s.hx, Math.abs(z) / s.hz);
    if (m > 0 && !s.noCrust) {
      const ax = Math.abs(x) / s.hx / m, az = Math.abs(z) / s.hz / m; // point on the unit square's edge
      const qx = ax * s.hx, qz = az * s.hz;
      // distance from the centre to the rounded rectangle along the same ray
      let k = 1;
      const cx = s.hx - corner, cz = s.hz - corner;
      if (qx > cx && qz > cz) {
        // solve |t*q - c| = corner for t
        const a = qx * qx + qz * qz, b = -2 * (qx * cx + qz * cz), c = cx * cx + cz * cz - corner * corner;
        k = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
      }
      const f = 1 - (1 - k) * Math.pow(m, 6);
      px *= f;
      pz *= f;
    }
    // crust edge rounded in profile
    const a = R - dCrust, b = R - dFace;
    if (a > 0 && b > 0) {
      const l = Math.hypot(a, b);
      if (l > R) {
        const f = R / l;
        px -= ox * (a - a * f);
        pz -= oz * (a - a * f);
        py -= Math.sign(y) * (b - b * f);
      }
    }
    // the knife squashes the slice at a cut and leaves the face slightly ragged
    if (dCut < 90) {
      py *= 1 - squash * Math.exp(-dCut / 7);
      const rag = (fbm2(z * 0.21 + x * 0.21, y * 0.5, 3, wseed) - 0.5) * 1.0 * Math.exp(-dCut / 1.2) + (fbm2(z * 0.05, 2.0, 2, wseed + 3) - 0.5) * 1.6 * Math.exp(-dCut / 4);
      if (Math.min(x - s.x0, s.x1 - x) < Math.min(z - s.z0, s.z1 - z)) px += rag; else pz += rag;
    }
    // drying bow, a slow wave, and whatever it lies on
    const u = x / s.hx, w = z / s.hz;
    py += bow * (u * u + w * w) * 0.5 + (fbm2(x * 0.03, z * 0.03, 2, wseed + 5) - 0.5) * 0.9 + (fbm2(x * 0.13, z * 0.13, 2, wseed + 6) - 0.5) * 0.3 + (s.lift ? s.lift(x, z) : 0);
    out[0] = px; out[1] = py; out[2] = pz; out[3] = dFace; out[4] = dCrust; out[5] = dCut;
  };

  // ---- faces: 0 top, 1 x0, 2 x1, 3 z0, 4 z1, 5 bottom (coarse). Each has its own vertices.
  type Face = { nu: number; nv: number; at: (i: number, j: number) => [number, number, number]; key: (i: number, j: number) => number; group: number; flip: boolean; pore: number };
  const K = (i: number, j: number, k: number) => (k * (ny + 1) + j) * (nx + 1) + i;
  const X = (i: number) => s.x0 + ((s.x1 - s.x0) * i) / nx, Y = (j: number) => -s.t / 2 + (s.t * j) / ny, Z = (k: number) => s.z0 + ((s.z1 - s.z0) * k) / nz;
  const sideGroup = (isCrust: boolean, id: number) => (isCrust ? 0 : id);
  const faces: Face[] = [
    { nu: nx, nv: nz, at: (i, k) => [X(i), s.t / 2, Z(k)], key: (i, k) => K(i, ny, k), group: 0, flip: true, pore: 0.32 },
    { nu: nz, nv: ny, at: (k, j) => [s.x0, Y(j), Z(k)], key: (k, j) => K(0, j, k), group: sideGroup(crustSide.x0, 1), flip: true, pore: crustSide.x0 ? 0 : 1 },
    { nu: nz, nv: ny, at: (k, j) => [s.x1, Y(j), Z(k)], key: (k, j) => K(nx, j, k), group: sideGroup(crustSide.x1, 2), flip: false, pore: crustSide.x1 ? 0 : 1 },
    { nu: nx, nv: ny, at: (i, j) => [X(i), Y(j), s.z0], key: (i, j) => K(i, j, 0), group: sideGroup(crustSide.z0, 3), flip: false, pore: crustSide.z0 ? 0 : 1 },
    { nu: nx, nv: ny, at: (i, j) => [X(i), Y(j), s.z1], key: (i, j) => K(i, j, nz), group: sideGroup(crustSide.z1, 4), flip: true, pore: crustSide.z1 ? 0 : 1 },
  ];
  let vCount = 0, qCount = 0;
  for (const f of faces) { vCount += (f.nu + 1) * (f.nv + 1); qCount += f.nu * f.nv; }
  const bN = 2 * (nx + nz); // bottom: a fan over the lower rim
  vCount += bN + 1;
  const pos = new Float32Array(vCount * 3), dough = new Float32Array(vCount * 3), info = new Float32Array(vCount * 4), bake = new Float32Array(vCount * 3);
  const keys = new Int32Array(vCount), groups = new Int32Array(vCount);
  const index = new Uint32Array((qCount * 2 + bN) * 3);
  const o6 = [0, 0, 0, 0, 0, 0];
  let v = 0, t = 0;
  const cg = Math.cos(gAng), sg = Math.sin(gAng);
  const put = (x: number, y: number, z: number, key: number, group: number, pore: number) => {
    shape(x, y, z, o6);
    pos[v * 3] = o6[0]; pos[v * 3 + 1] = o6[1]; pos[v * 3 + 2] = o6[2];
    // the bubbles of a pressed sandwich loaf are flattened: the field is read stretched through the thickness
    dough[v * 3] = x + off[0]; dough[v * 3 + 1] = y * 1.45 + off[1]; dough[v * 3 + 2] = z * 0.62 + off[2]; // and drawn out along the loaf
    // pores close up towards the crust
    const crustFade = Math.min(1, Math.max(0, (o6[4] - 0.6) / 1.6));
    info[v * 4] = o6[3]; info[v * 4 + 1] = o6[4]; info[v * 4 + 2] = pore * crustFade; info[v * 4 + 3] = o6[5];
    const top = y >= 0;
    let burn = 0;
    if (s.burn) {
      const d = s.burn.side === 'x0' ? x - s.x0 : s.burn.side === 'x1' ? s.x1 - x : s.burn.side === 'z0' ? z - s.z0 : s.z1 - z;
      burn = s.burn.amount * Math.exp(-d / 5) * (0.5 + fbm2(x * 0.12 + 3, z * 0.12, 2, wseed + 9));
    }
    bake[v * 3] = (top ? s.toastTop : s.toastBottom) + burn;
    bake[v * 3 + 1] = (top ? s.grillTop : s.grillBottom) ?? 0;
    bake[v * 3 + 2] = x * cg + z * sg + gPhase;
    keys[v] = key; groups[v] = group;
    return v++;
  };
  const outward: [number, number, number][] = [[0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    const base = v;
    for (let j = 0; j <= f.nv; j++)
      for (let i = 0; i <= f.nu; i++) {
        const p = f.at(i, j);
        put(p[0], p[1], p[2], f.key(i, j), f.group, f.pore);
      }
    {
      // wind the face so its front is outward
      const p0 = f.at(0, 0), p1 = f.at(1, 0), p2 = f.at(0, 1), o = outward[fi];
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], wx = p2[0] - p0[0], wy = p2[1] - p0[1], wz = p2[2] - p0[2];
      f.flip = (uy * wz - uz * wy) * o[0] + (uz * wx - ux * wz) * o[1] + (ux * wy - uy * wx) * o[2] < 0;
    }
    for (let j = 0; j < f.nv; j++)
      for (let i = 0; i < f.nu; i++) {
        const a = base + j * (f.nu + 1) + i, b = a + 1, c = a + f.nu + 1, d = c + 1;
        const alt = (i + j) & 1;
        const tri = (p: number, q: number, w: number) => { if (f.flip) { index[t++] = p; index[t++] = w; index[t++] = q; } else { index[t++] = p; index[t++] = q; index[t++] = w; } };
        if (alt) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
      }
  }
  // bottom fan (never seen: it lies on the filling or the plate; it closes the shape for shadows)
  {
    const rim: number[] = [];
    for (let i = 0; i < nx; i++) rim.push(put(X(i), -s.t / 2, s.z0, K(i, 0, 0), 9, 0));
    for (let k = 0; k < nz; k++) rim.push(put(s.x1, -s.t / 2, Z(k), K(nx, 0, k), 9, 0));
    for (let i = nx; i > 0; i--) rim.push(put(X(i), -s.t / 2, s.z1, K(i, 0, nz), 9, 0));
    for (let k = nz; k > 0; k--) rim.push(put(s.x0, -s.t / 2, Z(k), K(0, 0, k), 9, 0));
    const c = put((s.x0 + s.x1) / 2, -s.t / 2, (s.z0 + s.z1) / 2, -1, 9, 0);
    for (let i = 0; i < rim.length; i++) { index[t++] = c; index[t++] = rim[i]; index[t++] = rim[(i + 1) % rim.length]; }
  }

  // ---- normals of the undisplaced shape: smooth inside a smoothing group (the toasted faces run
  // into the crust without a seam; a cut is a hard edge), and one direction per lattice point for
  // the displacement so the faces stay joined
  const accG = new Map<number, number[]>(), accL = new Map<number, number[]>();
  const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3();
  for (let i = 0; i < t; i += 3) {
    const ia = index[i], ib = index[i + 1], ic = index[i + 2];
    a3.fromArray(pos, ia * 3); b3.fromArray(pos, ib * 3); c3.fromArray(pos, ic * 3);
    _n.subVectors(b3, a3).cross(c3.sub(a3));
    for (const iv of [ia, ib, ic]) {
      if (keys[iv] < 0) continue;
      const kg = keys[iv] * 16 + groups[iv];
      let g = accG.get(kg); if (!g) accG.set(kg, (g = [0, 0, 0]));
      g[0] += _n.x; g[1] += _n.y; g[2] += _n.z;
      if (groups[iv] !== 9) { let l = accL.get(keys[iv]); if (!l) accL.set(keys[iv], (l = [0, 0, 0])); l[0] += _n.x; l[1] += _n.y; l[2] += _n.z; }
    }
  }
  const nor = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    if (keys[i] < 0) { nor[i * 3 + 1] = -1; continue; }
    const g = accG.get(keys[i] * 16 + groups[i])!;
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    nor[i * 3] = g[0] / l; nor[i * 3 + 1] = g[1] / l; nor[i * 3 + 2] = g[2] / l;
  }
  // ---- push the pits in
  const dispOf = new Map<number, number[]>();
  for (let i = 0; i < vCount; i++) {
    if (keys[i] < 0) continue;
    let d = dispOf.get(keys[i]);
    if (!d) {
      const l = accL.get(keys[i]) ?? accG.get(keys[i] * 16 + groups[i])!;
      const ll = Math.hypot(l[0], l[1], l[2]) || 1;
      d = [l[0] / ll, l[1] / ll, l[2] / ll, 0];
      dispOf.set(keys[i], d);
    }
    // a shared lattice point takes the deepest amplitude of the faces that meet there
    d[3] = Math.max(d[3], info[i * 4 + 2]);
  }
  for (let i = 0; i < vCount; i++) {
    if (keys[i] < 0) continue;
    const d = dispOf.get(keys[i])!;
    if (d[3] <= 0) continue;
    const pd = poreDepth(dough[i * 3], dough[i * 3 + 1], dough[i * 3 + 2]);
    const fine = (fbm3(dough[i * 3] * 1.7, dough[i * 3 + 1] * 1.7, dough[i * 3 + 2] * 1.7, 2, 3) - 0.5) * 0.25;
    const depth = (holeDepth(pd) + fine) * d[3] * Math.min(1, 0.55 / s.res + 0.1);
    pos[i * 3] -= d[0] * depth; pos[i * 3 + 1] -= d[1] * depth; pos[i * 3 + 2] -= d[2] * depth;
  }
  for (let i = 0; i < pos.length; i++) pos[i] *= 0.001;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aDough', new THREE.BufferAttribute(dough, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  g.setAttribute('aBake', new THREE.BufferAttribute(bake, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const topAt = (x: number, z: number) => { shape(Math.min(s.x1, Math.max(s.x0, x)), s.t / 2, Math.min(s.z1, Math.max(s.z0, z)), o6); return o6[1]; };
  return { geometry: g, topAt, tris: t / 3 };
}

let _mat: THREE.MeshPhysicalMaterial | null = null;

/** One material for every piece of bread, toast and crumb at the hero level: 1 sampler (the crumb volume). */
export function breadMaterial(): THREE.MeshPhysicalMaterial {
  if (_mat) return _mat;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0, sheen: 0.15, sheenRoughness: 0.9, specularIntensity: 0.5, sheenColor: new THREE.Color(1.0, 0.92, 0.78) });
  _mat = patch(m, {
    key: 'bread',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: `varying vec3 vDough; varying vec4 vInfo; varying vec3 vBake;`,
    vertexPars: `attribute vec3 aDough; attribute vec4 aInfo; attribute vec3 aBake;`,
    vertex: `vDough = aDough; vInfo = aInfo; vBake = aBake;`,
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform mat3 normalMatrix;
      ${CRUMB_GLSL}
      float breadH(vec3 p) { return holeDepth(poreDepth(p)); }
      vec3 breadGrad; float breadPore; float breadToast; float breadCrust;`,
    color: `{
      vec3 p = vDough;
      float pd0 = poreDepth(p);
      float big = poreBig;
      float h0 = holeDepth(pd0);
      const float E = 0.07;
      breadGrad = vec3(breadH(p + vec3(E, 0., 0.)), breadH(p + vec3(0., E, 0.)), breadH(p + vec3(0., 0., E))) - h0;
      breadGrad /= E;
      vec4 lo = crumbN(p, 97.0, 0.21);
      vec4 mi = crumbN(p, 19.0, 0.5);
      vec4 hi = crumbN(p, 2.9, 0.3);
      float crust = smoothstep(2.0, 0.5, vInfo.y + (mi.a - 0.5) * 1.3);
      float amp = vInfo.z;
      float pore = h0 * amp;
      float hole = smoothstep(0.0, 0.16, pd0) * step(0.01, amp) * (1.0 - crust);
      breadPore = pore; breadCrust = crust;
      float depth = vInfo.x + pore;
      // heat: the griddle's even heat with slow blotches; hollows of the face that never touched
      // the iron stay pale; more at the crust edges; most under a grill bar
      float contact = smoothstep(0.25, 0.6, 0.3 * lo.a + 0.45 * mi.a + 0.4 * hi.a) * (1.0 - 0.4 * smoothstep(-0.3, 0.4, big));
      float heat = vBake.x * (0.5 + 0.6 * lo.a + 0.45 * mi.a) * mix(0.5, 1.0, contact);
      heat += vBake.x * 1.0 * smoothstep(9.0, 0.3, min(vInfo.y, vInfo.w) + (mi.a - 0.5) * 6.0) * (0.3 + 0.9 * lo.a);
      float bar = abs(fract(vBake.z / 24.0) - 0.5) * 24.0;                         // mm from the bar's centre line
      float barN = (mi.a - 0.5) * 3.2 + (hi.a - 0.5) * 2.2 + (lo.a - 0.5) * 3.0;
      heat += vBake.y * (1.0 - smoothstep(1.2, 4.6, bar + barN)) * (0.55 + 0.75 * lo.a);
      // browning sinks about a millimetre in; the walls of a pit stay pale
      float toast = heat * exp(-vInfo.x / 0.8) * mix(1.0, 0.18, smoothstep(0.02, 0.22, pd0) * step(0.01, amp) * (1.0 - crust) * (1.0 - smoothstep(1.0, 1.6, heat)) * (0.25 + 0.75 * smoothstep(0.3, 0.62, crumbN(p, 31.0, 0.7).a)));
      toast += ((hi.a - 0.5) * 0.34 + (crumbN(p, 0.9, 0.0).a - 0.5) * 0.3) * smoothstep(0.08, 0.45, toast);                 // speckle where it has browned
      breadToast = toast;
      vec3 c0 = ${lin(247, 233, 196)}, c1 = ${lin(236, 204, 146)}, c2 = ${lin(206, 148, 82)}, c3 = ${lin(132, 78, 38)}, c4 = ${lin(40, 27, 20)};
      vec3 col = mix(c0, c1, smoothstep(0.0, 0.28, toast));
      col = mix(col, c2, smoothstep(0.24, 0.6, toast));
      col = mix(col, c3, smoothstep(0.6, 0.95, toast));
      col = mix(col, c4, smoothstep(0.95, 1.4, toast));
      // crust: a thin baked skin, darker and more even
      vec3 crustCol = mix(${lin(186, 124, 60)}, ${lin(138, 84, 38)}, mi.a);
      crustCol = mix(crustCol, c4, smoothstep(0.8, 1.5, heat) * (0.55 + 0.45 * hi.a));
      col = mix(col, crustCol, crust * 0.92);
      // light caught in a pit: darker but warm, never grey
      float cav = hole * (0.35 + 0.65 * clamp(pd0, 0.0, 1.0)) * mix(0.55, 1.0, amp);
      col *= mix(vec3(1.0), vec3(0.80, 0.70, 0.54), cav);
      // tears: where the knife dragged the crumb it lies in thin shadowed layers along the cut
      float tear = smoothstep(0.58, 0.72, texture(uCrumb, vec3(p.x * 0.035, p.y * 0.55, p.z * 0.035)).a) * smoothstep(0.6, 1.0, amp);
      col *= 1.0 - 0.2 * tear;
      col *= 0.93 + 0.14 * hi.a;
      diffuseColor.rgb = col;
    }`,
    rough: `roughnessFactor = mix(mix(0.96, 0.74, breadCrust), 0.82, smoothstep(0.9, 1.2, breadToast));`,
    wrap: { amount: '0.45', tint: 'vec3(1.0, 0.86, 0.66)' },
    normal: `{
      vec3 g = normalMatrix * breadGrad;
      g -= dot(g, normal) * normal;
      float k = vInfo.z * (1.0 - breadCrust) * 1.0;
      normal = normalize(normal + g * k);
    }`,
  });
  return _mat;
}
