import * as THREE from 'three';
import { CUP, SAUCER, cupGeometry, cupHandleGeometry, cupInnerR, glazeMaterial, saucerGeometry } from './ceramics';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { steelMaterial, teaspoonGeometry } from './cutlery';
import { lin, linColor, patch } from './heroMaterial';
import { rng } from './noise';
import { floralPrintTexture } from './printTex';
import { MM, triCount } from './shapes';

// Kopi in the thick kopitiam cup on its saucer.
//   kopi    coffee with sweetened condensed milk: opaque caramel brown, the milk still turning in it
//   kopi-o  black with sugar: clear and very dark; caramel only where it thins against the white wall
//   kopi-c  with evaporated milk: a paler, greyer brown
// The beans are roasted with sugar and margarine, so the cup carries a thin, patchy film of oil
// and a few bubbles gathered at the meniscus.

export type KopiKind = 'kopi' | 'kopi-o' | 'kopi-c';
export interface KopiCupOpts {
  kind?: KopiKind;
  seed?: number;
  spoon?: boolean;
  lod?: number;
}

const coffeeMats = new Map<string, THREE.MeshPhysicalMaterial>();
/** The surface of the coffee. Vertex attribute aLiq = (depth of liquid below the point in mm, radius 0..1). */
export function coffeeMaterial(kind: KopiKind, vessel: 'cup' | 'glass' = 'cup'): THREE.MeshPhysicalMaterial {
  const mkey = kind + ':' + vessel;
  const had = coffeeMats.get(mkey);
  if (had) return had;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, ior: 1.34, clearcoat: 0, iridescence: 0.35, iridescenceIOR: 1.25, iridescenceThicknessRange: [180, 420] });
  m.userData.mirror = true;
  const milk = kind !== 'kopi-o';
  // in a glass no white wall lights the coffee from inside: it reads deeper and cooler than in the cup
  const base = vessel === 'glass'
    ? (kind === 'kopi' ? lin(92, 50, 24) : kind === 'kopi-c' ? lin(140, 96, 60) : lin(16, 7, 4))
    : (kind === 'kopi' ? lin(136, 80, 40) : kind === 'kopi-c' ? lin(158, 112, 76) : lin(16, 7, 4));
  const out = patch(m, {
    key: 'coffee:' + mkey,
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec2 vLiq; varying vec3 vObj;',
    vertexPars: 'attribute vec2 aLiq;',
    vertex: 'vLiq = aLiq; vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} float cofOil;`,
    color: `{
      float depth = vLiq.x;
      vec3 deep = ${base};
      ${milk ? `
        // milk still turning: pale and dark streaks wound round the middle
        float ang = atan(vObj.z, vObj.x), rad = length(vObj.xz);
        vec3 sw = vec3(cos(ang + rad * 0.11) * rad, sin(ang + rad * 0.11) * rad, rad * 0.4);
        float s1 = crumbN(sw, 37.0, 0.1).a, s2 = crumbN(sw, 13.0, 0.6).a;
        float streak = smoothstep(0.42, 0.7, 0.65 * s1 + 0.35 * s2);
        deep = mix(deep * 0.86, mix(deep, ${lin(214, 170, 120)}, 0.5), streak * 0.55);
        // milk coffee scatters: it is its own colour at any depth, only slightly lighter at the wall
        vec3 col = mix(deep * 1.12, deep, 1.0 - exp(-depth / 1.5));
      ` : `
        // black coffee absorbs: against the white wall a thin layer is caramel, a few millimetres are black
        vec3 T = exp(-depth * vec3(0.55, 1.25, 2.6));
        vec3 col = ${lin(244, 238, 222)} * T * 0.85 + deep * (1.0 - T.r);
      `}
      // oil: islands of a slightly different sheen
      cofOil = smoothstep(0.5, 0.62, crumbN(vObj, 23.0, 0.3).a) * smoothstep(0.3, 0.6, crumbN(vObj, 61.0, 0.8).a);
      diffuseColor.rgb = col;
    }`,
    rough: 'roughnessFactor = 0.025 + 0.05 * cofOil;',
    lit: `#ifdef USE_IRIDESCENCE
      // the rainbow belongs to the oil only
    #endif`,
  });
  coffeeMats.set(mkey, out);
  return out;
}

/** The liquid's surface in a round vessel: flat, creeping up the wall in a meniscus. Level at y = 0. */
export function liquidSurfaceGeometry(R: number, depthAt: (r: number) => number, rings = 40, seg = 96): THREE.BufferGeometry {
  const pos: number[] = [0, 0, 0], liq: number[] = [depthAt(0), 0], idx: number[] = [];
  for (let i = 1; i <= rings; i++) {
    // rings crowd towards the wall, where the meniscus and the colour change are
    const t = 1 - Math.pow(1 - i / rings, 2.2), r = R * t;
    const men = 0.9 * Math.exp(-(R - r) / 0.7);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r * MM, men * MM, Math.sin(a) * r * MM);
      liq.push(Math.min(depthAt(r), (R - r) * 3.0 + 0.05), t);
    }
  }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j);
  for (let i = 1; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = 1 + (i - 1) * seg + j, b = 1 + (i - 1) * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLiq', new THREE.Float32BufferAttribute(liq, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let _bubble: THREE.MeshPhysicalMaterial | null = null;
function bubbleMaterial(tint: THREE.Color): THREE.MeshPhysicalMaterial {
  if (_bubble) return _bubble;
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.04, transparent: true, opacity: 0.45, clearcoat: 1, clearcoatRoughness: 0.02 });
  m.userData.mirror = true;
  return (_bubble = patch(m, {
    key: 'bubble',
    final: `{ float sl = dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(0.3333)); diffuseColor.a = clamp(0.25 + pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0) * 0.6 + sl * 2.0, 0.0, 1.0); }`,
  }));
}
/** Bubbles on a liquid: clusters against the wall of a round vessel of radius R (mm), a few adrift. */
export function bubblesMesh(R: number, seed: number, tint: THREE.Color, count = 70): THREE.InstancedMesh {
  const r = rng(seed);
  const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const im = new THREE.InstancedMesh(g, bubbleMaterial(tint), count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const clusters = [r() * 6.28, r() * 6.28, r() * 6.28];
  for (let i = 0; i < count; i++) {
    const adrift = r() < 0.12;
    const a = adrift ? r() * 6.28 : clusters[i % 3] + (r() - 0.5) * (0.25 + 0.5 * r());
    const size = 0.22 + 0.75 * Math.pow(r(), 2.6);
    const rad = adrift ? R * Math.sqrt(r()) * 0.8 : R - size * 0.9 - Math.pow(r(), 2) * 3.2;
    const y = adrift ? 0 : 0.9 * Math.exp(-(R - rad) / 0.7);
    m4.compose(p.set(Math.cos(a) * rad * MM, y * MM, Math.sin(a) * rad * MM), q, s.set(size * MM, size * 0.8 * MM, size * MM));
    im.setMatrixAt(i, m4);
  }
  im.instanceMatrix.needsUpdate = true;
  im.userData.noShadow = true;
  im.renderOrder = 4;
  return im;
}

export interface KopiCup {
  group: THREE.Group;
  tris: number;
  /** where steam should rise from (m, in the group's frame) and how wide */
  steamAt: THREE.Vector3;
  steamR: number;
  radius: number;
}

/** Cup on its saucer, standing on y = 0, the handle towards +x. */
export function buildKopiCup(o: KopiCupOpts = {}): KopiCup {
  const kind = o.kind ?? 'kopi', seed = o.seed ?? 7, lod = o.lod ?? 0;
  const r = rng(seed);
  const group = new THREE.Group();
  let tris = 0;
  const print = floralPrintTexture();
  const ink: [number, number, number] = [30, 70, 54];
  const cream: [number, number, number] = [246, 240, 224];
  const radial = lod === 0 ? 144 : 48;

  // ---- saucer
  const sc = saucerGeometry(radial);
  const saucer = new THREE.Mesh(sc.geometry, glazeMaterial({
    key: 'saucer', body: cream, foot: sc.arc.foot, craze: 0.8, wearR: 26, wear: 0.4,
    print: { tex: print, ink, mode: 'polar', a0: 31, a1: 69, repeat: 2, arc: sc.arc.slope, turn: 0.6 },
    ring: { r: 25.2, arc: [sc.arc.slope[1] - 14, sc.arc.well[1]] },
  }));
  group.add(saucer);
  tris += triCount(sc.geometry);

  // ---- cup
  const chips = [r() * 6.28, r() * 6.28];
  const cg = cupGeometry(radial, chips);
  // the inner wall's arc length at the liquid's level (the inner profile runs downward)
  const cupMat = glazeMaterial({
    key: 'cup', body: cream, foot: cg.arc.foot, craze: 1,
    print: { tex: print, ink, mode: 'wall', a0: 6, a1: 62, repeat: 1, arc: cg.arc.wall, turn: 1.6 },
    chips: { at: chips, arc: [cg.arc.rim[0] - 1.5, cg.arc.rim[1] + 1] },
    drips: { at: [2.5, 4.4, 0.9], len: [22, 9, 34], rimY: CUP.H, arc: [cg.arc.wall[0], cg.arc.rim[1]] },
    tide: cg.arc.inner[0] + (62.5 - CUP.level) + 0.6,
  });
  const cup = new THREE.Group();
  const body = new THREE.Mesh(cg.geometry, cupMat);
  const hg = cupHandleGeometry();
  const handle = new THREE.Mesh(hg, cupMat);
  cup.add(body, handle);
  cup.position.y = SAUCER.well * MM;
  cup.position.x = 1.5 * MM; // never set down quite in the middle
  cup.rotation.y = 0.0;
  group.add(cup);
  tris += triCount(cg.geometry) + triCount(hg);

  // ---- the coffee
  const Rl = cupInnerR(CUP.level) - 0.05;
  const lg = liquidSurfaceGeometry(Rl, (rad) => {
    // depth under the surface: down to the cup's floor, or to the sloping wall
    let y = CUP.level;
    while (y > CUP.floor && cupInnerR(y) > rad) y -= 0.5;
    return CUP.level - y;
  }, lod === 0 ? 40 : 12, lod === 0 ? 96 : 32);
  const liquid = new THREE.Mesh(lg, coffeeMaterial(kind));
  liquid.position.y = CUP.level * MM;
  liquid.userData.noShadow = true;
  cup.add(liquid);
  tris += triCount(lg);
  if (lod === 0) {
    const bub = bubblesMesh(Rl, seed + 3, kind === 'kopi-o' ? linColor(120, 74, 36) : linColor(206, 164, 118));
    bub.position.y = (CUP.level + 0.05) * MM;
    cup.add(bub);
    tris += triCount(bub.geometry) * bub.count;
  }

  // ---- teaspoon in the saucer, its bowl in the well beside the cup, a drop of coffee under it
  if (o.spoon !== false) {
    const sg = teaspoonGeometry(128, lod === 0 ? 1 : 0.35);
    const sp = new THREE.Mesh(sg, steelMaterial());
    // on the saucer beside the cup: the bowl on the slope, the neck across the rim, the handle out past it
    const th = 2.0, skew = 0.96;
    const tipX = Math.cos(th) * 37, tipZ = Math.sin(th) * 37;
    const dx = Math.cos(th + skew), dz = Math.sin(th + skew);
    sp.rotation.order = 'YZX';
    sp.rotation.set(0.3, Math.atan2(-dz, dx), 0.07);
    sp.position.set(tipX * MM, 10.2 * MM, tipZ * MM);
    group.add(sp);
    tris += triCount(sg);
  }
  return { group, tris, steamAt: new THREE.Vector3(cup.position.x, (SAUCER.well + CUP.level) * MM, 0), steamR: Rl * MM, radius: SAUCER.R };
}
