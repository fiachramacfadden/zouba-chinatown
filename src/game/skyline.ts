import * as THREE from 'three';
import { FACADE_NIGHT } from './facadeKit';
import { makeCanvas, rng, streaks, tex, weatherCanvas } from './procTex';
import { PINNACLE_BRIDGE_STOREYS, PINNACLE_H } from './skylineFixes';

// The skyline without Google's 3D Tiles: plain massing for every building the procedural town does not
// rebuild (the towers over 45 m round the play area, and everything past its 450 m edge), at the
// heights in the building list after skylineFixes.ts. Background buildings, so each is one extruded
// footprint with a facade texture of the right rhythm and colour for its type: HDB slabs (2.8 m
// storeys, window bands), The Pinnacle@Duxton (grey precast, sky gardens at storeys 26 and 50),
// office towers (curtain wall), mid-rise blocks and the low streets past the edge.
//
// It only shows when the tiles are off (no Maps key, or they failed to start): with tiles on, the
// photogrammetry draws these buildings. Five materials, one merged mesh each: about six draw calls
// and a few thousand triangles for the whole skyline.

type Ring = [number, number][];
export type SkyKind = 'hdb' | 'pinnacle' | 'office' | 'block' | 'low';
export interface SkylineInput {
  p: Ring;
  /** roof height (m) */
  h: number;
  /** where the massing starts (top of the procedural podium under a tower, else 0) */
  base: number;
  kind: SkyKind;
  /** HDB block label, e.g. "Blk 1A Cantonment Rd" (Pinnacle sky bridges link these in order) */
  label?: string;
  /** shown whether or not the 3D tiles are on (where the tiles are clipped, e.g. Blk 333) */
  always?: boolean;
}

/** facade styles: the input kind, with HDB blocks split by estate (colours from dated photos) */
type Style = 'pinnacle' | 'hlFlat' | 'hlCorr' | 'tppFlat' | 'tppCorr' | 'kaFlat' | 'kaCorr' | 'office' | 'block' | 'low';

/** tile width (m) and storeys per texture repeat, storey height (m) */
const SPEC: Record<Style, { w: number; storeys: number; storey: number; tints: string[] }> = {
  // The Pinnacle@Duxton (2023-08-14, 2024-01-22 Commons photos): off-white precast in an irregular
  // checkerboard of plug-in bay windows, planter boxes and balconies; pale grey-blue glazing
  pinnacle: { w: 20.8, storeys: 16, storey: PINNACLE_H / 50, tints: ['#ffffff'] },
  // Hong Lim (2025-09-12 photo): putty walls, olive-green corridor fascias
  hlFlat: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  hlCorr: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  // Tanjong Pagar Plaza (2019-02-09 photo, older than wanted): light grey and white, dark-green bands
  tppFlat: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  tppCorr: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  // Kreta Ayer / Chinatown Complex blocks (2024-09-24 photo): white with red-pink bands and panels
  kaFlat: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  kaCorr: { w: 24, storeys: 8, storey: 2.8, tints: ['#ffffff'] },
  // CBD office towers: glass curtain wall; tint per tower
  // (tints blue: the glass is mostly reflection, and the tint colours it; the v04 photo's curtain walls read deep blue)
  // (v04 at the photo's 62 mm, 2026-12: the CBD cluster reads as separate towers of clearly different glass, one deep
  // blue-black, one silver, one green-grey, so the tints spread wider than the old five pale blues)
  office: { w: 18, storeys: 8, storey: 3.9, tints: ['#b9cfe8', '#8ea9cc', '#c3d4e4', '#e2e6ea', '#7d99c0', '#a8b8b4', '#6f86a6', '#cfd6dc'] },
  // mid-rise blocks and hotels: punched windows in render
  block: { w: 13.6, storeys: 4, storey: 3.4, tints: ['#ece8de', '#e3ddd0', '#d9d8d2', '#efe9dc', '#dcd3c2'] },
  // low streets past the edge: shophouse-scale storeys with timber windows
  low: { w: 8.8, storeys: 3, storey: 3.6, tints: ['#efe3c4', '#e8d6c0', '#dfe7de', '#e9dfd2', '#f2ece0', '#dcd2e0'] },
};

// Aerial perspective for the far massing: by day the air between the street and a tower 300 m off is a veil of
// bright, blue-white haze (the CBD towers in the dated midday photos read sRGB about 117 142 165, a third of the
// way to the sky). Mixed in the lit colour by view distance, gone at night.
// (frame-matched at v04, 2026-12: towers 300-600 m off read sRGB 171-190 grey against the photo's 116-130 blue;
// the scene fog was the cause, so the massing now skips it and this term alone does the falloff)
// (falloff 500 m -> 1100 m once the real towers came in at 700-1300 m, 2026-12: at 500 m every curtain wall went to the
// same pale haze and the cluster read as one flat wall; the photo keeps each tower's tone and its window grid)
// (golden frame, 2026-12-10: the towers' darks read sRGB 110 against the photo's 84-93 and judges called them soft
// cards: falloff 1100 -> 1500 m, glass a little deeper with more panel-to-panel spread)
// (haze colour measured at v04 with the fog off: 0.15 0.2 0.29 gave towers 113 133 158 / 127 139 161 against the
// photo's 116 141 164 / 130 146 163)
const HAZE_DAY = new THREE.Color(0.16, 0.21, 0.3);
const HAZE = { value: HAZE_DAY.clone() };
function addAerialHaze(m: THREE.Material) {
  // the scene's fog is tuned for the street; on the towers 300-600 m off it washed the glass to pale grey (v04
  // trace, 2026-12: tower sRGB 171 184 191 with fog, 34 45 65 without, photo 116 141 164), so the far massing
  // takes its aerial perspective from this term alone
  (m as THREE.MeshStandardMaterial).fog = false;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uZbHaze = HAZE;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uZbHaze;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uZbHaze, (1.0 - exp(-length(vViewPosition) / 1500.0)) * step(0.001, dot(uZbHaze, vec3(1.0))));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'zb-skyline-haze';
}

// Curtain walls as seen from the street at 700-1300 m (v04 frame match, 2026-12-10): what reads at that range is
// the floor rhythm (a dark spandrel band every ~4 m), the mullion rhythm (~1.5 m), panel-to-panel differences in the
// glass, and the reflection of the sky and of the neighbouring towers. All of it is worked out in world space with
// box-filtered (fwidth) pulses, so a band shrinks to its average grey as it falls under a pixel instead of shimmering
// or vanishing in the mip chain; the sky and neighbour reflection is a cheap analytic environment, no cube camera.
function addCurtainWall(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCwW;\nvarying vec3 vCwN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCwW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCwN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCwW;
varying vec3 vCwN;
float cwH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// box-filtered periodic pulse: share 'a' of each period at its top, averaged over the pixel footprint w
float cwP(float x, float a, float w) {
  w = max(w, 1e-4);
  float x0 = x - 0.5 * w, x1 = x + 0.5 * w;
  float F0 = floor(x0) * a + max(fract(x0) - (1.0 - a), 0.0);
  float F1 = floor(x1) * a + max(fract(x1) - (1.0 - a), 0.0);
  return (F1 - F0) / w;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  vec3 cwN = normalize(vCwN);
  float cwWall = 1.0 - step(0.6, abs(cwN.y));
  vec2 cwT = vec2(-cwN.z, cwN.x);
  float cwFy = vCwW.y / 4.0;
  float cwFx = dot(vCwW.xz, cwT) / 1.5;
  float cwWy = fwidth(cwFy), cwWx = fwidth(cwFx);
  float cwBand = cwP(cwFy, 0.28, cwWy);
  float cwMul = cwP(cwFx, 0.09, cwWx);
  // per tower: its own panel rhythm and glass depth, from where it stands
  float cwTw = cwH(floor(vCwW.xz / 60.0));
  float cwCell = cwH(vec2(floor(cwFx), floor(cwFy)) + cwTw * 17.0);
  float cwFade = 1.0 - smoothstep(0.35, 1.2, max(cwWx, cwWy));
  vec3 cwGlass = vColor.rgb * (0.26 + 0.32 * cwTw) * (1.0 + (cwCell - 0.5) * 1.1 * cwFade);
  vec3 cwSpandrel = mix(vec3(0.08, 0.09, 0.1), vColor.rgb * 0.5, 0.3 + 0.3 * cwTw);
  vec3 cwMullion = vec3(0.62, 0.65, 0.66);
  vec3 cwCol = mix(mix(cwGlass, cwSpandrel, cwBand), cwMullion, cwMul * (0.5 + 0.4 * cwTw));
  diffuseColor.rgb = mix(diffuseColor.rgb, cwCol, cwWall);
  float cwGlassShare = cwWall * (1.0 - cwBand) * (1.0 - cwMul);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
    // sky and neighbour reflection: the view ray mirrored in the wall; above a horizon that varies by panel column it
    // sees the bright hazy sky, below it the darker towers across the street (blocks, not a smooth gradient)
    vec3 cwV = normalize(vCwW - cameraPosition);
    vec3 cwR = reflect(cwV, cwN);
    float cwDay = step(0.001, dot(uZbHaze, vec3(1.0)));
    float cwCol2 = floor(atan(cwR.z, cwR.x) * 9.0 + cwTw * 40.0);
    float cwHor = -0.05 + 0.45 * cwH(vec2(cwCol2, cwTw * 13.0));
    vec3 cwSky = mix(vec3(0.62, 0.72, 0.84), vec3(0.34, 0.5, 0.72), clamp(cwR.y * 1.6, 0.0, 1.0));
    vec3 cwNb = vec3(0.16, 0.2, 0.26) * (0.7 + 0.6 * cwH(vec2(cwCol2, 3.0)));
    vec3 cwRefl = mix(cwNb, cwSky, smoothstep(cwHor - 0.02, cwHor + 0.02, cwR.y));
    float cwFr = 0.18 + 0.5 * pow(1.0 - clamp(dot(-cwV, cwN), 0.0, 1.0), 3.0);
    outgoingLight = mix(outgoingLight, cwRefl, cwFr * cwGlassShare * cwDay * (0.6 + 0.4 * cwTw));
  }
#include <opaque_fragment>`,
      );
  };
}

function rnd(s: number) {
  const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** One lit window on an emissive canvas: a dim fill, a brighter lamp pool, often a drawn curtain on one
 *  side and sometimes blinds, so lit flats differ in size, warmth and brightness. */
function litWin(eg: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, warm = 0.65) {
  const k = 0.75 + r() * 0.6;
  const [R, G, B] = r() < warm ? [255, 200 + r() * 25, 140 + r() * 30] : [220 + r() * 20, 232, 255];
  const c8 = (v: number) => Math.min(255, Math.round(v));
  const col = (m: number) => `rgb(${c8(R * k * m)},${c8(G * k * m)},${c8(B * k * m)})`;
  eg.fillStyle = col(0.6);
  eg.fillRect(x, y, w, h);
  const cx = x + w * (0.25 + r() * 0.5), cy = y + h * (0.2 + r() * 0.3);
  const gr = eg.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.7);
  gr.addColorStop(0, col(1));
  gr.addColorStop(1, col(0.55));
  eg.fillStyle = gr;
  eg.fillRect(x, y, w, h);
  if (r() < 0.55) {
    const cw = w * (0.25 + r() * 0.5);
    eg.fillStyle = col(0.3);
    eg.fillRect(r() < 0.5 ? x : x + w - cw, y, cw, h);
  }
  if (r() < 0.2) {
    eg.fillStyle = col(0.15);
    for (let yy = y + 1; yy < y + h; yy += 2) eg.fillRect(x, yy, w, 0.6);
  }
}

interface FacadeSet { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }

/** HDB facade tile: 8 bays of 3 m x 8 storeys. Corridor side: continuous access corridor with a
 * parapet fascia and doors/windows behind; flat side: window pairs, air-con units, laundry poles. */
function hdbTexture(style: Style): FacadeSet {
  const est = style.slice(0, -4) as 'hl' | 'tpp' | 'ka';
  const corr = style.endsWith('Corr');
  const W = 1024, H = 1024;
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(512, 512);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, 512, 512);
  eg.scale(2, 2);
  const r = rng(est.length * 31 + (corr ? 7 : 3));
  const wall = est === 'hl' ? '#cbbd9e' : est === 'tpp' ? '#dcddd8' : '#eeece6';
  const accent = est === 'hl' ? '#6f7a45' : est === 'tpp' ? '#3f5c46' : '#c9645c';
  const pxm = W / 24, pxs = H / 8;
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  for (let s = 0; s < 8; s++) {
    const yT = s * pxs; // canvas row of the storey's top (canvas y down)
    if (corr) {
      // corridor: dark recess with doors and windows, parapet fascia in the accent colour
      g.fillStyle = '#4a4c4a';
      g.fillRect(0, yT + pxs * 0.08, W, pxs * 0.56);
      for (let b = 0; b < 8; b++) {
        const x0 = b * 3 * pxm;
        g.fillStyle = r() < 0.5 ? '#6b5440' : '#8a8f8f';
        g.fillRect(x0 + pxm * 0.4, yT + pxs * 0.2, pxm * 0.9, pxs * 0.44);
        g.fillStyle = '#323a40';
        g.fillRect(x0 + pxm * 1.6, yT + pxs * 0.24, pxm * 1.1, pxs * 0.24);
        if (r() < 0.3) {
          g.fillStyle = `hsl(${Math.floor(r() * 360)},30%,45%)`;
          g.fillRect(x0 + pxm * 1.4, yT + pxs * 0.5, pxm * 0.5, pxs * 0.14); // potted plants / shoe racks
        }
        // corridor lights are on at night
        eg.fillStyle = 'rgba(255,240,215,0.9)';
        eg.fillRect((x0 + pxm * 1.4) / 4, (yT + pxs * 0.1) / 4, 3, 2);
      }
      g.fillStyle = est === 'ka' ? wall : accent;
      g.fillRect(0, yT + pxs * 0.64, W, pxs * 0.36);
      if (est === 'ka') {
        g.fillStyle = accent;
        g.fillRect(0, yT + pxs * 0.64, W, pxs * 0.08);
      }
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(0, yT + pxs * 0.64, W, 3);
    } else {
      for (let b = 0; b < 8; b++) {
        const x0 = b * 3 * pxm;
        const lit = r() < 0.3;
        // window pair with frames
        g.fillStyle = '#39444c';
        g.fillRect(x0 + pxm * 0.35, yT + pxs * 0.22, pxm * 2.3, pxs * 0.46);
        if (r() < 0.4) {
          g.fillStyle = ['#d7cfbf', '#b9c3c6', '#c9a88f', '#e6e2d8'][Math.floor(r() * 4)];
          g.fillRect(x0 + pxm * (r() < 0.5 ? 0.35 : 1.5), yT + pxs * 0.24, pxm * 1.15, pxs * 0.42);
        }
        g.fillStyle = '#d4d6d4';
        g.fillRect(x0 + pxm * 1.48, yT + pxs * 0.22, 3, pxs * 0.46);
        g.fillRect(x0 + pxm * 0.35, yT + pxs * 0.36, pxm * 2.3, 2);
        if (lit) {
          litWin(eg, (x0 + pxm * 0.35) / 4, (yT + pxs * 0.22) / 4, (pxm * 2.3) / 4, (pxs * 0.46) / 4, r);
        }
        // sill ledge and the air-con ledge under it
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(x0, yT + pxs * 0.7, 3 * pxm, 4);
        if (r() < 0.55) {
          g.fillStyle = '#d8d8d2';
          g.fillRect(x0 + pxm * (0.4 + r() * 1.4), yT + pxs * 0.74, pxm * 0.85, pxs * 0.2);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x0 + pxm * 0.4, yT + pxs * 0.94, pxm * 2.2, 2);
        }
        // bamboo laundry poles
        if (r() < 0.3) {
          g.fillStyle = '#b8b2a2';
          for (let k = 0; k < 3; k++) g.fillRect(x0 + pxm * (0.6 + k * 0.7), yT + pxs * 0.62, 2, pxs * 0.08);
          for (let k = 0; k < 4; k++) {
            g.fillStyle = `hsl(${Math.floor(r() * 360)},35%,60%)`;
            g.fillRect(x0 + pxm * (0.5 + r() * 1.8), yT + pxs * 0.66, pxm * 0.3, pxs * 0.18);
          }
        }
      }
      // accent bands
      if (est === 'hl' && s % 2 === 0) { g.fillStyle = accent; g.fillRect(0, yT + pxs * 0.92, W, pxs * 0.08); }
    }
    // floor slab line
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.fillRect(0, yT, W, 2);
  }
  // KA: red-pink panels between some window bays; TPP: a red vertical strip
  if (est === 'ka' && !corr) {
    // red-pink window heads, and a red panel beside every fourth window pair (2024-09-24 photo)
    g.fillStyle = 'rgba(196,92,86,0.92)';
    for (let s2 = 0; s2 < 8; s2++) {
      g.fillRect(0, s2 * pxs + pxs * 0.16, W, pxs * 0.05);
      for (let k = 0; k < 2; k++) g.fillRect((k * 12 + 2.7) * pxm, s2 * pxs + pxs * 0.21, pxm * 0.55, pxs * 0.47);
    }
  }
  if (est === 'tpp' && !corr) {
    g.fillStyle = '#b8403a';
    g.fillRect(W - pxm * 1.2, 0, pxm * 0.6, H);
  }
  streaks(g, W, Array.from({ length: 8 }, (_, s) => s * pxs + pxs * 0.72), pxs * 0.45, 5, 0.12, est.length + 4, '70,64,55');
  weatherCanvas(g, W, H, 0.06, 0.04, 1.3, est.length);
  return { map: tex(c, true), emissiveMap: tex(ec, true) };
}

/** The Pinnacle: per bay and storey a plug-in module (bay window, planter, balcony or window). */
function pinnacleTexture(): FacadeSet {
  const W = 1024, H = 1024;
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(512, 512);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, 512, 512);
  eg.scale(2, 2);
  const r = rng(1209);
  const pxm = W / 20.8, pxs = H / 16;
  g.fillStyle = '#e8e8e4';
  g.fillRect(0, 0, W, H);
  for (let s = 0; s < 16; s++)
    for (let b = 0; b < 8; b++) {
      const x0 = b * 2.6 * pxm, y0 = s * pxs;
      const k = r();
      // recessed glazing behind, pale grey-blue
      // (2024-01-22 photo: white precast dominates; glazing is about half the storey, with the
      // modules' white frames and fins reading between)
      g.fillStyle = '#8b99a3';
      g.fillRect(x0 + pxm * 0.25, y0 + pxs * 0.2, pxm * 2.1, pxs * 0.5);
      g.fillStyle = '#66747e';
      g.fillRect(x0 + pxm * 0.25, y0 + pxs * 0.48, pxm * 2.1, pxs * 0.22);
      // soft shadow on one side of each module (depth between plug-in units)
      g.fillStyle = 'rgba(0,0,0,0.10)';
      g.fillRect(x0 + pxm * 2.45, y0, pxm * 0.15, pxs);
      if (k < 0.3) {
        // projecting bay window: white frame, shadow below
        g.fillStyle = '#eeeeea';
        g.fillRect(x0 + pxm * 0.05, y0 + pxs * 0.08, pxm * 2.5, pxs * 0.08);
        g.fillRect(x0 + pxm * 0.05, y0 + pxs * 0.78, pxm * 2.5, pxs * 0.1);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x0 + pxm * 0.05, y0 + pxs * 0.88, pxm * 2.5, pxs * 0.06);
      } else if (k < 0.55) {
        // planter box with greenery
        g.fillStyle = '#e4e4e0';
        g.fillRect(x0, y0 + pxs * 0.62, pxm * 2.6, pxs * 0.3);
        g.fillStyle = `rgb(${70 + r() * 30},${100 + r() * 30},${60})`;
        g.fillRect(x0 + pxm * 0.1, y0 + pxs * 0.56, pxm * 2.4, pxs * 0.08);
      } else if (k < 0.75) {
        // balcony: deeper shadow, white parapet
        g.fillStyle = '#3d474e';
        g.fillRect(x0 + pxm * 0.15, y0 + pxs * 0.14, pxm * 2.3, pxs * 0.64);
        g.fillStyle = '#ecece8';
        g.fillRect(x0 + pxm * 0.1, y0 + pxs * 0.62, pxm * 2.4, pxs * 0.24);
      } else {
        // flush precast with a window
        g.fillStyle = '#e6e6e2';
        g.fillRect(x0 + pxm * 0.15, y0 + pxs * 0.14, pxm * 2.3, pxs * 0.2);
      }
      g.fillStyle = '#cbccc8';
      g.fillRect(x0, y0, 3, pxs);
      if (r() < 0.28) {
        litWin(eg, (x0 + pxm * 0.2) / 4, (y0 + pxs * 0.18) / 4, (pxm * 2.2) / 4, (pxs * 0.5) / 4, r);
      }
    }
  weatherCanvas(g, W, H, 0.04, 0.04, 1, 77);
  return { map: tex(c, true), emissiveMap: tex(ec, true) };
}

function officeTexture(): FacadeSet {
  const W = 512, H = 512;
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(256, 256);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, 256, 256);
  eg.scale(2, 2);
  const r = rng(55);
  const pxm = W / 18, pxs = H / 8;
  // offices after hours: whole floors stay lit or dark
  const floorLit = [true, false, true, true, false, false, true, false];
  for (let s = 0; s < 8; s++)
    for (let b = 0; b < 12; b++) {
      const x0 = b * 1.5 * pxm, y0 = s * pxs;
      // (panel to panel spread widened: at 300 m the grid only reads if neighbouring panels differ, v04 2026-12)
      const sky = 0.7 + r() * 0.5;
      const gr = g.createLinearGradient(0, y0, 0, y0 + pxs);
      // blue glass reflecting the sky (v04 photo: b-r about 48 in sRGB on the CBD curtain walls; ours read 23)
      gr.addColorStop(0, `rgb(${Math.round(104 * sky)},${Math.round(140 * sky)},${Math.round(176 * sky)})`);
      gr.addColorStop(1, `rgb(${Math.round(70 * sky)},${Math.round(100 * sky)},${Math.round(136 * sky)})`);
      g.fillStyle = gr;
      g.fillRect(x0, y0, 1.5 * pxm, pxs);
      if (r() < 0.25) { g.fillStyle = 'rgba(220,225,225,0.35)'; g.fillRect(x0, y0 + pxs * 0.1, 1.5 * pxm, pxs * 0.5); }
      if (floorLit[s] && r() < 0.8) {
        // office floor: ceiling strip lights over a dimmer room, desks and partitions breaking it up
        const ox = x0 / 4, oy = (y0 + pxs * 0.05) / 4, ow = (1.5 * pxm) / 4, oh = (pxs * 0.7) / 4;
        const k = 0.8 + r() * 0.4;
        eg.fillStyle = `rgb(${Math.round(170 * k)},${Math.round(185 * k)},${Math.round(200 * k)})`;
        eg.fillRect(ox, oy, ow, oh);
        eg.fillStyle = `rgb(${Math.round(235 * k + 20)},${Math.round(240 * k + 20)},${Math.round(250 * k + 20)})`;
        eg.fillRect(ox, oy, ow, Math.max(0.8, oh * 0.14));
        if (r() < 0.5) { eg.fillStyle = 'rgba(0,0,0,0.5)'; eg.fillRect(ox, oy + oh * 0.6, ow, oh * 0.4); }
      }
    }
  g.fillStyle = '#3e4a52';
  for (let s = 0; s < 8; s++) g.fillRect(0, s * pxs + pxs * 0.78, W, pxs * 0.22);
  g.fillStyle = '#dfe6ea';
  for (let b = 0; b <= 12; b++) g.fillRect(b * 1.5 * pxm - 2, 0, 5, H);
  // the fine vertical ribs between the bays that the photos show from a distance
  g.fillStyle = 'rgba(210,222,232,0.55)';
  for (let b = 0; b < 12; b++) g.fillRect((b + 0.5) * 1.5 * pxm - 0.6, 0, 1.2, H);
  return { map: tex(c, true), emissiveMap: tex(ec, true) };
}

function genericTexture(kind: 'block' | 'low'): FacadeSet {
  const sp = SPEC[kind];
  const bays = kind === 'block' ? 4 : 4;
  const W = 512, H = 512;
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(256, 256);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, 256, 256);
  eg.scale(2, 2);
  const r = rng(kind === 'block' ? 9 : 19);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  const bw = W / bays, sh = H / sp.storeys;
  for (let s = 0; s < sp.storeys; s++)
    for (let k = 0; k < bays; k++) {
      const x0 = k * bw, y0 = s * sh;
      if (kind === 'block') {
        g.fillStyle = '#d0c9bc';
        g.fillRect(x0, y0 + sh * 0.82, bw, sh * 0.06);
        // framed windows: sky-tinted glass, mullions, a sill shadow; curtains or blinds in some
        const wx = x0 + bw * 0.12, wy = y0 + sh * 0.28, ww = bw * 0.76, wh = sh * 0.44;
        const gg = g.createLinearGradient(0, wy, 0, wy + wh);
        gg.addColorStop(0, '#8d9ea8');
        gg.addColorStop(1, '#4f5d66');
        g.fillStyle = gg;
        g.fillRect(wx, wy, ww, wh);
        if (r() < 0.45) {
          g.fillStyle = ['#d8d0c0', '#c2c9cc', '#b9a58e', '#e6e1d6'][Math.floor(r() * 4)];
          g.fillRect(r() < 0.5 ? wx : wx + ww * 0.5, wy + 2, ww * 0.5, wh - 4);
        }
        g.fillStyle = '#e9e9e4';
        for (const f of [0, 0.33, 0.66]) g.fillRect(wx + ww * f, wy, 3, wh);
        g.fillRect(wx + ww - 3, wy, 3, wh);
        g.fillRect(wx, wy, ww, 3);
        g.fillRect(wx, wy + wh * 0.35, ww, 2);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(wx - 2, wy + wh, ww + 4, 4);
        if (r() < 0.3) litWin(eg, (x0 + bw * 0.12) / 4, (y0 + sh * 0.28) / 4, (bw * 0.76) / 4, (sh * 0.44) / 4, r);
      } else {
        g.fillStyle = '#c7bca8';
        g.fillRect(x0, y0, bw, sh * 0.06);
        g.fillStyle = r() < 0.5 ? '#4f6a58' : '#6b4a32';
        g.fillRect(x0 + bw * 0.24, y0 + sh * 0.22, bw * 0.52, sh * 0.6);
        g.fillStyle = '#2f3438';
        g.fillRect(x0 + bw * 0.31, y0 + sh * 0.28, bw * 0.38, sh * 0.5);
        if (r() < 0.25) litWin(eg, (x0 + bw * 0.31) / 4, (y0 + sh * 0.28) / 4, (bw * 0.38) / 4, (sh * 0.5) / 4, r, 0.9);
      }
    }
  weatherCanvas(g, W, H, 0.05, 0.03, 2, 3);
  return { map: tex(c, true), emissiveMap: tex(ec, true) };
}

function facadeSet(style: Style): FacadeSet {
  if (style === 'pinnacle') return pinnacleTexture();
  if (style === 'office') return officeTexture();
  if (style === 'block' || style === 'low') return genericTexture(style);
  return hdbTexture(style);
}

class Mass {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], n: number[], col: THREE.Color) {
    for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]] as [number[], number[]][]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(u[0], u[1]);
      this.col.push(col.r, col.g, col.b);
    }
  }
  tri(a: number[], b: number[], c: number[], col: THREE.Color) {
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(0, 1, 0);
      this.uv.push(p[0] / 8, p[2] / 8);
      this.col.push(col.r, col.g, col.b);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

function signedArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

/** One wall quad per edge from y0 to y1 (ring counter-clockwise in x/z so (dz, -dx) points out), facade UVs. */
function wall(m: Mass, a: [number, number], b: [number, number], y0: number, y1: number, style: Style, col: THREE.Color) {
  const sp = SPEC[style];
  const [ax, az] = a, [bx, bz] = b;
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 0.05) return;
  const n = [(bz - az) / L, 0, -(bx - ax) / L];
  // whole tiles per wall where it is long enough, so corners do not cut a window in half
  const u1 = L > sp.w * 0.6 ? Math.max(1, Math.round(L / sp.w)) : L / sp.w;
  const th = sp.storey * sp.storeys;
  const v0 = y0 / th, v1 = y1 / th;
  m.quad([ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz], [0, v0], [0, v1], [u1, v1], [u1, v0], n, col);
}

function walls(m: Mass, ring: Ring, y0: number, y1: number, style: Style, col: THREE.Color) {
  for (let i = 0; i < ring.length; i++) wall(m, ring[i], ring[(i + 1) % ring.length], y0, y1, style, col);
}

function cap(m: Mass, ring: Ring, y: number, col: THREE.Color) {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [a, b, c] of tris) {
    const A = [ring[a][0], y, ring[a][1]], B = [ring[b][0], y, ring[b][1]], C = [ring[c][0], y, ring[c][1]];
    // upward-facing winding in x/z
    const cross = (B[0] - A[0]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[0] - A[0]);
    if (cross < 0) m.tri(A, B, C, col);
    else m.tri(A, C, B, col);
  }
}

function inset(ring: Ring, d: number): Ring {
  // small inward offset (counter-clockwise ring): average of the two edge normals at each vertex
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2];
    const nx = n1[0] + n2[0], nz = n1[1] + n2[1];
    const l = Math.hypot(nx, nz) || 1;
    return [p[0] - (nx / l) * d, p[1] - (nz / l) * d] as [number, number];
  });
}

let group: THREE.Group | null = null;
let wantVisible = false;

/** Show the massing skyline (tiles off) or hide it (tiles on). Safe to call before the world is built. */
export function setSkylineFallback(on: boolean) {
  wantVisible = on;
  if (group) group.visible = on;
}

function estateOf(label?: string): 'hl' | 'tpp' | 'ka' {
  if (!label) return 'ka';
  if (/Upper Cross/i.test(label)) return 'hl';
  if (/Tanjong Pagar Plaza/i.test(label)) return 'tpp';
  return 'ka';
}

/** Block numbers for the gable ends: one atlas, 8 x 8 slots of 128 x 64 px. */
function numberAtlas(labels: string[], colour: (l: string) => string) {
  const { c, g } = makeCanvas(1024, 512);
  g.clearRect(0, 0, 1024, 512);
  labels.forEach((l, i) => {
    const x = (i % 8) * 128, y = Math.floor(i / 8) * 64;
    g.fillStyle = colour(l);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 52px "Helvetica Neue",Arial,sans-serif';
    g.fillText(l.replace(/^Blk\s+/, '').split(' ')[0], x + 64, y + 34);
  });
  return tex(c, true, false);
}

export function buildSkyline(scene: THREE.Scene, list: SkylineInput[]): THREE.Group {
  const styles: Style[] = ['pinnacle', 'hlFlat', 'hlCorr', 'tppFlat', 'tppCorr', 'kaFlat', 'kaCorr', 'office', 'block', 'low'];
  const mk = () => Object.fromEntries([...styles, 'roof', 'plant', 'green', 'deck'].map((k) => [k, new Mass()])) as Record<Style | 'roof' | 'plant' | 'green' | 'deck', Mass>;
  // the fallback skyline (tiles off) and the always-on blocks (Blk 333: tiles are clipped there)
  const sets = { fallback: mk(), always: mk() };
  const roofCol = new THREE.Color('#8e908b');
  const white = new THREE.Color('#ffffff');
  const pinnacleRings: { label: string; ring: Ring }[] = [];
  const numbers: { label: string; a: [number, number]; b: [number, number]; y: number; always: boolean }[] = [];
  // estate centres: corridors face the court
  const est = new Map<string, [number, number, number]>();
  for (const b of list)
    if (b.kind === 'hdb') {
      const e = estateOf(b.label);
      const c = est.get(e) ?? [0, 0, 0];
      const n = b.p.length;
      c[0] += b.p.reduce((s, p) => s + p[0], 0) / n;
      c[1] += b.p.reduce((s, p) => s + p[1], 0) / n;
      c[2]++;
      est.set(e, c);
    }
  let k = 0;
  for (const b of list) {
    let ring = b.p.slice();
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring = ring.slice(0, -1);
    if (ring.length < 3 || b.h <= b.base + 0.5) continue;
    if (signedArea(ring) < 0) ring.reverse();
    if (b.base > 0) ring = inset(ring, 0.4);
    const M = b.always ? sets.always : sets.fallback;
    if (b.kind === 'hdb') {
      const e = estateOf(b.label);
      const ec = est.get(e)!;
      const cx = ec[0] / ec[2], cz = ec[1] / ec[2];
      const bc = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
      // corridor on the long edges facing the estate's court, flats elsewhere
      let maxL = 0;
      for (let i = 0; i < ring.length; i++) maxL = Math.max(maxL, Math.hypot(ring[(i + 1) % ring.length][0] - ring[i][0], ring[(i + 1) % ring.length][1] - ring[i][1]));
      let gable: { a: [number, number]; b: [number, number]; L: number } | null = null;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const nx = (c[1] - a[1]) / (L || 1), nz = -(c[0] - a[0]) / (L || 1);
        const toC = (cx - (a[0] + c[0]) / 2) * nx + (cz - (a[1] + c[1]) / 2) * nz;
        const corr = L > maxL * 0.45 && toC > 0 && Math.hypot(cx - bc[0], cz - bc[1]) > 8;
        wall(M[(e + (corr ? 'Corr' : 'Flat')) as Style], a, c, b.base, b.h, (e + (corr ? 'Corr' : 'Flat')) as Style, white);
        if (L > 9 && L < 22 && (!gable || L < gable.L)) gable = { a, b: c, L };
      }
      if (gable && b.label) numbers.push({ label: b.label, a: gable.a, b: gable.b, y: b.h - 4.5, always: !!b.always });
    } else if (b.kind === 'pinnacle') {
      walls(M.pinnacle, ring, b.base, b.h, 'pinnacle', white);
      if (b.label) pinnacleRings.push({ label: b.label, ring });
    } else {
      const sp = SPEC[b.kind];
      const tint = new THREE.Color(sp.tints[Math.floor(rnd(++k + b.p[0][0] * 0.13) * sp.tints.length)]);
      walls(M[b.kind], ring, b.base, b.h, b.kind, tint);
      // tower tops differ (the v04 photo's cluster: a set-back glass crown, a tall screen of fins round the plant, a
      // flat roof): one of three per tower, from where it stands
      if (b.kind === 'office' && b.h - b.base > 60) {
        const pick = rnd(b.p[0][0] * 0.71 + b.p[0][1] * 0.37);
        if (pick < 0.4) {
          const cr = inset(ring, 3.5);
          walls(M.office, cr, b.h, b.h + 8, 'office', tint.clone().multiplyScalar(1.08));
          cap(M.roof, cr, b.h + 8, roofCol);
        } else if (pick < 0.75) {
          walls(M.block, ring, b.h, b.h + 5.5, 'block', new THREE.Color('#c9cbc8'));
        }
      }
    }
    cap(b.kind === 'pinnacle' ? M.green : M.roof, ring, b.h, b.kind === 'pinnacle' ? new THREE.Color('#6f8a5a') : roofCol);
    // rooftop plant: lift-motor room and water tanks on the taller roofs
    if (b.h - b.base > 20 && b.kind !== 'low') {
      const bc = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
      let lx = 1, lz = 0, best = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L > best) { best = L; lx = (c[0] - a[0]) / L; lz = (c[1] - a[1]) / L; }
      }
      const boxes: [number, number, number, number][] = b.kind === 'pinnacle' ? [[0, 6, 4, 3]] : [[0, 7, 4.5, 3.4], [best * 0.28, 3, 3, 2.4], [-best * 0.28, 3, 3, 2.4]];
      for (const [off, hl, hw, hh] of boxes) {
        const ox = bc[0] + lx * off, oz = bc[1] + lz * off;
        const q: Ring = [[ox - lx * hl - lz * hw, oz - lz * hl + lx * hw], [ox + lx * hl - lz * hw, oz + lz * hl + lx * hw], [ox + lx * hl + lz * hw, oz + lz * hl - lx * hw], [ox - lx * hl + lz * hw, oz - lz * hl - lx * hw]];
        const rq = signedArea(q) < 0 ? q.slice().reverse() : q;
        walls(M.block, rq, b.h, b.h + hh, 'block', new THREE.Color('#d9d7d0'));
        cap(M.plant, rq, b.h + hh, new THREE.Color('#9a9b96'));
      }
    }
  }
  // The Pinnacle's two sky gardens: a continuous deck through all seven blocks at storeys 26 and 50
  pinnacleRings.sort((a, b) => a.label.localeCompare(b.label));
  const deckCol = new THREE.Color('#b9bbb6');
  for (let i = 0; i + 1 < pinnacleRings.length; i++) {
    const A = pinnacleRings[i].ring, B = pinnacleRings[i + 1].ring;
    let best = Infinity, pa = A[0], pb = B[0];
    for (const a of A) for (const b of B) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; pa = a; pb = b; } }
    if (best > 40) continue;
    const ca = A.reduce((s, p) => [s[0] + p[0] / A.length, s[1] + p[1] / A.length], [0, 0]);
    const cb = B.reduce((s, p) => [s[0] + p[0] / B.length, s[1] + p[1] / B.length], [0, 0]);
    const dx = pb[0] - pa[0], dz = pb[1] - pa[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux, hw = 4.5;
    const a0 = [pa[0] - ux * 3 + (ca[0] - pa[0]) * 0.15, pa[1] - uz * 3 + (ca[1] - pa[1]) * 0.15];
    const b0 = [pb[0] + ux * 3 + (cb[0] - pb[0]) * 0.15, pb[1] + uz * 3 + (cb[1] - pb[1]) * 0.15];
    const st = SPEC.pinnacle.storey;
    for (const s of PINNACLE_BRIDGE_STOREYS) {
      const y1 = Math.min(PINNACLE_H, s * st), y0 = y1 - st * 1.3;
      const q: Ring = [[a0[0] + nx * hw, a0[1] + nz * hw], [b0[0] + nx * hw, b0[1] + nz * hw], [b0[0] - nx * hw, b0[1] - nz * hw], [a0[0] - nx * hw, a0[1] - nz * hw]];
      const ring = signedArea(q) < 0 ? q.slice().reverse() : q;
      walls(sets.fallback.deck, ring, y0, y1, 'block', deckCol);
      // planting along both edges and the jogging track down the middle
      cap(sets.fallback.green, ring, y1, new THREE.Color('#6d8a55'));
      const inner = inset(ring, 2.2);
      walls(sets.fallback.green, inner, y1, y1 + 1.1, 'block', new THREE.Color('#5e7d48'));
      cap(sets.fallback.roof, inner, y1 + 0.02, new THREE.Color('#a49a8a'));
      cap(sets.fallback.roof, ring.slice().reverse(), y0, deckCol.clone().multiplyScalar(0.55));
    }
  }

  const textures = new Map<Style, FacadeSet>();
  const facade = (s: Style) => {
    let t = textures.get(s);
    if (!t) textures.set(s, (t = facadeSet(s)));
    return t;
  };
  const nightMats: THREE.MeshStandardMaterial[] = [];
  const makeGroup = (M: ReturnType<typeof mk>, name: string) => {
    const grp = new THREE.Group();
    grp.name = name;
    for (const key of Object.keys(M) as (keyof typeof M)[]) {
      const m = M[key];
      if (!m.pos.length) continue;
      let mat: THREE.MeshStandardMaterial;
      if (key === 'roof' || key === 'plant' || key === 'green' || key === 'deck') {
        mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
      } else {
        const f = facade(key);
        const glass = key === 'office';
        mat = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, vertexColors: true, roughness: glass ? 0.35 : 0.85, metalness: glass ? 0.2 : 0 });
        // (the reflection is drawn by addCurtainWall: the scene's environment mirrored in a smooth metal wall gave every
        // tower the same pale sheen)
        if (glass) addCurtainWall(mat);
        // (curtain walls are mirrors of a bright, hazy sky at midday: the CBD towers in the dated photos read pale blue-grey)
        nightMats.push(mat);
      }
      addAerialHaze(mat);
      if (key === 'office') mat.customProgramCacheKey = () => 'zb-skyline-haze-cw';
      const mesh = new THREE.Mesh(m.geometry(), mat);
      mesh.name = 'skyline-' + key;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      grp.add(mesh);
    }
    return grp;
  };
  group = makeGroup(sets.fallback, 'skyline-massing');
  const always = makeGroup(sets.always, 'skyline-always');
  // block numbers near the top of each gable end
  if (numbers.length) {
    const labels = [...new Set(numbers.map((n) => n.label))].slice(0, 64);
    const atlas = numberAtlas(labels, (l) => (estateOf(l) === 'hl' ? '#4d5530' : estateOf(l) === 'tpp' ? '#2f4a38' : '#9c3b35'));
    const qa = { fallback: new Mass(), always: new Mass() };
    for (const n of numbers) {
      const i = labels.indexOf(n.label);
      if (i < 0) continue;
      const u0 = (i % 8) / 8, v1 = 1 - Math.floor(i / 8) / 8, u1 = u0 + 1 / 8, v0 = v1 - 1 / 8;
      const [ax, az] = n.a, [bx, bz] = n.b;
      const L = Math.hypot(bx - ax, bz - az);
      const nx = (bz - az) / L, nz = -(bx - ax) / L;
      const mx = (ax + bx) / 2 + nx * 0.08, mz = (az + bz) / 2 + nz * 0.08;
      const hw = 3.2, ux = (bx - ax) / L, uz = (bz - az) / L;
      const A = [mx - ux * hw, n.y - 1.6, mz - uz * hw], B = [mx - ux * hw, n.y + 1.6, mz - uz * hw], Cc = [mx + ux * hw, n.y + 1.6, mz + uz * hw], D = [mx + ux * hw, n.y - 1.6, mz + uz * hw];
      // seen from outside, a -> b runs right to left: flip u
      (n.always ? qa.always : qa.fallback).quad(A, B, Cc, D, [u1, v0], [u1, v1], [u0, v1], [u0, v0], [nx, 0, nz], white);
    }
    const nm = new THREE.MeshStandardMaterial({ map: atlas, transparent: true, alphaTest: 0.4, roughness: 0.8, vertexColors: true });
    for (const [key, grp] of [['fallback', group], ['always', always]] as const) {
      if (!qa[key].pos.length) continue;
      const mesh = new THREE.Mesh(qa[key].geometry(), nm);
      mesh.name = 'skyline-numbers';
      mesh.matrixAutoUpdate = false;
      grp.add(mesh);
    }
  }
  // night: lit flats and offices
  let last = -1;
  const first = always.children[0] ?? group.children[0];
  const upd = () => {
    const n = FACADE_NIGHT.value;
    if (n === last) return;
    last = n;
    for (const m of nightMats) m.emissiveIntensity = 1.3 * n;
    HAZE.value.copy(HAZE_DAY).multiplyScalar(1 - n);
  };
  for (const grp of [group, always]) for (const c of grp.children) (c as THREE.Mesh).onBeforeRender = upd;
  void first;
  group.visible = wantVisible;
  scene.add(group);
  if (always.children.length) scene.add(always);
  return group;
}
