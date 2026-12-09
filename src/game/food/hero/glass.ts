import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { steelMaterial, teaspoonGeometry } from './cutlery';
import { lin, linColor, patch } from './heroMaterial';
import { bubblesMesh, coffeeMaterial, liquidSurfaceGeometry, type KopiKind } from './kopi';
import { fbm2, rng } from './noise';
import { MM, lathe, smoothProfile, triCount } from './shapes';

// Kopi in the kopitiam glass mug: thick pressed glass, a heavy solid base, flat panels with arched
// tops round the lower half, a stout C handle. Sizes from the two mugs in
// Singaporean_breakfast_set_(kaya_toast,_eggs,_and_kopi).jpg (2026-10-05): about 100 mm high, 76 mm
// across the lip, 62 mm at the foot, the glass 3.5 mm thick, the base 13 mm.
//
// The mug is ONE opaque surface whose shader follows each view ray through the glass. The mug's
// shape is known as a formula (outer wall with its pressed panels, the cavity, the solid base), so
// the ray is bent at the surface, marched through the glass, reflected inside where it meets a
// face too steeply (the bright and dark bands of the base and the wall's edges), and then lands on
// one of: the coffee (absorbed and scattered along its path, so thin edges glow and the body is
// dark), tube ice in the coffee, the air above the coffee (the surface, ice tops, the straw or
// spoon, the far wall), the table under and behind the mug, or the room (the environment map).
// Nothing is drawn behind the glass first and no screen copy is needed, so it costs one draw in
// the real-time frame as well. Light reaching each of those things is taken from the lighting of
// the glass surface itself (a white surface there), so the mug follows the scene's lamps and shadows.

export interface KopiGlassOpts {
  kind?: KopiKind;
  iced?: boolean;
  seed?: number;
  lod?: number;
  /** a long spoon standing in the hot one / a straw in the iced one */
  stirrer?: boolean;
  /** albedo (linear) of what the mug stands on, seen through the base; default pale marble */
  table?: [number, number, number];
  /** leave out the wet ring and the caustic laid on the table (a host that draws its own) */
  noTableMarks?: boolean;
}

export const MUG = { H: 100, R: 38, footR: 30, wall: 3.5, base: 13, level: 86, panels: 12, panelTop: 60, panelBottom: 8 };
const outerR = (y: number) => MUG.footR + (MUG.R - MUG.footR) * Math.pow(Math.min(1, Math.max(0, y / MUG.H)), 0.92);
const innerR = (y: number) => outerR(y) - MUG.wall;

function mugOuterGeometry(radial: number): THREE.BufferGeometry {
  const prof: [number, number][] = [[0, 1.6], [MUG.footR - 9, 1.6], [MUG.footR - 5, 1.2], [MUG.footR - 2.5, 0], [MUG.footR - 1.2, 0], [MUG.footR, 1.4]];
  for (let i = 1; i <= 24; i++) { const y = 1.4 + ((MUG.H - 2.6) * i) / 24; prof.push([outerR(y), y]); }
  prof.push([MUG.R - 0.3, MUG.H - 0.5], [MUG.R - 1.75, MUG.H], [MUG.R - 3.2, MUG.H - 0.5]);
  for (let i = 0; i <= 20; i++) { const y = MUG.H - 1.2 - ((MUG.H - 1.2 - MUG.base) * i) / 20; prof.push([innerR(y), y]); }
  prof.push([innerR(MUG.base) - 3, MUG.base - 0.9], [14, MUG.base - 1.2], [0, MUG.base - 1.2]);
  const N = MUG.panels;
  return lathe(smoothProfile(prof, 3), radial, (a, r, y) => {
    // flat panels pressed into the outside, each ending in an arch
    if (r < outerR(y) - 0.5 || y < 2) return [0, 0];
    const local = ((a / (Math.PI * 2)) * N) % 1, u = local * 2 - 1; // -1..1 across a panel
    const top = MUG.panelTop - 9 * u * u * (1 + 0.3 * u * u); // the arch
    const band = Math.min(1, Math.max(0, (y - MUG.panelBottom) / 5)) * Math.min(1, Math.max(0, (top - y) / 5));
    const flat = r * (1 - Math.cos(Math.PI / N) / Math.cos((u * Math.PI) / N));
    return [-flat * band * 1.0 - 0.8 * band, 0];
  });
}

const HANDLE_PATH: [number, number][] = [[36, 80], [44, 84], [57, 82], [65, 72], [67, 56], [63, 40], [53, 30], [42, 27], [33.5, 27.5]];
function mugHandleGeometry(seg: number): THREE.BufferGeometry {
  const sm = smoothProfile(HANDLE_PATH, seg >= 16 ? 6 : 3), n = sm.length, SEG = seg;
  const pos: number[] = [], rod: number[] = [], tan: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = sm[i], q = sm[Math.min(n - 1, i + 1)], o = sm[Math.max(0, i - 1)];
    const tx = q[0] - o[0], ty = q[1] - o[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
    const t = i / (n - 1), flare = 1 + 0.45 * Math.pow(Math.abs(t * 2 - 1), 5);
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      pos.push((p[0] + nx * Math.cos(a) * 5.2 * flare) * MM, (p[1] + ny * Math.cos(a) * 5.2 * flare) * MM, Math.sin(a) * 6.4 * flare * MM);
      // the rod's centre line under this point (mm) and its radius, and the direction it runs in
      rod.push(p[0], p[1], 0, 5.8 * flare);
      tan.push(tx / tl, ty / tl, 0);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRod', new THREE.Float32BufferAttribute(rod, 4));
  g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- tube ice
// Machine-made tube ice: a short cylinder with a bore through it. R, bore and half length in mm.
export const ICE = { R: 10.5, bore: 3.6 };
interface IcePiece { c: THREE.Vector3; a: THREE.Vector3; hl: number }

function tubeIceGeometry(hl: number, seed: number, radial: number): THREE.BufferGeometry {
  const R = ICE.R, b = ICE.bore;
  // melted: the ends are rounded off and the bore opens into a funnel
  const prof: [number, number][] = [[b, -hl + 3.5], [b + 1.2, -hl + 1.2], [b + 3.4, -hl], [R - 2.6, -hl], [R - 0.6, -hl + 1.1], [R, -hl + 3.2], [R, hl - 3.2], [R - 0.6, hl - 1.1], [R - 2.6, hl], [b + 3.4, hl], [b + 1.2, hl - 1.2], [b, hl - 3.5], [b, -hl + 3.5]];
  const g = lathe(smoothProfile(prof, 3), radial, (a, r, y) => {
    const k = (fbm2(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4 + y * 0.12, 3, seed) - 0.5) * (r > b + 1 ? 1.5 : 0.4);
    return [k, (fbm2(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + seed, 2, seed + 4) - 0.5) * (Math.abs(y) > hl - 1.5 ? 1.2 : 0)];
  });
  return g;
}

const _iceMat = new Map<string, THREE.MeshPhysicalMaterial>();
/** Ice standing out of the coffee. aMug = position in the mug's frame (mm), aTube = (radius from the piece's axis, height along it). */
function iceMaterial(kind: KopiKind, level: number): THREE.MeshPhysicalMaterial {
  const key = kind + ':' + level;
  const had = _iceMat.get(key);
  if (had) return had;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.31, specularIntensity: 1 });
  m.userData.mirror = true;
  const out = patch(m, {
    key: 'tubeice:' + key,
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vMug; varying vec2 vTube;',
    vertexPars: 'attribute vec3 aMug; attribute vec2 aTube;',
    vertex: 'vMug = aMug; vTube = aTube;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} vec3 gLup = vec3(0.0); /* light on a white matt surface lying flat here: what the table gets */ float iceWet;`,
    color: `{
      // clear ice lying in coffee takes the coffee's colour from below: amber where light comes
      // through a thin part, brown where the piece is deep; a cloud of trapped air round the bore
      float above = vMug.y - ${level.toFixed(1)};
      float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      vec3 cof = ${COFFEE[kind].top};
      vec3 amber = ${kind === 'kopi-o' ? lin(150, 92, 40) : lin(150, 96, 44)};
      vec3 clear = ${lin(176, 140, 96)};
      float soak = exp(-max(above, 0.0) / 5.0);
      vec3 col = mix(clear, amber, 0.35 + 0.6 * soak);
      // it is clear: face on you look through it into the coffee, edge on it lights up
      col = mix(cof * 1.5, col, 0.25 + 0.75 * pow(1.0 - facing, 1.5));
      float cloud = smoothstep(0.42, 0.7, crumbN(vMug, 11.0, 0.3).a) * smoothstep(${(ICE.R).toFixed(1)}, ${(ICE.bore + 1).toFixed(1)}, vTube.x);
      col = mix(col, vec3(0.86, 0.84, 0.8), 0.3 * cloud);
      col *= 0.85;
      // coffee standing in the bore and washing over the low parts
      float pool = smoothstep(${(ICE.bore + 1.4).toFixed(1)}, ${(ICE.bore + 0.2).toFixed(1)}, vTube.x) * (1.0 - smoothstep(0.5, 2.5, above));
      float wash = 1.0 - smoothstep(-0.5, 1.0 + 1.2 * crumbN(vMug, 7.0, 0.6).a, above);
      iceWet = max(pool, wash);
      diffuseColor.rgb = mix(col, cof, iceWet);
    }`,
    rough: 'roughnessFactor = mix(0.07, 0.03, iceWet);',
    wrap: { amount: '0.9', tint: 'vec3(1.0, 0.82, 0.6)' },
  });
  _iceMat.set(key, out);
  return out;
}

// ---------------------------------------------------------------- the coffee, as numbers shared by every view of it
// sig: extinction per mm (how fast a ray through it is lost); alb: the colour it scatters back;
// top: the colour of its surface seen from above (linear).
const COFFEE: Record<KopiKind, { sig: string; alb: string; top: string }> = {
  kopi: { sig: 'vec3(0.20, 0.34, 0.60)', alb: lin(70, 40, 22), top: lin(80, 46, 25) },
  'kopi-c': { sig: 'vec3(0.10, 0.17, 0.32)', alb: lin(132, 88, 54), top: lin(140, 96, 60) },
  'kopi-o': { sig: 'vec3(0.045, 0.12, 0.30)', alb: lin(30, 12, 5), top: lin(16, 7, 4) },
};

// ---------------------------------------------------------------- the mug's shape as formulas (mm, the mug's frame)
const f1 = (v: number) => v.toFixed(3);
const MUG_GLSL = /* glsl */ `
const float G_PI = 3.14159265;
float gOuterR(float y) { return ${f1(MUG.footR)} + ${f1(MUG.R - MUG.footR)} * pow(clamp(y / ${f1(MUG.H)}, 0.0, 1.0), 0.92); }
// > 0 outside the mug's outer surface (pressed panels included)
float gSdOuter(vec3 p) {
  float r = length(p.xz), ro = gOuterR(p.y);
  float u = fract(atan(p.z, p.x) / (2.0 * G_PI) * ${f1(MUG.panels)}) * 2.0 - 1.0;
  float top = ${f1(MUG.panelTop)} - 9.0 * u * u * (1.0 + 0.3 * u * u);
  float band = clamp((p.y - ${f1(MUG.panelBottom)}) / 5.0, 0.0, 1.0) * clamp((top - p.y) / 5.0, 0.0, 1.0);
  ro -= band * (ro * (1.0 - cos(G_PI / ${f1(MUG.panels)}) / cos(u * G_PI / ${f1(MUG.panels)})) + 0.8);
  // the foot: a rounded heel and the hollow under the base
  float heel = 1.4 - clamp(p.y, 0.0, 1.4);
  ro -= heel * heel * 0.6;
  float under = p.y < 1.6 && r < ${f1(MUG.footR - 4)} ? 1.6 - p.y : -p.y;
  return max(r - ro, max(p.y - ${f1(MUG.H)}, under));
}
// < 0 inside the cavity that holds the coffee
float gSdCav(vec3 p) {
  float ri = gOuterR(p.y) - ${f1(MUG.wall)};
  // the floor of the cavity is dished and runs into the wall in a curve
  float r = length(p.xz);
  float fl = ${f1(MUG.base)} - 1.0 + 3.0 * smoothstep(ri - 7.0, ri, r);
  return max(r - ri, fl - p.y);
}
float gSdGlass(vec3 p) { return max(gSdOuter(p), -gSdCav(p)); }
vec3 gOuterN(vec3 p) {
  const vec2 e = vec2(0.12, 0.0);
  float s = gSdOuter(p);
  return normalize(vec3(gSdOuter(p + e.xyy) - s, gSdOuter(p + e.yxy) - s, gSdOuter(p + e.yyx) - s));
}
float gMarchGlass(vec3 o, vec3 d, int steps) {
  float t = 0.3;
  for (int i = 0; i < 28; i++) {
    if (i >= steps) break;
    float s = gSdGlass(o + d * t);
    // the mesh's skin and the formula differ by a little: do not give up on the first step
    if (i == 0 && s > -0.03) { t += 0.9; continue; }
    if (s > -0.03) break;
    t += max(-s, 0.25) * 0.85;
  }
  return t;
}
`;

/** Everything that depends on what is in the mug: one string of GLSL per (kind, iced, lod). */
function traceGlsl(kind: KopiKind, iced: boolean, level: number, lod: number): string {
  const C = COFFEE[kind];
  const S1 = lod === 0 ? 24 : 12, S2 = lod === 0 ? 16 : 8;
  return /* glsl */ `
uniform vec4 uIceC[6]; uniform vec4 uIceA[6]; uniform vec4 uStirA; uniform vec4 uStirB; uniform vec3 uStirCol; uniform vec3 uTable;
uniform mat3 uObjToWorld;
vec3 gLw;        // radiance of a white matt surface where the glass is (the scene's light on the mug)
vec3 gEnv(vec3 d, float rough) {
  #ifdef ENVMAP_TYPE_CUBE_UV
    return textureCubeUV(envMap, envMapRotation * (uObjToWorld * d), rough).rgb * envMapIntensity;
  #else
    return gLw * 1.4;
  #endif
}
// what a ray that has left the mug sees: the table it stands on, or the room
vec3 gWorld(vec3 p, vec3 d) {
  if (d.y < -0.02) {
    vec3 q = p + d * (p.y / -d.y);
    float rr = length(q.xz);
    // the table is darker in under the foot and close round it
    float open = 0.62 + 0.38 * smoothstep(${f1(MUG.footR - 6)}, ${f1(MUG.footR + 30)}, rr);
    vec3 t = uTable * max(gLup, gLw * 0.6) * open * (0.9 + 0.2 * crumbN(q, 60.0, 0.2).a);
    // far from the mug the table runs up into the room
    return mix(t, gEnv(d, 0.3), smoothstep(250.0, 900.0, rr));
  }
  return gEnv(d, 0.0);
}
float gTube(vec3 p, vec4 c, vec4 a) {
  vec3 q = p - c.xyz;
  float h = dot(q, a.xyz), rad = length(q - a.xyz * h);
  return max(abs(rad - ${f1((ICE.R + ICE.bore) / 2)}) - ${f1((ICE.R - ICE.bore) / 2)}, abs(h) - a.w) - 0.3;
}
float gIce(vec3 p) {
  float d = 1e3;
  ${iced ? 'for (int i = 0; i < 6; i++) d = min(d, gTube(p, uIceC[i], uIceA[i]));' : ''}
  return d;
}
// a ray entering the coffee at o (on the cavity wall or floor): what comes back along it
vec3 gCoffee(vec3 o, vec3 d) {
  const float LEVEL = ${f1(level)};
  vec3 sig = ${C.sig};
  float ri = gOuterR(o.y) - ${f1(MUG.wall)};
  // length of the path to the far side of the liquid
  float dd = max(dot(d.xz, d.xz), 1e-4);
  float tc = max(0.0, -2.0 * dot(o.xz, d.xz) / dd);
  float tt = d.y > 1e-3 ? (LEVEL - o.y) / d.y : 1e3;
  float tb = d.y < -1e-3 ? (${f1(MUG.base)} - o.y) / d.y : 1e3;
  float t = max(0.2, min(tc, min(tt, tb)));
  // ice in the way: paler shapes, clearer the closer they press to the glass
  float ti = -1.0;
  ${iced ? `{
    float s = 0.0;
    for (int i = 0; i < ${lod === 0 ? 10 : 6}; i++) {
      float k = gIce(o + d * s);
      if (k < 0.15) { ti = s; break; }
      s += k;
      if (s > min(t, 26.0)) break;
    }
  }` : ''}
  float path = ti >= 0.0 ? ti : t;
  vec3 T = exp(-sig * path);
  // light inside the coffee: from the glass beside it, and down through its surface
  float depth = LEVEL - (o.y + d.y * min(path, 6.0) * 0.5);
  float fromTop = exp(-max(depth, 0.0) / 15.0);
  vec3 lit = gLw * (0.8 + 1.0 * fromTop);
  // slow clouds where the milk has not finished mixing
  float cl = crumbN(o * vec3(1.0, 0.4, 1.0), 53.0, 0.2).a;
  vec3 alb = ${C.alb} * (0.86 + 0.3 * smoothstep(0.3, 0.75, cl));
  vec3 col = alb * lit * (1.0 - T);
  // what lies beyond
  vec3 beyond;
  if (ti >= 0.0) {
    vec3 q = o + d * ti;
    float core = crumbN(q, 9.0, 0.37).a;
    beyond = mix(${lin(150, 120, 92)}, ${lin(196, 176, 150)}, core) * lit * 0.42;
  } else if (t == tt) beyond = gEnv(vec3(d.x, abs(d.y), d.z), 0.25) * 0.8;     // out through the surface: the room above
  else if (t == tb) beyond = uTable * gLup * 0.4;                              // down into the base
  else beyond = gWorld(o + d * t, d) * 0.85;                                   // out through the far wall
  col += T * beyond;
  // just under the surface: a pale line of froth against the glass, then a band where the
  // meniscus and whatever floats throw their shadow
  float below = LEVEL - o.y;
  float froth = (1.0 - smoothstep(0.1, 0.7 + 0.9 * crumbN(o, 6.0, 0.1).a, below)) * step(0.0, below);
  float band = smoothstep(1.2, 3.0, below) * (1.0 - smoothstep(4.0, ${iced ? '13.0' : '9.0'}, below));
  col *= 1.0 - ${iced ? '0.34' : '0.22'} * band;
  col = mix(col, ${kind === 'kopi-o' ? lin(150, 110, 70) : lin(204, 164, 122)} * gLw * 1.1, froth * ${iced ? '0.3' : '0.4'});
  return col;
}
// a ray crossing the air above the coffee, from o on the inner wall
vec3 gAir(vec3 o, vec3 d) {
  const float LEVEL = ${f1(level)};
  float ri = gOuterR(${f1((level + MUG.H) / 2)}) - ${f1(MUG.wall)};
  float a = max(dot(d.xz, d.xz), 1e-4), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - ri * ri;
  float tw = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
  float tl = d.y < -1e-3 ? (LEVEL - o.y) / d.y : 1e3;
  float tu = d.y > 1e-3 ? (${f1(MUG.H)} - o.y) / d.y : 1e3;
  float t = min(tw, min(tl, tu));
  // the straw or the spoon: a rod from uStirA to uStirB
  if (uStirA.w > 0.0) {
    vec3 ba = uStirB.xyz - uStirA.xyz, oa = o - uStirA.xyz;
    float baba = dot(ba, ba), bard = dot(ba, d), baoa = dot(ba, oa), rdoa = dot(d, oa), oaoa = dot(oa, oa);
    float qa = baba - bard * bard, qb = baba * rdoa - baoa * bard, qc = baba * oaoa - baoa * baoa - uStirA.w * uStirA.w * baba;
    float h = qb * qb - qa * qc;
    if (h > 0.0) {
      float ts = (-qb - sqrt(h)) / qa, y = baoa + ts * bard;
      if (ts > 0.0 && ts < t && y > 0.0 && y < baba) {
        vec3 n = normalize(oa + d * ts - ba * y / baba);
        float f = abs(dot(n, d));
        // a clear straw shows its edges; a steel handle mirrors the room
        return uStirB.w > 0.5 ? uStirCol * gEnv(reflect(d, n), 0.25) : mix(gEnv(d, 0.3) * 0.75 + uStirCol * gLw * 0.25, uStirCol * gLw * 0.9, 1.0 - f);
      }
    }
  }
  ${iced ? `{
    float s = 0.0;
    for (int i = 0; i < ${lod === 0 ? 12 : 6}; i++) {
      vec3 q = o + d * s;
      float k = max(gIce(q), LEVEL - 0.5 - q.y);
      if (k < 0.15) {
        const vec2 e = vec2(0.3, 0.0);
        vec3 n = normalize(vec3(gIce(q + e.xyy), gIce(q + e.yxy), gIce(q + e.yyx)) - gIce(q));
        float soak = exp(-max(q.y - LEVEL, 0.0) / 5.0);
        vec3 ic = mix(${lin(176, 140, 96)}, ${kind === 'kopi-o' ? lin(150, 92, 40) : lin(150, 96, 44)}, 0.35 + 0.6 * soak) * gLw;
        float fc = abs(dot(n, d));
        // clear: face on, the coffee behind it; edge on, it lights up
        ic = mix(${C.top} * gLw * 1.5, ic * 0.85, 0.25 + 0.75 * pow(1.0 - fc, 1.5));
        float fr = 0.03 + 0.97 * pow(1.0 - fc, 5.0);
        return ic * (1.0 - fr) + gEnv(reflect(d, n), 0.03) * fr;
      }
      s += k;
      if (s > t) break;
    }
  }` : ''}
  if (t == tu) return gEnv(d, 0.0);
  if (t == tl) {
    // the coffee's surface, seen from the side: its own colour and the room mirrored in it
    float f = 0.02 + 0.98 * pow(1.0 - abs(d.y), 5.0);
    return ${C.top} * gLw * 1.3 * (1.0 - f) + gEnv(vec3(d.x, -d.y, d.z), 0.0) * f;
  }
  // the far wall: into the glass, out of its outer face
  vec3 p = o + d * tw;
  vec3 n = vec3(p.x, 0.0, p.z) / max(length(p.xz), 1e-3);
  vec3 dg = refract(d, -n, 1.0 / 1.5);
  vec3 p2 = p + dg * (${f1(MUG.wall)} / max(dot(dg, n), 0.2));
  vec3 n2 = gOuterN(p2);
  vec3 dout = refract(dg, -n2, 1.5);
  if (dot(dout, dout) < 0.5) dout = reflect(dg, n2);
  return gWorld(p2, dout) * vec3(0.78, 0.81, 0.8);
}
// a ray that has reached the cavity at p, travelling d inside the glass
vec3 gCavity(vec3 p, vec3 d) {
  float r = max(length(p.xz), 1e-3);
  float ri = gOuterR(p.y) - ${f1(MUG.wall)};
  // normal of the cavity's skin, pointing into the cavity
  vec3 n = (p.y - ${f1(MUG.base)} + 1.0) < (ri - r) + 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(-p.x / r, 0.06, -p.z / r);
  n = normalize(n);
  if (dot(d, n) < 0.0) n = -n;
  // the meniscus climbs the glass a little
  if (p.y < ${f1(level)} + 0.7) {
    vec3 dl = refract(d, -n, 1.5 / 1.34);
    if (dot(dl, dl) < 0.5) dl = d;
    return gCoffee(p, dl);
  }
  vec3 da = refract(d, -n, 1.5);
  if (dot(da, da) < 0.5) return gWorld(p, reflect(d, n));
  return gAir(p, da);
}
// the whole path: from a point on the mug's skin with the view ray v and the skin's normal n (all in the mug's frame, mm)
vec3 gTrace(vec3 o, vec3 v, vec3 n) {
  vec3 d = refract(v, n, 1.0 / 1.5);
  vec3 p = o;
  vec3 tint = vec3(1.0);
  for (int bounce = 0; bounce < 3; bounce++) {
    float t = gMarchGlass(p, d, bounce == 0 ? ${S1} : ${S2});
    p += d * t;
    tint *= exp(-t * vec3(0.005, 0.0015, 0.003));       // soda glass: faintly green through the thick parts
    if (-gSdCav(p) >= gSdOuter(p)) return tint * gCavity(p, d);
    vec3 no = gOuterN(p);
    vec3 dout = refract(d, -no, 1.5);
    if (dot(dout, dout) > 0.5) {
      float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(dout, no), 0.0, 1.0), 5.0);
      return tint * (1.0 - f) * gWorld(p, dout);
    }
    d = reflect(d, no);      // held inside the glass: the bright bands of the base and the edges
  }
  return tint * gWorld(p, d);
}
`;
}

interface MugInside { ice: IcePiece[]; stirA: THREE.Vector4; stirB: THREE.Vector4; stirCol: THREE.Color; table: THREE.Color }

function insideUniforms(inside: MugInside) {
  const far = new THREE.Vector4(0, -999, 0, 1);
  return {
    uIceC: { value: Array.from({ length: 6 }, (_, i) => (inside.ice[i] ? new THREE.Vector4(inside.ice[i].c.x, inside.ice[i].c.y, inside.ice[i].c.z, 1) : far)) },
    uIceA: { value: Array.from({ length: 6 }, (_, i) => (inside.ice[i] ? new THREE.Vector4(inside.ice[i].a.x, inside.ice[i].a.y, inside.ice[i].a.z, inside.ice[i].hl) : new THREE.Vector4(0, 1, 0, 1))) },
    uStirA: { value: inside.stirA }, uStirB: { value: inside.stirB }, uStirCol: { value: inside.stirCol },
    uTable: { value: inside.table },
    uObjToWorld: { value: new THREE.Matrix3() },
  };
}

/** The mug's body: `sweat` beads and fogs the outside below the liquid's level (iced). One per mug (it carries what is inside). */
function mugMaterial(kind: KopiKind, iced: boolean, level: number, lod: number, inside: MugInside): THREE.MeshPhysicalMaterial {
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0, ior: 1.5, specularIntensity: 1 });
  m.userData.mirror = true;
  const uniforms = { uCrumb: { value: tex }, ...insideUniforms(inside) };
  const out = patch(m, {
    key: `mug:${kind}:${iced}:${level}:${lod}`,
    selfLit: true,
    uniforms,
    extraSamplers: [tex],
    shared: 'varying vec3 vObj; varying vec3 vObjN; varying vec3 vObjCam;',
    vertex: 'vObj = position * 1000.0; vObjN = normal; vObjCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} vec3 gLup = vec3(0.0); /* light on a white matt surface lying flat here: what the table gets */ uniform mat3 normalMatrix; float gFog; vec3 gDropN; float gBead; vec3 gWave;
      float gDrops(vec3 p) {
        // beads of every size: the cores of the bubble field at three scales, the big ones few
        float a = crumbN(p, 34.0, 0.1).r, b = crumbN(p, 15.0, 0.5).g, c = crumbN(p, 7.0, 0.8).b;
        float big = smoothstep(0.86, 0.95, a) * step(0.55, crumbN(p, 70.0, 0.3).a);
        return max(big * 1.2, max(smoothstep(0.84, 0.94, b) * 0.7, smoothstep(0.88, 0.96, c) * 0.4));
      }`,
    fragLate: `${MUG_GLSL}
      ${traceGlsl(kind, iced, level, lod)}`,
    color: `{
      // pressed glass is never optically flat: slow vertical ripples left by the mould
      float wa = atan(vObj.z, vObj.x);
      float w1 = crumbN(vec3(cos(wa) * 30.0, vObj.y * 0.12, sin(wa) * 30.0), 17.0, 0.2).a - 0.5;
      float w2 = crumbN(vec3(cos(wa) * 30.0, vObj.y * 0.3, sin(wa) * 30.0), 7.0, 0.7).a - 0.5;
      vec3 tang = normalize(vec3(-vObj.z, 0.0, vObj.x) + 1e-4);
      gWave = tang * (w1 * 0.22 + w2 * 0.08) * step(2.0, vObj.y) * step(vObj.y, 98.0);
    }` + (iced ? `{
      float outward = step(0.3, dot(normalize(vObjN.xz), normalize(vObj.xz)));
      float lv = ${level.toFixed(1)};
      // the glass sweats where the cold coffee is behind it: most just under the level, thinning to the base
      float below = (1.0 - smoothstep(lv - 5.0, lv + 1.5, vObj.y)) * smoothstep(9.0, 20.0, vObj.y) * outward;
      below *= 0.55 + 0.45 * smoothstep(0.25, 0.6, crumbN(vObj, 90.0, 0.6).a);
      // runs: a heavy drop has slid down and wiped a clear track, wandering, ending in the drop itself
      float ang = atan(vObj.z, vObj.x);
      float lane = ang * 7.0 + (crumbN(vec3(0.0, vObj.y, ang * 20.0), 30.0, 0.3).a - 0.5) * 1.1;
      float id = floor(lane), u = fract(lane) - 0.5;
      float rnd = fract(sin(id * 91.7) * 4375.5), rnd2 = fract(sin(id * 37.1) * 9431.3);
      float y0 = lv - 6.0 - rnd * 26.0, y1 = y0 - 14.0 - rnd2 * 30.0;
      float on = step(0.7, rnd2);
      float trackW = 0.07 + 0.05 * rnd;
      float track = on * (1.0 - smoothstep(trackW, trackW + 0.035, abs(u))) * step(y1, vObj.y) * step(vObj.y, y0);
      float head = on * (1.0 - smoothstep(0.0, 1.0, length(vec2(u * 20.0, (vObj.y - y1) * 0.55))));
      float h0 = max(gDrops(vObj) * (1.0 - track), head * 1.4);
      const float E = 0.25;
      gDropN = vec3(gDrops(vObj + vec3(E, 0., 0.)), gDrops(vObj + vec3(0., E, 0.)), gDrops(vObj + vec3(0., 0., E))) - gDrops(vObj);
      gDropN *= below * (1.0 - track) / E;
      track *= 0.45;
      gBead = smoothstep(0.05, 0.4, h0) * below;
      gFog = below * (1.0 - track) * (1.0 - smoothstep(0.02, 0.25, h0)) * (0.55 + 0.45 * crumbN(vObj, 3.0, 0.4).a);
    }` : 'gFog = 0.0; gDropN = vec3(0.0); gBead = 0.0;'),
    rough: 'roughnessFactor = clamp(roughnessFactor + gFog * 0.3, 0.0, 1.0);',
    normal: `{ vec3 g = normalMatrix * (gDropN * 1.8 - gWave); g -= dot(g, normal) * normal; normal = normalize(normal - g); }`,
    wrap: { amount: '0.85', tint: 'vec3(1.0)', extra: 'gLup += directLight.color * max(dot(normalize(viewMatrix[1].xyz), directLight.direction), 0.0) * RECIPROCAL_PI;' },
    lit: `{
      gLw = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      gLup += reflectedLight.indirectDiffuse;
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
        gLup += (getIBLIrradiance(normalize(viewMatrix[1].xyz)) - getIBLIrradiance(normal)) * RECIPROCAL_PI * uIblDiffuse;
        gLup = max(gLup, vec3(0.0));
      #endif
      vec3 V = normalize(vObj - vObjCam);
      vec3 N0 = vObjN;
      ${lod > 0 ? `{
        // a coarse mesh cannot carry the panels' edges: take the skin's direction from the formula
        float so = gSdOuter(vObj);
        if (abs(so) < 1.6 && vObj.y > 3.0 && vObj.y < 97.0 && dot(vObjN.xz, vObj.xz) > 0.0) N0 = gOuterN(vObj);
      }` : ''}
      vec3 N = normalize(N0 - gDropN * 1.2 + gWave);
      if (dot(N, V) > -0.02) N = normalize(N - V * (dot(N, V) + 0.02));
      float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
      vec3 col = gTrace(vObj, V, N);
      // the table mirrored in the wall (the room's own map knows nothing of the table)
      vec3 Rm = reflect(V, N);
      vec3 mirrored = Rm.y < -0.02 ? gWorld(vObj, Rm) - gEnv(Rm, 0.0) : vec3(0.0);
      // what stands round the mug (plates, people, the bright doorway) is unknown here: uneven light and dark by direction
      vec3 Rw = uObjToWorld * Rm;
      float az = atan(Rw.z, Rw.x);
      float clutter = crumbN(vec3(cos(az) * 20.0, Rw.y * 6.0, sin(az) * 20.0), 15.0, 0.4).a;
      mirrored *= 0.35 + 1.7 * smoothstep(0.3, 0.75, clutter);
      // condensation: a fine fog scatters the light of the room, each bead is a small bright lens
      col = mix(col, vec3(0.74, 0.76, 0.76) * gLw, gFog * 0.11);
      col += gBead * gLw * 0.05;
      reflectedLight.directDiffuse = col * (1.0 - F) + max(mirrored, vec3(0.0)) * F;
      reflectedLight.indirectDiffuse = vec3(0.0);
    }`,
  });
  // the environment is given in world directions: keep the mug's turn up to date
  out.onBeforeRender = function (_r, _s, _c, _g, obj) { uniforms.uObjToWorld.value.setFromMatrix4(obj.matrixWorld); };
  return out;
}

/** The handle: a clear rod. Each view ray crosses it as it would a glass cylinder, then sees the mug behind, the table or the room. */
function handleMaterial(kind: KopiKind, iced: boolean, level: number, lod: number, inside: MugInside): THREE.MeshPhysicalMaterial {
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0, ior: 1.5, specularIntensity: 1 });
  m.userData.mirror = true;
  const uniforms = { uCrumb: { value: tex }, ...insideUniforms(inside) };
  const out = patch(m, {
    key: `mughandle:${kind}:${iced}:${level}:${lod}`,
    selfLit: true,
    uniforms,
    extraSamplers: [tex],
    shared: 'varying vec3 vObj; varying vec3 vObjN; varying vec3 vObjCam; varying vec4 vRod; varying vec3 vTan;',
    vertexPars: 'attribute vec4 aRod; attribute vec3 aTan;',
    vertex: 'vObj = position * 1000.0; vObjN = normal; vRod = aRod; vTan = aTan; vObjCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} vec3 gLup = vec3(0.0); /* light on a white matt surface lying flat here: what the table gets */`,
    fragLate: `${MUG_GLSL}
      ${traceGlsl(kind, iced, level, lod)}
      // beyond the handle: the mug itself if it is in the way
      vec3 gBeyond(vec3 p, vec3 d) {
        float t = 0.5;
        for (int i = 0; i < ${lod === 0 ? 14 : 8}; i++) {
          float s = gSdOuter(p + d * t);
          if (s < 0.1) {
            vec3 q = p + d * t;
            vec3 n = gOuterN(q);
            if (dot(n, d) > 0.0) n = -n;
            float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 5.0);
            return gTrace(q, d, n) * (1.0 - f) + gEnv(reflect(d, n), 0.0) * f;
          }
          t += max(s, 0.4);
          if (t > 90.0) break;
        }
        return gWorld(p, d);
      }`,
    wrap: { amount: '0.85', tint: 'vec3(1.0)', extra: 'gLup += directLight.color * max(dot(normalize(viewMatrix[1].xyz), directLight.direction), 0.0) * RECIPROCAL_PI;' },
    lit: `{
      gLw = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      gLup += reflectedLight.indirectDiffuse;
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
        gLup += (getIBLIrradiance(normalize(viewMatrix[1].xyz)) - getIBLIrradiance(normal)) * RECIPROCAL_PI * uIblDiffuse;
        gLup = max(gLup, vec3(0.0));
      #endif
      vec3 V = normalize(vObj - vObjCam);
      vec3 N = normalize(vObjN);
      if (dot(N, V) > -0.02) N = normalize(N - V * (dot(N, V) + 0.02));
      float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
      vec3 d = refract(V, N, 1.0 / 1.5);
      vec3 tn = normalize(vTan);
      vec3 p = vObj;
      vec3 tint = vec3(1.0);
      vec3 col = vec3(0.0);
      bool done = false;
      for (int k = 0; k < 3; k++) {
        // across the rod: the chord of a circle in the plane square to the rod
        vec3 o = p - vRod.xyz; o -= tn * dot(o, tn);
        vec3 dp = d - tn * dot(d, tn);
        float t = max(0.4, -2.0 * dot(o, dp) / max(dot(dp, dp), 1e-4));
        t = min(t, 40.0);
        p += d * t;
        tint *= exp(-t * vec3(0.005, 0.0015, 0.003));
        vec3 n2 = p - vRod.xyz; n2 = normalize(n2 - tn * dot(n2, tn));
        vec3 dout = refract(d, -n2, 1.5);
        if (dot(dout, dout) > 0.5) { col = gBeyond(p, dout); done = true; break; }
        d = reflect(d, n2);
      }
      if (!done) col = gWorld(p, d);
      // towards its edges a rod shows the dark of the room turned round inside it
      float e = 1.0 - clamp(dot(-V, N), 0.0, 1.0);
      col *= 1.0 - 0.5 * smoothstep(0.28, 0.6, e) * (1.0 - 0.8 * smoothstep(0.82, 0.96, e));
      reflectedLight.directDiffuse = tint * col * (1.0 - F);
      reflectedLight.indirectDiffuse = vec3(0.0);
    }`,
  });
  out.onBeforeRender = function (_r, _s, _c, _g, obj) { uniforms.uObjToWorld.value.setFromMatrix4(obj.matrixWorld); };
  return out;
}

// ---------------------------------------------------------------- on the table round the mug
let _shadowOnly: THREE.MeshBasicMaterial | null = null;
/** Drawn in no colour: it only stops light (the coffee's shadow). */
function shadowOnlyMaterial(): THREE.MeshBasicMaterial {
  return (_shadowOnly ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
}

let _shade: THREE.MeshBasicMaterial | null = null;
/** Multiplies what is under it by its vertex colour: soft shade laid on the table. */
function shadeMaterial(): THREE.MeshBasicMaterial {
  return (_shade ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
}

let _caustic: THREE.MeshPhysicalMaterial | null = null;
/**
 * Light gathered by the thick foot and the panels and thrown on the table round the mug: bright
 * spokes and a bright rim just outside the foot. Added to the table (it takes the scene's light
 * but no shadow, since it lies inside the mug's own).
 */
function causticMaterial(): THREE.MeshPhysicalMaterial {
  if (_caustic) return _caustic;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 1, metalness: 0, specularIntensity: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return (_caustic = patch(m, {
    key: 'mugcaustic',
    selfLit: true,
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} vec3 gLup = vec3(0.0); /* light on a white matt surface lying flat here: what the table gets */`,
    color: `{
      float r = length(vObj.xz), a = atan(vObj.z, vObj.x);
      float rim = exp(-pow((r - ${f1(MUG.footR + 2.5)}) / 2.2, 2.0));
      // one spoke per panel, wandering and of uneven strength
      float w = crumbN(vec3(cos(a) * 3.0, sin(a) * 3.0, 1.0), 4.0, 0.2).a;
      float sp = pow(0.5 + 0.5 * cos(a * ${f1(MUG.panels)} + (w - 0.5) * 5.0), 4.0) * smoothstep(0.35, 0.8, w) * 1.6;
      float reach = smoothstep(${f1(MUG.footR - 1)}, ${f1(MUG.footR + 3)}, r) * exp(-(r - ${f1(MUG.footR)}) / (10.0 + 22.0 * w));
      float k = (rim * (0.35 + 0.65 * w) + sp * reach * 0.8) * (1.0 - smoothstep(${f1(MUG.footR + 22)}, ${f1(MUG.footR + 44)}, r));
      diffuseColor.rgb = vec3(0.11, 0.105, 0.095) * k;
      diffuseColor.a = 1.0;
    }`,
  }));
}

let _water: THREE.MeshPhysicalMaterial | null = null;
/** Water that has run off a sweating mug: a clear film with a raised edge; it wets (darkens) the stone a little. */
function waterMaterial(): THREE.MeshPhysicalMaterial {
  if (_water) return _water;
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(70, 66, 58), roughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, ior: 1.33, specularIntensity: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.userData.mirror = true;
  return (_water = patch(m, {
    key: 'mugwater',
    selfLit: true,
    shared: 'varying float vEdge;',
    vertexPars: 'attribute float aEdge;',
    vertex: 'vEdge = aEdge;',
    // the film is seen by what it mirrors: keep the highlight when the body is clear
    final: `{ float sl = dot(totalSpecular, vec3(0.3333)); diffuseColor.a = clamp(0.2 + 0.2 * vEdge + sl * 1.6, 0.0, 1.0); }`,
  }));
}

/** A pool of water round the foot: an uneven ring with a few lobes run out of it, its edge a meniscus. Lies on y = 0. */
function waterRingGeometry(seed: number, seg: number): THREE.BufferGeometry {
  const pos: number[] = [], edge: number[] = [], idx: number[] = [];
  const RINGS = 7;
  for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const n = fbm2(ca * 1.6 + seed, sa * 1.6, 2, seed), n2 = fbm2(ca * 1.9 + 3, sa * 1.9 + seed, 1, seed + 7);
    // mostly a narrow margin; here and there a tongue that has run out along the table
    const out = MUG.footR + 4 + 8 * n + 22 * Math.pow(Math.max(0, n2 - 0.45) / 0.55, 1.3);
    const inn = MUG.footR - 3.5;
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS, r = inn + (out - inn) * t;
      // a film 0.5 mm deep with a rounded edge
      const h = 0.55 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 6))) * (i === 0 ? 0.2 : 1);
      pos.push(ca * r * MM, (h + 0.03) * MM, sa * r * MM);
      edge.push(Math.pow(t, 4));
    }
  }
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < RINGS; i++) { const a = j * (RINGS + 1) + i, b = a + 1, c = a + RINGS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface KopiGlass {
  group: THREE.Group;
  tris: number;
  steamAt: THREE.Vector3;
  steamR: number;
  radius: number;
}

/** The mug standing on y = 0, the handle towards +x. */
export function buildKopiGlass(o: KopiGlassOpts = {}): KopiGlass {
  const kind = o.kind ?? 'kopi', iced = !!o.iced, seed = o.seed ?? 3, lod = o.lod ?? 0;
  const r = rng(seed);
  const group = new THREE.Group();
  let tris = 0;
  const level = iced ? MUG.level + 4 : MUG.level;
  const Rl = innerR(level) - 0.08;

  // ---- ice: three pieces afloat (their tops out of the coffee), three below pressing on the glass
  const ice: IcePiece[] = [];
  if (iced) {
    const afloat = 3;
    for (let i = 0; i < 6; i++) {
      const top = i < afloat;
      const ang = (i / (top ? afloat : 3)) * 6.28 + r() * 0.9 + (top ? 0 : 1.0);
      const hl = 9.5 + r() * 3;
      // lying mostly on their sides, as tubes float
      const tilt = top ? 0.2 + r() * 0.5 : r() * 1.4, yaw = r() * 6.28;
      const a = new THREE.Vector3(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt), Math.sin(yaw) * Math.cos(tilt));
      // keep the whole piece inside the wall: its reach from the axis is about R + hl * |horizontal part of a|
      const reach = ICE.R + hl * Math.cos(tilt) * 0.75;
      const rad = Math.max(0, Rl - reach - 0.3 - (top ? r() * 4 : 0));
      const y = top ? level - ICE.R * 0.72 + r() * 2.5 : level - 20 - r() * 16;
      ice.push({ c: new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad), a, hl });
    }
  }

  // ---- the stirrer, as a rod the glass can show bent
  let stirA = new THREE.Vector4(0, 0, 0, 0), stirB = new THREE.Vector4(0, 1, 0, 0);
  let stirCol = new THREE.Color(1, 1, 1);
  let stirrer: THREE.Mesh | null = null;
  if (o.stirrer !== false) {
    if (iced) {
      // a clear straw leaning on the rim
      const A = new THREE.Vector3(8, MUG.base + 3, -6), B = new THREE.Vector3(-26, 158, 14);
      const len = A.distanceTo(B);
      const sg = new THREE.CylinderGeometry(2.9 * MM, 2.9 * MM, len * MM, lod === 0 ? 24 : 10, 1, true);
      const straw = new THREE.Mesh(sg, patch(new THREE.MeshPhysicalMaterial({ color: linColor(238, 240, 238), roughness: 0.2, transparent: true, opacity: 0.4, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.1 }), {
        key: 'straw',
        // a thin clear tube: nearly invisible face on, white along its edges
        final: `{ float e = 1.0 - abs(dot(normal, normalize(vViewPosition))); diffuseColor.a = clamp(0.2 + 0.6 * e * e + dot(totalSpecular, vec3(0.5)), 0.0, 1.0); }`,
      }));
      straw.position.copy(A).add(B).multiplyScalar(0.5 * MM);
      straw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      stirrer = straw;
      stirA = new THREE.Vector4(A.x, A.y, A.z, 2.9); stirB = new THREE.Vector4(B.x, B.y, B.z, 0);
      stirCol = linColor(232, 234, 232);
      tris += triCount(sg);
    } else {
      const L = 135;
      const sg = teaspoonGeometry(L, lod === 0 ? 1 : 0.35);
      const sp = new THREE.Mesh(sg, steelMaterial());
      sp.rotation.order = 'YZX';
      sp.rotation.set(1.2, 2.2, Math.PI / 2 - 0.22);
      sp.position.set(-4 * MM, (MUG.base + 2) * MM, 6 * MM);
      sp.updateMatrix();
      const A = new THREE.Vector3(0.36 * L * MM, 9 * MM, 0).applyMatrix4(sp.matrix).multiplyScalar(1000);
      const B = new THREE.Vector3(L * MM, 2 * MM, 0).applyMatrix4(sp.matrix).multiplyScalar(1000);
      stirrer = sp;
      stirA = new THREE.Vector4(A.x, A.y, A.z, 2.6); stirB = new THREE.Vector4(B.x, B.y, B.z, 1);
      stirCol = linColor(206, 204, 198);
      tris += triCount(sg);
    }
  }
  const inside: MugInside = { ice, stirA, stirB, stirCol, table: new THREE.Color(...(o.table ?? [0.7, 0.69, 0.66])) };

  // ---- the coffee's body: seen only by the glass's shader; this mesh throws its shadow
  const colProf: [number, number][] = [[0, MUG.base - 1.1], [innerR(MUG.base) - 3.2, MUG.base - 0.8], [innerR(MUG.base + 2) - 0.1, MUG.base + 2]];
  for (let i = 1; i <= 4; i++) { const y = MUG.base + 2 + ((level - MUG.base - 2) * i) / 4; colProf.push([innerR(y) - 0.1, y]); }
  colProf.push([0, level]);
  const colG = lathe(colProf, lod === 0 ? 32 : 16);
  const column = new THREE.Mesh(colG, shadowOnlyMaterial());
  column.userData.noReceive = true;
  column.userData.shadowOnly = true;
  group.add(column);
  tris += triCount(colG);

  // ---- the surface, seen down the mouth
  const lg = liquidSurfaceGeometry(Rl, (rad) => Math.min(level - MUG.base, (Rl - rad) * 6 + 0.05), lod === 0 ? 32 : 10, lod === 0 ? 96 : 32);
  const liquid = new THREE.Mesh(lg, coffeeMaterial(kind, 'glass'));
  liquid.position.y = level * MM;
  liquid.userData.noShadow = true;
  group.add(liquid);
  tris += triCount(lg);
  if (lod === 0) {
    // froth: a line of fine bubbles all round the glass, and a few rafts
    const bub = bubblesMesh(Rl, seed + 5, kind === 'kopi-o' ? linColor(120, 74, 36) : linColor(206, 164, 118), iced ? 60 : 150);
    bub.position.y = (level + 0.05) * MM;
    group.add(bub);
    tris += triCount(bub.geometry) * bub.count;
  }
  for (let i = 0; i < ice.length; i++) {
    const p = ice[i];
    if (p.c.y + ICE.R + p.hl < level - 1) continue; // wholly under: the glass's shader shows it
    const g = tubeIceGeometry(p.hl, seed + i * 7, lod === 0 ? 40 : 14);
    // keep where each point is in the piece, then set the piece in the mug
    const pa = g.attributes.position as THREE.BufferAttribute;
    const tube = new Float32Array(pa.count * 2), mug = new Float32Array(pa.count * 3);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.a);
    const v = new THREE.Vector3();
    for (let k = 0; k < pa.count; k++) {
      v.fromBufferAttribute(pa, k);
      tube[k * 2] = Math.hypot(v.x, v.z) * 1000; tube[k * 2 + 1] = v.y * 1000;
      v.applyQuaternion(q).addScaledVector(p.c, MM);
      pa.setXYZ(k, v.x, v.y, v.z);
      mug[k * 3] = v.x * 1000; mug[k * 3 + 1] = v.y * 1000; mug[k * 3 + 2] = v.z * 1000;
    }
    g.deleteAttribute('uv'); g.deleteAttribute('aProf');
    g.setAttribute('aTube', new THREE.BufferAttribute(tube, 2));
    g.setAttribute('aMug', new THREE.BufferAttribute(mug, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, iceMaterial(kind, level));
    m.userData.noShadow = true;
    group.add(m);
    tris += triCount(g);
  }
  if (stirrer) group.add(stirrer);

  // ---- the glass
  const og = mugOuterGeometry(lod === 0 ? 192 : 48);
  const wall = new THREE.Mesh(og, mugMaterial(kind, iced, level, lod, inside));
  wall.userData.noShadow = true; // clear glass: the coffee inside throws the shadow, the glass lets light through
  group.add(wall);
  tris += triCount(og);
  const hg = mugHandleGeometry(lod === 0 ? 20 : 8);
  const handle = new THREE.Mesh(hg, handleMaterial(kind, iced, level, lod, inside));
  handle.userData.noShadow = true;
  group.add(handle);
  tris += triCount(hg);

  // ---- what the mug leaves on the table
  if (!o.noTableMarks && lod < 2) {
    const cg = new THREE.RingGeometry((MUG.footR - 2) * MM, (MUG.footR + 46) * MM, lod === 0 ? 96 : 32, 1).rotateX(-Math.PI / 2).translate(0, 0.02 * MM, 0);
    const caustic = new THREE.Mesh(cg, causticMaterial());
    caustic.userData.noShadow = true; caustic.userData.noReceive = true; caustic.userData.tableMark = true;
    caustic.renderOrder = 3;
    group.add(caustic);
    tris += triCount(cg);
    // the foot's own shade on the table: clear glass still dims what is close under it
    const sgm = new THREE.RingGeometry((MUG.footR - 6) * MM, (MUG.footR + 16) * MM, lod === 0 ? 64 : 24, 3).rotateX(-Math.PI / 2).translate(0, 0.015 * MM, 0);
    {
      const p = sgm.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const rr = Math.hypot(p.getX(i), p.getZ(i)) / MM - MUG.footR;
        const k = 1 - 0.34 * Math.exp(-Math.pow(Math.max(0, rr + 1) / 7, 1.4)) * (rr < -5.5 ? 0 : 1);
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
      }
      sgm.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const shade = new THREE.Mesh(sgm, shadeMaterial());
    shade.userData.noShadow = true; shade.userData.noReceive = true; shade.userData.tableMark = true;
    shade.renderOrder = 1;
    group.add(shade);
    tris += triCount(sgm);
    if (iced) {
      const wg = waterRingGeometry(seed + 11, lod === 0 ? 120 : 36);
      const water = new THREE.Mesh(wg, waterMaterial());
      water.userData.noShadow = true; water.userData.tableMark = true;
      water.renderOrder = 2;
      group.add(water);
      tris += triCount(wg);
    }
  }
  return { group, tris, steamAt: new THREE.Vector3(0, level * MM, 0), steamR: Rl * MM, radius: MUG.R };
}
