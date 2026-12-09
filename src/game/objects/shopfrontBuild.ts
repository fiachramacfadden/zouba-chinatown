import * as THREE from 'three';
import { Mesher, ObjectLod, triCount, type Part } from './kit';
import { objectMaterial } from './materials';
import { addItem, type Bins } from './kioskGoods';
import { isShutterUv, newMeshers, roomFrame, services, shell, shutter, shutterTint, SHUT, type Q, type ShopfrontSpec } from './shopfront';
import { box, flat, SFR } from './shopfront';
import { SG, SW, stockShop, type Plan, type Slot } from './shopfrontStock';

/**
 * Assembles one shop front at one level of detail and gives it its materials.
 *
 * Light. The room is lit by its own tubes: every vertex carries how much of their light reaches
 * it (`slit.x`, 0..1) and how much sky it sees (`slit.y`: 1 on the five-foot way, falling off
 * into the room). The materials emit albedo x uSLit x slit.x and scale the scene's ambient and
 * environment light by slit.y, so a room is dark where the tubes do not reach instead of being
 * lit like the open street. No real lights are created.
 *
 * Levels: 0 hero (every item as geometry), 1 near (the structure with fewer segments, stock as
 * pictures on its shelves and boards), 2 far (boxes and pictures only).
 * Textures: `sfront` (structure, 2048), `sgoods` (printed matter, 2048 albedo with 1024 normal and
 * ORM), and for a souvenir shop the kiosk's `kfit`, `kgoods`, `ksoft`. On the low tier the half
 * size `.lo` copies of the first two are used and level 0 is never built.
 */
export interface ShopfrontGeometry {
  parts: { name: string; geometry: THREE.BufferGeometry; mat: MatKey }[];
  plan: Plan;
  count: Record<string, number>;
  /** places for people (local frame), for the crowd system */
  slots: Slot[];
  tris: number;
}
export type MatKey = 'front' | 'goods' | 'kfit' | 'kgoods' | 'ksoft' | 'kplush' | 'tube' | 'glass' | 'shadow' | 'spill';

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _l = new THREE.Vector3();
function addLight(g: THREE.BufferGeometry, sp: ShopfrontSpec): THREE.BufferGeometry {
  const rf = roomFrame(sp), P = g.attributes.position, N = g.attributes.normal;
  const out = new Float32Array(P.count * 2);
  const samples: THREE.Vector3[] = [];
  for (const [a, b] of rf.tubes) for (const t of [0.1, 0.5, 0.9]) samples.push(a.clone().lerp(b, t));
  const closed = sp.state === 'closed', half = sp.state === 'half';
  for (let i = 0; i < P.count; i++) {
    _p.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i);
    let e = 0;
    // the shutter's street face and everything in front of it gets none of the room's light when it is down
    const outside = _p.z > SHUT.zc - 0.01;
    if (!(outside && closed)) for (const s of samples) {
      _l.subVectors(s, _p);
      const d2 = _l.lengthSq();
      _l.normalize();
      e += Math.max(0, _n.dot(_l) * 0.75 + 0.25) / (1 + d2 / 1.6);
    }
    e = (e / Math.max(1, samples.length)) * 2.6;
    // light that has bounced round the room: no surface in it is left black
    if (!outside && !closed) e += 0.2;
    if (outside) e *= closed ? 0 : half ? 0.3 : Math.max(0.15, 1 - _p.z / 1.6);
    out[i * 2] = Math.min(1, e + 0.02);
    // sky: full outside, dying away inside; nearly none behind a closed shutter
    const inside = Math.max(0, -_p.z);
    let sky = _p.z >= 0 ? 1 : Math.exp(-inside / 1.15) * (0.75 + 0.25 * Math.max(0, _n.z));
    if (closed && _p.z < SHUT.zc - 0.01) sky *= 0.06;
    else if (half && _p.z < 0) sky *= 0.45;
    out[i * 2 + 1] = Math.max(0.03, Math.min(1, sky));
  }
  g.setAttribute('slit', new THREE.BufferAttribute(out, 2));
  return g;
}
/** The structure's vertex colours: the unit's shutter paint on the shutter, white elsewhere. */
function addTint(g: THREE.BufferGeometry, sp: ShopfrontSpec): THREE.BufferGeometry {
  const U = g.attributes.uv, t = shutterTint(sp), c = new Float32Array(U.count * 3);
  for (let i = 0; i < U.count; i++) { const on = isShutterUv(U.getX(i), U.getY(i)); c[i * 3] = on ? t[0] : 1; c[i * 3 + 1] = on ? t[1] : 1; c[i * 3 + 2] = on ? t[2] : 1; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** The structure alone in its reference arrangement, for the texture bake (tools/workshop/bake/recipes/sfront.ts). */
export const BAKE_SPEC: ShopfrontSpec = { w: 4.96, h: 2.99, walk: 2.4, depth: 3.2, padL: 0.02, padR: 0.02, type: 'provision', state: 'closed', seed: 1, boxed: true, tint: [1, 1, 1] };
export function shopfrontBakeGeometry(): THREE.BufferGeometry {
  const ms = newMeshers(), fit = newMeshers(), K = new Mesher(1024);
  shutter(ms, BAKE_SPEC, 0);
  shell(ms, BAKE_SPEC, 0);
  // the fittings are baked away from the walls, so no wall carries the shadow of one shop's layout
  stockShop(fit, K, BAKE_SPEC, 0);
  box(fit.F, new THREE.Matrix4().makeTranslation(9, 2.6, 0.24), 0.008, 0.36, 0.38, SFR.coilEnd, { front: SFR.boxEnd });
  box(fit.F, new THREE.Matrix4().makeTranslation(12, 0, 0), 1.9, 0.9, 0.6, SFR.steel, { noBottom: true });
  const from = ms.F.vertexCount, src = fit.F;
  for (let i = 0; i < src.vertexCount; i++) { ms.F.pos.push(src.pos[i * 3] + 60, src.pos[i * 3 + 1], src.pos[i * 3 + 2]); ms.F.nor.push(src.nor[i * 3], src.nor[i * 3 + 1], src.nor[i * 3 + 2]); ms.F.uv.push(src.uv[i * 2], src.uv[i * 2 + 1]); ms.F.duv.push(src.duv[i * 2], src.duv[i * 2 + 1]); }
  for (const k of src.idx) ms.F.idx.push(from + k);
  return ms.F.build();
}

/** colour of each trade's lamps on what they light outside (linear): warm tubes and bulbs, or cool white tubes */
const LAMP: Record<ShopfrontSpec['type'], [number, number, number]> = {
  souvenir: [1, 0.86, 0.64], tailor: [1, 0.88, 0.68], medicine: [1, 0.84, 0.6], restaurant: [1, 0.8, 0.55],
  provision: [0.92, 0.96, 1], eating: [0.95, 0.97, 1], changer: [0.9, 0.95, 1],
};
/**
 * How much each surface is multiplied up at full strength (1 + gain). The way's floor and its columns are already
 * lit to near the top of the tone curve by the way's own lamps at night (gains of 0.55 and 0.8 clipped them to white
 * and the bloom hazed the whole frame), so they get almost nothing; the paving beyond is dark and takes the light.
 * Set by eye against the night frames.
 */
const GAIN = { way: 0.1, paving: 1.6, column: 0.15 };
/** five-foot-way floor above the paving in front of it (shophouses.ts: 0.14 against 0.12), and the column's side */
const PAVE_DROP = 0.02, COLUMN = 0.5;
/**
 * The light an open shop throws out at night, as surfaces laid a few millimetres over what it lights: the
 * five-foot-way floor, the paving beyond between the columns, and the faces of the two columns that look into
 * the bay. Each vertex carries the light arriving there (colour attribute); the material multiplies what is
 * already drawn behind it by (1 + light), so the paving keeps its pattern and joints and only gets brighter.
 * Strongest at the opening, gone 2.8 m beyond the column line (the photographs' "wall of light" is the lit
 * rooms themselves; the pool on the ground is short).
 */
export function spillGeometry(sp: ShopfrontSpec, q: Q): THREE.BufferGeometry | null {
  if (sp.state === 'closed') return null;
  const k = sp.state === 'half' ? 0.3 : 1, L = LAMP[sp.type];
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const hw = sp.w / 2, reach = 2.8;
  const at = (x: number, z: number) => {
    const ex = Math.max(0, Math.abs(x) - hw), side = Math.exp(-(ex * ex) / 0.35);
    const depth = 1 / (1 + (z / 1.7) * (z / 1.7));
    const end = z > sp.walk ? Math.max(0, 1 - (z - sp.walk) / reach) : 1;
    return k * side * depth * end;
  };
  const grid = (nu: number, nv: number, P: (u: number, v: number) => [number, number, number], I: (u: number, v: number, p: [number, number, number]) => number) => {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i / nu, j / nv), e = I(i / nu, j / nv, p); pos.push(...p); col.push(L[0] * e, L[1] * e, L[2] * e); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  };
  const cl = sp.colL ?? -hw - 0.3, cr = sp.colR ?? hw + 0.3, n = q === 2 ? 4 : 8;
  // the floor of the five-foot way, the whole bay wide
  grid(n, q === 2 ? 2 : 5, (u, v) => [cl + (cr - cl) * u, 0.008, 0.46 + (sp.walk - 0.46) * v], (u, v, p) => GAIN.way * at(p[0], p[2]) * Math.min(1, v * 6 + 0.55) * Math.min(1, Math.min(u, 1 - u) * 8 + 0.3));
  // the paving beyond, between the columns (they shade what is behind them), running out to nothing
  const pl = cl + COLUMN / 2 - 0.4, pr = cr - COLUMN / 2 + 0.4;
  grid(n, q === 2 ? 2 : 5, (u, v) => [pl + (pr - pl) * u - (0.5 - u) * v * 0.8, -PAVE_DROP + 0.012, sp.walk + reach * v], (u, v, p) => GAIN.paving * k * Math.exp(-(Math.max(0, Math.abs(p[0]) - hw) ** 2) / 0.6) * Math.pow(1 - v, 1.6) * Math.min(1, Math.min(u, 1 - u) * 5));
  // the two columns: the side that looks into the bay and the half of the back face on this side
  if (sp.colL !== undefined && sp.colR !== undefined) for (const [cx, s] of [[cl, 1], [cr, -1]] as const) {
    const top = Math.min(3.3, sp.h + 0.35), zf = sp.walk - COLUMN, e0 = GAIN.column * k;
    const up = (y: number) => Math.min(1, y * 3 + 0.5) * (1 - 0.55 * Math.max(0, (y - 1.2) / (top - 1.2)));
    const sx = cx + s * (COLUMN / 2 + 0.006);
    const side: [number, number][] = s > 0 ? [[zf, 0], [sp.walk, 1]] : [[sp.walk, 1], [zf, 0]];
    grid(1, 4, (u, v) => [sx, v * top, side[u][0]], (u, v) => e0 * up(v * top) * (1 - 0.5 * side[u][1]));
    grid(1, 4, (u, v) => [s > 0 ? cx + (1 - u) * (COLUMN / 2) : cx - u * (COLUMN / 2), v * top, zf - 0.006], (_u, v) => e0 * 1.1 * up(v * top));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function shopfrontGeometry(sp: ShopfrontSpec, q: Q): ShopfrontGeometry {
  const ms = newMeshers(), K = new Mesher(1024), rf = roomFrame(sp);
  shutter(ms, sp, q);
  shell(ms, sp, q);
  services(ms, sp, q, { batten: SG.batten, white: SG.sw(SW.white), switch: SG.switch, fanBlade: SG.fanBlade });
  const st = stockShop(ms, K, sp, q);
  // a soft shadow under everything that stands on the floor
  if (q < 2) for (const t of st.plan.taken) {
    if (t[4] === 'way in' || t[4] === 'behind the counter') continue;
    const y = (t[3] + t[1]) / 2 > 0 ? 0.004 : rf.floor + 0.004, e = 0.1;
    flat(ms.Sh, null, t[0] - e, Math.max(-rf.depth, t[1] - e), t[2] + e, t[3] + e, y, [0, 0, 8, 8]);
  }
  const bins: Bins = { A: new Mesher(), S: new Mesher(), P: new Mesher() };
  for (const it of st.items) addItem(bins, it);
  const all: [string, Mesher, MatKey][] = [['sfFront', ms.F, 'front'], ['sfGoods', ms.G, 'goods'], ['sfKfit', K, 'kfit'], ['sfKgoods', bins.A, 'kgoods'], ['sfKsoft', bins.S, 'ksoft'], ['sfKplush', bins.P, 'kplush'], ['sfTube', ms.L, 'tube'], ['sfGlass', ms.X, 'glass'], ['sfShadow', ms.Sh, 'shadow']];
  const parts = all.filter(([, m]) => m.vertexCount > 0).map(([name, m, mat]) => ({ name, geometry: mat === 'front' ? addTint(addLight(m.build(), sp), sp) : addLight(m.build(), sp), mat }));
  const spill = spillGeometry(sp, q);
  if (spill) parts.push({ name: 'sfSpill', geometry: spill, mat: 'spill' });
  return { parts, plan: st.plan, count: st.count, slots: st.slots, tris: parts.reduce((a, p) => a + triCount(p.geometry), 0) };
}

// ---- materials --------------------------------------------------------------------------------------

/** strength of the tubes' light on what they reach (emitted = albedo x this x slit.x) */
const SLIT = { value: new THREE.Vector3(0.5, 0.49, 0.47) };
// by day a tube-lit room reads at 0.4 to 0.5 of the sunlit paving in the 2025 photographs (MEASUREMENTS.md)
const LIT_DAY = 0.5, LIT_NIGHT = 1.0;
function shopLit<M extends THREE.MeshStandardMaterial>(m: M): M {
  if (m.userData.slit) return m;
  m.userData.slit = true;
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uSLit = SLIT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 slit;\nvarying vec2 vSlit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlit = slit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSLit;\nvarying vec2 vSlit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uSLit * vSlit.x;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vSlit.y;\nreflectedLight.indirectSpecular *= vSlit.y;');
  };
  m.customProgramCacheKey = () => prevKey() + '|slit';
  return m;
}

/**
 * Cross-fade between levels: a material variant that draws a screen-door share of its pixels. `in` draws
 * the share FADE.value, `out` the rest, so a level fading in and the one fading out fill the same pixels
 * exactly once between them. One unit changes level at a time (shopfrontHero.ts), so one uniform serves.
 */
export type Fade = 'in' | 'out';
export const FADE = { value: 1 };
function fading<M extends THREE.Material>(m0: M, mode: Fade): M {
  // a cached base material is never faded in place twice (its fragment shader would declare uSFade twice):
  // a base already faded gets a copy of its own
  const m = (m0.userData.sfFade ? m0.clone() : m0) as M;
  m.userData.sfFade = mode;
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uSFade = FADE;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{ float sfd = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); if ( ${mode === 'in' ? 'sfd > uSFade' : 'sfd <= uSFade'} ) discard; }`);
  };
  m.customProgramCacheKey = () => prevKey() + '|fade-' + mode;
  m.name += ':' + mode;
  return m;
}
const fadeMats = new Map<string, THREE.Material>();
/** true for the materials that can cross-fade (the textured ones); the rest switch half way */
export const canFade = (k: MatKey) => k === 'front' || k === 'goods' || k === 'kfit' || k === 'kgoods' || k === 'ksoft' || k === 'kplush';

/** strength of the light spill by night (the material multiplies what is behind it by 1 + this x the vertex light) */
const SPILL_NIGHT = 1;
/** and the part added whatever is there (the light on a mid-grey surface, linear): night paving is too dark to multiply alone */
const SPILL_ADD = 0;
let spillMat: THREE.MeshBasicMaterial | null = null, spillAdd: THREE.MeshBasicMaterial | null = null;
/** The two passes of the light spill, for a geometry with its whole index in two groups (spillGroups). */
export function spillMaterials(): [THREE.Material, THREE.Material] {
  shopfrontMaterial('spill', 0);
  if (!spillAdd) {
    spillAdd = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0, 0, 0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    spillAdd.name = 'obj:shopSpillAdd';
    spillAdd.visible = spillMat!.visible && SPILL_ADD > 0;
    spillAdd.color.setScalar(spillMat!.visible ? SPILL_ADD : 0);
  }
  return [spillMat!, spillAdd];
}
export function spillGroups(g: THREE.BufferGeometry) { g.clearGroups(); g.addGroup(0, g.index!.count, 0); g.addGroup(0, g.index!.count, 1); }
let glassMat: THREE.MeshStandardMaterial | null = null, tubeMat: THREE.MeshStandardMaterial | null = null, shadowMat: THREE.MeshBasicMaterial | null = null;
function shadowMaterial() {
  if (shadowMat) return shadowMat;
  const S = 64, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, id = g.createImageData(S, S);
  const f = (t: number) => { const x = Math.min(1, Math.max(0, t / 0.3)); return x * x * (3 - 2 * x); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + 0.5) / S, v = (y + 0.5) / S, a = f(Math.min(u, 1 - u)) * f(Math.min(v, 1 - v)) * 255, k = (y * S + x) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = a; id.data[k + 3] = 255; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: t, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  shadowMat.name = 'obj:shopShadow';
  return shadowMat;
}
export function shopfrontMaterial(k: MatKey, q: Q, lo = false, fade?: Fade): THREE.Material {
  if (fade && canFade(k)) {
    // (only the front and goods have a low-tier texture set: the others share one material whatever `lo` is)
    const key = `${k}|${q}|${(k === 'front' || k === 'goods') && lo}|${fade}`;
    let m = fadeMats.get(key);
    if (!m) fadeMats.set(key, (m = fading(shopfrontMaterialBase(k, q, lo, 'shopfront:' + fade), fade)));
    return m;
  }
  return shopfrontMaterialBase(k, q, lo, 'shopfront');
}
function shopfrontMaterialBase(k: MatKey, q: Q, lo: boolean, tag: string): THREE.Material {
  switch (k) {
    case 'front': { const m = shopLit(objectMaterial({ set: 'sfront', finish: 'galv', level: q, detailStrength: 0.35, detailRough: 0.2, farRoughness: 0.7, tag, lo })); m.vertexColors = true; return m; }
    case 'goods': return shopLit(objectMaterial({ set: 'sgoods', finish: 'plastic', level: q, detailStrength: 0.1, detailRough: 0.1, farRoughness: 0.5, side: THREE.DoubleSide, tag, lo }));
    case 'kfit': return shopLit(objectMaterial({ set: 'kfit', finish: 'plastic', level: q, detailStrength: 0.4, farRoughness: 0.55, tag }));
    case 'kgoods': return shopLit(objectMaterial({ set: 'kgoods', finish: 'plastic', level: q, detailStrength: 0.12, detailRough: 0.1, farRoughness: 0.4, tag }));
    case 'ksoft': return shopLit(objectMaterial({ set: 'ksoft', finish: 'cloth', level: q, detailStrength: 0.6, detailRough: 0.2, farRoughness: 0.8, side: THREE.DoubleSide, tag }));
    case 'kplush': return shopLit(objectMaterial({ set: 'ksoft', finish: 'fur', level: q, detailStrength: 1.3, detailRough: 0.3, farRoughness: 0.95, tag }));
    case 'tube':
      tubeMat ??= new THREE.MeshStandardMaterial({ color: '#f3f5f8', emissive: '#f2f6ff', emissiveIntensity: 1.25, roughness: 0.4 });
      tubeMat.name = 'obj:shopTube';
      return tubeMat;
    case 'glass':
      glassMat ??= new THREE.MeshStandardMaterial({ color: '#c4d2d0', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
      glassMat.name = 'obj:shopGlass';
      return glassMat;
    case 'shadow': return shadowMaterial();
    case 'spill':
      // dst x (1 + src): light added in proportion to what is there, after everything opaque
      spillMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0, 0, 0), transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      spillMat.name = 'obj:shopSpill';
      return spillMat;
  }
}
export function setShopfrontNight(night: boolean) {
  const k = night ? LIT_NIGHT : LIT_DAY;
  SLIT.value.set(k, k * 0.985, k * 0.94);
  if (tubeMat) tubeMat.emissiveIntensity = night ? 1.6 : 1.25;
  shopfrontMaterial('spill', 0);
  const [, add] = spillMaterials();
  spillMat!.color.setScalar(night ? SPILL_NIGHT : 0);
  spillMat!.visible = night;
  (add as THREE.MeshBasicMaterial).color.setScalar(night ? SPILL_ADD : 0);
  add.visible = night && SPILL_ADD > 0;
}

/** One unit at one level, as parts ready to draw. */
export function buildShopfront(sp: ShopfrontSpec, q: Q, lo = false): { lod: ObjectLod; geo: ShopfrontGeometry } {
  const geo = shopfrontGeometry(sp, q);
  const parts: Part[] = geo.parts.map((p) => ({ name: p.name, geometry: p.geometry, material: shopfrontMaterial(p.mat, q, lo), castShadow: p.mat === 'front' || p.mat === 'kfit' }));
  for (const p of parts) if (p.name === 'sfSpill') { spillGroups(p.geometry); (p as { material: THREE.Material | THREE.Material[] }).material = spillMaterials(); }
  return { lod: new ObjectLod(parts), geo };
}


// ---- off the main thread (shopfrontWorker.ts) ---------------------------------------------------------

/** One part of a unit as plain arrays, ready to cross a worker boundary. */
export interface PackedPart { name: string; mat: MatKey; attrs: Record<string, { a: Float32Array; n: number }>; index: Uint16Array | Uint32Array; radius: number; centre: [number, number, number] }
export interface PackedUnit { parts: PackedPart[]; tris: number; count: Record<string, number> }
export function packUnit(sp: ShopfrontSpec, q: Q): { unit: PackedUnit; transfer: ArrayBuffer[] } {
  const geo = shopfrontGeometry(sp, q), transfer: ArrayBuffer[] = [];
  const parts = geo.parts.map((p) => {
    const attrs: PackedPart['attrs'] = {};
    for (const [k, at] of Object.entries(p.geometry.attributes)) { const a = at.array as Float32Array; attrs[k] = { a, n: at.itemSize }; transfer.push(a.buffer as ArrayBuffer); }
    const index = p.geometry.index!.array as Uint16Array | Uint32Array;
    transfer.push(index.buffer as ArrayBuffer);
    if (!p.geometry.boundingSphere) p.geometry.computeBoundingSphere();
    const bs = p.geometry.boundingSphere!;
    return { name: p.name, mat: p.mat, attrs, index, radius: bs.radius, centre: [bs.center.x, bs.center.y, bs.center.z] as [number, number, number] };
  });
  return { unit: { parts, tris: geo.tris, count: geo.count }, transfer };
}
/** The meshes of a packed unit (no geometry work: the arrays become the buffers). */
export function unpackUnit(u: PackedUnit, q: Q, lo: boolean): THREE.Group {
  const g = new THREE.Group();
  for (const p of u.parts) {
    const geo = new THREE.BufferGeometry();
    for (const [k, at] of Object.entries(p.attrs)) geo.setAttribute(k, new THREE.BufferAttribute(at.a, at.n));
    geo.setIndex(new THREE.BufferAttribute(p.index, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...p.centre), p.radius);
    const m = new THREE.Mesh(geo, shopfrontMaterial(p.mat, q, lo));
    m.name = p.name;
    m.userData.mat = p.mat;
    m.castShadow = p.mat === 'front' || p.mat === 'kfit';
    m.receiveShadow = p.mat !== 'spill' && p.mat !== 'shadow' && p.mat !== 'glass' && p.mat !== 'tube';
    if (!m.castShadow) m.userData.noShadow = true;
    if (p.mat === 'spill') { m.renderOrder = 2; spillGroups(geo); m.material = spillMaterials() as unknown as THREE.Material; }
    g.add(m);
  }
  return g;
}

/** The far level of many units merged per material, each unit's index range recorded so it can be hidden. */
export interface FarBin { mat: MatKey; pos: Float32Array; nor: Float32Array; uv: Float32Array; slit: Float32Array; col: Float32Array; idx: Uint32Array; ranges: [number, number, number][] }
export function mergeFar(list: { spec: ShopfrontSpec; m: number[] }[]): { bins: FarBin[]; transfer: ArrayBuffer[] } {
  const bins = new Map<MatKey, { pos: number[]; nor: number[]; uv: number[]; slit: number[]; col: number[]; idx: number[]; ranges: [number, number, number][] }>();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), M = new THREE.Matrix4();
  list.forEach((u, ui) => {
    const g = shopfrontGeometry(u.spec, 2);
    M.fromArray(u.m);
    nm.getNormalMatrix(M);
    for (const part of g.parts) {
      let b = bins.get(part.mat);
      if (!b) bins.set(part.mat, (b = { pos: [], nor: [], uv: [], slit: [], col: [], idx: [], ranges: [] }));
      const G = part.geometry, P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, S = G.attributes.slit, C = G.attributes.color;
      const base = b.pos.length / 3, start = b.idx.length;
      for (let i = 0; i < P.count; i++) {
        p.fromBufferAttribute(P, i).applyMatrix4(M);
        b.pos.push(p.x, p.y, p.z);
        if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); b.nor.push(n.x, n.y, n.z); } else b.nor.push(0, 1, 0);
        if (U) b.uv.push(U.getX(i), U.getY(i)); else b.uv.push(0, 0);
        if (S) b.slit.push(S.getX(i), S.getY(i)); else b.slit.push(0, 1);
        if (C) b.col.push(C.getX(i), C.getY(i), C.getZ(i)); else b.col.push(1, 1, 1);
      }
      const I = G.index!;
      for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i));
      b.ranges.push([ui, start, I.count]);
      G.dispose();
    }
  });
  const out: FarBin[] = [], transfer: ArrayBuffer[] = [];
  for (const [mat, b] of bins) {
    const bin: FarBin = { mat, pos: new Float32Array(b.pos), nor: new Float32Array(b.nor), uv: new Float32Array(b.uv), slit: new Float32Array(b.slit), col: new Float32Array(b.col), idx: new Uint32Array(b.idx), ranges: b.ranges };
    out.push(bin);
    transfer.push(bin.pos.buffer as ArrayBuffer, bin.nor.buffer as ArrayBuffer, bin.uv.buffer as ArrayBuffer, bin.slit.buffer as ArrayBuffer, bin.col.buffer as ArrayBuffer, bin.idx.buffer as ArrayBuffer);
  }
  return { bins: out, transfer };
}

/** What an open unit stands on the floor and where people can be in it (no geometry kept): for collision and the crowd. */
export function stockPlan(sp: ShopfrontSpec): { taken: Plan['taken']; slots: Slot[] } {
  const st = stockShop(newMeshers(), new Mesher(1024), { ...sp, state: 'open' }, 1);
  return { taken: st.plan.taken, slots: st.slots };
}
