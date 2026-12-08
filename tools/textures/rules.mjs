// What each shipped texture becomes. First matching rule wins; `test` is matched against the
// texture's URL ('/textures/pbr/x.jpg', or '/models/rb/Y.glb#2' for an image inside a GLB, where
// `slot` says how the model uses it: color, normal, orm, emissive).
//
// mode   'uastc'  high quality, 8 bits per pixel on the GPU. Normal maps, faces, text, paving,
//                 anything with fine detail or alpha edges, smooth gradients (sky).
//        'etc1s'  small files, 4 bits per pixel on the GPU where ETC2 exists (8 with alpha, 8 as
//                 BC7 on desktop GPUs). Roughness and other low-frequency or rarely-inspected maps.
// kind   'color'  sRGB        'normal'  linear, mips renormalised        'data'  linear
// scale  width and height multiplier per tier, before the floor (never below `floor` px on the
//        longer side, never above the source size)
// wrap   the texture tiles (mip filtering wraps at the edges)
// flipY  true for files loaded through loadTexture/TextureLoader (three flips those at upload, a
//        compressed texture has to be stored flipped); false for glTF images and the people maps
export const TIERS = ['high', 'medium', 'low'];

const SAME = { high: 1, medium: 1, low: 1 };
const LOW_HALF = { high: 1, medium: 1, low: 0.5 };
const LOW_QUARTER = { high: 1, medium: 1, low: 0.25 };
const MED_HALF = { high: 1, medium: 0.5, low: 0.25 };

export const IGNORE = [
  // superseded sources and photos no code loads
  /^\/textures\/(asphalt|sidewalk|sidewalk_v1|cbd_tower|fullerton_facade|jamae_mosque|maxwell_stalls|old_hill_st|peoples_park|shophouse_boatquay|shophouse_coral|shophouse_mint|temple_facade)\.jpg$/,
  // PBR sets no builder uses (take a set off this list when you start using it)
  /^\/textures\/pbr\/(roof_tile_|asphalt_diffuse|asphalt_nor_gl|asphalt_rough|asphalt_sg_)/,
  /\.hdr$/,
];

export const RULES = [
  // ---- people -------------------------------------------------------------------------------
  // 2048 px close-up maps, streamed onto the nearest bodies only (peopleHd.ts). Faces: no RDO loss.
  { test: /^\/models\/rbhd\/.*_n\.webp$/, kind: 'normal', mode: 'uastc', uastcLevel: 2, rdo: 0.5, scale: LOW_HALF, floor: 512, flipY: false },
  { test: /^\/models\/rbhd\/.*_head_c\.webp$/, kind: 'color', mode: 'uastc', uastcLevel: 3, rdo: 0.5, scale: LOW_HALF, floor: 512, flipY: false },
  { test: /^\/models\/rbhd\/.*_c\.webp$/, kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 512, flipY: false },
  // images inside the people and rig GLBs
  { test: /^\/models\/.*\.glb#/, slot: 'normal', kind: 'normal', mode: 'uastc', rdo: 0.5, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },
  { test: /^\/models\/.*\.glb#/, slot: 'color', kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },
  { test: /^\/models\/.*\.glb#/, kind: 'data', mode: 'etc1s', quality: 200, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },

  // ---- sky ----------------------------------------------------------------------------------
  // smooth gradients band in ETC1S
  { test: /^\/textures\/sky_.*\.jpg$/, kind: 'color', mode: 'uastc', rdo: 0.5, scale: LOW_HALF, floor: 1024, wrap: true },

  // ---- foliage (alpha-tested leaf cards) -----------------------------------------------------
  { test: /^\/textures\/(foliage\/.*|foliage_atlas)\.png$/, kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 512 },
  { test: /^\/textures\/(foliage\/palm_trunk|tree_bark)\.jpg$/, kind: 'color', mode: 'uastc', rdo: 1.5, scale: LOW_HALF, floor: 256, wrap: true },

  // ---- tiling PBR sets (paving, plaster, roofs, temple and civic stone, interiors) --------------
  { test: /_(nor|nor_gl)\.jpg$/, kind: 'normal', mode: 'uastc', rdo: 0.75, scale: LOW_HALF, floor: 256, wrap: true },
  { test: /_rough\.jpg$/, kind: 'data', mode: 'etc1s', quality: 200, scale: LOW_HALF, floor: 256, wrap: true },
  { test: /^\/textures\/pbr\/road_damage\.webp$/, kind: 'data', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 512, wrap: true },
  { test: /^\/textures\/(pbr|interior)\/.*\.(jpg|png|webp)$/, kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 256, wrap: true },

  // ---- anything else: safe defaults ---------------------------------------------------------------
  { test: /\.(jpg|jpeg|png|webp)$/, kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 256 },
];

export { SAME, LOW_HALF, LOW_QUARTER, MED_HALF };

export function ruleFor(url, slot) {
  if (IGNORE.some((r) => r.test(url))) return null;
  for (const r of RULES) if (r.test.test(url) && (!r.slot || r.slot === slot)) return r;
  return null;
}
