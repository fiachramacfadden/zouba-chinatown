import * as THREE from 'three';

/**
 * three r18x reads the split-sum DFG term of every MeshStandard/MeshPhysical material from a lookup texture
 * (`dfgLUT`): one more sampler in every lit program. The game's lit materials already carry the engine's own
 * textures (world AO, night light, lantern glow, GI volumes, shadow maps, the environment) and several sat at the
 * WebGL2 limit of 16; at 17 the program fails to link and the mesh draws nothing (the texunits gate caught the
 * parked cars). Here the LUT read is replaced by the analytic fit three used up to r17x (Karis, "Physically Based
 * Shading on Mobile"), which costs a few ALU instructions and no sampler, so the sampler budget is what it was
 * before the upgrade. WebGL only: the WebGPU renderer does not use these chunks.
 */
const DFG_FIT = /* glsl */ `
vec2 zbDFG( const in float roughness, const in float dotNV ) {
	const vec4 c0 = vec4( - 1.0, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1.0, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	return vec2( - 1.04, 1.04 ) * a004 + r.zw;
}
`;
let done = false;
export function installShaderCompat() {
  if (done) return;
  done = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  const pars = C.lights_physical_pars_fragment;
  if (pars.includes('uniform sampler2D dfgLUT;')) {
    C.lights_physical_pars_fragment = pars
      .replace('uniform sampler2D dfgLUT;', DFG_FIT)
      .replace(/texture2D\(\s*dfgLUT,\s*vec2\(\s*([^,]+?),\s*([^)]+?)\s*\)\s*\)\.rg/g, 'zbDFG( $1, $2 )');
  }
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/texture2D\(\s*dfgLUT,\s*vec2\(\s*([^,]+?),\s*([^)]+?)\s*\)\s*\)\.rg/g, 'zbDFG( $1, $2 )');
  for (const k of Object.keys(C)) if (typeof C[k] === 'string' && C[k].includes('dfgLUT')) console.warn('[shaderCompat] dfgLUT still read in', k);
}
installShaderCompat();
