// Bakes a map's light volume: for every cell of air, how open it is close by (corner and contact shading) and how much daylight
// reaches it (through windows, with bounces). Input: world triangles (float32 x9 each) from tools/lightmap_export.js.
// gcc -O3 -march=native -ffast-math -pthread lightmap_bake.c -o bake -lm
// bake in.tri out.raw x0 y0 z0 nx ny nz cell dirs [reach: how far away a surface still shades its neighbour, 1.2 m] [height of the lowest floor]
// Output: nx*ny*nz pairs of bytes (openness, daylight), x fastest, then y, then z.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
typedef struct { float v0[3], e1[3], e2[3]; } Tri;
typedef struct { float lo[3], hi[3]; int a, n; } Node;
static Tri *T; static float *C; static int *I, NT, NN; static Node *N;
#define THREADS 2
static float REACH = 1.2f;
// a tower's empty middle can be left out: above world height SPLIT the volume carries on GAPM metres higher (env BL_GAP="split metres")
static float SPLIT = 1e9f, GAPM = 0;
static float up(float y) { return y > SPLIT ? y + GAPM : y; }
static float down(float y) { return y > SPLIT + GAPM ? y - GAPM : fminf(y, SPLIT - 1e-3f); }
#define FAR 60.f
#define ALBEDO 0.55f
static void grow(Node *n, int t) {
  for (int k = 0; k < 3; k++) {
    float a = T[t].v0[k], b = a + T[t].e1[k], c = a + T[t].e2[k];
    float l = fminf(a, fminf(b, c)), h = fmaxf(a, fmaxf(b, c));
    if (l < n->lo[k]) n->lo[k] = l;
    if (h > n->hi[k]) n->hi[k] = h;
  }
}
static int cax;
static int cmp(const void *a, const void *b) { float d = C[*(int *)a * 3 + cax] - C[*(int *)b * 3 + cax]; return d < 0 ? -1 : d > 0; }
static float area(const float *lo, const float *hi) { float x = hi[0] - lo[0], y = hi[1] - lo[1], z = hi[2] - lo[2]; return x < 0 ? 0 : x * y + y * z + z * x; }
static int build(int a, int n) {
  int id = NN++;
  Node *q = &N[id];
  for (int k = 0; k < 3; k++) { q->lo[k] = 1e9; q->hi[k] = -1e9; }
  for (int i = a; i < a + n; i++) grow(q, I[i]);
  if (n <= 4) { q->a = a; q->n = n; return id; }
  float cl[3] = {1e9, 1e9, 1e9}, ch[3] = {-1e9, -1e9, -1e9};
  for (int i = a; i < a + n; i++) for (int k = 0; k < 3; k++) { float c = C[I[i] * 3 + k]; cl[k] = fminf(cl[k], c); ch[k] = fmaxf(ch[k], c); }
  enum { B = 16 };
  float best = 1e30, bs = 0; int bax = -1;
  for (int k = 0; k < 3; k++) {
    if (ch[k] - cl[k] < 1e-5) continue;
    Node b[B]; int cnt[B] = {0};
    for (int i = 0; i < B; i++) for (int j = 0; j < 3; j++) { b[i].lo[j] = 1e9; b[i].hi[j] = -1e9; }
    float s = B / (ch[k] - cl[k]);
    for (int i = a; i < a + n; i++) { int w = (int)((C[I[i] * 3 + k] - cl[k]) * s); if (w > B - 1) w = B - 1; cnt[w]++; grow(&b[w], I[i]); }
    for (int m = 1; m < B; m++) {
      float l0[3] = {1e9, 1e9, 1e9}, h0[3] = {-1e9, -1e9, -1e9}, l1[3] = {1e9, 1e9, 1e9}, h1[3] = {-1e9, -1e9, -1e9}; int c0 = 0, c1 = 0;
      for (int i = 0; i < B; i++) { float *l = i < m ? l0 : l1, *h = i < m ? h0 : h1; if (i < m) c0 += cnt[i]; else c1 += cnt[i]; for (int j = 0; j < 3; j++) { l[j] = fminf(l[j], b[i].lo[j]); h[j] = fmaxf(h[j], b[i].hi[j]); } }
      if (!c0 || !c1) continue;
      float cost = area(l0, h0) * c0 + area(l1, h1) * c1;
      if (cost < best) { best = cost; bax = k; bs = cl[k] + m / s; }
    }
  }
  int m = a;
  if (bax >= 0) for (int i = a; i < a + n; i++) if (C[I[i] * 3 + bax] < bs) { int t = I[i]; I[i] = I[m]; I[m++] = t; }
  if (m == a || m == a + n) { cax = 0; for (int k = 1; k < 3; k++) if (ch[k] - cl[k] > ch[cax] - cl[cax]) cax = k; qsort(I + a, n, sizeof(int), cmp); m = a + n / 2; }
  build(a, m - a);
  int r = build(m, a + n - m);
  N[id].a = r; N[id].n = 0;
  return id;
}
static float hit(const float *o, const float *d, float far) {
  float inv[3] = {1 / d[0], 1 / d[1], 1 / d[2]}, best = far; int st[96], sp = 0; st[sp++] = 0;
  while (sp) {
    int id = st[--sp]; Node *q = &N[id]; float t0 = 0, t1 = best;
    for (int k = 0; k < 3; k++) { float a = (q->lo[k] - o[k]) * inv[k], b = (q->hi[k] - o[k]) * inv[k]; t0 = fmaxf(t0, fminf(a, b)); t1 = fminf(t1, fmaxf(a, b)); }
    if (t0 > t1) continue;
    if (q->n) {
      for (int i = q->a; i < q->a + q->n; i++) {
        Tri *t = &T[I[i]];
        float p[3] = {d[1] * t->e2[2] - d[2] * t->e2[1], d[2] * t->e2[0] - d[0] * t->e2[2], d[0] * t->e2[1] - d[1] * t->e2[0]};
        float det = t->e1[0] * p[0] + t->e1[1] * p[1] + t->e1[2] * p[2]; if (fabsf(det) < 1e-12f) continue;
        float f = 1 / det, s[3] = {o[0] - t->v0[0], o[1] - t->v0[1], o[2] - t->v0[2]}, u = f * (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]); if (u < 0 || u > 1) continue;
        float c[3] = {s[1] * t->e1[2] - s[2] * t->e1[1], s[2] * t->e1[0] - s[0] * t->e1[2], s[0] * t->e1[1] - s[1] * t->e1[0]}, v = f * (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]); if (v < 0 || u + v > 1) continue;
        float w = f * (t->e2[0] * c[0] + t->e2[1] * c[1] + t->e2[2] * c[2]); if (w > 1e-4f && w < best) best = w;
      }
    } else { st[sp++] = q->a; st[sp++] = id + 1; }
  }
  return best;
}
typedef struct { float o[3], c; int n[3]; float *sky; float *open; } Vol;
static float *D; static int ND;
static float samp(const Vol *v, const float *p) {
  int i[3];
  for (int k = 0; k < 3; k++) { i[k] = (int)floorf(((k == 1 ? down(p[k]) : p[k]) - v->o[k]) / v->c); if (i[k] < 0) i[k] = 0; if (i[k] >= v->n[k]) i[k] = v->n[k] - 1; }
  return v->sky[(i[2] * v->n[1] + i[1]) * v->n[0] + i[0]];
}
static int inside(const Vol *v, const float *q) { if (q[1] > SPLIT && q[1] < SPLIT + GAPM) return 0; float p[3] = {q[0], down(q[1]), q[2]}; for (int k = 0; k < 3; k++) if (p[k] < v->o[k] || p[k] > v->o[k] + v->c * v->n[k]) return 0; return 1; }
typedef struct { Vol *out; const Vol *prev; int id; } Job;
static int nextz; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
static void *work(void *arg) {
  Job *j = arg; Vol *v = j->out;
  for (;;) {
    pthread_mutex_lock(&mu); int z = nextz++; pthread_mutex_unlock(&mu); if (z >= v->n[2]) return 0;
    for (int y = 0; y < v->n[1]; y++) for (int x = 0; x < v->n[0]; x++) {
      float p[3] = {v->o[0] + (x + 0.5f) * v->c, up(v->o[1] + (y + 0.5f) * v->c), v->o[2] + (z + 0.5f) * v->c}; double op = 0, sk = 0;
      for (int i = 0; i < ND; i++) {
        const float *d = D + i * 3; float t = hit(p, d, FAR); op += t >= REACH ? 1 : t / REACH;
        if (t >= FAR) sk += d[1] > 0 ? 0.75 + 0.25 * d[1] : 0.3;
        else { float q[3] = {p[0] + d[0] * (t - 0.12f), p[1] + d[1] * (t - 0.12f), p[2] + d[2] * (t - 0.12f)}; sk += ALBEDO * (j->prev && inside(j->prev, q) ? samp(j->prev, q) : 0.55); }
      }
      int k = (z * v->n[1] + y) * v->n[0] + x; v->open[k] = op / ND; v->sky[k] = sk / ND;
    }
  }
}
static void pass(Vol *v, const Vol *prev) { pthread_t th[THREADS]; Job j = {v, prev, 0}; nextz = 0; for (int i = 0; i < THREADS; i++) pthread_create(&th[i], 0, work, &j); for (int i = 0; i < THREADS; i++) pthread_join(th[i], 0); }
static void dirs(int n) { ND = n; D = realloc(D, n * 12); for (int i = 0; i < n; i++) { float y = 1 - 2 * (i + 0.5f) / n, r = sqrtf(1 - y * y), a = i * 2.39996323f; D[i * 3] = r * cosf(a) + 1e-6f; D[i * 3 + 1] = y + 1e-6f; D[i * 3 + 2] = r * sinf(a) + 1e-6f; } }
static Vol mk(const float *o, float c, int a, int b, int d) { Vol v = {{o[0], o[1], o[2]}, c, {a, b, d}, 0, 0}; size_t s = (size_t)a * b * d * 4; v.sky = calloc(1, s); v.open = calloc(1, s); return v; }
int main(int ac, char **av) {
  if (ac > 11) REACH = atof(av[11]);
  if (getenv("BL_GAP")) sscanf(getenv("BL_GAP"), "%f %f", &SPLIT, &GAPM);
  FILE *f = fopen(av[1], "rb"); fseek(f, 0, SEEK_END); long L = ftell(f); rewind(f); NT = L / 36; float *q = malloc(L); if (fread(q, 1, L, f) != (size_t)L) return 1; fclose(f);
  T = malloc(NT * sizeof(Tri)); C = malloc(NT * 12); I = malloc(NT * 4); N = malloc(NT * 2 * sizeof(Node));
  for (int i = 0; i < NT; i++) { float *p = q + i * 9; for (int k = 0; k < 3; k++) { T[i].v0[k] = p[k]; T[i].e1[k] = p[3 + k] - p[k]; T[i].e2[k] = p[6 + k] - p[k]; C[i * 3 + k] = (p[k] + p[3 + k] + p[6 + k]) / 3; } I[i] = i; }
  build(0, NT); fprintf(stderr, "%d triangles, %d nodes\n", NT, NN);
  float o[3] = {atof(av[3]), atof(av[4]), atof(av[5])}, c = atof(av[9]); int nx = atoi(av[6]), ny = atoi(av[7]), nz = atoi(av[8]);
  Vol a = mk(o, c * 2, nx / 2 + 1, ny / 2 + 1, nz / 2 + 1), b = mk(o, c * 2, nx / 2 + 1, ny / 2 + 1, nz / 2 + 1), v = mk(o, c, nx, ny, nz);
  dirs(64); pass(&a, 0); for (size_t i = 0; i < (size_t)a.n[0] * a.n[1] * a.n[2]; i++) a.sky[i] *= 0.8f;
  for (int i = 0; i < 3; i++) { pass(&b, &a); Vol t = a; a = b; b = t; fprintf(stderr, "bounce %d\n", i + 1); }
  dirs(atoi(av[10])); pass(&v, &a);
  // cells under the lowest floor see nothing but empty space: they take the light of the first cell above it, or walls glow at the foot
  if (ac > 12) {
    int first = (int)ceilf((atof(av[12]) - o[1]) / c - 0.5f + 1e-4f);
    for (int z = 0; z < nz; z++) for (int y = 0; y < first && y < ny; y++) for (int x = 0; x < nx; x++) { size_t to = (size_t)(z * ny + y) * nx + x, from = (size_t)(z * ny + first) * nx + x; v.sky[to] = v.sky[from]; v.open[to] = v.open[from]; }
  }
  // a top floor's thin ceiling: the open air just above it leaks into the tops of the walls, so the two cells over it take the
  // light of the last cell under it (env BL_CEIL="height x0 x1 z0 z1", the building's outline)
  if (getenv("BL_CEIL")) {
    float h, a0, a1, b0, b1;
    if (sscanf(getenv("BL_CEIL"), "%f %f %f %f %f", &h, &a0, &a1, &b0, &b1) == 5) {
      int last = (int)floorf((h - o[1]) / c - 0.5f - 1e-3f);
      for (int z = 0; z < nz; z++) for (int x = 0; x < nx; x++) {
        float X = o[0] + (x + 0.5f) * c, Z = o[2] + (z + 0.5f) * c;
        if (X < a0 || X > a1 || Z < b0 || Z > b1) continue;
        for (int y = last + 1; y <= last + 2 && y < ny; y++) { size_t to = (size_t)(z * ny + y) * nx + x, from = (size_t)(z * ny + last) * nx + x; v.sky[to] = v.sky[from]; v.open[to] = v.open[from]; }
      }
    }
  }
  // an open stair: cells that fall inside its thin treads are black and leave smoky blotches on the wall beside it, so nothing
  // in this box (x0 x1 y0 y1 z0 z1) goes darker than half open
  if (ac > 18) {
    float bx[6];
    for (int i = 0; i < 6; i++) bx[i] = atof(av[13 + i]);
    for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
      float p[3] = {o[0] + (x + 0.5f) * c, up(o[1] + (y + 0.5f) * c), o[2] + (z + 0.5f) * c}; size_t k = (size_t)(z * ny + y) * nx + x;
      if (p[0] > bx[0] && p[0] < bx[1] && p[1] > bx[2] && p[1] < bx[3] && p[2] > bx[4] && p[2] < bx[5]) v.open[k] = fmaxf(v.open[k], 0.5f);
    }
  }
  f = fopen(av[2], "wb"); for (size_t i = 0; i < (size_t)nx * ny * nz; i++) { float s = sqrtf(fminf(1, v.sky[i])); unsigned char w[2] = {(unsigned char)(fminf(1, v.open[i]) * 255 + 0.5f), (unsigned char)(s * 255 + 0.5f)}; fwrite(w, 1, 2, f); } fclose(f);
  return 0;
}
