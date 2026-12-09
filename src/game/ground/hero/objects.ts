// Hero ground: one material for everything set into the floor (kerbs, cover slabs, gratings and their
// channel, cast covers, thermoplastic markings, tactile tiles). The part is picked by the vertex
// attribute hgAux.w; one draw call per stretch for all of them.
//
//   0 kerb (precast concrete)   1 kerb painted black / white (LTA, alternate units)   2 cover slab
//   3 galvanised steel          4 dark channel wall / gap   5 silt and water in a channel
//   6 cast cover plate          7 cover frame              8 thermoplastic marking     9 tactile tile
//
// Own samplers: micro, L2, lettering atlas, reflection (4).
import * as THREE from 'three';
import type { HeroMatOpts } from './materials';
import { heroTextures } from './textures';
import { TEXEL } from './layout';
import { HG_BUMP, HG_COMMON } from './glsl';
import { heroWet, REFL_GLSL_APPLY, REFL_GLSL_PARS } from './wet';

let letters: THREE.CanvasTexture | null = null;
/** cast lettering for the covers: generic words in a plain cast sans, no marks of any real body */
function letterAtlas() {
  if (letters) return letters;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const rows = ['SEWER', 'WATER', 'TELECOM', 'POWER'];
  rows.forEach((w, i) => {
    g.font = 'bold 44px Arial, Helvetica, sans-serif';
    g.save();
    g.translate(256, 32 + i * 64);
    g.scale(1.0, 1.15);
    g.fillText(w, 0, 0);
    g.restore();
  });
  letters = new THREE.CanvasTexture(c);
  letters.colorSpace = THREE.NoColorSpace;
  letters.generateMipmaps = true;
  letters.minFilter = THREE.LinearMipmapLinearFilter;
  return letters;
}

export function makeObjectsMaterial(o: HeroMatOpts) {
  const tx = heroTextures(o.tier);
  const L = o.layout;
  const [ux, uz] = L.sec.d.u;
  // back faces into the shadow map: the kerbs and boxes are closed, and a front-face cast at the grazing
  // midday sun streaks their own faces with acne
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.userData.giAlbedo = new THREE.Color().setRGB(0.3, 0.3, 0.29);
  const uniforms: Record<string, THREE.IUniform> = {
    hgMicro: { value: tx.micro },
    hgL2: { value: L.l2 },
    hgLet: { value: letterAtlas() },
    hgBox: { value: new THREE.Vector4(L.s0, L.c0, 1 / (L.W * TEXEL), 1 / (L.H * TEXEL)) },
    hgU: { value: new THREE.Vector2(ux, uz) },
    hgWet: heroWet.wet,
    hgRefl: heroWet.tex,
    hgReflMat: heroWet.mat,
    hgReflOn: heroWet.on,
  };
  m.userData.extraSamplers = [tx.micro, L.l2, letterAtlas()];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.defines = { ...(sh.defines ?? {}), ZB_OWN_WET: '' };
    const dbg = (globalThis as { __hgDebug?: number }).__hgDebug;
    if (dbg) sh.defines.HG_DEBUG = String(dbg);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 hgAux;\nvarying vec4 vHgA;\nvarying vec3 vHgL;\nvarying vec3 vHgW;\nvarying vec3 vHgN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHgA = hgAux; vHgL = position; vHgW = (modelMatrix * vec4(position, 1.0)).xyz; vHgN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vHgA; varying vec3 vHgL; varying vec3 vHgW; varying vec3 vHgN;
uniform sampler2D hgMicro, hgL2, hgLet;
uniform vec4 hgBox; uniform vec2 hgU; uniform float hgWet;
${HG_COMMON}
${HG_BUMP}
${REFL_GLSL_PARS}
float hgRough = 1.0, hgMetal = 0.0, hgHB = 0.0, hgPud = 0.0, hgWetF = 0.0;
`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  int kind = int(vHgA.w + 0.5);
  vec2 p = vHgL.xz;
  vec2 luv = (p - hgBox.xy) * hgBox.zw;
  vec4 L2 = texture2D(hgL2, luv);
  vec2 wp = vHgW.xz;
  // micro grain in a plane that suits the face (side faces use s and height)
  vec3 an = abs(vHgN);
  vec2 mp = an.y > 0.6 ? p : (an.x > an.z ? vHgL.zy : vHgL.xy);
  vec4 mic = texture2D(hgMicro, mp / 0.32 + vec2(0.13, 0.71) * vHgA.z);
  vec3 col = vec3(0.5); float rough = 0.85, metal = 0.0, hb = 0.0, poro = 0.5;
  float up = smoothstep(0.5, 0.9, vHgN.y);
  if (kind <= 2) {
    // precast concrete: C20/25 kerb, C25/30 slabs; grey with a warm cast, exposed fines, each unit its own batch
    float unit = floor(vHgA.z + 0.5); // interpolated: round it, or even units flip colour on rounding noise
    float tone = 0.9 + 0.2 * hgH1(vec2(unit, 3.7));
    col = vec3(0.34, 0.33, 0.31) * tone * (0.82 + 0.36 * mic.r);
    col *= 0.92 + 0.16 * hgN(wp * 3.0);
    float v = vHgA.y; // kerb profile: 0 channel .. 0.38 face top .. 0.5 chamfer .. 0.56 top .. 1 back
    if (kind == 1) {
      // alternate units black and white gloss enamel, chalky and chipped back to the concrete
      bool black = mod(unit, 2.0) > 0.5;
      vec3 paint = black ? vec3(0.03, 0.03, 0.032) : vec3(0.62, 0.62, 0.6);
      // chips: small, mostly on the arris and the foot of the face; the rest of the paint holds
      // noise in metres on the profile (v spans about 0.45 m round it)
      vec2 pm = vec2(vHgA.x, v * 0.45);
      float chip = hgN(pm * 70.0) * 0.6 + hgN(pm * 19.0 + 3.0) * 0.4;
      float arris = 1.0 - smoothstep(0.0, 0.07, abs(v - 0.47));
      float bare = smoothstep(0.84, 0.88, chip + arris * 0.16 + (1.0 - smoothstep(0.0, 0.08, v)) * 0.1);
      // tyre scrub along the foot of the face: black rubber on the white, grey on the black
      float scrub = (1.0 - smoothstep(0.05, 0.22, v)) * smoothstep(0.35, 0.7, hgN(vec2(vHgA.x * 4.0, v * 2.0)));
      col = mix(paint * (0.92 + 0.16 * mic.r), col, bare);
      col = mix(col, vec3(0.06, 0.06, 0.06), scrub * (black ? 0.0 : 0.6));
      rough = mix(0.5, 0.85, bare);
      poro = mix(0.15, 0.5, bare);
    }
    // the face collects silt and rubber at its foot; rain streaks run down; dirt on the top in the lee
    float face = 1.0 - step(0.4, v);
    float foot = (1.0 - smoothstep(0.0, 0.16, v)) * (0.6 + 0.4 * hgN(wp * 2.3)) * face;
    float streak = smoothstep(0.55, 0.85, hgN(vec2(vHgA.x * 14.0, v * 0.45 * 3.0))) * face * (1.0 - v * 2.0);
    float g = clamp(foot * 0.8 + streak * 0.35 + L2.b * up * 0.6, 0.0, 1.0);
    if (kind == 1) g *= 0.5; // gloss enamel sheds the dirt; it gathers only at the very foot
    col = mix(col, col * vec3(0.45, 0.43, 0.39), g);
    // joint mortar at the unit ends
    float jn = min(vHgA.x, 0.98 - vHgA.x);
    if (kind <= 1) col *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.006, jn));
    if (kind == 2) {
      // cover slab: two lifting holes filled with grout, worn smooth where walked
      col = mix(col, col * 1.06, L2.g * 0.5);
    }
    rough = mix(rough, 0.95, g);
  } else if (kind == 3) {
    // hot-dip galvanised: spangle grey, dulled to white rust, rust brown where the zinc is worn through
    float sp = hgN(wp * 60.0) * 0.5 + hgN(wp * 13.0) * 0.5;
    col = vec3(0.42, 0.43, 0.44) * (0.75 + 0.35 * sp);
    float rust = smoothstep(0.62, 0.85, hgN(wp * 7.0 + vHgA.z * 9.0) * 0.6 + (1.0 - up) * 0.25 + hgN(wp * 31.0) * 0.3);
    col = mix(col, vec3(0.2, 0.09, 0.04), rust * 0.85);
    col = mix(col, vec3(0.56, 0.56, 0.54), smoothstep(0.6, 0.9, hgN(wp * 17.0)) * 0.4 * (1.0 - rust)); // white rust
    metal = mix(0.75, 0.1, rust);
    rough = mix(0.5, 0.9, rust);
    // the bar tops polished by feet and tyres
    rough = mix(rough, 0.32, up * 0.6 * (1.0 - rust));
    poro = 0.1;
  } else if (kind == 4) {
    col = vec3(0.05, 0.048, 0.045) * (0.6 + 0.6 * mic.r);
    rough = 0.9;
    poro = 0.8;
  } else if (kind == 5) {
    // the channel floor: dark silt, a leaf or two, a film of water that shows the sky through the bars
    float leaf = smoothstep(0.62, 0.7, hgN(wp * 9.0 + 3.0));
    col = mix(vec3(0.045, 0.04, 0.033), vec3(0.14, 0.09, 0.04), leaf);
    float pool = smoothstep(0.35, 0.5, hgN(wp * 2.0));
    rough = mix(0.8, 0.05, pool);
    col *= mix(1.0, 0.5, pool);
    poro = 0.0;
  } else if (kind == 6 || kind == 7) {
    // cast iron, bitumen-coated, worn to bare metal on the raised pattern
    vec2 q = vHgA.xy; // plate metres from its centre
    int code = int(floor(vHgA.z + 0.5));
    float relief = 0.0;
    if (kind == 6) {
      if (code == 1) {
        // sewer cover: a raised chequer of diamonds round a plain panel with the word
        vec2 r = mat2(0.7071, 0.7071, -0.7071, 0.7071) * q / 0.035;
        vec2 f = abs(fract(r) - 0.5);
        relief = step(max(f.x, f.y), 0.32);
        vec2 panel = abs(q) - vec2(0.2, 0.06);
        if (max(panel.x, panel.y) < 0.0) {
          vec2 lu = vec2(q.x / 0.4 + 0.5, 1.0 - (q.y / 0.12 + 0.5)) ;
          relief = texture2D(hgLet, vec2(lu.x, (lu.y + 0.0) * 0.25)).r;
        }
        // two keyholes
        relief = mix(relief, -1.0, step(length(vec2(abs(q.x) - 0.3, q.y)), 0.018));
      } else if (code == 2) {
        // valve box: concentric rings and the word round the middle
        float rr = length(q);
        relief = step(0.5, fract(rr / 0.018)) * step(0.06, rr);
        if (abs(q.y) < 0.035 && abs(q.x) < 0.1) relief = texture2D(hgLet, vec2(q.x / 0.2 + 0.5, (1.0 - (q.y / 0.07 + 0.5)) * 0.25 + 0.25)).r;
      } else if (code == 3) {
        // telecom: parallel ribs across, a plain band with the word
        relief = step(0.55, fract(q.x / 0.032));
        if (abs(q.y) < 0.05 && abs(q.x) < 0.24) relief = texture2D(hgLet, vec2(q.x / 0.48 + 0.5, (1.0 - (q.y / 0.1 + 0.5)) * 0.25 + 0.5)).r;
      } else if (code == 5) {
        // tree grate: radial slots round the trunk hole
        float rr = length(q);
        float a = atan(q.y, q.x);
        relief = step(0.45, fract(a / 6.2831853 * 48.0)) * step(0.28, rr) * step(rr, 0.56);
        relief = mix(relief, -1.0, step(rr, 0.27)); // the pit: soil and mulch
        relief = max(relief, step(0.56, max(abs(q.x), abs(q.y))) * 0.6);
      }
    }
    float pit = step(relief, -0.5);
    relief = max(relief, 0.0);
    // bitumen black on the recesses, worn to grey iron on the tops, rust in the frame gap
    col = mix(vec3(0.035, 0.034, 0.033), vec3(0.17, 0.165, 0.16) * (0.8 + 0.3 * hgN(wp * 40.0)), relief * (0.5 + 0.5 * L2.g + 0.3));
    col = mix(col, vec3(0.13, 0.07, 0.035), smoothstep(0.7, 0.9, hgN(wp * 11.0)) * 0.5 * (1.0 - relief));
    if (code == 5 && pit > 0.5) col = vec3(0.09, 0.065, 0.045) * (0.6 + 0.8 * hgN(wp * 30.0));
    else if (pit > 0.5) col = vec3(0.01);
    metal = relief * 0.55;
    rough = mix(0.75, 0.38, relief);
    hb = relief * 0.003 - pit * 0.004;
    if (kind == 7) { col = vec3(0.12, 0.115, 0.11) * (0.8 + 0.4 * hgN(wp * 25.0)); metal = 0.4; rough = 0.55; hb = 0.0; }
    poro = 0.1;
  } else if (kind == 8) {
    // thermoplastic: white or yellow, glass beads glint, grey with dirt, worn through where tyres cross
    int code = int(vHgA.z + 0.5);
    vec3 base = code == 1 ? vec3(0.62, 0.42, 0.06) : code == 2 ? vec3(0.45, 0.06, 0.05) : vec3(0.7, 0.7, 0.68);
    float dirt = 0.25 + 0.35 * L2.b + 0.2 * hgN(wp * 0.7);
    col = mix(base, base * vec3(0.55, 0.53, 0.5), dirt);
    // wear: in the wheel paths the line is ground thin and broken back to the asphalt beneath
    float worn = L2.g * (0.55 + 0.6 * hgN(wp * 9.0)) + 0.25 * hgN(wp * 2.0);
    if (worn > 0.82) discard;
    col *= mix(1.0, 0.7, smoothstep(0.4, 0.8, worn));
    // beads: tiny bright points, half sunk
    float bead = step(0.985, hgH1(floor(wp * 1400.0)));
    rough = mix(0.55, 0.25, bead);
    col += bead * 0.08;
    hb = (hgN(wp * 300.0) - 0.5) * 0.0003 + bead * 0.0004;
    poro = 0.2;
  } else if (kind == 9) {
    // tactile: yellow porcelain / polymer, the dome tops worn paler, grime round their feet
    col = vec3(0.6, 0.42, 0.04) * (0.9 + 0.2 * hgH1(vec2(vHgA.z, 1.0)));
    float foot = 1.0 - smoothstep(0.4, 0.95, vHgN.y);
    col = mix(col, vec3(0.16, 0.13, 0.08), foot * 0.35 + L2.b * 0.3);
    col = mix(col, col * 1.15 + 0.03, smoothstep(0.95, 1.0, vHgN.y) * L2.g);
    rough = 0.55;
    poro = 0.2;
  }
  // wet: every part darkens by its porosity and goes glossy (the channel floor already is)
  float w = clamp(max(hgWet, L2.a * up * 0.8), 0.0, 1.0);
  if (kind != 5) {
    col *= mix(1.0, mix(0.85, 0.5, poro), w);
    rough = mix(rough, mix(0.2, 0.35, poro), w);
  }
  hgWetF = w;
  diffuseColor.rgb = col;
#if defined(HG_DEBUG) && HG_DEBUG == 5
  diffuseColor.rgb = vec3(0.5);
#endif
  hgRough = clamp(rough, 0.03, 1.0);
  hgMetal = metal;
  hgHB = hb;
}
`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = hgRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = hgMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = hgBump(-vViewPosition, normal, hgHB, faceDirection);')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + REFL_GLSL_APPLY);
  };
  m.customProgramCacheKey = () => 'heroObj' + o.tier;
  return m;
}
