// The game's surface materials, light and air, rewritten for WebGL 2.
// Distances are metres. x is east, y is up and z is south.

/// Light, shadow and air, shared by everything in the scene.
export const common = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2DShadow;
uniform vec3 uEye;
uniform float uTime, uFogEnd;
uniform sampler2D uSky;
uniform sampler2DShadow uSunNear, uSunFar, uSunRider;
uniform vec4 uNear, uFar, uRider;                 // centre x and z, half width, on or off
uniform vec2 uShadowSize;
const vec3 L = vec3(-0.7380, 0.5348, 0.4118);
const vec3 SUN = vec3(2.161, 1.567, 0.966);
const vec3 SKY_LOW = vec3(0.153, 0.151, 0.170), SKY_HIGH = vec3(0.326, 0.425, 0.644);
float sat(float x) { return clamp(x, 0.0, 1.0); }

// Shadow maps look along the sun. Depth holds the height of whatever is in the way.
vec2 along(vec3 p) { return p.xz + vec2(1.38, -0.77) * p.y; }
float sampleShade(sampler2DShadow map, vec4 box, vec3 p, float lift, float size) {
  vec2 uv = (along(p) - box.xy) / box.z * 0.5 + 0.5;
  float z = 0.5 - (p.y + lift) / 400.0;
  vec2 t = vec2(0.75 / size);
  return 0.25 * (texture(map, vec3(uv + vec2(-t.x, -t.y), z)) + texture(map, vec3(uv + vec2(t.x, -t.y), z))
               + texture(map, vec3(uv + vec2(-t.x, t.y), z)) + texture(map, vec3(uv + vec2(t.x, t.y), z)));
}
/// 1 in full sun, 0 in shade.
float sunlight(vec3 p, vec3 n) {
  float light = 1.0;
  vec2 q = along(p);
  vec2 a = abs(q - uNear.xy) / uNear.z, b = abs(q - uFar.xy) / uFar.z;
  float near = max(a.x, a.y), far = max(b.x, b.y);
  float useNear = uNear.w * (1.0 - smoothstep(0.82, 0.96, near));
  if (far < 1.0 && useNear < 1.0) light = mix(sampleShade(uSunFar, uFar, p + n * uFar.z * 0.0011, uFar.z * 0.0007, uShadowSize.y), 1.0, smoothstep(0.85, 0.99, far));
  if (useNear > 0.0) light = mix(light, sampleShade(uSunNear, uNear, p + n * 0.05, 0.03, uShadowSize.x), useNear);
  if (uRider.w > 0.0) {
    vec2 c = abs(q - uRider.xy) / uRider.z;
    if (max(c.x, c.y) < 0.98) light = min(light, sampleShade(uSunRider, uRider, p + n * 0.012, 0.012, 512.0));
  }
  return light;
}
vec3 skylight(vec3 n) { return mix(SKY_LOW, SKY_HIGH, 0.5 + 0.5 * n.y); }

const float PI = 3.14159265;
vec2 skyUV(vec3 d) {
  // Turned so that the bright part of the picture stands over the sun.
  return vec2(fract(atan(d.x, -d.z) / (2.0 * PI) + 0.336), 0.5 + asin(clamp(d.y, -1.0, 1.0)) / PI);
}
vec3 skyAt(vec3 d) { return textureLod(uSky, skyUV(d), 0.0).rgb; }
/// What a pane or a wet surface mirrors: sky, then a soft line of buildings, then ground.
vec3 around(vec3 d, float blur) {
  vec3 sky = textureLod(uSky, skyUV(vec3(d.x, max(d.y, 0.03), d.z)), blur).rgb;
  float roof = 0.16 + 0.05 * sin(atan(d.z, d.x) * 9.0) + 0.03 * sin(atan(d.z, d.x) * 23.0);
  float stripe = 0.5 + 0.5 * sin(atan(d.z, d.x) * 31.0);
  vec3 street = mix(vec3(0.115, 0.105, 0.095), vec3(0.235, 0.17, 0.125), stripe) * (0.8 + 0.5 * sat(dot(d.xz, -L.xz)));
  vec3 c = mix(street, sky, smoothstep(roof - 0.03, roof + 0.05, d.y));
  return mix(c, vec3(0.13, 0.125, 0.12), smoothstep(0.0, -0.12, d.y));
}
/// Air between the eye and the scene: blue away from the sun, gold towards it.
vec3 air(vec3 c, vec3 p) {
  vec3 ray = p - uEye; float d = length(ray); ray /= d;
  float near = 0.5 + 0.5 * dot(ray, L), near3 = near * near * near, glare = near3 * near3 * near;
  float a = (1.0 - exp(-d * 0.0042)) * sat(1.15 - 1.6 * max(0.0, ray.y));
  vec3 haze = mix(vec3(0.50, 0.62, 0.76), vec3(1.08, 0.80, 0.50), glare);
  c = mix(c, haze * (0.72 + 0.5 * glare), a * (0.20 + 0.36 * glare) * mix(1.0, 0.6, smoothstep(40.0, 160.0, uEye.y)));
  float f = sat((d - 90.0) / (uFogEnd - 90.0));
  return mix(c, mix(vec3(0.485, 0.578, 0.673), vec3(0.95, 0.77, 0.56), 0.5 * glare), f * f);
}
`;

const noise = /* glsl */`
float cellValue(vec2 id, vec2 salt, float gain) { return fract(sin(dot(id, salt)) * gain); }
// Average neighbouring grains once they are smaller than a pixel, so that they do not flicker.
float grainCell(vec2 pos, float span, vec2 salt, float gain) {
  if (span >= 2.25) return 0.5;
  return mix(cellValue(mod(floor(pos), 4096.0), salt, gain), 0.5, smoothstep(0.85, 2.25, span));
}
vec2 patchOffset(vec2 id) { return fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453); }
float flagTone(vec2 id) { return fract(sin(dot(id, vec2(68.3, 17.1))) * 2357.2); }
float rowTone(float x, float row, float span) {
  float u = x + 0.5 * row, offset = fract(u) - 0.5;
  vec2 id = vec2(floor(u), row);
  return mix(flagTone(id), flagTone(id + vec2(sign(offset), 0)), sat(0.5 - (0.5 - abs(offset)) / span));
}
vec2 bandCoverage(vec2 edge, vec2 span, float radius) {
  return clamp(0.5 + (radius - edge) / span, 0.0, 1.0) - clamp(0.5 - (radius + edge) / span, 0.0, 1.0);
}
`;

export const townVertex = /* glsl */`
in vec4 a0;            // tile position in steps, colour row
in vec4 a1;            // finish coordinates in steps, packed normal
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uTile;
uniform sampler2D uPalette;
#ifdef CAR
in vec4 iPlace;        // position, colour
in vec4 iTurn;         // forward x and z, slope along and across
in float iPlate;
flat out float vPlate;
flat out vec3 vSeat;
#endif
out vec3 vP, vN, vColour;
out vec2 vFinish;
flat out int vMat;
void main() {
  vec4 row = texelFetch(uPalette, ivec2(int(a0.w) & 63, int(a0.w) >> 6), 0);
  vColour = row.rgb * row.rgb;
  vMat = int(row.a * 255.0 + 0.5);
  vFinish = a1.xy / 512.0;
  float n = a1.z < 0.0 ? a1.z + 65536.0 : a1.z, hi = floor(n / 256.0), lo = n - hi * 256.0;
  vec2 o = vec2(lo > 127.0 ? lo - 256.0 : lo, hi > 127.0 ? hi - 256.0 : hi) / 127.0;
  vec3 normal = vec3(o.x, 1.0 - abs(o.x) - abs(o.y), o.y);
  if (normal.y < 0.0) normal.xz = (1.0 - abs(normal.zx)) * vec2(normal.x < 0.0 ? -1.0 : 1.0, normal.z < 0.0 ? -1.0 : 1.0);
  normal = normalize(normal);
  vec3 p = a0.xyz / 512.0;
#ifdef CAR
  vec2 u = iTurn.xy, w = vec2(-u.y, u.x);
  p = vec3(iPlace.x + u.x * p.x + w.x * p.z, iPlace.y + p.y + iTurn.z * p.x + iTurn.w * p.z, iPlace.z + u.y * p.x + w.y * p.z);
  normal = normalize(vec3(u.x * normal.x + w.x * normal.z, normal.y, u.y * normal.x + w.y * normal.z));
  if (row.r * 255.0 < 1.5 && row.b * 255.0 < 3.5 && row.g * 255.0 < 2.5) {
    vec3 paint = mod(floor(vec3(iPlace.w / 65536.0, iPlace.w / 256.0, iPlace.w)), 256.0) / 255.0;
    vColour = paint * paint;
  }
  vPlate = iPlate; vSeat = iPlace.xyz;
#else
  p += uTile;
#endif
  vP = p; vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

/// Scan layers: 0 road, 1 path, 2 lawn, 3 leaf litter, 4 old brick, 5 house brick, 6 render, 7 stone, 8 tiles, 9 slates, 10 bark, 11 timber.
export const townFragment = /* glsl */`
uniform sampler2DArray uScan, uRelief;
uniform sampler2D uTurf, uGroundTown, uGroundCentre;
uniform float uReach;                             // shortens material detail on small devices
in vec3 vP, vN, vColour;
in vec2 vFinish;
flat in int vMat;
out vec4 outColour;
vec3 scanGround(float layer, vec2 uv, vec2 dx, vec2 dy, float mean) {
  // Two offset copies hide the repeat of the scan.
  float k = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(uv.x * 0.73 + 1.7 * sin(uv.y * 0.41)) * cos(uv.y * 0.57 + uv.x * 0.19));
  vec2 b = vec2(uv.y, -uv.x) + vec2(0.37, 0.61);
  vec3 c = mix(textureGrad(uScan, vec3(uv, layer), dx, dy).rgb, textureGrad(uScan, vec3(b, layer), vec2(dx.y, -dx.x), vec2(dy.y, -dy.x)).rgb, k);
  vec2 r = textureGrad(uRelief, vec3(uv, layer), dx, dy).rg * 2.0 - 1.0;
  return vec3(c.g / mean, r * (1.0 - 0.6 * k));
}
#define FETCH(l, uv, dx, dy) textureGrad(uScan, vec3(uv, l), dx, dy)
void main() {
  int mat = vMat & 127;
  bool ground = vMat >= 128;
  vec3 p = vP, toEye = uEye - p;
  float dist = length(toEye) , detailDist = dist * uReach;
  vec3 view = -toEye / dist;
  vec3 dpdx = dFdx(p), dpdy = dFdy(p);
#ifdef FAR
  vec3 N = normalize(cross(dpdx, dpdy));
#else
  vec3 N = normalize(vN);
#endif
  if (dot(view, N) > 0.0) N = -N;
  vec3 base = vColour, col = base, bump = vec3(0.0), shine = vec3(0.0);
  float gloss = 0.0, gain = 0.0, multiply = 1.0;
  vec2 dx = dpdx.xz, dy = dpdy.xz;
  float foot = max(length(dpdx), length(dpdy));
  vec3 an = abs(N);
  if (ground) {
    multiply = max(abs(p.x), abs(p.z)) < 127.0 ? texture(uGroundCentre, p.xz / 256.0 + 0.5).r : texture(uGroundTown, p.xz / vec2(3200.0, 2304.0) + 0.5).r;
    multiply = mix(1.0, multiply, smoothstep(0.6, 0.9, N.y));
  }
#ifndef FAR
  float fade = 1.0 - smoothstep(9.0, 40.0, detailDist);
  vec2 flatUV = an.y > 0.8 ? p.xz : vec2(an.x > an.z ? p.z : p.x, p.y);
  float grit = grainCell(flatUV * 48.0, foot * 48.0, vec2(12.9898, 78.233), 4375.5453);
  col *= 1.0 + fade * (grit - 0.5) * (an.y > 0.8 ? 0.24 : 0.06);
#else
  float fade = 0.0, grit = 0.5;
#endif

  if (mat == ${35}) {                                                          // hedges and ivy
    float dapple = sin(flat_(p, an).x * 8.6 + sin(flat_(p, an).y * 13.0)) * cos(flat_(p, an).y * 11.8 + flat_(p, an).x * 7.0);
    float leaves = grainCell(flat_(p, an) * 13.0, foot * 13.0, vec2(23.79, 37.22), 3547.1);
    col *= 0.84 + 0.23 * dapple * (1.0 - smoothstep(0.1, 0.5, foot)) + (leaves - 0.5) * 0.68;
  } else if (mat == 27 && an.y < 0.15) {                                      // plain window panes
    vec3 ray = reflect(view, N);
    float grazing = pow(1.0 - abs(dot(view, N)), 3.0);
    col = mix(col * 0.57, around(ray, 2.0), 0.24 + grazing * 0.52);
  } else if (mat == 34) {                                                     // timber
#ifndef FAR
    vec3 fibre = texture(uScan, vec3(vFinish * vec2(2.0, 1.42), 11.0)).rgb / vec3(0.1537, 0.1295, 0.1015);
    col = base * clamp(0.1 + 0.9 * fibre, 0.12, 2.4);
#endif
  } else if (mat == 33) {                                                     // weathered stone with lichen
    vec3 axis = an.y > 0.8 ? vec3(1, 0, 0) : normalize(vec3(N.z, 0, -N.x)), down = cross(N, axis);
    vec2 st = vec2(dot(p, axis), dot(p, down)), sx = vec2(dot(dpdx, axis), dot(dpdx, down)), sy = vec2(dot(dpdy, axis), dot(dpdy, down));
    float fine = FETCH(1.0, st * 0.54, sx * 0.54, sy * 0.54).g, broad = FETCH(1.0, st * 0.08, sx * 0.08, sy * 0.08).g;
    float strength = 1.0 - smoothstep(14.0, 45.0, detailDist), pale = smoothstep(0.26, 0.36, broad * 0.74 + fine * 0.26);
    vec3 aged = col * clamp(0.78 + 2.6 * (fine - 0.23) + 2.4 * (broad - 0.23), 0.29, 1.47);
    col = mix(col, mix(aged, vec3(0.48, 0.46, 0.4), pale * 0.72), strength);
  } else if (mat >= 29 && mat <= 32 && an.y < 0.05) {                         // brick, render and stone walls
    float reach = mat == 32 ? 115.0 : 72.0;
#ifndef FAR
    if (detailDist < reach) {
      vec2 tangent = normalize(vec2(N.z, -N.x));
      tangent *= sign(abs(tangent.x) > abs(tangent.y) ? tangent.x : tangent.y);
      float run = dot(p.xz, tangent);
      vec2 span = mat == 29 ? vec2(2.645, 3.276) : mat == 30 ? vec2(2.30, 2.34) : mat == 32 ? vec2(2.41, 1.76) : vec2(2.0);
      vec3 mean = mat == 29 ? vec3(0.1264, 0.0511, 0.0201) : mat == 30 ? vec3(0.3587, 0.2354, 0.1676) : mat == 32 ? vec3(0.11253, 0.08119, 0.06128) : vec3(0.6806, 0.6518, 0.6291);
      float layer = float(mat - 25);
      vec2 uv = vec2(run, -p.y) / span, wx = vec2(dot(dpdx.xz, tangent), -dpdx.y) / span, wy = vec2(dot(dpdy.xz, tangent), -dpdy.y) / span;
      vec3 tex = FETCH(layer, uv, wx, wy).rgb / mean;
      vec2 relief = textureGrad(uRelief, vec3(uv, layer), wx, wy).rg;
      float detail = 1.0 - smoothstep(mat == 32 ? 55.0 : 29.0, reach, detailDist);
      float stains = sin(run * 1.73 + sin(p.y * 1.59)) * cos(p.y * 0.98 + sin(run * 0.51));
      float grain = dot(tex, vec3(0.57, 0.32, 0.11));
      vec3 pigment = mix(vec3(grain), tex, mat == 29 ? 0.56 : 0.79);
      float strength = mat == 29 ? 0.78 : mat == 30 ? 0.84 : 1.27;
      col = base * max(vec3(0.15), 1.0 + detail * ((min(pigment, 3.3) - 1.0) * strength + 0.093 * stains));
      if (mat == 32) {
        vec2 id = floor(vec2(run / 0.55 + 0.5 * floor(p.y / 0.22), p.y / 0.22));
        float weather = fract(sin(dot(id, vec2(73.3, 39.7))) * 1437.8) - 0.5;
        vec3 pale = mix(base, vec3(dot(base, vec3(0.3, 0.6, 0.1))), 0.40);
        col = mix(base, pale, detail) * clamp(1.0 + detail * (0.95 * (grain - 1.0) + 0.044 * stains + 0.11 * weather - 0.09), 0.29, 1.56);
        col += detail * vec3(0.022, 0.008, -0.010) * weather;
      } else if (mat != 31) {
        float lime = mat == 29 ? smoothstep(0.35, 1.8, tex.b - tex.r) : 0.0, grey = dot(col, vec3(0.32, 0.56, 0.12));
        col = mix(col, vec3(grey), detail * (mat == 29 ? 0.21 : 0.14));
        col = mix(col, vec3(0.385, 0.321, 0.25), lime * 0.52 * detail);
      }
      float damp = 1.0 - smoothstep(0.06, 0.94, -vFinish.y + 0.16 * stains + 0.12 * grain), loss = mat == 29 ? 0.48 : 0.31;
      col *= mix(vec3(1), vec3(1.0 - loss, 1.0 - loss * 0.7, 1.0 - loss * 0.65), damp * detail);
      if (mat == 30) {
        float joint = smoothstep(1.08, 1.49, tex.g) * smoothstep(0.05, 0.34, tex.g - tex.r);
        col = mix(col, vec3(0.38, 0.30, 0.215), joint * 0.68 * detail);
      }
      vec2 s = (relief * 2.0 - 1.0) * detail;
      bump = vec3(tangent.x * s.x, -s.y, tangent.y * s.x);
    }
#endif
  } else if (mat == 26) {                                                     // ribbed metal roofs
    float run = dot(p.xz, an.x > an.z ? vec2(-0.2325, 0.9726) : vec2(0.9726, 0.2325));
    float rib = abs(fract(run * 4.2) - 0.5);
    col *= 1.0 - 0.2 * fade * smoothstep(0.29, 0.46, rib);
  } else if (mat == 25) {                                                     // thatch
    vec2 uv = vec2(dot(p.xz, vec2(-0.855, -0.518)), p.y);
    col *= vec3(0.86, 0.88, 0.90) * (0.29 + texture(uScan, vec3(uv * vec2(2.4, 0.44), 11.0)).r + texture(uScan, vec3(uv * 0.21, 11.0)).r * 0.47 + 0.23 * grit * fade);
  } else if (mat >= 18 && mat <= 20 && an.y > 0.29 && an.y < 0.998) {          // tiled and slated roofs
    vec3 up = N.y < 0.0 ? -N : N, across = normalize(vec3(up.z, 0, -up.x)), down = cross(across, up);
    float pitch = length(up.xz);
    bool clay = mat == 18;
    vec2 metres = vec2(dot(p, across), -p.y / pitch);
    vec2 strip = clay ? vec2(591, 1195) : vec2(278, 1556), extent = clay ? vec2(2.15, 1.386) : vec2(4.81, 4.554);
    vec2 st = metres / extent; float run = fract(st.y);
    st.x += patchOffset(vec2(floor(st.y), 8.0)).x;
    st.y = (strip.x + run * strip.y) / 2048.0;
    vec2 density = vec2(1.0, strip.y / 2048.0) / extent;
    vec2 sx = vec2(dot(dpdx, across), dot(dpdx, down)) * density, sy = vec2(dot(dpdy, across), dot(dpdy, down)) * density;
    float strength = 1.0 - smoothstep(42.0, 160.0, detailDist);
    vec3 b = base;
    if (clay) b *= mix(vec3(0.81, 1.10, 1.15), vec3(0.55, 1.29, 1.77), smoothstep(0.095, 0.22, FETCH(7.0, metres * 0.21, sx * 0.21 / density, sy * 0.21 / density).r));
    col = b;
#ifndef FAR
    if (strength > 0.0) {
      vec3 scan = FETCH(clay ? 8.0 : 9.0, st, sx, sy).rgb;
      vec2 relief = textureGrad(uRelief, vec3(st, clay ? 8.0 : 9.0), sx, sy).rg;
      vec3 reference = vec3(0.162, 0.156, 0.138);
      if (clay) reference = mix(vec3(0.236, 0.204, 0.126), vec3(0.349, 0.31, 0.118), smoothstep(0.05, 0.38, run)) + vec3(0.018, -0.017, 0.005) * smoothstep(0.54, 0.94, run);
      vec3 relative = scan / reference; float value = dot(relative, vec3(0.54, 0.36, 0.1));
      vec3 tint = mix(vec3(value), relative, clay ? 0.29 : 0.72);
      if (clay) {
        vec2 local = metres / vec2(0.169, 0.099), sp = sqrt(sx * sx + sy * sy) * vec2(12.72, 24.0);
        float tone = rowTone(local.x, floor(local.y), max(sp.x, 0.001));
        b *= 1.0 + (tone - 0.5) * (1.0 - smoothstep(0.27, 0.92, max(sp.x, sp.y))) * vec3(0.78, 0.47, 0.34);
      }
      col = b * mix(vec3(1), clamp(tint, 0.16, 2.4), strength * (clay ? 0.87 : 0.91));
      vec2 s = (relief * 2.0 - 1.0) * strength;
      bump = (across * s.x + down * s.y) * 0.82;
    }
#endif
    if (mat == 20) col *= mix(vec3(1), mix(vec3(0.76, 0.81, 0.87), vec3(1.79, 1.85, 1.55), smoothstep(0.06, 0.27, FETCH(7.0, p.xz * 0.29, dx * 0.29, dy * 0.29).r)), strength);
    gloss = clay ? 12.0 : 26.0; gain = clay ? 0.55 : 1.0;
  } else if (mat == 21) {                                                     // bark
    if (fade > 0.0) {
      float w = smoothstep(0.19, 0.81, an.x);
      vec3 scan = mix(texture(uScan, vec3(vec2(p.x, -p.y) / 2.15, 10.0)).rgb, texture(uScan, vec3(vec2(p.z, -p.y) / 2.15, 10.0)).rgb, w);
      vec2 r = texture(uRelief, vec3(vec2(mix(p.x, p.z, w), -p.y) / 2.15, 10.0)).rg * 2.0 - 1.0;
      bump = fade * mix(vec3(r.x, -r.y, 0), vec3(0, -r.y, r.x), w) * 0.85;
      col = mix(col, scan * vec3(0.68, 0.71, 0.63), fade);
    }
  } else if (N.y > 0.7 || mat == 1) {                                         // the ground, with grass on steep banks too
    float strength = 1.0 - smoothstep(18.0, 56.0, detailDist);
    float blotch = sin(p.x * 0.51 + sin(p.z * 0.83)) * cos(p.z * 0.38 + sin(p.x * 1.52));
    if (mat == 1) {                                                           // grass
      vec2 q = (p.xz + vec2(1550.0, 1100.0)) / vec2(3100.0, 2240.0);
      float inside = step(0.0, min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)));
      vec2 drift = vec2(sin(p.x * 3.1 + p.z), cos(p.z * 2.7 - p.x * 1.8)) * 0.61 / vec2(6200.0, 4480.0);
      float zone = texture(uTurf, q + drift).r;
      float leaf = smoothstep(0.68, 0.96, zone) * inside, wild = mix(0.35, smoothstep(0.31, 0.55, zone), inside) * (1.0 - leaf);
      float variation = sin(p.x * 0.42 + sin(p.z * 0.57)) * cos(p.z * 0.27 + p.x * 0.31);
      col = mix(mix(vec3(0.123, 0.194, 0.047), vec3(0.184, 0.211, 0.064), wild), vec3(0.122, 0.127, 0.045), leaf) * (1.0 + variation * 0.18);
      col *= 1.0 + 0.10 * sin(p.x * 0.031 + 2.0 * sin(p.z * 0.017)) * cos(p.z * 0.043);
      strength = 1.0 - smoothstep(22.0, 60.0, detailDist);
      if (strength > 0.0) {
        vec3 scan = scanGround(2.0, p.xz / 2.51, dx / 2.51, dy / 2.51, 0.123);
        if (leaf > 0.0) scan = mix(scan, scanGround(3.0, p.xz * 0.5, dx * 0.5, dy * 0.5, 0.247), leaf);
        col *= 1.0 + strength * clamp((scan.x - 1.0) * 1.32, -0.85, 1.55);
        bump = vec3(scan.y, 0, scan.z) * strength * 0.84;
      }
    } else if (mat == 22) {                                                   // cut and painted grass
      col = base;
      strength = 1.0 - smoothstep(22.0, 60.0, detailDist);
      if (strength > 0.0) {
        vec3 tuft = scanGround(2.0, p.xz / 1.94, dx / 1.94, dy / 1.94, 0.123);
        col *= 1.0 + strength * clamp((tuft.x - 1.0) * 0.6, -0.46, 0.72);
        bump = vec3(tuft.y, 0, tuft.z) * strength * 0.6;
      }
    } else if (mat == 24) {                                                   // stubble fields
      vec2 plot = vec2(p.x * 0.992 + p.z * 0.126, p.z * 0.992 - p.x * 0.126);
      float band = plot.x + 0.12 * sin(plot.y * 0.14), broad = sin(band * 0.71) * cos(plot.y * 0.085) + sin(plot.y * 0.174 + band * 0.21);
      float row = cos(band * 24.0) * (1.0 - smoothstep(0.03, 0.16, foot)), track = 1.0 - smoothstep(0.14, 0.32, abs(abs(fract(band / 16.0) * 16.0 - 8.0) - 1.0));
      track *= 1.0 - smoothstep(0.3, 1.5, foot);
      col = mix(vec3(0.162, 0.130, 0.052), vec3(0.315, 0.233, 0.107), 0.54 + 0.18 * broad * (1.0 - smoothstep(0.5, 3.0, foot))) * (1.0 + row * 0.10 - track * 0.12 + 0.25 * fade * (grit - 0.5));
    } else if (mat == 23) {                                                   // bare soil
      vec3 soil = scanGround(3.0, p.xz / 3.3, dx / 3.3, dy / 3.3, 0.247), clod = scanGround(1.0, p.xz / 8.5, dx / 8.5, dy / 8.5, 0.230);
      col *= clamp(0.86 + 0.71 * (soil.x - 1.0) + 0.87 * (clod.x - 1.0), 0.34, 1.78);
      bump = vec3(soil.y, 0, soil.z) * 0.64;
    } else if (mat >= 2 && mat <= 17) {                                       // roads, paths, kerbs, setts and paint
      bool pale = mat == 7 || mat == 8 || mat == 9 || mat == 10 || mat == 12 || mat == 13;
      vec3 scan = vec3(1, 0, 0);
      if (strength > 0.0) scan = pale ? scanGround(1.0, p.xz / 4.04, dx / 4.04, dy / 4.04, 0.230) : scanGround(0.0, p.xz / 3.0, dx / 3.0, dy / 3.0, 0.114);
      vec2 slope = scan.yz * strength * (mat == 7 || mat >= 14 ? 0.48 : 0.88);
      float grain = clamp(scan.x - 1.0, -0.94, 1.85) * strength;
      if (mat <= 4) {
        float age = smoothstep(-0.2, 0.65, sin(p.x * 0.21 + p.z * 0.13) + 0.4 * blotch);
        grain += max(-0.29 - grain, 0.0) * 0.86 * age;
        float sheen = pow(1.0 - abs(view.y), 5.0);
        vec3 b = vec3(0.107, 0.104, 0.101);
        if (mat > 2) {
          float weather = FETCH(1.0, p.xz / 17.3, dx / 17.3, dy / 17.3).g;
          b = (mat == 4 ? vec3(0.163, 0.154, 0.149) : vec3(0.139, 0.134, 0.131)) * clamp(1.0 + 0.79 * (weather - 0.23), 0.78, 1.22);
        }
        col = b * max(0.05, 1.0 + 0.12 * blotch + 0.97 * grain) + vec3(0.022, 0.03, 0.041) * sheen;
        gloss = 16.0; gain = 1.15;
      } else if (mat <= 6) {                                                  // granite setts
        vec2 run = normalize(vec2(8.68, 6.85)), across = vec2(-run.y, run.x), q = vec2(dot(p.xz, run), dot(p.xz, across));
        q += 0.0026 * sin(q.yx * 39.0 + sin(q.xy * 18.0));
        vec2 row = patchOffset(vec2(floor(q.x / 0.119), 12.0)), size = vec2(0.119, 0.177 + 0.086 * row.y), grid = q / size + vec2(0, row.x);
        vec2 seed = patchOffset(floor(grid)), centre = (fract(grid) - 0.5) * size, rim = abs(centre) - 0.5 * size + 0.018, corner = max(rim, vec2(0));
        float edge = 0.018 - length(corner) - min(max(rim.x, rim.y), 0.0), detail = 1.0 - smoothstep(0.032, 0.14, foot), aa = min(0.009, 0.0007 + 0.42 * foot);
        float stone = smoothstep(0.004 - aa, 0.007 + aa, edge);
        vec3 granite = mix(vec3(0.103, 0.114, 0.126), vec3(0.37, 0.32, 0.255), seed.x * seed.x) + 0.069 * (seed.y - 0.5);
        col = mix(vec3(0.168, 0.162, 0.153), mix(vec3(0.054, 0.049, 0.043), granite, stone), detail);
        if (mat == 6) col = mix(col, vec3(0.68, 0.555, 0.227), mix(0.58, smoothstep(-0.49, 0.08, grain + 0.13 * blotch) * (0.17 + 0.68 * stone), detail));
        col *= 1.0 + 0.54 * max(grain, -0.46) + 0.104 * blotch;
        slope += detail * (seed - 0.5) * 0.14; gloss = 15.0; gain = 0.62;
      } else if (mat == 7 || mat == 8) {                                      // flagstones and block paving
        vec2 axis = mat == 8 ? vec2(0.9733, 0.2295) : vec2(0.681, 0.732), cross_ = vec2(-axis.y, axis.x), local = vec2(dot(p.xz, axis), dot(p.xz, cross_));
        vec2 size = mat == 8 ? vec2(0.205, 0.104) : vec2(0.762, 0.508), fx = vec2(dot(dx, axis), dot(dx, cross_)), fy = vec2(dot(dy, axis), dot(dy, cross_));
        vec2 span = sqrt(fx * fx + fy * fy + 0.000025), module = local / size, print = span / size;
        float row = floor(module.y), offset = fract(module.y) - 0.5, blend = sat(0.5 - (0.5 - abs(offset)) / print.y);
        float stone = mix(rowTone(module.x, row, print.x), rowTone(module.x, row + sign(offset), print.x), blend);
        stone = mix(0.5, stone, 1.0 - smoothstep(0.45, 1.35, max(print.x, print.y)));
        module.x += 0.5 * row;
        vec2 edge = max(vec2(0), (0.5 - abs(fract(module) - 0.5)) * size + 0.003 * (grit - 0.5) * (1.0 - smoothstep(0.004, 0.018, span)));
        vec2 lines = bandCoverage(edge, span, 0.0055); float fine = 1.0 - smoothstep(5.0, 22.0, detailDist);
        col = base * (0.85 + (stone - 0.5) * 0.27 + 0.07 * sin(local.x * 3.1 + sin(local.y * 9.1)) * cos(local.y * 5.7)) + vec3(0.024, 0.01, -0.011) * (stone - 0.5);
        col *= (1.0 - 0.57 * fine * (lines.x + lines.y - lines.x * lines.y)) * (1.0 + 0.53 * grain);
        gloss = 15.0; gain = 0.62;
      } else if (mat <= 11) {                                                 // kerbs, with a joint every block
        vec3 concrete = mat == 9 ? base : vec3(0.487, 0.450, 0.394);
        col = concrete * (0.92 + 0.86 * grain);
        gloss = 15.0; gain = 0.62;
      } else if (mat == 13) {
        col = base * clamp(0.95 + 0.07 * blotch + 0.63 * grain, 0.34, 1.68);
      } else if (mat == 12) {
        col = base * (0.76 + 0.088 * blotch + 0.78 * grain); gloss = 12.0; gain = 0.36;
      } else if (mat <= 16) {                                                 // road paint, chipped and worn
        float chip = 1.0 - smoothstep(-0.88, -0.39, grain);
        col = base * (0.89 + 0.18 * grain - 0.58 * chip);
        if (mat > 14) {
          float wear = smoothstep(0.23, 0.54, 0.46 * patchOffset(floor(p.xz * 53.0)).y - 0.49 * grain + 0.12 * blotch);
          col = mix(col, vec3(0.13, 0.126, 0.121) * (1.0 + grain), mix(wear, 0.25, smoothstep(0.01, 0.065, foot)) * (mat == 15 ? 0.75 : 1.0));
        }
        gloss = 18.0; gain = 0.7;
      } else col *= 1.0 + 0.87 * grain;
      bump = vec3(slope.x, 0, slope.y);
    } else if (mat == 0 && col.r > 0.4 && col.g > 0.32) {                     // other pale paving
      vec2 uv = vec2(p.x + p.z, p.x - p.z) * 0.707107 / vec2(0.75, 0.48);
      uv.x += 0.5 * mod(floor(uv.y), 2.0);
      col *= 0.90 + 0.105 * fract(sin(dot(floor(uv), vec2(69.23, 7.36))) * 36129.5);
      vec2 f = fract(uv); col *= 1.0 - fade * 0.28 * (1.0 - smoothstep(0.0, 0.035, min(f.x, f.y)));
    }
  } else if (mat == 11) col = vec3(0.207, 0.186, 0.154) * (1.0 + fade * (grit - 0.5) * 0.24);
#ifndef FAR
  if (mat == 10 || mat == 11) {
    float at = vFinish.x, width = max(0.0001, fwidth(at)), gap = abs(fract(at + 0.5) - 0.5), half_ = width * 0.5;
    float cover = sat((min(gap + half_, 0.009) - max(gap - half_, -0.009)) / width), detail = 1.0 - smoothstep(0.12, 0.62, width);
    col *= 1.0 - detail * (0.66 * cover + 0.16 * (1.0 - smoothstep(0.008, 0.027, gap)));
  }
#endif
  vec3 sunN = normalize(N + bump);
  float cosSun = sat(dot(sunN, L)), lit = cosSun > 0.0 && dot(N, L) > -0.2 ? sunlight(p, N) : 0.0;
  vec3 direct = SUN * cosSun * lit;
  // Walls low in a street see less sky than roofs do.
  vec3 sky = skylight(N);
  vec3 colour = col * (sky + direct);
  if (gain > 0.0 && lit * cosSun > 0.0) {
    vec3 h = L - view; float s = dot(h, h), a = dot(sunN, h) / sqrt(s), bend = 0.5 * sqrt(s);
    if (a > 0.77) {
      float away = 1.0 - sat(bend), f = 0.04 + 0.96 * away * away * away * away * away;
      float grain = clamp(dot(col, vec3(0.3, 0.6, 0.1)) / max(0.02, dot(base, vec3(0.3, 0.6, 0.1))), 0.25, 1.6);
      colour += direct * gain * (gloss + 8.0) * 0.125 * f * exp2(gloss * 1.4427 * (a - 1.0)) * grain / max(0.45, bend);
    }
  }
  if (mat == 28) colour = mix(colour, around(reflect(view, N), 1.0), 0.57) + vec3(0.75, 0.7, 0.62) * pow(sat(dot(reflect(view, N), L)), 32.0) * lit;
  outColour = vec4(air(colour * multiply, p), 1.0);
}`.replace(/void main\(\)/, 'vec2 flat_(vec3 p, vec3 an) { return an.y > 0.8 ? p.xz : vec2(an.x > an.z ? p.z : p.x, p.y); }\nvoid main()');

export const carFragment = /* glsl */`
uniform sampler2D uPlates;
uniform float uReach;
in vec3 vP, vN, vColour;
in vec2 vFinish;
flat in int vMat;
flat in float vPlate;
flat in vec3 vSeat;
out vec4 outColour;
void main() {
  vec3 p = vP, ray = normalize(p - uEye), N = normalize(vN);
  if (dot(N, ray) > 0.0) N = -N;
  float lit = sunlight(p, N), light = sat(dot(L, N)) * lit;
  vec3 rgb = vColour, col = rgb * (vec3(0.224, 0.2765, 0.402) + N.y * 0.17 + light * vec3(1.825, 1.368, 0.891));
  int kind = vMat - 40;
  if (kind == 5) {
    vec2 cell = vec2(mod(vPlate, 8.0), floor(vPlate / 8.0)), size = vec2(textureSize(uPlates, 0)) * 2.0;
    float mark = texture(uPlates, ((cell + 0.5) * vec2(512, 128) + vFinish * 900.0) / size).r;
    col = mix(col, vec3(0.009), mark);
  } else if (kind == 6 || kind == 7) {
    float radius = length(vFinish);
    col *= kind == 6 ? 1.34 - 0.36 * smoothstep(0.304, 0.32, radius) : 0.89 + 0.37 * abs(vFinish.x) / max(radius, 0.001);
  } else if (kind != 3 || true) {
    vec3 r = reflect(ray, N), env = around(r, kind == 1 ? 3.0 : 1.5);
    float grazing = pow(1.0 - sat(-dot(ray, N)), 4.0), sparkle = pow(sat(dot(r, L)), kind == 1 ? 126.0 : 380.0) * lit;
    if (kind == 2) col = rgb * 0.35 + env * vec3(0.48, 0.60, 0.66) * (0.42 + grazing * 0.77);
    else if (kind == 8) col = env * vec3(0.82, 0.91, 0.96);
    else if (kind == 3 && rgb.r > 0.05) col = col * 0.47 + env * 0.54;
    else if (kind == 1 || kind == 4) col = col * (1.0 - 0.42 * grazing) + env * (0.092 + 0.58 * grazing);
    if (kind != 3) col += sparkle * vec3(5.2, 4.1, 2.8);
  }
  col *= 0.54 + 0.46 * smoothstep(0.0, 0.29, p.y - vSeat.y);
  outColour = vec4(air(col, p), 1.0);
}`;

/// Foliage: one rectangle of leaves for each record.
export const leafVertex = /* glsl */`
in vec2 position;
in vec4 i0;            // centre in steps, tint
in vec3 i1, i2;        // half axes in 1/64 m
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uTile;
uniform float uTime, uSway, uShrink;
out vec2 vUV;
out vec3 vP, vTint;
void main() {
  float t = i0.w;
  vTint = mod(floor(vec3(t / 1024.0, t / 32.0, t)), 32.0) / 31.0;
  vec3 c = i0.xyz / 512.0 + uTile, a = i1 / 64.0, b = i2 / 64.0;
  float seed = fract(dot(c.xz, vec2(0.137, 0.271)));
  vec3 p = c + a * position.x + b * position.y;
  float gust = sin(uTime * 1.3 + c.x * 0.31 + c.z * 0.23) + 0.5 * sin(uTime * 3.1 + seed * 40.0);
  p.xz += uSway * vec2(0.035, 0.022) * gust * (0.4 + position.y * 0.6);
  vUV = position * 0.5 + 0.5; vP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const leafFragment = /* glsl */`
uniform sampler2D uSpray;
in vec2 vUV;
in vec3 vP, vTint;
out vec4 outColour;
void main() {
  vec4 c = texture(uSpray, vUV);
  float lod = max(0.0, log2(max(length(dFdx(vUV)), length(dFdy(vUV))) * 768.0));
  if (c.a * (1.0 + 0.22 * lod) < 0.43) discard;
  vec3 view = normalize(vP - uEye);
  float lit = sunlight(vP + vec3(0, 0.12, 0), vec3(0));
  float through = sat(dot(view, L)); through *= through; through *= through * lit;
  vec3 col = c.rgb / max(c.a, 0.35) * min(1.0, c.a + 0.35) * vTint;
  col *= mix(vec3(0.364, 0.506, 0.745), vec3(1.869, 1.452, 0.945), lit) + through * vec3(1.5, 1.05, 0.28);
  outColour = vec4(air(col, vP), 1.0);
}`;

/// Heights seen from the sun. The nearest surface to the sun is the highest.
export const shadowProject = /* glsl */`
uniform vec4 uBox;
vec4 fromSun(vec3 p) { return vec4((p.xz + vec2(1.38, -0.77) * p.y - uBox.xy) / uBox.z, -p.y / 200.0, 1.0); }`;
export const shadowTown = townVertex.replace('void main()', shadowProject + '\nvoid main()').replace(/gl_Position = .*;/, 'gl_Position = fromSun(p);');
export const shadowLeaf = leafVertex.replace('void main()', shadowProject + '\nvoid main()').replace(/gl_Position = .*;/, 'gl_Position = fromSun(p);');
export const shadowFragment = /* glsl */`precision highp float; out vec4 outColour; void main() { outColour = vec4(1.0); }`;
export const shadowLeafFragment = /* glsl */`precision highp float; uniform sampler2D uSpray; in vec2 vUV; out vec4 outColour; void main() { if (texture(uSpray, vUV).a < 0.43) discard; outColour = vec4(1.0); }`;

/// Windows of houses and shops, with a room behind each pane.
export const windowVertex = /* glsl */`
in vec4 a0;            // tile position, width in mm
in vec4 a1;            // place across and up the opening, room number, packed normal
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uTile;
out vec3 vP;
out vec2 vAt;
flat out vec3 vNormal;
flat out float vWidth, vRoom;
void main() {
  vec3 p = a0.xyz / 512.0 + uTile;
  float n = a1.w < 0.0 ? a1.w + 65536.0 : a1.w, hi = floor(n / 256.0), lo = n - hi * 256.0;
  vec2 o = vec2(lo > 127.0 ? lo - 256.0 : lo, hi > 127.0 ? hi - 256.0 : hi) / 127.0;
  vNormal = normalize(vec3(o.x, max(0.0, 1.0 - abs(o.x) - abs(o.y)), o.y));
  vRoom = a1.z < 0.0 ? a1.z + 65536.0 : a1.z;
  vAt = a1.xy / 16384.0; vWidth = a0.w / 1000.0; vP = p + vNormal * 0.004;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
export const windowFragment = roomShader();
function roomShader() { return /* glsl */`
in vec3 vP;
in vec2 vAt;
flat in vec3 vNormal;
flat in float vWidth, vRoom;
out vec4 outColour;
void main() {
  vec3 N = normalize(vNormal), V = normalize(vP - uEye), T = vec3(N.z, 0, -N.x), R = reflect(V, N);
  float dist = distance(vP, uEye), variant = floor(vRoom + 0.5), use = floor(variant / 4096.0);
  variant -= use * 4096.0;
  float slot = floor(variant / 32.0);
  variant -= slot * 32.0;
  float shop = use >= 5.0 ? use : 0.0;
  bool door = use == 4.0, pub = use == 2.0 || use == 3.0, office = use == 1.0 || use == 3.0;
  float width = vWidth, seed = fract(variant * 0.618034), warm = fract(variant * 0.392739);
  vec2 size = vec2(width, slot > 0.0 ? slot * 0.05 : 1.22), point = (vAt - 0.5) * size;
  float facing = sat(-dot(V, N));
  vec2 slope = vec2(dot(V, T), V.y) / max(0.06, facing), room2 = vec2(1.65 + 0.58 * seed, 1.26);
  vec2 wall = (room2 - point * sign(slope)) / max(abs(slope), vec2(0.001));
  float depth = 3.25 + seed, t = min(min(wall.x, wall.y), depth);
  vec2 hit = point + t * slope;
  vec3 plaster = mix(vec3(0.068, 0.077, 0.082), vec3(0.125, 0.095, 0.067), warm), room = plaster * (0.78 - 0.106 * t);
  if (t == wall.y) room *= hit.y > 0.0 ? 1.28 : 0.31;
  else {
    float run = t == depth ? hit.x : t - depth * 0.58;
    vec2 frame = abs(vec2(run + seed - 0.5, hit.y - 0.19));
    if (frame.x < 0.49 && frame.y < 0.37) {
      room *= 0.24;
      if (frame.x < 0.44 && frame.y < 0.32) room += vec3(0.035, 0.029, 0.021);
      if (frame.x < 0.36 && frame.y < 0.25) room *= 0.46 + 0.17 * cos(hit.y * 23.0 + sin(run * 6.0));
    }
    if (hit.y < -0.46 && abs(run) < 1.17) room *= 0.30;
    if (hit.y > 1.16) room *= 1.33;
  }
  vec2 pendant = point + slope * 1.72 - vec2(seed - 0.5, 0.50);
  if (t > 1.72 && warm > 0.28) {
    if (abs(pendant.x) < 0.011 && pendant.y > 0.06) room *= 0.21;
    if (abs(pendant.x) < 0.185 - 0.39 * pendant.y && abs(pendant.y) < 0.135) room = (warm > 0.78 ? vec3(0.49, 0.292, 0.118) : plaster * 1.28) * (1.0 - 0.38 * smoothstep(0.05, 0.2, abs(pendant.x)));
  }
  vec2 beyond = point + slope * 0.115, clearance = size * 0.5 - abs(beyond);
  float hem = 0.052 + width * (0.045 + 0.17 * warm) + 0.029 * sin(beyond.y * 4.2 + seed * 7.0);
  float detail = 1.0 - smoothstep(13.0, 39.0, dist), fold = beyond.x * 68.0 + 0.51 * sin(4.0 * beyond.y + seed * 8.0);
  float wave = 0.72 + detail * (0.19 * sin(fold) + 0.07 * cos(2.0 * fold));
  vec3 fabric = mix(vec3(0.076, 0.094, 0.101), vec3(0.355, 0.31, 0.235), warm);
  if (shop == 9.0) {
    float slat = (point.x + 0.21 * slope.x) * 11.5, seen = 1.0 - smoothstep(0.2, 0.52, fwidth(slat));
    room = (slot < 48.0 ? vec3(0.105, 0.097, 0.081) : vec3(0.052, 0.068, 0.082)) * (0.94 + seen * (0.18 * fract(slat) - 0.51 * (1.0 - smoothstep(0.015, 0.083, abs(fract(slat) - 0.5)))));
  } else if (shop > 0.0) {
    // Counter, display and backdrop sit at different depths behind the glass.
    vec2 counter = point + slope * 1.65, stock = point + slope * 0.52;
    room = vec3(0.055, 0.044, 0.038) * (0.94 - 0.18 * t);
    if (t > 1.65 && counter.y < -0.22) room = counter.y > -0.28 ? vec3(0.33, 0.244, 0.16) : vec3(0.078, 0.049, 0.033);
    if (shop == 5.0 && t > 1.65) { room += vec3(0.067, 0.078, 0.076); if (counter.y > 0.58 && abs(counter.y - 0.72) < 0.035) room += 0.21; }
    if (shop == 6.0 && t > 0.52) {
      float rail = stock.x / 0.49 + seed, dx = abs(fract(rail) - 0.5), dye = fract(floor(rail) * 0.382 + warm), drop = 0.42 - stock.y, end = 0.91 + 0.34 * dye;
      if (abs(stock.y - 0.59) < 0.016) room = vec3(0.33, 0.29, 0.21);
      if (drop > 0.0 && drop < end && dx < min(0.435, 0.11 + drop * 2.7)) room = (dye < 0.33 ? vec3(0.33, 0.18, 0.097) : dye < 0.65 ? vec3(0.057, 0.105, 0.157) : vec3(0.54, 0.47, 0.38)) * (0.74 + 0.18 * detail * cos(dx * 32.0) - 0.31 * drop);
    }
    if (shop == 7.0 && t > 1.65) {
      float lamp = abs(fract(counter.x / 1.26) - 0.5);
      if (abs(counter.y - 0.45) < 0.095 && lamp < 0.12 - 0.6 * (counter.y - 0.45)) room = vec3(0.72, 0.43, 0.19);
      if (abs(counter.y + 0.41) < 0.13 && lamp < 0.17) room = vec3(0.39, 0.31, 0.23);
    }
    if (shop == 8.0 && t > 0.52 && stock.y < 0.14) {
      vec2 at = stock / vec2(0.236, 0.37), item = fract(at); float flavour = fract(dot(floor(at), vec2(0.39, 0.73)) + warm);
      if (item.y < 0.09) room = vec3(0.38, 0.232, 0.12);
      else if (item.y < 0.61 && abs(item.x - 0.5) < 0.41) room = mix(vec3(0.089, 0.031, 0.025), vec3(0.32, 0.17, 0.063), flavour);
    }
    if (shop >= 10.0 && t > 0.45) {
      vec2 shelf = point + slope * 0.45, at = shelf / vec2(shop == 12.0 ? 0.089 : shop == 10.0 ? 0.39 : 0.111, 0.33), uv = fract(at);
      float dye = fract(dot(floor(at), vec2(0.757, 0.421)) + seed);
      if (shelf.y < 0.43 && shelf.y > -0.69) {
        if (uv.y < 0.083) room = vec3(0.304, 0.177, 0.094);
        else if (abs(uv.x - 0.5) < 0.405 && uv.y < 0.62 + 0.28 * dye) room = mix(vec3(0.035, 0.095, 0.14), vec3(0.56, 0.32, 0.18), dye) * (0.65 + 0.34 * sin(uv.x * PI));
      }
    }
    // Goods stand on a lit shelf close behind the glass.
    if ((shop == 5.0 || shop == 7.0) && t > 0.3) {
      vec2 near = point + slope * 0.3; float sill = -size.y * 0.5 + 0.16, pitch = 0.27 + 0.13 * warm, cell = near.x / pitch + seed;
      float pick = fract(sin(floor(cell) * 12.9898 + variant) * 43758.5453), tall = 0.13 + 0.42 * pick * pick, h = (near.y - sill) / tall, dx = abs(fract(cell) - 0.5);
      float shape = pick < 0.35 ? 0.33 : pick < 0.7 ? 0.17 + 0.16 * sin(clamp(h, 0.0, 1.0) * PI) : 0.36 * (1.0 - 0.75 * clamp(h, 0.0, 1.0));
      if (h > 0.0 && h < 1.0 && dx < shape && pick > 0.12) {
        vec3 dye = pick < 0.3 ? vec3(0.50, 0.46, 0.38) : pick < 0.45 ? vec3(0.42, 0.13, 0.09) : pick < 0.6 ? vec3(0.09, 0.19, 0.26) : pick < 0.8 ? vec3(0.44, 0.31, 0.14) : vec3(0.13, 0.23, 0.12);
        room = dye * (0.62 + 0.5 * (0.5 + (fract(cell) - 0.5) / max(shape, 0.05) * 0.5));
      } else if (near.y < sill) room = vec3(0.30, 0.26, 0.20);
    }
    float spot = 0.5 + 0.5 * cos((point.x + slope.x * 0.5) * 5.2 + seed * 6.0);
    room *= 1.45 + 0.75 * spot * smoothstep(-0.9, 0.9, point.y);
  } else if (office) {
    vec2 ceiling = abs(fract(hit / vec2(1.2, 0.6)) - 0.5);
    room = vec3(0.026, 0.036, 0.048);
    if (t == wall.y && hit.y > 0.0 && ceiling.x < 0.37 && ceiling.y < 0.14) room = vec3(0.38, 0.41, 0.40);
    if (seed > 0.72 || beyond.x < -width * 0.41) room = vec3(0.215, 0.234, 0.23) * (0.75 + detail * (0.2 - 0.46 * fract(beyond.x * 11.0 + warm)));
  } else if (seed < 0.18) {
    if (beyond.y > 0.64 - 1.09 * warm) room = vec3(0.24, 0.225, 0.19) * (0.72 + detail * (0.21 - 0.46 * fract((point.y + slope.y * 0.085) * 18.0)));
  } else if (clearance.x < hem || seed > 0.91) room = fabric * wave;
  else if (seed > 0.62) room = mix(room, vec3(0.26, 0.235, 0.204) * wave, 0.56);
  if (min(clearance.x, clearance.y) < -0.017) room = plaster * 0.85;
  vec2 edge = min(vAt, 1.0 - vAt) * size;
  room *= 0.48 + 0.52 * smoothstep(0.0, 0.086, min(edge.x, edge.y));
  // Old panes are never quite flat, so each mirrors the street a little differently.
  vec3 street = around(normalize(R + 0.012 * vec3(sin(point.y * 5.0 + seed * 9.0), 0.0, sin(point.x * 4.0))), 1.0);
  float open = smoothstep(0.30, 0.52, street.b) * smoothstep(-0.02, 0.10, street.b - street.r), towards = sat(dot(R, L));
  street += open * (vec3(0.34, 0.20, 0.07) * pow(towards, 8.0) + vec3(1.5, 1.02, 0.55) * pow(towards, 64.0) + vec3(22.0, 17.0, 10.0) * pow(towards, 512.0));
  float fresnel = 0.198 + 0.60 * pow(1.0 - facing, 3.8);
  if (shop > 0.0) fresnel = 0.085 + 0.66 * pow(1.0 - facing, 3.8);
  if (door) { room = mix(vec3(0.049, 0.076, 0.082), vec3(0.139, 0.125, 0.096), warm) * (0.78 + 0.22 * vAt.y); street = around(R, 5.0); }
  vec3 colour = room * vec3(0.78, 0.88, 0.91) * (1.0 - fresnel) + street * vec3(0.73, 0.91, 1.0) * fresnel;
  if (slot > 0.0) colour *= 0.89 * (0.66 + 0.34 * smoothstep(0.0, 0.073, min(edge.x, edge.y)));
  if (pub) colour *= vec3(0.255, 0.245, 0.22);
  outColour = vec4(air(colour + vec3(0.006, 0.012, 0.017), vP), 1.0);
}`; }

export const plainVertex = /* glsl */`
in vec3 position;
#ifdef FULL
in vec3 normal;
in vec2 uv;
out vec3 vN;
out vec2 vUV;
#endif
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
out vec3 vP;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vP = p.xyz;
#ifdef FULL
  vN = normalize(mat3(modelMatrix) * normal); vUV = uv;
#endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
export const waterFragment = /* glsl */`
in vec3 vP;
out vec4 outColour;
void main() {
  vec3 p = vP, ray = normalize(p - uEye);
  vec2 q = p.xz; float t = uTime, foot = max(length(dFdx(q)), length(dFdy(q)));
  float phase = sin(dot(q, vec2(2.6, 1.3)) + t * 0.78);
  vec2 drift = q - vec2(0.068, -0.145) * t;
  vec2 tilt = vec2(0.010, 0.004) * sin(dot(drift, vec2(5.1, 2.1)) + phase + 1.25 * sin(q.x * 0.8 + q.y * 2.7 - t));
  tilt += vec2(0.008, -0.005) * cos(dot(q, vec2(4.5, -3.3)) + t * 1.6 + sin(q.y * 3.1 + t));
  tilt += vec2(-0.006, 0.011) * sin(dot(q, vec2(-6.3, 11.8)) + t * 2.7 + phase);
  tilt *= 1.0 - smoothstep(0.12, 0.70, foot);
  tilt += (1.0 - smoothstep(0.025, 0.15, foot)) * vec2(0.012, -0.008) * cos(dot(drift, vec2(24.2, -16.2)) + t * 1.6 + 2.7 * phase);
  vec3 n = normalize(vec3(tilt.x, 1, tilt.y)), r = reflect(ray, n); r.y = max(0.012, r.y);
  float lit = sunlight(p, vec3(0, 1, 0)), fresnel = 0.073 + 0.84 * pow(1.0 - sat(-dot(ray, n)), 4.7);
  vec3 bank = mix(vec3(0.035, 0.055, 0.02), vec3(0.09, 0.12, 0.045), 0.5 + 0.5 * sin(atan(r.z, r.x) * 13.0));
  vec3 env = mix(bank, skyAt(r), smoothstep(0.18, 0.5, r.y));
  vec3 bed = vec3(0.026, 0.042, 0.031) * (0.50 + 0.49 * lit + 0.075 * phase + 3.4 * tilt.x - 2.7 * tilt.y);
  outColour = vec4(air(mix(bed, env, fresnel) + lit * pow(sat(dot(r, L)), 460.0) * vec3(1.55, 1.33, 1.05), p), 1.0);
}`;
export const glassFragment = /* glsl */`
in vec3 vP, vN;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec3 N = normalize(vN), V = normalize(vP - uEye); if (dot(V, N) > 0.0) N = -N;
  vec3 R = reflect(V, N), env = around(R, 1.0);
  float f = 0.10 + 0.72 * pow(1.0 - sat(-dot(V, N)), 3.4);
  env += vec3(8.0, 6.2, 3.8) * pow(sat(dot(R, L)), 512.0);
  outColour = vec4(air(env, vP) * f, f);
}`;
export const pictureFragment = /* glsl */`
uniform sampler2D uPicture;
in vec3 vP, vN;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec4 c = texture(uPicture, vUV); if (c.a < 0.5) discard;
  vec3 N = normalize(vN); if (dot(vP - uEye, N) > 0.0) N = -N;
  outColour = vec4(air(c.rgb * (skylight(N) + SUN * sat(dot(N, L)) * sunlight(vP, N)), vP), 1.0);
}`;
export const lampFragment = /* glsl */`
uniform vec3 uColour;
in vec3 vP;
out vec4 outColour;
void main() { outColour = vec4(air(uColour * uColour * 2.2, vP), 1.0); }`;

/// The bicycle and its rider.
export const propVertex = /* glsl */`
in vec3 position, normal, color;
in float shine;
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
out vec3 vP, vN, vColour;
out float vShine;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vColour = color * color; vShine = shine;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
export const propFragment = /* glsl */`
in vec3 vP, vN, vColour;
in float vShine;
out vec4 outColour;
void main() {
  vec3 N = normalize(vN), V = normalize(vP - uEye); if (dot(V, N) > 0.0) N = -N;
  float lit = sunlight(vP + N * 0.02, N), c = sat(dot(N, L));
  vec3 col = vColour * (skylight(N) * 1.12 + SUN * c * lit);
  vec3 R = reflect(V, N); float f = pow(1.0 - sat(-dot(V, N)), 4.0);
  col = mix(col, around(R, 2.5), vShine * (0.10 + 0.6 * f)) + vShine * lit * pow(sat(dot(R, L)), 90.0) * vec3(2.6, 2.0, 1.4);
  outColour = vec4(air(col, vP), 1.0);
}`;
export const propShadow = propVertex.replace('void main()', shadowProject + '\nvoid main()').replace(/gl_Position = .*;/, 'gl_Position = fromSun(p.xyz);');

export const screenVertex = /* glsl */`out vec2 vUV; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vUV = p * 0.5 + 0.5; gl_Position = vec4(p, 0.99999, 1.0); }`;
export const skyFragment = /* glsl */`
uniform mat4 uUnproject;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec4 q = uUnproject * vec4(vUV * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w - uEye);
  vec3 c = texture(uSky, skyUV(d)).rgb;
  // The picture's seam would otherwise pick the smallest mip level.
  c = textureLod(uSky, skyUV(d), 0.0).rgb;
  float to = dot(d, L), t = sat(to), t4 = t * t * t * t, near = 0.5 + 0.5 * to, near3 = near * near * near, glare = near3 * near3 * near;
  float t12 = t4 * t4 * t4, t60 = pow(t12, 5.0), t420 = pow(t60, 7.0);
  c += vec3(1.0, 0.78, 0.46) * (1.5 * t420 + 0.55 * t60 + 0.16 * t12) + vec3(14, 12, 9) * smoothstep(0.99955, 0.99985, to);
  c = mix(c, c * vec3(1.10, 0.99, 0.86) + vec3(0.05, 0.025, 0), exp(-7.0 * max(0.0, d.y)) * (0.35 + 0.65 * glare));
  vec3 fog = mix(vec3(0.485, 0.578, 0.673), vec3(0.95, 0.77, 0.56), 0.5 * glare);
  outColour = vec4(mix(fog, c, smoothstep(-0.02, 0.10, d.y)), 1.0);
}`;
export const brightFragment = /* glsl */`
precision highp float;
uniform sampler2D uImage;
uniform vec2 uStep;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec3 sum = vec3(0); float weight = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 c = min(texture(uImage, vUV + uStep * vec2((i & 1) == 0 ? -1.0 : 1.0, (i & 2) == 0 ? -1.0 : 1.0)).rgb, vec3(8));
    float w = 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))); sum += c * w; weight += w;
  }
  vec3 c = sum / weight;
  outColour = vec4(c * smoothstep(0.72, 1.35, dot(c, vec3(0.2126, 0.7152, 0.0722))) * 0.6, 1.0);
}`;
export const blurFragment = /* glsl */`
precision highp float;
uniform sampler2D uImage;
uniform vec2 uStep;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec3 c = texture(uImage, vUV).rgb * 0.227;
  c += (texture(uImage, vUV + uStep * 1.385).rgb + texture(uImage, vUV - uStep * 1.385).rgb) * 0.316;
  c += (texture(uImage, vUV + uStep * 3.231).rgb + texture(uImage, vUV - uStep * 3.231).rgb) * 0.0703;
  outColour = vec4(c, 1.0);
}`;
/// The game's film curve and colour grade.
export const finishFragment = /* glsl */`
precision highp float;
uniform sampler2D uImage, uGlow;
uniform float uGlowGain, uFade;
in vec2 vUV;
out vec4 outColour;
void main() {
  vec3 c = texture(uImage, vUV).rgb + texture(uGlow, vUV).rgb * vec3(0.9, 0.8, 0.66) * uGlowGain;
  float g = clamp((c.g - max(c.r, c.b)) / max(c.g, 1e-3) * 2.4, 0.0, 1.0), l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, mix(vec3(l), c, 0.66) * vec3(1.06, 0.92, 0.92), g);
  c = max(c * 0.80, 0.0);
  vec3 t = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  l = dot(t, vec3(0.2126, 0.7152, 0.0722));
  t *= mix(vec3(0.93, 0.985, 1.10), vec3(1.045, 1.0, 0.925), smoothstep(0.04, 0.62, l));
  t = mix(vec3(l), t, 1.10);
  vec2 e = (vUV - 0.5) * vec2(1.0, 0.92); t *= 1.0 - 0.26 * smoothstep(0.18, 0.62, dot(e, e) * 1.55);
  t = clamp(t, 0.0, 1.0);
  t = mix(1.055 * pow(t, vec3(1.0 / 2.4)) - 0.055, t * 12.92, step(t, vec3(0.0031308)));
  t += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  outColour = vec4(t * uFade, 1.0);
}`;
export const surfaceNoise = noise;
