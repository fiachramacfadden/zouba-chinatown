// Room light field: the practical light inside every real shop room (shopRooms/system.ts), day and night.
//
// The city's ambient light comes from the sky-visibility field (worldAO.ts): anything under a roof falls
// into deep shade, which is right for a five-foot way and wrong for a kopitiam under its fluorescent
// tubes. This field is a top-down map of the same world box holding, for each room's footprint, the
// colour and strength of its lighting. Every MeshStandard/Physical material reads it for points on the
// ground floor, so the room's walls, its furniture, the people sitting in it and a player who walks
// past the opening are all lit by the same light, with no per-room uniforms and no real light sources.
//
// Cost: one RGBA8 texture (1024 px: 4 MB, 2048 px: 16 MB, no mipmaps, no page copy kept by three after
// upload) and one texture read per lit ground-floor pixel.
import * as THREE from 'three';
import './../worldAO'; // the sky field patches the same chunk first: ours must come after it

/** World box (same as worldAO.ts): x0, z0, size in metres. */
const BOX_X0 = -672;
const BOX_Z0 = -533;
const BOX_SIZE = 1200;
/** Only points below this height are lit (the ground floor: shop rooms are one storey). */
const MAX_Y = 3.9;

class SharedCanvasTexture extends THREE.CanvasTexture {
  clone(): this {
    return this;
  }
}
class SharedVec4 extends THREE.Vector4 {
  clone(): this {
    return this;
  }
}

let canvas: HTMLCanvasElement | null = null;
let uploadedSize = 0;
function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c; // clear: no room anywhere until the field is painted
}

const placeholder = typeof document !== 'undefined' ? makeCanvas(4) : (null as unknown as HTMLCanvasElement);
export const roomLightTexture = new SharedCanvasTexture(placeholder);
roomLightTexture.colorSpace = THREE.NoColorSpace;
roomLightTexture.generateMipmaps = false;
roomLightTexture.minFilter = roomLightTexture.magFilter = THREE.LinearFilter;
roomLightTexture.wrapS = roomLightTexture.wrapT = THREE.ClampToEdgeWrapping;
roomLightTexture.flipY = false;
roomLightTexture.premultiplyAlpha = false;
/** x: strength inside rooms (0 = off), y: height limit, z: specular share, w: strength of the spill outside the openings */
export const roomLightParams = new SharedVec4(0, MAX_Y, 0.25, 0);

const PARS = /* glsl */ `
#if defined( STANDARD )
uniform sampler2D zbRoom;
uniform vec4 zbRoomP;
#endif
`;

const FRAG = /* glsl */ `
#if defined( STANDARD )
if ( zbRoomP.x > 0.0 ) {
  mat3 zbRi = transpose( mat3( viewMatrix ) );
  vec3 zbRp = cameraPosition + zbRi * ( - vViewPosition );
  if ( zbRp.y < zbRoomP.y ) {
    vec3 zbRn = normalize( zbRi * nonPerturbedNormal );
    // a little off the surface, so a wall reads the room it faces and not its own edge of the map
    vec4 zbRt = texture2D( zbRoom, ( zbRp.xz + zbRn.xz * 0.2 - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} );
    vec3 zbRl = zbRt.rgb;
    if ( zbRl.r + zbRl.g + zbRl.b > 0.004 ) {
      // tubes overhead: upward faces take the most, undersides only the bounce off the floor and walls
      // (tops full, walls about two thirds, undersides a third: with one even value a room has no shading at all)
      float zbRs = zbRn.y > 0.0 ? mix( 0.64, 1.0, zbRn.y ) : mix( 0.64, 0.3, - zbRn.y );
      // tubes hang at the ceiling: a little less reaches the floor and the foot of the walls than the table tops
      zbRs *= 0.86 + 0.14 * clamp( ( zbRp.y - 0.1 ) / 2.2, 0.0, 1.0 );
      // inside the room (alpha 1) the strength follows the room; the spill outside it (alpha about 0.5) is weak by
      // day, when the sky outshines it, and its full self at night
      float zbRin = smoothstep( 0.62, 0.9, zbRt.a );
      float zbRk = mix( zbRoomP.w, zbRoomP.x, zbRin );
      if ( zbRin < 0.5 && abs( zbRn.y ) < 0.7 ) {
        // Outside the room the light comes from one side, the opening: the field brightens toward it, so its slope
        // is the way to the light. A column is lit on its shop side and left dark on its street side.
        vec2 zbRu = ( zbRp.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)};
        float zbRd = 0.9 / ${BOX_SIZE.toFixed(1)};
        vec3 zbRw = vec3( 0.34, 0.33, 0.33 );
        vec2 zbRgr = vec2( dot( texture2D( zbRoom, zbRu + vec2( zbRd, 0.0 ) ).rgb - texture2D( zbRoom, zbRu - vec2( zbRd, 0.0 ) ).rgb, zbRw ), dot( texture2D( zbRoom, zbRu + vec2( 0.0, zbRd ) ).rgb - texture2D( zbRoom, zbRu - vec2( 0.0, zbRd ) ).rgb, zbRw ) );
        float zbRgl = length( zbRgr );
        if ( zbRgl > 0.002 ) zbRk *= clamp( 0.08 + 1.15 * dot( normalize( zbRn.xz ), zbRgr / zbRgl ), 0.04, 1.0 );
      }
      vec3 zbRe = zbRl * ( zbRk * zbRs );
      reflectedLight.indirectDiffuse += zbRe * material.diffuseColor * RECIPROCAL_PI;
      // a soft sheen of the tubes on glazed tiles, marble, steel and glass
      float zbRg = 1.0 - material.roughness;
      reflectedLight.indirectSpecular += zbRe * material.specularColor * ( zbRg * zbRg * zbRoomP.z );
    }
  }
}
#endif
`;

/**
 * The street's night light field (worldAO.ts) lays pools of five-foot-way tube and shop light on everything
 * below about 4 m. Inside a real room that light would be counted twice (the pools were sized for the days when
 * a shop was a painted card and the pool stood in for its light), and the sum burnt the room out into a white
 * haze through the bloom. Inside a room footprint the room's own field is the only practical light.
 */
const NIGHT_MASK = /* glsl */ `
      if ( zbRoomP.x > 0.0 && zbP.y < zbRoomP.y ) {
        float zbRin = texture2D( zbRoom, ( zbP.xz + zbN.xz * 0.2 - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ).a;
        zbL *= 1.0 - smoothstep( 0.62, 0.9, zbRin );
      }
`;
const NIGHT_ANCHOR = 'reflectedLight.indirectDiffuse += zbL * zbNightP.x * material.diffuseColor;';

let patched = false;
/** Hook the field into every MeshStandard/Physical material compiled from now on. */
export function installRoomLight() {
  if (patched) return;
  patched = true;
  THREE.ShaderChunk.aomap_pars_fragment = THREE.ShaderChunk.aomap_pars_fragment + PARS;
  let chunk = THREE.ShaderChunk.aomap_fragment;
  if (chunk.includes(NIGHT_ANCHOR)) chunk = chunk.replace(NIGHT_ANCHOR, NIGHT_MASK + '      ' + NIGHT_ANCHOR);
  else console.error('[roomLight] the night light field has changed shape: rooms will be lit twice at night');
  THREE.ShaderChunk.aomap_fragment = chunk + FRAG;
  for (const id of ['standard', 'physical'] as const) {
    const u = THREE.ShaderLib[id].uniforms as Record<string, THREE.IUniform>;
    u.zbRoom = { value: roomLightTexture };
    u.zbRoomP = { value: roomLightParams };
  }
}
installRoomLight();

export interface RoomLightPatch {
  /** footprint corners (world XZ), in order around the room */
  pts: [number, number][];
  /** light colour (linear-ish, as painted) and strength 0..1 of full scale */
  color: string;
  power: number;
  /** the light that falls out of the opening: the opening's two ends (world XZ), the outward normal and how far it reaches */
  spill?: { a: [number, number]; b: [number, number]; n: [number, number]; reach: number; power: number };
}


/**
 * Paint every room's footprint into the field (once, when the rooms are known; again if they change).
 * rgb: the light's colour and strength. alpha: 1 inside a room, about 0.5 everywhere else (the spill).
 */
export function paintRoomLight(patches: RoomLightPatch[], size: number) {
  if (!canvas || canvas.width !== size) {
    canvas = makeCanvas(size);
  }
  // two working layers, dropped again once the field is composed
  const spillCanvas = makeCanvas(size), roomCanvas = makeCanvas(size);
  const k = size / BOX_SIZE;
  const col = new THREE.Color();
  const U = (x: number) => (x - BOX_X0) * k, V = (z: number) => (z - BOX_Z0) * k;
  const rgb = (c: THREE.Color, s: number) => `rgb(${Math.round(c.r * s * 255)},${Math.round(c.g * s * 255)},${Math.round(c.b * s * 255)})`;
  // 1. the spill: a soft fan in front of each opening, brightest at the threshold (overlaps take the brighter)
  const sg = spillCanvas.getContext('2d')!;
  sg.globalCompositeOperation = 'source-over';
  sg.fillStyle = '#000';
  sg.fillRect(0, 0, size, size);
  sg.globalCompositeOperation = 'lighten';
  for (const p of patches) {
    const sp = p.spill;
    if (!sp || sp.power <= 0) continue;
    col.set(p.color);
    const s = Math.max(0, Math.min(1, sp.power));
    const mx = (sp.a[0] + sp.b[0]) / 2, mz = (sp.a[1] + sp.b[1]) / 2;
    const gr = sg.createLinearGradient(U(mx), V(mz), U(mx + sp.n[0] * sp.reach), V(mz + sp.n[1] * sp.reach));
    gr.addColorStop(0, rgb(col, s));
    gr.addColorStop(0.45, rgb(col, s * 0.42));
    gr.addColorStop(1, '#000');
    sg.fillStyle = gr;
    // widening a little as it leaves the opening
    const ex = (sp.b[0] - sp.a[0]), ez = (sp.b[1] - sp.a[1]);
    const el = Math.hypot(ex, ez) || 1, wx = (ex / el) * sp.reach * 0.35, wz = (ez / el) * sp.reach * 0.35;
    sg.beginPath();
    sg.moveTo(U(sp.a[0] - sp.n[0] * 0.4), V(sp.a[1] - sp.n[1] * 0.4));
    sg.lineTo(U(sp.b[0] - sp.n[0] * 0.4), V(sp.b[1] - sp.n[1] * 0.4));
    sg.lineTo(U(sp.b[0] + wx + sp.n[0] * sp.reach), V(sp.b[1] + wz + sp.n[1] * sp.reach));
    sg.lineTo(U(sp.a[0] - wx + sp.n[0] * sp.reach), V(sp.a[1] - wz + sp.n[1] * sp.reach));
    sg.closePath();
    sg.fill();
  }
  // 2. the rooms themselves, opaque on a clear ground (overlapping rooms, a shared party wall: the later one)
  const rg = roomCanvas.getContext('2d')!;
  rg.globalCompositeOperation = 'source-over';
  rg.clearRect(0, 0, size, size);
  for (const p of patches) {
    if (p.pts.length < 3) continue;
    col.set(p.color);
    // canvas colours are 8-bit sRGB values written as-is: the shader reads them as linear
    rg.fillStyle = rgb(col, Math.max(0, Math.min(1, p.power)));
    rg.beginPath();
    p.pts.forEach(([x, z], i) => {
      if (i === 0) rg.moveTo(U(x), V(z));
      else rg.lineTo(U(x), V(z));
    });
    rg.closePath();
    rg.fill();
  }
  // 3. together: spill at half alpha, rooms at full alpha over it
  const g = canvas.getContext('2d')!;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, size, size);
  g.globalAlpha = 0.5;
  g.drawImage(spillCanvas, 0, 0);
  g.globalAlpha = 1;
  g.drawImage(roomCanvas, 0, 0);
  spillCanvas.width = spillCanvas.height = roomCanvas.width = roomCanvas.height = 0;
  // The GPU texture is allocated once at its first size (immutable storage): a field painted after the 4 px
  // placeholder had been drawn with was silently never uploaded, and no room was lit by it at all. Dropping the
  // GPU copy whenever the image changes size makes the next draw allocate it afresh.
  const cur = roomLightTexture.image as HTMLCanvasElement | undefined;
  if (!cur || cur !== canvas || uploadedSize !== size) roomLightTexture.dispose();
  uploadedSize = size;
  roomLightTexture.image = canvas;
  roomLightTexture.needsUpdate = true;
}

/** Overall strength (set by the system: a touch more at night, when the room is the only light). */
export function setRoomLightStrength(v: number, spill = v) {
  roomLightParams.x = v;
  roomLightParams.w = spill;
}
