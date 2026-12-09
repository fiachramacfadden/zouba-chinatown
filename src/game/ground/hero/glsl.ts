// Hero ground: GLSL shared by the street-surface materials.
//
// - hash / value noise / fbm (world-anchored, no textures)
// - hex tiling (after Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 2022): a detail texture is
//   sampled in three hexagonal cells, each with its own random rotation and offset, blended with
//   weights sharpened by the texture's own height so stones and grains do not ghost. No repeat shows
//   at any distance, and the blend keeps the texture's contrast.
// - herringbone paver lattice (unit id, position in the unit, distance to its edge)

export const HG_COMMON = /* glsl */ `
float hgH1(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec2 hgH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hgN(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hgH1(i), hgH1(i + vec2(1, 0)), u.x), mix(hgH1(i + vec2(0, 1)), hgH1(i + vec2(1, 1)), u.x), u.y); }
float hgF(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * hgN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
float hgF2(vec2 p) { return (hgN(p) * 0.65 + hgN(p * 2.03 + 3.1) * 0.35); }

// ---- hex tiling: cells of a triangular grid, weights from barycentrics
struct HexCells { vec2 uv1, uv2, uv3; mat2 r1, r2, r3; vec3 w; };
// each cell also gets its own scale (0.82 to 1.22): the grain size wanders from place to place
mat2 hgRot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
HexCells hexCells(vec2 uv) {
  const mat2 SK = mat2(1.0, 0.0, -0.57735027, 1.15470054); // to the skewed (triangle) lattice
  vec2 sk = SK * (uv * 3.4641016); // cell size ~ 0.5 of the texture tile
  vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
  vec2 v1, v2, v3; vec3 w;
  if (t.z > 0.0) { v1 = b; v2 = b + vec2(0, 1); v3 = b + vec2(1, 0); w = vec3(t.z, t.y, t.x); }
  else { v1 = b + vec2(1, 1); v2 = b + vec2(1, 0); v3 = b + vec2(0, 1); w = vec3(-t.z, 1.0 - t.y, 1.0 - t.x); }
  HexCells h;
  h.r1 = hgRot(hgH1(v1) * 6.2831853) * (0.82 + 0.4 * hgH1(v1 * 3.3 + 1.7));
  h.r2 = hgRot(hgH1(v2) * 6.2831853) * (0.82 + 0.4 * hgH1(v2 * 3.3 + 1.7));
  h.r3 = hgRot(hgH1(v3) * 6.2831853) * (0.82 + 0.4 * hgH1(v3 * 3.3 + 1.7));
  h.uv1 = h.r1 * uv + hgH2(v1 * 1.7); h.uv2 = h.r2 * uv + hgH2(v2 * 1.7); h.uv3 = h.r3 * uv + hgH2(v3 * 1.7);
  h.w = w;
  return h;
}
/** sharpen the barycentric weights by a per-cell height (stones win over mortar) and normalise */
vec3 hexWeights(vec3 w, vec3 h, float sharp) {
  vec3 x = w * w * w * (1.0 + h * sharp);
  x = pow(x, vec3(0.7));
  return x / (x.x + x.y + x.z);
}
/** sample a texture through the cells with explicit gradients (no seams in the mip choice) */
vec4 hexSample(sampler2D t, HexCells h, vec3 w, vec2 duvx, vec2 duvy) {
  return textureGrad(t, h.uv1, h.r1 * duvx, h.r1 * duvy) * w.x + textureGrad(t, h.uv2, h.r2 * duvx, h.r2 * duvy) * w.y + textureGrad(t, h.uv3, h.r3 * duvx, h.r3 * duvy) * w.z;
}
/** a tangent-space XY normal through the cells: rotated back to the texture's base axes */
vec2 hexNormalXY(sampler2D t, HexCells h, vec3 w, vec2 duvx, vec2 duvy, out vec4 rest) {
  vec4 a = textureGrad(t, h.uv1, h.r1 * duvx, h.r1 * duvy), b = textureGrad(t, h.uv2, h.r2 * duvx, h.r2 * duvy), c = textureGrad(t, h.uv3, h.r3 * duvx, h.r3 * duvy);
  rest = a * w.x + b * w.y + c * w.z;
  // back to the base axes (rotation only: the scale is divided out again)
  vec2 na = (a.xy * 2.0 - 1.0) * h.r1 / length(h.r1[0]), nb = (b.xy * 2.0 - 1.0) * h.r2 / length(h.r2[0]), nc = (c.xy * 2.0 - 1.0) * h.r3 / length(h.r3[0]);
  return na * w.x + nb * w.y + nc * w.z;
}

// ---- herringbone (90 deg, units 2w x w), in units of w: strands of one horizontal and one vertical unit
// stepping along (1,1); strands repeat along (2,-2). Returns: xy position inside the unit (0..2, 0..1,
// long axis first), z = 1 for a vertical unit, w = a hash of the unit.
vec4 herringbone(vec2 p, out vec2 id) {
  // lattice coordinates: p = i*(1,1) + j*(2,-2) + f
  float j0 = floor((p.x - p.y) * 0.25);
  float i0 = floor(p.y + 2.0 * j0);
  vec4 res = vec4(0.0, 0.0, 0.0, -1.0);
  id = vec2(0.0);
  for (int dj = -1; dj <= 1; dj++)
    for (int di = -2; di <= 2; di++) {
      float j = j0 + float(dj), i = i0 + float(di);
      vec2 o = vec2(i + 2.0 * j, i - 2.0 * j);
      vec2 q = p - o;
      // horizontal unit [0,2]x[0,1]
      if (q.x >= 0.0 && q.x < 2.0 && q.y >= 0.0 && q.y < 1.0) { id = vec2(i, j) * 2.0; res = vec4(q, 0.0, 1.0); }
      // vertical unit [0,1]x[1,3]
      if (q.x >= 0.0 && q.x < 1.0 && q.y >= 1.0 && q.y < 3.0) { id = vec2(i, j) * 2.0 + vec2(1.0, 0.0); res = vec4(q.y - 1.0, 1.0 - q.x, 1.0, 1.0); }
    }
  return res;
}
`;

/** World-space bump from a height (metres) evaluated at this fragment: normal perturbation by screen derivatives. */
export const HG_BUMP = /* glsl */ `
vec3 hgBump(vec3 surf_pos, vec3 surf_norm, float h, float fd) {
  vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos);
  vec3 R1 = cross(vSigmaY, surf_norm), R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * fd;
  vec3 vGrad = sign(fDet) * (dFdx(h) * R1 + dFdy(h) * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;
