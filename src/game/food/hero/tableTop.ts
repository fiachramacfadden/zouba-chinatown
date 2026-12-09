import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { lin, linColor, patch } from './heroMaterial';
import { fbm3, rng } from './noise';
import { MM, lathe, smoothProfile, softBox, triCount } from './shapes';

// The kopitiam table: a round marble top, honed dull by decades of wiping. White-grey stone with
// soft cloudy veining (the tops in Singaporean_breakfast_set... 2026-10-05 and Stainless_Steel_Kopi_
// Pot_(2).jpg), and on it what a morning leaves: rings where cups stood, a damp wipe streak,
// fine scratches, a few crumbs and grains of sugar, the receipt, a packet of tissues.
// Everything in the stone is computed from the point's position on the table (mm), so the top
// can be any size and nothing tiles.

export interface TableMarks {
  /** cup and glass rings: x, z (mm, table frame), radius, strength 0..1 */
  rings?: [number, number, number, number][];
  /** the wipe: centre x, z of the arc the cloth swept, its radius and width (mm) */
  wipe?: [number, number, number, number];
}

const marbles = new Map<string, THREE.MeshPhysicalMaterial>();
export function marbleMaterial(marks: TableMarks = {}): THREE.MeshPhysicalMaterial {
  const key = JSON.stringify(marks);
  const had = marbles.get(key);
  if (had) return had;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.36, clearcoat: 0.0 });
  m.userData.mirror = true;
  const rings = (marks.rings ?? []).slice(0, 4);
  while (rings.length < 4) rings.push([0, 0, 1, 0]);
  const wipe = marks.wipe ?? [0, 0, 1, 0];
  const out = patch(m, {
    key: 'marble:' + key,
    uniforms: { uCrumb: { value: tex }, uRings: { value: rings.map((r) => new THREE.Vector4(...r)) }, uWipe: { value: new THREE.Vector4(...wipe) } },
    extraSamplers: [tex],
    shared: 'varying vec3 vW;',
    vertex: 'vW = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform vec4 uRings[4]; uniform vec4 uWipe; float mbGloss;`,
    color: `{
      vec3 p = vec3(vW.x, 0.0, vW.z);
      // stone: slow clouds, then veins as long soft streaks (noise drawn out four to one along the bed)
      vec3 bed = vec3(dot(p.xz, vec2(0.82, 0.57)) * 0.36, 0.0, dot(p.xz, vec2(-0.57, 0.82)));
      float c1 = crumbN(p, 420.0, 0.2).a, c2 = crumbN(p, 150.0, 0.6).a, c3 = crumbN(p, 37.0, 0.4).a, c4 = crumbN(p, 6.0, 0.1).a;
      float v1 = crumbN(bed + vec3(0.0, c2 * 40.0, 0.0), 260.0, 0.3).a;
      float v2 = crumbN(bed * vec3(1.0, 1.0, 1.7) + vec3(c1 * 90.0, 7.0, 0.0), 140.0, 0.8).a;
      float vein = pow(1.0 - abs(2.0 * v1 - 1.0), 9.0) * (0.35 + 0.65 * c2);
      float vein2 = pow(1.0 - abs(2.0 * v2 - 1.0), 14.0) * smoothstep(0.35, 0.7, c1);
      vec3 col = ${lin(226, 224, 217)} * (0.9 + 0.14 * c1 + 0.05 * c3);
      col = mix(col, ${lin(170, 172, 172)}, smoothstep(0.45, 0.85, c2) * 0.32);       // grey clouds
      col = mix(col, ${lin(132, 136, 140)}, vein * 0.36);
      col = mix(col, ${lin(104, 108, 112)}, vein2 * 0.34);
      col = mix(col, ${lin(196, 186, 160)}, smoothstep(0.6, 0.9, c1 * c3 * 2.2) * 0.25); // a little iron staining
      col *= 0.97 + 0.06 * c4;                                                           // the grain of the stone
      // rings left by cups: a thin tea-brown line, broken, darker on the side the drip ran
      float stain = 0.0;
      for (int i = 0; i < 4; i++) {
        vec2 d = p.xz - uRings[i].xy; float r = length(d), a = atan(d.y, d.x);
        float line = 1.0 - smoothstep(0.6, 1.9, abs(r - uRings[i].z + (c3 - 0.5) * 2.0));
        float inside = (1.0 - smoothstep(uRings[i].z - 6.0, uRings[i].z, r)) * 0.18;
        stain = max(stain, uRings[i].w * max(line * smoothstep(0.25, 0.6, crumbN(vec3(a * 30.0, float(i) * 9.0, 0.0), 60.0, 0.1).a + 0.25 * sin(a + float(i))), inside));
      }
      col = mix(col, ${lin(150, 104, 62)}, stain * 0.55);
      // fine scratches, mostly along one direction (trays slid the same way for years)
      float sc = smoothstep(0.82, 0.9, texture(uCrumb, vec3(dot(p.xz, vec2(0.97, 0.24)) * 0.004, dot(p.xz, vec2(-0.24, 0.97)) * 0.12, 0.3)).a);
      sc = max(sc, 0.7 * smoothstep(0.84, 0.9, texture(uCrumb, vec3(dot(p.xz, vec2(0.4, 0.92)) * 0.005, dot(p.xz, vec2(-0.92, 0.4)) * 0.1, 0.7)).a));
      col *= 1.0 + 0.05 * sc;
      // the wipe: a damp arc, still wet in streaks
      vec2 wd = p.xz - uWipe.xy; float wr = abs(length(wd) - uWipe.z);
      float streak = 0.5 + 0.5 * sin(length(wd) * 0.21 + c3 * 5.0);
      float wet = uWipe.w > 0.0 ? (1.0 - smoothstep(uWipe.w * 0.35, uWipe.w * 0.5, wr)) * smoothstep(0.3, 0.6, c2 + 0.2) * (0.35 + 0.65 * streak) : 0.0;
      col *= 1.0 - 0.07 * wet;
      mbGloss = wet * 0.8 - sc * 0.25 - stain * 0.3 + (c2 - 0.5) * 0.25;
      diffuseColor.rgb = col;
    }`,
    rough: 'roughnessFactor = clamp(0.4 - 0.3 * mbGloss + 0.08 * crumbN(vec3(vW.x, 0.0, vW.z), 11.0, 0.5).a, 0.05, 1.0);',
  });
  marbles.set(key, out);
  return out;
}

/** A large plane for the single-item workshop shots. */
export function tableTopGeometry(w = 4, d = 4): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2);
}

/** The round top itself: `R` mm radius, 22 mm thick with a rounded edge; its upper face at y = 0. */
export function roundTopGeometry(R = 450, radial = 128): THREE.BufferGeometry {
  const prof: [number, number][] = [[0, -22], [R - 12, -22], [R - 3, -20], [R, -14], [R, -7], [R - 2.5, -1.5], [R - 7, 0], [R * 0.5, 0], [0, 0]];
  return lathe(smoothProfile(prof, 4), radial);
}

// ---- small things on the table

/** Sugar: clear, hard little crystals. */
export function sugarMesh(at: [number, number][], seed: number): THREE.InstancedMesh {
  const r = rng(seed);
  const g = new THREE.BoxGeometry(1 * MM, 0.8 * MM, 0.9 * MM);
  const mat = patch(new THREE.MeshPhysicalMaterial({ color: linColor(250, 248, 240), roughness: 0.12, transparent: true, opacity: 0.8, clearcoat: 1 }), { key: 'sugar' });
  mat.userData.mirror = true;
  const im = new THREE.InstancedMesh(g, mat, at.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  at.forEach((a, i) => {
    const k = 0.35 + 0.5 * r();
    m4.compose(p.set(a[0] * MM, k * 0.4 * MM, a[1] * MM), q.setFromEuler(e.set(r() * 0.4, r() * 6.28, r() * 0.4)), s.set(k, k, k));
    im.setMatrixAt(i, m4);
  });
  im.instanceMatrix.needsUpdate = true;
  return im;
}

let _paperTex: THREE.CanvasTexture | null = null;
/** The receipt's print: a thermal slip with the queue number large at the top. Invented shop name; no real marks. */
function receiptTexture(order: string): THREE.CanvasTexture {
  if (_paperTex) return _paperTex;
  const W = 512, H = 1024, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, W, H);
  const ink = '#2a2a33';
  c.fillStyle = ink; c.textAlign = 'center';
  c.font = '600 40px sans-serif'; c.fillText('Ya Kuan Kaya Toast', W / 2, 78);
  c.font = '24px sans-serif'; c.fillText('亚宽咖椰吐司', W / 2, 116);
  c.font = '20px monospace'; c.fillText('297 South Bridge Rd', W / 2, 150);
  c.fillRect(40, 172, W - 80, 3);
  c.font = '26px sans-serif'; c.fillText('ORDER NO. 号码', W / 2, 222);
  c.font = '700 150px sans-serif'; c.fillText(order, W / 2, 368);
  c.fillRect(40, 402, W - 80, 3);
  c.textAlign = 'left'; c.font = '24px monospace';
  const rows: [string, string][] = [['1 Kaya Butter Toast Set A', '6.30'], ['  咖椰牛油吐司套餐', ''], ['  2 Soft-Boiled Eggs', ''], ['  1 Kopi (Hot)', ''], ['', ''], ['SUBTOTAL', '6.30'], ['GST 9% incl.', '0.52'], ['TOTAL', '6.30'], ['CASH', '10.00'], ['CHANGE', '3.70']];
  rows.forEach((r, i) => { c.fillText(r[0], 44, 452 + i * 38); c.textAlign = 'right'; c.fillText(r[1], W - 44, 452 + i * 38); c.textAlign = 'left'; });
  c.fillRect(40, 842, W - 80, 2);
  c.textAlign = 'center'; c.font = '20px monospace';
  c.fillText('09/12/2026 08:41  POS 2  #004127', W / 2, 882);
  c.fillText('Thank you  谢谢', W / 2, 920);
  // thermal print fades in bands
  const g = c.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    const fade = 0.82 + 0.18 * Math.sin(y * 0.021) * Math.sin(y * 0.0037 + 1);
    for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; for (let k = 0; k < 3; k++) g.data[o + k] = 246 - (246 - g.data[o + k]) * fade * (0.9 + 0.1 * Math.sin(x * 0.9)); }
  }
  c.putImageData(g, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (_paperTex = t);
}

/** A till receipt, 57 mm thermal paper, curled from the roll and creased once. Lies on y = 0, long side along z. */
export function receiptMesh(order = 'A27'): THREE.Mesh {
  const w = 57, l = 118, NX = 14, NZ = 60;
  const g = new THREE.PlaneGeometry(w * MM, l * MM, NX, NZ).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / MM, z = p.getZ(i) / MM, t = z / l + 0.5;
    // the curl of the roll at the far end, a crease a third of the way down, a corner lifted
    let y = 0.6 + 9 * Math.pow(Math.max(0, 0.28 - t) / 0.28, 2.2) + 1.6 * Math.exp(-Math.pow((t - 0.62) / 0.03, 2)) + 3.5 * Math.pow(Math.max(0, t - 0.86) / 0.14, 2) * Math.max(0, x / w + 0.5);
    y += 0.25 * Math.sin(x * 0.3 + z * 0.11);
    p.setY(i, y * MM);
  }
  g.computeVertexNormals();
  const mat = patch(new THREE.MeshPhysicalMaterial({ map: receiptTexture(order), roughness: 0.75, side: THREE.DoubleSide, sheen: 0.2 }), { key: 'receipt', wrap: { amount: '0.5', tint: 'vec3(1.0)' } });
  return new THREE.Mesh(g, mat);
}

let _tissueTex: THREE.CanvasTexture | null = null;
function tissueTexture(): THREE.CanvasTexture {
  if (_tissueTex) return _tissueTex;
  const W = 512, H = 256, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  // a plain pocket pack: white film, a green band with a leaf sprig, no brand
  c.fillStyle = '#f4f6f4'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2f8f6a'; c.fillRect(0, 150, W, 70);
  c.fillStyle = '#ffffff'; c.font = '600 34px sans-serif'; c.textAlign = 'center'; c.fillText('纸巾  TISSUE', W / 2, 197);
  c.strokeStyle = '#2f8f6a'; c.lineWidth = 5;
  for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(150 + i * 52, 84 - Math.abs(i - 2) * 6, 24, 9, -0.6 + i * 0.3, 0, 6.28); c.stroke(); }
  c.fillStyle = '#7a8a86'; c.font = '20px sans-serif'; c.fillText('3-ply · 10 sheets', W / 2, 132);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (_tissueTex = t);
}
/** A pocket pack of tissues (what holds a seat in Singapore): soft plastic film over a block of paper. */
export function tissuePackMesh(seed = 1): THREE.Mesh {
  const g = softBox(104, 24, 52, 7, 2.2, 0.9, seed, 0.07);
  // map the print over the top and sides
  const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / MM / 104 + 0.5; uv[i * 2 + 1] = 0.5 - p.getZ(i) / MM / 52 * 0.5 + p.getY(i) / MM / 24 * 0.25; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mat = patch(new THREE.MeshPhysicalMaterial({ map: tissueTexture(), roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.12 }), { key: 'tissue' });
  mat.userData.mirror = true;
  const m = new THREE.Mesh(g, mat);
  m.position.y = 12 * MM;
  return m;
}
let _crumple: THREE.MeshPhysicalMaterial | null = null;
/**
 * A used tissue, screwed up and left by the plate: thin paper in sharp folds, light coming through
 * the single layers. About 50 mm across; stands on y = 0. `detail` 5 for the hero level, 3 near.
 */
export function crumpledTissueMesh(seed = 1, detail = 5): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(1, detail * 6);
  g.deleteAttribute('uv');
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const off = seed * 7.13;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // folds: ridged noise at two sizes (creases are where the noise crosses its middle), on a lumpy ball
    const a = fbm3(v.x * 0.9 + off, v.y * 0.9, v.z * 0.9, 1, seed), b = fbm3(v.x * 2.1, v.y * 2.1 + off, v.z * 2.1, 1, seed + 5), c = fbm3(v.x * 6.0, v.y * 6.0, v.z * 6.0 + off, 2, seed + 9);
    const fold = 1 - 0.75 * Math.pow(Math.abs(2 * a - 1), 0.7) - 0.22 * Math.pow(Math.abs(2 * b - 1), 0.8) - 0.03 * c;
    const rr = 26 * (0.55 + 0.6 * fold);
    v.multiplyScalar(rr);
    v.y = v.y * 0.62 + 13;
    if (v.y < 0.4) v.y = 0.4 + (v.y - 0.4) * 0.05; // it sits on the table
    v.x *= 1.15;
    p.setXYZ(i, v.x * MM, v.y * MM, v.z * MM);
  }
  g.computeVertexNormals();
  _crumple ??= patch(new THREE.MeshPhysicalMaterial({ color: linColor(246, 245, 240), roughness: 0.92, sheen: 0.5, sheenRoughness: 0.8, sheenColor: linColor(255, 255, 250) }), { key: 'crumple', wrap: { amount: '0.75', tint: 'vec3(1.0, 0.98, 0.94)' } });
  return new THREE.Mesh(g, _crumple);
}
export { triCount };
