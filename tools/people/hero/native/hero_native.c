// Small native helpers for the hero bake: UV rasteriser, a BVH ray caster (occlusion, thickness), and a
// position-based cloth step. Built on demand by native.py (cc -O3 -fopenmp -shared).
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <float.h>

// ---------------------------------------------------------------------------------- UV raster
// uv: nv x 2 (0..1, v down), tris: nt x 3, texture rw x rh. Writes per texel: face index (-1 empty) and barycentrics (b0, b1).
void raster_uv(const double *uv, const int *tris, int nt, int rw, int rh, int *face, float *bary) {
  for (int i = 0; i < rw * rh; i++) face[i] = -1;
  for (int t = 0; t < nt; t++) {
    const double *a = uv + 2 * tris[3 * t], *b = uv + 2 * tris[3 * t + 1], *c = uv + 2 * tris[3 * t + 2];
    double ax = a[0] * rw, ay = a[1] * rh, bx = b[0] * rw, by = b[1] * rh, cx = c[0] * rw, cy = c[1] * rh;
    double area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (fabs(area) < 1e-12) continue;
    int x0 = (int)floor(fmin(ax, fmin(bx, cx)) - 1), x1 = (int)ceil(fmax(ax, fmax(bx, cx)) + 1);
    int y0 = (int)floor(fmin(ay, fmin(by, cy)) - 1), y1 = (int)ceil(fmax(ay, fmax(by, cy)) + 1);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > rw - 1) x1 = rw - 1; if (y1 > rh - 1) y1 = rh - 1;
    for (int y = y0; y <= y1; y++)
      for (int x = x0; x <= x1; x++) {
        double px = x + 0.5, py = y + 0.5;
        double w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        double w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        double w2 = 1 - w0 - w1;
        const double e = -1e-4;
        if (w0 < e || w1 < e || w2 < e) continue;
        int i = y * rw + x;
        face[i] = t; bary[2 * i] = (float)w0; bary[2 * i + 1] = (float)w1;
      }
  }
}

// ---------------------------------------------------------------------------------- BVH
typedef struct { float lo[3], hi[3]; int left, right, start, count; } Node;
typedef struct { Node *nodes; int nn; int *order; const float *v; const int *tris; int nt; } Bvh;

static void tri_bounds(const Bvh *b, int t, float *lo, float *hi) {
  for (int k = 0; k < 3; k++) { lo[k] = FLT_MAX; hi[k] = -FLT_MAX; }
  for (int c = 0; c < 3; c++) {
    const float *p = b->v + 3 * b->tris[3 * t + c];
    for (int k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  }
}
static float *g_cent; static int g_axis;
static int cmp_axis(const void *a, const void *b) {
  float x = g_cent[3 * (*(const int *)a) + g_axis], y = g_cent[3 * (*(const int *)b) + g_axis];
  return x < y ? -1 : x > y;
}
static int build_node(Bvh *b, int start, int count) {
  int id = b->nn++;
  Node *n = &b->nodes[id];
  for (int k = 0; k < 3; k++) { n->lo[k] = FLT_MAX; n->hi[k] = -FLT_MAX; }
  for (int i = start; i < start + count; i++) {
    float lo[3], hi[3]; tri_bounds(b, b->order[i], lo, hi);
    for (int k = 0; k < 3; k++) { if (lo[k] < n->lo[k]) n->lo[k] = lo[k]; if (hi[k] > n->hi[k]) n->hi[k] = hi[k]; }
  }
  n->start = start; n->count = count; n->left = n->right = -1;
  if (count <= 4) return id;
  int ax = 0; float ext = n->hi[0] - n->lo[0];
  for (int k = 1; k < 3; k++) if (n->hi[k] - n->lo[k] > ext) { ext = n->hi[k] - n->lo[k]; ax = k; }
  g_axis = ax;
  qsort(b->order + start, count, sizeof(int), cmp_axis);
  int half = count / 2;
  int l = build_node(b, start, half);
  int r = build_node(b, start + half, count - half);
  b->nodes[id].left = l; b->nodes[id].right = r; b->nodes[id].count = 0;
  return id;
}
static Bvh *bvh_build(const float *v, const int *tris, int nt) {
  Bvh *b = (Bvh *)malloc(sizeof(Bvh));
  b->v = v; b->tris = tris; b->nt = nt; b->nn = 0;
  b->nodes = (Node *)malloc(sizeof(Node) * (2 * nt + 2));
  b->order = (int *)malloc(sizeof(int) * nt);
  g_cent = (float *)malloc(sizeof(float) * 3 * nt);
  for (int t = 0; t < nt; t++) {
    b->order[t] = t;
    for (int k = 0; k < 3; k++) g_cent[3 * t + k] = (v[3 * tris[3 * t] + k] + v[3 * tris[3 * t + 1] + k] + v[3 * tris[3 * t + 2] + k]) / 3;
  }
  build_node(b, 0, nt);
  free(g_cent);
  return b;
}
static void bvh_free(Bvh *b) { free(b->nodes); free(b->order); free(b); }
static int box_hit(const Node *n, const float *o, const float *inv, float tmax) {
  float t0 = 0, t1 = tmax;
  for (int k = 0; k < 3; k++) {
    float a = (n->lo[k] - o[k]) * inv[k], c = (n->hi[k] - o[k]) * inv[k];
    if (a > c) { float s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c;
    if (t0 > t1) return 0;
  }
  return 1;
}
// nearest hit distance along the ray, or tmax if none
static float bvh_ray(const Bvh *b, const float *o, const float *d, float tmax) {
  float inv[3]; for (int k = 0; k < 3; k++) inv[k] = 1.0f / (fabsf(d[k]) > 1e-12f ? d[k] : 1e-12f);
  int stack[64], sp = 0; stack[sp++] = 0; float best = tmax;
  while (sp) {
    const Node *n = &b->nodes[stack[--sp]];
    if (!box_hit(n, o, inv, best)) continue;
    if (n->left >= 0) { stack[sp++] = n->left; stack[sp++] = n->right; continue; }
    for (int i = n->start; i < n->start + n->count; i++) {
      int t = b->order[i];
      const float *p0 = b->v + 3 * b->tris[3 * t], *p1 = b->v + 3 * b->tris[3 * t + 1], *p2 = b->v + 3 * b->tris[3 * t + 2];
      float e1[3], e2[3], h[3], s[3], q[3];
      for (int k = 0; k < 3; k++) { e1[k] = p1[k] - p0[k]; e2[k] = p2[k] - p0[k]; }
      h[0] = d[1] * e2[2] - d[2] * e2[1]; h[1] = d[2] * e2[0] - d[0] * e2[2]; h[2] = d[0] * e2[1] - d[1] * e2[0];
      float a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (fabsf(a) < 1e-14f) continue;
      float f = 1.0f / a;
      for (int k = 0; k < 3; k++) s[k] = o[k] - p0[k];
      float u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
      if (u < 0 || u > 1) continue;
      q[0] = s[1] * e1[2] - s[2] * e1[1]; q[1] = s[2] * e1[0] - s[0] * e1[2]; q[2] = s[0] * e1[1] - s[1] * e1[0];
      float w = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
      if (w < 0 || u + w > 1) continue;
      float tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
      if (tt > 1e-6f && tt < best) best = tt;
    }
  }
  return best;
}
static unsigned int rng(unsigned int *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return *s; }
static float rnd(unsigned int *s) { return (rng(s) & 0xFFFFFF) / 16777216.0f; }

// Occlusion at np points: cosine-weighted rays, distance-attenuated. out_ao: 1 open .. 0 closed.
// out_bent (np x 3, may be NULL): mean unoccluded direction. thickness (may be NULL): distance to the far side along -n.
void occlusion(const float *v, int nv, const int *tris, int nt, const float *p, const float *n, int np, int rays, float maxd, float bias,
               float *out_ao, float *out_bent, float *out_thick, float thick_max) {
  (void)nv;
  Bvh *b = bvh_build(v, tris, nt);
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < np; i++) {
    const float *nn = n + 3 * i;
    float o[3] = {p[3 * i] + nn[0] * bias, p[3 * i + 1] + nn[1] * bias, p[3 * i + 2] + nn[2] * bias};
    float t1[3], t2[3];
    if (fabsf(nn[0]) < 0.9f) { t1[0] = 0; t1[1] = -nn[2]; t1[2] = nn[1]; } else { t1[0] = -nn[2]; t1[1] = 0; t1[2] = nn[0]; }
    float l = sqrtf(t1[0] * t1[0] + t1[1] * t1[1] + t1[2] * t1[2]); for (int k = 0; k < 3; k++) t1[k] /= l;
    t2[0] = nn[1] * t1[2] - nn[2] * t1[1]; t2[1] = nn[2] * t1[0] - nn[0] * t1[2]; t2[2] = nn[0] * t1[1] - nn[1] * t1[0];
    unsigned int seed = 2463534242u ^ (unsigned int)(i * 2654435761u); if (!seed) seed = 1;
    float acc = 0, bent[3] = {0, 0, 0};
    for (int r = 0; r < rays; r++) {
      float u1 = (r + rnd(&seed)) / rays, u2 = rnd(&seed);
      float rr = sqrtf(u1), ph = 6.2831853f * u2;
      float x = rr * cosf(ph), y = rr * sinf(ph), z = sqrtf(fmaxf(0, 1 - u1));
      float d[3]; for (int k = 0; k < 3; k++) d[k] = t1[k] * x + t2[k] * y + nn[k] * z;
      float t = bvh_ray(b, o, d, maxd);
      float vis = t >= maxd ? 1.0f : (t / maxd) * (t / maxd);
      acc += vis; for (int k = 0; k < 3; k++) bent[k] += d[k] * vis;
    }
    out_ao[i] = acc / rays;
    if (out_bent) { float bl = sqrtf(bent[0] * bent[0] + bent[1] * bent[1] + bent[2] * bent[2]); for (int k = 0; k < 3; k++) out_bent[3 * i + k] = bl > 1e-6f ? bent[k] / bl : nn[k]; }
    if (out_thick) {
      // mean distance through the solid over a cone around -n (softens the result on thin shells like the ear)
      float tacc = 0; int tn = 12;
      float oi[3] = {p[3 * i] - nn[0] * bias, p[3 * i + 1] - nn[1] * bias, p[3 * i + 2] - nn[2] * bias};
      for (int r = 0; r < tn; r++) {
        float u1 = 0.35f * (r + rnd(&seed)) / tn, u2 = rnd(&seed);
        float rr = sqrtf(u1), ph = 6.2831853f * u2;
        float x = rr * cosf(ph), y = rr * sinf(ph), z = sqrtf(fmaxf(0, 1 - u1));
        float d[3]; for (int k = 0; k < 3; k++) d[k] = -(t1[k] * x + t2[k] * y + nn[k] * z);
        tacc += bvh_ray(b, oi, d, thick_max);
      }
      out_thick[i] = tacc / tn;
    }
  }
  bvh_free(b);
}

// Rays from origins along directions: nearest hit distance (maxd if none).
void raycast(const float *v, int nv, const int *tris, int nt, const float *o, const float *d, int n, float maxd, float *out) {
  (void)nv;
  Bvh *b = bvh_build(v, tris, nt);
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < n; i++) out[i] = bvh_ray(b, o + 3 * i, d + 3 * i, maxd);
  bvh_free(b);
}
