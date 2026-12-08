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
function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  return c;
}

const placeholder = typeof document !== 'undefined' ? makeCanvas(4) : (null as unknown as HTMLCanvasElement);
export const roomLightTexture = new SharedCanvasTexture(placeholder);
roomLightTexture.colorSpace = THREE.NoColorSpace;
roomLightTexture.generateMipmaps = false;
roomLightTexture.minFilter = roomLightTexture.magFilter = THREE.LinearFilter;
roomLightTexture.wrapS = roomLightTexture.wrapT = THREE.ClampToEdgeWrapping;
roomLightTexture.flipY = false;
/** x: strength (0 = off), y: height limit, z: specular share, w: unused */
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
    vec3 zbRl = texture2D( zbRoom, ( zbRp.xz + zbRn.xz * 0.2 - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ).rgb;
    if ( zbRl.r + zbRl.g + zbRl.b > 0.004 ) {
      // tubes overhead: upward faces take the most, undersides only the bounce off the floor and walls
      float zbRs = 0.66 + 0.34 * zbRn.y;
      vec3 zbRe = zbRl * ( zbRoomP.x * zbRs );
      reflectedLight.indirectDiffuse += zbRe * material.diffuseColor * RECIPROCAL_PI;
      // a soft sheen of the tubes on glazed tiles, marble, steel and glass
      float zbRg = 1.0 - material.roughness;
      reflectedLight.indirectSpecular += zbRe * material.specularColor * ( zbRg * zbRg * zbRoomP.z );
    }
  }
}
#endif
`;

let patched = false;
/** Hook the field into every MeshStandard/Physical material compiled from now on. */
export function installRoomLight() {
  if (patched) return;
  patched = true;
  THREE.ShaderChunk.aomap_pars_fragment = THREE.ShaderChunk.aomap_pars_fragment + PARS;
  THREE.ShaderChunk.aomap_fragment = THREE.ShaderChunk.aomap_fragment + FRAG;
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
}

/** Paint every room's footprint into the field (once, when the rooms are known; again if they change). */
export function paintRoomLight(patches: RoomLightPatch[], size: number) {
  if (!canvas || canvas.width !== size) canvas = makeCanvas(size);
  const g = canvas.getContext('2d')!;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  const k = size / BOX_SIZE;
  const col = new THREE.Color();
  // overlapping rooms (a shared party wall, a corner unit) take the brighter value
  g.globalCompositeOperation = 'lighten';
  for (const p of patches) {
    if (p.pts.length < 3) continue;
    col.set(p.color);
    const s = Math.max(0, Math.min(1, p.power));
    // canvas colours are 8-bit sRGB values written as-is: the shader reads them as linear
    g.fillStyle = `rgb(${Math.round(col.r * s * 255)},${Math.round(col.g * s * 255)},${Math.round(col.b * s * 255)})`;
    g.beginPath();
    p.pts.forEach(([x, z], i) => {
      const u = (x - BOX_X0) * k, v = (z - BOX_Z0) * k;
      if (i === 0) g.moveTo(u, v);
      else g.lineTo(u, v);
    });
    g.closePath();
    g.fill();
  }
  roomLightTexture.image = canvas;
  roomLightTexture.needsUpdate = true;
}

/** Overall strength (set by the system: a touch more at night, when the room is the only light). */
export function setRoomLightStrength(v: number) {
  roomLightParams.x = v;
}
