import * as THREE from 'three';
import { coarsen, decodeGrid, GI_TEXELS, type GiGrid } from './giFormat';
import { lowTierNow } from '../objects/switch';
import { GI_TIERS, GI_ZONES, zoneDistance, type GiTier, type GiZone } from './giZones';

/**
 * Baked GI at runtime: the path-traced probe zones (giProbeBake.ts) light every MeshStandard/Physical
 * material in place of the flat sky/hemisphere ambient and the height-field estimate (worldAO.ts).
 *
 * Opt-in until the owner has seen it: ?gi=baked (or localStorage zb.gi = 'baked'); ?gi=off wins.
 *
 * GPU side: ONE RGBA16F 3D texture (256 x 256 x slices), read with texelFetch only, so it costs a
 * single texture unit (the old four-unit irradiance volumes are compiled out when this is on). A zone
 * takes a run of whole slices: 9 texels per probe (day SH x3, night SH x3, visibility x3, giFormat.ts).
 * Zones are written into the pool with texSubImage3D as they stream in and their file data is dropped,
 * so the page keeps no copy. Up to four zones are bound at once (uniform slots), each fading in and out
 * over a second as the camera comes and goes, and fading spatially over the last two probes at its
 * edges, so neighbouring zones blend into each other and into the estimate outside every zone.
 *
 * Per pixel: the eight probes round the point (pushed off the surface along the normal and toward the
 * viewer), each weighted by trilinear position, by a soft backface term and by a Chebyshev visibility
 * test against the probe's six-lobe depth moments (DDGI-style), so light does not leak through walls
 * from a probe on the other side. Day and night SH are mixed by the light state (dusk is a blend).
 */
function detect(): boolean {
  if (typeof window === 'undefined') return false;
  const q = /[?&]gi=(\w+)/.exec(window.location.search)?.[1];
  if (q === 'off' || /[?&]bakegi/.test(window.location.search)) return false;
  if (q === 'baked') return true;
  try {
    // on by default in the combined build above the low tier (?gi=off or zb.gi = 'off' turns it off)
    const ls = window.localStorage.getItem('zb.gi');
    if (ls !== null) return ls === 'baked';
    return !lowTierNow();
  } catch {
    return false;
  }
}
/** Read once at load: the shader chunks are built from it. */
export const BAKED_GI_ON = detect();

const PW = 256, PH = 256;
const SLICE = PW * PH; // texels per slice
const PER = 9; // texels per probe in the pool
const SLOTS = 4;

class Shared3D extends THREE.Data3DTexture {
  clone(): this {
    return this;
  }
}
class SharedArr<T> extends Array<T> {
  clone(): this {
    return this;
  }
}
const pool = new Shared3D(null as unknown as BufferSource, 1, 1, 1);
pool.format = THREE.RGBAFormat;
pool.type = THREE.HalfFloatType;
pool.minFilter = pool.magFilter = THREE.NearestFilter;
pool.generateMipmaps = false;
pool.unpackAlignment = 8;
const vec4s = () => SharedArr.from({ length: SLOTS }, () => new THREE.Vector4()) as SharedArr<THREE.Vector4>;
const uO = vec4s(), uU = vec4s(), uN = vec4s(), uS = vec4s();
/** x: anything bound, y: overall strength (1; 0 = A/B off without a recompile), z: debug view (1 = probe light only) */
export const pgParams = new THREE.Vector4(0, 1, 0, 0);
(pgParams as any).clone = function () {
  return this;
};

/** Loop bounds (see zbPgI): x = zone slots in use (highest + 1), y = probes per lookup (8). */
export const pgLoop = new THREE.Vector2(0, 8);
(pgLoop as any).clone = function () {
  return this;
};

export function pgUniforms(u: Record<string, THREE.IUniform>) {
  u.zbPgT = { value: pool };
  u.zbPgO = { value: uO };
  u.zbPgU = { value: uU };
  u.zbPgN = { value: uN };
  u.zbPgS = { value: uS };
  u.zbPgP = { value: pgParams };
  u.zbPgI = { value: pgLoop };
}

/** GLSL declarations (worldAO.ts adds them to aomap_pars_fragment when BAKED_GI_ON). */
export const PG_PARS = /* glsl */ `
#if defined( STANDARD )
uniform highp sampler3D zbPgT;
uniform vec4 zbPgO[ ${SLOTS} ]; uniform vec4 zbPgU[ ${SLOTS} ]; uniform vec4 zbPgN[ ${SLOTS} ]; uniform vec4 zbPgS[ ${SLOTS} ];
uniform vec4 zbPgP;
// loop bounds as uniforms (x zone slots in use, y = 8 probes): with constant bounds the compiler unrolls 4 x 8 copies
// of the probe code into every lit material, and compiling them was the stall when new materials came into view
uniform ivec2 zbPgI;
vec4 zbPgFetch( int t ) { return texelFetch( zbPgT, ivec3( t & 255, ( t >> 8 ) & 255, t >> 16 ), 0 ); }
vec3 zbPgSH( int i, vec3 n ) {
  vec4 a = zbPgFetch( i ), b = zbPgFetch( i + 1 ), c = zbPgFetch( i + 2 );
  return max( a.rgb + vec3( dot( vec3( a.w, b.x, b.y ), n ), dot( vec3( b.z, b.w, c.x ), n ), dot( vec3( c.y, c.z, c.w ), n ) ), 0.0 );
}
// zone z at world point p (normal n, toward viewer v): rgb irradiance, a weight
vec4 zbPgZone( int z, vec3 p, vec3 n, vec3 v ) {
  vec4 O = zbPgO[ z ], U = zbPgU[ z ], N = zbPgN[ z ], S = zbPgS[ z ];
  vec3 q = p + ( n * 0.35 + v * 0.15 ) * O.w;
  vec2 d = q.xz - O.xz;
  vec3 g = vec3( dot( d, U.xy ), q.y - O.y, - d.x * U.y + d.y * U.x ) / O.w;
  vec3 nm = N.xyz - 1.0;
  float eh = min( min( g.x, nm.x - g.x ), min( g.z, nm.z - g.z ) );
  if ( eh < 0.0 || g.y > nm.y ) return vec4( 0.0 );
  float fade = clamp( eh / 2.0, 0.0, 1.0 ) * clamp( ( nm.y - g.y ) / 1.5, 0.0, 1.0 );
  // an indoor zone's room (giZones.ts room: x0 N.w, x1 U.w, from z0 S.w): past the shopfront line only what lies
  // between the side walls takes the room's light (q sits off the surface along its normal, so an outer wall face
  // falls outside and the same wall's inner face inside)
  if ( U.w > 0.0 && g.z * O.w > S.w ) {
    float xm = g.x * O.w;
    fade *= smoothstep( N.w, N.w + 0.15, xm ) * smoothstep( U.w, U.w - 0.15, xm );
    if ( fade <= 0.0 ) return vec4( 0.0 );
  }
  vec3 gc = clamp( g, vec3( 0.0 ), nm );
  ivec3 b = ivec3( min( floor( gc ), max( nm - 1.0, vec3( 0.0 ) ) ) );
  vec3 f = gc - vec3( b );
  vec3 nl = vec3( n.x * U.x + n.z * U.y, n.y, - n.x * U.y + n.z * U.x );
  int nx = int( N.x ), nz = int( N.z ), base = int( U.z );
  vec3 sum = vec3( 0.0 );
  float ws = 0.0;
  for ( int c = 0; c < zbPgI.y; c ++ ) {
    ivec3 o = ivec3( c & 1, ( c >> 1 ) & 1, ( c >> 2 ) & 1 );
    ivec3 pi = b + o;
    vec3 tr = mix( 1.0 - f, f, vec3( o ) );
    float w = tr.x * tr.y * tr.z;
    if ( w < 1e-4 ) continue;
    vec3 toP = ( g - vec3( pi ) ) * O.w;
    float r = length( toP );
    vec3 dir = r > 1e-4 ? toP / r : nl;
    float bf = ( dot( - dir, nl ) + 1.0 ) * 0.5;
    w *= bf * bf + 0.15;
    int idx = base + ( ( pi.y * nz + pi.z ) * nx + pi.x ) * ${PER};
    vec4 v0 = zbPgFetch( idx + 6 ), v1 = zbPgFetch( idx + 7 ), v2 = zbPgFetch( idx + 8 );
    vec3 d2 = dir * dir;
    float mu = d2.x * ( dir.x >= 0.0 ? v0.x : v0.y ) + d2.y * ( dir.y >= 0.0 ? v0.z : v0.w ) + d2.z * ( dir.z >= 0.0 ? v1.x : v1.y );
    float m2 = d2.x * ( dir.x >= 0.0 ? v2.x : v2.y ) + d2.y * ( dir.y >= 0.0 ? v2.z : v2.w ) + d2.z * ( dir.z >= 0.0 ? v1.z : v1.w );
    if ( v0.x + v0.y + v0.z + v0.w <= 0.0 ) continue; // probe inside a wall
    if ( r > mu ) {
      float va = max( abs( m2 - mu * mu ), 0.004 * O.w * O.w );
      float t = r - mu;
      float ch = va / ( va + t * t );
      w *= ch * ch * ch;
    }
    vec3 E = vec3( 0.0 );
    if ( S.y > 0.0 ) E += S.y * zbPgSH( idx, n );
    if ( S.z > 0.0 ) E += S.z * zbPgSH( idx + 3, n );
    sum += w * E;
    ws += w;
  }
  if ( ws < 1e-5 ) return vec4( 0.0 );
  return vec4( sum / ws, S.x * fade * clamp( ws * 30.0, 0.0, 1.0 ) );
}
#endif
`;

/**
 * GLSL (worldAO.ts FRAG, after the estimate): zbP world position, zbN world normal. Replaces the
 * indirect diffuse where zones cover the point; sets zbPgW for the room and hall terms after it.
 */
export const PG_APPLY = /* glsl */ `
if ( zbPgP.x > 0.0 ) {
  vec3 zbPgV = normalize( cameraPosition - zbP );
  vec3 zbPgE = vec3( 0.0 );
  float zbPgA = 0.0;
  for ( int z = 0; z < zbPgI.x; z ++ ) {
    if ( zbPgS[ z ].x <= 0.0 ) continue;
    vec4 r = zbPgZone( z, zbP, zbN, zbPgV );
    zbPgE += r.rgb * r.a;
    zbPgA += r.a;
  }
  if ( zbPgA > 0.0 ) {
    zbPgE /= zbPgA;
    zbPgW = min( zbPgA, 1.0 ) * zbPgP.y;
    vec3 zbPgD = zbPgE * material.diffuseColor * RECIPROCAL_PI;
    // specular occlusion: reflections of the open sky scaled by how much of the sky's diffuse light the
    // probes say actually arrives here (a five-foot way's floor no longer mirrors a bright sky)
    // (as irradiance ratios, so it holds for any albedo; metals, with no diffuse to compare, keep the estimate)
    const vec3 zbL = vec3( 0.2126, 0.7152, 0.0722 );
    float zbPgDl = dot( material.diffuseColor, zbL );
    if ( zbPgDl > 0.02 ) {
      float zbPgO = clamp( dot( zbPgE, zbL ) * zbPgDl * RECIPROCAL_PI / max( dot( zbPgD0, zbL ), 1e-5 ), 0.0, 1.0 );
      // only ever darker than the estimate: lamps raise the irradiance but are not in the sky map
      reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, min( reflectedLight.indirectSpecular, zbPgS0 * zbPgO ), zbPgW );
    }
    reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, zbPgD, zbPgW );
    if ( zbPgP.z > 0.5 ) { reflectedLight.directDiffuse *= 0.0; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0; }
  }
}
`;

// -------------------------------------------------------------------------------------------------
// Streaming
// -------------------------------------------------------------------------------------------------

interface Resident {
  zone: GiZone;
  slot: number;
  /** first slice in the pool, slice count */
  s0: number;
  sn: number;
  grid: Pick<GiGrid, 'nx' | 'ny' | 'nz' | 'ox' | 'y0' | 'oz' | 'step' | 'ux' | 'uz'>;
  hasDay: boolean;
  hasNight: boolean;
  w: number;
  want: boolean;
  bytes: number;
}

export class GiProbeSystem {
  readonly tier: GiTier;
  private renderer: THREE.WebGLRenderer;
  private slices: number;
  private used: Uint8Array;
  private res: Resident[] = [];
  private loading = new Set<string>();
  private failed = new Set<string>();
  private files: Set<string> | null = null;
  private night = 0;
  private nightTarget = 0;
  private dayAmt = 1;
  private nightAmt = 0;
  private acc = 0;
  private ready = false;
  private pending: { s0: number; sn: number; next: number; buf: Uint16Array; done: () => void }[] = [];
  stats = { poolMB: 0, residentMB: 0, zones: [] as string[], loads: 0, uploadMs: 0 };

  constructor(renderer: THREE.WebGLRenderer, tier: GiTier) {
    this.renderer = renderer;
    this.tier = tier;
    this.slices = Math.max(4, Math.round((GI_TIERS[tier].poolMB * 1048576) / (SLICE * 8)));
    this.used = new Uint8Array(this.slices);
    this.stats.poolMB = +((this.slices * SLICE * 8) / 1048576).toFixed(1);
  }

  private allocPool() {
    pool.dispose(); // a fresh GL texture: storage is immutable once allocated (and may be a 1 px placeholder)
    pool.image = { data: null, width: PW, height: PH, depth: this.slices } as unknown as typeof pool.image;
    (pool.source as unknown as { dataReady: boolean }).dataReady = false; // storage only: zones are written in place
    pool.needsUpdate = true;
    this.renderer.initTexture(pool);
    this.ready = true;
  }

  private async index() {
    if (this.files) return this.files;
    try {
      const r = await fetch('/gi/index.json');
      const j = r.ok ? ((await r.json()) as { files: string[] }) : { files: [] };
      this.files = new Set(j.files);
    } catch {
      this.files = new Set();
    }
    return this.files;
  }

  /** Light state: day 0, dusk, night 1 (the weights of the day and night bakes follow). */
  setLightState(s: 'day' | 'dusk' | 'night') {
    this.nightTarget = s === 'day' ? 0 : s === 'dusk' ? 0.5 : 1;
  }

  update(cam: THREE.Vector3, dt: number) {
    if (!this.ready) this.allocPool();
    // day / night blend: dusk keeps a quarter of the daylight bounce under the night bake
    this.night += Math.sign(this.nightTarget - this.night) * Math.min(Math.abs(this.nightTarget - this.night), dt / 1.5);
    const k = this.night;
    this.dayAmt = k <= 0.5 ? 1 - 1.5 * k : 0.5 * (1 - k);
    this.nightAmt = Math.min(1, 2 * k);
    const job = this.pending[0];
    if (job) {
      this.upload(job.s0 + job.next, 1, job.buf.subarray(job.next * SLICE * 4, (job.next + 1) * SLICE * 4));
      if (++job.next >= job.sn) {
        this.pending.shift();
        job.done();
      }
    }
    this.acc += dt;
    if (this.acc > 0.5) {
      this.acc = 0;
      this.plan(cam);
    }
    let any = 0;
    for (const r of this.res) {
      r.w = r.want ? Math.min(1, r.w + dt) : Math.max(0, r.w - dt);
      any += r.w;
    }
    // drop what has faded out
    for (const r of this.res.filter((x) => !x.want && x.w <= 0)) this.free(r);
    uS.forEach((v) => v.set(0, 0, 0, 0));
    for (const r of this.res) {
      const d = r.hasDay ? this.dayAmt : 0, n = r.hasNight ? this.nightAmt : 0;
      // no bake for this state: the zone steps aside rather than show the other one
      const cover = (r.hasDay || this.dayAmt === 0 ? 1 : 0) * (r.hasNight || this.nightAmt === 0 ? 1 : 0);
      uS[r.slot].set(r.w * cover, d, n, r.zone.room ? r.zone.room.z0 : 0);
    }
    pgParams.x = any > 0 ? 1 : 0;
    pgLoop.x = this.res.reduce((m, r) => Math.max(m, r.slot + 1), 0);
  }

  private plan(cam: THREE.Vector3) {
    const t = GI_TIERS[this.tier];
    const near = GI_ZONES.map((z) => ({ z, d: zoneDistance(z, cam.x, cam.z) }))
      .filter((e) => e.d < t.reach)
      .sort((a, b) => a.d - b.d)
      .slice(0, t.resident);
    const want = new Set(near.map((e) => e.z.id));
    for (const r of this.res) {
      if (want.has(r.zone.id)) r.want = true;
      else if (zoneDistance(r.zone, cam.x, cam.z) > t.reach + 15 || this.res.length > t.resident) r.want = false;
    }
    for (const { z } of near) {
      if (this.res.some((r) => r.zone.id === z.id) || this.loading.has(z.id) || this.failed.has(z.id)) continue;
      void this.load(z);
    }
  }

  private async fetchGrid(name: string): Promise<GiGrid | null> {
    const files = await this.index();
    if (!files.has(`${name}.bin`)) return null;
    const r = await fetch(`/gi/${name}.bin`);
    if (!r.ok) return null;
    let g = decodeGrid(await r.arrayBuffer());
    if (GI_TIERS[this.tier].coarse) g = coarsen(g);
    return g;
  }

  private async load(zone: GiZone) {
    this.loading.add(zone.id);
    try {
      const [day, night] = await Promise.all([this.fetchGrid(`${zone.id}_day`), this.fetchGrid(`${zone.id}_night`)]);
      const g = day ?? night;
      if (!g) {
        this.failed.add(zone.id);
        return;
      }
      if (day && night && (day.nx !== night.nx || day.ny !== night.ny || day.nz !== night.nz)) throw new Error('day and night grids differ');
      const n = g.nx * g.ny * g.nz;
      const sn = Math.ceil((n * PER) / SLICE);
      const slot = [0, 1, 2, 3].find((s) => !this.res.some((r) => r.slot === s));
      const s0 = this.findSlices(sn);
      if (slot === undefined || s0 < 0) {
        console.warn(`[gi] no room for ${zone.id} (${sn} slices)`);
        return;
      }
      const t0 = performance.now();
      // interleave into the pool layout, one slice run, then upload in place
      const buf = new Uint16Array(sn * SLICE * 4);
      for (let p = 0; p < n; p++) {
        const o = p * PER * 4, s = p * GI_TEXELS * 4;
        if (day) buf.set(day.data.subarray(s, s + 12), o);
        if (night) buf.set(night.data.subarray(s, s + 12), o + 12);
        buf.set(g.data.subarray(s + 12, s + 24), o + 24);
      }
      // reserve the slices now, upload one per frame (update()), bind the zone when the last one is in: a whole zone
      // in one texSubImage3D was a visible hitch on arrival (ANGLE converts and copies it on the main thread)
      for (let i = s0; i < s0 + sn; i++) this.used[i] = 1;
      await new Promise<void>((done) => this.pending.push({ s0, sn, next: 0, buf, done }));
      const r: Resident = {
        zone, slot, s0, sn, hasDay: !!day, hasNight: !!night, w: 0, want: true, bytes: sn * SLICE * 8,
        grid: { nx: g.nx, ny: g.ny, nz: g.nz, ox: g.ox, y0: g.y0, oz: g.oz, step: g.step, ux: g.ux, uz: g.uz },
      };
      uO[slot].set(g.ox, g.y0, g.oz, g.step);
      uU[slot].set(g.ux, g.uz, s0 * SLICE, zone.room ? zone.room.x1 : 0);
      uN[slot].set(g.nx, g.ny, g.nz, zone.room ? zone.room.x0 : 0);
      this.res.push(r);
      this.stats.loads++;
      this.stats.uploadMs = +(performance.now() - t0).toFixed(1);
      this.sync();
    } catch (err) {
      console.warn('[gi] zone', zone.id, 'not loaded', err);
      this.failed.add(zone.id);
    } finally {
      this.loading.delete(zone.id);
    }
  }

  private findSlices(sn: number) {
    for (let i = 0; i + sn <= this.slices; i++) {
      let ok = true;
      for (let j = i; j < i + sn; j++) if (this.used[j]) { ok = false; i = j; break; }
      if (ok) return i;
    }
    return -1;
  }

  private upload(s0: number, sn: number, data: Uint16Array) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const tex = (this.renderer.properties.get(pool) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!tex) throw new Error('GI pool not allocated');
    this.renderer.state.bindTexture(gl.TEXTURE_3D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 8);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, s0, PW, PH, sn, gl.RGBA, gl.HALF_FLOAT, data);
  }

  private free(r: Resident) {
    for (let i = r.s0; i < r.s0 + r.sn; i++) this.used[i] = 0;
    uS[r.slot].set(0, 0, 0, 0);
    this.res = this.res.filter((x) => x !== r);
    this.sync();
  }

  private sync() {
    this.stats.zones = this.res.map((r) => r.zone.id);
    this.stats.residentMB = +(this.res.reduce((a, r) => a + r.bytes, 0) / 1048576).toFixed(2);
  }

  /** Is (x, z) inside a resident zone (for the room daylight openings)? */
  covers(x: number, z: number) {
    return this.res.some((r) => r.w > 0 && zoneDistance(r.zone, x, z) === 0);
  }
}
