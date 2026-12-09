import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';
import { linColor, patch } from './heroMaterial';
import { MM } from './shapes';

// Kopitiam cutlery: stamped stainless steel. The teaspoon is one sheet of metal: an oval bowl,
// a narrow neck that arches up, a flat handle that widens to a rounded end with a pressed border.
// Proportions from the spoons in the breakfast-set photographs (about 140 mm long, bowl 31 mm wide).

let _steel: THREE.MeshPhysicalMaterial | null = null;
export function steelMaterial(): THREE.MeshPhysicalMaterial {
  if (_steel) return _steel;
  const tex = crumbTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: linColor(206, 204, 198), metalness: 1, roughness: 0.2 });
  m.userData.mirror = true;
  return (_steel = patch(m, {
    key: 'steel',
    uniforms: { uCrumb: { value: tex } },
    extraSamplers: [tex],
    shared: 'varying vec3 vObj;',
    vertex: 'vObj = position * 1000.0;',
    fragPars: `uniform highp sampler3D uCrumb; ${NOISE_GLSL} uniform mat3 normalMatrix; float stlScr;`,
    color: `{
      // fine scratches along the length from years of washing, and a few dull water marks
      float s1 = texture(uCrumb, vec3(vObj.x * 0.02, vObj.z * 1.9, vObj.y * 0.3)).a;
      float s2 = texture(uCrumb, vec3(vObj.x * 0.05 + 0.3, vObj.z * 4.3, 0.6)).a;
      float w = crumbN(vObj, 13.0, 0.0).a;
      stlScr = (s1 - 0.5) + (s2 - 0.5) * 0.6;
      diffuseColor.rgb *= 0.9 + 0.12 * w;
    }`,
    rough: 'roughnessFactor = clamp(0.16 + abs(stlScr) * 0.22 + (crumbN(vObj, 21.0, 0.4).a - 0.4) * 0.12, 0.06, 1.0);',
    normal: 'normal = normalize(normal + normalMatrix * vec3(0.0, 0.0, 1.0) * stlScr * 0.06);',
  }));
}

/**
 * Teaspoon lying along +x from the tip of its bowl at x = 0; its lowest point (under the bowl)
 * is at y = 0. `L` mm long.
 */
export function teaspoonGeometry(L = 140, detail = 1): THREE.BufferGeometry {
  // `detail` below 1 for a spoon seen from across a table (0.35: about 1,800 triangles instead of 14,000)
  const NU = Math.max(24, Math.round(160 * detail)), NV = Math.max(6, Math.round(22 * detail)), T = 1.0;
  const bowlL = 0.31 * L, A = bowlL / 2, DEPTH = 7.5;
  // half width along the length: the oval bowl, the neck, the handle widening to its rounded end
  const half = (x: number) => {
    if (x < bowlL) { const t = x / A - 1; return 15.5 * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.2), 0.5) * (1 - 0.12 * t); }
    const t = (x - bowlL) / (L - bowlL);
    const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.92) / 0.08) ** 2));
    return Math.max(0.01, (2.6 + 5.4 * Math.pow(t, 1.4)) * (0.2 + 0.8 * end));
  };
  const wNeck = half(bowlL - 0.6);
  // height of the sheet's middle line: the dish of the bowl, up over the neck, down to the handle's end on the table
  const mid = (x: number) => {
    if (x < bowlL) { const t = x / A - 1; return DEPTH * t * t; }
    const t = (x - bowlL) / (L - bowlL);
    return DEPTH + 5.5 * Math.sin(Math.min(1, t * 2.6) * Math.PI * 0.5) - (DEPTH + 5.5 - 1.0) * t * t;
  };
  const pos: number[] = [], idx: number[] = [];
  for (let side = 0; side < 2; side++)
    for (let i = 0; i <= NU; i++) {
      // more rows where the bowl ends, so its tip is round
      const u = i / NU, x = Math.max(0.02, L * (0.5 - 0.5 * Math.cos(u * Math.PI)) * 0.5 + L * u * 0.5);
      const h = x < bowlL ? Math.max(half(x), wNeck * smoothRamp((x - bowlL + 8) / 8)) : half(x);
      const inBowl = x < bowlL ? 1 : 0;
      const th = (x - bowlL) / (L - bowlL);
      for (let j = 0; j <= NV; j++) {
        const v = (j / NV) * 2 - 1, z = v * h;
        const dish = inBowl * DEPTH * (z / 15.5) ** 2;
        const crown = (1 - inBowl) * 0.45 * (1 - v * v);
        const border = th > 0.4 && th < 0.97 && Math.abs(v) > 0.7 && side === 0 ? 0.3 : 0; // the pressed border of the handle
        const edge = 1 - Math.pow(Math.abs(v), 8);
        const y = mid(x) + dish + crown + border + (side === 0 ? 1 : -1) * T * 0.5 * edge;
        pos.push(x * MM, y * MM, z * MM);
      }
    }
  const row = NV + 1, sideN = (NU + 1) * row;
  for (let side = 0; side < 2; side++)
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const a = side * sideN + i * row + j, b = a + 1, c = a + row, d = c + 1;
        if (side === 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox!.min.y, 0);
  return g;
}
const smoothRamp = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
