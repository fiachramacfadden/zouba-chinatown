import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { lin, patch } from './heroMaterial';
import { MM, lathe, smoothProfile } from './shapes';

// Plates, saucers, bowls and cups: turned forms with a glaze. The glaze is a clear coat over a
// body colour; what makes it a used kopitiam piece is in the shader, driven by where on the
// profile a point lies (aProf: arc length, radius, height in mm): the unglazed, worn foot ring,
// an under-glaze print, crazing (the fine crackle of an old glaze, stained where coffee has
// stood), chips on the rim, drips of coffee, utensil scratches in the well.

export interface GlazeOpts {
  key: string;
  /** body colour under the glaze, sRGB bytes */
  body: [number, number, number];
  /** unglazed foot: profile arc lengths (mm) between which the clay is bare */
  foot?: [number, number];
  /** utensil scratches in the well out to this radius (mm), strength 0..1 */
  wearR?: number;
  wear?: number;
  /** melamine instead of glazed ceramic: softer highlight, finer scratches */
  melamine?: boolean;
  /** scuffed, dulled patches where the gloss has been scoured off (melamine washed for years), 0..1 */
  scuff?: number;
  /**
   * under-glaze print: the ink texture, its colour, and where it goes. 'wall' wraps it round a
   * wall between two heights; 'polar' bends it round a rim between two radii. `arc` limits it to
   * a stretch of the profile (so the inside of a cup stays plain).
   */
  print?: { tex: THREE.Texture; ink: [number, number, number]; mode: 'wall' | 'polar'; a0: number; a1: number; repeat: number; arc: [number, number]; turn?: number };
  /** crazing 0..1 */
  craze?: number;
  /** rim chips: angles (rad) round the rim, and the profile arc range of the rim */
  chips?: { at: number[]; arc: [number, number] };
  /** coffee run down the outside from the rim: angles (rad), lengths (mm); the rim's height and the arc range of the outer wall */
  drips?: { at: number[]; len: number[]; rimY: number; arc: [number, number] };
  /** a tide line inside a cup: the profile arc at the liquid's level (arc decreases upward on the inner wall) */
  tide?: number;
  /** ring stain left by a cup's foot: radius (mm) on a saucer's well, and the arc range of the well */
  ring?: { r: number; arc: [number, number] };
}

const f1 = (v: number) => v.toFixed(2);

export function glazeMaterial(o: GlazeOpts): THREE.MeshPhysicalMaterial {
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: o.melamine ? 0.34 : 0.3, clearcoat: o.melamine ? 0.55 : 1, clearcoatRoughness: o.melamine ? 0.16 : 0.045, side: THREE.DoubleSide });
  m.userData.mirror = true;
  const foot = o.foot ?? [-1, -1];
  const uniforms: Record<string, THREE.IUniform> = { uCrumb: { value: tex } };
  const extra: THREE.Texture[] = [tex];
  if (o.print) { uniforms.uPrint = { value: o.print.tex }; extra.push(o.print.tex); }
  const coffee = lin(104, 58, 22);
  const drips = o.drips ?? { at: [], len: [], rimY: 0, arc: [0, 0] as [number, number] };
  return patch(m, {
    key: 'glaze:' + o.key,
    uniforms,
    extraSamplers: extra,
    shared: 'varying vec3 vProf; varying vec3 vObj;',
    vertexPars: 'attribute vec3 aProf;',
    vertex: 'vProf = aProf; vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} ${o.print ? 'uniform sampler2D uPrint;' : ''}
      float glzFoot; float glzWear; float glzBare; float glzScuff;
      vec2 glzHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // distance to the nearest cell wall of a jittered lattice: the crackle of a glaze
      float glzCrackle(vec2 p) {
        vec2 ip = floor(p), fp = fract(p); float d1 = 9.0, d2 = 9.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)); vec2 o2 = glzHash(ip + g); float d = length(g + o2 - fp);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return d2 - d1;
      }`,
    color: `{
      vec4 n1 = crumbN(vObj, 31.0, 0.0), n2 = crumbN(vObj, 7.1, 0.2);
      float ang = atan(vObj.z, vObj.x);
      glzFoot = smoothstep(${f1(foot[0])} - 0.4, ${f1(foot[0])} + 0.2, vProf.x) * (1.0 - smoothstep(${f1(foot[1])} - 0.2, ${f1(foot[1])} + 0.4, vProf.x));
      glzBare = glzFoot;
      vec3 body = ${lin(...o.body)};
      // slight unevenness of the glaze thickness
      body *= 0.97 + 0.06 * n1.a;
      ${o.print ? `{
        float inArc = step(${f1(o.print.arc[0])}, vProf.x) * step(vProf.x, ${f1(o.print.arc[1])});
        vec2 puv = vec2((ang + ${f1(o.print.turn ?? 0)}) / 6.2831853 * ${f1(o.print.repeat)}, (${o.print.mode === 'wall' ? 'vProf.z' : 'vProf.y'} - ${f1(o.print.a0)}) / ${f1(o.print.a1 - o.print.a0)});
        float ink = texture2D(uPrint, puv).a * inArc * step(0.0, puv.y) * step(puv.y, 1.0);
        // the transfer never took evenly: thin patches, and wear on a piece washed ten thousand times
        ink *= 0.72 + 0.4 * n2.a - 0.25 * smoothstep(0.55, 0.8, n1.a);
        body = mix(body, ${lin(...o.print.ink)}, clamp(ink * 1.25, 0.0, 1.0) * 0.94);
      }` : ''}
      ${o.craze ? `{
        float cr = glzCrackle(vec2(ang * max(vProf.y, 6.0), vProf.x) / 3.4 + n1.rg * 0.8);
        float line = (1.0 - smoothstep(0.0, 0.03, cr)) * ${f1(o.craze)} * smoothstep(0.35, 0.7, n1.a + 0.1);
        body = mix(body, body * vec3(0.7, 0.6, 0.48), line * 0.22);
      }` : ''}
      ${o.tide !== undefined ? `{
        // coffee has stood at this level: a brown line, feathered above it, darker in the crackle
        float up = ${f1(o.tide)} - vProf.x;
        float t = smoothstep(-0.3, 0.2, up) * (1.0 - smoothstep(0.4, 2.6 + 2.0 * n1.a, up)) * step(vProf.x, ${f1(o.tide)} + 0.5);
        body = mix(body, ${coffee}, t * (0.25 + 0.3 * n2.a));
      }` : ''}
      ${o.drips ? `{
        float inArc = step(${f1(o.drips.arc[0])}, vProf.x) * step(vProf.x, ${f1(o.drips.arc[1])});
        float dr = 0.0;
        ${drips.at.map((a, i) => `{
          float da = atan(sin(ang - ${f1(a)}), cos(ang - ${f1(a)})) * vProf.y;     // mm round the wall
          float down = ${f1(drips.rimY)} - vProf.z;
          float w = 0.9 + 0.6 * n2.a - 0.4 * smoothstep(0.0, ${f1(drips.len[i])}, down);
          float s = (1.0 - smoothstep(w * 0.55, w, abs(da + (n1.a - 0.5) * 1.5))) * (1.0 - smoothstep(${f1(drips.len[i] - 2.5)}, ${f1(drips.len[i])}, down));
          // a bead where the run stopped
          s = max(s, 1.0 - smoothstep(0.9, 1.4, length(vec2(da, down - ${f1(drips.len[i] - 1)}))));
          dr = max(dr, s);
        }`).join('\n')}
        body = mix(body, ${coffee}, dr * inArc * 0.62);
      }` : ''}
      ${o.ring ? `{
        float inArc = step(${f1(o.ring.arc[0])}, vProf.x) * step(vProf.x, ${f1(o.ring.arc[1])});
        float rr = abs(vProf.y - ${f1(o.ring.r)} + (n1.a - 0.5) * 1.6);
        float ringS = (1.0 - smoothstep(0.5, 1.7, rr)) * smoothstep(0.3, 0.55, crumbN(vObj, 43.0, 0.5).a + 0.15);
        // and a spill that crept outward on one side
        ringS = max(ringS, 0.8 * (1.0 - smoothstep(0.0, 5.0 + 6.0 * n1.a, vProf.y - ${f1(o.ring.r)})) * step(${f1(o.ring.r)}, vProf.y + 1.0) * smoothstep(0.5, 0.9, cos(ang - 2.2)));
        body = mix(body, ${coffee}, ringS * inArc * 0.6);
      }` : ''}
      // utensil marks: sparse fine straight scratches in three directions, only in the well
      vec2 q = vObj.xz;
      float sc = 0.0;
      sc = max(sc, smoothstep(0.80, 0.86, texture(uCrumb, vec3(dot(q, vec2(0.96, 0.28)) * 0.011, dot(q, vec2(-0.28, 0.96)) * 0.21, 0.3)).a));
      sc = max(sc, smoothstep(0.80, 0.86, texture(uCrumb, vec3(dot(q, vec2(0.5, 0.866)) * 0.013, dot(q, vec2(-0.866, 0.5)) * 0.19, 0.6)).a));
      sc = max(sc, smoothstep(0.82, 0.88, texture(uCrumb, vec3(dot(q, vec2(-0.6, 0.8)) * 0.009, dot(q, vec2(0.8, 0.6)) * 0.23, 0.9)).a));
      glzWear = ${f1(o.wear ?? 0)} * (1.0 - smoothstep(${f1((o.wearR ?? 0) * 0.6)}, ${f1(o.wearR ?? 0.001)}, vProf.y)) * sc;
      body = mix(body, body * vec3(0.62, 0.62, 0.64), glzWear * 0.6);
      glzScuff = 0.0;
      ${o.scuff ? `{
        // dull patches: broad areas scoured matt, with the fine arcs of the scourer inside them
        float patchy = smoothstep(0.46, 0.7, 0.6 * crumbN(vObj, 47.0, 0.15).a + 0.4 * n1.a);
        float arcs = texture(uCrumb, vec3(length(vObj.xz + vec2(31.0, 12.0)) * 0.9, atan(vObj.z + 12.0, vObj.x + 31.0) * 0.6, 0.45)).a;
        glzScuff = ${f1(o.scuff)} * patchy * (0.55 + 0.45 * arcs);
        body = mix(body, body * vec3(1.05, 0.98, 0.96) + 0.012, glzScuff * 0.5);
      }` : ''}
      ${o.chips ? `{
        float inArc = step(${f1(o.chips.arc[0])}, vProf.x) * step(vProf.x, ${f1(o.chips.arc[1])});
        float ch = 0.0;
        ${o.chips.at.map((a, i) => `ch = max(ch, 1.0 - smoothstep(${f1(0.7 + (i % 3) * 0.3)}, ${f1(1.0 + (i % 3) * 0.35)}, length(vec2(atan(sin(ang - ${f1(a)}), cos(ang - ${f1(a)})) * vProf.y, vProf.x - ${f1(o.chips!.arc[0] + 1.6)})) + (n2.a - 0.5) * 0.8));`).join('\n')}
        glzBare = max(glzBare, ch * inArc);
      }` : ''}
      // bare, slightly dirty clay where there is no glaze
      vec3 clay = ${lin(214, 204, 186)} * (0.82 + 0.3 * n2.a);
      diffuseColor.rgb = mix(body, clay, glzBare);
    }`,
    rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.62, glzScuff), 0.85, glzBare);',
    lit: `#ifdef USE_CLEARCOAT
      // no glaze on bare clay; scuffed glaze where utensils have been
      float glzKeep = (1.0 - glzBare) * (1.0 - 0.5 * glzWear) * (1.0 - 0.8 * glzScuff);
      clearcoatSpecularIndirect *= glzKeep; clearcoatSpecularDirect *= glzKeep;
    #endif`,
  });
}

/** arc length along a profile at which it first reaches each index */
function arcs(profile: [number, number][]): number[] {
  const a = [0];
  for (let i = 1; i < profile.length; i++) a.push(a[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  return a;
}
export interface Turned {
  geometry: THREE.BufferGeometry;
  /** profile arc ranges (mm) of the named parts, for the glaze */
  arc: Record<string, [number, number]>;
}
function turned(parts: Record<string, [number, number][]>, radial: number, wobble?: (a: number, r: number, y: number) => [number, number]): Turned {
  const names = Object.keys(parts);
  const all: [number, number][] = [];
  const mark: Record<string, [number, number]> = {};
  for (const n of names) { mark[n] = [all.length, all.length + parts[n].length - 1]; all.push(...parts[n]); }
  // smooth the whole, then find where each part's first and last points fell
  const SUB = 5, sm = smoothProfile(all, SUB), a = arcs(sm);
  const arc: Record<string, [number, number]> = {};
  for (const n of names) arc[n] = [a[Math.min(sm.length - 1, mark[n][0] * SUB)], a[Math.min(sm.length - 1, mark[n][1] * SUB)]];
  return { geometry: lathe(sm, radial, wobble), arc };
}

/** A shallow coupe plate, 206 mm across: wide flat well, gently rising rim, a low foot ring. */
export function plateGeometry(radial = 160): THREE.BufferGeometry {
  const under: [number, number][] = [[0, 2.2], [52, 2.2], [56, 2.0], [58.5, 0.2], [60, 0], [62.5, 0], [64, 0.4], [65, 2.6], [72, 4.2], [86, 9], [97, 15.6], [102, 19.2]];
  const rim: [number, number][] = [[103.2, 20.6], [102.8, 21.9], [101.2, 22.3]];
  const top: [number, number][] = [[98, 20.4], [88, 13.6], [76, 8.2], [66, 5.6], [56, 4.9], [30, 4.7], [0, 4.7]];
  return lathe(smoothProfile([...under, ...rim, ...top], 5), radial);
}
export const PLATE = { well: 4.7, wellR: 58, R: 103.2, footArc: [57, 67] as [number, number] };

// ---- the kopitiam cup and saucer. Sizes read from Kopi.jpg (2014-03-18): the cup about 65 mm
// high and 79 mm across its thick rounded lip, near-straight sides; the saucer deep, 142 mm across.
export const CUP = { H: 65, R: 39.6, innerR: 34.2, level: 55.5, floor: 6.2 };
export function cupInnerR(y: number): number {
  // radius of the inside wall at a height (mm), from the profile below
  const p: [number, number][] = [[6.2, 12], [7.2, 22], [10.5, 27.5], [18, 30], [30, 31.5], [45, 33], [58, 34.2], [62.5, 34.8]];
  for (let i = 1; i < p.length; i++) if (y <= p[i][0]) { const t = (y - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * Math.max(0, t); }
  return 34.8;
}
export function cupGeometry(radial = 144, chips: number[] = []): Turned {
  return turned({
    under: [[0, 2.5], [18, 2.5], [20, 2.2]],
    foot: [[21, 0.3], [22, 0], [24.5, 0], [25.5, 0.6]],
    wall: [[26.2, 2.6], [29, 5], [32.5, 10], [34.5, 18], [36, 30], [37.5, 45], [38.8, 58], [39.3, 62]],
    rim: [[39.6, 63.6], [38.6, 64.8], [36.8, 65], [35.3, 64.2]],
    inner: [[34.8, 62.5], [34.2, 58], [33, 45], [31.5, 30], [30, 18], [27.5, 10.5], [22, 7.2], [12, 6.2], [0, 6.2]],
  }, radial, (a, r, y) => {
    // thrown and fired by the thousand: not quite round; and the rim has lost a flake or two
    let dr = 0.25 * Math.sin(a * 2 + 0.7) + 0.12 * Math.sin(a * 5), dy = 0;
    if (y > 61 && r > 36) for (const c of chips) { const d = Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) * r; if (d < 1.6) { dr -= 0.5 * (1 - d / 1.6); dy -= 0.6 * (1 - d / 1.6); } }
    return [dr, dy];
  });
}
/** The ear handle: an oval rod bent in a C, both ends sunk into the wall. On the +x side. */
export function cupHandleGeometry(): THREE.BufferGeometry {
  const path: [number, number][] = [[35.5, 50.5], [41, 53], [50, 53.5], [57.5, 48], [60, 39], [57, 30], [49.5, 23.5], [41, 20.5], [33.5, 19.5]];
  const sm = smoothProfile(path, 6), N = sm.length, SEG = 18;
  const pos: number[] = [], prof: number[] = [], idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const p = sm[i], q = sm[Math.min(N - 1, i + 1)], o = sm[Math.max(0, i - 1)];
    const tx = q[0] - o[0], ty = q[1] - o[1], tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl; // in-plane normal
    const t = i / (N - 1), flare = 1 + 0.5 * Math.pow(Math.abs(t * 2 - 1), 6); // thicker where it joins
    const w = 5.4 * flare, th = 3.4 * flare;
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const cx = Math.cos(a) * th, cz = Math.sin(a) * w * (0.82 + 0.18 * Math.abs(Math.cos(a)));
      pos.push((p[0] + nx * cx) * MM, (p[1] + ny * cx) * MM, cz * MM);
      prof.push(-100, p[0], p[1]);
    }
  }
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < SEG; j++) {
      const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aProf', new THREE.Float32BufferAttribute(prof, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const SAUCER = { well: 5.2, R: 71, H: 22.2, ringR: 27 };
export function saucerGeometry(radial = 160): Turned {
  return turned({
    under: [[0, 3], [24, 3], [26, 2.6]],
    foot: [[27.5, 0.3], [29, 0], [31.5, 0], [33, 0.8]],
    out: [[34, 3.2], [45, 6.5], [58, 12], [66, 17], [70, 20]],
    rim: [[71, 21.2], [70.4, 22.2], [69, 22.2]],
    slope: [[66, 19.6], [58, 14.5], [46, 9], [35, 6.2], [30, 5.7], [28, 5.9]],
    well: [[26, 5.2], [14, 5.2], [0, 5.2]],
  }, radial, (a) => [0.3 * Math.sin(a * 2 + 2.1), 0.25 * Math.sin(a * 3 + 0.4)]);
}
