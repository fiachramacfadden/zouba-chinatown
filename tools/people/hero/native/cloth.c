// Position-based cloth for the hero's garments: distance constraints with compliance (stretch, shear, bend),
// gravity, and collision against a signed-distance grid of the body. Built on demand by native_cloth.py.
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct { const float *d; int nx, ny, nz; float ox, oy, oz, h; } Sdf;

static float sdf_at(const Sdf *s, float x, float y, float z) {
  float fx = (x - s->ox) / s->h, fy = (y - s->oy) / s->h, fz = (z - s->oz) / s->h;
  if (fx < 0 || fy < 0 || fz < 0 || fx >= s->nx - 1 || fy >= s->ny - 1 || fz >= s->nz - 1) return 1e3f;
  int ix = (int)fx, iy = (int)fy, iz = (int)fz;
  float tx = fx - ix, ty = fy - iy, tz = fz - iz;
  const float *d = s->d;
  long nxy = (long)s->nx * s->ny;
#define V(i, j, k) d[(long)(iz + (k)) * nxy + (long)(iy + (j)) * s->nx + (ix + (i))]
  float c00 = V(0, 0, 0) * (1 - tx) + V(1, 0, 0) * tx, c10 = V(0, 1, 0) * (1 - tx) + V(1, 1, 0) * tx;
  float c01 = V(0, 0, 1) * (1 - tx) + V(1, 0, 1) * tx, c11 = V(0, 1, 1) * (1 - tx) + V(1, 1, 1) * tx;
#undef V
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
}

// x: n x 3 positions (in/out). invm: n inverse masses (0 = pinned). cons: m x 2 vertex pairs with rest length and
// compliance (0 = rigid). thick: per-vertex distance to keep from the body. Returns the mean speed at the end (m/s).
float cloth_sim(float *x, const float *invm, const float *thick, int n, const int *cons, const float *rest, const float *compl_, int m,
                const float *sdf, int nx, int ny, int nz, float ox, float oy, float oz, float h,
                int frames, int substeps, float dt, float gravity, float damping, float friction, float floor_y) {
  Sdf s = {sdf, nx, ny, nz, ox, oy, oz, h};
  float *v = (float *)calloc(3 * n, sizeof(float));
  float *p = (float *)malloc(3 * n * sizeof(float));
  float sdt = dt / substeps;
  float damp = powf(damping, sdt);  // damping = fraction of velocity kept after one second
  float e = h * 0.5f;
  for (int f = 0; f < frames; f++) {
    for (int ss = 0; ss < substeps; ss++) {
      memcpy(p, x, 3 * n * sizeof(float));
      for (int i = 0; i < n; i++) {
        if (invm[i] == 0) continue;
        v[3 * i + 1] -= gravity * sdt;
        for (int k = 0; k < 3; k++) x[3 * i + k] += v[3 * i + k] * sdt;
      }
      for (int c = 0; c < m; c++) {
        int a = cons[2 * c], b = cons[2 * c + 1];
        float w = invm[a] + invm[b];
        if (w == 0) continue;
        float dx = x[3 * a] - x[3 * b], dy = x[3 * a + 1] - x[3 * b + 1], dz = x[3 * a + 2] - x[3 * b + 2];
        float len = sqrtf(dx * dx + dy * dy + dz * dz);
        if (len < 1e-9f) continue;
        float C = len - rest[c];
        float lam = -C / (w + compl_[c] / (sdt * sdt));
        float kx = lam * dx / len, ky = lam * dy / len, kz = lam * dz / len;
        x[3 * a] += kx * invm[a]; x[3 * a + 1] += ky * invm[a]; x[3 * a + 2] += kz * invm[a];
        x[3 * b] -= kx * invm[b]; x[3 * b + 1] -= ky * invm[b]; x[3 * b + 2] -= kz * invm[b];
      }
#pragma omp parallel for schedule(static)
      for (int i = 0; i < n; i++) {
        if (invm[i] == 0) continue;
        float *q = x + 3 * i;
        float d = sdf_at(&s, q[0], q[1], q[2]);
        if (d < thick[i]) {
          float gx = sdf_at(&s, q[0] + e, q[1], q[2]) - sdf_at(&s, q[0] - e, q[1], q[2]);
          float gy = sdf_at(&s, q[0], q[1] + e, q[2]) - sdf_at(&s, q[0], q[1] - e, q[2]);
          float gz = sdf_at(&s, q[0], q[1], q[2] + e) - sdf_at(&s, q[0], q[1], q[2] - e);
          float gl = sqrtf(gx * gx + gy * gy + gz * gz);
          if (gl > 1e-9f) {
            gx /= gl; gy /= gl; gz /= gl;
            float push = thick[i] - d;
            if (push > 0.004f) push = 0.004f;  // never jump: deep points walk out over a few steps
            q[0] += gx * push; q[1] += gy * push; q[2] += gz * push;
            // friction: lose part of the sideways move made this step
            float mx = q[0] - p[3 * i], my = q[1] - p[3 * i + 1], mz = q[2] - p[3 * i + 2];
            float mn = mx * gx + my * gy + mz * gz;
            q[0] -= (mx - mn * gx) * friction; q[1] -= (my - mn * gy) * friction; q[2] -= (mz - mn * gz) * friction;
          }
        }
        if (q[1] < floor_y) q[1] = floor_y;
      }
      for (int i = 0; i < 3 * n; i++) v[i] = (x[i] - p[i]) / sdt * damp;
    }
  }
  double acc = 0;
  for (int i = 0; i < n; i++) acc += sqrt(v[3 * i] * v[3 * i] + v[3 * i + 1] * v[3 * i + 1] + v[3 * i + 2] * v[3 * i + 2]);
  free(v); free(p);
  return (float)(acc / (n > 0 ? n : 1));
}
