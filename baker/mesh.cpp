// Bake per-vertex ambient and ten independently dimmable lighting fields.
// Each surface is a rectangular patch; the renderer reconstructs its triangles.
#define MESH
#include <array>
#include <cstdint>

#include "ray.cpp"
struct Patch {
  uint16_t w, h;
};
vector<Hit> vertices;
vector<Patch> patches;
uint32_t endpoints[Groups + 1];
using PackedVertex = array<uint8_t, 40>;
vector<Patch> capPatches;
vector<PackedVertex> capVertices;

void sectionVertex(const Obj& o, V p, V core, float r) {
  PackedVertex b{};
  // Replace the unused light fields with top Z, bevel radius and core XY.
  float values[] = {p.x, p.y, o.a.lo.z, o.a.hi.z, r, core.x, core.y};
  for (int j = 0; j < 7; j++) {
    int q = lroundf((values[j] + 1) * 5000);
    b[2 * j] = q & 255;
    b[2 * j + 1] = q >> 8;
  }
  b[39] = 12 + o.group;  // 13..18, section plane for West..DivY
  capVertices.push_back(b);
}

// One horizontal section per solid. Match the edge samples of the side mesh,
// including the rounded corners. This geometry never participates in light baking.
void section(const Obj& o, float r, int arc) {
  capPatches.push_back({uint16_t(2 + 4 * arc), 2});
  for (int y : {-1, 1})
    for (int x : {-1, 1})
      for (int i = 0; i <= 2 * arc; i++) {
        float a = arc ? (x < 0 ? i : 2 * arc - i) * PI / (4 * arc) : 0;
        V core = o.p + o.m.to({x * (o.s.x - r), y * (o.s.y - r), 0});
        V p = core + o.m.to({x * r * cosf(a), y * r * sinf(a), 0});
        sectionVertex(o, p, core, r);
      }
}
void surface(int id) {
  auto& o = objs[id];
  bool cuttable = o.group >= West && o.group <= DivY;
  if (cuttable && (o.kind == 1 || o.m.k.z != 1)) {
    fprintf(stderr, "Cutaway group %d needs an upright solid (object %d)\n", o.group, id);
    exit(1);
  }
  V s = o.s;
  auto vert = [&](V p, V n) { vertices.push_back({id, 0, o.m.to(n), o.p + o.m.to(p)}); };
  float size = high(s) * 2;
  float step = size > 1.86 ? .106 : size > .38 ? .081 : size > .18 ? .084 : .124;
  if (o.mat.tex >= 9 && o.mat.tex <= 11) step = .037;
  if (o.p.z < -.07) step = .255;
  if (o.group == Lid || o.group == Glass || o.group == Sliding) step = .135;
  if (o.mat.emit > .1f && o.mat.light == 0) step = .425;
  if (o.p.z > 2.3 && size > 1) step = .095;
  if (o.p.z < 0 && o.p.z > -.07) step = .078;
  if (o.kind == 0) {
    float r = o.r;
    if (r < .0055 || (r < .01 && low(s) < .017) || size < .107) r = 0;
    int arc = r > .094 ? 4 : r > .045 ? 3 : r > .023 ? 2 : r > 0 ? 1 : 0;
    if (cuttable) section(o, r, arc);
    auto axis = [&](float half, float spacing) {
      vector<float> v;
      for (int i = 0; i < arc; i++) v.push_back(-half + r * (1 - tanf((arc - i) * PI / (4 * arc))));
      int n = max(1, int(ceilf(2 * (half - r) / spacing)));
      for (int i = 0; i <= n; i++) v.push_back((half - r) * (2.f * i / n - 1));
      for (int i = arc - 1; i >= 0; i--) v.push_back(-v[i]);
      return v;
    };
    for (int j = 0; j < 3; j++)
      for (int sign : {-1, 1}) {
        if (o.p.z < 0 && j == 2 && sign < 0) continue;
        if (o.group == Lid && j == 2 && sign > 0) continue;
        int a = (j + 1) % 3, b = (j + 2) % 3;
        float space = step;
        if (o.p.z < 0 && j != 2) space = .21;
        if ((o.group == North && j == 1 && sign < 0) || (o.group == West && j == 0 && sign < 0))
          space = .14;
        auto u = axis(s[a], space), v = axis(s[b], space);
        patches.push_back({uint16_t(u.size()), uint16_t(v.size())});
        for (float y : v)
          for (float x : u) {
            V p, n;
            p[a] = x * sign;
            p[b] = y;
            p[j] = s[j] * sign;
            n[j] = sign;
            if (r) {
              V core = mx(-s + V(r), mn(s - V(r), p));
              n = unit(p - core);
              p = core + n * r;
            }
            vert(p, n);
          }
      }
  } else if (o.kind == 1) {
    int k = size > .38 ? 24 : size > .15 ? 16 : 10;
    int h = max(k / 2, int(ceilf(2 * s.z / step)));
    patches.push_back({uint16_t(k + 1), uint16_t(h + 1)});
    for (int j = 0; j <= h; j++)
      for (int i = 0; i <= k; i++) {
        float a = 2 * PI * i / k, b = PI * (float(j) / h - .5f);
        V q = {cosf(b) * cosf(a), cosf(b) * sinf(a), sinf(b)};
        vert(q * s, unit(q / s));
      }
  } else {
    int k = s.x > .36 ? 52 : s.x > .13 ? 32 : s.x > .05 ? 20 : s.x > .015 ? 12 : 7;
    if (cuttable) {
      // Round objects on the bathroom shelf use the same polygon as the cylinder.
      capPatches.push_back({uint16_t(k + 1), 2});
      for (int j : {0, 1})
        for (int i = 0; i <= k; i++) {
          float a = -2 * PI * i / k;
          V p = o.p + o.m.to({cosf(a) * s.x * j, sinf(a) * s.x * j, 0});
          sectionVertex(o, p, p, 0);
        }
    }
    int h = max(1, int(ceilf(2 * s.z / (s.x < .016 ? .17 : step)))),
        rings = max(1, int(ceilf(s.x / step)));
    patches.push_back({uint16_t(k + 1), uint16_t(h + 1)});
    for (int j = 0; j <= h; j++)
      for (int i = 0; i <= k; i++) {
        float a = 2 * PI * i / k;
        V n = {cosf(a), sinf(a), 0};
        vert(n * s.x + V(0, 0, s.z * (2.f * j / h - 1)), n);
      }
    for (int sign : {-1, 1}) {
      patches.push_back({uint16_t(k + 1), uint16_t(rings + 1)});
      for (int j = 0; j <= rings; j++)
        for (int i = 0; i <= k; i++) {
          float a = -sign * 2 * PI * i / k;
          V n = {cosf(a), sinf(a), 0};
          vert(n * (s.x * j / rings) + V(0, 0, sign * s.z), {0, 0, float(sign)});
        }
    }
  }
}
int main(int argc, char** argv) {
  scene();
  build(0, objs.size());
  for (int g = 0; g < Groups; g++) {
    for (int i = 0; i < int(objs.size()); i++)
      if (objs[i].group == g) surface(i);
    endpoints[g] = patches.size();
    fprintf(stderr, "group %d: %lu vertices, %lu patches (cumulative)\n", g, vertices.size(),
            patches.size());
  }
  if (argc < 3) return 0;
  int ns = atoi(argv[1]);
  size_t count = vertices.size();
  vector<PackedVertex> bytes(count);
  atomic<int> next{0};
  auto start = chrono::steady_clock::now();
  auto worker = [&]() {
    for (;;) {
      int first = next.fetch_add(128);
      if (first >= int(count)) break;
      for (int i = first; i < min(first + 128, int(count)); i++) {
        Hit v = vertices[i];
        auto& o = objs[v.id];
        Layers L;
        seed = 26123u + unsigned(i) * 823415u;
        int samples = (o.p.z < -.07 || high(o.s) < .08f) ? max(4, ns / 3) : ns;
        shade(v, L, samples);
        bytes[i][39] = o.mat.tex;
        for (int j = 0; j < 3; j++) {
          V pos = v.p;
          if (o.mat.tex >= 9 && o.mat.tex <= 11) {
            // Preserve the smooth analytic lighting normal; wrinkle the cloth silhouette.
            float w = pos.x * 32 + sin(pos.y * 6) * 4;
            pos.z += .011 * sinf(w) + .007 * cosf(pos.y * 43 + w * .21) +
                     .008 * sinf(pos.x * 15 - pos.y * 26);
          }
          int p = lroundf((pos[j] + 1) * 5000);
          bytes[i][2 * j] = p & 255;
          bytes[i][2 * j + 1] = p >> 8;
          for (int a = 0; a < 11; a++)
            bytes[i][6 + 3 * a + j] =
                uint8_t(lroundf(255 * powf(min(1.f, L.c[a][j] / 6.25f), .425f)));
        }
      }
    }
  };
  vector<thread> pool;
  for (int i = 0; i < 8; i++) pool.emplace_back(worker);
  for (auto& t : pool) t.join();
  // A separate final draw keeps original vertex seeds stable and lets interior
  // views and reflections skip every cutaway face.
  patches.insert(patches.end(), capPatches.begin(), capPatches.end());
  bytes.insert(bytes.end(), capVertices.begin(), capVertices.end());
  endpoints[Groups] = patches.size();
  FILE* f = fopen(argv[2], "wb");
  if (!f) return 2;
  uint32_t header[] = {0x51334733, uint32_t(bytes.size()), Groups + 1, uint32_t(patches.size())};
  fwrite(header, 4, 4, f);
  fwrite(endpoints, 4, Groups + 1, f);
  fwrite(patches.data(), 4, patches.size(), f);
  for (int c = 0; c < 40; c++) {
    int prev = 0;
    for (auto& b : bytes) {
      fputc((b[c] - prev) & 255, f);
      prev = b[c];
    }
  }
  fclose(f);
  fprintf(stderr, "%.2fs\n", chrono::duration<double>(chrono::steady_clock::now() - start).count());
}
