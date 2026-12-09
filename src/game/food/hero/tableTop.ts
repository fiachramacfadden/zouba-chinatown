import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { lin, patch } from './heroMaterial';

// The kopitiam table top. First form: a pale marble slab (white ground, grey veins), polished
// by decades of wiping. The detailed version (ring stains, wipe streak, scratches) is built on
// this in the table pass.

export function marbleMaterial(): THREE.MeshPhysicalMaterial {
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.32, clearcoat: 0.25, clearcoatRoughness: 0.2 });
  m.userData.mirror = true;
  return patch(m, {
    key: 'marble',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vW;',
    vertex: 'vW = (modelMatrix * vec4(transformed, 1.0)).xyz * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL}`,
    color: `{
      vec2 p = vW.xz;
      vec3 p3 = vec3(p.x, 0.0, p.y);
      float a = crumbN(p3, 310.0, 0.2).a, b = crumbN(p3, 97.0, 0.6).a, c = crumbN(p3, 23.0, 0.4).a;
      // veins: thin lines where a warped coordinate crosses zero
      float w = p.x * 0.004 + p.y * 0.0023 + (a - 0.5) * 0.9 + (b - 0.5) * 0.25;
      float vein = 1.0 - smoothstep(0.0, 0.07, abs(fract(w) - 0.5));
      float w2 = p.x * -0.0017 + p.y * 0.0052 + (b - 0.5) * 0.5 + (a - 0.5) * 0.7;
      float vein2 = 1.0 - smoothstep(0.0, 0.035, abs(fract(w2) - 0.5));
      vec3 col = ${lin(236, 233, 226)} * (0.93 + 0.1 * a + 0.04 * c);
      col = mix(col, ${lin(168, 170, 172)}, vein * (0.25 + 0.5 * b) * 0.25);
      col = mix(col, ${lin(150, 152, 156)}, vein2 * 0.12 * c);
      col = mix(col, ${lin(205, 205, 204)}, smoothstep(0.5, 0.8, a) * 0.35);
      diffuseColor.rgb = col;
    }`,
  });
}

export function tableTopGeometry(w = 4, d = 4): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2);
}
