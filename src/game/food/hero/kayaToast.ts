import * as THREE from 'three';
import { breadMaterial, buildSlab, raggedOutline, type Slab } from './bread';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { lin, linColor, patch } from './heroMaterial';
import { fbm2, fbm3, rng, smooth } from './noise';
import { MM, softBox, triCount } from './shapes';

// Kaya butter toast as served: two sandwiches of thin toasted white bread, each spread with kaya
// and laid with pats of cold butter, cut in half and stacked two high in a row of two.
// Sizes from Kaya_toast_on_a_plate.jpg (2020-10-18) against its plate: pieces about 96 x 78 mm,
// slices 12 to 13 mm thick, a sandwich 26 to 30 mm high.

export interface KayaToastOpts {
  /** grill-bar char on the outer faces, 0 (griddle toast, as in the plate photograph) to 1 (charcoal grill) */
  grill?: number;
  /** 0 hero, 1 near (2 m), 2 far */
  lod?: number;
  seed?: number;
  /** mid-meal: one of the top pieces has been bitten and put back askew */
  eaten?: boolean;
}

const SL = { hx: 78, hz: 48, t: 12.8 }; // the slice; pieces are x in [0, 58], cut at x = 0
const KAYA_T = 0.5, BUTTER_T = 4.6;

interface Pat { x: number; z: number; w: number; d: number; rot: number }

/** How much the top slice of a sandwich is held up at a point: butter pats with the bread bridging between. */
function patLift(pats: Pat[], x: number, z: number): number {
  let h = 0;
  for (const p of pats) {
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    const lx = (x - p.x) * c + (z - p.z) * s, lz = -(x - p.x) * s + (z - p.z) * c;
    const dx = Math.max(0, Math.abs(lx) - p.w / 2), dz = Math.max(0, Math.abs(lz) - p.d / 2);
    h = Math.max(h, 1 - smooth(0, 22, Math.hypot(dx, dz)));
  }
  return h;
}

let _butter: THREE.MeshPhysicalMaterial | null = null, _kaya: THREE.MeshPhysicalMaterial | null = null, _melt: THREE.MeshPhysicalMaterial | null = null;

/** Melted butter run out on the plate: a clear yellow film, thicker (deeper yellow) in the middle. */
export function meltedButterMaterial(): THREE.MeshPhysicalMaterial {
  if (_melt) return _melt;
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(252, 216, 72), roughness: 0.06, transparent: true, opacity: 0.7, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false });
  m.userData.mirror = true;
  return (_melt = patch(m, {
    key: 'meltedButter',
    shared: 'varying float vThick;',
    vertexPars: 'attribute float aThick;',
    vertex: 'vThick = aThick;',
    final: 'diffuseColor.a = clamp(0.12 + 0.75 * vThick, 0.0, 0.9);',
  }));
}

/** A puddle: a thin film with an uneven edge, `r` mm across, lying on y = 0. */
export function puddleGeometry(r: number, seed: number, thick = 0.5): THREE.BufferGeometry {
  const rings = 10, seg = 56;
  const pos: number[] = [0, thick * MM, 0], th: number[] = [1], idx: number[] = [];
  for (let i = 1; i <= rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, t = i / rings;
      const rr = r * t * (0.55 + 0.9 * fbm2(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, 3, seed));
      const h = thick * Math.sqrt(Math.max(0, 1 - t * t * t));
      pos.push(Math.cos(a) * rr * MM, (h + 0.02) * MM, Math.sin(a) * rr * MM);
      th.push(1 - t * t);
    }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j);
  for (let i = 1; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = 1 + (i - 1) * seg + j, b = 1 + (i - 1) * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aThick', new THREE.Float32BufferAttribute(th, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cold butter: waxy, pale, a wet melted skin where it touches warm toast (vertex attribute aMelt 0..1). */
export function butterMaterial(): THREE.MeshPhysicalMaterial {
  if (_butter) return _butter;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(250, 226, 128), roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2, sheen: 0.6, sheenRoughness: 0.6, sheenColor: linColor(255, 240, 170), specularIntensity: 0.6 });
  return (_butter = patch(m, {
    key: 'butter',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj; varying float vMelt;',
    vertexPars: 'attribute float aMelt;',
    vertex: 'vObj = position * 1000.0; vMelt = aMelt;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} float butMelt;`,
    color: `{
      vec4 n = crumbN(vObj, 9.0, 0.0);
      vec4 n2 = crumbN(vObj, 37.0, 0.3);
      butMelt = clamp(vMelt + (n2.a - 0.5) * 0.5, 0.0, 1.0);
      // melted butter is clearer, deeper yellow; cold butter is chalky and pale
      vec3 cold = ${lin(255, 238, 164)}, melted = ${lin(248, 204, 70)};
      diffuseColor.rgb = mix(cold, melted, smoothstep(0.35, 1.0, butMelt)) * (0.95 + 0.1 * n.a);
    }`,
    rough: 'roughnessFactor = mix(0.5, 0.1, smoothstep(0.3, 0.9, butMelt));',
    wrap: { amount: '0.95', tint: 'vec3(1.0, 0.9, 0.62)' },
    lit: `#ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= butMelt; clearcoatSpecularDirect *= butMelt;
    #endif`,
  }));
}

/** Kaya: coconut-egg jam. Translucent brown with a green cast from pandan, glossy, with fine curds. */
export function kayaMaterial(): THREE.MeshPhysicalMaterial {
  if (_kaya) return _kaya;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(150, 104, 36), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12, specularIntensity: 0.6 });
  return (_kaya = patch(m, {
    key: 'kaya',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform mat3 normalMatrix; vec3 kayaG;`,
    color: `{
      float a = crumbN(vObj, 5.0, 0.0).a, b = crumbN(vObj, 1.3, 0.4).a, c = crumbN(vObj, 23.0, 0.7).a;
      const float E = 0.08;
      kayaG = vec3(crumbN(vObj + vec3(E, 0., 0.), 1.3, 0.4).a, crumbN(vObj + vec3(0., E, 0.), 1.3, 0.4).a, crumbN(vObj + vec3(0., 0., E), 1.3, 0.4).a) - b;
      vec3 thin = ${lin(206, 128, 30)}, thick = ${lin(128, 66, 14)}, green = ${lin(120, 104, 26)};
      vec3 col = mix(thin, thick, smoothstep(0.3, 0.75, a * 0.6 + c * 0.5));
      col = mix(col, green, 0.22 * c);
      diffuseColor.rgb = col * (0.85 + 0.3 * b);
    }`,
    rough: 'roughnessFactor = 0.34;',
    normal: `{ vec3 g = normalMatrix * kayaG; g -= dot(g, normal) * normal; normal = normalize(normal - g * 2.5); }`,
    wrap: { amount: '0.6', tint: 'vec3(1.0, 0.7, 0.3)' },
  }));
}

interface Piece { group: THREE.Group; top: Slab; height: number; tris: number }
interface PieceOpts {
  /** what it lies on: extra height at a point of the piece (mm) */
  under?: (x: number, z: number) => number;
  /** a mouthful taken out of the far corner of the cut side */
  bitten?: boolean;
  /** leave the pools and runs of melted butter off (near level) */
  plain?: boolean;
  /** the crust left on one end (and scorched), as on the outer ends of the photographed stack */
  crustEnd?: boolean;
}

/**
 * One half sandwich. Local frame: x 0..78 from the cut face, z -48..48, y = 0 at its underside.
 * Two thin slices cut together by one knife stroke (they share an outline), the upper one slipped
 * and turned a little on the butter; the crust trimmed off, so every side is a torn cut.
 */
function buildPiece(seed: number, grill: number, res: number, o: PieceOpts = {}): Piece {
  const r = rng(seed);
  const group = new THREE.Group();
  const mat = breadMaterial();
  const base = { ...SL, x0: 0, x1: SL.hx, z0: -SL.hz, z1: SL.hz, noCrust: true, crustOn: [false, false, !!o.crustEnd, false] as [boolean, boolean, boolean, boolean] };
  const LZ = 2 * SL.hz;
  const under = o.under;
  const outline = raggedOutline(seed, { wave: 1, tear: 1.2, bites: o.bitten ? [{ side: 0, at: LZ * 0.7, r: 13, n: 3 }] : [] });
  const cutX = (z: number) => outline(0, z + SL.hz, LZ);
  // butter: one or two thick cold slabs laid near the cut before the knife came down
  const pats: Pat[] = [];
  const n = o.bitten ? 1 : 1 + (r() < 0.65 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const zc = o.bitten ? -SL.hz + 26 + r() * 6 : -SL.hz + 14 + ((LZ - 28) * (i + 0.5)) / n + (r() - 0.5) * 10;
    const pw = 28 + r() * 9;
    pats.push({ x: cutX(zc) + pw / 2 + (i === 0 ? 0.5 : 7) + r() * 2.5, z: zc, w: pw, d: Math.min(34, (LZ - 30) / n - 2 - r() * 5), rot: (r() - 0.5) * 0.5 });
  }
  const followUnder = (x: number, z: number) => (under ? under(x, z) : 0);
  const nearPat = (x: number, z: number, reach: number) => {
    let h = 0;
    for (const p of pats) {
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      const lx = (x - p.x) * c + (z - p.z) * s, lz = -(x - p.x) * s + (z - p.z) * c;
      h = Math.max(h, 1 - smooth(0, reach, Math.hypot(Math.max(0, Math.abs(lx) - p.w / 2), Math.max(0, Math.abs(lz) - p.d / 2))));
    }
    return h;
  };
  // kaya: a thin smear from a knife, thick in strokes, almost nothing in places, short of some edges
  const smear = (x: number, z: number) => {
    const edge = Math.min(x - cutX(z) + 4, SL.hx - x, z + SL.hz, SL.hz - z);
    const reach = smooth(-1, 5 + 7 * fbm2(x * 0.05 + 2, z * 0.05, 2, seed + 71), edge);
    const stroke = smooth(0.22, 0.6, fbm2(x * 0.03 + z * 0.05, z * 0.11 - x * 0.02, 3, seed + 72));
    return reach * (0.25 + 0.75 * stroke);
  };
  const burn = { side: 'z0' as const, amount: o.crustEnd ? 0.4 + r() * 0.25 : 0.1 + r() * 0.2 };
  const sq: [number, number, number, number] = [0.08, 0.03, 0.04, 0.04];
  const lower = buildSlab({
    ...base, outline, burn, res, resY: res > 1.2 ? 1.6 : Math.min(res, 0.6), seed: seed * 7 + 1, toastTop: 0.16, toastBottom: (grill > 0.5 ? 0.12 : 0.56) + r() * 0.1, grillBottom: grill, grillAngle: 0.08,
    bow: under ? 0.3 : 0.4, lift: followUnder, squashSides: sq, twist: (r() - 0.5) * 0.8,
    inner: 1, soak: (x, z) => [smear(x, z), Math.max(nearPat(x, z, 9), 0.9 * nearPat(x, z, 3) * smooth(9, 0, x - cutX(z)))],
  });
  const yLower = SL.t / 2;
  const fill = (x: number, z: number) => KAYA_T * 0.4 + BUTTER_T * 0.55 * patLift(pats, x, z) * (0.9 + 0.1 * fbm2(x * 0.03, z * 0.03, 2, seed));
  const upperLift = (x: number, z: number) => followUnder(x, z) * 0.7 + fill(x, z) + lower.topAt(x, z) - SL.t / 2;
  const upper = buildSlab({
    ...base, outline, burn, res, resY: res > 1.2 ? 1.6 : Math.min(res, 0.6), seed: seed * 7 + 2, toastTop: (grill > 0.5 ? 0.1 : 0.6) + r() * (grill > 0.5 ? 0.08 : 0.18), toastBottom: 0.16, grillTop: grill, grillAngle: -0.06 + r() * 0.1,
    bow: 0.7, lift: upperLift, squashSides: [0.13, 0.04, 0.05, 0.05], twist: (r() - 0.5) * 1.0, relief: 0.7,
    inner: -1, soak: (x, z) => [0.55 * smear(x + 2, z - 1), nearPat(x, z, 7)],
  });
  const yUpper = yLower + SL.t - 0.9;
  const lowerM = new THREE.Mesh(lower.geometry, mat), upperM = new THREE.Mesh(upper.geometry, mat);
  lowerM.position.y = yLower * MM;
  // the upper slice slipped on the butter under the knife
  const slipX = (r() - 0.35) * 4.5, slipZ = (r() - 0.5) * 7, slipR = (r() - 0.5) * 0.09;
  upperM.position.set(slipX * MM, yUpper * MM, slipZ * MM);
  upperM.rotation.y = slipR;
  group.add(lowerM, upperM);
  let tris = lower.tris + upper.tris;
  const lowerTop = (x: number, z: number) => yLower + lower.topAt(x, z) + followUnder(x, z);

  // kaya squeezed to the cut: a glistening bead along parts of it (the rest is in the crumb: bread.ts soak)
  if (!o.bitten) {
    const kd = LZ - 10;
    const kaya = softBox(6, 1.0, kd, 0.7, Math.max(0.5, res * 1.6), 0.3, seed + 11, 0.3, (p) => {
      const z = p.z, there = smooth(0.46, 0.66, fbm2(z * 0.09, 1.3, 3, seed + 3));
      const x = p.x + 3; // 0 at the front of the bead
      p.y *= 0.15 + 0.85 * there * (0.5 + 0.5 * smooth(7, 0, x));
      p.x = cutX(z) - 0.3 - 1.1 * there * fbm2(z * 0.3, 2.2, 2, seed + 4) + x * 0.9;
      p.y += lowerTop(Math.max(0, p.x), z) + 0.25 - 0.8 * there * smooth(1.5, 0, x) * fbm2(z * 0.2, 5.1, 2, seed + 5); // sagging over the lip
    });
    const kayaM = new THREE.Mesh(kaya, kayaMaterial());
    group.add(kayaM);
    tris += triCount(kaya);
  }

  // butter: thick cold slabs, slumped and clear where they have melted against the toast
  for (const p of pats) {
    const seedP = seed * 13 + pats.indexOf(p);
    const g = softBox(p.w, BUTTER_T * 0.8, p.d, 1.6, Math.max(0.5, res * 0.9), 0.55, seedP, 0.16, (v) => {
      // distance in from the slab's edge: the rim has melted and slumped, the middle is still cold and square
      const e = Math.min(p.w / 2 - Math.abs(v.x), p.d / 2 - Math.abs(v.z));
      const keep = 0.3 + 0.7 * smooth(-1, 5 + 4 * fbm2(v.x * 0.1 + 3, v.z * 0.1, 2, seedP + 1), e);
      const fx = v.x + p.w / 2; // from the end at the cut
      v.y = -BUTTER_T / 2 + (v.y + BUTTER_T / 2) * keep * (1 - 0.3 * Math.exp(-fx / 6));
      // the melted rim spreads out as a skirt
      const spread = (1 - keep) * 2.6;
      v.x += Math.sign(v.x) * spread * smooth(p.w / 2 - 3, p.w / 2, Math.abs(v.x));
      v.z += Math.sign(v.z) * spread * smooth(p.d / 2 - 3, p.d / 2, Math.abs(v.z));
      // the end at the cut is squeezed out in lobes and hangs over the lower slice
      const lobe = fbm2(v.z * 0.07, 3.1, 2, seedP + 2);
      v.x -= 2.0 * Math.exp(-fx / 3.5) * lobe;
      v.y -= 0.9 * Math.exp(-fx / 2.2) * smooth(0.4, 0.75, lobe);
    });
    const pa = g.attributes.position as THREE.BufferAttribute;
    const melt = new Float32Array(pa.count);
    const c = Math.cos(p.rot), sn = Math.sin(p.rot);
    for (let i = 0; i < pa.count; i++) {
      const lx = pa.getX(i) / MM, ly = pa.getY(i) / MM, lz = pa.getZ(i) / MM;
      const e = Math.min(p.w / 2 - Math.abs(lx), p.d / 2 - Math.abs(lz));
      // melted at the rim and against the toast above and below; cold in the heart
      melt[i] = Math.min(1, Math.max(0, 1 - smooth(0, 6, e) * 0.85 + 0.25 * smooth(0.6, 1.8, Math.abs(ly)) + 0.5 * (fbm3(lx * 0.3, ly, lz * 0.3, 2, seedP) - 0.5)));
      // into the piece's frame, lying on the lower slice
      const x = p.x + lx * c - lz * sn, z = p.z + lx * sn + lz * c;
      pa.setXYZ(i, x * MM, (ly + BUTTER_T / 2 + lowerTop(Math.max(0, x), z) + KAYA_T * 0.3) * MM, z * MM);
    }
    g.computeVertexNormals();
    g.setAttribute('aMelt', new THREE.BufferAttribute(melt, 1));
    const m = new THREE.Mesh(g, butterMaterial());
    group.add(m);
    tris += triCount(g);
    if (!o.plain && !under && r() < 0.8) {
      // what ran down the cut face has pooled on the plate
      const dg = puddleGeometry(5 + r() * 5, seedP + 3, 0.7);
      const dm = new THREE.Mesh(dg, meltedButterMaterial());
      dm.scale.set(0.8, 1, 1.5);
      dm.position.set((cutX(p.z) - 3 - r() * 2) * MM, 0, (p.z + (r() - 0.5) * 8) * MM);
      dm.userData.noShadow = true;
      dm.renderOrder = 2;
      group.add(dm);
      tris += triCount(dg);
    }
  }
  const height = yUpper + SL.t / 2;
  // shift so the piece's footprint is centred on its origin
  for (const c of group.children) c.position.x -= (SL.hx / 2) * MM;
  const top: Slab = { ...upper, topAt: (x, z) => yUpper + upper.topAt(x, z) };
  return { group, top, height, tris };
}

/** Crumbs: bits of crumb and flakes of toasted face, a handful of shapes instanced many times. */
export function buildCrumbs(seed: number, area: (r: () => number) => [number, number, number] | null, count: number): { meshes: THREE.InstancedMesh[]; tris: number } {
  const r = rng(seed);
  const meshes: THREE.InstancedMesh[] = [];
  let tris = 0;
  const KINDS = 5;
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  for (let k = 0; k < KINDS; k++) {
    const toasted = k >= 2;
    const g = new THREE.IcosahedronGeometry(1, toasted ? 1 : 2);
    g.deleteAttribute('uv');
    const p = g.attributes.position as THREE.BufferAttribute;
    const dough = new Float32Array(p.count * 3), info = new Float32Array(p.count * 4), bake = new Float32Array(p.count * 4);
    const flat = toasted ? 0.2 : 0.7;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 0.55 + 0.9 * fbm3(x * 1.3 + k * 7, y * 1.3, z * 1.3, 3, seed + k);
      x *= n; y *= n * flat; z *= n * (0.7 + 0.3 * k / KINDS);
      p.setXYZ(i, x * MM, y * MM, z * MM);
      dough[i * 3] = x * 2 + k * 31; dough[i * 3 + 1] = y * 2 + 9; dough[i * 3 + 2] = z * 2 + k * 17;
      info[i * 4] = toasted ? Math.max(0, (0.3 - y) * 0.5) : 2.5; info[i * 4 + 1] = 99; info[i * 4 + 2] = 0.7; info[i * 4 + 3] = 99;
      bake[i * 4] = toasted ? 0.42 + 0.1 * k : 0.06; bake[i * 4 + 3] = 1;
    }
    g.computeVertexNormals();
    g.setAttribute('aDough', new THREE.BufferAttribute(dough, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    g.setAttribute('aBake', new THREE.BufferAttribute(bake, 4));
    g.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
    const n = Math.round(count / KINDS);
    const im = new THREE.InstancedMesh(g, breadMaterial(), n);
    let made = 0;
    for (let i = 0; i < n * 4 && made < n; i++) {
      const at = area(r);
      if (!at) continue;
      // most crumbs are specks; a few are flakes several millimetres across
      const u = r();
      const s = (0.3 + 1.6 * u * u * u + (r() < 0.02 ? 3.0 : 0)) * at[2];
      eu.set((r() - 0.5) * 0.6, r() * 6.28, (r() - 0.5) * 0.6);
      m4.compose(ps.set(at[0] * MM, s * flat * 0.5 * MM, at[1] * MM), qt.setFromEuler(eu), sc.set(s, s, s));
      im.setMatrixAt(made++, m4);
    }
    im.count = made;
    im.instanceMatrix.needsUpdate = true;
    meshes.push(im);
    tris += triCount(g) * made;
  }
  return { meshes, tris };
}

export interface KayaToast {
  group: THREE.Group;
  tris: number;
  /** footprint radius on the plate (mm) */
  radius: number;
}

/**
 * The stack, standing on y = 0 (the plate's well), centred on the origin; the cut faces look
 * towards +z. Crumbs are scattered on the same plane within `plateR` mm.
 */
export function buildKayaToast(o: KayaToastOpts = {}): KayaToast {
  const seed = o.seed ?? 5, grill = o.grill ?? 0.75, lod = o.lod ?? 0;
  const res = lod === 0 ? 0.5 : 2.0;
  const group = new THREE.Group();
  let tris = 0;
  // the row: left stack and right stack, the right one a little further back
  const place = (p: Piece, x: number, z: number, y: number, yaw: number, tiltX = 0, tiltZ = 0) => {
    // piece frame (x from the cut, z along it) -> stack frame (cut faces to +z)
    const holder = new THREE.Group();
    p.group.rotation.y = Math.PI / 2;
    holder.add(p.group);
    holder.position.set(x * MM, y * MM, z * MM);
    holder.rotation.set(tiltX, yaw, tiltZ);
    group.add(holder);
    tris += p.tris;
  };
  const a = buildPiece(seed * 10 + 1, grill, lod === 0 ? 0.9 : 2.8, { plain: lod > 0, crustEnd: true });
  const c = buildPiece(seed * 10 + 3, grill, lod === 0 ? 0.9 : 2.8, { plain: lod > 0 });
  // what the upper pieces lie on: the top of the piece below, about its mean
  const restOn = (p: Piece, dx: number, dz: number) => (x: number, z: number) => (p.top.topAt(x + dx, z + dz) - p.height) * 0.8;
  const b = buildPiece(seed * 10 + 2, grill, res, { under: restOn(a, 5, -3), plain: lod > 0, crustEnd: true });
  const d = buildPiece(seed * 10 + 4, grill, res, { under: restOn(c, o.eaten ? 2 : 6, o.eaten ? 6 : -3), plain: lod > 0, bitten: !!o.eaten });
  place(a, -50, 8, 0, 0.05);
  place(b, -47, 3, a.height + 0.2, -0.07, 0.02, 0.025);
  place(c, 49, -3, 0, -0.04);
  if (o.eaten) place(d, 58, 9, c.height + 0.6, 0.42, 0.05, -0.04); // put back down after a bite, turned, its bitten side to the diner
  else place(d, 52, -9, c.height + 0.2, 0.08, -0.015, -0.03);
  if (lod === 0) {
    const cr = buildCrumbs(seed + 40, (r) => {
      // around the stack, thickest near it; none under it
      const ang = r() * Math.PI * 2, rad = 30 + 95 * Math.sqrt(r());
      const x = Math.cos(ang) * rad * 1.25 + 0, z = Math.sin(ang) * rad * 0.9 + 6;
      if (Math.abs(x) < 100 && z > -52 && z < 54) return null;
      if (Math.hypot(x, z) > 124) return null;
      const near = Math.max(0, 1 - (Math.max(Math.abs(x) - 100, 0) + Math.max(z - 54, -52 - z, 0)) / 45);
      if (r() > 0.25 + 0.75 * near) return null;
      return [x, z, 0.7 + 0.5 * near];
    }, 260);
    for (const m of cr.meshes) group.add(m);
    tris += cr.tris;
    // a few large ragged flakes of toasted skin, each its own torn scrap of slice
    const fr = rng(seed + 77);
    for (const [fx, fz] of [[38, 92], [-8, 84], [-34, 95], [86, 70], [-80, 78], [14, 104]] as const) {
      const w = 3 + fr() * 6, dd = 2.5 + fr() * 4;
      const fl = buildSlab({ hx: 40, hz: 40, t: 1.1 + fr() * 0.9, x0: 0, x1: w, z0: 0, z1: dd, res: 0.35, resY: 0.5, seed: seed * 3 + Math.round(fx), toastTop: 0.55 + fr() * 0.35, toastBottom: 0.05, noCrust: true, outline: raggedOutline(seed + Math.round(fz), { wave: 0.5, tear: 0.35 }), relief: 0.3, recess: 0.2, squash: 0.3, bow: 0, twist: 0.4 });
      const fm = new THREE.Mesh(fl.geometry, breadMaterial());
      fm.position.set(fx * MM, 0.9 * MM, fz * MM);
      fm.rotation.set((fr() - 0.5) * 0.5, fr() * 6.28, (fr() - 0.5) * 0.5);
      fm.userData.scatter = true;
      group.add(fm);
      tris += fl.tris;
    }
  }
  group.rotation.y = 0;
  return { group, tris, radius: 100 };
}
