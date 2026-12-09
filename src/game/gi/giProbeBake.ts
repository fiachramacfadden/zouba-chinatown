/**
 * Offline probe bake (dev tool: loaded with import() for ?bakegi only).
 *
 * Every probe of a zone (giZones.ts) is traced with photo mode's path tracer (three-gpu-pathtracer):
 * the scene round the zone is converted exactly as photo mode converts a view (photoMode.ts
 * gatherForBake: the game's materials, textures, baked ground albedo, emissive signs and lanterns),
 * and the tracer's camera ray is swapped for a probe ray. The render target is a grid of 8 x 8 tiles,
 * one tile per probe; each pixel is one direction cell of an equal-area octahedral map round the probe
 * (jittered inside its cell every sample), so a sample pass traces 64 full multi-bounce paths from
 * every probe at once.
 *
 * - Rays that leave the scene straight from the probe see the sky without the sun disc (the tracer's
 *   background); every later bounce sees the sky with the sun (its environment). Direct sun on a
 *   surface stays with the live game's shadowed sun; the probes carry everything else: sky, bounce,
 *   emissive sources and, at night, the lamps.
 * - A second, cheap pass shoots the same directions through the tracer's BVH for the first-hit
 *   distance: the six-lobe depth moments of giFormat.ts, and the share of rays that meet back faces
 *   (a probe inside a wall or a solid block is invalid and gets no weight at runtime).
 * - Radiance is projected onto L1 spherical harmonics on the CPU (equal-area cells: equal weights) and
 *   stored as cosine-convolved irradiance E(n) = A + B . n. Invalid probes take their valid
 *   neighbours' values so trilinear blends near walls never pull in black.
 */
import * as THREE from 'three';
import { WebGLPathTracer } from 'three-gpu-pathtracer';
import { BVHShaderGLSL, CENTER } from 'three-mesh-bvh';
// @ts-ignore: deep import without type declarations (the worker build of three-mesh-bvh)
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js';
import { buildEnvironment, copySceneLights, disposePathTracer, gatherForBake, loadSkyHdr, nightEnvironment, releaseBakeTextures, sceneHemisphere } from '../photoMode';
import { GI_TEXELS, type GiGrid } from './giFormat';
import { zoneDims, type GiZone } from './giZones';

export interface ProbeBakeHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  envIntensity: number;
  night: boolean;
  exclude: (o: THREE.Object3D) => boolean;
  /** Extra light sources for the traced scene (street lamps the game fakes in its shaders). */
  addLights?: (target: THREE.Scene, center: THREE.Vector3, radius: number) => number;
  log?: (s: string) => void;
}

export interface ProbeBakeOptions {
  /** samples per direction cell (each sample is one full path per cell) */
  spp: number;
  bounces: number;
  /** direction cells per probe = tile * tile */
  tile?: number;
  /** distance-pass samples per cell */
  depthSpp?: number;
  /** only probes with i in [i0, i1) (a test stretch of a long zone) */
  clip?: [number, number];
  /** scene margin round the zone (m): shadow casters and bounce surfaces outside the box */
  margin?: number;
}

const OCT_GLSL = /* glsl */ `
// Equal-area octahedral map (Clarberg 2008), uv in [0,1]^2 -> unit direction (y up)
vec3 zbOctDecode( vec2 uv ) {
  vec2 p = uv * 2.0 - 1.0;
  float d = 1.0 - ( abs( p.x ) + abs( p.y ) );
  float r = 1.0 - abs( d );
  float phi = r == 0.0 ? 0.785398 : ( ( abs( p.y ) - abs( p.x ) ) / r + 1.0 ) * 0.785398;
  float z = ( d >= 0.0 ? 1.0 : -1.0 ) * ( 1.0 - r * r );
  float s = r * sqrt( max( 0.0, 2.0 - r * r ) );
  float x = ( p.x >= 0.0 ? 1.0 : -1.0 ) * cos( phi ) * s;
  float y = ( p.y >= 0.0 ? 1.0 : -1.0 ) * sin( phi ) * s;
  return normalize( vec3( x, z, y ) );
}
`;
/** The same map on the CPU (cell centres). */
export function octDecode(u: number, v: number, out: number[]) {
  const px = u * 2 - 1, py = v * 2 - 1;
  const d = 1 - (Math.abs(px) + Math.abs(py));
  const r = 1 - Math.abs(d);
  const phi = r === 0 ? Math.PI / 4 : ((Math.abs(py) - Math.abs(px)) / r + 1) * (Math.PI / 4);
  const z = (d >= 0 ? 1 : -1) * (1 - r * r);
  const s = r * Math.sqrt(Math.max(0, 2 - r * r));
  const x = (px >= 0 ? 1 : -1) * Math.cos(phi) * s;
  const y = (py >= 0 ? 1 : -1) * Math.sin(phi) * s;
  const l = Math.hypot(x, z, y) || 1;
  out[0] = x / l; out[1] = z / l; out[2] = y / l;
  return out;
}

const PROBE_RAY = /* glsl */ `
uniform sampler2D zbProbePos;
uniform int zbTile;
uniform int zbTilesX;
${OCT_GLSL}
Ray zbProbeRay() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  ivec2 tl = px / zbTile;
  ivec2 sub = px - tl * zbTile;
  int idx = tl.y * zbTilesX + tl.x;
  int pw = textureSize( zbProbePos, 0 ).x;
  vec4 P = texelFetch( zbProbePos, ivec2( idx % pw, idx / pw ), 0 );
  vec2 uv = ( vec2( sub ) + rand2( 0 ) ) / float( zbTile );
  Ray ray;
  ray.origin = P.xyz;
  ray.direction = zbOctDecode( uv );
  return ray;
}
`;

/**
 * Synchronous read-back that cannot be silently dropped: the game's exposure meter reads back asynchronously
 * (three's readRenderTargetPixelsAsync), which keeps a PIXEL_PACK buffer bound across frames until its fence
 * resolves; a plain readPixels in that window is an INVALID_OPERATION and leaves the array at zero (whole distance
 * rounds and whole radiance passes came back black, at random).
 */
function readTarget(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, W: number, H: number, out: Float32Array) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, out);
}

function nextFrame() {
  return new Promise<void>((r) => setTimeout(r, 0));
}

/** Probe positions of a zone (or of its clipped stretch). */
export function zoneGrid(zone: GiZone, clip?: [number, number]) {
  const d = zoneDims(zone);
  const i0 = clip ? Math.max(0, clip[0]) : 0, i1 = clip ? Math.min(d.nx, clip[1]) : d.nx;
  const nx = i1 - i0;
  const vx = -zone.uz, vz = zone.ux;
  const ox = zone.ox + zone.ux * i0 * zone.step, oz = zone.oz + zone.uz * i0 * zone.step;
  const n = nx * d.ny * d.nz;
  const pos = new Float32Array(n * 4);
  for (let j = 0; j < d.ny; j++) for (let k = 0; k < d.nz; k++) for (let i = 0; i < nx; i++) {
    const p = ((j * d.nz + k) * nx + i) * 4;
    pos[p] = ox + zone.ux * i * zone.step + vx * k * zone.step;
    pos[p + 1] = zone.y0 + j * zone.step;
    pos[p + 2] = oz + zone.uz * i * zone.step + vz * k * zone.step;
    pos[p + 3] = 1;
  }
  return { nx, ny: d.ny, nz: d.nz, ox, oz, n, pos };
}

export async function bakeZoneProbes(host: ProbeBakeHost, zone: GiZone, opts: ProbeBakeOptions): Promise<{ grid: GiGrid; stats: Record<string, number | string> }> {
  const t0 = performance.now();
  const log = host.log ?? (() => {});
  const { renderer } = host;
  const T = opts.tile ?? 8;
  const G = zoneGrid(zone, opts.clip);
  const { nx, ny, nz, n } = G;
  const lenU = (nx - 1) * zone.step, lenV = (nz - 1) * zone.step;
  const center = new THREE.Vector3(
    G.ox + zone.ux * lenU * 0.5 - zone.uz * lenV * 0.5,
    zone.y0 + zone.hgt * 0.5,
    G.oz + zone.uz * lenU * 0.5 + zone.ux * lenV * 0.5
  );
  const margin = opts.margin ?? (zone.indoor ? 30 : 45);
  const radius = Math.hypot(lenU, lenV, zone.hgt) * 0.5 + margin;
  log(`${zone.id}: ${nx}x${ny}x${nz} = ${n} probes, scene radius ${radius.toFixed(0)} m, ${host.night ? 'night' : 'day'}`);

  // 1. scene (photo mode's conversion)
  const res = gatherForBake({ renderer, scene: host.scene, center, radius, exclude: host.exclude, maxTex: 224 });
  const ptScene = res.scene;
  log(`${zone.id}: gathered ${res.tris} tris, ${res.meshes} meshes, ${res.textures} textures (${res.dropped} dropped) in ${res.ms.toFixed(0)} ms`);

  // 2. light: day = the game's processed sky + the sun as a disc in it; night = the hemisphere fill as sky + lamps
  const envI = host.envIntensity;
  const hemi = sceneHemisphere(host.scene, envI);
  let env: THREE.DataTexture, bg: THREE.DataTexture;
  let lights = 0;
  if (host.night) {
    const h = hemi ?? { sky: new THREE.Color(0.02, 0.03, 0.06), ground: new THREE.Color(0.01, 0.01, 0.01) };
    env = bg = nightEnvironment(h.sky, h.ground);
    lights += copySceneLights(host.scene, ptScene, center, radius);
  } else {
    const hdr = await loadSkyHdr();
    const sun = host.sun;
    const sunDir = sun.position.clone().sub(sun.target.position).normalize();
    const irr = sun.color.clone().multiplyScalar(sun.visible ? sun.intensity : 0);
    env = buildEnvironment(hdr, sunDir, irr, envI, 0.55, hemi);
    bg = buildEnvironment(hdr, sunDir, new THREE.Color(0, 0, 0), envI, 0.55, hemi);
    lights += copySceneLights(host.scene, ptScene, center, radius, true);
  }
  if (host.addLights) lights += host.addLights(ptScene, center, radius);
  ptScene.environment = env;
  ptScene.environmentIntensity = envI;
  ptScene.background = bg;
  ptScene.backgroundIntensity = envI;
  log(`${zone.id}: ${lights} lights`);

  // 3. tracer
  const pt = new WebGLPathTracer(renderer);
  const anyPt = pt as any;
  pt.renderToCanvas = false;
  pt.rasterizeScene = false;
  pt.synchronizeRenderSize = false;
  pt.renderDelay = 0;
  pt.minSamples = 1;
  pt.fadeDuration = 0;
  pt.dynamicLowRes = false;
  pt.bounces = opts.bounces;
  pt.transmissiveBounces = 4;
  pt.filterGlossyFactor = 1.0;
  pt.multipleImportanceSampling = true;
  pt.textureSize.set(512, 512);
  anyPt._pathTracer.material.setDefine('RANDOM_TYPE', 0);
  anyPt._generator.bvhOptions = { strategy: CENTER };
  const worker = new GenerateMeshBVHWorker();
  pt.setBVHWorker(worker);
  const cam = new THREE.PerspectiveCamera();
  const tb = performance.now();
  await pt.setSceneAsync(ptScene, cam);
  const bvhMs = performance.now() - tb;
  ptScene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  releaseBakeTextures();
  log(`${zone.id}: BVH ${bvhMs.toFixed(0)} ms`);

  // probe positions
  const PW = 1024;
  const PH = Math.ceil(n / PW);
  const posData = new Float32Array(PW * PH * 4);
  posData.set(G.pos);
  const posTex = new THREE.DataTexture(posData, PW, PH, THREE.RGBAFormat, THREE.FloatType);
  posTex.minFilter = posTex.magFilter = THREE.NearestFilter;
  posTex.needsUpdate = true;

  const tilesX = Math.min(128, Math.ceil(Math.sqrt(n)));
  const tilesY = Math.ceil(n / tilesX);
  const W = tilesX * T, H = tilesY * T;
  const tracer = anyPt._pathTracer;
  const mat = tracer.material as THREE.ShaderMaterial & { setDefine: (k: string, v: unknown) => void };
  mat.fragmentShader = mat.fragmentShader
    .replace('void main() {', PROBE_RAY + '\nvoid main() {')
    .replace('Ray ray = getCameraRay();', 'Ray ray = zbProbeRay();');
  mat.uniforms.zbProbePos = { value: posTex };
  mat.uniforms.zbTile = { value: T };
  mat.uniforms.zbTilesX = { value: tilesX };
  mat.setDefine('ZB_PROBE_BAKE', 1);
  mat.needsUpdate = true;
  tracer.setSize(W, H);
  // small tiles so no draw runs long enough to trip the GPU watchdog (Metal ~ 2-5 s)
  const raysPerPass = W * H * opts.bounces;
  const sub = Math.max(1, Math.ceil(raysPerPass / 1.5e6));
  const tx = Math.min(8, Math.ceil(Math.sqrt(sub))), ty = Math.ceil(sub / tx);
  tracer.tiles.set(tx, ty);
  tracer.reset();
  const gl = renderer.getContext();
  const tc = performance.now();
  // compile (async where the browser can)
  tracer.update();
  while (tracer.isCompiling) await new Promise((r) => setTimeout(r, 100));
  log(`${zone.id}: tracer compiled in ${(performance.now() - tc).toFixed(0)} ms; target ${W}x${H}, ${tx}x${ty} tiles`);
  // probes inside walls or furniture: moved out where a short step frees them (DDGI-style relocation), before tracing
  const off = await relocateProbes(renderer, mat.uniforms.bvh.value, posTex, posData, { W, H, tile: T, tilesX, n, step: zone.step, log: (t) => log(`${zone.id}: ${t}`) });
  let moved = 0;
  for (let p = 0; p < n; p++) if (off[p * 3] || off[p * 3 + 1] || off[p * 3 + 2]) moved++;
  log(`${zone.id}: ${moved} probes relocated (up to ${(0.45 * zone.step).toFixed(2)} m)`);
  // A tracer whose program is not ready still counts its samples, in no time: on this Mac a real pass runs at 1-4 M
  // rays/s, so anything over 30 M rays/s traced nothing (Pagoda St, reproducibly for some zones and states). Then
  // force a recompile, wait for it, and trace again.
  let traceMs = 0;
  for (let attempt = 0; ; attempt++) {
    renderer.resetState();
    tracer.reset();
    const tt = performance.now();
    let calls = 0;
    while (tracer.samples < opts.spp) {
      tracer.update();
      calls++;
      gl.finish();
      if (calls % tx === 0) await nextFrame();
      if (gl.isContextLost()) throw new Error('probe bake: WebGL context lost');
      if (calls % (tx * ty) === 0) log(`${zone.id}: sample ${tracer.samples}/${opts.spp} (${((performance.now() - tt) / 1000).toFixed(1)} s)`);
    }
    traceMs = performance.now() - tt;
    if ((W * H * opts.spp) / (traceMs / 1000) <= 3e7) break;
    if (attempt >= 2) throw new Error(`probe bake: tracer did not run (${(traceMs / 1000).toFixed(1)} s for ${opts.spp} samples)`);
    log(`${zone.id}: tracer did not run (${(traceMs / 1000).toFixed(1)} s for ${opts.spp} samples): recompiling, attempt ${attempt + 2}`);
    mat.needsUpdate = true;
    tracer.reset();
    tracer.update();
    const tw = performance.now();
    while (tracer.isCompiling || performance.now() - tw < 1500) await new Promise((r) => setTimeout(r, 100));
  }
  const rad = new Float32Array(W * H * 4);
  readTarget(renderer, tracer.target, W, H, rad);
  if (!rad.some((x) => x > 0)) throw new Error('probe bake: radiance read-back empty');

  // 4. distance pass through the same BVH
  const dspp = opts.depthSpp ?? 4;
  const DMAX = zone.step * 3;
  const dep = await traceProbeDistances(renderer, mat.uniforms.bvh.value, posTex, { W, H, tile: T, tilesX, spp: dspp, dmax: DMAX });
  {
    let hits = 0, backs = 0;
    for (let i = 0; i < dep.length; i += 4) { if (dep[i] / dspp < DMAX * 0.999) hits++; backs += dep[i + 2] / dspp; }
    log(`${zone.id}: distance pass: ${((400 * hits) / dep.length).toFixed(1)} % of rays hit within ${DMAX} m, ${((400 * backs) / dep.length).toFixed(1)} % back faces`);
  }

  // 5. project
  const cells = T * T;
  const dirs = new Float32Array(cells * 3);
  const tmp = [0, 0, 0];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    octDecode((x + 0.5) / T, (y + 0.5) / T, tmp);
    dirs.set(tmp, (y * T + x) * 3);
  }
  // six lobes in the zone frame: +u, -u, +y, -y, +v, -v
  const ax = [
    [zone.ux, 0, zone.uz], [-zone.ux, 0, -zone.uz], [0, 1, 0], [0, -1, 0], [-zone.uz, 0, zone.ux], [zone.uz, 0, -zone.ux],
  ];
  const lobeW = new Float32Array(cells * 6);
  for (let c = 0; c < cells; c++) for (let a = 0; a < 6; a++) {
    const dp = dirs[c * 3] * ax[a][0] + dirs[c * 3 + 1] * ax[a][1] + dirs[c * 3 + 2] * ax[a][2];
    lobeW[c * 6 + a] = dp > 0 ? dp * dp * dp : 0;
  }
  const sh = new Float32Array(n * 12);
  const vis = new Float32Array(n * 12);
  const ok = new Uint8Array(n);
  const dOmega = (4 * Math.PI) / cells;
  const kA = Math.PI * 0.282095 * 0.282095 * dOmega; // A = pi Y00 c00, c00 = sum L Y00 dOmega
  const kB = ((2 * Math.PI) / 3) * 0.488603 * 0.488603 * dOmega;
  let valid = 0;
  let maxE = 0;
  for (let p = 0; p < n; p++) {
    const tX = p % tilesX, tY = Math.floor(p / tilesX);
    let A0 = 0, A1 = 0, A2 = 0;
    const B = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // [ch*3 + axis]
    let back = 0;
    const m1 = [0, 0, 0, 0, 0, 0], m2 = [0, 0, 0, 0, 0, 0], ws = [0, 0, 0, 0, 0, 0];
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const c = y * T + x;
      const pi = ((tY * T + y) * W + tX * T + x) * 4;
      const r = rad[pi], g = rad[pi + 1], b = rad[pi + 2];
      const dx = dirs[c * 3], dy = dirs[c * 3 + 1], dz = dirs[c * 3 + 2];
      A0 += r; A1 += g; A2 += b;
      B[0] += r * dx; B[1] += r * dy; B[2] += r * dz;
      B[3] += g * dx; B[4] += g * dy; B[5] += g * dz;
      B[6] += b * dx; B[7] += b * dy; B[8] += b * dz;
      const d1 = dep[pi] / dspp, d2 = dep[pi + 1] / dspp;
      back += dep[pi + 2] / dspp;
      for (let a = 0; a < 6; a++) {
        const w = lobeW[c * 6 + a];
        m1[a] += w * d1; m2[a] += w * d2; ws[a] += w;
      }
    }
    const o = p * 12;
    sh[o] = A0 * kA; sh[o + 1] = A1 * kA; sh[o + 2] = A2 * kA;
    for (let q = 0; q < 9; q++) sh[o + 3 + q] = B[q] * kB;
    maxE = Math.max(maxE, sh[o], sh[o + 1], sh[o + 2]);
    if (back / cells < 0.2) {
      ok[p] = 1;
      valid++;
      // the moments were measured from the relocated probe; the runtime measures from the grid point, which sits
      // s = off . axis behind it along each lobe: shift the distances to first order (a surface across the lobe)
      for (let a = 0; a < 6; a++) {
        const mu = m1[a] / ws[a], sq = m2[a] / ws[a];
        const sft = off[p * 3] * ax[a][0] + off[p * 3 + 1] * ax[a][1] + off[p * 3 + 2] * ax[a][2];
        const mu2 = Math.max(0.02, mu + sft);
        vis[o + a] = mu2;
        vis[o + 6 + a] = Math.max(mu2 * mu2, sq + 2 * sft * mu + sft * sft);
      }
    }
  }
  // An invalid probe gets no weight at runtime (its SH are never read; coarsen() skips it too): store zeros, which
  // also compress to nothing in the repository and on the wire.
  for (let p = 0; p < n; p++) if (!ok[p]) sh.fill(0, p * 12, p * 12 + 12);
  // encode
  // half floats rounded to 5 mantissa bits (0.8 % at most): far below the bake's noise, and a third the size zipped
  const toH = (x: number) => {
    const h = THREE.DataUtils.toHalfFloat(x);
    const m = h & 0x7fff;
    return m >= 0x7c00 ? h : (h & 0x8000) | Math.min(0x7bff, (m + 16) & 0x7fe0);
  };
  const data = new Uint16Array(n * GI_TEXELS * 4);
  // SH order in the file: A.rgb, Bx.r, By.r, Bz.r, Bx.g, By.g, Bz.g, Bx.b, By.b, Bz.b (B stored [ch*3 + axis])
  for (let p = 0; p < n; p++) {
    const o = p * 24, s = p * 12;
    for (let t = 0; t < 12; t++) data[o + t] = toH(sh[s + t]);
    // t3 = mean +u -u +y -y; t4 = mean +v -v, sq +v -v; t5 = sq +u -u +y -y
    const v = vis.subarray(s, s + 12);
    const m = [v[0], v[1], v[2], v[3], v[4], v[5], v[10], v[11], v[6], v[7], v[8], v[9]];
    for (let t = 0; t < 12; t++) data[o + 12 + t] = toH(m[t]);
  }
  try {
    disposePathTracer(pt, new Set([posTex]));
  } catch (err) {
    log(`tracer dispose: ${String(err)}`);
  }
  posTex.dispose();
  env.dispose();
  if (bg !== env) bg.dispose();
  worker.dispose?.();
  const ms = performance.now() - t0;
  const grid: GiGrid = {
    zone: zone.id, night: host.night, nx, ny, nz, ox: G.ox, y0: zone.y0, oz: G.oz, step: zone.step, ux: zone.ux, uz: zone.uz,
    spp: opts.spp, rays: cells, bounces: opts.bounces, valid, bakeMs: ms, maxE, data,
  };
  const stats = { zone: zone.id, state: host.night ? 'night' : 'day', probes: n, valid, tris: res.tris, textures: res.textures, lights, bvhMs: Math.round(bvhMs), traceMs: Math.round(traceMs), totalMs: Math.round(ms), raysPerSec: Math.round((W * H * opts.spp) / (traceMs / 1000)), maxE: +maxE.toFixed(3) };
  log(`${zone.id}: done ${JSON.stringify(stats)}`);
  return { grid, stats };
}

/**
 * Probe relocation (DDGI): a probe that sees mostly back faces sits inside something (a wall, a counter, a table
 * top modelled as a closed box); one that nearly touches a surface sees half a hemisphere of it. Two rounds: a
 * cheap distance pass from every probe, then an inside probe steps through its nearest back face and a probe
 * hugging a surface steps away from it, never further than 0.45 of the grid step from its grid point (so it stays
 * in its own cell and the runtime's trilinear weights still hold). Probes that cannot get out stay where they are
 * and are rejected by the validity test after the final distance pass. posData / posTex are updated in place;
 * returns the offsets (x, y, z per probe).
 */
export async function relocateProbes(
  renderer: THREE.WebGLRenderer,
  bvh: unknown,
  posTex: THREE.DataTexture,
  posData: Float32Array,
  o: { W: number; H: number; tile: number; tilesX: number; n: number; step: number; log?: (s: string) => void }
) {
  const T = o.tile, cells = T * T, spp = 2;
  const dirs = new Float32Array(cells * 3);
  const tmp = [0, 0, 0];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    octDecode((x + 0.5) / T, (y + 0.5) / T, tmp);
    dirs.set(tmp, (y * T + x) * 3);
  }
  const off = new Float32Array(o.n * 3);
  const lim = 0.45 * o.step, near = 0.12 * o.step, gap = 0.06 * o.step;
  for (let round = 0; round < 2; round++) {
    const dep = await traceProbeDistances(renderer, bvh, posTex, { W: o.W, H: o.H, tile: T, tilesX: o.tilesX, spp, dmax: o.step });
    let changed = 0;
    if (o.log) {
      let hits = 0, backs = 0, sum = 0;
      for (let i = 0; i < dep.length; i += 4) { if (dep[i] / spp < o.step * 0.999) hits++; backs += dep[i + 2] / spp; sum += dep[i] / spp; }
      const px = dep.length / 4;
      o.log(`relocation round ${round}: ${((100 * hits) / px).toFixed(1)} % of rays hit within ${o.step} m, ${((100 * backs) / px).toFixed(1)} % back faces, mean ${(sum / px).toFixed(3)} m`);
    }
    for (let p = 0; p < o.n; p++) {
      const tX = p % o.tilesX, tY = Math.floor(p / o.tilesX);
      let back = 0, rb = 1e9, cb = -1, rf = 1e9, cf = -1;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const c = y * T + x;
        const pi = ((tY * T + y) * o.W + tX * T + x) * 4;
        const r = dep[pi] / spp, bk = dep[pi + 2] / spp;
        back += bk;
        if (bk > 0.5) { if (r < rb) { rb = r; cb = c; } }
        else if (r < rf) { rf = r; cf = c; }
      }
      let mx = 0, my = 0, mz = 0;
      if (back / cells >= 0.2 && cb >= 0) {
        const k = rb + gap; // through the nearest back face
        mx = dirs[cb * 3] * k; my = dirs[cb * 3 + 1] * k; mz = dirs[cb * 3 + 2] * k;
      } else if (back / cells < 0.2 && cf >= 0 && rf < near) {
        const k = near - rf; // off the surface it hugs
        mx = -dirs[cf * 3] * k; my = -dirs[cf * 3 + 1] * k; mz = -dirs[cf * 3 + 2] * k;
      } else continue;
      const nx = off[p * 3] + mx, ny = off[p * 3 + 1] + my, nz = off[p * 3 + 2] + mz;
      if (Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) > lim) continue;
      off[p * 3] = nx; off[p * 3 + 1] = ny; off[p * 3 + 2] = nz;
      posData[p * 4] += mx; posData[p * 4 + 1] += my; posData[p * 4 + 2] += mz;
      changed++;
    }
    posTex.needsUpdate = true;
    if (!changed) break;
  }
  return off;
}

/**
 * First-hit distance (clamped to dmax), its square and back-face hits for every probe direction cell,
 * summed over `spp` jittered passes: RGBA per pixel, same tile layout as the radiance pass.
 */
export async function traceProbeDistances(
  renderer: THREE.WebGLRenderer,
  bvh: unknown,
  posTex: THREE.DataTexture,
  o: { W: number; H: number; tile: number; tilesX: number; spp: number; dmax: number }
) {
  const gl = renderer.getContext();
  const dmat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    uniforms: { bvh: { value: bvh }, zbProbePos: { value: posTex }, zbTile: { value: o.tile }, zbTilesX: { value: o.tilesX }, uSeed: { value: 0 } },
    defines: { ZB_DMAX: o.dmax.toFixed(4) },
    vertexShader: 'precision highp float; in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp isampler2D;
      precision highp usampler2D;
      ${BVHShaderGLSL.common_functions}
      ${BVHShaderGLSL.bvh_struct_definitions}
      ${BVHShaderGLSL.bvh_ray_functions}
      uniform BVH bvh;
      uniform sampler2D zbProbePos;
      uniform int zbTile, zbTilesX;
      uniform int uSeed;
      const float uDmax = float(ZB_DMAX);
      out vec4 o;
      ${OCT_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        ivec2 px = ivec2(gl_FragCoord.xy);
        ivec2 tl = px / zbTile;
        ivec2 sb = px - tl * zbTile;
        int idx = tl.y * zbTilesX + tl.x;
        int pw = textureSize(zbProbePos, 0).x;
        vec3 p = texelFetch(zbProbePos, ivec2(idx % pw, idx / pw), 0).xyz;
        vec2 j = vec2(hash(vec2(px) + float(uSeed) * 7.13), hash(vec2(px.yx) + float(uSeed) * 3.71 + 0.5));
        vec3 d = zbOctDecode((vec2(sb) + j) / float(zbTile));
        uvec4 fi; vec3 fn, bc; float side, dist;
        bool hit = bvhIntersectFirstHit(bvh, p, d, fi, fn, bc, side, dist);
        float r = hit ? min(dist, uDmax) : uDmax;
        o = vec4(r, r * r, hit && side < 0.0 ? 1.0 : 0.0, 1.0);
      }`,
  });
  const drt = new THREE.WebGLRenderTarget(o.W, o.H, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dmat);
  quad.frustumCulled = false;
  const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prevRT = renderer.getRenderTarget();
  const prevAuto = renderer.autoClear;
  // the tracer clears its accumulation targets with the renderer's clear colour: leaving alpha 0 behind made every
  // later trace black (the night bake after the day's distance pass, the radiance pass after relocation)
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  // the tracer sets GL state behind three's state cache: without a reset the additive blend of these passes was
  // skipped once the tracer had run (every sample overwrote the last: no back faces, no probe ever invalid)
  renderer.resetState();
  renderer.setRenderTarget(drt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.autoClear = false;
  for (let s = 0; s < o.spp; s++) {
    // the game keeps drawing frames while the bake awaits: take the target and state back before every pass, or
    // a pass lands in the game's buffers and this one reads back nothing (seen as a whole round of zero distances)
    if (s > 0) {
      renderer.resetState();
      renderer.setRenderTarget(drt);
    }
    renderer.autoClear = false;
    dmat.uniforms.uSeed.value = s + 1;
    renderer.render(quad, ocam);
    gl.finish();
    if (s < o.spp - 1) await nextFrame();
  }
  renderer.autoClear = prevAuto;
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.resetState();
  const dep = new Float32Array(o.W * o.H * 4);
  readTarget(renderer, drt, o.W, o.H, dep);
  // every pixel's alpha is the pass count (additive blend of 1.0 per pass): anything else is a lost pass or read-back
  if (Math.abs(dep[3] - o.spp) > 0.01 || Math.abs(dep[dep.length - 1] - o.spp) > 0.01) {
    throw new Error(`probe bake: distance read-back incomplete (alpha ${dep[3]}, ${dep[dep.length - 1]} of ${o.spp})`);
  }
  renderer.setRenderTarget(prevRT);
  drt.dispose();
  dmat.dispose();
  quad.geometry.dispose();
  return dep;
}
