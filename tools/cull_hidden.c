// Hidden layers of a dressed character: a triangle is hidden when a short ray out along its normal (from its centre, up to
// `dist`) hits a triangle of another piece (another connected shell) that is opaque there: the body under the clothes, the
// scalp under solid hair, the teeth behind the lips. Taking those out before simplifying keeps the simplified clothes from
// letting the body poke through. A uniform grid keeps it quick on a few hundred thousand triangles.
//   in:  int nt; float tri[nt][9]; int comp[nt]; unsigned char occl[nt]; float dist
//   out: unsigned char hidden[nt]
// gcc -O2 -o /tmp/cull tools/cull_hidden.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>

static int nt; static float *T; static int *C; static unsigned char *O;
static float mn[3], cs; static int gx, gy, gz; static int *head, *nxt, *items, nitems;

static int cell(float v, int a) { int i = (int)floorf((v - mn[a]) / cs); int g = a == 0 ? gx : a == 1 ? gy : gz; return i < 0 ? 0 : i >= g ? g - 1 : i; }

static int hit(const float *o, const float *d, float tmax, const float *t) {
  float e1[3], e2[3], p[3], q[3], s[3];
  for (int k = 0; k < 3; k++) { e1[k] = t[3 + k] - t[k]; e2[k] = t[6 + k] - t[k]; }
  p[0] = d[1] * e2[2] - d[2] * e2[1]; p[1] = d[2] * e2[0] - d[0] * e2[2]; p[2] = d[0] * e2[1] - d[1] * e2[0];
  float det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (fabsf(det) < 1e-12f) return 0;
  float inv = 1.0f / det;
  for (int k = 0; k < 3; k++) s[k] = o[k] - t[k];
  float u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv; if (u < 0 || u > 1) return 0;
  q[0] = s[1] * e1[2] - s[2] * e1[1]; q[1] = s[2] * e1[0] - s[0] * e1[2]; q[2] = s[0] * e1[1] - s[1] * e1[0];
  float v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv; if (v < 0 || u + v > 1) return 0;
  float tt = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
  return tt > 0 && tt < tmax;
}

int main(int argc, char **argv) {
  FILE *f = fopen(argv[1], "rb"); float dist;
  if (fread(&nt, 4, 1, f) != 1) return 1;
  T = malloc(sizeof(float) * 9 * nt); C = malloc(sizeof(int) * nt); O = malloc(nt);
  if (fread(T, 4, 9 * (size_t)nt, f) != 9 * (size_t)nt || fread(C, 4, nt, f) != (size_t)nt || fread(O, 1, nt, f) != (size_t)nt || fread(&dist, 4, 1, f) != 1) return 1;
  fclose(f);
  float mx[3]; for (int a = 0; a < 3; a++) { mn[a] = 1e30f; mx[a] = -1e30f; }
  for (int i = 0; i < nt * 3; i++) for (int a = 0; a < 3; a++) { float v = T[i * 3 + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
  cs = dist * 2; gx = (int)((mx[0] - mn[0]) / cs) + 1; gy = (int)((mx[1] - mn[1]) / cs) + 1; gz = (int)((mx[2] - mn[2]) / cs) + 1;
  long ncell = (long)gx * gy * gz; head = malloc(sizeof(int) * ncell); for (long i = 0; i < ncell; i++) head[i] = -1;
  int cap = nt * 4; items = malloc(sizeof(int) * cap); nxt = malloc(sizeof(int) * cap); nitems = 0;
  for (int i = 0; i < nt; i++) {
    if (!O[i]) continue;
    float *t = T + i * 9; int lo[3], hi[3];
    for (int a = 0; a < 3; a++) { float a0 = fminf(t[a], fminf(t[3 + a], t[6 + a])), a1 = fmaxf(t[a], fmaxf(t[3 + a], t[6 + a])); lo[a] = cell(a0, a); hi[a] = cell(a1, a); }
    for (int x = lo[0]; x <= hi[0]; x++) for (int y = lo[1]; y <= hi[1]; y++) for (int z = lo[2]; z <= hi[2]; z++) {
      if (nitems >= cap) { cap *= 2; items = realloc(items, sizeof(int) * cap); nxt = realloc(nxt, sizeof(int) * cap); }
      long c = ((long)x * gy + y) * gz + z; items[nitems] = i; nxt[nitems] = head[c]; head[c] = nitems++; }
  }
  unsigned char *hid = calloc(nt, 1); int nh = 0;
  for (int i = 0; i < nt; i++) {
    float *t = T + i * 9, o[3], d[3], e1[3], e2[3];
    for (int a = 0; a < 3; a++) { o[a] = (t[a] + t[3 + a] + t[6 + a]) / 3; e1[a] = t[3 + a] - t[a]; e2[a] = t[6 + a] - t[a]; }
    d[0] = e1[1] * e2[2] - e1[2] * e2[1]; d[1] = e1[2] * e2[0] - e1[0] * e2[2]; d[2] = e1[0] * e2[1] - e1[1] * e2[0];
    float L = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]); if (L < 1e-20f) continue;
    for (int a = 0; a < 3; a++) { d[a] /= L; o[a] += d[a] * dist * 0.02f; }
    int lo[3], hi[3];
    for (int a = 0; a < 3; a++) { float e = o[a] + d[a] * dist; lo[a] = cell(fminf(o[a], e), a); hi[a] = cell(fmaxf(o[a], e), a); }
    int found = 0;
    for (int x = lo[0]; x <= hi[0] && !found; x++) for (int y = lo[1]; y <= hi[1] && !found; y++) for (int z = lo[2]; z <= hi[2] && !found; z++) {
      long c = ((long)x * gy + y) * gz + z;
      for (int k = head[c]; k >= 0 && !found; k = nxt[k]) { int j = items[k]; if (C[j] == C[i]) continue; if (hit(o, d, dist, T + j * 9)) found = 1; }
    }
    if (found) { hid[i] = 1; nh++; }
  }
  f = fopen(argv[2], "wb"); fwrite(hid, 1, nt, f); fclose(f);
  fprintf(stderr, "hidden %d of %d\n", nh, nt);
  return 0;
}
