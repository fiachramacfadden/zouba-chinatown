import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { steelMaterial, teaspoonGeometry } from './cutlery';
import { lin, linColor, patch } from './heroMaterial';
import { bubblesMesh, coffeeMaterial, liquidSurfaceGeometry, type KopiKind } from './kopi';
import { fbm3, rng } from './noise';
import { MM, lathe, smoothProfile, softBox, triCount } from './shapes';

// Kopi in the kopitiam glass mug: thick pressed glass, a heavy solid base, flat panels with arched
// tops round the lower half, a stout C handle. Sizes from the two mugs in
// Singaporean_breakfast_set_(kaya_toast,_eggs,_and_kopi).jpg (2026-10-05): about 100 mm high, 76 mm
// across the lip, 62 mm at the foot, the glass 3.5 mm thick, the base 13 mm.
//
// The glass is a transmitting surface (three.js screen-space transmission: what is behind it is
// drawn first, then bent by the surface normal). The coffee inside is a solid column drawn before
// the glass, so the wall, its panels and the drops on it distort it. Iced kopi sweats: the outside
// below the liquid's level is fogged with fine condensation and beaded with drops, with clear
// tracks where drops have run down.

export interface KopiGlassOpts {
  kind?: KopiKind;
  iced?: boolean;
  seed?: number;
  lod?: number;
  /** a long spoon standing in the hot one / a straw in the iced one */
  stirrer?: boolean;
}

export const MUG = { H: 100, R: 38, footR: 31, wall: 3.5, base: 13, level: 86, panels: 12, panelTop: 60, panelBottom: 8 };
const outerR = (y: number) => MUG.footR + (MUG.R - MUG.footR) * Math.pow(Math.min(1, Math.max(0, y / MUG.H)), 0.85);
const innerR = (y: number) => outerR(y) - MUG.wall;

function mugOuterGeometry(radial: number): THREE.BufferGeometry {
  const prof: [number, number][] = [[0, 1.6], [22, 1.6], [26, 1.2], [28.5, 0], [MUG.footR - 1.2, 0], [MUG.footR, 1.4]];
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
    const band = Math.min(1, Math.max(0, (y - MUG.panelBottom) / 5)) * Math.min(1, Math.max(0, (top - y) / 2.2));
    const flat = r * (1 - Math.cos(Math.PI / N) / Math.cos((u * Math.PI) / N));
    return [-flat * band * 1.0 - 0.8 * band, 0];
  });
}

function mugHandleGeometry(): THREE.BufferGeometry {
  const path: [number, number][] = [[36, 80], [44, 84], [57, 82], [65, 72], [67, 56], [63, 40], [53, 30], [42, 27], [33.5, 27.5]];
  const sm = smoothProfile(path, 6), n = sm.length, SEG = 20;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = sm[i], q = sm[Math.min(n - 1, i + 1)], o = sm[Math.max(0, i - 1)];
    const tx = q[0] - o[0], ty = q[1] - o[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
    const t = i / (n - 1), flare = 1 + 0.45 * Math.pow(Math.abs(t * 2 - 1), 5);
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      pos.push((p[0] + nx * Math.cos(a) * 5.2 * flare) * MM, (p[1] + ny * Math.cos(a) * 5.2 * flare) * MM, Math.sin(a) * 6.4 * flare * MM);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const glassMats = new Map<string, THREE.MeshPhysicalMaterial>();
/** Pressed soda glass. `sweat` > 0 fogs and beads the outside below `level` mm (object space y). */
export function glassMaterial(thickness: number, sweat = 0, level = 0): THREE.MeshPhysicalMaterial {
  const key = `${thickness}:${sweat}:${level}`;
  const had = glassMats.get(key);
  if (had) return had;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.02, metalness: 0, transmission: 1, thickness: thickness * MM, ior: 1.5,
    attenuationColor: linColor(214, 236, 226), attenuationDistance: 0.06, specularIntensity: 1, side: THREE.FrontSide,
  });
  m.userData.mirror = true;
  const out = patch(m, {
    key: 'glass:' + key,
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj; varying vec3 vObjN;',
    vertex: 'vObj = position * 1000.0; vObjN = normal;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform mat3 normalMatrix; float gFog; vec3 gDropN;
      float gDrops(vec3 p) {
        // beads: the cores of the bubble field, two sizes
        float a = crumbN(p, 26.0, 0.1).r, b = crumbN(p, 11.0, 0.5).g;
        return max(smoothstep(0.80, 0.93, a) * 1.0, smoothstep(0.84, 0.95, b) * 0.55);
      }`,
    color: sweat > 0 ? `{
      float outward = step(0.3, dot(normalize(vObjN.xz), normalize(vObj.xz)));
      float below = (1.0 - smoothstep(${level.toFixed(1)} - 6.0, ${level.toFixed(1)} + 2.0, vObj.y)) * outward * ${sweat.toFixed(2)};
      // tracks where drops ran down: narrow clear strips
      float ang = atan(vObj.z, vObj.x);
      float track = smoothstep(0.80, 0.9, crumbN(vec3(ang * 38.0, vObj.y * 0.05, 3.0), 9.0, 0.2).a) * smoothstep(20.0, 60.0, ${level.toFixed(1)} - vObj.y + 20.0 * crumbN(vec3(ang * 38.0, 0.0, 1.0), 5.0, 0.7).a);
      float h0 = gDrops(vObj);
      const float E = 0.25;
      gDropN = vec3(gDrops(vObj + vec3(E, 0., 0.)), gDrops(vObj + vec3(0., E, 0.)), gDrops(vObj + vec3(0., 0., E))) - h0;
      gDropN *= below / E;
      gFog = below * (1.0 - track) * (1.0 - smoothstep(0.02, 0.2, h0)) * (0.6 + 0.4 * crumbN(vObj, 3.0, 0.4).a);
    }` : 'gFog = 0.0; gDropN = vec3(0.0);',
    rough: 'roughnessFactor = clamp(roughnessFactor + gFog * 0.42, 0.0, 1.0);',
    normal: `{ vec3 g = normalMatrix * gDropN; g -= dot(g, normal) * normal; normal = normalize(normal - g * 1.6); }`,
  });
  glassMats.set(key, out);
  return out;
}

const columnMats = new Map<string, THREE.MeshPhysicalMaterial>();
/**
 * The coffee as seen through the wall: a solid column. Milk coffee is its own colour; black
 * coffee is clear, so near the silhouette, where the path through it is short, it glows amber.
 * Up to six ice cubes (uIce: centre xyz in mm, w = half size) lighten it where they lie against the glass.
 */
function columnMaterial(kind: KopiKind, ice: THREE.Vector4[]): THREE.MeshPhysicalMaterial {
  const key = kind + ':' + ice.length;
  const had = columnMats.get(key);
  if (had) return had;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6, specularIntensity: 0.2, side: THREE.DoubleSide });
  const milk = kind !== 'kopi-o';
  const base = kind === 'kopi' ? lin(98, 54, 27) : kind === 'kopi-c' ? lin(140, 96, 62) : lin(34, 14, 6);
  const iceU = Array.from({ length: 6 }, (_, i) => ice[i] ?? new THREE.Vector4(0, -999, 0, 1));
  const out = patch(m, {
    key: 'column:' + key,
    uniforms: { uCrumb: { value: tex }, uIce: { value: iceU } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform vec4 uIce[6];`,
    color: `{
      vec3 col = ${base};
      float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      ${milk ? `
        // slow clouds of milk, lighter where it has not mixed
        float cl = crumbN(vObj * vec3(1.0, 0.45, 1.0), 47.0, 0.2).a;
        col = mix(col * 0.92, mix(col, ${lin(176, 124, 80)}, 0.25), smoothstep(0.35, 0.7, cl));
        col *= 0.9 + 0.1 * facing;
      ` : `
        vec3 T = exp(-facing * 5.5 * vec3(0.5, 1.2, 2.6));
        col = ${lin(236, 200, 150)} * T * 0.9 + col * (1.0 - T.r);
      `}
      // ice against the glass: paler, the cube's faces catching light
      float ic = 0.0;
      for (int i = 0; i < 6; i++) {
        vec3 d = abs(vObj - uIce[i].xyz) / uIce[i].w;
        float box = max(d.x, max(d.y, d.z));
        ic = max(ic, (1.0 - smoothstep(0.75, 1.15, box)) * (0.55 + 0.45 * crumbN(vObj, 9.0, float(i) * 0.13).a));
      }
      col = mix(col, mix(col, ${lin(190, 150, 110)}, 0.45), ic);
      // the level falls a little darker under the surface skin, and paler at the very bottom where light enters the base
      diffuseColor.rgb = col;
    }`,
  });
  columnMats.set(key, out);
  return out;
}

let _ice: THREE.MeshPhysicalMaterial | null = null;
function iceMaterial(tint: THREE.Color): THREE.MeshPhysicalMaterial {
  if (_ice) return _ice;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.31 });
  m.userData.mirror = true;
  return (_ice = patch(m, {
    key: 'ice',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL}`,
    color: `{
      // clear at the faces, a cloud of trapped air in the heart, wet with coffee
      float core = smoothstep(0.45, 0.75, crumbN(vObj, 14.0, 0.3).a);
      float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.88, 0.84), 0.35 * core + 0.45 * rim);
    }`,
    wrap: { amount: '0.8', tint: 'vec3(1.0, 0.9, 0.8)' },
  }));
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
  // ---- what is inside, drawn first
  const Rl = innerR(level) - 0.08;
  const ice: THREE.Vector4[] = [];
  if (iced) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.8, rad = 13 + r() * 9, half = 9.5 + r() * 2.5;
      ice.push(new THREE.Vector4(Math.cos(a) * rad, level - half * (0.2 + 0.9 * r()) - (i > 2 ? 16 : 0), Math.sin(a) * rad, half));
    }
  }
  const colProf: [number, number][] = [[0, MUG.base - 1.1], [innerR(MUG.base) - 3.2, MUG.base - 0.8], [innerR(MUG.base + 2) - 0.1, MUG.base + 2]];
  for (let i = 1; i <= 10; i++) { const y = MUG.base + 2 + ((level - MUG.base - 2) * i) / 10; colProf.push([innerR(y) - 0.1, y]); }
  const colG = lathe(colProf, lod === 0 ? 96 : 32);
  const column = new THREE.Mesh(colG, columnMaterial(kind, ice));
  group.add(column);
  tris += triCount(colG);
  const lg = liquidSurfaceGeometry(Rl, (rad) => Math.min(level - MUG.base, (Rl - rad) * 6 + 0.05), lod === 0 ? 32 : 10, lod === 0 ? 96 : 32);
  const liquid = new THREE.Mesh(lg, coffeeMaterial(kind));
  liquid.position.y = level * MM;
  liquid.userData.noShadow = true;
  group.add(liquid);
  tris += triCount(lg);
  if (lod === 0) {
    const bub = bubblesMesh(Rl, seed + 5, kind === 'kopi-o' ? linColor(120, 74, 36) : linColor(206, 164, 118), iced ? 40 : 90);
    bub.position.y = (level + 0.05) * MM;
    group.add(bub);
    tris += triCount(bub.geometry) * bub.count;
  }
  for (let i = 0; i < Math.min(3, ice.length); i++) {
    const c = ice[i];
    const g = softBox(c.w * 2, c.w * 1.7, c.w * 1.9, 2.6, lod === 0 ? 1.6 : 5, 0.7, seed + i * 7, 0.09);
    const m = new THREE.Mesh(g, iceMaterial(linColor(150, 104, 66)));
    m.position.set(c.x * MM, (level - c.w * 0.55 + r() * 2) * MM, c.z * MM);
    m.rotation.set((r() - 0.5) * 0.7, r() * 6.28, (r() - 0.5) * 0.7);
    group.add(m);
    tris += triCount(g);
  }
  // ---- the glass
  const og = mugOuterGeometry(lod === 0 ? 192 : 48);
  const wall = new THREE.Mesh(og, glassMaterial(MUG.wall * 2, iced ? 1 : 0, level));
  wall.renderOrder = 5;
  wall.userData.noShadow = true; // clear glass: the coffee inside throws the shadow, the glass lets light through
  group.add(wall);
  tris += triCount(og);
  const hg = mugHandleGeometry();
  const handle = new THREE.Mesh(hg, glassMaterial(11));
  handle.renderOrder = 5;
  handle.userData.noShadow = true;
  group.add(handle);
  tris += triCount(hg);
  if (o.stirrer !== false) {
    if (iced) {
      // a clear straw leaning on the rim
      const sg = new THREE.CylinderGeometry(2.8 * MM, 2.8 * MM, 150 * MM, 20, 1, true);
      const straw = new THREE.Mesh(sg, patch(new THREE.MeshPhysicalMaterial({ color: linColor(236, 238, 236), roughness: 0.25, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), { key: 'straw' }));
      straw.position.set(-6 * MM, 84 * MM, 4 * MM);
      straw.rotation.set(0.12, 0, 0.27);
      group.add(straw);
      tris += triCount(sg);
    } else {
      const sg = teaspoonGeometry(135);
      const sp = new THREE.Mesh(sg, steelMaterial());
      sp.rotation.order = 'YZX';
      sp.rotation.set(1.2, 2.2, Math.PI / 2 - 0.22);
      sp.position.set(-4 * MM, (MUG.base + 2) * MM, 6 * MM);
      group.add(sp);
      tris += triCount(sg);
    }
  }
  return { group, tris, steamAt: new THREE.Vector3(0, level * MM, 0), steamR: Rl * MM, radius: MUG.R };
}
