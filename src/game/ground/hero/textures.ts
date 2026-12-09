// Hero ground: the shared detail textures (made by tools/hero_ground/gen_textures.py) and their cost.
import * as THREE from 'three';

export type HeroTier = 'low' | 'medium' | 'high';

let shared: { asphA: THREE.Texture; asphN: THREE.Texture; micro: THREE.Texture } | null = null;
let ready: Promise<unknown> = Promise.resolve();
/** resolves when the shared textures have arrived (or failed) */
export const heroTexturesReady = () => ready;

/** One copy for every hero material. Low tier drops the top mip (512 px). */
export function heroTextures(tier: HeroTier = 'high') {
  if (shared) return shared;
  const loader = new THREE.TextureLoader();
  const waits: Promise<unknown>[] = [];
  const ld = (f: string) => {
    let done: (v: unknown) => void = () => undefined;
    waits.push(new Promise((r) => (done = r)));
    const t = loader.load('/textures/hero/' + f, done, undefined, done);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = tier === 'high' ? 8 : 4;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    // data in every channel (alpha included): no premultiplication on decode
    t.premultiplyAlpha = false;
    return t;
  };
  shared = { asphA: ld('asphalt_a.webp'), asphN: ld('asphalt_n.webp'), micro: ld('micro.webp') };
  ready = Promise.all(waits);
  return shared;
}

/** GPU bytes of the shared set: three 1024 px RGBA8 textures with mips */
export const SHARED_TEXTURE_MB = +((3 * 1024 * 1024 * 4 * 1.333) / 1048576).toFixed(1);
