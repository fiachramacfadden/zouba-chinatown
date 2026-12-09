import * as THREE from 'three';

/**
 * Baked irradiance volumes (path-traced offline by giBake.ts, ?bakegi): sky, sun and bounce light for
 * the hero streets and Maxwell Food Centre, at one probe per metre. Inside a box the volume replaces
 * the sky-visibility estimate (worldAO.ts) for diffuse light: sunlit paving lights the five-foot-way
 * ceilings, a red wall tints the pavement in front of it, stall interiors pick up the hall's light.
 *
 * Data: public/data/bake/gi_<box>_0.png (RGB = sqrt(DC irradiance / GI_E_MAX)) and _1.png (RGB = the
 * luminance direction r, stored r / 4 + 0.5, so E(n) = E0 * max(0, 1 + r.n)). Each atlas lays the
 * height layers side by side: pixel (layer * nx + i, k) is the probe at x0 + i, y0 + layer, z0 + k.
 * The same PNGs and gi_boxes.json are meant for the WebGPU tier as well.
 *
 * GPU cost: two RGBA8 3D textures per box (core ~4.5 MB each, Maxwell ~0.4 MB each), no page copy.
 */

export interface GiBox {
  name: string;
  x0: number;
  y0: number;
  z0: number;
  nx: number;
  ny: number;
  nz: number;
  step: number;
}

/** Probe grids (probe centres at x0 + i * step ...). Order matters: earlier boxes win where they overlap. */
export const GI_BOXES: GiBox[] = [
  // Maxwell Food Centre (rotated hall, axis-aligned box around it)
  { name: 'maxwell', x0: -72.5, y0: 0.5, z0: -119.5, nx: 97, ny: 11, nz: 100, step: 1 },
  // Chinatown core: South Bridge Rd from the spawn to Pagoda St, Smith, Temple, Trengganu, Sago St
  { name: 'core', x0: -135, y0: 0.5, z0: -60, nx: 246, ny: 13, nz: 351, step: 1 },
];
/** Irradiance at which the 8-bit encoding saturates. */
export const GI_E_MAX = 8;

class Shared3D extends THREE.Data3DTexture {
  clone(): this {
    return this;
  }
}
class SharedVec4 extends THREE.Vector4 {
  clone(): this {
    return this;
  }
}
function placeholder() {
  const t = new Shared3D(new Uint8Array([0, 0, 0, 255]), 1, 1, 1);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
export const giTextures = GI_BOXES.map(() => [placeholder(), placeholder()] as [Shared3D, Shared3D]);
/** x: strength per box A (maxwell), y: box B (core); 0 until loaded and by night. z: overall mix, w: 1 = debug view (worldAO.ts). */
export const giParams = new SharedVec4(0, 0, 1, 0);
const giLoaded = GI_BOXES.map(() => false);
/** Day: the volumes light what they cover; night: they are day bakes, so the estimate takes over. */
export function setGiDay(day: boolean) {
  giParams.x = day && giLoaded[0] ? 1 : 0;
  giParams.y = day && giLoaded[1] ? 1 : 0;
}

const f = (n: number) => n.toFixed(2);
/** GLSL: declarations (appended to aomap_pars_fragment by worldAO.ts). */
export const GI_PARS = /* glsl */ `
#if defined( STANDARD )
uniform highp sampler3D zbGiA0, zbGiA1, zbGiB0, zbGiB1;
uniform vec4 zbGiP;
#endif
`;

function uvw(b: GiBox) {
  return `((vec3( zbGq.x - ${f(b.x0)}, zbGq.z - ${f(b.z0)}, zbGq.y - ${f(b.y0)} ) / ${f(b.step)} + 0.5) / vec3( ${b.nx}.0, ${b.nz}.0, ${b.ny}.0 ))`;
}
/**
 * GLSL: sets zbGiE (irradiance) and zbGiW (0..1 weight) from the box containing zbGq, the point
 * half a metre out from the surface. Weight fades over the last two probes of a box and at its top.
 */
export const GI_FRAG = /* glsl */ `
vec3 zbGiE = vec3( 0.0 );
float zbGiW = 0.0;
if ( zbGiP.x + zbGiP.y > 0.0 ) {
  vec3 zbGq = zbP + zbN * 0.5;
  vec3 zbT = ${uvw(GI_BOXES[0])};
  vec3 zbD = min( zbT, 1.0 - zbT ) * vec3( ${GI_BOXES[0].nx}.0, ${GI_BOXES[0].nz}.0, ${GI_BOXES[0].ny}.0 );
  vec4 zbG0, zbG1;
  // the volumes stand on the ground: below their lowest layer the texture clamps to it, so only the sides
  // and the top fade out (the floor used to fade too, leaving paving and anything below 1.5 m half on the estimate)
  if ( zbGiP.x > 0.0 && min( zbD.x, zbD.y ) > 0.0 && zbT.z < 1.0 ) {
    zbG0 = texture( zbGiA0, zbT ); zbG1 = texture( zbGiA1, zbT );
    zbGiW = zbGiP.x * clamp( min( zbD.x, zbD.y ) / 2.0, 0.0, 1.0 ) * clamp( ( 1.0 - zbT.z ) * ${GI_BOXES[0].ny}.0 / 1.5, 0.0, 1.0 );
  } else {
    zbT = ${uvw(GI_BOXES[1])};
    zbD = min( zbT, 1.0 - zbT ) * vec3( ${GI_BOXES[1].nx}.0, ${GI_BOXES[1].nz}.0, ${GI_BOXES[1].ny}.0 );
    if ( zbGiP.y > 0.0 && min( zbD.x, zbD.y ) > 0.0 && zbT.z < 1.0 ) {
      zbG0 = texture( zbGiB0, zbT ); zbG1 = texture( zbGiB1, zbT );
      zbGiW = zbGiP.y * clamp( min( zbD.x, zbD.y ) / 2.0, 0.0, 1.0 ) * clamp( ( 1.0 - zbT.z ) * ${GI_BOXES[1].ny}.0 / 1.5, 0.0, 1.0 );
    }
  }
  if ( zbGiW > 0.0 ) {
    vec3 zbR = ( zbG1.rgb - 0.5 ) * 4.0;
    // Non-negative L1 reconstruction (Geomerics, as in Enlighten / Frostbite): the linear 1 + R.n goes to zero on
    // every face turned away from the brighter side once |R| >= 1, so the back of anything in a five-foot way
    // (lit by bounce off the plaster behind it) came out black. This keeps the mean (L0) and nearly the same
    // L1 moment, and only a truly one-sided field (|R| = 2) leaves the back face dark.
    float zbR1 = clamp( length( zbR ) * 0.5, 0.0, 0.999 );
    // clamped: a dot product a hair under -1 made pow() undefined (NaN, drawn black)
    float zbRq = clamp( 0.5 * ( 1.0 + dot( zbR / max( length( zbR ), 1e-4 ), zbN ) ), 0.0, 1.0 );
    float zbRp = 1.0 + 2.0 * zbR1;
    float zbRa = ( 1.0 - zbR1 ) / ( 1.0 + zbR1 );
    zbGiE = zbG0.rgb * zbG0.rgb * ${f(GI_E_MAX)} * ( zbRa + ( 1.0 - zbRa ) * ( zbRp + 1.0 ) * pow( zbRq, zbRp ) );
  }
}
`;

export function giUniforms(u: Record<string, THREE.IUniform>) {
  u.zbGiA0 = { value: giTextures[0][0] };
  u.zbGiA1 = { value: giTextures[0][1] };
  u.zbGiB0 = { value: giTextures[1][0] };
  u.zbGiB1 = { value: giTextures[1][1] };
  u.zbGiP = { value: giParams };
}

async function loadAtlas(url: string): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
  const r = await fetch(url);
  if (!r.ok) return null;
  const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const w = bmp.width, h = bmp.height;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  cv.width = cv.height = 1;
  return { data: d, w, h };
}

/** Atlas (layers side by side) -> 3D texture data with x = i, y = k (z index), depth = layer. */
function toVolume(b: GiBox, a: { data: Uint8ClampedArray; w: number; h: number }) {
  const out = new Uint8Array(b.nx * b.nz * b.ny * 4);
  for (let l = 0; l < b.ny; l++)
    for (let k = 0; k < b.nz; k++) {
      const src = (k * a.w + l * b.nx) * 4;
      out.set(a.data.subarray(src, src + b.nx * 4), ((l * b.nz + k) * b.nx) * 4);
    }
  return out;
}

/**
 * Fetch the baked volumes. `scale` 0.5 halves them on the low tier (each axis, an eighth of the memory).
 * Missing files simply leave the world-AO estimate in charge.
 */
export async function loadGiVolumes(renderer: THREE.WebGLRenderer, low: boolean) {
  const gl = renderer.getContext();
  let n = 0;
  for (let bi = 0; bi < GI_BOXES.length; bi++) {
    const b = GI_BOXES[bi];
    try {
      const [a0, a1] = await Promise.all([loadAtlas(`/data/bake/gi_${b.name}_0.png`), loadAtlas(`/data/bake/gi_${b.name}_1.png`)]);
      if (!a0 || !a1 || a0.w !== b.nx * b.ny || a0.h !== b.nz) continue;
      for (const [j, a] of [a0, a1].entries()) {
        const t = giTextures[bi][j];
        t.dispose();
        t.image = { data: toVolume(b, a), width: b.nx, height: b.nz, depth: b.ny };
        t.needsUpdate = true;
        // upload now, then drop the page copy (docs/perf/BUDGETS.md: no page copies of GPU data)
        renderer.initTexture(t);
        (t.image as unknown as { data: Uint8Array | null }).data = null;
      }
      giLoaded[bi] = true;
      n++;
    } catch (err) {
      console.warn('GI volume', b.name, 'not loaded', err);
    }
  }
  void gl;
  void low;
  const zb = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb;
  setGiDay(zb?.timeOfDay !== 'night');
  return n;
}
