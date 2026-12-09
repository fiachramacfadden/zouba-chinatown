import * as THREE from 'three';

/**
 * Textures that also ship as a smaller WebP sibling (written by tools/optimize-assets.mjs, only
 * where it saved at least a fifth; colour and roughness maps only, never normal maps). The code keeps naming the original JPG/PNG; the loaders fetch
 * the WebP instead. Same size, so mipmaps, anisotropy, wrapping and colour space are unchanged.
 */
const WEBP = new Set([
  '/textures/foliage_atlas.png',
  '/textures/foliage/raintree_atlas.png',
  '/textures/foliage/shrub_atlas.png',
  '/textures/foliage/broadleaf_atlas.png',
  '/textures/foliage/tembusu_atlas.png',
  '/textures/foliage/shrubmix_atlas.png',
  '/textures/foliage/bougainvillea_atlas.png',
  '/textures/foliage/flowerbed_atlas.png',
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

let installed = false;

/** Routes every loader on the default LoadingManager (TextureLoader, ImageLoader...) to the WebP files. */
export function installTextureUrls() {
  if (installed) return;
  installed = true;
  THREE.DefaultLoadingManager.setURLModifier((url) => (WEBP.has(url) ? url.replace(/\.(jpg|png)$/, '.webp') : url));
}

installTextureUrls();
