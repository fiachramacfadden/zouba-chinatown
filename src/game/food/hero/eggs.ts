import * as THREE from 'three';
import { glazeMaterial } from './ceramics';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { steelMaterial, teaspoonGeometry } from './cutlery';
import { lin, linColor, patch } from './heroMaterial';
import { fbm2, fbm3, hash3, rng, smooth, worley3 } from './noise';
import { MM, lathe, smoothProfile, triCount } from './shapes';

// Two soft-boiled eggs cracked into a small melamine bowl, as a kopitiam serves them: barely set.
// What is in the bowl, bottom to top (sizes read from the breakfast-set photographs against the
// teaspoon, 31 mm across its bowl: each egg slumps to a dome about 50 x 42 mm and 20 mm high):
//   the thin white: an almost clear liquid lying as a pool, milky near the eggs;
//   the thick white: a soft gel dome round each yolk, a lower skirt where it slumped, and loose
//     curds (lumps of 2 to 6 mm, strings, a few bubbles) where it set against the shell;
//   two yolks inside the domes: where the white over a yolk is a thin film the dome reads peach,
//     paler where the white thickens towards the dome's edge;
//   dark soy sauce: a thin amber film where it ran over a dome, black where it collected in the
//     creases and at the foot of a dome, a drizzled rope across the other egg, brown clouds in
//     the pool; white pepper shaken over.
// One surface carries all of it. Each lattice point knows how thick each layer is beneath it; the
// shader turns thickness into opacity and colour (Beer-Lambert for the soy), so edges thin out
// the way liquids do and nothing has a painted outline. The soy is not placed by hand either:
// it is thick where the surface is lower than its surroundings (it ran there).
// A teaspoon rests in the bowl: the white is pressed down round it and its bowl holds liquid.

export interface EggOpts {
  seed?: number;
  /** soy sauce, 0 (none) to 1; pepper 0..1 */
  soy?: number;
  pepper?: number;
  /** bowl colour, sRGB bytes (melamine) */
  bowl?: [number, number, number];
  spoon?: boolean;
  /** a splash of soy on the rim that has run down the inside of the wall (mid-meal) */
  rimDrip?: boolean;
  lod?: number;
}

/** inner surface of the bowl: height (mm) at radius r (mm), 0 at the middle */
export const EGG_BOWL = { R: 58, flat: 23, H: 25.5, wall: 2.6 };
export function bowlInner(r: number): number {
  const t = Math.max(0, (r - EGG_BOWL.flat) / (EGG_BOWL.R - EGG_BOWL.flat));
  return EGG_BOWL.H * Math.pow(t, 1.55);
}
/** the rolled rim: profile points [r, y] from the outer wall over the bead to the top of the inner wall */
function rimProfile(): [number, number][] {
  const B = EGG_BOWL;
  return [[B.R + 2.7, B.H - 2.6], [B.R + 3.7, B.H - 0.9], [B.R + 3.5, B.H + 0.7], [B.R + 2.2, B.H + 1.7], [B.R + 0.8, B.H + 1.5], [B.R + 0.05, B.H + 0.7]];
}
/** the bowl's whole profile, foot to rim to the middle of the inside */
function bowlProfile(): [number, number][] {
  const B = EGG_BOWL, w = B.wall;
  const outer: [number, number][] = [[0, -w + 1.2], [20, -w + 1.2], [22, -w - 1.6], [25, -w - 1.6], [26.5, -w + 0.2]];
  for (let i = 1; i <= 7; i++) { const r = B.flat + 2 + ((B.R - B.flat) * i) / 8; outer.push([r + w * 0.6, bowlInner(r) - w * 0.7]); }
  const inner: [number, number][] = [];
  for (let i = 48; i >= 0; i--) { const r = (B.R * i) / 48; inner.push([r, bowlInner(r)]); }
  return [...smoothProfile([...outer, ...rimProfile(), inner[0]], 5), ...inner.slice(1)];
}
export function eggBowlGeometry(radial = 128): THREE.BufferGeometry {
  return lathe(bowlProfile(), radial);
}

let _egg: THREE.MeshPhysicalMaterial | null = null;
export function eggMaterial(): THREE.MeshPhysicalMaterial {
  if (_egg) return _egg;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, ior: 1.36, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.userData.mirror = true;
  return (_egg = patch(m, {
    key: 'egg',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec4 vEgg; varying vec3 vEgg2; varying vec4 vEgg3; varying vec3 vObj;',
    vertexPars: 'attribute vec4 aEgg; attribute vec3 aEgg2; attribute vec4 aEgg3;',
    vertex: 'vEgg = aEgg; vEgg2 = aEgg2; vEgg3 = aEgg3; vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform mat3 normalMatrix; float eggRough; float eggAlpha; float eggSkin; float eggLump;
      // relief too fine for the lattice: the pebbled face of the curds, the wrinkled skin of soy drying on a dome
      float eggRelief(vec3 p, float lump, float skin) {
        float h = lump * (crumbN(p, 3.1, 0.4).a + 0.5 * crumbN(p, 1.2, 0.1).a);
        vec2 q = p.xz;
        q += (crumbN(p, 14.0, 0.5).rg - 0.5) * 5.0;   // the wrinkles wander
        h += skin * (texture(uCrumb, vec3(dot(q, vec2(0.83, 0.56)) * 0.17, dot(q, vec2(-0.56, 0.83)) * 0.035, 0.37)).a + 0.5 * texture(uCrumb, vec3(dot(q, vec2(0.95, -0.3)) * 0.3, dot(q, vec2(0.3, 0.95)) * 0.05, 0.71)).a);
        return h;
      }`,
    color: `{
      float tW = vEgg.x, film = vEgg.y, pool = vEgg.z, curd = vEgg.w;
      float soy = vEgg2.x, pepper = vEgg2.y, yolkT = vEgg2.z;
      float milk = vEgg3.x, skin = vEgg3.y, under = vEgg3.z;
      vec4 n1 = crumbN(vObj, 9.0, 0.0), n2 = crumbN(vObj, 2.3, 0.2);
      // the set white: milky, its opacity grows with thickness; faintly blue where thin
      vec3 white = mix(${lin(216, 224, 228)}, ${lin(243, 240, 228)}, smoothstep(0.4, 3.0, tW));
      white *= 0.975 + 0.04 * n1.a - 0.06 * curd * (n2.a - 0.5);
      float aW = 1.0 - exp(-tW / 1.05);
      // the yolk seen through its film of white: orange at the core where the film is thinnest
      float hasYolk = step(film, 50.0);
      vec3 yolk = mix(${lin(222, 112, 30)}, ${lin(236, 138, 34)}, smoothstep(0.2, 0.9, yolkT + 0.3 * (n1.a - 0.5)));
      float aF = 1.0 - exp(-film / 1.75);
      vec3 col = mix(white, mix(yolk, mix(white, ${lin(236, 206, 184)}, 0.4), aF), hasYolk);
      float alpha = max(aW, hasYolk);
      // the thin white lying over it (or over the bowl): clear, a little cloudy with depth, milky
      // near the set white; a dark line then a bright one where its edge climbs the bowl
      float wet = smoothstep(0.0, 0.5, pool);
      float cloud = 1.0 - exp(-pool * (0.03 + 0.11 * milk * milk * (0.3 + 1.2 * n1.a)));
      float men = wet * (1.0 - smoothstep(0.35, 1.1, pool)) * (1.0 - under);
      float rimL = smoothstep(0.7, 1.4, pool) * (1.0 - smoothstep(1.6, 3.2, pool)) * (1.0 - under);
      vec3 poolC = mix(${lin(196, 190, 170)}, ${lin(240, 238, 228)}, clamp(milk * 1.4, 0.0, 1.0));
      poolC = mix(poolC, ${lin(60, 22, 14)}, men * 0.85);
      float aP = clamp(cloud * 0.8 + men * 0.5, 0.0, 0.9) * wet;
      col = (poolC * aP + col * alpha * (1.0 - aP)) / max(aP + alpha * (1.0 - aP), 1e-3);
      alpha = aP + alpha * (1.0 - aP);
      // soy sauce on top: absorbs blue first, then green, then red
      float c = soy * (0.8 + 0.4 * n2.a);
      vec3 T = exp(-c * vec3(1.0, 2.5, 6.0));
      // over opaque white the sauce tints it; over the clear pool it is a dark clear liquid and
      // what shows is the bowl through it
      float soyA = max(alpha, 1.0 - T.g * 0.94);
      vec3 scatter = ${lin(64, 26, 8)} * (0.2 + 0.8 * T.r);
      col = (col * T * alpha + scatter * (soyA - alpha)) / max(soyA, 1e-3);
      alpha = soyA;
      // light gathered by the curved edge of the liquid, thrown on the bowl just inside it
      col += vec3(0.5, 0.22, 0.12) * rimL * (1.0 - smoothstep(0.0, 0.4, c)) * 0.35;
      alpha = max(alpha, rimL * 0.22);
      // white pepper: ground specks, pale grey-brown with dark ones among them, in the shaken drifts
      vec4 n3 = crumbN(vObj.xzy, 5.3, 0.6), n4 = crumbN(vObj.zyx, 2.6, 0.15);
      float pth = 0.80 - 0.16 * clamp(pepper, 0.0, 1.0);
      float sp = max(smoothstep(pth, pth + 0.035, n3.b), smoothstep(pth + 0.03, pth + 0.06, n4.g)) * smoothstep(0.03, 0.12, pepper);
      vec3 pc = mix(${lin(188, 172, 142)}, ${lin(58, 46, 38)}, step(0.62, n4.a));
      pc = mix(pc, pc * T, 0.6);
      col = mix(col, pc, sp * 0.92);
      alpha = max(alpha, sp);
      eggRough = sp * 0.5 + curd * 0.05 * (1.0 - wet);
      eggAlpha = alpha;
      eggSkin = skin * smoothstep(0.05, 0.3, soy) * (1.0 - wet);
      eggLump = curd * (1.0 - wet) * (1.0 - hasYolk);
      diffuseColor.rgb = col;
      diffuseColor.a = alpha;
    }`,
    rough: 'roughnessFactor = clamp(0.04 + eggRough, 0.0, 1.0);',
    normal: `{
      float k = eggLump * 0.5 + eggSkin * 0.45;
      if (k > 0.002) {
        const float E = 0.12;
        float h0 = eggRelief(vObj, eggLump * 0.5, eggSkin * 0.45);
        vec3 g = vec3(eggRelief(vObj + vec3(E, 0., 0.), eggLump * 0.5, eggSkin * 0.45), h0, eggRelief(vObj + vec3(0., 0., E), eggLump * 0.5, eggSkin * 0.45)) - h0;
        g = normalMatrix * (g / E);
        g -= dot(g, normal) * normal;
        normal = normalize(normal - g * 0.55);
        nonPerturbedNormal = normal;   // the wet coat follows the relief too
      }
    }`,
    wrap: { amount: '0.3', tint: 'vec3(1.0, 0.93, 0.86)' },
    // a wet surface still reflects where the body under it is clear: the highlight keeps its strength
    final: `{
      float sl = dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(0.3333));
      diffuseColor.a = clamp(eggAlpha + sl * 1.5 * smoothstep(0.05, 0.6, vEgg.x + vEgg.z + vEgg2.x * 4.0), 0.0, 1.0);
    }`,
  }));
}

interface Blob { x: number; z: number; a: number; b: number; rot: number; h: number; film: number; yx: number; yz: number; yr: number }

export interface Eggs {
  group: THREE.Group;
  tris: number;
  /** outer radius of the bowl (mm) and its height */
  radius: number;
  height: number;
}

/** Where the teaspoon comes to rest: its bowl low in the dish, its handle on the rim. Geometry in metres; the matrix is in millimetres of the bowl's frame. */
function restSpoon(g: THREE.BufferGeometry, cx: number, cz: number, dx: number, dz: number): THREE.Matrix4 {
  const B = EGG_BOWL, p = g.attributes.position as THREE.BufferAttribute;
  const yaw = Math.atan2(-dz, dx), A = 21.7;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const tip = new THREE.Vector3(cx - A * dx, 0, cz - A * dz);
  for (let tilt = 0.08; tilt < 0.6; tilt += 0.01) {
    tip.y = 0;
    m.compose(tip, q.setFromEuler(new THREE.Euler(0, yaw, tilt, 'YZX')), one);
    let dy = -99, clear = 99;
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < p.count; i += 2) {
        v.set(p.getX(i) * 1000, p.getY(i) * 1000, p.getZ(i) * 1000).applyMatrix4(m);
        const r = Math.hypot(v.x, v.z);
        if (pass === 0) { if (r < B.R - 3) dy = Math.max(dy, bowlInner(r) - v.y); } else if (r > B.R - 0.5 && r < B.R + 3.6) clear = Math.min(clear, v.y + dy - (B.H + 1.7));
      }
    tip.y = dy + 0.2;
    m.compose(tip, q, one);
    if (clear >= 0.1) break;
  }
  return m;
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
  const bowl = new THREE.Mesh(bowlG, glazeMaterial({ key: 'eggbowl:' + (o.bowl ?? [222, 58, 32]).join(), body: o.bowl ?? [222, 58, 32], melamine: true, wearR: 40, wear: 0.35, scuff: 0.7 }));
  bowl.position.y = foot * MM;
  group.add(bowl);
  tris += triCount(bowlG);

  // ---- what lies in the bowl: two eggs and a piece of thick white that slid off one of them
  const blobs: Blob[] = [
    { x: -18 + r() * 2, z: -10 + r() * 2, a: 27.5, b: 22, rot: 0.55, h: 21, film: 2.5, yx: 0.05, yz: -0.04, yr: 0.84 },
    { x: 17 + r() * 2, z: -8 + r() * 2, a: 28, b: 22.5, rot: -0.4, h: 22, film: 1.05, yx: -0.04, yz: -0.03, yr: 0.86 },
    { x: -15, z: 22, a: 14.5, b: 10, rot: 0.3, h: 9, film: -1, yx: 0, yz: 0, yr: 0 },
  ];
  const POOL = 8.4; // level of the thin white above the middle of the bowl
  const N = lod === 0 ? 300 : 96, R = B.R - 4, M = N + 1, cell = (2 * R) / N;
  const X = (i: number) => -R + cell * i;

  // ---- the spoon, rasterised into the lattice: its upper and lower surface where it is over the bowl
  const spTop = new Float32Array(M * M).fill(-99), spUnd = new Float32Array(M * M).fill(99);
  let spoonM: THREE.Matrix4 | null = null, spoonG: THREE.BufferGeometry | null = null;
  const DISH = { x: 9, z: 27, dx: -0.92, dz: 0.392 };
  if (o.spoon !== false) {
    spoonG = teaspoonGeometry(140, lod === 0 ? 1 : 0.35);
    spoonM = restSpoon(spoonG, DISH.x, DISH.z, DISH.dx, DISH.dz);
    const p = spoonG.attributes.position as THREE.BufferAttribute, ix = spoonG.index!;
    const w = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i) * 1000, p.getY(i) * 1000, p.getZ(i) * 1000).applyMatrix4(spoonM); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
    for (let t = 0; t < ix.count; t += 3) {
      const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2), top = t < ix.count / 2;
      const ax = w[a * 3], ay = w[a * 3 + 1], az = w[a * 3 + 2], bx = w[b * 3], by = w[b * 3 + 1], bz = w[b * 3 + 2], cx = w[c * 3], cy = w[c * 3 + 1], cz = w[c * 3 + 2];
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + R) / cell)), i1 = Math.min(N, Math.floor((Math.max(ax, bx, cx) + R) / cell));
      const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) + R) / cell)), j1 = Math.min(N, Math.floor((Math.max(az, bz, cz) + R) / cell));
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(den) < 1e-9) continue;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = X(i), z = X(j);
          const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
          if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
          const y = l1 * ay + l2 * by + l3 * cy, k = j * M + i;
          if (top) spTop[k] = Math.max(spTop[k], y); else spUnd[k] = Math.min(spUnd[k], y);
        }
    }
  }
  // distance (mm) from each lattice point to the spoon where it lies low enough to touch anything, and the spoon's underside there
  const sD = new Float32Array(M * M).fill(1e3), sY = new Float32Array(M * M).fill(99);
  for (let k = 0; k < M * M; k++) if (spUnd[k] < 17 && spTop[k] > -90) { sD[k] = 0; sY[k] = spUnd[k]; }
  if (spoonM) {
    const relax = (k: number, k2: number, d: number) => { if (sD[k2] + d < sD[k]) { sD[k] = sD[k2] + d; sY[k] = sY[k2]; } };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i; if (i > 0) relax(k, k - 1, cell); if (j > 0) { relax(k, k - M, cell); if (i > 0) relax(k, k - M - 1, cell * 1.414); if (i < N) relax(k, k - M + 1, cell * 1.414); } }
    for (let j = N; j >= 0; j--) for (let i = N; i >= 0; i--) { const k = j * M + i; if (i < N) relax(k, k + 1, cell); if (j < N) { relax(k, k + M, cell); if (i < N) relax(k, k + M + 1, cell * 1.414); if (i > 0) relax(k, k + M - 1, cell * 1.414); } }
  }

  // ---- pass 1: the layers at every lattice point
  const topA = new Float32Array(M * M).fill(-9), floorA = new Float32Array(M * M), whiteA = new Float32Array(M * M).fill(-9), yolkA = new Float32Array(M * M).fill(-9);
  const yolkTA = new Float32Array(M * M), curdA = new Float32Array(M * M), milkA = new Float32Array(M * M), poolA = new Float32Array(M * M), underA = new Float32Array(M * M), tt2A = new Float32Array(M * M).fill(9);
  const cs = blobs.map((e) => [Math.cos(e.rot), Math.sin(e.rot)]);
  const baseOf = blobs.map((e) => bowlInner(Math.hypot(e.x, e.z)) * 0.55);
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const x = X(i), z = X(j), rr = Math.hypot(x, z), k = j * M + i;
      if (rr > R) continue;
      const yb = bowlInner(rr);
      let white = -9, yolk = -9, yolkT = 0, dEdge = 99, ex = x, ez = z;
      for (let b = 0; b < blobs.length; b++) {
        const e = blobs[b], dx = x - e.x, dz = z - e.z;
        const u = (dx * cs[b][0] + dz * cs[b][1]) / e.a, v = (-dx * cs[b][1] + dz * cs[b][0]) / e.b, a = Math.atan2(v, u);
        // the outline is never a clean ellipse: slow lobes where the gel slumped
        const lob = 1 + 0.16 * (fbm2(Math.cos(a) * 1.3 + b * 5, Math.sin(a) * 1.3, 3, seed + 20 + b) - 0.5);
        const tt = Math.hypot(u, v) / lob;
        if (b === 1) tt2A[k] = tt;
        const dE = (tt - 1) * Math.min(e.a, e.b);
        if (dE < dEdge) { dEdge = dE; const kk = 1 / Math.max(tt, 0.3); ex = e.x + dx * kk; ez = e.z + dz * kk; } // (ex, ez): the nearest point of that dome's foot
        if (tt >= 1) continue;
        const und = (fbm2(x * 0.07 + b * 3, z * 0.07, 2, seed + 30) - 0.5) * 1.6 * (1 - tt * tt);
        const h = baseOf[b] + e.h * Math.pow(1 - Math.pow(tt, 2.3), 0.6) + und;
        if (h <= white) continue;
        white = h; yolk = -9; yolkT = 0;
        if (e.film > 0) {
          // the yolk fills most of its dome, so the film over it stays thin well out from the middle
          const ty = Math.hypot(u - e.yx, v - e.yz) / lob / e.yr;
          if (ty < 1) {
            yolk = baseOf[b] + und + (e.h - e.film * (0.8 + 0.5 * fbm2(x * 0.06 + 1, z * 0.06, 2, seed + 50 + b))) * Math.pow(1 - Math.pow(ty, 2.3), 0.6);
            yolkT = 1 - ty;
          }
        }
      }
      if (white < yb + 0.05) { white = -9; yolk = -9; }
      if (yolk > 0 && yolk > white - 0.7) yolk = white - 0.7;
      // nothing loose stays up on the wall: it slides down to the liquid
      const lowK = smooth(POOL + 6, POOL + 1.5, yb);
      // skirt: the thick white slumped out from the foot of a dome, further on some sides
      const skirtW = 1.2 + 10 * lowK * smooth(0.36, 0.68, fbm2(ex * 0.05 + 3, ez * 0.05, 2, seed + 70));
      if (dEdge < skirtW) {
        const hs = (1.2 + 2.6 * fbm2(x * 0.1, z * 0.1, 2, seed + 71)) * Math.pow(1 - Math.max(0, dEdge) / skirtW, 1.4);
        white = Math.max(white, yb + hs);
      }
      // curds: loose lumps where the white set against the shell, lying out from the dome on some sides
      const band = 14 * smooth(0.4, 0.7, fbm2(ex * 0.045 + 11, ez * 0.045, 2, seed + 80));
      let curdZ = dEdge > -4 ? smooth(band, band * 0.45, dEdge) * smooth(-4, 0, dEdge) * lowK : 0;
      // ... and what the spoon lifted: a couple of lumps in its bowl
      const inSpoon = sD[k] === 0 && spTop[k] > -90;
      const dDish = Math.hypot(x - DISH.x + 4 * DISH.dx, z - DISH.z + 4 * DISH.dz);
      if (inSpoon) curdZ = smooth(9, 5, dDish + 5 * (fbm2(x * 0.15, z * 0.15, 2, seed + 83) - 0.5));
      let lump = 0;
      if (curdZ > 0.01) {
        const wx = x + 3.2 * (fbm2(x * 0.13, z * 0.13, 2, seed + 84) - 0.5), wz = z + 3.2 * (fbm2(x * 0.13 + 7, z * 0.13, 2, seed + 85) - 0.5);
        const w1 = worley3(wx / 4.6, wz / 4.6, 0.5, 0, seed + 41), w2 = worley3(wx / 2.1, wz / 2.1, 0.5, 0, seed + 42);
        // a lump is a soft pebble; the gaps between lumps go down to the liquid
        const l1 = (0.6 + 1.5 * w1[2]) * Math.sqrt(smooth(0.6, 0.05, w1[0])) * smooth(0.02, 0.2, w1[1] - w1[0]) * (w1[2] > 0.3 ? 1 : 0);
        const l2 = (0.4 + 0.7 * w2[2]) * Math.sqrt(smooth(0.6, 0.1, w2[0])) * smooth(0.02, 0.2, w2[1] - w2[0]) * (w2[2] > 0.5 ? 1 : 0);
        // the curds lie as a ragged apron of soft white with the lumps standing on it
        const cz = curdZ + 0.5 * (fbm2(x * 0.28, z * 0.28, 2, seed + 86) - 0.5);
        lump = (inSpoon ? 2.2 : 1.3) * smooth(0.25, 0.6, cz) + Math.max(l1, l2) * smooth(0.12, 0.5, cz);
      }
      // strings of white trailing off the curds into the liquid
      const strZ = smooth(band + 9, band, dEdge) * smooth(-1, 2, dEdge) * lowK;
      const str = strZ > 0.01 ? 0.75 * strZ * smooth(0.03, 0.006, Math.abs(fbm2(x * 0.085 + 3, z * 0.085, 2, seed + 90) - 0.5)) : 0;
      // the spoon: it lies in the egg, so the white is pressed down round it and kept out from under it
      let fl = yb, under = 0;
      if (spoonM && sD[k] < 3.2 && white > 0) {
        const tgt = sY[k] - 0.25 + sD[k] * 0.9;
        if (white > tgt) white = white + (Math.max(yb + 0.3, tgt) - white) * smooth(3.2, 0, sD[k]);
        if (yolk > white - 1.4) yolk = white - 1.4;
      }
      // inside the spoon's outline the one surface shows either what the spoon holds (liquid, a lump)
      // or, where it holds nothing, the white that carries on beneath it
      if (inSpoon && spUnd[k] < Math.max(white, POOL) + 0.4) {
        if (spTop[k] < POOL - 0.05 || lump > 0.02) { fl = spTop[k]; white = -9; yolk = -9; under = 2; } else { lump = 0; }
      }
      if (lump > 0.02 || (str > 0.02 && !inSpoon)) white = Math.max(white, fl + lump + (inSpoon ? 0 : str));
      // the pool, climbing a little up whatever it meets
      const u = Math.max(fl, white);
      let top = white, pool = 0;
      if (u < POOL + 0.5) {
        // (level, with no climb, over the spoon: the surface runs on unbroken across its rim)
        top = under === 2 ? Math.max(POOL, u + 0.02) : u < POOL ? POOL + 0.5 * Math.exp(-(POOL - u) / 0.7) : POOL + 0.5;
        pool = top - u;
        if (white > fl || under === 2) under = 1;
      }
      if (under === 2) under = 1;
      if (top - fl < 0.015) continue;
      topA[k] = top; floorA[k] = fl; whiteA[k] = white; yolkA[k] = yolk; yolkTA[k] = yolkT; poolA[k] = pool; underA[k] = under;
      curdA[k] = Math.max(inSpoon ? curdZ : 0, curdZ * (lump > 0.02 ? 1 : 0.3));
      milkA[k] = Math.min(1, smooth(13, -2, dEdge) * (0.35 + 0.9 * fbm2(x * 0.06 + 4, z * 0.06, 3, seed + 95)) + curdZ * 0.6);
    }

  // ---- pass 2: where the soy went. Poured over the right-hand egg and drizzled across the other; it
  // stays thin on a rise and collects wherever the surface is lower than its surroundings.
  const soyA = new Float32Array(M * M), skinA = new Float32Array(M * M);
  if (soyAmt > 0) {
    const blur = (src: Float32Array, rad: number) => {
      const tmp = new Float32Array(M * M), out = new Float32Array(M * M);
      for (let pass = 0; pass < 2; pass++) {
        const a = pass === 0 ? src : tmp, b = pass === 0 ? tmp : out, step = pass === 0 ? 1 : M;
        for (let j = 0; j <= N; j++)
          for (let i = 0; i <= N; i++) {
            let s = 0, n = 0;
            const k = j * M + i, c = pass === 0 ? i : j;
            for (let d = -rad; d <= rad; d++) { if (c + d < 0 || c + d > N) continue; const v = a[k + d * step]; if (v > -8) { s += v; n++; } }
            b[k] = n ? s / n : -9;
          }
      }
      return out;
    };
    const rad = Math.max(2, Math.round(3.6 / cell));
    const low = blur(blur(topA, rad), rad);
    // the drizzle: one wandering line poured across the left egg and the loose piece
    const path: [number, number][] = [];
    for (let s = 0; s <= 1.0001; s += 1 / 160) path.push([-40 + 44 * s + 5 * Math.sin(s * 9.5 + 1), -26 + 54 * s * s + 9 * Math.sin(s * 15.7) * (1 - 0.5 * s)]);
    const e2 = blobs[1];
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const k = j * M + i;
        if (topA[k] < -8) continue;
        const x = X(i), z = X(j), onPool = poolA[k] > 0.25;
        const crease = Math.max(0, low[k] - topA[k]);
        // the pour over the right-hand egg: a film that leaves a cap of the dome bare
        const tt = tt2A[k];
        const cap = ((x - e2.x) * -0.55 + (z - e2.z) * -0.83) / e2.a;
        const cover = smooth(1.12, 0.96, tt + 0.16 * (fbm2(x * 0.09 + 8, z * 0.09, 2, seed + 13) - 0.5)) * smooth(0.3, 0.12, cap + 0.5 * (fbm2(x * 0.05 + 2, z * 0.05, 2, seed + 5) - 0.5));
        const streak = fbm2(x * 0.3, z * 0.3, 3, seed + 6);
        const vein = smooth(0.05, 0.015, Math.abs(fbm2(x * 0.11 + 5, z * 0.11, 3, seed + 18) - 0.5));
        let c = cover * (0.28 + 0.5 * streak * streak + 1.6 * smooth(0.5, 1.02, tt) * (0.4 + 0.6 * streak) + 1.3 * smooth(0.42, 0.7, fbm2(x * 0.06 + 4, z * 0.06, 3, seed + 14)) * smooth(0.1, 0.8, tt) + 1.6 * vein);
        skinA[k] = cover * smooth(0.95, 0.5, tt);
        // the drizzle
        let dmin = 99, sAt = 0;
        for (let q = 0; q < path.length; q++) { const d = Math.hypot(x - path[q][0], z - path[q][1]); if (d < dmin) { dmin = d; sAt = q / path.length; } }
        const wRope = (0.35 + 1.3 * Math.pow(fbm2(sAt * 31, 1.7, 3, seed + 9), 1.5)) * smooth(0.3, 0.42, fbm2(sAt * 11 + 3, 5.1, 2, seed + 10));
        const rope = smooth(wRope, wRope - 0.22, dmin);
        c = Math.max(c, rope * 3.2, 0.2 * Math.exp(-dmin / 1.8) * smooth(0.25, 0.6, fbm2(x * 0.2, z * 0.2, 2, seed + 11)));
        // collected in the creases and at the foot of the domes, wherever the pour reached
        const reach = smooth(0.42, 0.56, fbm2(x * 0.045 + 4, z * 0.045, 3, seed + 12) + 0.3 * cover + 0.14 * Math.exp(-dmin / 7));
        c = Math.max(c, reach * 3.5 * smooth(1.5, 5, sD[k]) * smooth(0.25, 0.8, crease * (0.2 + 2.2 * smooth(0.3, 0.7, fbm2(x * 0.07 + 13, z * 0.07, 2, seed + 19))) * (0.7 + 0.6 * streak)));
        if (onPool) {
          // in the thin white it sinks and spreads: brown clouds, darkest against the eggs it ran off
          const cloud = smooth(0.42, 0.75, fbm2(x * 0.04 + 6, z * 0.04, 3, seed + 15) + 0.3 * milkA[k]) * reach;
          // ... with threads of it lying unmixed on the bottom
          const thread = smooth(0.035, 0.012, Math.abs(fbm2(x * 0.075 + 9, z * 0.075, 3, seed + 16) - 0.5)) * smooth(0.3, 0.6, fbm2(x * 0.05, z * 0.05 + 3, 2, seed + 17) + 0.35 * milkA[k]);
          c = Math.min(c, 0.5) * 0.5 + cloud * (0.1 + 0.035 * poolA[k]) + (sD[k] === 0 ? cloud * 0.5 : thread * 2.6);
          skinA[k] = 0;
        }
        soyA[k] = soyAmt * c;
      }
  }

  // ---- pass 3: the mesh
  const vid = new Int32Array(M * M).fill(-1);
  const pos: number[] = [], egg: number[] = [], egg2: number[] = [], egg3: number[] = [], idx: number[] = [], idxSolid: number[] = [];
  const solid: boolean[] = [];
  // pepper: two or three shakes, each a drift of specks
  const shakes = [[-12 + r() * 6, -6 + r() * 8, 20], [16 + r() * 8, 2 + r() * 8, 17], [2, 22, 12]];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const k = j * M + i;
      if (topA[k] < -8) continue;
      const x = X(i), z = X(j);
      const white = whiteA[k], fl = floorA[k], yolk = yolkA[k];
      const tW = white > fl ? white - Math.max(fl, yolk) : 0;
      const film = yolk > 0 ? white - yolk : 99;
      // a rope of sauce stands a little proud of what it lies on
      const relief = poolA[k] > 0.25 ? 0 : 0.32 * smooth(1.2, 2.6, soyA[k]);
      vid[k] = pos.length / 3;
      pos.push(x * MM, (topA[k] + 0.25 + relief) * MM, z * MM);
      egg.push(tW, film, poolA[k], curdA[k]);
      let pep = 0;
      for (const s of shakes) pep = Math.max(pep, Math.exp(-((x - s[0]) ** 2 + (z - s[1]) ** 2) / (s[2] * s[2])));
      egg2.push(soyA[k], pepperAmt * pep * (0.45 + 1.1 * fbm2(x * 0.09, z * 0.09, 2, seed + 60)), yolkTA[k]);
      egg3.push(milkA[k], skinA[k], underA[k], 0);
      solid.push(tW > 1.6 || yolk > 0);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = vid[j * M + i], b = vid[j * M + i + 1], c = vid[(j + 1) * M + i], d = vid[(j + 1) * M + i + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      (solid[a] && solid[b] && solid[c] && solid[d] ? idxSolid : idx).push(a, c, b, b, c, d);
    }
  const mat = eggMaterial();
  // one set of vertices, two draws: the set white and yolks cast a shadow, the liquids do not
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEgg', new THREE.Float32BufferAttribute(egg, 4));
  g.setAttribute('aEgg2', new THREE.Float32BufferAttribute(egg2, 3));
  g.setAttribute('aEgg3', new THREE.Float32BufferAttribute(egg3, 4));
  g.setIndex([...idx, ...idxSolid]);
  g.computeVertexNormals();
  const gs = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'aEgg', 'aEgg2', 'aEgg3']) gs.setAttribute(n, g.getAttribute(n));
  gs.setIndex(idxSolid);
  g.setIndex(idx);
  const liquid = new THREE.Mesh(g, mat), set = new THREE.Mesh(gs, mat);
  for (const m of [liquid, set]) { m.position.y = foot * MM; m.renderOrder = 3; group.add(m); }
  liquid.userData.noShadow = true;
  tris += (idx.length + idxSolid.length) / 3;

  if (spoonM && spoonG) {
    const sp = new THREE.Mesh(spoonG, steelMaterial());
    spoonM.decompose(sp.position, sp.quaternion, sp.scale);
    sp.position.multiplyScalar(MM);
    sp.position.y += foot * MM;
    group.add(sp);
    tris += triCount(spoonG);
  }

  // ---- bubbles caught at the edge of the curds
  if (lod === 0) {
    const spots: number[][] = [];
    for (let j = 4; j < N - 4; j += 2)
      for (let i = 4; i < N - 4; i += 2) {
        const k = j * M + i;
        if (poolA[k] < 0.6 || milkA[k] < 0.45 || whiteA[k] > floorA[k] + 0.3) continue;
        // only right beside a lump
        if (!(whiteA[k + 4] > POOL - 1 || whiteA[k - 4] > POOL - 1 || whiteA[k + 4 * M] > POOL - 1 || whiteA[k - 4 * M] > POOL - 1)) continue;
        if (hash3(i, j, 3, seed) > 0.085) continue;
        spots.push([X(i), topA[k], X(j), 0.45 + 1.0 * hash3(i, j, 5, seed) ** 2]);
      }
    if (spots.length) {
      const bg = new THREE.SphereGeometry(MM, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const im = new THREE.InstancedMesh(bg, bubbleMaterial(), spots.length);
      const m4 = new THREE.Matrix4();
      spots.forEach((s, n) => im.setMatrixAt(n, m4.makeScale(s[3], s[3] * 0.8, s[3]).setPosition(s[0] * MM, (s[1] + foot + 0.1) * MM, s[2] * MM)));
      im.userData.noShadow = true;
      im.renderOrder = 4;
      group.add(im);
      tris += triCount(bg) * spots.length;
    }
  }

  // ---- a splash of soy on the rim that ran back down the wall
  if (o.rimDrip && soyAmt > 0) {
    const dg = rimDripGeometry(seed + 3, lod === 0 ? 0.4 : 1.0);
    const dm = new THREE.Mesh(dg, mat);
    dm.position.y = foot * MM;
    dm.rotation.y = -0.9; // towards the diner's right hand
    dm.renderOrder = 3;
    dm.userData.noShadow = true;
    group.add(dm);
    tris += triCount(dg);
  }
  return { group, tris, radius: B.R + 3.7, height: B.H + 1.7 + foot };
}

let _bubble: THREE.MeshPhysicalMaterial | null = null;
function bubbleMaterial(): THREE.MeshPhysicalMaterial {
  if (_bubble) return _bubble;
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(250, 248, 240), roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.3, depthWrite: false });
  m.userData.mirror = true;
  return (_bubble = patch(m, {
    key: 'eggbubble',
    final: `{ float sl = dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(0.3333)); float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); diffuseColor.a = clamp(0.1 + 0.55 * fr + sl * 2.0, 0.0, 1.0); }`,
  }));
}

/**
 * Soy on the rim: a patch of the bowl's own surface (the bead of the rim and the inner wall below it,
 * centred on angle 0) carrying a thickness of sauce: the splash on the bead, the run down the wall
 * with its bead at the end, a few spots. Drawn with the egg material.
 */
function rimDripGeometry(seed: number, res: number): THREE.BufferGeometry {
  const B = EGG_BOWL;
  // the profile from the rim's crown down the inner wall, by arc length
  // the bowl's own profile points, from just outside the crown of the rim down the inner wall, so the patch lies exactly on it
  const full = bowlProfile();
  let crown = 0;
  for (let i = 0; i < full.length; i++) if (full[i][1] > full[crown][1]) crown = i;
  let wall = crown;
  while (full[wall][0] > B.R + 0.01) wall++;
  const prof: [number, number][] = [];
  const rp = { length: 1 };
  for (let i = crown - 3; i < full.length && full[i][0] > B.R - 24; i++) {
    // extra points along the bowl's own chords where its profile is coarser than the patch
    const p = full[i - 1], q = full[i], n = prof.length ? Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / res)) : 1;
    for (let k = 1; k <= n; k++) prof.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
    if (i === wall) rp.length = prof.length;
  }
  const arc = [0];
  for (let i = 1; i < prof.length; i++) arc.push(arc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const HALF = 9, nA = Math.round((2 * HALF) / res), a0 = arc[rp.length - 1]; // a0: where the wall starts
  const len = 15 + 5 * hash3(seed, 1, 2), pos: number[] = [], egg: number[] = [], egg2: number[] = [], egg3: number[] = [], idx: number[] = [];
  for (let i = 0; i < prof.length; i++)
    for (let j = 0; j <= nA; j++) {
      const w = -HALF + (2 * HALF * j) / nA, th = w / prof[i][0], s = arc[i] - a0; // mm along the wall below the rim (negative on the bead)
      // the run: narrowing as it goes, wandering a little, a bead where it stopped
      const cx = 1.6 * (fbm2(s * 0.12, 3.3, 2, seed) - 0.5) * Math.min(1, Math.max(0, s) / 6);
      const wRun = 1.7 - 0.8 * smooth(0, len, s) + 0.5 * fbm2(s * 0.4, 7.7, 2, seed + 1);
      let c = s < len ? smooth(wRun, wRun - 0.45, Math.abs(w - cx)) * (1.3 + 1.5 * smooth(len - 5, len, s)) : 0;
      c = Math.max(c, 3.2 * smooth(1.9, 1.3, Math.hypot(w - cx, s - len + 0.6)));
      // the splash on the bead, with a few spots thrown wide of it
      if (s < 4) c = Math.max(c, 2.4 * smooth(0.52, 0.42, fbm2(w * 0.3 + 4, s * 0.3, 2, seed + 2) * 0.5 + 0.22 * (((w - 0.6) / 3.0) ** 2 + ((s + 1.2) / 3.2) ** 2)));
      for (const [sw, ss, sr] of [[5.2, 6.5, 0.8], [-4.4, 3.2, 0.6], [6.6, 11.5, 0.5], [-6.1, 9.0, 0.45], [3.6, -1.5, 0.5]]) c = Math.max(c, 2.6 * smooth(sr, sr * 0.55, Math.hypot(w - sw, s - ss)));
      pos.push(prof[i][0] * Math.cos(th) * MM, (prof[i][1] + 0.08 + 0.1 * Math.min(1, c)) * MM, prof[i][0] * Math.sin(th) * MM);
      egg.push(0, 99, 0, 0); egg2.push(c, 0, 0); egg3.push(0, 0, 1, 0);
    }
  for (let i = 0; i < prof.length - 1; i++)
    for (let j = 0; j < nA; j++) { const a = i * (nA + 1) + j, b = a + 1, c = a + nA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEgg', new THREE.Float32BufferAttribute(egg, 4));
  g.setAttribute('aEgg2', new THREE.Float32BufferAttribute(egg2, 3));
  g.setAttribute('aEgg3', new THREE.Float32BufferAttribute(egg3, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let _shell: THREE.MeshPhysicalMaterial | null = null;
/**
 * Eggshell: matte, pored calcite outside (a brown egg, with its freckles and chalky spots); inside,
 * the pale membrane, wet and glossy low down where some white was left behind.
 */
export function shellMaterial(): THREE.MeshPhysicalMaterial {
  if (_shell) return _shell;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.62, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06 });
  return (_shell = patch(m, {
    key: 'shell',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} float shlWet;`,
    color: `{
      vec4 f = crumbN(vObj, 1.1, 0.0), s = crumbN(vObj, 4.7, 0.3);
      float m2 = crumbN(vObj, 17.0, 0.0).a;
      // outside: the brown is pigment laid on last, so it is uneven; darker freckles, a few chalky spots, pores
      vec3 outer = mix(${lin(198, 140, 96)}, ${lin(214, 160, 116)}, m2);
      outer = mix(outer, ${lin(150, 96, 62)}, 0.75 * smoothstep(0.74, 0.8, s.b) * step(0.45, s.a));
      outer = mix(outer, ${lin(228, 196, 164)}, 0.7 * smoothstep(0.8, 0.86, s.g) * step(s.a, 0.5));
      outer *= 1.0 - 0.1 * smoothstep(0.6, 0.72, f.b);
      // inside: the membrane, off-white; the white left in the bottom of the cup lies wet and a little grey
      shlWet = gl_FrontFacing ? 0.0 : 1.0 - smoothstep(3.0, 11.0, vObj.y + (m2 - 0.5) * 9.0);
      vec3 inner = mix(${lin(238, 230, 214)} * (0.95 + 0.08 * m2), ${lin(226, 228, 222)}, shlWet * 0.8);
      diffuseColor.rgb = gl_FrontFacing ? outer : inner;
    }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.12, shlWet);',
    lit: `#ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= shlWet; clearcoatSpecularDirect *= shlWet;
    #endif`,
    wrap: { amount: '0.4', tint: 'vec3(1.0, 0.9, 0.8)' },
  }));
}

let _membrane: THREE.MeshPhysicalMaterial | null = null;
/** The shell membrane where it shows past the broken edge: a thin, translucent off-white skin. */
export function membraneMaterial(): THREE.MeshPhysicalMaterial {
  if (_membrane) return _membrane;
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(244, 238, 224), roughness: 0.3, side: THREE.DoubleSide, transparent: true, depthWrite: false, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  return (_membrane = patch(m, {
    key: 'shellmembrane',
    shared: 'varying float vMem;',
    vertexPars: 'attribute float aMem;',
    vertex: 'vMem = aMem;',
    final: 'diffuseColor.a = clamp(vMem, 0.0, 1.0) * 0.82;',
    wrap: { amount: '0.7', tint: 'vec3(1.0, 0.95, 0.88)' },
  }));
}

/** Where a half shell broke: the fraction of the pole-to-pole arc at angle th. Straight runs between corners (shell snaps in facets), a deep notch or two. */
function breakLine(seed: number): (th: number) => number {
  const r = rng(seed * 31 + 7);
  const n = 9 + Math.floor(r() * 5), at: number[] = [], e: number[] = [];
  for (let i = 0; i < n; i++) { at.push(((i + 0.15 + 0.7 * r()) / n) * Math.PI * 2); e.push(0.5 + 0.13 * r() + (r() < 0.22 ? -0.13 : 0) + (r() < 0.15 ? 0.1 : 0)); }
  return (th: number) => {
    const t = ((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let i = 0;
    while (i < n && at[i] <= t) i++;
    const i0 = (i - 1 + n) % n, i1 = i % n;
    const a0 = at[i0] - (i === 0 ? Math.PI * 2 : 0), a1 = at[i1] + (i === n ? Math.PI * 2 : 0);
    const f = (t - a0) / (a1 - a0);
    return e[i0] + (e[i1] - e[i0]) * f + 0.012 * (fbm2(Math.cos(th) * 14, Math.sin(th) * 14, 2, seed + 1) - 0.5);
  };
}
const SHELL_A = 21.5; // semi-axis across: an egg about 43 x 56 mm
function shellPoint(which: number, th: number, ph: number, inset: number, out: number[]) {
  const b = which ? 30 : 26;
  const rr = (SHELL_A - inset) * Math.sin(ph) * (1 + (which ? -0.06 : 0.04) * Math.cos(ph));
  out[0] = rr * Math.cos(th); out[1] = b - (b - inset) * Math.cos(ph); out[2] = rr * Math.sin(th);
}

/** Half an eggshell, broken edge up, standing on y = 0. `which` 0 = the blunt end, 1 = the pointed end. */
export function halfShellGeometry(seed: number, which = 0, nu = 96, nv = 28): THREE.BufferGeometry {
  const edge = breakLine(seed), pos: number[] = [], idx: number[] = [], o3 = [0, 0, 0];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu) * Math.PI * 2;
      shellPoint(which, th, (j / nv) * edge(th) * Math.PI, 0, o3); // from the pole up to the break
      pos.push(o3[0] * MM, o3[1] * MM, o3[2] * MM);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i, q = p + 1, s = p + nu + 1, t = s + 1;
      idx.push(p, s, q, q, s, t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The membrane of the same half shell (same seed): it lines the last few millimetres below the break and hangs past it in torn flaps. */
export function shellMembraneGeometry(seed: number, which = 0, nu = 96): THREE.BufferGeometry {
  const edge = breakLine(seed), pos: number[] = [], mem: number[] = [], idx: number[] = [], o3 = [0, 0, 0];
  const NV = 7, b = which ? 30 : 26;
  for (let j = 0; j <= NV; j++)
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu) * Math.PI * 2, e = edge(th) * Math.PI;
      // a flap is as long as it tore: most of the rim has none
      const L = 6.5 * smooth(0.56, 0.8, fbm2(Math.cos(th) * 1.9 + seed, Math.sin(th) * 1.9, 2, seed + 4)) * (0.6 + 0.8 * fbm2(Math.cos(th) * 7, Math.sin(th) * 7, 2, seed + 5));
      const f = j / NV;
      if (j <= 2) {
        shellPoint(which, th, e - ((2 - j) * 1.6) / b, 0.3, o3);
        mem.push(j === 0 ? 0 : 1);
      } else {
        // past the break: it leans in and droops
        const s = ((j - 2) / (NV - 2)) * L;
        shellPoint(which, th, e + (s * 0.55) / b, 0.3 + s * 0.42 + 0.03 * s * s, o3);
        o3[1] -= 0.035 * s * s;
        mem.push(L > 0.4 ? 1 - 0.5 * f * (fbm2(th * 9, s * 0.7, 2, seed + 6) > 0.5 ? 1 : 0) : 0);
      }
      pos.push(o3[0] * MM, o3[1] * MM, o3[2] * MM);
    }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i, q = p + 1, s = p + nu + 1, t = s + 1;
      idx.push(p, s, q, q, s, t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aMem', new THREE.Float32BufferAttribute(mem, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Chips that flew off when the eggs were cracked: `n` small curved shards lying within `spread` mm, one geometry. */
export function shellChipsGeometry(seed: number, n = 9, spread = 34): THREE.BufferGeometry {
  const r = rng(seed * 17 + 3), pos: number[] = [], idx: number[] = [];
  for (let c = 0; c < n; c++) {
    const size = 0.05 + 0.13 * r() * r(), k = 5 + Math.floor(r() * 3), yaw = r() * 6.283, up = r() < 0.6 ? 1 : -1;
    const ang = r() * 6.283, rad = spread * Math.sqrt(r()), cx = Math.cos(ang) * rad, cz = Math.sin(ang) * rad;
    const base = pos.length / 3, rise = SHELL_A * (1 - Math.cos(size * 1.3));
    const put = (rho: number, phi: number) => {
      const x = SHELL_A * Math.sin(rho) * Math.cos(phi + yaw), z = SHELL_A * Math.sin(rho) * Math.sin(phi + yaw), y = SHELL_A * (1 - Math.cos(rho));
      pos.push((cx + x) * MM, (up > 0 ? y : rise - y) * MM + 0.00005, (cz + z) * MM);
    };
    put(0, 0);
    for (let ring = 1; ring <= 2; ring++)
      for (let i = 0; i < k; i++) put(size * (ring / 2) * (ring === 2 ? 0.7 + 0.6 * hash3(c, i, 1, seed) : 1), ((i + 0.3 * hash3(c, i, 2, seed)) / k) * 6.283);
    for (let i = 0; i < k; i++) {
      const a = base + 1 + i, b2 = base + 1 + ((i + 1) % k), c2 = a + k, d = b2 + k;
      idx.push(base, a, b2, a, c2, b2, b2, c2, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface Shells { group: THREE.Group; tris: number; radius: number }
/**
 * The shells of the two eggs as they are left on the table: four halves (one sitting in another, as
 * people stack them), each with its membrane, and the chips around them. Stands on y = 0, centred
 * on the origin, within `radius` mm.
 */
export function buildShells(o: { seed?: number; lod?: number } = {}): Shells {
  const seed = o.seed ?? 3, lod = o.lod ?? 0, group = new THREE.Group();
  let tris = 0;
  const nu = lod === 0 ? 96 : 40, nv = lod === 0 ? 28 : 10;
  // x, z (mm), yaw, lean (rad, tipped over towards its broken edge), which end, lift (mm, the one stacked in another)
  const lay: number[][] = [[-17, 2, 0.4, 0.5, 0, 0], [-16, 3, 1.3, 0.62, 1, 5.5], [19, 12, 2.6, 1.15, 0, 0], [9, -19, 4.4, 0.85, 1, 0]];
  const v = new THREE.Vector3();
  lay.forEach(([x, z, yaw, lean, which, lift], i) => {
    const g = halfShellGeometry(seed + i * 5 + which, which, nu, nv);
    const m = new THREE.Mesh(g, shellMaterial());
    const holder = new THREE.Group();
    holder.add(m);
    tris += triCount(g);
    if (lod === 0) {
      const mg = shellMembraneGeometry(seed + i * 5 + which, which, nu);
      const mm = new THREE.Mesh(mg, membraneMaterial());
      mm.userData.noShadow = true;
      mm.renderOrder = 2;
      holder.add(mm);
      tris += triCount(mg);
    }
    holder.rotation.set(lean, yaw, 0, 'YXZ');
    holder.updateMatrix();
    // rest it on the table: lower it until its lowest point touches
    const p = g.attributes.position as THREE.BufferAttribute;
    let lo = 9;
    for (let k = 0; k < p.count; k += 3) lo = Math.min(lo, v.fromBufferAttribute(p, k).applyMatrix4(holder.matrix).y);
    holder.position.set(x * MM, -lo + lift * MM, z * MM);
    m.userData.noReceive = true;
    group.add(holder);
  });
  if (lod === 0) {
    const cg = shellChipsGeometry(seed + 9, 10, 36);
    const cm = new THREE.Mesh(cg, shellMaterial());
    cm.userData.noReceive = true;
    group.add(cm);
    tris += triCount(cg);
  }
  return { group, tris, radius: 40 };
}
