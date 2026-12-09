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
export type MatKey = 'front' | 'goods' | 'kfit' | 'kgoods' | 'ksoft' | 'kplush' | 'tube' | 'glass' | 'shadow';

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
export function shopfrontMaterial(k: MatKey, q: Q, lo = false): THREE.Material {
  const tag = 'shopfront';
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
  }
}
export function setShopfrontNight(night: boolean) {
  const k = night ? LIT_NIGHT : LIT_DAY;
  SLIT.value.set(k, k * 0.985, k * 0.94);
  if (tubeMat) tubeMat.emissiveIntensity = night ? 1.6 : 1.25;
}

/** One unit at one level, as parts ready to draw. */
export function buildShopfront(sp: ShopfrontSpec, q: Q, lo = false): { lod: ObjectLod; geo: ShopfrontGeometry } {
  const geo = shopfrontGeometry(sp, q);
  const parts: Part[] = geo.parts.map((p) => ({ name: p.name, geometry: p.geometry, material: shopfrontMaterial(p.mat, q, lo), castShadow: p.mat === 'front' || p.mat === 'kfit' }));
  return { lod: new ObjectLod(parts), geo };
}
