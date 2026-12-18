// Furnishings reconstructed from the walk-through; plan coordinates in metres.
const int white = 0xf4f0e9, cream = 0xe6dfd3, plaster = 0xf2eee8, trim = 0xc3bdb2, stone = 0xb1a79e,
          oak = 0xd6b38a, honey = 0xba895b, walnut = 0x866451, gray = 0x918a82, dark = 0x39383d,
          ink = 0x23242b, steel = 0xa0a7af, bronze = 0x746259, blue = 0x4b7191, clay = 0xce6e44,
          sea = 0x8caaaa, pink = 0xd3979c, linen = 0xeee8da;
Mat wood(int c) {
  return Mat(c, 0, 0, 1);
}
Mat fabric(int c) {
  return Mat(c, 0, 0, 2);
}
Mat ceramic(int c) {
  return Mat(c, 0, 0, 4);
}
Mat marble(int c) {
  return Mat(c, 0, 0, 5);
}
Mat metal(int c) {
  return Mat(c, 0, 0, 6);
}
void B(float x, float y, float z, float w, float d, float h, Mat m, float r = .007f, float a = 0) {
  box({x, y, z}, {w, d, h}, m, r, {0, 0, a});
}
void C(float x, float y, float z, float r, float h, Mat m) {
  cyl({x, y, z}, r, h, m);
}
void ell(float x, float y, float z, float w, float d, float h, Mat m, float a = 0) {
  ball({x, y, z}, {w, d, h}, m, {0, 0, a});
}
void span(float x, float y, float u, float v, float b, float t, Mat m, float r = .004) {
  B((x + u) * .5, (y + v) * .5, (b + t) * .5, u - x, v - y, t - b, m, r);
}
void wallX(Group g, float x, float a, float b, float h = 2.8, Mat mat = plaster) {
  group = g;
  B(x, (a + b) / 2, h / 2, .122, b - a, h, mat, .009);
  B(x, (a + b) / 2, .046, .145, b - a, .092, bronze);
  B(x, (a + b) / 2, h + .009, .137, b - a, .025, white);
}
void wallY(Group g, float y, float a, float b, float h = 2.8, Mat mat = plaster) {
  group = g;
  B((a + b) / 2, y, h / 2, b - a, .122, h, mat, .009);
  B((a + b) / 2, y, .046, b - a, .145, .092, bronze);
  B((a + b) / 2, y, h + .009, b - a, .137, .025, white);
}
void door(float x, float y, bool cross, float w = .92) {
  group = cross ? DivY : DivX;
  for (int i : {-1, 1})
    B(x + (cross ? i * w / 2 : 0), y + (cross ? 0 : i * w / 2), 1.085, cross ? .078 : .167,
      cross ? .167 : .078, 2.17, wood(bronze));
  group = Arch;
  B(x, y, 2.178, cross ? w + .08 : .17, cross ? .17 : w + .08, .098, wood(bronze));
  B(x, y, 2.51, cross ? w + .02 : .123, cross ? .123 : w + .02, .573, plaster);
  group = Main;
  B(x, y, .012, cross ? w : .155, cross ? .155 : w, .024, stone);
}
void tiles(float x, float y, float X, float Y, int cols, int rows, bool timber = false) {
  group = Main;
  float dx = (X - x) / cols, dy = (Y - y) / rows;
  B((x + X) / 2, (y + Y) / 2, -.163, X - x + .105, Y - y + .105, .269, 0x555164, .022);
  B((x + X) / 2, (y + Y) / 2, -.064, X - x + .119, Y - y + .119, .062, 0xc5b5a1, .014);
  for (int i = 0; i < cols; i++)
    for (int j = 0; j < rows; j++) {
      int k = int(rnd() * 4);
      int ww[] = {0xbca48e, 0xb59b85, 0xbaa18d, 0xc0a894};
      int tt[] = {0xb1aea9, 0xb9b7b5, 0xbebbb7, 0xb8b6b2};
      B(x + (i + .5) * dx, y + (j + .5) * dy, -.017, dx - .0028, dy - .0028, .034,
        timber ? wood(ww[k]) : marble(tt[k]), .001);
    }
  group = Lid;
  B((x + X) / 2, (y + Y) / 2, 2.845, X - x + .09, Y - y + .09, .085, plaster);
}
void window(float x, float y, float w, float low, Group g = North) {
  group = g;
  float h = 2.55 - low;
  B(x, y, low / 2, w, .127, low, plaster);
  B(x, y, 2.688, w, .127, .245, plaster);
  B(x, y - .026, low + h * .5, w, .045, h, Mat(0xf7fcff, 0, 1, 3));
  for (int i : {-1, 1}) {
    B(x + i * (w * .5 - .032), y + .023, low + h * .5, .075, .116, h, metal(dark));
    B(x, y + .024, low + h * (i + 1) * .5, w, .111, .087, metal(dark));
  }
  if (low < .3) B(x, y + .035, 1.133, w, .092, .089, metal(dark));
  B(x + w * .246, y + .043, (low + 2.55) * .5, .073, .105, h, metal(dark));
  B(x, y + .091, low - .022, w + .093, .23, .079, stone);
}
// Only the ceiling tracks are static. Baking the moving cloth here would leave
// permanent shadows and solid cut faces after the curtains are opened.
void curtainTrack(float x, float y, float w) {
  group = North;
  B(x, y, 2.775, w, .082, .054, wood(cream), .006);
  B(x, y, 2.741, w - .008, .066, .014, metal(trim), .003);
}
void spot(float x, float y, int channel, float z = 2.783) {
  group = Fittings;
  C(x, y, z, .061, .039, metal(0xb7b3a9));
  C(x, y, z - .023, .046, .016, Mat(0xfff3db, channel, 3.9));
  C(x, y, z + .023, .045, .009, Mat(0xfff1dd, channel, 2.25));
}
void disc(float x, float y, int channel, float r, bool hang = false) {
  group = Fittings;
  float z = hang ? 2.501 : 2.706;
  C(x, y, 2.774, r * .515, .048, white);
  C(x, y, (2.76 + z) / 2, .018, 2.76 - z, metal(steel));
  ell(x, y, z, r * 2, r * 2, r * .68, ceramic(white));
  C(x, y, z - .038, r, .039, ceramic(white));
  C(x, y, z - .073, r * .976, .048, Mat(0xfff1d9, channel, 3.5));
  C(x, y, z - .099, r * .91, .01, Mat(0xfff5df, channel, 4.1));
  C(x, y, z + .053, r * .82, .018, Mat(0xfff1da, channel, 1.9));
}
void cove(float x, float y, float X, float Y, int channel, bool full) {
  for (int i = 0; i < 4; i++) {
    if (!full && i != 0) continue;
    bool horiz = i % 2;
    float len = horiz ? X - x : Y - y;
    float side = i < 2 ? 1 : -1;
    group = Group(CoveW + i);
    auto bar = [&](float dist, float width, float z, float thick, Mat m, float inset) {
      float xx = horiz ? (x + X) / 2 : (i == 0 ? x : X) + side * dist,
            yy = horiz ? (i == 1 ? y : Y) + side * dist : (y + Y) / 2;
      B(xx, yy, z, horiz ? len - inset * 2 : width, horiz ? width : len - inset * 2, thick, m, .003);
    };
    bar(.167, .334, 2.534, .108, plaster, horiz ? .334 : 0);
    bar(.317, .034, 2.591, .116, white, horiz ? .312 : 0);
    bar(.102, .016, 2.477, .01, bronze, horiz ? .10 : 0);
    bar(.254, .085, 2.612, .037, Mat(0xfff0d9, channel, 4.6), horiz ? .227 : 0);
    bar(.338, .012, 2.608, .033, Mat(0xfff5e4, channel, 3.8), horiz ? .328 : 0);
    bar(.041, .082, 2.681, .196, plaster, horiz ? .09 : 0);
  }
}
void bottle(float x, float y, float z, int c, float h = .198, float r = .041) {
  C(x, y, z + h * .405, r, .81 * h, ceramic(c));
  C(x, y, z + h * .855, r * .60, .16 * h, c);
  C(x, y, z + h * .961, r * .68, .09 * h, white);
  C(x, y, z + h * .4, r + .001, h * .24, linen);
}
void bookpile(float x, float y, float z, int count, float scale = 1) {
  int colors[] = {0x6589a3, 0xe9d4ae, 0x9f6945, 0x515c64, 0xd9c5b8};
  for (int j = 0; j < count; j++) {
    float a = (rnd() - .5) * .47;
    B(x, y, z + (j + .5) * .048 * scale, .315 * scale, .232 * scale, .046 * scale, colors[j % 5],
      .002, a);
    B(x + .006, y + .006, z + (j + .5) * .048 * scale, .307 * scale, .226 * scale, .032 * scale,
      white, .001, a);
  }
}
void drawers(float x, float y, float w, float d, float h, int n, int front, Mat mat) {
  B(x, y, h * .5, w, d, h, mat, .016);
  for (int i = 0; i < n; i++) {
    B(x, y + front * (.5 * d + .011), h * (i + .5) / n, w - .024, .03, h / n - .013, mat, .008);
    ell(x, y + front * (.5 * d + .049), h * (i + .5) / n, .044, .045, .044, honey);
  }
}
void wardrobe(float x, float y, float w, float d, int n, int side) {
  B(x, y, 1.34, w, d, 2.68, cream);
  for (int i = 0; i < n; i++) {
    float xx = x - w / 2 + w * (i + .5) / n;
    B(xx, y + side * (d * .5 + .01), 1.348, w / n - .006, .038, 2.631, ceramic(white), .004);
    B(xx + w * .36 / n, y + side * (d * .5 + .044), 1.148, .014, .022, .57, metal(trim));
  }
}
// Plan datum: X=0 at leftmost structural axis; Y=0 at the balcony glazing.
// Dimension chains: X 0/1.85/4.30/5.00/6.50/8.10; Y 1.10/1.70/4.90/5.80/7.65/8.10/8.90/10.40.
// Reveals and unlabelled partitions are scaled from the plan. Heights from video.
void architecture() {
  // Floors are cut around the irregular outline, including the two offset bays.
  tiles(5, 0, 8.1, 8.1, 4, 10);
  tiles(6.5, 8.1, 8.1, 10.4, 2, 3);
  tiles(4.3, 8.1, 6.5, 10.4, 4, 4);
  tiles(2.69, 6.25, 5, 8.1, 4, 3);
  tiles(3.64, 5.1, 5, 6.25, 2, 2);
  tiles(0, 4.9, 2.69, 8.1, 3, 17, true);
  tiles(2.69, 5.1, 3.64, 6.25, 1, 6, true);
  tiles(.18, 4.35, 1.85, 4.9, 2, 3, true);
  tiles(1.85, 1.1, 5, 5.10, 3, 21, true);
  // Living and balcony, full-width facade and west return.
  wallX(East, 8.1, 0, 10.4);
  wallX(West, 5, 0, 1.1);
  wallY(North, 0, 5, 5.083);
  window(6.57, 0, 2.974, .112);
  wallY(North, 0, 8.057, 8.1);
  wallX(DivX, 5, 1.1, 5.1);
  wallX(DivX, 5, 6.25, 8.1);
  wallY(DivY, 1.7, 5, 5.32);
  wallY(DivY, 1.7, 7.40, 8.1);
  group = Arch;
  B(6.36, 1.7, 2.674, 2.099, .176, .284, plaster);
  for (int side : {-1, 1})
    for (int i = 0; i < 20; i++) {
      float a = (i + .5) * PI / 40, offset = .235 * (1 - cosf(a));
      float z = 2.298 + .235 * sinf(a);
      float length = .235 * sinf(a + PI / 80) - .235 * sinf(a - PI / 80);
      B((side < 0 ? 5.32 : 7.4) - side * offset / 2, 1.7, z, offset + .004, .175, length + .001,
        plaster, .001);
    }
  curtainTrack(6.558, .184, 2.936);
  // Main bedroom and projecting window, then the smaller offset bay of the second bedroom.
  wallX(West, 1.85, 1.10, 5.1);
  wallY(North, 1.1, 1.85, 2.163);
  window(3.418, 1.1, 2.51, .468);
  wallY(North, 1.1, 4.673, 5);
  curtainTrack(3.418, 1.244, 2.866);
  group = Main;
  B(3.418, 1.381, .232, 2.852, .488, .462, 0xdad6d1);
  B(3.418, 1.394, .467, 2.847, .538, .049, marble(white));
  wallY(DivY, 5.10, 1.85, 3.885);
  door(4.32, 5.1, true, .87);
  wallY(DivY, 5.10, 4.755, 5);
  wallX(West, 0, 4.90, 8.1);
  wallY(North, 4.90, 0, .25);
  wallX(West, .18, 4.35, 4.9);
  wallY(North, 4.35, .18, .304);
  window(.966, 4.35, 1.324, .569);
  wallY(North, 4.35, 1.628, 1.85);
  wallY(North, 4.9, 1.615, 1.85);
  group = Main;
  B(1.011, 4.731, .263, 1.556, .768, .53, white);
  B(1.011, 4.749, .546, 1.562, .808, .046, marble(white));
  curtainTrack(.966, 4.549, 1.432);
  wallX(DivX, 3.64, 5.1, 5.212);
  door(3.64, 5.666, false, .908);
  wallX(DivX, 3.64, 6.12, 6.25);
  wallX(DivX, 2.69, 6.25, 8.1);
  wallY(DivY, 6.25, 2.69, 4.08);
  door(4.485, 6.25, true, .81);
  wallY(DivY, 6.25, 4.89, 5);
  wallY(South, 8.1, 0, 3.114);
  wallY(South, 8.1, 3.698, 4.30);
  group = South;
  B(3.406, 8.1, .558, .584, .127, 1.116, plaster);
  B(3.406, 8.1, 2.58, .584, .127, .446, plaster);
  B(3.406, 8.11, 1.744, .578, .054, 1.28, Mat(0x7d97ac, 0, .32));
  for (int i : {-1, 1}) {
    B(3.406 + i * .271, 8.064, 1.74, .041, .075, 1.269, dark);
    B(3.406, 8.064, 1.74 + i * .612, .569, .083, .048, dark);
  }
  // Kitchen: north partition shares the last 70 cm with the bathroom.
  wallY(DivY, 8.1, 4.3, 6.5);
  wallX(West, 4.3, 8.1, 10.4);
  wallX(DivX, 6.5, 8.1, 8.261);
  wallX(DivX, 6.5, 9.586, 10.4);
  wallY(South, 10.4, 4.3, 6.728);
  wallY(South, 10.4, 7.71, 8.1);
  group = South;
  B(7.219, 10.394, 1.146, 1.003, .131, 2.29, wood(0xb9a38a));
  B(7.219, 10.397, 2.544, .994, .129, .513, plaster);
  for (int j : {-1, 1}) B(7.219 + j * .49, 10.376, 1.165, .062, .191, 2.33, bronze);
  B(7.219, 10.38, 2.322, 1.043, .192, .072, bronze);
  B(6.85, 10.306, 1.067, .103, .051, .379, metal(ink), .015);
  B(6.85, 10.259, 1.06, .033, .048, .221, dark);
  group = Arch;
  B(6.50, 8.923, 2.55, .144, 1.346, .485, plaster);
  B(6.5, 8.923, 2.316, .12, 1.345, .041, ink);
  group = Sliding;
  B(6.536, 8.587, 1.16, .023, .786, 2.283, 0x4e5966);
  group = DivX;
  for (float y : {8.201f, 8.97f}) B(6.536, y, 1.158, .048, .035, 2.315, ink);
  B(6.581, 8.897, 1.1, .025, .041, .311, metal(ink));
  // Exterior equipment recess beside the kitchen. Not a habitable room.
  group = Main;
  B(3.939, 9.25, -.151, .721, 2.255, .233, stone, .006);
  B(3.957, 9.285, .41, .508, 1.153, .838, metal(0x99999a), .023);
  B(3.967, 9.285, .836, .528, 1.17, .04, metal(trim));
  for (int i = 0; i < 23; i++) B(3.68, 8.761 + i * .047, .41, .032, .017, .708, metal(dark));
  group = West;
  for (int i = 0; i < 17; i++) B(3.614, 9.25, .042 + i * .068, .057, 2.188, .031, metal(0x76737b));
  group = South;
  B(3.83, 10.397, .584, .954, .14, 1.164, trim);
  // Mixed small household objects along the dining wall.
  group = Main;
  B(5.369, 7.864, .567, .522, .303, 1.131, wood(oak));
  for (int j = 0; j < 5; j++) {
    float h = 1.145 + .062 * j;
    B(5.362, 7.844, h, .379, .195, .057, j % 2 ? sea : pink, .006, .121 * j);
  }
  bottle(5.483, 7.867, 1.431, cream, .168);
  bottle(5.302, 7.831, 1.431, sea, .245);
  group = Lid;
  C(6.496, 5.379, 2.77, .063, .07, white);
  C(6.496, 5.379, 2.727, .039, .024, gray);
  // Suspended ceilings, actual fittings, and air outlets.
  cove(5.065, 1.812, 8.035, 8.019, 1, true);
  cove(1.913, 1.288, 4.937, 4.91, 2, false);
  disc(6.452, 3.176, 7, .228, true);
  disc(3.547, 3.028, 8, .219);
  disc(1.318, 6.52, 3, .212, true);
  disc(6.56, .848, 6, .186);
  for (float x : {5.12f, 5.912f}) spot(x, 9.186, 4);
  for (float x : {3.29f, 4.38f})
    for (float y : {6.706f, 7.573f}) spot(x, y, 5);
  spot(7.164, 8.61, 9);
  spot(7.164, 9.76, 9);
  spot(4.34, 5.67, 9);
  for (float y : {2.56f, 4.815f, 6.889f}) {
    spot(5.235, y, 1, 2.501);
    spot(7.864, y, 1, 2.501);
  }
  for (float y : {2.32f, 3.896f}) spot(2.081, y, 2, 2.501);
  group = CoveS;
  B(6.524, 7.769, 2.701, 2.256, .086, .166, trim);
  for (int j = 0; j < 5; j++) B(6.524, 7.718, 2.641 + j * .029, 2.193, .016, .013, metal(dark));
  group = Lid;
  B(7.116, 8.269, 2.788, 1.082, .229, .04, gray);
  for (int j = 0; j < 8; j++) B(7.116, 8.18 + j * .026, 2.76, 1.038, .014, .013, bronze);
  // Kitchen metal ceiling panels and diffuser.
  for (int j = 0; j < 4; j++) B(5.384, 8.398 + j * .573, 2.799, 2.098, .003, .009, trim, .001);
  for (int j = 0; j < 3; j++) B(4.889 + j * .522, 9.249, 2.798, .003, 2.173, .009, trim, .001);
  B(5.406, 9.867, 2.784, .429, .39, .027, white);
  for (int j = 0; j < 13; j++) B(5.406, 9.726 + j * .023, 2.768, .307, .008, .009, gray);
}
void dining() {
  fit(5.915, 7.226, .941, .947, 7.388, 7.014);
  group = Main;
  float x = 7.388, y = 7.014;
  B(x, y, .76, .872, 1.393, .081, marble(0xfaf8ef), .04);
  B(x, y, .694, .734, 1.252, .068, wood(oak));
  for (int i : {-1, 1})
    for (int j : {-1, 1}) {
      rod({x + i * .291f, y + j * .53f, .713}, {x + i * .381f, y + j * .624f, .017}, .037,
          wood(honey));
      float a = x + i * .576f, b = y + j * .324f;
      B(a, b, .437, .451, .459, .067, wood(oak), .033);
      B(a, b, .479, .416, .424, .067, fabric(i > 0 ? 0x676671 : linen), .032);
      for (int u : {-1, 1})
        for (int v : {-1, 1})
          rod({a + u * .151f, b + v * .155f, .431}, {a + u * .19f, b + v * .181f, .012}, .023,
              wood(honey));
      for (int v : {-1, 1})
        rod({a + i * .169f, b + v * .173f, .425}, {a + i * .221f, b + v * .195f, .798}, .02,
            wood(honey));
      B(a + i * .211, b, .765, .063, .492, .174, wood(oak), .031);
    }
  B(8.207, 6.724, .657, .076, .361, .452, fabric(0x87a0b6), .026);
  B(8.154, 6.724, .872, .148, .361, .042, fabric(0x92abba), .02);
  B(7.212, 7.228, .86, .251, .14, .109, 0xba9fc4, .013);
  ell(7.211, 7.22, .923, .12, .094, .081, white);
  for (int i = 0; i < 6; i++)
    bottle(7.165 + .162 * (i % 3), 7.489 + .105 * (i / 3), .803, i % 2 ? 0xbe7661 : 0xb3c6cb,
           .154 + rnd() * .116, .032);
  B(7.63, 6.627, .856, .244, .158, .095, 0x585958, .024, .16);
  B(7.63, 6.627, .911, .243, .16, .034, 0x95938e, .014, .16);
  C(7.197, 6.529, .921, .043, .23, sea);
  C(7.197, 6.529, 1.046, .041, .02, white);
  C(7.522, 7.045, .818, .097, .03, ceramic(white));
  ell(7.515, 7.06, .856, .082, .079, .084, clay);
  fit(-2.036, .25);
  group = DivY;
  B(8.299, 7.766, 1.392, .221, .036, .151, ink);
  B(8.035, 7.766, 1.392, .149, .034, .102, gray);
  fit(-1.37, .25);
  group = Main;
  B(6.569, 6.248, .215, .153, .34, .429, ink, .042);
  B(6.654, 6.248, .215, .032, .321, .397, white, .015);
  cyl({6.681, 6.248, .244}, .108, .014, trim, {0, PI / 2, 0});
}
void living() {
  fit(5.59, 3.217, .921, .899, 6.973, 3.499);
  group = Main;  // Soft three-seat sofa, timber end table and throws, no coffee table.
  B(6.973, 3.499, .21, 1.015, 2.907, .349, fabric(0xc5bdb0), .132);
  box({6.637, 3.499, .676}, {.364, 2.794, .927}, fabric(0xddd6c8), .155, {0, -.079, 0});
  for (int j = -1; j <= 1; j++) {
    float y = 3.499 + .861 * j;
    B(7.121, y, .419, .796, .852, .278, fabric(0xe6ded0), .128);
    box({6.796, y, .861}, {.323, .866, .736}, fabric(0xe3dbce), .149, {0, -.159, 0});
    for (int k : {-1, 1}) ell(6.946, y + k * .211, .844, .043, .059, .051, 0xbcb1a3);
  }
  for (int j : {-1, 1}) B(7.015, 3.499 + j * 1.382, .47, 1.04, .231, .609, fabric(0xe4dacc), .111);
  box({7.014, 2.694, .77}, {.237, .627, .544}, fabric(0x877d76), .111, {.18, -.40, .02});
  box({7.126, 2.956, .719}, {.198, .597, .538}, Mat(0xebe7df, 0, 0, 7), .087, {-.28, -.55, .14});
  box({7.067, 4.352, .816}, {.267, .619, .592}, fabric(0xd9be9d), .111, {-.12, -.41, 0});
  B(7.251, 3.935, .581, .544, .496, .094, fabric(0xaaa9a9), .045, -.16);
  B(7.209, 3.956, .649, .491, .461, .08, fabric(0x787985), .037, -.18);
  B(7.062, 5.268, .31, .928, .537, .582, wood(oak), .019);
  B(7.062, 5.266, .62, .969, .563, .052, marble(white));
  B(7.536, 5.268, .415, .024, .445, .207, wood(walnut));
  B(7.126, 5.267, .718, .313, .256, .142, sea);
  B(7.126, 5.267, .796, .32, .264, .027, white);
  ell(7.126, 5.267, .819, .151, .083, .066, white);
  bookpile(6.797, 5.294, .646, 3, .66);
  // A soft grey throw and a bag at the end seat.
  B(7.216, 4.389, .592, .721, .544, .108, Mat(0xa09891, 0, 0, 9), .049, -.17);
  B(7.388, 4.416, .681, .423, .364, .13, Mat(0xb7b2aa, 0, 0, 9), .059, .22);
  B(7.122, 4.699, .843, .321, .451, .383, fabric(0x393641), .076, -.24);
  for (int j = -1; j < 2; j += 2)
    B(7.126 + j * .084, 4.699, 1.036, .034, .214, .053, metal(0x5f5c62), .015, -.24);
  fit(7.772, 3.506, .946, .933, 10.021, 3.659);
  // Floating television cabinet and display case.
  B(10.021, 3.659, .259, .496, 3.406, .30, ceramic(white), .013);
  B(10.012, 3.659, .43, .536, 3.433, .057, wood(oak), .014);
  for (int j = 0; j < 5; j++) B(9.762, 2.304 + j * .679, .254, .031, .667, .275, white);
  B(10.196, 3.62, 1.345, .104, 2.149, 1.283, metal(ink), .034);
  B(10.132, 3.62, 1.345, .032, 2.096, 1.213, Mat(0x192435, 0, 0, 8), .011);
  B(10.104, 3.62, .709, .022, .05, .007, Mat(0xd87855, 0, .63));
  B(10.063, 3.62, 2.005, .129, .157, .065, ink, .022);
  B(9.952, 3.572, .528, .06, .165, .129, white, .009);
  B(9.918, 3.572, .536, .01, .132, .072, gray);
  for (int j = 0; j < 4; j++) B(10.018, 2.302, .484 + j * .227, .34, .424, .024, 0xbababe);
  for (int i : {-1, 1})
    for (int j : {-1, 1}) B(10.018 + i * .157, 2.302 + j * .194, .845, .015, .015, .738, steel);
  for (int j = 0; j < 3; j++)
    for (int i = 0; i < 2; i++) {
      float y = 2.217 + i * .17, z = .552 + j * .227;
      ell(9.983, y, z, .12, .12, .134, i ? 0xeabb83 : 0xcca890);
      ell(9.982, y, z + .078, .11, .118, .109, j ? pink : sea);
    }
  for (int i : {-1, 1}) {
    float a = i * .31f;
    rod({10.007, 2.303f, 1.19}, {10.012, 2.303f + i * .131f, 1.551}, .009, honey);
    box({10.009, 2.303f + i * .143f, 1.438}, {.014, .208, .139}, 0xca3229, .002, {a, 0, 0});
    ell(9.998, 2.303 + i * .104, 1.471, .009, .027, .026, 0xffda67);
  }
  for (int i = 0; i < 3; i++) C(9.948, 2.682 + .134 * i, .522, .053, .128, i ? cream : oak);
  B(9.997, 4.988, .536, .378, .501, .15, wood(walnut), .023);
  ell(9.984, 4.999, .733, .237, .231, .293, 0xb39061);
  ell(9.984, 4.999, .916, .234, .212, .188, oak);
  for (int j : {-1, 1}) ell(9.98, 4.999 + j * .093, .997, .079, .079, .081, honey);
  C(9.766, 2.056, .206, .136, .406, cream);
  C(9.766, 2.056, .415, .111, .013, gray);
  B(9.612, 4.432, .036, .269, .45, .069, cream, .018);
  B(9.866, 3.873, .018, .416, 1.469, .036, ink, .006);
}
void kitchen() {
  group = Main;
  fit(7.831, 9.247, .91, .915, 10.076, 9.041);
  // Entry, kitchen and pantry are on opposite sides of the passage.
  for (int i = 0; i < 4; i++) {
    float y = 8.207 + i * .556;
    B(10.076, y, .481, .429, .55, .923, ceramic(white));
    B(10.076, y, 2.075, .426, .552, 1.321, ceramic(white));
    B(9.847, y, .729, .037, .548, .324, ceramic(cream));
  }
  B(10.067, 9.041, .974, .455, 2.247, .058, white);
  B(10.226, 9.041, 1.195, .09, 2.243, .443, wood(oak));
  B(10.046, 9.485, 1.156, .305, .378, .296, ink, .025);
  for (int j = 0; j < 4; j++) {
    B(9.887, 9.357 + .087 * j, 1.146, .016, .068, .218, 0x484752, .006);
    B(9.874, 9.357 + .087 * j, 1.101, .009, .037, .014, Mat(0x8bc7de, 0, .74));
  }
  B(10.047, 9.919, 1.151, .346, .381, .29, white, .027);
  B(9.861, 9.919, 1.147, .034, .323, .165, metal(gray), .016);
  B(10.046, 8.99, 1.128, .304, .458, .245, 0x908d7c, .028);
  B(10.046, 8.99, 1.264, .315, .478, .039, white, .015);
  for (int i = 0; i < 3; i++) B(10.024, 8.661 - i * .124, 1.138, .238, .119, .273, i ? blue : oak);
  fit(4.30, 8.1, .844, .92, 6.045, 7.85);
  // L-shaped work surface, oven, refrigerator, sink and wall heater.
  B(7.335, 8.224, .451, 2.424, .598, .863, 0x77736e);
  B(7.335, 8.224, .912, 2.43, .633, .067, marble(white));
  B(6.391, 9.39, .451, .571, 1.781, .86, 0x726e6a);
  B(6.391, 9.39, .912, .607, 1.802, .067, marble(white));
  for (int i = 0; i < 5; i++) {
    float x = 6.364 + i * .481;
    group = Lid;
    B(x, 8.105, 2.113, .475, .365, 1.087, ceramic(cream));
    group = Main;
    B(x, 8.536, .467, .47, .038, .778, metal(0x827e7b));
  }
  B(7.879, 8.569, .473, .693, .052, .736, metal(ink), .016);
  B(7.879, 8.604, .431, .579, .021, .423, metal(0x303742));
  B(7.879, 8.641, .682, .56, .04, .034, steel);
  for (int i : {-1, 1}) {
    rod({7.895f + i * .195f, 8.265f, 1.129f}, {7.895f + i * .236f, 8.566f, 1.182f}, .023, metal(ink));
  }
  B(7.894, 8.264, .961, .806, .485, .04, metal(ink));
  for (int j : {-1, 1}) {
    C(7.895 + j * .195, 8.264, .994, .151, .034, dark);
    C(7.895 + j * .195, 8.264, 1.096, .157, .176, metal(j > 0 ? dark : gray));
    C(7.895 + j * .195, 8.264, 1.19, .166, .029, metal(gray));
    C(7.895 + j * .195, 8.264, 1.228, .034, .045, ink);
  }
  group = Lid;
  B(7.888, 8.224, 1.601, .869, .591, .112, metal(dark));
  B(7.888, 8.274, 1.541, .677, .114, .019, Mat(0xfff4d7, 4, 1.29));
  group = Main;
  B(8.021, 9.892, 1.067, 1.017, .768, 2.11, metal(0x595c62), .021);
  for (int i : {-1, 1}) B(8.02 + i * .251, 9.491, 1.487, .491, .048, 1.272, metal(0x71737a), .012);
  for (int i = 0; i < 2; i++)
    B(8.022, 9.491, .239 + i * .393, .988, .043, .377, metal(0x77797f), .014);
  B(6.445, 9.117, .951, .387, .695, .019, metal(0x737579), .008);
  B(6.445, 9.117, .967, .319, .598, .017, metal(0x414954));
  C(6.215, 9.1, 1.103, .018, .324, metal(steel));
  B(6.328, 9.1, 1.255, .25, .036, .038, metal(steel));
  C(6.437, 9.1, 1.231, .019, .072, metal(steel));
  B(6.134, 8.932, 1.786, .023, .809, 1.29, metal(dark));
  B(6.155, 8.932, 1.789, .026, .693, 1.178, Mat(0x556a87, 0, .309));
  B(6.174, 8.90, 1.789, .024, .036, 1.177, metal(dark));
  B(6.17, 8.932, 2.30, .025, .71, .042, metal(dark));
  B(6.193, 8.818, 1.659, .059, .031, .18, metal(steel));
  B(6.238, 9.768, 1.909, .291, .462, .72, white, .043);
  cyl({6.396, 9.768, 1.766}, .075, .027, dark, {0, PI / 2, 0});
  for (int j = 0; j < 2; j++) C(6.266, 9.641 + j * .219, 1.261, .017, .61, j ? oak : steel);
  C(7.084, 8.258, 1.079, .19, .26, white);
  ell(7.084, 8.258, 1.199, .376, .376, .13, cream);
  for (int j = 0; j < 3; j++) bottle(6.268, 9.382 + j * .108, .95, j ? sea : clay);
  fit(-2.25, .25);
  // Pantry wall and the white tiered cart.
  for (int i = 0; i < 4; i++) {
    float y = 6.318 + i * .413;
    B(10.055, y, .444, .473, .405, .878, ceramic(white));
    B(10.087, y, 2.10, .397, .406, 1.168, ceramic(white));
  }
  B(10.041, 6.936, .912, .508, 1.669, .072, wood(oak));
  B(10.256, 6.941, 1.224, .049, 1.668, .566, wood(oak));
  B(10.22, 6.945, 1.389, .045, .924, .074, white);
  C(10.025, 6.539, 1.05, .118, .206, white);
  C(10.025, 6.539, 1.273, .1, .245, metal(0x9da8aa));
  C(10.025, 6.539, 1.414, .11, .034, white);
  C(10.022, 6.879, 1.024, .151, .153, sea);
  ell(10.022, 6.879, 1.12, .313, .31, .176, cream);
  C(10.042, 7.168, 1.096, .074, .292, white);
  B(10.068, 7.48, 1.146, .332, .236, .397, white, .022);
  for (int j = 0; j < 3; j++) B(10.03, 5.759, .164 + j * .351, .461, .601, .033, white);
  for (int a : {-1, 1})
    for (int b : {-1, 1}) C(10.029 + a * .21, 5.759 + b * .276, .473, .017, .879, white);
  bottle(10.035, 5.698, .893, blue, .263, .044);
  bookpile(10.024, 5.915, .891, 2, .61);
}
void loggia() {
  group = Main;
  fit(5.498, .902, .851, .846, 6.955, .994);
  B(6.955, .994, .762, .848, 1.47, .064, ceramic(white), .029);
  for (int j : {-1, 1}) B(6.938, .988 + j * .616, .379, .621, .064, .756, white);
  B(6.799, .918, .824, .278, .379, .041, metal(ink));
  B(6.705, .919, 1.043, .076, .061, .471, metal(dark));
  for (int i = -7; i <= 7; i++) {
    float a = i * .030f;
    B(6.714 + 1.6 * (1 - cosf(a)), .995 + 1.6 * sinf(a), 1.24, .066, .055, .395, ink, .007, -a);
    B(6.751 + 1.6 * (1 - cosf(a)), .995 + 1.6 * sinf(a), 1.242, .01, .051, .356, metal(0x2b3444),
      .001, -a);
  }
  B(7.133, .993, .811, .205, .536, .036, ink);
  for (int i = -4; i <= 4; i++)
    for (int j = 0; j < 3; j++)
      B(7.078 + .053 * j, .993 + i * .053, .839, .042, .041, .023, i == -4 || j == 0 ? clay : dark,
        .003);
  B(7.069, .478, .831, .37, .269, .064, metal(gray));
  B(6.889, .478, .944, .037, .267, .241, ink);
  C(7.715, .972, .336, .057, .536, steel);
  for (int j = 0; j < 5; j++) {
    float a = j * PI * .4;
    V p = {7.715f + cosf(a) * .315f, .972f + sinf(a) * .315f, .079};
    rod({7.715, .972, .143}, p, .024, steel);
    ell(p.x, p.y, .051, .081, .074, .095, ink);
  }
  B(7.709, .978, .515, .591, .574, .137, fabric(0x77787c), .064);
  B(7.762, .99, .626, .431, .472, .111, Mat(0xebe7df, 0, 0, 7), .047);
  box({7.954, .971, .936}, {.133, .551, .868}, fabric(0x464650), .062, {0, .11, 0});
  B(8.047, .926, 1.176, .128, .496, .579, fabric(0x343039), .056);
  for (int j : {-1, 1}) {
    B(7.789, .972 + j * .297, .646, .047, .039, .301, steel);
    B(7.716, .972 + j * .297, .794, .343, .082, .063, gray, .023);
  }
  fit(7.716, .883, .915, .883, 9.953, .914);
  B(9.953, .914, .485, .637, .684, .953, ceramic(white), .043);
  for (int i = 0; i < 3; i++)
    cyl({9.624f - i * .016f, .907, .447}, .239 - i * .033, .032,
        i == 0 ? metal(steel) : metal(i == 1 ? ink : 0x415062), {0, PI / 2, 0});
  B(9.602, .922, .832, .019, .551, .095, dark);
  B(9.348, .844, .348, .252, .451, .681, white, .048);
  B(9.348, .844, .694, .253, .451, .051, ink, .024);
  rod({9.753, .328, 2.258}, {9.753, 1.615, 2.258}, .018, metal(steel));
  for (int j : {-1, 1}) B(9.993, .953 + j * .635, 2.278, .578, .067, .063, white);
  int colors[] = {0xd1b497, 0x576b86, 0xdcd3bc, 0xe7e4dc, 0x96aba1, 0xc9bb9a, 0x5d677c, 0xe3ded7};
  for (int j = 0; j < 8; j++) {
    float y = .443 + j * .15, z = 1.76f + rnd() * .08;
    rod({9.75f, y, 2.24}, {9.75f, y, 2.09}, .009, steel);
    B(9.779, y, z, .429, .103, .716, fabric(colors[j]), .048);
    for (int i : {-1, 1})
      box({9.779f + i * .222f, y, z + .151f}, {.111, .104, .332}, fabric(colors[j]), .051,
          {0, -i * .34f, 0});
  }
}
void bedrooms() {
  group = Main;
  fit(2.082, 3.117, .911, .922, 3.036, 1.998);
  // Main suite. Headboard on the left when entering, desk and mirror opposite.
  B(3.036, 1.998, .648, .256, 2.094, 1.246, fabric(0x948c82), .106);
  B(4.164, 1.998, .247, 2.177, 1.991, .419, fabric(0x938a80), .115);
  B(4.168, 1.998, .521, 2.142, 1.947, .325, fabric(0xf1eee7), .105);
  for (int i : {-1, 1})
    box({3.541f, 1.991f + i * .478f, .764}, {.621, .834, .214}, fabric(0xeee9e2), .101,
        {0, .144f, .046f * i});
  B(4.62, 1.992, .739, 1.22, 1.923, .162, Mat(0xded8ce, 0, 0, 9), .08);
  for (int j = 0; j < 6; j++)
    B(4.221 + .196 * cosf(j * 2.4), 1.255 + j * .294, .829, .989 + .192 * rnd(), .519,
      .138 + .101 * rnd(), Mat(j % 2 ? 0xeae5dc : 0xe5e0d9, 0, 0, 9), .086, .486f * cosf(j * 2.1));
  box({4.819, 1.513, .948}, {.424, .741, .109}, fabric(0xc0ac98), .052, {.025, .007, .15});
  B(4.897, 1.614, 1.008, .368, .455, .044, fabric(0xba7357), .021, .324);
  C(2.972, 3.132, .762, .019, 1.52, ink);
  C(2.972, 3.132, .051, .085, .088, dark);
  B(3.004, 3.132, 1.026, .017, .027, .826, cream);
  fit(2.118, 1.956, .764, .819, 3.002, .578);
  B(3.002, .578, 1.231, .384, .512, 2.447, wood(cream));
  for (int j = 0; j < 6; j++) {
    B(3.223, .569, .224 + j * .389, .046, .487, .342, wood(0xb6a591));
    B(3.334, .578, .092 + j * .389, .348, .502, .036, wood(cream));
    bookpile(3.342, .585, .111 + j * .389, 6, .94);
  }
  bookpile(3.301, .867, .031, 11, .94);
  fit(4.682, 2.627, .779, .914, 5.983, 1.362);
  B(5.983, 1.362, .396, .545, 1.918, .762, wood(oak), .026);
  B(5.989, 1.362, .797, .614, 1.973, .064, wood(0xe3c397), .019);
  for (int i = 0; i < 4; i++) B(5.699, .647 + .48 * i, .451, .018, .469, .569, wood(0xd2ac80));
  for (int i = 0; i < 8; i++)
    bottle(5.991 + .115 * (i % 2), .761 + i * .118, .834,
           i % 3 == 1 ? pink
           : i % 3    ? white
                      : sea,
           .111 + rnd() * .146, .037);
  B(6.176, 1.328, 1.177, .067, .613, .688, wood(oak), .026);
  B(6.127, 1.328, 1.177, .025, .567, .637, metal(0xb7c1c8), .011);
  C(5.913, 2.725, .314, .165, .618, white);
  C(5.913, 2.725, .629, .143, .029, steel);
  C(5.913, 2.725, .781, .054, .316, ink);
  fit();
  group = DivY;
  wardrobe(2.736, 4.743, 1.572, .556, 3, -1);
  group = DivX;
  B(4.807, 4.628, 1.087, .061, .831, 2.172, wood(0xb2a799));
  B(4.756, 4.316, 1.021, .047, .171, .041, dark);
  // Secondary bedroom with yellow bed, mauve topper, patterned duvet, bay ledge and drawers.
  fit(1.055, 7.918, .894, .967, 1.419, 6.85);
  group = Main;
  B(1.419, 6.85, .582, 1.697, .187, 1.147, fabric(0x968e84), .092);
  B(1.419, 5.752, .228, 1.595, 2.049, .363, fabric(0xb4a591), .106);
  B(1.419, 5.717, .472, 1.584, 2.064, .288, fabric(0xffcf59), .116);
  B(1.397, 5.747, .634, 1.372, 1.655, .055, fabric(0xd38e98), .026);
  for (int i : {-1, 1})
    B(1.417 + i * .375, 6.473, .731, .685, .446, .174, Mat(0xd7a052, 0, 0, 10), .086, i * .088);
  for (int j = 0; j < 7; j++) {
    float x = 1.526f + .241f * sinf(j * 1.25f), y = 5.406 + j * .156f;
    B(x, y, .747 + .051 * cosf(j * 2.381f), .795, .413, .183,
      Mat(j % 2 ? 0xf6edd7 : 0xe6a73e, 0, 0, j % 3 ? 10 : 11), .09, j * .41);
  }
  B(1.228, 6.047, .705, .365, .251, .063, Mat(0xe8e3d3, 0, 0, 11), .029, .16);
  fit(.458, 5.483, .85, .837, .439, 4.856);
  B(.439, 4.856, .584, .552, .552, 1.166, ceramic(white), .015);
  for (int i = 0; i < 5; i++) {
    B(.727, 4.856, .135 + .222 * i, .037, .529, .216, ceramic(white), .009);
    ell(.764, 4.856, .142 + .222 * i, .044, .042, .045, oak);
  }
  bottle(.415, 4.81, 1.184, pink, .158);
  B(.568, 4.789, 1.285, .104, .128, .199, cream);
  fit();
  bookpile(1.32, 4.828, .571, 3, .86);
  C(1.922, 7.743, .186, .097, .36, cream);
  C(1.922, 7.743, .369, .083, .015, gray);
  group = DivX;
  B(2.347, 7.13, 1.332, .537, 1.548, 2.664, cream);
  for (int j = 0; j < 3; j++) {
    float y = 6.622 + j * .51;
    B(2.062, y, 1.327, .032, .504, 2.625, ceramic(white));
    B(2.04, y + .196, 1.104, .027, .016, .442, metal(trim));
  }
  group = DivY;
  B(3.168, 5.212, 1.075, .87, .053, 2.149, wood(0xb4a99d));
  B(2.892, 5.264, 1.049, .174, .048, .035, ink);
}
void bathroom() {
  group = Main;
  fit(4.398, 7.773, 1, .882, 5.445, 8.238);
  // Vanity, lit mirror edge, tiled shower quadrant and concealed-cistern WC.
  B(5.445, 8.238, .527, .956, .532, .581, 0x9b958a, .016);
  for (int j : {-1, 1}) B(5.446 + j * .231, 7.961, .526, .449, .037, .543, ceramic(0xb6b0a6));
  B(5.445, 8.222, .852, .994, .572, .103, ceramic(white), .041);
  ell(5.445, 8.171, .902, .661, .368, .039, 0xd5d8d7);
  ell(5.445, 8.17, .917, .439, .218, .023, 0xabb1b0);
  C(5.445, 8.167, .929, .031, .01, metal(gray));
  C(5.441, 8.397, 1.006, .028, .213, metal(steel));
  B(5.441, 8.332, 1.091, .045, .164, .055, metal(steel));
  group = South;
  B(5.44, 8.496, 1.699, .984, .105, 1.047, metal(steel), .019);
  B(5.44, 8.435, 1.704, .938, .033, .994, Mat(0xa0b5b9, 0, 0, 12));
  B(5.44, 8.432, 1.177, .942, .072, .028, Mat(0xfff3d0, 10, 3.67));
  group = Main;
  for (int i = 0; i < 3; i++)
    bottle(5.079 + i * .099, 8.333, .921, i ? 0xce9c83 : 0x6e6d7e, .18, .031);
  fit(3.249, 7.848, .934, .884, 4.342, 8.343);
  group = South;
  B(4.342, 8.343, 1.086, .763, .201, .074, stone);
  for (int i = 0; i < 5; i++)
    bottle(4.106 + i * .124, 8.331, 1.126, i % 2 ? white : 0x72625a, .192 + rnd() * .138);
  fit(2.69, 8.1, .921, .857, 3.8, 8.60);
  group = Main;
  C(4.006, 7.884, 1.497, .017, 1.445, metal(steel));
  B(4.228, 7.884, 2.216, .479, .033, .033, metal(steel));
  C(4.451, 7.884, 2.18, .143, .035, metal(gray));
  B(4.043, 7.894, 1.051, .094, .281, .073, metal(steel));
  B(3.993, 7.676, 1.51, .037, .041, .713, metal(steel));
  cyl({4.049, 7.676, 1.827}, .065, .039, metal(steel), {0, PI / 2, 0});
  // The arc sweeps from the near horizontal rail into the right-hand wall.
  const float cx = 4.426f, cy = 7.952f, r = .502f;
  for (float z : {.056f, 2.04f}) {
    group = Main;
    B(4.147, 7.45, z, .558, .041, .053, metal(steel));
    B(4.928, 8.246, z, .041, .598, .053, metal(steel));
    for (int j = 0; j < 24; j++) {
      float a = (j + .5f) * PI / 48;
      B(cx + r * sinf(a), cy - r * cosf(a), z, .035, .038, .054, metal(steel), .004, a);
    }
  }
  group = Glass;
  B(4.147, 7.45, 1.052, .554, .019, 1.97, 0xa1d3dd);
  B(4.928, 8.246, 1.052, .019, .594, 1.97, 0xa1d3dd);
  for (int j = 0; j < 24; j++) {
    float a = (j + .5f) * PI / 48;
    B(cx + r * sinf(a), cy - r * cosf(a), 1.053, .034, .014, 1.97, 0x9bc9d7, .001, a);
  }
  group = Main;
  for (float a : {0.f, .754f, .841f, 1.571f})
    C(cx + r * sinf(a), cy - r * cosf(a), 1.051, .017, 2.013, metal(steel));
  for (float a : {.668f, .948f})
    C(cx + .553 * sinf(a), cy - .553 * cosf(a), 1.065, .015, .453, metal(bronze));
  fit(2.69, 6.717, .933, .904, 3.8, 6.629);
  B(4.099, 6.629, .212, .434, .413, .419, ceramic(white), .122);
  ell(4.304, 6.629, .243, .622, .413, .421, ceramic(white));
  B(4.246, 6.629, .459, .687, .427, .105, ceramic(white), .05);
  B(4.247, 6.629, .521, .674, .419, .035, ceramic(white), .017);
  group = DivX;
  B(3.931, 6.665, 1.691, .189, .644, .036, metal(steel));
  B(4.01, 6.654, 1.433, .046, .434, .535, fabric(0x9da4aa), .022);
  group = Main;
  fit();
}
void lamps() {
  auto glow = [](float x, float y, float z, float r, int l, float strength, V tone) {
    light({x, y, z}, tone * strength, r, l, true);
  };
  V w = {1, .852, .69}, n = {1, .924, .838}, d = {.65, .76, 1.04};
  for (float x : {5.612f, 7.505f})
    for (float y : {2.594f, 4.843f, 7.208f}) glow(x, y, 2.394, .45, 1, .493, w);
  glow(6.452, 3.176, 2.336, .229, 7, 2.35, n);
  glow(6.52, 6.892, 2.45, .513, 1, .472, w);
  for (float y : {1.949f, 3.08f, 4.161f}) glow(2.393, y, 2.417, .437, 2, .803, w);
  glow(3.547, 3.028, 2.522, .221, 8, 2.118, n);
  glow(1.318, 6.52, 2.341, .231, 3, 2.892, w);
  for (float x : {5.12f, 5.912f}) glow(x, 9.186, 2.626, .217, 4, 1.281, n);
  for (float x : {3.29f, 4.38f})
    for (float y : {6.706f, 7.573f}) glow(x, y, 2.61, .178, 5, .654, n);
  glow(4.434, 7.811, 1.158, .296, 10, .433, w);
  glow(6.56, .848, 2.524, .217, 6, 2.23, n);
  glow(7.164, 8.61, 2.625, .19, 9, 1.08, n);
  glow(7.164, 9.76, 2.625, .193, 9, .995, n);
  glow(4.34, 5.67, 2.625, .193, 9, .86, n);
  glow(6.54, .237, 1.713, .746, 0, 2.192, d);
  glow(6.48, 1.656, 1.742, .743, 0, .83, d);
  glow(3.461, 1.437, 1.68, .824, 0, .659, d);
  glow(.969, 4.717, 1.749, .605, 0, 1.263, d);
}
void scene() {
  architecture();
  living();
  dining();
  kitchen();
  loggia();
  bedrooms();
  bathroom();
  lamps();
}
