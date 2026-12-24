/**
 * Cinnamon's own shader modes. Each body goes after the PRELUDE in shaders.ts,
 * so palette, noise, spectrum and finish() helpers are all available here.
 */

/**
 * Northern lights over a mountain lake: curtains of light that sway along the
 * sky, their rays reaching higher where the spectrum is louder, mirrored in
 * the still water below.
 */
const NORTHERN = `
const float SHORE = 0.24;

vec3 lights(vec2 p, float asp) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float t = u_time * (0.05 + 0.012 * fi);
    // The curtain's hem wanders; bunching x makes it look folded in depth.
    float x = p.x * (0.9 + 0.25 * fi) + fi * 5.3;
    float hem = 0.44 + 0.085 * fi
              + 0.10 * sin(x * 1.5 + t * 3.0 + fi)
              + 0.16 * (noise(vec2(x * 1.4 + t * 2.0, fi * 4.0)) - 0.5);
    float up = p.y - hem;
    float sp = spec(tri(p.x / asp * 0.5 + fi * 0.17) * 0.85);
    float bend = x + 0.10 * sin(p.y * 7.0 + t * 5.0 + fi);
    float rays = 0.35 + 0.65 * noise(vec2(bend * 13.0 + t * 9.0, fi * 3.0 + t * 2.0));
    rays *= 0.55 + 0.75 * noise(vec2(bend * 41.0 - t * 14.0, fi * 7.0));
    float tall = 0.07 + 0.20 * sp + 0.05 * u_bass;
    float veil = smoothstep(-0.018, 0.012, up) * exp(-max(up, 0.0) / tall);
    float patchy = smoothstep(0.25, 0.7, noise(vec2(x * 0.8 - t * 2.0, fi * 9.0 + t)));
    vec3 low = pal(fi * 0.13 + u_time * 0.008);
    vec3 high = pal(fi * 0.13 + 0.42 + u_time * 0.008);
    float climb = clamp(up / (tall * 2.2), 0.0, 1.0);
    col += (low * (1.0 - climb) * 1.25 + high * climb * 1.6) * veil * rays * patchy
         * (0.95 + 1.1 * sp + 0.4 * u_beat);
  }
  return col;
}

float stars(vec2 p) {
  vec2 g = p * 34.0;
  vec2 id = floor(g);
  float d = length(fract(g) - 0.25 - 0.5 * vec2(hash(id + 1.7), hash(id + 5.1))) / 34.0;
  float s = max(0.0011, 0.8 / u_res.y);
  float h = hash(id + 3.3);
  return step(0.82, hash(id)) * exp(-d * d / (s * s)) * (0.5 + 0.4 * sin(u_time * (0.7 + 2.0 * h) + h * 40.0));
}

float peaks(float x) {
  float a = 1.0 - abs(noise(vec2(x * 2.1, 3.0)) * 2.0 - 1.0);
  float b = 1.0 - abs(noise(vec2(x * 5.7, 8.0)) * 2.0 - 1.0);
  return 0.03 + 0.11 * a * a + 0.028 * b + 0.006 * noise(vec2(x * 40.0, 1.0));
}

void main() {
  vec2 p = gl_FragCoord.xy / u_res.y;
  float asp = u_res.x / u_res.y;
  bool water = p.y < SHORE;
  float deep = max(SHORE - p.y, 0.0);
  vec2 q = p;
  if (water) {
    q.y = SHORE + deep * 1.55;                      // foreshortened, so more sky fits in the lake
    q.x += (noise(vec2(p.x * 7.0, deep * 90.0 / (0.35 + deep * 4.0) - u_time * 0.7)) - 0.5) * (0.008 + deep * 0.16);
  }
  vec3 col = lights(q, asp);
  float ridge = peaks(q.x);
  float h = q.y - SHORE;
  float aa = 1.5 / u_res.y;
  float land = 1.0 - smoothstep(ridge - aa, ridge + aa, h);
  vec3 glow = pal(u_time * 0.008);
  col += stars(q) * (water ? 0.35 : 0.9);
  col += glow * exp(-h * 4.0) * 0.10 * (0.7 + u_energy);
  // Land is near black, its ridge faintly rimmed by the light above.
  vec3 rock = glow * exp(-(ridge - h) * 60.0) * (0.10 + 0.12 * u_bass);
  col = mix(col, rock, land);
  if (water) {
    col = col * 0.62 * exp(-deep * 1.6) + glow * 0.025;
    col += glow * exp(-deep * 160.0) * 0.18;        // mist along the shoreline
  }
  col *= 0.95 + 0.35 * u_energy;
  gl_FragColor = finishOver(col, max(land, water ? 0.75 : 0.35));
}
`;

/** A kaleidoscope centred on the artwork: folded, glowing lattice in eight mirrored wedges. */
const KALEIDO = `
void main() {
  float m = min(u_res.x, u_res.y);
  vec2 p = (gl_FragCoord.xy - u_focus.xy) / m;
  float R = u_focus.z / m;
  float r = length(p);
  float a = atan(p.y, p.x) + u_flow * 0.06;
  // Mirroring each wedge (rather than repeating it) leaves no seams.
  float wedge = PI / 8.0;
  a = abs(mod(a, wedge * 2.0) - wedge);
  vec2 q = r * vec2(cos(a), sin(a));
  q *= 1.5 + 0.25 * sin(u_time * 0.11) - 0.12 * u_beat;
  float px = 1.6 / m;
  float scale = 1.0;
  float turn = u_time * 0.07 + u_flow * 0.05;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    if (i >= u_oct + 1) break;
    q = abs(q) - vec2(0.30 + 0.05 * sin(turn + fi), 0.17 + 0.04 * cos(turn * 1.3 + fi));
    float c = cos(turn + fi * 0.7);
    float s = sin(turn + fi * 0.7);
    q = mat2(c, s, -s, c) * q * 1.32;
    scale *= 1.32;
    float sp = spec(fi / 6.0 * 0.85 + 0.03);
    // length() rather than abs(q.x): Direct3D's compiler loses that abs next to
    // the abs(q) above, and a negative distance blows the glow out to white.
    float bar = length(vec2(q.x, 0.0005)) / scale;
    float ring = abs(length(q) - 0.16 - 0.10 * sp) / scale;
    float w = max(0.0014 + 0.0022 * sp, px);
    vec3 tint = pal(fi * 0.17 + r * 0.45 - u_time * 0.02);
    float kb = bar / w;
    float kr = ring / w;
    col += tint * (exp(-kb * kb) * 0.45 + exp(-bar / 0.016) * 0.16) * (0.35 + 1.1 * sp);
    col += mix(tint, vec3(1.0), 0.35) * (exp(-kr * kr) * 0.75 + exp(-ring / 0.02) * 0.20) * (0.3 + 1.2 * sp);
  }
  float x = r / max(R, 0.01);
  col *= smoothstep(0.75, 1.15, x) * 0.8 + 0.2;     // quieter behind the cover
  col *= smoothstep(1.35, 0.35, r);
  col *= 0.75 + 0.45 * u_energy + 0.4 * u_beat;
  gl_FragColor = finish(col);
}
`;

/** Hex cells: nearest centre (xy) and offset from it (zw), for a grid one unit across. */
const HEX = `
vec4 hexCell(vec2 p) {
  vec2 s = vec2(1.0, 1.7320508);
  vec2 a = floor(p / s) + 0.5;
  vec2 b = floor((p - s * 0.5) / s) + 1.0;
  vec2 da = p - a * s;
  vec2 db = p - b * s;
  return dot(da, da) < dot(db, db) ? vec4(a * s, da) : vec4(b * s, db);
}
// 0 at a cell's centre, 0.5 on its edge.
float hexDist(vec2 p) {
  p = abs(p);
  return max(p.x, dot(p, vec2(0.5, 0.8660254)));
}
`;

/**
 * Ferrofluid: a pool of glossy black liquid around the artwork, seen from
 * above, that rises into magnetic spikes. Bass drives the spikes by the cover
 * and the highs those at the rim; the palette is only seen in reflections.
 */
const FERRO = `
float liquid(vec2 p) {                              // p in focus radii
  float r = length(p);
  float an = abs(atan(p.y, p.x)) / PI;
  float pool = 2.35 + 0.16 * u_bass + 0.10 * sin(an * 9.0 + u_time * 0.6)
             + 0.22 * spec(an * 0.8);
  float dome = 1.0 - smoothstep(pool - 0.9, pool, r);
  vec2 g = p * 2.5 + vec2(sin(u_time * 0.23), cos(u_time * 0.19)) * 0.5;
  vec4 c = hexCell(g);
  float d = length(c.zw);
  float s = spec(clamp((length(c.xy) / 2.5 - 0.6) / 1.5, 0.0, 1.0) * 0.85);
  float cone = max(0.0, 1.0 - d / 0.60);
  float spike = cone * sqrt(cone);
  float wobble = 0.8 + 0.2 * sin(u_time * 2.0 + hash(c.xy) * 30.0);
  return dome * 0.55 + spike * dome * (0.22 + 1.25 * s + 0.25 * u_beat) * wobble;
}

void main() {
  float R = max(u_focus.z, 20.0);
  vec2 p = (gl_FragCoord.xy - u_focus.xy) / R;
  float r = length(p);
  vec3 glow = pal(u_time * 0.02);
  vec3 col = glow * exp(-max(r - 2.2, 0.0) * 2.2) * 0.14 * (0.6 + u_bass + 0.5 * u_beat);
  float solid = 0.0;
  if (r < 3.2) {
    float e = 0.012;
    float h = liquid(p);
    vec2 grad = vec2(liquid(p + vec2(e, 0.0)) - h, liquid(p + vec2(0.0, e)) - h) / e;
    vec3 n = normalize(vec3(-grad * 0.62, 1.0));
    solid = smoothstep(0.02, 0.10, h);
    // Reflections of soft coloured lights circling overhead.
    vec3 ref = reflect(vec3(0.0, 0.0, -1.0), n);
    float around = atan(ref.y, ref.x);
    float tilt = 1.0 - ref.z;
    float bands = pow(0.5 + 0.5 * sin(around + u_time * 0.35), 4.0);
    vec3 env = pal(tri(around / (2.0 * PI)) * 0.6 + u_time * 0.02) * bands * smoothstep(0.03, 0.6, tilt) * 0.85;
    vec3 l1 = normalize(vec3(cos(u_time * 0.3), sin(u_time * 0.3), 1.1));
    vec3 l2 = normalize(vec3(-0.7, 0.8, 0.9));
    float s1 = pow(max(dot(ref, l1), 0.0), 26.0);
    float s2 = pow(max(dot(ref, l2), 0.0), 60.0);
    vec3 gloss = env + mix(pal(u_time * 0.02 + 0.25), vec3(1.0), 0.35) * s1 * 0.8 + vec3(1.0) * s2 * 0.9;
    float rim = exp(-abs(h - 0.09) * 22.0);
    gloss += glow * rim * 0.45 * (0.6 + 0.8 * u_bass);
    col = mix(col, gloss * (0.8 + 0.4 * u_energy) + glow * 0.012, solid);
  }
  gl_FragColor = finishOver(col, solid);
}
`;

/**
 * Honeycomb tiles, each following its own slice of the spectrum. Every beat
 * (u_rip, see Visualizer.trackRipples) sends a wave of lit tiles outward.
 */
const HIVE = `
uniform vec4 u_rip[8];   // angle, distance (focus radii), age (s), strength (0 = unused)

void main() {
  float m = min(u_res.x, u_res.y);
  float size = m * 0.075;
  vec2 p = (gl_FragCoord.xy - u_focus.xy) / size;
  vec4 c = hexCell(p);
  float d = hexDist(c.zw);
  float px = 1.0 / size;
  float R = max(u_focus.z, 20.0);
  vec2 at = c.xy * size / R;                        // the tile's centre in focus radii
  float far = length(at);
  float h = hash(floor(c.xy * 7.0) + 11.0);

  float s = spec(h * 0.85);
  float lit = s * (0.4 + s) * (0.35 + 0.9 * noise(c.xy * 0.35 + u_time * 0.25)) * 1.5;
  vec3 wave = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 b = u_rip[i];
    if (b.w <= 0.0) continue;
    float k = (length(at - vec2(cos(b.x), sin(b.x)) * b.y * 0.5) - b.z * 2.4) / 0.38;
    wave += pal(b.x / (2.0 * PI)) * exp(-k * k) * b.w * exp(-b.z * 1.0);
  }
  vec3 tint = pal(far * 0.12 + h * 0.18 - u_time * 0.02);
  // Tiles have a gap round them and rise a little as they light up.
  float power = clamp(lit + dot(wave, vec3(0.5)), 0.0, 1.5);
  float edge = 0.455 - 0.03 * (1.0 - min(power, 1.0));
  float face = 1.0 - smoothstep(edge - px, edge + px, d);
  float line = exp(-abs(d - edge) / max(0.018, px));
  vec3 col = (tint * lit + wave * 1.3) * face * (0.45 + 0.9 * smoothstep(0.0, 0.5, d));
  col += (tint * (0.16 + 0.7 * lit) + wave) * line;
  col += mix(tint, vec3(1.0), 0.6) * line * power * 0.30;
  col *= smoothstep(6.5, 1.0, far) * 0.85 + 0.15;
  col *= 0.8 + 0.4 * u_energy;
  gl_FragColor = finish(col);
}
`;

/**
 * Under the surface: shafts of sunlight, caustics rippling overhead, bubbles
 * and plankton, and kelp swaying in silhouette on the sea bed.
 */
const DEEPSEA = `
float caustic(vec2 p, float t) {
  vec2 w = vec2(noise(p * 1.3 + t), noise(p * 1.3 + 7.7 - t)) * 1.5;
  float a = 1.0 - abs(noise(p * 2.0 + w + t * 0.6) * 2.0 - 1.0);
  float b = 1.0 - abs(noise(p * 3.1 - w - t * 0.5 + 4.0) * 2.0 - 1.0);
  return pow(a, 6.0) + pow(b, 7.0) * 0.7;
}

void main() {
  vec2 p = gl_FragCoord.xy / u_res.y;
  float asp = u_res.x / u_res.y;
  float t = u_time * 0.25;
  vec3 sea = pal(u_time * 0.006);
  vec3 sun = mix(pal(u_time * 0.006 + 0.2), vec3(1.0), 0.45);
  vec3 col = sea * sea * mix(0.05, 0.55, smoothstep(0.0, 1.05, p.y)) + sea * 0.03;

  // Light shafts fanning out from a sun above the frame.
  vec2 src = vec2(asp * (0.5 + 0.12 * sin(u_time * 0.05)), 1.55);
  vec2 v = p - src;
  float ang = v.x / max(-v.y, 0.05);
  float shaft = noise(vec2(ang * 7.0 + t * 0.7, t * 0.5)) * noise(vec2(ang * 17.0 - t * 0.9, 5.0 + t * 0.3));
  float reach = exp(-(1.0 - p.y) * (2.4 - 1.1 * u_energy));
  col += sun * smoothstep(0.12, 0.75, shaft) * reach * (0.55 + 0.6 * u_bass + 0.3 * u_beat);

  // Caustics on the underside of the surface, flattened toward it.
  float roof = max(1.12 - p.y, 0.06);
  vec2 cp = vec2((p.x - asp * 0.5) / roof * 0.55, 0.9 / roof);
  col += sun * caustic(cp, t) * smoothstep(0.62, 1.0, p.y) * (0.35 + 0.55 * u_mid + 0.3 * u_beat);

  // Bubbles and plankton: near ones are rings, far ones specks.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float scale = 5.0 + fk * 6.0;
    vec2 g = p;
    g.y -= u_flow * (0.10 - 0.025 * fk);
    g.x += sin(p.y * 6.0 + u_time * 0.8 + fk * 2.0) * 0.012;
    g = g * scale + fk * 17.0;
    vec2 id = floor(g);
    float h = hash(id);
    float live = smoothstep(h - 0.06, h + 0.06, 0.22 + 0.35 * u_energy);
    if (live <= 0.0) continue;
    vec2 off = (fract(g) - (0.25 + 0.5 * vec2(hash(id + 2.1), hash(id + 6.4)))) / scale;
    float rad = (0.004 + 0.010 * hash(id + 9.0)) * (1.0 - 0.28 * fk);
    float d = length(off);
    float w = max(rad * 0.16, 1.0 / u_res.y);
    float ring = exp(-(d - rad) * (d - rad) / (w * w));
    float fill = 1.0 - smoothstep(rad - w, rad, d);
    float glint = exp(-length(off - vec2(-0.35, 0.4) * rad) / (rad * 0.22));
    col += sun * (ring * 0.45 + fill * 0.07 + glint * 0.7) * live * (0.35 + 0.65 * p.y) * (1.0 - 0.2 * fk);
  }

  // Kelp in two rows, swaying more toward the tips; taller where it's louder.
  float solid = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float cols = 6.0 + fk * 4.0;
    float sway = (sin(u_time * 0.7 + p.x * 2.0 + fk) * 0.05 + 0.02 * sin(u_time * 1.3 + p.y * 9.0)) * p.y * 1.6;
    float gx = (p.x - sway) * cols + fk * 0.37;
    float id = floor(gx);
    float h = hash(vec2(id, 4.0 + fk));
    float tall = (0.12 + 0.24 * h) * (0.85 + 0.45 * spec(h * 0.7)) * (1.0 + 0.25 * fk);
    float along = p.y / tall;
    float x = (fract(gx) - 0.3 - 0.4 * hash(vec2(id, 9.0))) / cols;
    float side = x + 0.008 * sin(p.y * 38.0 + h * 20.0);
    // A stem with leaves alternating left and right up its length.
    float leaf = pow(abs(sin(p.y * 46.0 + h * 9.0 + (x > 0.0 ? PI * 0.5 : 0.0))), 2.0);
    float wide = (0.004 + 0.021 * leaf) * smoothstep(1.0, 0.55, along);
    float body = (1.0 - smoothstep(wide - 0.002, wide + 0.002, abs(side))) * step(along, 1.0);
    float bed = 1.0 - smoothstep(-0.003, 0.003, p.y - 0.035 - 0.03 * noise(vec2(p.x * 3.0 + fk * 5.0, 2.0)) - fk * 0.012);
    body = max(body, bed);
    col = mix(col, sea * sea * (0.035 + 0.05 * fk), body * (1.0 - 0.25 * fk));
    solid = max(solid, body);
  }
  col *= 0.9 + 0.3 * u_energy;
  gl_FragColor = finishOver(col, max(solid, 0.8));
}
`;

/**
 * A record spinning behind the artwork, which sits where the label goes. The
 * grooves carry the spectrum from the bass at the rim to the highs inside,
 * and catch the light the way real vinyl does.
 */
const VINYL = `
void main() {
  float R = max(u_focus.z, 20.0);
  vec2 p = gl_FragCoord.xy - u_focus.xy;
  float r = length(p) / R;                          // in focus radii
  float px = 1.3 / R;
  float a = atan(p.y, p.x);
  float disc = 2.25;
  float spin = u_time * 3.49;                       // 33 1/3 rpm
  vec2 dir = p / max(length(p), 1.0);
  vec2 rd = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * dir;  // a direction fixed to the record

  float on = 1.0 - smoothstep(disc - px, disc + px, r);
  vec3 c1 = pal(u_time * 0.015);
  vec3 c2 = pal(u_time * 0.015 + 0.4);

  // The room: a pool of colour behind the record and the spectrum round its rim.
  float an = abs(a) / PI;
  float s = spec(an * 0.9);
  float out1 = max(r - disc, 0.0);
  vec3 col = c1 * exp(-out1 * 2.4) * (0.14 + 0.18 * u_bass + 0.12 * u_beat);
  col += pal(an * 0.6 + u_time * 0.02) * exp(-out1 / (0.03 + 0.30 * s)) * (0.25 + 0.95 * s);

  float inner = 0.72;
  float t = clamp((r - inner) / (disc - 0.06 - inner), 0.0, 1.0);  // 0 inside .. 1 at the rim
  float level = spec((1.0 - t) * 0.85);
  // Fine grooves fade to their average once they're thinner than a pixel.
  float freq = 46.0;
  float fine = mix(0.5 + 0.5 * cos(r * freq * 2.0 * PI), 0.5, smoothstep(0.2, 0.5, px * freq));
  float press = noise(vec2(r * 60.0, 1.0)) * 0.6 + noise(rd * 3.0 + r * 24.0) * 0.4;
  float track = tri(t * 2.5 + 0.02);
  float gap = 1.0 - smoothstep(0.012, 0.035, track);     // the quiet bands between songs
  float groove = (0.35 + 0.65 * fine) * (0.55 + 0.45 * press) * (1.0 - 0.75 * gap);

  // Two broad highlights, opposite each other, wavering slightly as it turns.
  float wob = 0.05 * sin(spin + r * 2.0) + 0.02 * noise(rd * 5.0 + r * 9.0);
  float sheen = pow(abs(cos(a - 0.85 + wob)), 22.0) + 0.45 * pow(abs(cos(a + 0.75 - wob)), 46.0);
  vec3 lightCol = mix(pal(r * 0.35 + u_time * 0.015), vec3(1.0), 0.25);
  vec3 wax = lightCol * sheen * groove * (0.55 + 0.5 * u_energy);
  wax += pal(t * 0.7 + u_time * 0.02) * groove * level * level * (0.55 + 0.45 * u_beat);
  wax += c2 * 0.018;
  float lip = (r - disc + 0.03) / 0.012;
  wax += lightCol * exp(-lip * lip) * (0.12 + 0.6 * sheen);

  // The label, for when there's no artwork over it.
  float lab = 1.0 - smoothstep(0.62 - px, 0.62 + px, r);
  float mark = smoothstep(0.02, 0.0, abs(r - 0.52)) * 0.5 + smoothstep(0.3, 0.9, rd.x) * 0.35 * step(0.16, r);
  vec3 label = mix(c1, c2, 0.5 + 0.5 * rd.y) * (0.45 + mark);
  label *= smoothstep(0.045 - px, 0.045 + px, r);
  wax = mix(wax, label, lab);

  col = mix(col, wax, on);
  gl_FragColor = finishOver(col, on);
}
`;

/**
 * Falling code. Columns stream down at their own speeds, each as bright as its
 * slice of the spectrum, with a white-hot leading glyph and characters that
 * keep changing in the trail.
 */
const MATRIX = `
// A made-up character: strokes on a 5x6 grid, chosen by the seed.
float glyph(vec2 f, float seed) {
  vec2 g = (f - vec2(0.14, 0.10)) / vec2(0.72, 0.80) * vec2(5.0, 6.0);
  if (g.x < 0.0 || g.y < 0.0 || g.x >= 5.0 || g.y >= 6.0) return 0.0;
  vec2 c = floor(g);
  // Whole rows and columns read as strokes; single dots add the hooks.
  float row = step(0.70, hash(vec2(c.y, seed))) * step(0.12, hash(vec2(c.x + 9.0, seed + c.y)));
  float col = step(0.72, hash(vec2(c.x + 20.0, seed + 3.0))) * step(0.15, hash(vec2(c.y + 31.0, seed)));
  float dot1 = step(0.93, hash(c + seed * 1.7));
  return max(max(row, col), dot1);
}

void main() {
  float cell = max(u_res.y / 27.0, 11.0);
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float size = cell * (1.0 - 0.42 * fk);
    vec2 q = gl_FragCoord.xy / vec2(size * 0.72, size);
    vec2 id = floor(q);
    vec2 f = fract(q);
    float rows = u_res.y / size;
    float x = id.x * size * 0.72 / u_res.x;
    float s = spec(tri(x) * 0.88);
    // Two streams per column, so there's always something falling.
    for (int j = 0; j < 2; j++) {
      float fj = float(j);
      float h = hash(vec2(id.x, 3.0 + fk * 7.0 + fj * 13.0));
      float run = rows * (1.25 + 0.6 * h);
      float head = floor(u_flow * (7.0 + 11.0 * h) * (1.0 - 0.3 * fk) + h * run * 3.0);
      float behind = mod(id.y + head, run);         // rows since the head passed (y is up)
      float len = 8.0 + 16.0 * hash(vec2(id.x, 8.0 + fj));
      float trail = exp(-behind / len * 2.6);
      float change = floor(u_time * (0.6 + 3.0 * hash(id + 5.0)) + hash(id) * 9.0);
      float ch = glyph(f, hash(id + fj * 3.0 + change * 0.37) * 50.0 + 1.0);
      float lead = 1.0 - step(0.5, behind);
      vec3 tint = pal(x * 0.35 + u_time * 0.015 + fk * 0.25);
      float power = (0.45 + 1.5 * s + 0.25 * u_beat) * (1.0 - 0.6 * fk);
      col += (tint * trail * power + mix(tint, vec3(1.0), 0.8) * lead * (0.45 + 0.8 * power)) * ch;
      // Soft glow round the head.
      vec2 away = (f - 0.5) * vec2(0.72, 1.0);
      col += tint * lead * exp(-dot(away, away) * 7.0) * 0.28 * power;
    }
  }
  col *= 0.9 + 0.35 * u_energy;
  gl_FragColor = finish(col);
}
`;

export const ORIGINALS: Record<string, string> = {
  northern: NORTHERN,
  kaleido: KALEIDO,
  ferro: HEX + FERRO,
  hive: HEX + HIVE,
  deepsea: DEEPSEA,
  vinyl: VINYL,
  matrix: MATRIX,
};
