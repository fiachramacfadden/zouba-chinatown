import * as THREE from 'three';
import { LO_TEXTURES } from './textureLo';
import { slowLink } from './netProfile';

/**
 * Textures that also ship as a smaller WebP sibling (written by tools/optimize-assets.mjs, only
 * where it saved at least a fifth; colour and roughness maps only, never normal maps). The code keeps naming the original JPG/PNG; the loaders fetch
 * the WebP instead. Same size, so mipmaps, anisotropy, wrapping and colour space are unchanged.
 */
const WEBP = new Set([
  '/textures/foliage_atlas.png',
  '/textures/tree_bark.jpg',
  '/textures/foliage/palm_trunk.jpg',
  '/textures/pbr/brick_walk_diffuse.jpg',
  '/textures/pbr/brick_walk_rough.jpg',
  '/textures/pbr/granite_walk_diffuse.jpg',
  '/textures/pbr/clay_roof_rough.jpg',
  '/textures/pbr/facade_plaster_rough.jpg',
  '/textures/pbr/civ_metal_diff.jpg',
  '/textures/pbr/civ_render_diff.jpg',
  '/textures/pbr/civ_render_rough.jpg',
  '/textures/pbr/tpl_goldleaf_diff.jpg',
  '/textures/pbr/tpl_paint_diff.jpg',
  '/textures/pbr/tpl_render_rough.jpg',
]);

declare const __ZB_ASSET_VER__: Record<string, string> | undefined;
const VER: Record<string, string> = typeof __ZB_ASSET_VER__ !== 'undefined' ? __ZB_ASSET_VER__ : {};

let installed = false;

/** Routes every loader on the default LoadingManager (TextureLoader, ImageLoader...) to the WebP files. */
export function installTextureUrls() {
  if (installed) return;
  installed = true;
  THREE.DefaultLoadingManager.setURLModifier((url) => {
    const u = WEBP.has(url) ? url.replace(/\.(jpg|png)$/, '.webp') : url;
    // SLOWLINK: content-hash query (vite.config.ts assetVersions) -> immutable caching on the server.
    const v = VER[u];
    return v ? `${u}?v=${v}` : u;
  });
}

installTextureUrls();

// ---------------------------------------------------------------- slow links (docs/perf/SLOWLINK.md)

/**
 * On a slow link the textures the city loads on its way to the title come first as half-size copies
 * (tools/slowlink-assets.mjs, about a quarter of the bytes). Each is drawn up to the full size on a
 * canvas as it arrives, so the texture keeps the full size on the GPU (same mip chain, same
 * immutable storage), and upgradeLoTextures() later puts the original pixels into the same Source:
 * every clone of the texture (repeat / offset variants) shares it and picks them up.
 */
/** Requested URL -> every Texture handed out for it while it showed the half-size copy. */
const loPending = new Map<string, THREE.Texture[]>();
const loImages = new Map<string, Promise<HTMLCanvasElement | HTMLImageElement>>();
let loActive = slowLink;

/** One request per half-size file, drawn up to the full size once. */
function loadLo(manager: THREE.LoadingManager, crossOrigin: string, loUrl: string, w: number, h: number) {
  let p = loImages.get(loUrl);
  if (!p) {
    p = new Promise((resolve, reject) => {
      new THREE.ImageLoader(manager).setCrossOrigin(crossOrigin).load(
        loUrl,
        (img) => {
          if (img.width === w && img.height === h) return resolve(img);
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) return resolve(img);
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c);
        },
        undefined,
        reject
      );
    });
    loImages.set(loUrl, p);
  }
  return p;
}

if (slowLink && typeof document !== 'undefined') {
  const origLoad = THREE.TextureLoader.prototype.load;
  // Same contract as TextureLoader.load (r172): returns the Texture at once, fills it on load.
  THREE.TextureLoader.prototype.load = function (this: THREE.TextureLoader, url: string, onLoad?: any, onProgress?: any, onError?: any) {
    const lo = loActive ? LO_TEXTURES[url] : undefined;
    if (!lo) return origLoad.call(this, url, onLoad, onProgress, onError);
    const tex = new THREE.Texture();
    loadLo(this.manager, this.crossOrigin, lo[0], lo[1], lo[2]).then(
      (img) => {
        tex.image = img;
        tex.needsUpdate = true;
        onLoad?.(tex);
      },
      // The half-size copy failed: the original instead.
      () => {
        const list = loPending.get(url);
        if (list) list.splice(list.indexOf(tex) >>> 0, 1);
        origLoad.call(this, url, (t: THREE.Texture) => {
          tex.image = t.image;
          tex.needsUpdate = true;
          onLoad?.(tex);
        }, onProgress, onError);
      }
    );
    const list = loPending.get(url);
    if (list) list.push(tex);
    else loPending.set(url, [tex]);
    return tex;
  };
}

/** How many textures still show their half-size copy. */
export const loTexturesPending = () => {
  let n = 0;
  loPending.forEach((l) => (n += l.length));
  return n;
};
if (typeof window !== 'undefined') ((window as any).__zbNet ||= {}).loPending = loTexturesPending;

/**
 * Replaces the half-size copies with the original textures, `perStep` files at a time, in the
 * order the city asked for them (the start street's ground and facades first). One request per
 * file. Textures that `scene` holds and that share a Source with an upgraded texture (clones with
 * their own repeat / offset) are flagged for upload too. Resolves when all are done.
 */
export async function upgradeLoTextures(scene: THREE.Object3D | null, perStep = 2): Promise<void> {
  loActive = false;
  if (!loPending.size) return;
  const loader = new THREE.ImageLoader();
  const bySource = new Map<THREE.Source, THREE.Texture[]>();
  scene?.traverse((o: any) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats)
      for (const k in m) {
        const t = m[k];
        if (t && t.isTexture) {
          const arr = bySource.get(t.source);
          if (!arr) bySource.set(t.source, [t]);
          else if (!arr.includes(t)) arr.push(t);
        }
      }
  });
  const queue = [...loPending.keys()];
  while (queue.length) {
    const batch = queue.splice(0, perStep);
    await Promise.all(
      batch.map(
        (full) =>
          new Promise<void>((resolve) => {
            loader.load(
              full,
              (img) => {
                for (const tex of loPending.get(full) ?? []) {
                  const sharers = bySource.get(tex.source) ?? [];
                  tex.image = img;
                  tex.needsUpdate = true;
                  for (const t of sharers) if (t !== tex) t.needsUpdate = true;
                }
                loPending.delete(full);
                resolve();
              },
              undefined,
              () => {
                loPending.delete(full);
                resolve();
              }
            );
          })
      )
    );
  }
}
