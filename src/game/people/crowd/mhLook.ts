import * as THREE from 'three';
import { withSkin } from '../../peopleHd';

/**
 * Materials of the crowd built by tools/people/crowd (MakeHuman bodies): one opaque atlas per person (skin, eyes,
 * clothes, shoes: colour with the occlusion baked in, the clothes' own normal maps, a roughness map that tells
 * skin from cloth) and one alpha-tested atlas for hair, brows and lashes.
 * Returns the hair's mean luminance (the crowd's hair recolour keeps the strands' own shading relative to it).
 */
export function prepareMhBody(scene: THREE.Object3D): number {
  let hairLum = 0.05;
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!(o as THREE.Mesh).isMesh || !m) return;
    if (m.map) {
      // decoded from sRGB in the shader, as for every crowd colour map (peopleHd.ts rbLinearMap)
      m.map.colorSpace = THREE.NoColorSpace;
      m.map.needsUpdate = true;
    }
    if (m.name === 'rb_hair') {
      m.alphaToCoverage = true; // only where the canvas is multisampled; the alpha test below carries the rest
      m.side = THREE.DoubleSide;
      hairLum = meanLum(m.map);
      m.defines = { ...(m.defines ?? {}), ZB_MH_HAIR: '' }; // strand highlight (peopleHd rbSkinShader)
      m.userData.zbHairCov = true; // kept by clone(): the crowd recolour (peopleLook crowdMaterial) applies it too
      m.onBeforeCompile = hairCoverage;
      m.customProgramCacheKey = () => 'mhhair1';
    } else {
      m.roughness = 1;
      m.metalness = 0;
    }
    withSkin(m);
    m.needsUpdate = true;
  });
  return hairLum;
}

/**
 * Hair cards keep their coverage with distance. Mipmapping averages each strand with the gaps beside it, so the
 * alpha of thin strands drops under the cut-off and a head of hair thins to a few stringy cards at 10 m. The
 * alpha is scaled up by the mip level being sampled (as with a coverage-preserving mip chain), so the cards stay as
 * full as they are up close; the canvas is not multisampled, so alpha-to-coverage alone does not save them.
 */
export function hairCoverage(sh: { fragmentShader: string }) {
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <alphatest_fragment>',
    `#ifdef USE_MAP
{
  vec2 zbT = vMapUv * vec2( textureSize( map, 0 ) );
  vec2 zbDx = dFdx( zbT ), zbDy = dFdy( zbT );
  float zbLod = max( 0.0, 0.5 * log2( max( dot( zbDx, zbDx ), dot( zbDy, zbDy ) ) ) );
  diffuseColor.a *= 1.0 + 0.35 * zbLod;
}
#endif
#include <alphatest_fragment>`,
  );
}

function meanLum(t: THREE.Texture | null | undefined): number {
  const img = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return 0.05;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const lin = (v: number) => Math.pow(v / 255, 2.2);
      s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
      n++;
    }
    return n ? s / n : 0.05;
  } catch {
    return 0.05;
  }
}
