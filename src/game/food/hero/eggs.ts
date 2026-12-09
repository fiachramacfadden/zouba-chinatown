import * as THREE from 'three';
import { glazeMaterial } from './ceramics';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { steelMaterial, teaspoonGeometry } from './cutlery';
import { lin, linColor, patch } from './heroMaterial';
import { fbm2, fbm3, rng, smooth } from './noise';
import { MM, lathe, smoothProfile, triCount } from './shapes';

// Two soft-boiled eggs cracked into a small melamine bowl, as a kopitiam serves them: barely set.
// What is in the bowl, bottom to top:
//   the thin white: almost clear, a little cloudy, lying as a pool;
//   the thick white: a soft opaque-white gel slumped round each yolk, translucent at its thin edges
//     (the bowl's red shows through) and curdled into small lumps where it set against the shell;
//   two yolks: flattened domes under a film of white, so they read peach where the film is thin;
//   dark soy sauce poured across: black where it lies thick, amber where it thins into the white;
//   white pepper.
// One surface carries all of it. Each vertex knows how thick each layer is beneath it; the shader
// turns thickness into opacity and colour (Beer-Lambert for the soy), so edges thin out the way
// liquids do and nothing has a painted outline.

export interface EggOpts {
  seed?: number;
  /** soy sauce, 0 (none) to 1; pepper 0..1 */
  soy?: number;
  pepper?: number;
  /** bowl colour, sRGB bytes (melamine) */
  bowl?: [number, number, number];
  spoon?: boolean;
  lod?: number;
}

/** inner surface of the bowl: height (mm) at radius r (mm), 0 at the middle */
export const EGG_BOWL = { R: 58, flat: 21, H: 30, wall: 2.6 };
export function bowlInner(r: number): number {
  const t = Math.max(0, (r - EGG_BOWL.flat) / (EGG_BOWL.R - EGG_BOWL.flat));
  return EGG_BOWL.H * Math.pow(t, 1.55);
}
export function eggBowlGeometry(radial = 128): THREE.BufferGeometry {
  const B = EGG_BOWL, w = B.wall;
  const outer: [number, number][] = [[0, -w + 1.2], [20, -w + 1.2], [22, -w - 1.6], [25, -w - 1.6], [26.5, -w + 0.2]];
  for (let i = 1; i <= 8; i++) { const r = B.flat + 2 + ((B.R - B.flat) * i) / 8; outer.push([r + w * 0.6, bowlInner(r) - w * 0.7]); }
  const rim: [number, number][] = [[B.R + w * 0.75, B.H + 0.2], [B.R + 0.2, B.H + 0.9]];
  const inner: [number, number][] = [];
  for (let i = 48; i >= 0; i--) { const r = (B.R * i) / 48; inner.push([r, bowlInner(r)]); }
  return lathe([...smoothProfile([...outer, ...rim, inner[0]], 5), ...inner.slice(1)], radial);
}

let _egg: THREE.MeshPhysicalMaterial | null = null;
export function eggMaterial(): THREE.MeshPhysicalMaterial {
  if (_egg) return _egg;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, ior: 1.36, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.userData.mirror = true;
  return (_egg = patch(m, {
    key: 'egg',
    uniforms: { uCrumb: { value: tex }, uBowl: { value: linColor(214, 52, 30) } },
    extraSamplers: [tex],
    shared: 'varying vec4 vEgg; varying vec3 vEgg2; varying vec3 vObj;',
    vertexPars: 'attribute vec4 aEgg; attribute vec3 aEgg2;',
    vertex: 'vEgg = aEgg; vEgg2 = aEgg2; vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform vec3 uBowl; float eggRough; float eggAlpha;`,
    color: `{
      float tW = vEgg.x, film = vEgg.y, pool = vEgg.z, curd = vEgg.w;
      float soy = vEgg2.x, pepper = vEgg2.y, yolkT = vEgg2.z;
      vec4 n1 = crumbN(vObj, 9.0, 0.0), n2 = crumbN(vObj, 2.3, 0.2), n3 = crumbN(vObj.xzy, 8.3, 0.6);
      // the set white: milky, its opacity grows with thickness; faintly blue where thin
      vec3 white = mix(${lin(226, 232, 236)}, ${lin(247, 245, 238)}, smoothstep(0.5, 3.0, tW));
      white *= 0.97 + 0.05 * n1.a - 0.05 * curd * (n2.a - 0.5);
      float aW = 1.0 - exp(-tW / 1.25);
      // the yolk seen through its film of white
      vec3 yolk = mix(${lin(246, 158, 44)}, ${lin(232, 112, 22)}, smoothstep(0.3, 0.8, n1.a + (yolkT - 0.5)));
      float aF = 1.0 - exp(-film / 1.1);
      vec3 col = mix(yolk, mix(white, ${lin(252, 226, 204)}, 0.35), aF);
      float hasYolk = step(film, 50.0);
      col = mix(white, col, hasYolk);
      float alpha = mix(aW, 1.0, hasYolk);
      // the thin white: a clear pool, slightly cloudy; it only veils what is under it
      float aP = clamp(0.16 + 0.05 * pool, 0.0, 0.42) * smoothstep(0.0, 1.2, pool);
      col = mix(${lin(236, 236, 228)}, col, clamp(alpha / max(alpha + aP, 1e-3), 0.0, 1.0));
      alpha = max(alpha, aP);
      // light from the bowl coming up through thin white
      col = mix(col, col * mix(vec3(1.0), uBowl * 2.2, 0.5), (1.0 - hasYolk) * exp(-tW / 2.2) * 0.5);
      // soy sauce lying on top: absorbs blue first, then green, then red
      float c = soy * (0.7 + 0.6 * n2.a) * (0.85 + 0.3 * n1.a);
      vec3 T = exp(-c * vec3(1.1, 2.6, 6.0));
      // over opaque white the sauce tints it; over the clear pool it is a dark clear liquid and
      // what shows is the bowl through it
      float soyA = max(alpha, 1.0 - T.g * 0.92);
      vec3 scatter = ${lin(70, 30, 8)} * (0.25 + 0.75 * T.r);
      col = (col * T * alpha + scatter * (soyA - alpha)) / max(soyA, 1e-3);
      alpha = soyA;
      // white pepper: fine ground specks, pale grey-brown with a few dark ones
      float pth = 0.87 - 0.1 * clamp(pepper, 0.0, 1.0);
      float sp = smoothstep(pth, pth + 0.03, max(n3.b, n3.g)) * step(0.02, pepper);
      vec3 pc = mix(${lin(176, 160, 132)}, ${lin(62, 50, 40)}, step(0.72, n3.a));
      col = mix(col, pc, sp * 0.9);
      alpha = max(alpha, sp);
      eggRough = sp * 0.5 + curd * 0.06;
      eggAlpha = alpha;
      diffuseColor.rgb = col;
      diffuseColor.a = alpha;
    }`,
    rough: 'roughnessFactor = clamp(0.045 + eggRough, 0.0, 1.0);',
    wrap: { amount: '0.55', tint: 'vec3(1.0, 0.95, 0.9)' },
    // a wet surface still reflects where the body under it is clear: the highlight keeps its strength
    final: `{
      float sl = dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(0.3333));
      diffuseColor.a = clamp(eggAlpha + sl * 1.5 * smoothstep(0.05, 0.6, vEgg.x + vEgg.z), 0.0, 1.0);
    }`,
  }));
}

interface Yolk { x: number; z: number; r: number; h: number }

export interface Eggs {
  group: THREE.Group;
  tris: number;
  /** outer radius of the bowl (mm) and its height */
  radius: number;
  height: number;
}

/** The bowl of eggs standing on y = 0, centred on the origin. */
export function buildEggs(o: EggOpts = {}): Eggs {
  const seed = o.seed ?? 11, soyAmt = o.soy ?? 1, pepperAmt = o.pepper ?? 1, lod = o.lod ?? 0;
  const r = rng(seed);
  const group = new THREE.Group();
  const B = EGG_BOWL;
  const foot = B.wall + 1.6; // the bowl's inner bottom sits this far above the table
  let tris = 0;
  const bowlG = eggBowlGeometry(lod === 0 ? 160 : 48);
  const bowl = new THREE.Mesh(bowlG, glazeMaterial({ key: 'eggbowl:' + (o.bowl ?? [214, 52, 30]).join(), body: o.bowl ?? [222, 58, 32], melamine: true, wearR: 40, wear: 0.35 }));
  bowl.position.y = foot * MM;
  group.add(bowl);
  tris += triCount(bowlG);

  // ---- what lies in the bowl
  const yolks: Yolk[] = [
    { x: -17 + r() * 2, z: -15 + r() * 2, r: 16.5, h: 17 },
    { x: 15 + r() * 2, z: -11 + r() * 2, r: 17.5, h: 18 },
  ];
  const POOL = 8.5; // level of the thin white above the middle of the bowl
  const N = lod === 0 ? 300 : 90, R = B.R - 4;
  // soy sauce, poured generously: a film over one egg, thin dark runs that wander off it, and the
  // thin white round the eggs stained where it ran down
  const soyAt = (x: number, z: number, onPool: number, tw: number) => {
    const k = yolks[1];
    const d1 = Math.hypot(x - k.x, z - k.z) / (k.r + 12);
    const lowf = fbm2(x * 0.035 + 2, z * 0.035, 2, seed + 5);
    const film = smooth(1.05, 0.45, d1 + (lowf - 0.5) * 1.5) * smooth(0.3, 0.55, fbm2(x * 0.06 + 8, z * 0.06, 2, seed + 13) + 0.25 - 0.5 * d1) * (0.5 + 1.3 * fbm2(x * 0.2, z * 0.2, 3, seed + 6));
    const wx = x + 14 * (fbm2(x * 0.03, z * 0.03, 2, seed + 7) - 0.5), wz = z + 14 * (fbm2(x * 0.03 + 9, z * 0.03, 2, seed + 8) - 0.5);
    const line = (f: number, sd: number, w: number) => smooth(w, w * 0.25, Math.abs(fbm2(wx * f, wz * f, 2, sd) - 0.5));
    const runs = Math.max(line(0.045, seed + 9, 0.03), 0.8 * line(0.07, seed + 10, 0.022)) * smooth(52, 30, Math.hypot(x, z)) * smooth(0.25, 0.5, fbm2(x * 0.025 + 4, z * 0.025, 2, seed + 11));
    const stain = onPool * (0.5 + 1.3 * smooth(0.3, 0.65, fbm2(x * 0.04 + 6, z * 0.04, 3, seed + 12)));
    return soyAmt * Math.max(film, runs * 1.5, stain) * (tw > 0.05 || onPool > 0 ? 1 : 0);
  };
  const height = (x: number, z: number, out: number[]) => {
    const rr = Math.hypot(x, z), yb = bowlInner(rr);
    // yolks: flattened domes resting on the bowl
    let yy = -1, film = 99, yolkT = 0;
    for (const k of yolks) {
      const d = Math.hypot(x - k.x, z - k.z) / k.r;
      if (d < 1) {
        const dome = k.h * Math.pow(1 - Math.pow(d, 2.5), 0.55) + bowlInner(Math.hypot(k.x, k.z)) * 0.5;
        if (dome > yy) { yy = dome; yolkT = 1 - d; }
      }
    }
    // thick white: a soft mound that encloses each yolk, lobed where it slumped, thinning to nothing
    let tw = 0;
    for (let i = 0; i < yolks.length; i++) {
      const k = yolks[i];
      const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      const lobe = k.r + 4 + 9 * fbm2(Math.cos(a) * 1.1 + i * 5, Math.sin(a) * 1.1, 3, seed + 20 + i);
      const t = d / lobe;
      if (t < 1) tw = Math.max(tw, (k.h * 0.86 + 1.5 * fbm2(x * 0.08, z * 0.08, 2, seed + 30)) * Math.pow(1 - t * t, 0.72));
    }
    // curds: where the white set against the shell it lies in small soft lumps
    const curdZone = smooth(0.52, 0.7, fbm2(x * 0.045 + 9, z * 0.045, 2, seed + 40)) * smooth(0.5, 4, tw);
    const curd = curdZone * (fbm2(x * 0.55, z * 0.55, 2, seed + 41) - 0.35) * 1.6;
    let white = tw > 0 ? yb + tw + curd : -1;
    // over a yolk the white is only a film, thicker on the downhill side
    if (yy > 0) {
      const f = 0.5 + 2.6 * fbm2(x * 0.07 + 1, z * 0.07, 2, seed + 50);
      white = Math.max(white < yy ? yy + f * 0.6 : white, yy + f * 0.6);
      film = white - yy;
    }
    const pool = POOL > yb ? POOL - 0.5 * Math.exp(-(POOL - yb) * 1.5) + 0.35 * Math.exp(-(POOL - yb) / 0.6) : -1; // a meniscus up the bowl
    let top = Math.max(white, pool);
    // soften the join between pool and white
    if (white > 0 && pool > 0) { const k = 1.2, h = Math.max(0, k - Math.abs(white - pool)) / k; top += h * h * k * 0.25; }
    out[0] = top; out[1] = white > 0 ? Math.max(0, top - Math.max(yb, yy)) * (white >= pool - 0.4 ? 1 : 0.15) : 0;
    out[2] = film; out[3] = pool > 0 && pool >= white - 0.05 ? Math.max(0, pool - yb) : 0; out[4] = curdZone; out[5] = yolkT; out[6] = yb;
  };
  const o7 = [0, 0, 0, 0, 0, 0, 0];
  const vid = new Int32Array((N + 1) * (N + 1)).fill(-1);
  const pos: number[] = [], egg: number[] = [], egg2: number[] = [], idx: number[] = [];
  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const x = -R + (2 * R * i) / N, z = -R + (2 * R * j) / N;
      if (Math.hypot(x, z) > R) { H[j * (N + 1) + i] = -9; continue; }
      height(x, z, o7);
      H[j * (N + 1) + i] = o7[0] - o7[6] > 0.1 ? o7[0] : -9;
    }
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const h = H[j * (N + 1) + i];
      if (h < -8) continue;
      const x = -R + (2 * R * i) / N, z = -R + (2 * R * j) / N;
      height(x, z, o7);
      const g = (ii: number, jj: number) => { const v = H[Math.min(N, Math.max(0, jj)) * (N + 1) + Math.min(N, Math.max(0, ii))]; return v < -8 ? h : v; };
      const slope = Math.min(1, Math.hypot(g(i + 1, j) - g(i - 1, j), g(i, j + 1) - g(i, j - 1)) / ((4 * R) / N) * 0.8);
      vid[j * (N + 1) + i] = pos.length / 3;
      pos.push(x * MM, (o7[0] + 0.25) * MM, z * MM);
      egg.push(o7[1], o7[2], o7[3], o7[4]);
      const pep = pepperAmt * Math.exp(-((x - 4) ** 2 + (z + 2) ** 2) / (30 * 30)) * (0.5 + fbm2(x * 0.06, z * 0.06, 2, seed + 60));
      egg2.push(soyAt(x, z, o7[3] > 0 ? 1 : 0, o7[1]), pep, o7[5]);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = vid[j * (N + 1) + i], b = vid[j * (N + 1) + i + 1], c = vid[(j + 1) * (N + 1) + i], d = vid[(j + 1) * (N + 1) + i + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEgg', new THREE.Float32BufferAttribute(egg, 4));
  g.setAttribute('aEgg2', new THREE.Float32BufferAttribute(egg2, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = eggMaterial();
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.y = foot * MM;
  mesh.renderOrder = 3;
  mesh.userData.noShadow = true;
  group.add(mesh);
  tris += idx.length / 3;

  if (o.spoon !== false) {
    // a teaspoon left in the bowl: its bowl in the egg, the handle over the rim
    const sg = teaspoonGeometry();
    const sp = new THREE.Mesh(sg, steelMaterial());
    sp.rotation.order = 'YZX';
    // the bowl of the spoon lies in the egg at the right, the handle crosses the rim at the left
    // tip near the middle of the bowl, the shaft rising to rest on the rim at the front left
    sp.rotation.set(0, Math.PI + 0.5, 0.3);
    sp.position.set(17 * MM, (foot + 4.0) * MM, 15 * MM);
    group.add(sp);
    tris += triCount(sg);
  }
  return { group, tris, radius: B.R + B.wall, height: B.H + foot };
}

let _shell: THREE.MeshPhysicalMaterial | null = null;
/** Eggshell: matte, pored calcite outside (brown egg); the pale membrane inside. */
export function shellMaterial(): THREE.MeshPhysicalMaterial {
  if (_shell) return _shell;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.62, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.5 });
  return (_shell = patch(m, {
    key: 'shell',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL}`,
    color: `{
      float n = crumbN(vObj, 1.1, 0.0).b, m2 = crumbN(vObj, 17.0, 0.0).a;
      vec3 outer = ${lin(206, 150, 106)} * (0.92 + 0.14 * m2) * (1.0 - 0.1 * smoothstep(0.6, 0.72, n));
      vec3 inner = ${lin(240, 232, 218)} * (0.95 + 0.08 * m2);
      diffuseColor.rgb = gl_FrontFacing ? outer : inner;
    }`,
    wrap: { amount: '0.4', tint: 'vec3(1.0, 0.9, 0.8)' },
  }));
}

/** Half an eggshell, broken edge up, standing on y = 0. `which` 0 = the blunt end, 1 = the pointed end. */
export function halfShellGeometry(seed: number, which = 0): THREE.BufferGeometry {
  const NU = 72, NV = 30, a = 21.5, b = which ? 30 : 26; // semi-axes: an egg about 43 x 56 mm
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NV; j++)
    for (let i = 0; i <= NU; i++) {
      const th = (i / NU) * Math.PI * 2;
      // the break: a jagged line around the middle, with a few deep notches
      const edge = 0.54 + 0.1 * fbm2(Math.cos(th) * 2.2 + seed, Math.sin(th) * 2.2, 2, seed) + 0.08 * (fbm2(Math.cos(th) * 9, Math.sin(th) * 9, 2, seed + 1) - 0.5) + 0.12 * smooth(0.7, 0.9, fbm2(Math.cos(th) * 3, Math.sin(th) * 3, 1, seed + 2));
      const ph = (j / NV) * edge * Math.PI; // from the pole up to the break
      const rr = a * Math.sin(ph) * (1 + (which ? -0.06 : 0.04) * Math.cos(ph));
      pos.push(rr * Math.cos(th) * MM, (b - b * Math.cos(ph)) * MM, rr * Math.sin(th) * MM);
    }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const p = j * (NU + 1) + i, q = p + 1, s = p + NU + 1, t = s + 1;
      idx.push(p, s, q, q, s, t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
