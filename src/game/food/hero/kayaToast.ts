import * as THREE from 'three';
import { breadMaterial, buildSlab, type Slab } from './bread';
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
}

const SL = { hx: 78, hz: 48, t: 12.5 }; // the slice; pieces are x in [0, 58], cut at x = 0
const KAYA_T = 0.5, BUTTER_T = 3.6;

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
      vec3 cold = ${lin(250, 230, 150)}, melted = ${lin(244, 196, 64)};
      diffuseColor.rgb = mix(cold, melted, butMelt * 0.85) * (0.95 + 0.1 * n.a);
    }`,
    rough: 'roughnessFactor = mix(0.42, 0.12, butMelt);',
    wrap: { amount: '0.7', tint: 'vec3(1.0, 0.85, 0.45)' },
    lit: `#ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= butMelt; clearcoatSpecularDirect *= butMelt;
    #endif`,
  }));
}

/** Kaya: coconut-egg jam. Translucent brown with a green cast from pandan, glossy, with fine curds. */
export function kayaMaterial(): THREE.MeshPhysicalMaterial {
  if (_kaya) return _kaya;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(150, 104, 36), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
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
      vec3 thin = ${lin(222, 156, 54)}, thick = ${lin(172, 104, 30)}, green = ${lin(140, 126, 40)};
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

/** One half sandwich. Local frame: x 0..58 from the cut face, z -48..48, y = 0 at its underside. */
function buildPiece(seed: number, grill: number, res: number, under?: (x: number, z: number) => number): Piece {
  const r = rng(seed);
  const group = new THREE.Group();
  const mat = breadMaterial();
  const base = { ...SL, x0: 0, x1: SL.hx, z0: -SL.hz, z1: SL.hz };
  // two or three pats near the cut, where they were laid before the knife came down
  const pats: Pat[] = [];
  const n = 2 + (r() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) pats.push({ x: 10 + r() * 14, z: -SL.hz + 12 + ((2 * SL.hz - 24) * (i + 0.5)) / n + (r() - 0.5) * 8, w: 28 + r() * 8, d: (2 * SL.hz - 30) / n - 4 - r() * 6, rot: (r() - 0.5) * 0.35 });
  const followUnder = (x: number, z: number) => (under ? under(x, z) : 0);
  const burn = { side: 'z0' as const, amount: 0.25 + r() * 0.3 };
  const lower = buildSlab({ ...base, burn, res, resY: Math.min(res, 0.6), seed: seed * 7 + 1, toastTop: 0.36, toastBottom: 0.56 + r() * 0.1, grillBottom: grill, grillAngle: 0.08, bow: under ? 0.3 : 0.5, lift: followUnder, squash: 0.06 });
  const yLower = SL.t / 2;
  const fill = (x: number, z: number) => KAYA_T * 0.6 + BUTTER_T * patLift(pats, x, z) * (0.9 + 0.1 * fbm2(x * 0.03, z * 0.03, 2, seed)) * (0.7 + 0.3 * smooth(0, 14, x));
  const upperLift = (x: number, z: number) => followUnder(x, z) * 0.7 + fill(x, z) - 0.9 * Math.exp(-x / 5); // pinched towards the cut
  const upper = buildSlab({ ...base, burn, res, resY: Math.min(res, 0.6), seed: seed * 7 + 2, toastTop: 0.46 + r() * 0.3, toastBottom: 0.36, grillTop: grill, grillAngle: -0.06 + r() * 0.1, bow: 0.9, lift: upperLift, squash: 0.1 });
  const yUpper = yLower + SL.t - 0.4;
  const lowerM = new THREE.Mesh(lower.geometry, mat), upperM = new THREE.Mesh(upper.geometry, mat);
  lowerM.position.y = yLower * MM;
  upperM.position.y = yUpper * MM;
  group.add(lowerM, upperM);
  let tris = lower.tris + upper.tris;

  // kaya: spread over the lower slice, a little short of the crust, squeezed out at the cut
  const kw = SL.hx - 3, kd = 2 * SL.hz - 7;
  const kaya = softBox(kw, KAYA_T * 1.25, kd, 0.5, res * 2.4, 0.35, seed + 11, 0.3, (p) => {
    const x = p.x + kw / 2 - 1.5; // slice x
    const front = Math.exp(-Math.max(0, x) / 2.2);
    const ooze = fbm2(p.z * 0.16, 1.3, 3, seed + 3);
    p.x -= front * (0.2 + 1.3 * smooth(0.42, 0.75, ooze));                 // bulges out of the cut
    p.y -= front * smooth(0.6, 0.85, ooze) * 0.9 * Math.max(0, -p.x - kw / 2 + 1.2); // and sags a little down the face
    // spread unevenly: in places the knife left almost nothing
    p.y *= 0.25 + 1.5 * smooth(0.3, 0.7, fbm2(p.z * 0.07 + 5, x * 0.07, 2, seed + 4));
    p.y += followUnder(x, p.z) + lower.topAt(x, p.z) - SL.t / 2 - 0.9 * Math.exp(-Math.max(0, x) / 5) * 0.4;
  });
  const kayaM = new THREE.Mesh(kaya, kayaMaterial());
  kayaM.position.set((kw / 2 - 1.5) * MM, (yLower + SL.t / 2 + KAYA_T * 0.45) * MM, 0);
  group.add(kayaM);
  tris += triCount(kaya);

  // butter pats: cold slabs, corners softened, the faces against the toast melted
  for (const p of pats) {
    const seedP = seed * 13 + pats.indexOf(p);
    const bx = p.x - 7.5 - r() * 3; // slid towards the cut: the front of the pat shows, sometimes proud of the bread
    const g = softBox(p.w, BUTTER_T * 1.2, p.d * 0.62, 1.75, Math.max(0.45, res), 1.5, seedP, 0.2, (v) => {
      // squeezed thinner where the knife pressed, bulging at the exposed end
      const fx = v.x + p.w / 2;
      v.y *= 1 - 0.45 * Math.exp(-fx / 7);
      v.z *= 1 - 0.35 * Math.exp(-fx / 5) * fbm2(v.z * 0.05 + 2, 1.7, 2, seedP + 2); // the squeezed-out end narrows into lobes
      v.x -= 2.4 * Math.exp(-fx / 3) * fbm2(v.z * 0.18, v.y * 0.3, 2, seedP);
      v.y -= 1.2 * Math.exp(-fx / 2.5) * smooth(0.45, 0.8, fbm2(v.z * 0.2, 3.1, 2, seedP + 1)); // a melted lip drooping over the lower slice
    });
    const pa = g.attributes.position as THREE.BufferAttribute;
    const melt = new Float32Array(pa.count);
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / MM, x = pa.getX(i) / MM + p.w / 2;
      // melted where it meets toast above and below, least at the cold exposed end's middle
      melt[i] = Math.min(1, 0.35 + smooth(0.3, 1.5, Math.abs(y)) * 0.6 + 0.5 * fbm3(pa.getX(i) * 300, y, pa.getZ(i) * 300, 2, seedP) + (x < 4 ? 0.2 : 0));
    }
    g.setAttribute('aMelt', new THREE.BufferAttribute(melt, 1));
    const m = new THREE.Mesh(g, butterMaterial());
    m.rotation.y = -p.rot;
    m.position.set((bx + p.w / 2 - 4) * MM, (yLower + SL.t / 2 + KAYA_T * 0.7 + BUTTER_T / 2 + followUnder(p.x, p.z)) * MM, p.z * MM);
    group.add(m);
    tris += triCount(g);
    if (res < 1.2 && r() < 0.6) {
      const dg = puddleGeometry(2.4 + r() * 2.0, seedP + 3, 0.5);
      const dm = new THREE.Mesh(dg, meltedButterMaterial());
      dm.rotation.set(0, 0, Math.PI / 2);      // lying on the cut face, which looks towards -x
      dm.scale.set(1.4, 1, 0.8);
      dm.position.set(-0.45 * MM, (yLower + SL.t / 2 - 3.5 - r() * 2) * MM, (p.z + (r() - 0.5) * 6) * MM);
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
function buildCrumbs(seed: number, area: (r: () => number) => [number, number, number] | null, count: number): { meshes: THREE.InstancedMesh[]; tris: number } {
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
    const dough = new Float32Array(p.count * 3), info = new Float32Array(p.count * 4), bake = new Float32Array(p.count * 3);
    const flat = toasted ? 0.2 : 0.7;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 0.55 + 0.9 * fbm3(x * 1.3 + k * 7, y * 1.3, z * 1.3, 3, seed + k);
      x *= n; y *= n * flat; z *= n * (0.7 + 0.3 * k / KINDS);
      p.setXYZ(i, x * MM, y * MM, z * MM);
      dough[i * 3] = x * 2 + k * 31; dough[i * 3 + 1] = y * 2 + 9; dough[i * 3 + 2] = z * 2 + k * 17;
      info[i * 4] = toasted ? Math.max(0, (0.3 - y) * 0.5) : 2.5; info[i * 4 + 1] = 99; info[i * 4 + 2] = 0.7; info[i * 4 + 3] = 99;
      bake[i * 3] = toasted ? 0.42 + 0.1 * k : 0.06;
    }
    g.computeVertexNormals();
    g.setAttribute('aDough', new THREE.BufferAttribute(dough, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    g.setAttribute('aBake', new THREE.BufferAttribute(bake, 3));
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
  const res = lod === 0 ? 0.5 : 1.6;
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
  const a = buildPiece(seed * 10 + 1, grill, lod === 0 ? 0.9 : 2.2);
  const c = buildPiece(seed * 10 + 3, grill, lod === 0 ? 0.9 : 2.2);
  // what the upper pieces lie on: the top of the piece below, about its mean
  const restOn = (p: Piece, dx: number, dz: number) => (x: number, z: number) => (p.top.topAt(x + dx, z + dz) - p.height) * 0.8;
  const b = buildPiece(seed * 10 + 2, grill, res, restOn(a, 16, -5));
  const d = buildPiece(seed * 10 + 4, grill, res, restOn(c, 14, -3));
  place(a, -52, 13, 0, 0.11);
  place(b, -44, -6, a.height + 0.4, -0.14, 0.022, 0.03);
  place(c, 50, 5, 0, -0.06);
  place(d, 55, -11, c.height + 0.3, 0.1, -0.02, -0.035);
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
    // butter that has run out of the lower pieces onto the plate
    for (const [x, z, rad, sd] of [[-24, 53, 10, 3], [50, 46, 7, 8]] as const) {
      const g = puddleGeometry(rad, seed + sd);
      const m = new THREE.Mesh(g, meltedButterMaterial());
      m.position.set(x * MM, 0, z * MM);
      m.userData.noShadow = true;
      m.renderOrder = 2;
      group.add(m);
      tris += triCount(g);
    }
  }
  group.rotation.y = 0;
  return { group, tris, radius: 100 };
}
