/**
 * Scenes in the style of the PlayStation consoles' own screens: their
 * shapes, light and movement, in the artwork's colours.
 *
 * Fan-made tributes, written from scratch: no Sony code, images or sounds are
 * used. PlayStation, PS2, PS3, PS4, PS5 and XMB are trademarks of Sony
 * Interactive Entertainment, and all rights in the original designs are
 * Sony's.
 *
 * Each body goes after the PRELUDE in shaders.ts.
 */

const SCREEN = `
// A cover colour made to work as a scene's main colour: lifted when it's nearly
// black, held down when it's so pale that white details would vanish into it.
vec3 backdrop(vec3 c) {
  c *= max(1.0, 0.55 / max(max(c.r, max(c.g, c.b)), 0.02));
  return c * min(1.0, 0.56 / max(dot(c, vec3(0.299, 0.587, 0.114)), 0.02));
}

// Unlike finish(), these fill the screen with their exact colours: nothing
// shows through, and text areas are shaded instead of cut out.
vec4 screen(vec3 col) {
  // A touch of noise, or the long gradients band.
  col += (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 200.0;
  return vec4(clamp(col, 0.0, 1.0) * mix(0.30, 1.0, protect(gl_FragCoord.xy)) * u_intensity, 1.0);
}
`;

/** The cover itself, in miniature: its own colours, where they sit on it. */
const COVER = `
uniform sampler2D u_art;                            // 8x8, top row first
uniform float u_artMix;                             // 0 without a cover

vec3 richer(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return max(mix(vec3(l), c, 1.3), 0.0);
}

// The cover blurred smooth (a cubic B-spline in four reads); plain filtering
// would show the 8x8 grid. p runs 0..1 from the bottom left.
vec3 coverSoft(vec2 p) {
  vec2 s = vec2(p.x, 1.0 - p.y) * 8.0 - 0.5;
  vec2 f = fract(s);
  s -= f;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0 + w1;
  vec2 a = (s - 0.5 + w1 / g0) / 8.0;
  vec2 b = (s + 1.5 + w3 / (1.0 - g0)) / 8.0;
  return richer(mix(mix(texture2D(u_art, b).rgb, texture2D(u_art, vec2(a.x, b.y)).rgb, g0.x),
                    mix(texture2D(u_art, vec2(b.x, a.y)).rgb, texture2D(u_art, a).rgb, g0.x), g0.y));
}

// The scene's own wash of the main colour, with the cover's colours laid over
// it where they sit on the cover, drifting a little.
vec3 coverWash(vec3 wash, vec2 p, float t) {
  vec3 c = coverSoft(p + 0.05 * vec2(sin(p.y * 4.0 + t), cos(p.x * 4.0 - t * 0.8)));
  return mix(wash, c, 0.72 * u_artMix);
}

// The cover's colour at a point as light: full brightness, part white.
vec3 coverLight(vec2 p, vec3 plain, float white) {
  vec3 c = richer(texture2D(u_art, vec2(p.x, 1.0 - p.y)).rgb) + 0.02;
  c /= max(c.r, max(c.g, c.b));
  return mix(plain, mix(c, vec3(1.0), white), u_artMix);
}
`;

/**
 * PS2 startup: falling slowly toward a field of pale blocks, seen from
 * straight above, with haze in the cover's colours glowing up from the
 * middle and small coloured lights darting about. Block heights
 * follow the spectrum, and each block takes the colour the cover has where it
 * stands, so together they make a loose mosaic of it.
 */
const PS2 = `
const float TOP = 5.6;                              // no block is taller than this
const float HALF_W = 0.41;

float blockHeight(vec2 id) {
  float h = hash(id + 3.7);
  if (h < 0.24) return -20.0;                       // a gap in the field
  float k = hash(id + 9.1);
  return min(0.2 + 3.4 * k * k + 1.9 * spec(hash(id + 5.9) * 0.8) + 0.25 * u_beat * k, TOP);
}

// Kept inside its cell, but off its middle, so the gaps don't line up.
vec2 blockAt(vec2 id) {
  return id + 0.5 + 0.16 * (vec2(hash(id + 21.3), hash(id + 33.9)) - 0.5);
}

vec3 lightAt(float i, float t) {
  float a = t * (0.75 + 0.11 * i) + i * 2.4;
  return vec3(1.9 * sin(a) + 0.5 * sin(a * 2.7 + i), 1.25 * sin(a * 1.31 + i * 1.7), 0.7 * sin(a * 0.9 + i));
}

// One colour from each quarter of the cover, kept bright enough to read as light.
vec3 lightColor(float i) {
  vec3 c = i < 1.0 ? u_p1 : i < 2.0 ? u_p2 : i < 3.0 ? u_p3 : u_p0;
  c /= max(max(c.r, max(c.g, c.b)), 0.05);
  return coverLight(vec2(0.28 + 0.44 * mod(i, 2.0), i < 2.0 ? 0.72 : 0.28), c, 0.15);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  float spin = 0.18 + u_time * 0.025;
  vec2 ruv = vec2(cos(spin) * uv.x - sin(spin) * uv.y, sin(spin) * uv.x + cos(spin) * uv.y);
  vec2 travel = vec2(u_time * 0.06 + u_flow * 0.07, u_time * 0.04);
  vec3 ro = vec3(travel.x, 9.4 + 0.5 * sin(u_time * 0.15) - 0.25 * u_bass, travel.y);
  vec3 rd = normalize(vec3(ruv.x + 1e-4, -0.92, ruv.y + 1e-4));

  // Haze far below, brightest in the middle.
  vec2 screenPos = gl_FragCoord.xy / u_res;
  vec3 glow = coverWash(backdrop(u_p0), screenPos, u_time * 0.2);
  float mist = fbm(uv * 3.2 + vec2(u_time * 0.05, -u_time * 0.03));
  float well = exp(-dot(uv, uv) * 5.5);
  vec3 haze = glow * well * (0.25 + 1.35 * mist) * (0.75 + 0.7 * u_bass + 0.3 * u_beat);
  vec3 col = haze;

  float t0 = (ro.y - TOP) / -rd.y;
  vec2 cell = floor(ro.xz + rd.xz * t0);
  vec2 dir = sign(rd.xz);
  vec2 inv = 1.0 / rd.xz;
  vec2 next = (cell + 0.5 + 0.5 * dir - ro.xz) * inv;
  for (int i = 0; i < 16; i++) {
    vec2 mid = blockAt(cell);
    vec2 c = mid - ro.xz;
    vec2 near = (c - HALF_W * dir) * inv;
    vec2 far = (c + HALF_W * dir) * inv;
    float h = blockHeight(cell);
    float roofT = (h - ro.y) / rd.y;
    float sideT = max(near.x, near.y);
    float hit = max(sideT, roofT);
    if (hit < min(far.x, far.y)) {
      vec3 p = ro + rd * hit;
      vec2 q = p.xz - mid;
      float px = 1.2 * hit / u_res.y;
      float grain = 0.85 + 0.30 * noise(p.xz * 5.0 + hash(cell) * 40.0);
      float tone = 0.72 + 0.40 * hash(cell + 14.2);
      float high = clamp(h / TOP, 0.0, 1.0);
      // Where the block's top is on screen, for its piece of the cover.
      vec2 w = c / (ro.y - h) * 0.92;
      vec2 at = vec2(cos(spin) * w.x + sin(spin) * w.y, -sin(spin) * w.x + cos(spin) * w.y);
      vec3 piece = coverSoft(clamp(at * u_res.y / u_res + 0.5, 0.0, 1.0));
      vec3 pale = mix(mix(vec3(0.72), backdrop(u_p0), 0.16), piece * 1.35 + 0.08, 0.72 * u_artMix);
      vec3 face;
      if (roofT >= sideT) {
        float e = HALF_W - max(max(q.x, -q.x), max(q.y, -q.y));
        face = pale * tone * grain * (0.22 + 0.78 * high);
        face += vec3(0.52) * (1.0 - smoothstep(0.0, px * 1.5 + 0.012, e)) * 0.30 * high;
      } else {
        // The sides drop away into the dark, one pair lit more than the other.
        float down = h - p.y;
        float lit = near.x > near.y ? (dir.x > 0.0 ? 0.62 : 0.34) : (dir.y > 0.0 ? 0.46 : 0.26);
        face = pale * tone * grain * lit * (0.22 + 0.78 * high) * exp(-down * 0.62);
        face += glow * 0.60 * well * (1.0 - exp(-down * 0.5)) * (0.5 + 0.6 * u_bass);
      }
      for (int k = 0; k < 4; k++) {
        float fk = float(k);
        vec3 l = lightAt(fk, u_time);
        vec3 d = vec3(ro.x + l.x, 5.9 + l.z * 0.4, ro.z + l.y) - p;
        face += lightColor(fk) * 0.20 / (1.0 + dot(d, d) * 2.5);
      }
      // Blocks low in the well sink into the haze.
      col = mix(haze * 0.8, face, clamp(exp(-(TOP - p.y) * 0.16) + 0.1, 0.0, 1.0));
      break;
    }
    if (next.x < next.y) { cell.x += dir.x; next.x += dir.x * inv.x; }
    else { cell.y += dir.y; next.y += dir.y * inv.y; }
  }
  col += haze * 0.30;
  col *= 1.0 - 0.55 * smoothstep(0.35, 1.0, length(uv * vec2(0.8, 1.0)));

  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    vec3 c = lightColor(fk);
    vec2 last = vec2(0.0);
    for (int j = 0; j < 10; j++) {
      float fj = float(j);
      vec3 l = lightAt(fk, u_time - fj * 0.07);
      vec2 w = l.xy / (3.5 - l.z) * 0.92;
      vec2 at = vec2(cos(spin) * w.x + sin(spin) * w.y, -sin(spin) * w.x + cos(spin) * w.y);
      if (j == 0) {
        float r = length(uv - at);
        float kr = r / 0.0060;
        col += mix(c, vec3(1.0), 0.55) * exp(-kr * kr) * 1.2 + c * exp(-r / (0.018 + 0.020 * u_beat)) * 0.60;
      } else {
        vec2 ba = at - last;
        vec2 pa = uv - last;
        float along = dot(pa, ba) / max(dot(ba, ba), 1e-6);
        float age = 1.0 - (fj - 1.0 + clamp(along, 0.0, 1.0)) / 9.0;
        float kt = length(pa - ba * along) / 0.0024;
        col += c * exp(-kt * kt) * age * age * 0.60 * step(0.0, along) * step(along, 1.0);
      }
      last = at;
    }
  }
  gl_FragColor = screen(col);
}
`;

/**
 * PS3 menu: the cover's colours, washed from deep to bright, with a thin white ribbon of fine
 * strands twisting across it and dust hanging close by. The ribbon is a
 * surface seen nearly edge-on, drawn as slices through its depth, so it
 * brightens by itself where it folds.
 */
const PS3 = `
// Height of the ribbon at x (screen heights) and depth z, and how fast that changes with z.
vec2 ribbon(float x, float z, float t) {
  float a = z * 2.7 + x * 2.0 + t * 0.55;
  float b = z * 5.2 - x * 2.9 + t * 0.40;
  float lift = 0.045 * sin(x * 2.7 - t * 0.62) + 0.030 * sin(x * 1.25 + t * 0.33 + 1.0);
  return vec2(lift + 0.040 * sin(a) + 0.011 * sin(b), 0.108 * cos(a) + 0.0572 * cos(b));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.y;
  float asp = u_res.x / u_res.y;
  float ex = uv.x / asp;
  float t = u_time * 0.35 + u_flow * 0.40;

  // Deep at the top left, bright at the bottom right, like the console's blue.
  vec3 bright = backdrop(u_p0);
  vec3 wash = mix(mix(bright, backdrop(u_p1), 0.35), bright, ex);
  float light = smoothstep(0.0, 1.0, ex * 0.34 + (1.0 - uv.y) * 0.66);
  vec3 col = coverWash(wash, vec2(ex, uv.y), t * 0.5) * mix(0.24, 1.0, light);

  float sp = (spec(tri(ex) * 0.8) + spec(tri(ex) * 0.8 + 0.04)) * 0.5;
  float swell = 0.95 + 0.75 * u_bass + 0.20 * u_beat;
  float body = 0.0;
  float strands = 0.0;
  vec4 tint = vec4(0.0);                            // the slices' colours, by how much each shows
  for (int i = 0; i < 26; i++) {
    float z = (float(i) + 0.5) / 26.0;
    vec2 s = ribbon(uv.x, z, t);
    float y = 0.50 + s.x * swell + (sp - 0.25) * 0.035 * sin(z * PI);
    float slope = max(s.y, -s.y) * swell / 26.0;
    float th = max(slope * 1.15, 0.0016);           // as thick as the gap to the next slice
    float q = (uv.y - y) / th;
    float h = hash(vec2(float(i), 4.0));
    float part = exp(-q * q) / (26.0 * th) * (0.70 + 0.6 * h);
    body += part;
    // Some slices show as hairlines, coming and going along the ribbon.
    float k = (uv.y - y) / max(0.0011, 0.8 / u_res.y);
    float strand = exp(-k * k) * step(0.55, h) * (0.5 + 0.5 * sin(uv.x * (1.5 + 2.0 * h) + h * 40.0 - t * 0.6));
    strands += strand;
    // Each slice carries its own row of the cover across the screen.
    tint += vec4(coverLight(vec2(ex, z), vec3(1.0), 0.42), 1.0) * (part * 0.021 + strand * 0.26 + 1e-5);
  }
  float shine = 0.80 + 0.45 * u_energy + 0.25 * u_beat;
  float a = body * 0.021 * shine;
  a = a / (1.0 + a * 0.55) + strands * 0.26 * shine;
  // Its brightest folds still burn white.
  vec3 silk = mix(tint.rgb / tint.a, vec3(1.0), smoothstep(0.55, 1.25, a));
  col = mix(col, silk, clamp(a, 0.0, 0.93));

  // Dust: small even points in a loose belt round the ribbon, drifting slowly along it.
  float belt = 0.50 + 0.03 * sin(uv.x * 2.1 - t * 0.5);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float scale = 17.0 + fk * 6.0;
    float ang = 0.4 + fk * 0.9;
    vec2 p = vec2(uv.x - t * (0.030 + 0.016 * fk), uv.y + 0.012 * sin(uv.x * 3.0 + t + fk));
    vec2 c = vec2(cos(ang) * p.x - sin(ang) * p.y, sin(ang) * p.x + cos(ang) * p.y) * scale + fk * 31.0;
    vec2 id = floor(c);
    float h = hash(id);
    float d = length(fract(c) - 0.15 - 0.7 * vec2(hash(id + 1.7), hash(id + 5.3))) / scale;
    float size = max(0.0011 + 0.0011 * hash(id + 8.1), 0.8 / u_res.y);
    float off = (uv.y - belt) / (0.105 + 0.05 * u_bass);
    float tw = 0.5 + 0.5 * sin(u_time * (1.0 + 2.6 * h) + h * 50.0);
    float kd = d / size;
    float dot1 = exp(-kd * kd) * step(0.30, hash(id + 12.7)) * exp(-off * off) * tw * tw;
    col = mix(col, coverLight(vec2(hash(id + 3.3), hash(id + 6.6)), vec3(1.0), 0.45), clamp(dot1 * (0.75 + 1.0 * u_treble), 0.0, 1.0));
  }
  gl_FragColor = screen(col);
}
`;

/**
 * PS4 menu: a rich wash of the cover's colours with broad bundles of fine
 * light sweeping through it in long shallow curves, and a few faint outlined
 * shapes adrift.
 */
const PS4 = `
// Distance to one of four outlines about r in size: circle, square, triangle, cross.
float outline(vec2 p, float r, float kind) {
  if (kind < 1.0) return abs(length(p) - r);
  vec2 a = max(p, -p);
  if (kind < 2.0) return abs(max(a.x, a.y) - r * 0.86);
  if (kind < 3.0) return abs(max(a.x * 0.866 + p.y * 0.5, -p.y) - r * 0.55);
  vec2 d = vec2(p.x + p.y, p.x - p.y) * 0.7071;
  return min(length(vec2(d.x, max(max(d.y, -d.y) - r, 0.0))),
             length(vec2(d.y, max(max(d.x, -d.x) - r, 0.0))));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.y;
  float asp = u_res.x / u_res.y;
  float ex = uv.x / asp;
  float t = u_time * 0.16 + u_flow * 0.22;

  vec3 bright = backdrop(u_p0);
  float rise = smoothstep(0.0, 1.0, uv.y);
  vec3 wash = coverWash(mix(mix(bright, backdrop(u_p1), 0.30), bright, rise), vec2(ex, uv.y), t);
  vec3 col = wash * mix(0.42, 0.82, rise);
  col += wash * 0.24 * exp(-length(vec2(ex - 0.68, (uv.y - 0.78) * 0.8)) * 2.6) * (0.8 + 0.5 * u_energy);
  vec3 ice = mix(bright, vec3(1.0), 0.55);

  // A few shapes, far back.
  vec2 g = uv * 2.3 + vec2(0.0, -u_time * 0.035);
  vec2 id = floor(g);
  float h = hash(id + 2.0);
  if (h > 0.62) {
    vec2 q = fract(g) - 0.5 - 0.3 * vec2(hash(id + 1.3) - 0.5, hash(id + 4.9) - 0.5);
    float a = (hash(id + 7.7) - 0.5) * 1.4 + u_time * 0.10 * (hash(id + 3.1) - 0.5);
    q = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y);
    float d = outline(q, 0.055 + 0.03 * hash(id + 2.2), floor(hash(id + 5.5) * 4.0)) / 2.3;
    float kd = d / 0.0024;
    vec3 c = coverLight(vec2(hash(id + 6.1), hash(id + 8.3)), ice, 0.45);
    col += c * (exp(-kd * kd) * 0.20 + exp(-d / 0.010) * 0.06) * (0.5 + 0.5 * sin(u_time * 0.4 + h * 30.0))
         * (0.8 + 0.8 * u_mid);
  }

  float sp = spec(tri(ex) * 0.75);
  float shine = 0.75 + 0.55 * u_energy + 0.25 * u_beat;
  for (int b = 0; b < 2; b++) {
    float fb = float(b);
    float fan = 0.115 + 0.05 * u_bass + 0.03 * fb;
    float glow = 0.0;
    float lines = 0.0;
    vec4 tint = vec4(0.0);
    for (int i = 0; i < 18; i++) {
      float z = (float(i) + 0.5) / 18.0;
      float x = uv.x - 0.5 * asp;
      // A long dip through the middle; each strand swings a little out of step
      // with the next, so the bundle fans open and closes again.
      float ph = z * 1.9 + fb * 2.6;
      float s1 = x * 1.25 + t * (0.55 - 0.9 * fb) + ph;
      float s2 = x * 2.3 - t * 0.45 + ph * 1.6;
      float y = 0.47 - fb * 0.06 + 0.085 * x * x * (1.0 - 1.5 * fb)
              + fan * sin(s1) + 0.035 * sin(s2) + (sp - 0.2) * 0.05 * z;
      float slope = (fan * 1.9 * cos(s1) + 0.1064 * cos(s2)) / 18.0;
      float th = max(max(slope, -slope) * 1.1, 0.0020);
      float q = (uv.y - y) / th;
      float r = hash(vec2(float(i), 3.0 + fb));
      float part = exp(-q * q) / (18.0 * th) * (0.6 + 0.8 * r);
      glow += part;
      float k = (uv.y - y) / max(0.0013, 0.8 / u_res.y);
      float line = exp(-k * k) * step(0.45, r) * (0.5 + 0.5 * sin(x * (1.2 + 1.8 * r) + r * 40.0 + t));
      lines += line;
      // Each strand carries its own row of the cover, the second bundle's upside down.
      tint += vec4(coverLight(vec2(ex, fb < 0.5 ? z : 1.0 - z), ice, 0.35), 1.0) * (part * 0.014 + line * 0.16 + 1e-5);
    }
    float a = glow * 0.017;
    a = a / (1.0 + a * 0.7);
    col += tint.rgb / tint.a * (a * 0.80 + lines * 0.16) * shine * (1.0 - 0.45 * fb);
  }
  gl_FragColor = screen(col);
}
`;

/**
 * PS5 welcome screen: near-black, soft light falling in from the upper left
 * onto a faint wash of the cover, and sparse specks in its colours drifting by
 * at every distance, some sharp and some well out of focus.
 */
const PS5 = `
void main() {
  vec2 uv = gl_FragCoord.xy / u_res.y;
  float asp = u_res.x / u_res.y;
  float ex = uv.x / asp;
  float t = u_time * 0.5 + u_flow * 0.55;

  vec3 main0 = backdrop(u_p0);
  vec3 second = backdrop(u_p1);
  vec2 at = vec2(ex, uv.y);
  vec3 wash = coverWash(mix(second, main0, 0.55 + 0.45 * smoothstep(0.15, 0.75, uv.y)), at, t * 0.4);
  // The cover is only just there in the dark, and clearer where the light falls.
  vec3 col = mix(vec3(0.050), wash * 0.30, 0.85) * mix(1.0, 0.75, ex);
  // Light from the top left corner in wide, slow shafts, and a fainter pool below it.
  vec2 v = vec2(ex, 1.0 - uv.y) + vec2(0.10, 0.12);
  float ang = atan(v.y, v.x);
  float shaft = 0.62 + 0.55 * noise(vec2(ang * 5.0 + u_time * 0.04, u_time * 0.05)) * (0.6 + 0.5 * u_mid);
  col += mix(vec3(0.38), wash * 0.95, 0.80) * exp(-dot(v, v) * 3.6) * shaft * (0.95 + 0.35 * u_bass);
  vec2 low = vec2(ex + 0.02, uv.y * 0.9 + 0.05);
  col += mix(vec3(0.15), wash * 0.45, 0.80) * exp(-dot(low, low) * 5.0) * (0.85 + 0.4 * u_energy);
  float smoke = fbm(vec2(uv.x * 1.4 - t * 0.05, uv.y * 1.9 + t * 0.03));
  col *= 0.80 + 0.42 * smoke;

  vec3 tint = mix(main0 / max(max(main0.r, max(main0.g, main0.b)), 0.05), vec3(1.0), 0.35);
  vec3 white = vec3(1.0, 0.98, 0.96);
  // The specks carry the cover's colour from wherever they drift.
  tint = coverLight(at, tint, 0.18);
  float push = 0.75 + 0.8 * u_energy + 0.45 * u_beat;
  for (int k = 0; k < 7; k++) {
    float fk = float(k);
    float far = fk / 6.0;                           // 0 close to the viewer .. 1 far
    float scale = 3.0 + fk * fk * 0.85;
    float turn = 0.3 + fk * 0.87;
    vec2 p = uv + vec2(-t * (0.052 - 0.033 * far), -t * 0.016 * (1.0 - 0.5 * far));
    p += 0.045 * vec2(sin(uv.y * 3.0 + t * 0.4 + fk), sin(uv.x * 2.4 - t * 0.33 + fk * 1.7));
    vec2 g = vec2(cos(turn) * p.x - sin(turn) * p.y, sin(turn) * p.x + cos(turn) * p.y) * scale + fk * 19.0;
    vec2 id = floor(g);
    float h = hash(id);
    // They gather in a loose drift low and to the right, and are rare elsewhere.
    float drift = uv.y - 0.36 - 0.10 * sin(uv.x * 1.7 - t * 0.12);
    float crowd = 0.07 + 0.46 * exp(-drift * drift * 22.0) * smoothstep(0.10, 0.75, ex);
    float on = smoothstep(h - 0.05, h + 0.05, crowd * (0.75 + 0.5 * u_energy));
    if (on <= 0.0) continue;
    float d = length(fract(g) - 0.22 - 0.56 * vec2(hash(id + 1.9), hash(id + 6.3))) / scale;
    float blur = hash(id + 8.8);
    float size = mix(0.0042, 0.0013, sqrt(far)) * (0.7 + 0.8 * hash(id + 4.4));
    float tw = 0.35 + 0.65 * (0.5 + 0.5 * sin(u_time * (0.6 + 1.7 * h) + h * 60.0));
    vec3 tone = mix(tint, white, step(0.66, hash(id + 2.6)));
    if (blur > 0.62 && far < 0.75) {
      // Out of focus: a dim disc, a little brighter toward its edge.
      float rad = size * (2.4 + 2.2 * blur);
      float disc = 1.0 - smoothstep(rad * 0.72, rad, d);
      col += tone * disc * (0.13 + 0.10 * smoothstep(rad * 0.3, rad * 0.8, d)) * tw * on * push;
    } else {
      float kd = d / max(size, 0.8 / u_res.y);
      col += tone * (exp(-kd * kd) * 0.95 + exp(-kd * 0.75) * 0.13) * tw * on * push * (1.0 - 0.35 * far);
    }
  }
  gl_FragColor = screen(col);
}
`;

export const CONSOLES: Record<string, string> = {
  ps2: SCREEN + COVER + PS2,
  xmb: SCREEN + COVER + PS3,
  ps4: SCREEN + COVER + PS4,
  ps5: SCREEN + COVER + PS5,
};
