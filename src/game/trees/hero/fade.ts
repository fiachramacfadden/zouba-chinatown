import type * as THREE from 'three';

// Dithered cross-fade between levels of detail. While a tree changes level both levels are drawn
// for a short time; each pixel is kept by exactly one of them (the same screen-space threshold,
// opposite tests), so the tree dissolves from one level into the other with no doubled density,
// no blending, no sorting and no pop. The shadow (depth) materials run the same test so the shade
// on the ground dissolves with the tree.
//
// Fade value f, per instance (attribute aFade) or per object (uniform uHeroFade):
//   0 < f <= 1   fading in:  pixel kept where noise <  f   (1 = fully drawn)
//   1 < f <= 2   fading out: pixel kept where noise >= f-1 (2 = gone)

export const FADE_FRAG = /* glsl */ `
#if defined(HERO_FADE_ATTR) || defined(HERO_FADE_UNI)
  {
    // interleaved gradient noise: a fine, even screen pattern that never reads as a grid
    float hfN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float hfF = vHeroFade;
    if (hfF <= 1.0 ? hfN >= hfF : hfN < hfF - 1.0) discard;
  }
#endif
`;

/** adds the dither fade to a material: 'attr' reads the instanced aFade, 'uni' a shared uniform */
export function addFade(mat: THREE.Material, mode: 'attr' | 'uni', uniform?: { value: number }) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    const def = mode === 'attr' ? '#define HERO_FADE_ATTR\n' : '#define HERO_FADE_UNI\n';
    if (mode === 'uni') sh.uniforms.uHeroFade = uniform ?? { value: 1 };
    sh.vertexShader = def + sh.vertexShader.replace(
      '#include <common>',
      mode === 'attr'
        ? '#include <common>\nattribute float aFade;\nvarying float vHeroFade;'
        : '#include <common>\nuniform float uHeroFade;\nvarying float vHeroFade;',
    ).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (mode === 'attr' ? 'vHeroFade = aFade;' : 'vHeroFade = uHeroFade;'));
    sh.fragmentShader = def + sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeroFade;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FADE_FRAG);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + (mode === 'attr' ? '|fadeA' : '|fadeU');
  return mat;
}

/** fade value for a level that is coming in (t 0..1) or going out (t 0..1) */
export const fadeIn = (t: number) => Math.max(1e-3, Math.min(1, t));
export const fadeOut = (t: number) => 1 + Math.max(0, Math.min(1, t));
