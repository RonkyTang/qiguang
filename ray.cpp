#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <random>
#include <string>
#include <thread>
#include <vector>
using namespace std;
const float PI = 3.14159265359f, inf = 1e6f;
struct V {
  float x = 0, y = 0, z = 0;
  V() {}
  V(float a) : x(a), y(a), z(a) {}
  V(float a, float b, float c) : x(a), y(b), z(c) {}
  float& operator[](int i) { return (&x)[i]; }
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
  V operator*(float s) const { return {x * s, y * s, z * s}; }
  V operator/(V b) const { return {x / b.x, y / b.y, z / b.z}; }
  V operator/(float s) const { return *this * (1 / s); }
  V operator-() const { return {-x, -y, -z}; }
  V& operator+=(V b) { return *this = *this + b; }
};
float dot(V a, V b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
V cross(V a, V b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
float len(V v) {
  return sqrtf(dot(v, v));
}
V unit(V v) {
  return v / len(v);
}
V mn(V a, V b) {
  return {min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)};
}
V mx(V a, V b) {
  return {max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)};
}
V ab(V a) {
  return {fabsf(a.x), fabsf(a.y), fabsf(a.z)};
}
float low(V a) {
  return min(a.x, min(a.y, a.z));
}
float high(V a) {
  return max(a.x, max(a.y, a.z));
}
struct Matrix {
  V i, j, k;
  V to(V p) const { return i * p.x + j * p.y + k * p.z; }
  V inv(V p) const { return {dot(i, p), dot(j, p), dot(k, p)}; }
};
Matrix rot(V a) {
  auto r = [](V p, V a) {
    float x = a.x, y = a.y, z = a.z;
    p = {p.x, p.y * cosf(x) - p.z * sinf(x), p.z * cosf(x) + p.y * sinf(x)};
    p = {p.x * cosf(y) + p.z * sinf(y), p.y, p.z * cosf(y) - p.x * sinf(y)};
    return V(p.x * cosf(z) - p.y * sinf(z), p.y * cosf(z) + p.x * sinf(z), p.z);
  };
  return {r({1, 0, 0}, a), r({0, 1, 0}, a), r({0, 0, 1}, a)};
}
thread_local unsigned seed = 13568;
float rnd() {
  seed ^= seed << 13;
  seed ^= seed >> 17;
  seed ^= seed << 5;
  return (seed >> 8) * (1.f / 16777216.f);
}
V sphere() {
  float z = rnd() * 2 - 1, r = sqrtf(max(0.f, 1 - z * z)), a = rnd() * 2 * PI;
  return {r * cosf(a), r * sinf(a), z};
}
struct AABB {
  V lo = inf, hi = -inf;
  void add(V a) {
    lo = mn(lo, a);
    hi = mx(hi, a);
  }
  float hit(V p, V inv) {
    V a = (lo - p) * inv, b = (hi - p) * inv;
    float t = high(mn(a, b)), f = low(mx(a, b));
    return (f > 0 && t <= f) ? t : inf;
  }
};
struct Mat {
  V c;
  int light = 0;
  float emit = 0;
  int tex = 0;
  Mat() : c(1) {}
  Mat(int hex, int l = 0, float e = 0, int t = 0) : light(l), emit(e), tex(t) {
    V a = V((hex >> 16) & 255, (hex >> 8) & 255, hex & 255) / 255;
    c = a * a;
  }
};
enum Group {
  Main,
  West,
  North,
  East,
  South,
  DivX,
  DivY,
  Lid,
  CoveW,
  CoveN,
  CoveE,
  CoveS,
  Fittings,
  Glass,
  Sliding,
  Arch,
  Groups
};
Group group = Main;
struct Obj {
  Group group;
  int kind;
  V p, s;
  Matrix m;
  Mat mat;
  float r;
  AABB a;
};
vector<Obj> objs;
// Re-use furniture assemblies in a room-local coordinate frame. Z stays metric.
V localScale(1), localShift(0);
void fit(float x = 0, float y = 0, float sx = 1, float sy = 1, float X = 0, float Y = 0) {
  localScale = {sx, sy, 1};
  localShift = {x - X * sx, y - Y * sy, 0};
}
void add(int kind, V p, V dim, Mat mat, float r = 0, V ang = {}) {
  p = p * localScale + localShift;
  if (kind == 2) {
    float k = (localScale.x + localScale.y) * .5f;
    dim.x *= k;
    dim.y *= k;
    if (ang.y != 0) dim.z *= len(rot(ang).k * localScale);
  } else
    dim = dim * localScale;
  Matrix m = rot(ang);
  V s = dim * .5f, delta = ab(m.i) * s.x + ab(m.j) * s.y + ab(m.k) * s.z;
  objs.push_back({group, kind, p, s, m, mat, min(r, low(s) * .99999f), {p - delta, p + delta}});
}
void box(V p, V d, Mat mat, float r = .008, V a = {}) {
  add(0, p, d, mat, r, a);
}
void ball(V p, V d, Mat mat, V a = {}) {
  add(1, p, d, mat, 0, a);
}
void cyl(V p, float rad, float h, Mat mat, V a = {}) {
  add(2, p, {rad * 2, rad * 2, h}, mat, 0, a);
}
void rod(V a, V b, float rad, Mat mat) {
  V v = b - a;
  cyl((a + b) * .5, rad, len(v), mat, {0, acosf(v.z / len(v)), atan2f(v.y, v.x)});
}
struct Node {
  AABB a;
  int l = -1, r = -1, from, n, axis;
};
vector<Node> bvh;
int build(int l, int r) {
  Node nd;
  nd.from = l;
  nd.n = r - l;
  AABB centers;
  for (int i = l; i < r; i++) {
    nd.a.add(objs[i].a.lo);
    nd.a.add(objs[i].a.hi);
    centers.add(objs[i].p);
  }
  int id = bvh.size();
  bvh.push_back(nd);
  if (nd.n > 4) {
    V w = centers.hi - centers.lo;
    int ax = (w.x > w.y && w.x > w.z) ? 0 : w.y > w.z ? 1 : 2;
    int mid = (l + r) / 2;
    nth_element(objs.begin() + l, objs.begin() + mid, objs.begin() + r,
                [=](Obj a, Obj b) { return a.p[ax] < b.p[ax]; });
    int left = build(l, mid), right = build(mid, r);
    bvh[id].l = left;
    bvh[id].r = right;
    bvh[id].axis = ax;
  }
  return id;
}
float intersect(const Obj& o, V pos, V dir, float lim) {
  V p = o.m.inv(pos - o.p), d = o.m.inv(dir), s = o.s;
  if (o.kind == 1) {
    p = p / s;
    d = d / s;
    float a = dot(d, d), b = dot(p, d) / a;
    V q = p - d * b;
    float h = 1 - dot(q, q);
    if (h < 0) return inf;
    float t = -b - sqrtf(h / a);
    return t > 0 ? t : inf;
  }
  if (o.kind == 2) {
    float a = d.x * d.x + d.y * d.y, b = p.x * d.x + p.y * d.y, c = p.x * p.x + p.y * p.y - s.x * s.x,
          h = b * b - a * c;
    if (h < 0) return inf;
    float t = (-b - sqrtf(h)) / a;
    if (t > 0 && fabsf(p.z + d.z * t) < s.z) return t;
    float k = (copysignf(s.z, p.z) - p.z) / d.z;
    if (k > 0 && fabsf(p.z) > s.z && a * k * k + 2 * b * k + c < 0) return k;
    return inf;
  }
  V v1 = (-s - p) / d, v2 = (s - p) / d;
  float near = high(mn(v1, v2)), far = low(mx(v1, v2));
  if (near > far || near <= 0 || near >= lim) return inf;
  if (o.r <= 0) return near;
  float t = near;
  for (int k = 0; k < 13; k++) {
    V q = mx(ab(p + d * t) - (s - V(o.r)), V(0));
    float dist = len(q) - o.r;
    if (dist < .00012) return t;
    t += dist;
    if (t > far || t >= lim) return inf;
  }
  return inf;
}
struct Hit {
  int id = -1;
  float t;
  V n, p;
};
Hit trace(V p, V d, float maxDist = inf, int occ = 0) {
  Hit h;
  h.t = maxDist;
  V inv = V(1) / d;
  int stack[64] = {0}, n = 1;
  while (n) {
    int i = stack[--n];
    auto& b = bvh[i];
    if (b.a.hit(p, inv) >= h.t) continue;
    if (b.l >= 0) {
      bool plus = d[b.axis] > 0;
      stack[n++] = plus ? b.r : b.l;
      stack[n++] = plus ? b.l : b.r;
    } else {
      for (int j = b.from; j < b.from + b.n; j++) {
        auto& o = objs[j];
        if (occ && (o.mat.emit > .15 || o.group == Glass || o.group == Sliding)) continue;
#ifdef MESH
        // Thin woven inlays are already colored. They must not cast sawtooth shadows
        // on the coarser weave underneath them.
        if (occ && o.s.z <= .0031f && o.p.z < 1.07f) continue;
#endif
        float t = intersect(o, p, d, h.t);
        if (t < h.t) {
          h.t = t;
          h.id = j;
          if (occ == 1) return h;
        }
      }
    }
  }
  if (h.id < 0 || occ) return h;
  auto& o = objs[h.id];
  h.p = p + d * h.t;
  V a = o.m.inv(h.p - o.p), q;
  if (o.kind == 1)
    q = a / (o.s * o.s);
  else if (o.kind == 2)
    q = fabsf(a.z) > o.s.z - .0001 ? V(0, 0, a.z) : V(a.x, a.y, 0);
  else {
    q = a - mx(-o.s + V(o.r), mn(o.s - V(o.r), a));
    if (dot(q, q) < 1e-12) {
      V w = ab(a) - o.s;
      q = w.x >= max(w.y, w.z) ? V(a.x, 0, 0) : w.y >= w.z ? V(0, a.y, 0) : V(0, 0, a.z);
    }
  }
  h.n = unit(o.m.to(q));
  return h;
}
struct Light {
  V p, c;
  float r;
  int l;
  bool local;
};
vector<Light> lights;
void light(V p, V c, float r, int l, bool local = false) {
  lights.push_back({p, c, r, l, local});
}
#include "scene.h"
struct Layers {
  V c[11];
};
int zone(V p) {
  if (p.y >= 8.1f) return p.x < 6.5f ? 4 : 9;
  if (p.x < 5) {
    if (p.y >= 6.25f) return p.x < 2.69f ? 3 : 5;
    if (p.y >= 5.1f) return p.x < 3.64f ? 3 : 9;
    return p.x < 1.85f ? 3 : 2;
  }
  return p.y < 1.7f ? 6 : 1;
}
void shade(Hit h, Layers& v, int ns) {
  auto& o = objs[h.id];
  V n = h.n, p = h.p + n * .00085f, base = o.mat.c;
  int room = zone(p);
  if (o.mat.emit > 0) v.c[o.mat.light] += base * o.mat.emit;
  if (o.mat.emit > .1f && o.mat.light == 0) return;
  float ao = 0;
  for (int i = 0; i < ns * 2; i++) {
    V d = unit(n + sphere());
    Hit a = trace(p, d, 1.55, 2);
    ao += a.id < 0 ? 1 : 1 - expf(-a.t * 2.18f);
  }
  ao /= ns * 2;
  float k = .13f + .87f * ao;
  float sky = .06f + .16f * expf(-.55f * p.y);
  if (room == 3) sky = .127f + .149f * expf(-.76f * abs(p.y - 4.35f));
  if (room == 4 || room == 5) sky = .051f;
  if (room == 9) sky = .033f;
  v.c[0] += base * V(.705, .805, 1.054) * sky * k * (.86f + .24f * n.z);
  // Conserve the broad indirect component of the concealed lighting.
  V warm = V(1, .819, .65), neutral = V(1, .91, .805);
  v.c[room] += base * (room == 1 || room == 2 ? warm : neutral) * k *
               (room == 1   ? .195f
                : room == 2 ? .184f
                            : .14f);
  if (room == 2 || room == 1) v.c[room + 6] += base * neutral * (k * .11f);
  if (room == 5) v.c[10] += base * warm * (k * .053f);
  if (room == 6 || room == 9) v.c[1] += base * warm * (k * .036f);
  if (room == 1 && p.y < 3.6) v.c[6] += base * neutral * (k * .038f);
  if (p.z > 2.32 && (room == 1 || room == 2)) {
    float edge =
        room == 1 ? min(min(abs(p.x - 5.f), abs(p.x - 8.1f)), min(abs(p.y - 1.7f), abs(p.y - 8.1f)))
                  : abs(p.x - 1.85f);
    v.c[room] +=
        base * warm * (expf(-abs(edge - .4f) * 4.72f) * min(1.f, (p.z - 2.32f) * 2.5f) * 1.48f);
  }
  for (auto& li : lights) {
    V delta = li.p - p;
    float d2 = dot(delta, delta);
    if (d2 > 38 || dot(n, delta) < -li.r) continue;
    if (li.l && li.l != room && !(li.l == room + 6 && room < 3) && !(li.l == 10 && room == 5) &&
        d2 > 8.0f)
      continue;
    int cnt = max(3, int(ns * (d2 > 10 ? .13f : li.r > .47 ? .48f : .3f)));
    float acc = 0;
    for (int i = 0; i < cnt; i++) {
      V offset = sphere() * (li.r * sqrtf(rnd()));
      if (li.local) offset.z *= .19f;
      V ray = delta + offset;
      float l = len(ray);
      V dir = ray / l;
      float c = dot(dir, n);
      if (c > 0 && trace(p, dir, l - .004f, 1).id < 0) acc += c / (.48f + l * l);
    }
    v.c[li.l] += base * li.c * (acc / cnt) * (.46f + .54f * ao);
  }
}
