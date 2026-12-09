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
const HIGH_2K = { high: 1, medium: 0.5, low: 0.5 };

export const IGNORE = [
  // superseded sources and photos no code loads
  /^\/textures\/(asphalt|sidewalk|sidewalk_v1|cbd_tower|fullerton_facade|jamae_mosque|maxwell_stalls|old_hill_st|peoples_park|shophouse_boatquay|shophouse_coral|shophouse_mint|temple_facade)\.jpg$/,
  // PBR sets no builder uses (take a set off this list when you start using it)
  /^\/textures\/pbr\/(roof_tile_|asphalt_diffuse|asphalt_nor_gl|asphalt_rough|asphalt_sg_)/,
  // recolour masks of the crowd bodies: small, read as exact data (peopleLook.ts loads them itself)
  /\.mask\.webp$/,
  /\.hdr$/,
  // the 4096 x 2048 gopuram sheet: the WebAssembly encoder fails on it in either mode (memory). It
  // loads as the JPG until it is encoded another way (the native encoder, as the bake uses)
  /^\/textures\/landmarks\/mariamman_color\.jpg$/,
];

export const RULES = [
  // ---- people -------------------------------------------------------------------------------
  // 2048 px close-up maps, streamed onto the nearest bodies only (peopleHd.ts). Faces and skin
  // shading are where compression shows first: UASTC. Clothes are ETC1S.
  { test: /^\/models\/rbhd\/.*_n\.webp$/, kind: 'normal', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 512, flipY: false },
  { test: /^\/models\/rbhd\/.*_head_c\.webp$/, kind: 'color', mode: 'uastc', rdo: 1.5, scale: LOW_HALF, floor: 512, flipY: false },
  { test: /^\/models\/rbhd\/.*_body_c\.webp$/, kind: 'color', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 512, flipY: false },
  // images inside the crowd GLBs (tools/optimize-assets.mjs order: 0 body, 1 body normal, 2 head,
  // 3 head normal, 4 hair with alpha): what people wear beyond the close-up range
  { test: /^\/models\/rb\/[^/]*\.glb#2$/, kind: 'color', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 256, flipY: false },
  { test: /^\/models\/rb\/[^/]*\.glb#4$/, kind: 'color', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 256, flipY: false },
  { test: /^\/models\/rb\/.*\.glb#/, slot: 'normal', kind: 'normal', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 256, flipY: false },
  { test: /^\/models\/rb\/.*\.glb#/, slot: 'color', kind: 'color', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 256, flipY: false },
  // other GLBs (the player and legacy rigs)
  { test: /^\/models\/.*\.glb#/, slot: 'normal', kind: 'normal', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },
  { test: /^\/models\/.*\.glb#/, slot: 'color', kind: 'color', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },
  { test: /^\/models\/.*\.glb#/, kind: 'data', mode: 'etc1s', quality: 200, scale: LOW_HALF, floor: 256, flipY: false, wrap: true },

  // ---- sculpted landmarks (tools/landmarks): painted statuary seen from the street -----------
  // the _lo files are the low tier's own copies (the code picks them): never shrunk again
  { test: /^\/textures\/landmarks\/.*_normal_lo\.jpg$/, kind: 'normal', mode: 'uastc', rdo: 2, scale: SAME, floor: 256, wrap: true },
  { test: /^\/textures\/landmarks\/.*_normal\.jpg$/, kind: 'normal', mode: 'uastc', rdo: 2, scale: SAME, floor: 256, wrap: true },
  { test: /^\/textures\/landmarks\/.*\.jpg$/, kind: 'color', mode: 'etc1s', quality: 255, scale: SAME, floor: 256, wrap: true },
  // hawker dish photos: two sizes picked by the code
  { test: /^\/textures\/props\/dishes_\d+\.jpg$/, kind: 'color', mode: 'etc1s', quality: 255, scale: SAME, floor: 256 },
  // scanned paving atlas: colour, and normal XY with roughness in blue (data: not renormalised)
  // scanned material sets of the v04 pass (pagoda pavers, painted render, macro grime, props atlas): 2K on high, 1K on
  // medium and low. Colour of the pavers is sRGB; the rest are packed data (normal XY + roughness or a detail
  // multiplier), not renormalised
  { test: /^\/textures\/pbr\/pagoda_pave_c\.jpg$/, kind: 'color', mode: 'uastc', rdo: 2, scale: HIGH_2K, floor: 512, wrap: true },
  { test: /^\/textures\/pbr\/(pagoda_pave_nr|plaster_scan_nr|props_atlas_nr)\.jpg$/, kind: 'data', mode: 'uastc', rdo: 2, scale: HIGH_2K, floor: 512, wrap: true },
  { test: /^\/textures\/pbr\/(grime_macro|props_atlas_c)\.jpg$/, kind: 'data', mode: 'uastc', rdo: 2, scale: HIGH_2K, floor: 512, wrap: true },
  { test: /^\/textures\/pbr\/pave_atlas_nr\.jpg$/, kind: 'data', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 512, wrap: true },
  { test: /^\/textures\/pbr\/pave_atlas_diff\.jpg$/, kind: 'color', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 512, wrap: true },

  // ---- sky ----------------------------------------------------------------------------------
  // smooth gradients band in ETC1S; sampled without mips (renderPipeline.ts)
  { test: /^\/textures\/sky_.*\.jpg$/, kind: 'color', mode: 'uastc', rdo: 0.5, mips: false, scale: LOW_HALF, floor: 1024, wrap: true },

  // ---- foliage (alpha-tested leaf cards: the cut-out edge has to stay sharp) -------------------
  { test: /^\/textures\/(foliage\/.*|foliage_atlas)\.png$/, kind: 'color', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 512 },
  { test: /^\/textures\/(foliage\/palm_trunk|tree_bark)\.jpg$/, kind: 'color', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 256, wrap: true },

  // ---- tiling PBR sets (paving, plaster, roofs, temple and civic stone, interiors) --------------
  { test: /_(nor|nor_gl)\.jpg$/, kind: 'normal', mode: 'uastc', rdo: 2, scale: LOW_HALF, floor: 256, wrap: true },
  { test: /_rough\.jpg$/, kind: 'data', mode: 'etc1s', quality: 200, scale: LOW_HALF, floor: 256, wrap: true },
  // road micro-detail and damage masks are read as data and drive bump: no ETC1S blocks
  { test: /^\/textures\/pbr\/(road_damage\.webp|asphalt_fine\.jpg)$/, kind: 'data', mode: 'uastc', rdo: 0.5, scale: LOW_HALF, floor: 512, wrap: true },
  { test: /^\/textures\/(pbr|interior)\/.*\.(jpg|png|webp)$/, kind: 'color', mode: 'etc1s', quality: 255, scale: LOW_HALF, floor: 256, wrap: true },

  // ---- canvas atlases baked at build time (tools/textures/bake.mjs) carry their own rule ----------

  // ---- anything else: safe defaults (UASTC keeps text, edges and gradients) -----------------------
  { test: /\.(jpg|jpeg|png|webp)$/, kind: 'color', mode: 'uastc', rdo: 1, scale: LOW_HALF, floor: 256 },
];

export { SAME, LOW_HALF, LOW_QUARTER, MED_HALF };

export function ruleFor(url, slot) {
  if (IGNORE.some((r) => r.test(url))) return null;
  for (const r of RULES) if (r.test.test(url) && (!r.slot || r.slot === slot)) return r;
  return null;
}
