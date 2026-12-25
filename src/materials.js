// How surfaces look: colour, wind, lit windows, and the drabness of neglect.
// The extra lines run on the graphics chip, so thousands of trees can sway,
// or a whole land can recover, without slowing the phone down.
import * as THREE from 'three';
import { AURORA, COLOURS, HOMES, SEASONS, SHOW, STAGE_LOOK } from './settings.js';

// Shared by everything that moves or glows. `night` goes from 0 (day) to 1.
export const LIFE = {
  time: { value: 0 },
  night: { value: 0 },
  windows: { value: 0 }, // the share of windows lit, and of chimneys smoking
  fires: { value: 0 },
  glow: new THREE.Color(), // how strongly fires and lamps light the ground
  homeGlow: new THREE.Color(), // the same for houses, where people go to bed
  year: { value: 1.6 }, // the season, from 0 to 4: see seasons.js
  // The weather, from 0 to 1, except for the wind, where 1 is an ordinary breeze.
  snow: { value: 0 },  // lying on the land
  wet: { value: 0 },
  rain: { value: 0 },
  gloom: { value: 0 },
  aurora: { value: 0 }, // see aurora.js
  rift: { value: new THREE.Vector4() }, // from one end of the rift to the other
  wind: { value: 1 },
  drift: { value: new THREE.Vector2() }, // how far the shadows of clouds have moved
};

// What weather does to a surface. Clouds cast wide soft shadows, rain darkens the
// land, and snow lies on everything that faces up, starting in patches.
// `luck` lets some trees and patches of grass meet each season earlier than others.
const WEATHER = `
  uniform float uYear;
  // The shares of spring, summer, autumn and winter.
  vec4 seasonsAt(float luck) {
    float year = mod(uYear - luck * ${SEASONS.arrival.toFixed(3)}, 4.0);
    int now = min(3, int(year));
    float arrived = smoothstep(0.0, 0.1, fract(year));
    vec4 shares = vec4(0.0);
    shares[now] += arrived;
    shares[(now + 3) % 4] += 1.0 - arrived;
    return shares;
  }
  float patchLuck(vec2 p) {
    return clamp(0.5 + 0.3 * sin(p.x * 0.9 + 1.3 * sin(p.y * 0.7)) + 0.25 * sin(p.y * 1.3 + p.x * 0.4), 0.0, 1.0);
  }
  float greenness(vec3 c) { return smoothstep(0.0, 0.1, c.g - max(c.r, c.b)); }
  // Grass is pale and fresh in spring, deep green in summer, golden in autumn and pale in winter. Other colours stay.
  vec3 seasoned(vec3 c, vec4 year) {
    float light = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 turned = year.x * c * vec3(1.1, 1.2, 0.72) + year.y * c * vec3(0.6, 0.8, 0.55)
      + year.z * mix(c, light * vec3(1.5, 0.95, 0.22), 0.48) + year.w * mix(c, light * vec3(1.25, 1.03, 0.62), 0.8);
    return mix(c, turned, greenness(c));
  }
  uniform float uSnow, uWet, uRain, uGloom, uWind;
  uniform vec2 uDrift;
  float cloudShade(vec2 p) {
    p = p * 0.17 + uDrift;
    float n = sin(p.x + 1.7 * sin(p.y * 0.8)) * sin(p.y * 1.1 + 1.3 * sin(p.x * 0.7));
    return 1.0 - 0.32 * uGloom * smoothstep(0.0, 0.7, n);
  }
  vec3 weathered(vec3 colour, vec3 facing, mat4 view, vec2 p, float dark) {
    colour *= cloudShade(p) * (1.0 - dark * uWet);
    float up = dot(normalize(facing), (view * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float patches = 0.5 + 0.28 * sin(p.x * 1.9 + 1.4 * sin(p.y * 1.3)) + 0.2 * sin(p.y * 3.1 + p.x);
    float lying = smoothstep(patches * 0.75, patches * 0.75 + 0.22, uSnow);
    return mix(colour, vec3(0.93, 0.97, 1.0), lying * smoothstep(0.3, 0.65, up) * 0.94);
  }
  // The light of the aurora on the land: strongest at the rift, wandering between green and violet.
  uniform float uAurora, uAuroraTime;
  uniform vec4 uRift;
  vec3 auroraOn(vec2 p) {
    if (uAurora < 0.003) return vec3(0.0);
    vec2 along = uRift.zw - uRift.xy, from = p - uRift.xy;
    float s = clamp(dot(from, along) / max(dot(along, along), 0.01), 0.0, 1.0);
    float away = distance(from, along * s);
    float near = 0.75 * exp(-away * away / 14.0) + 0.3 * exp(-away / 7.0);
    float turn = 0.5 + 0.3 * sin(p.x * 0.31 + 1.3 * sin(p.y * 0.23 + uAuroraTime * 0.09)) + 0.2 * sin(p.y * 0.4 - uAuroraTime * 0.13);
    return uAurora * near * ${AURORA.landLight.toFixed(2)} * mix(vec3(0.12, 1.0, 0.48), vec3(0.55, 0.32, 1.0), smoothstep(0.45, 0.95, turn));
  }
`;

// Turns a colour grey-brown. The same sum is done in the shader below.
export function drain(colour, amount) {
  const grey = colour.r * 0.3 + colour.g * 0.59 + colour.b * 0.11;
  colour.r += (grey * 1.0 - colour.r) * amount;
  colour.g += (grey * 0.9 - colour.g) * amount;
  colour.b += (grey * 0.74 - colour.b) * amount;
  return colour;
}

// When the land changes stage, the old and the new drawing are both there for
// a moment. There are two ways to pass from one to the other:
//   recovery: a circle grows; the new drawing shows inside it, the old outside
//   decay: patches dissolve one by one, each at its own time
//
// uWave is: middle x and z, then the radius (or, for decay, the seconds gone by),
// then the way: 1 inside the circle, -1 outside it, 2 fading in, -2 fading out,
// and 0 when nothing is passing.
// uFront describes the edge of the circle: its width, how high it lifts the ground,
// how brightly it glows, and how far models shrink before they spring up again.
// uStarts is a small picture holding the second at which each tile starts to fade.
const WAVE = `
  uniform vec4 uWave;
  uniform vec4 uFront;
  float waveDepth(vec2 at) { return abs(uWave.w) != 1.0 ? 1.0 : (uWave.z - distance(at, uWave.xy)) * uWave.w; }
  // How far the edge has gone past a place, counted in widths of the edge.
  float edgeAt(vec2 at) { return (uWave.z - distance(at, uWave.xy)) / uFront.x; }
  float liftAt(vec2 at) {
    if (abs(uWave.w) != 1.0) return 0.0;
    float edge = edgeAt(at) * 1.6;
    return uFront.y * exp(-edge * edge);
  }
  // When a lost land starts afresh, hills and ponds are gone behind the edge.
  // Both sides level out where they meet, so no gap opens between them.
  float levelAt(vec2 at) {
    if (abs(uWave.w) != 1.0 || uFront.w < 0.99) return 1.0;
    return smoothstep(0.0, 1.0, abs(edgeAt(at)));
  }
  // A bright line in front, with a softer green trail behind it.
  vec3 shineAt(vec2 at) {
    if (abs(uWave.w) != 1.0) return vec3(0.0);
    float edge = edgeAt(at);
    float line = exp(-edge * edge * 22.0);
    float trail = edge < 0.0 ? 0.0 : exp(-edge * 1.7);
    return uFront.z * (line * vec3(1.0, 0.86, 0.42) + trail * vec3(0.22, 0.34, 0.06));
  }
`;
const FADE_AT = `
  uniform highp sampler2D uStarts;
  varying float vFade;
  float fadeAt(vec2 tile) {
    if (abs(uWave.w) < 1.5) return 1.0;
    ivec2 spot = ivec2(round(tile)) + textureSize(uStarts, 0) / 2;
    return clamp((uWave.z - texelFetch(uStarts, spot, 0).r) / ${SHOW.patchFadeSeconds.toFixed(2)}, 0.0, 1.0);
  }
`;
// A fine grain decides which points have changed so far. The old and the new
// drawing use the same grain, so together they always make one full picture.
const DISSOLVE = `
  if (abs(uWave.w) > 1.5) {
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (uWave.w > 0.0 ? grain >= vFade : grain < vFade) discard;
  }
`;
// In a circle, old models shrink as the edge arrives, and new ones spring up behind it.
const WAVE_ON_MODEL = `
  vFade = fadeAt(place.xz);
  float depth = waveDepth(place.xz);
  if (depth < 0.0) transformed *= 0.0;
  else if (abs(uWave.w) == 1.0) {
    float grown = min(1.0, depth / uFront.x);
    float left = grown - 1.0;
    float size = uWave.w > 0.0 ? 1.0 + 2.7 * left * left * left + 1.7 * left * left : grown;
    transformed *= 1.0 - uFront.w * (1.0 - size);
    transformed.y += (liftAt(place.xz) + place.y * (levelAt(place.xz) - 1.0)) / length(instanceMatrix[1].xyz);
  }
`;

// Decides whether somebody has a light or a fire on. Each one keeps its own
// rhythm, and `share` says how many are on at this time of day.
// The rhythm fits a whole number of times in the hour after which uTime restarts.
const AT_HOME = `
  uniform float uTime;
  float chance(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  bool isOn(vec3 who, float share, float changes, float when) {
    float rounds = floor(changes * (0.6 + 0.8 * chance(who)));
    float turn = mod(floor((when / 3600.0 + chance(who.yzx + 7.0)) * rounds), rounds);
    return chance(who + vec3(turn * 17.0 + 3.0, turn * 5.0, turn * 11.0)) < share;
  }
`;

// How plants follow the seasons. The numbers in `paint` are SEASONAL in models.js.
const GROWING = `
  attribute vec3 heart;
  vec4 ownSeason(vec3 place) {
    return seasonsAt(paint < 3.5 || (paint > 9.5 && paint < 10.5) ? chance(vec3(place.x, 13.0, place.z)) : patchLuck(place.xz));
  }
  void grow(inout vec3 at, vec4 year) {
    if (paint < 2.5) return;
    if (paint < 3.5) at = mix(heart, at, dot(year, vec4(0.78, 1.06, 0.95, 0.0)));
    else if (paint < 4.5) return;
    else if (paint < 5.5) at.y *= dot(year, vec4(0.7, 1.5, 1.0, 0.5));
    else if (paint < 6.5) at.y *= dot(year, vec4(0.45, 1.0, 0.4, 0.12));
    else if (paint < 7.5) at.y *= dot(year, vec4(1.0, 0.75, 0.3, 0.1));
    else if (paint < 8.5) at *= dot(year, vec4(1.15, 1.0, 0.5, 0.0));
    else if (paint < 9.5) at *= year.x * 1.2;
    else if (paint < 10.5) at = mix(heart, at, dot(year, vec4(0.0, 0.7, 1.0, 0.0)));
    else at *= year.y;
  }
  vec3 plantColour(vec3 c, vec4 year, vec3 place) {
    if (paint < 3.5) {
      float light = dot(c, vec3(0.3, 0.59, 0.11)) / 0.25; // keeps the shades of the crown
      float taste = chance(vec3(place.z, 29.0, place.x));
      vec3 turned = taste < 0.4 ? mix(vec3(0.5, 0.045, 0.03), vec3(0.8, 0.2, 0.025), taste / 0.4)
        : mix(vec3(0.8, 0.2, 0.025), vec3(0.88, 0.52, 0.06), (taste - 0.4) / 0.6);
      // Nearly half of the trees blossom before they turn green.
      vec3 young = taste < 0.45 ? mix(vec3(0.88, 0.42, 0.52), vec3(0.9, 0.84, 0.8), taste / 0.45) * mix(1.0, light, 0.3)
        : c * vec3(1.7, 1.45, 0.75);
      return year.x * young + year.y * c * vec3(0.62, 0.8, 0.6) + (year.z + year.w) * turned * mix(1.0, light, 0.6);
    }
    if (paint < 5.5) return seasoned(c, year);
    if (paint < 6.5) return mix(c, vec3(0.2, 0.38, 0.07), year.x * 0.85);
    if (paint < 7.5) return mix(mix(c, vec3(0.2, 0.34, 0.07), year.y * 0.65), vec3(0.42, 0.3, 0.12), year.z + year.w);
    return c;
  }
`;

// How high the water of a lake stands at a place: many small ripples that the wind strengthens,
// and rings that spread now and then. Water lilies ride on the same ripples.
const SWELL = `
  float swell(vec2 p) {
    float breeze = 0.7 + 0.4 * min(uWind, 2.4);
    float high = breeze * (0.0115 * sin(dot(p, vec2(2.7, -1.9)) - uTime * 1.6 + 0.9 * sin(p.y * 0.9)) + 0.0085 * sin(dot(p, vec2(4.3, 1.5)) - uTime * 2.2 + 0.7 * sin(p.x * 0.8))
      + 0.006 * sin(dot(p, vec2(-2.1, 5.2)) + uTime * 1.9));
    vec2 cell = floor(p / 3.2);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 at = cell + vec2(float(i), float(j));
      float luck = fract(sin(dot(at, vec2(12.99, 78.23))) * 437.58);
      float age = uTime * 0.13 + luck * 9.0;
      vec2 middle = (at + 0.2 + 0.6 * fract(vec2(luck * 7.3, luck * 13.7) + floor(age) * vec2(0.37, 0.61))) * 3.2;
      age = fract(age);
      float edge = (distance(p, middle) - age * 2.8) * 3.7;
      high += 0.028 * exp(-edge * edge) * smoothstep(0.0, 0.1, age) * (1.0 - age) * (1.0 - age);
    }
    return high;
  }`;

// The ripples of a river: patches of chance that are carried along at different speeds, so
// that they never line up or repeat. Even waves would show as stripes from further away.
const RIPPLES = `
  float luckAt(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float bumps(vec2 p) {
    vec2 cell = floor(p), part = fract(p);
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(luckAt(cell), luckAt(cell + vec2(1.0, 0.0)), part.x), mix(luckAt(cell + vec2(0.0, 1.0)), luckAt(cell + vec2(1.0, 1.0)), part.x), part.y) - 0.5;
  }
  float ripples(vec2 lane, vec2 p) {
    float along = lane.x + 200.0;
    vec2 bent = vec2(along, lane.y + 50.0) + 0.7 * vec2(bumps(p * 0.8 + 90.0), bumps(p * 0.8 + 140.0));
    float high = 0.05 * bumps(vec2(bent.x * 1.1 - uTime * 0.9, bent.y * 1.5))
      + 0.036 * bumps(mat2(0.8, 0.6, -0.6, 0.8) * vec2(bent.x * 2.0 - uTime * 2.3, bent.y * 2.4) + 300.0)
      + 0.02 * bumps(mat2(0.6, -0.8, 0.8, 0.6) * vec2(bent.x * 3.0 - uTime * 2.6, bent.y * 3.2) + 500.0);
    return high * (0.75 + 1.1 * bumps(vec2(along * 0.35 - uTime * 0.25, bent.y * 0.6))); // livelier in some places
  }`;

// The current of a river, parting around its stones. uStones is a small picture that holds
// one stone for each tile: its place, its size (below 0 where the river is planned the other
// way than it flows) and the way the water runs. `lane` is how far along and across the river
// a place is; the threads follow it, so they bend around the stones.
const AROUND_STONES = `
  uniform highp sampler2D uStones;
  float partAround(vec2 p, inout vec2 lane) {
    float foam = 0.0;
    ivec2 tile = ivec2(round(p)) + textureSize(uStones, 0) / 2;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec4 stone = texelFetch(uStones, tile + ivec2(i, j), 0);
      float size = abs(stone.z);
      if (size < 0.01) continue;
      vec2 down = vec2(cos(stone.w), sin(stone.w)), from = (p - stone.xy) / size;
      vec2 at = vec2(dot(from, down), dot(from, vec2(-down.y, down.x))); // downstream, and across
      float away = max(length(at), 0.001);
      lane.y -= sign(stone.z) * at.y * size / max(1.0, away * away);
      // Water piles up in front, slips past both sides, and trails off behind in broken streaks.
      float broken = grainAt(vec2(at.x * 0.9 - uTime * 1.9 + stone.x * 7.0, at.y * 3.6 + stone.y * 5.0));
      float collar = smoothstep(0.34, 0.0, abs(away - 1.02)) * smoothstep(0.75, -0.5, at.x / away) * (0.7 + 0.3 * broken);
      float open = 1.0 + 0.13 * at.x;
      float trail = smoothstep(open + 0.25, open - 0.35, abs(at.y)) * (0.45 + 0.55 * smoothstep(0.2, 1.0, abs(at.y) / open));
      float wake = trail * smoothstep(0.2, 1.1, at.x) * smoothstep(5.5, 0.6, at.x) * smoothstep(0.42, 0.85, broken) * 0.8;
      foam = max(foam, max(collar, wake));
    }
    return foam;
  }`;

function extend(material, uniforms, { vertexTop = '', begin = '', colour = '', project = null, fragmentTop = '', start = '', drabColour = '', emissive = '' }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WEATHER}\n${WAVE}\n${FADE_AT}\n${vertexTop}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${begin}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${colour}`);
    if (project) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', project);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${WEATHER}\n${WAVE}\nvarying float vFade;\n${fragmentTop}`)
      .replace('void main() {', `void main() {\n${DISSOLVE}\n${start}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${drabColour}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`);
  };
  // Tells three.js which materials may share one compiled program.
  const key = [vertexTop, begin, colour, project, fragmentTop, start, drabColour, emissive].join('|');
  material.customProgramCacheKey = () => key;
  return material;
}

// How brightly a carving shines: it swells and fades slowly, each when its turn comes.
const PULSE = 'float pulseAt(float phase) { return pow(0.5 + 0.5 * sin(uTime * 1.1 - phase * 6.2832), 3.0); }';

const ON_GROUND = {
  vertexTop: 'varying vec2 vPlace; attribute vec2 home;',
  begin: `
    vPlace = position.xz;
    vFade = fadeAt(home);
    if (position.y > -0.25) transformed.y *= levelAt(position.xz); // the top, not the soil below
    transformed.y += liftAt(position.xz);`,
  // Old and new overlap a little when the land's shape changes, to hide the seam.
  start: 'if (waveDepth(vPlace) < (uFront.w > 0.99 ? -0.5 : 0.0)) discard;',
  fragmentTop: 'varying vec2 vPlace;',
  // In autumn fallen leaves lie in the grass, when seen from close enough.
  drabColour: `
    vec4 year = seasonsAt(patchLuck(vPlace));
    float grassy = greenness(diffuseColor.rgb);
    // The gold of ripe corn is green in spring.
    vec3 field = diffuseColor.rgb;
    float corn = smoothstep(2.35, 2.5, field.g / max(field.b, 0.001)) * step(field.g, field.r);
    diffuseColor.rgb = mix(field, vec3(0.62, 1.05, 0.2) * field.g, corn * year.x * 0.85);
    diffuseColor.rgb = seasoned(diffuseColor.rgb, year);
    float finest = fwidth(vPlace.x) * 13.0;
    if (year.z * grassy > 0.01 && finest < 1.2) {
      vec2 cell = floor(vPlace * 13.0);
      vec2 luck = fract(sin(vec2(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)))) * 43758.5);
      float leaf = step(luck.x, 0.13) * step(distance(fract(vPlace * 13.0), 0.35 + 0.3 * luck.yx), 0.3);
      vec3 fallen = mix(vec3(0.62, 0.1, 0.03), vec3(0.85, 0.42, 0.05), luck.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, fallen, leaf * year.z * grassy * smoothstep(1.2, 0.5, finest));
    }
    diffuseColor.rgb = weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.3);`,
  emissive: 'totalEmissiveRadiance += shineAt(vPlace) + diffuseColor.rgb * auroraOn(vPlace);',
};

// Each drawing has its own set, so two drawings can be on either side of a wave.
export function createMaterials() {
  // All zeros means no wave. (An empty Vector4 would end in 1, and hide everything.)
  const wave = { value: new THREE.Vector4(0, 0, 0, 0) };
  const front = { value: new THREE.Vector4(1, 0, 0, 0) };
  const starts = { value: null };
  const stones = { value: null };
  const roofs = COLOURS.roof.map((hex) => new THREE.Color(hex));
  const shared = { uWave: wave, uFront: front, uStarts: starts, uStones: stones, uTime: LIFE.time, uNight: LIFE.night, uYear: LIFE.year,
    uWindows: LIFE.windows, uFires: LIFE.fires,
    uSnow: LIFE.snow, uWet: LIFE.wet, uRain: LIFE.rain, uGloom: LIFE.gloom, uWind: LIFE.wind, uDrift: LIFE.drift, uAurora: LIFE.aurora, uAuroraTime: LIFE.time, uRift: LIFE.rift, uRoofs: { value: roofs } };

  const ground = extend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), shared, ON_GROUND);
  const water = extend(new THREE.MeshLambertMaterial({ vertexColors: true }), shared, {
    ...ON_GROUND,
    // The water rises and falls, see SWELL. It is calm at the shore, under ice and when neglected.
    vertexTop: `${ON_GROUND.vertexTop} uniform float uTime; attribute float move; attribute float wet; attribute vec3 stream;
      varying float vWet, vMove, vFlow; varying vec3 vStream; varying vec3 vSurface;
      ${SWELL}
      ${RIPPLES}`,
    begin: `${ON_GROUND.begin}
      vWet = wet;
      vMove = move * (1.0 - seasonsAt(patchLuck(position.xz * 1.7)).w);
      vStream = stream;
      vFlow = move * stream.z;
      // A river has hardly any swell, but uneven ripples of its own.
      transformed.y += swell(position.xz) * vMove * (0.22 + 0.78 * smoothstep(0.0, 0.45, wet)) * (1.0 - 0.85 * stream.z);
      if (vFlow > 0.0) transformed.y += vFlow * smoothstep(0.0, 0.3, wet) * ripples(stream.xy, position.xz);
      vSurface = transformed;`,
    fragmentTop: `${ON_GROUND.fragmentTop} uniform float uTime; varying float vWet, vMove, vFlow; varying vec3 vSurface, vStream;
      float speck(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
      float grainAt(vec2 p) {
        vec2 cell = floor(p), part = fract(p);
        part *= part * (3.0 - 2.0 * part);
        return mix(mix(speck(cell), speck(cell + vec2(1.0, 0.0)), part.x), mix(speck(cell + vec2(0.0, 1.0)), speck(cell + vec2(1.0, 1.0)), part.x), part.y);
      }
      ${AROUND_STONES}`,
    // Rain draws rings on the water, each in its own small square.
    drabColour: `
      // Each small piece of the surface catches the light in its own way as it moves.
      vec3 slope = cross(dFdx(vSurface), dFdy(vSurface));
      slope = normalize(slope) * (slope.y < 0.0 ? -1.0 : 1.0);
      float facing = dot(slope.xz, vec2(-0.75, 0.55));
      diffuseColor.rgb *= 1.0 + 2.2 * facing;
      diffuseColor.rgb += vec3(0.3, 0.33, 0.3) * smoothstep(0.08, 0.24, facing) * (1.0 - uGloom);
      // Clear and pale in the shallows, with foam that laps against the shore.
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15 + vec3(0.035, 0.11, 0.09) * min(1.0, vMove * 2.0 + 0.2), smoothstep(0.3, 0.0, vWet));
      float bent = sin(vPlace.x * 2.1 + 1.6 * sin(vPlace.y * 1.7)) + sin(vPlace.y * 2.6 - vPlace.x);
      float lap = vWet - 0.055 - 0.04 * sin(uTime * 0.9 + bent * 1.2);
      float foam = smoothstep(0.028, 0.0, abs(lap)) * (0.55 + 0.45 * sin(bent * 2.3 + uTime * 0.3)) + 0.7 * smoothstep(0.03, 0.0, vWet);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.95, 0.96), foam * vMove * min(0.9, 0.45 + 0.2 * uWind));
      // The current: a few fine, faint threads, drawn out along the river and carried down it.
      // From far away, where they would only be noise, they fade.
      float close = smoothstep(0.075, 0.02, max(fwidth(vPlace.x), fwidth(vPlace.y)));
      if (vStream.z > 0.01) {
        vec2 lane = vStream.xy;
        float foamy = partAround(vPlace, lane);
        float along = lane.x - uTime * 0.8;
        float thread = grainAt(vec2(along * 0.55, lane.y * 17.0 + 0.6 * sin(lane.x * 0.7)));
        float here = smoothstep(0.35, 0.75, grainAt(vec2(along * 0.35 + 70.0, lane.y * 1.6))); // they come and go
        float dark = grainAt(vec2(along * 0.4 + 40.0, lane.y * 3.0));
        float middle = smoothstep(0.02, 0.25, vWet);
        diffuseColor.rgb *= 1.0 - 0.09 * vStream.z * smoothstep(0.45, 0.85, dark) * middle * min(1.0, vFlow * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.88, 0.92), 0.24 * vFlow * smoothstep(0.66, 0.95, thread) * here * middle * close);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.94, 0.96), 0.6 * vFlow * foamy);
      }
      diffuseColor.rgb *= cloudShade(vPlace) * (1.0 - 0.25 * uGloom);
      // In winter the water freezes over, one patch after another.
      float wet = smoothstep(0.0, 0.05, diffuseColor.b - diffuseColor.r); // not dried out
      diffuseColor.rgb = mix(weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.0), diffuseColor.rgb, wet);
      // The middle of a river stays open, because the water there never rests.
      float ice = wet * seasonsAt(patchLuck(vPlace * 1.7)).w * 0.86 * (1.0 - smoothstep(0.0, 0.28, vStream.z) * smoothstep(0.17, 0.25, vWet + 0.05 * sin(vPlace.x * 3.1 + 2.0 * sin(vPlace.y * 2.3))));
      if (ice > 0.0) {
        float line = abs(sin(vPlace.x * 1.3 + 1.7 * sin(vPlace.y * 1.1)) + 0.6 * sin(vPlace.y * 2.3 - vPlace.x));
        vec3 frozen = vec3(0.5, 0.69, 0.79) + 0.2 * smoothstep(0.045, 0.0, line);
        float drifted = 0.5 + 0.5 * sin(vPlace.x * 1.1 + 2.0 * sin(vPlace.y * 0.6 + 1.0));
        frozen = mix(frozen, vec3(0.9, 0.95, 1.0), smoothstep(0.55, 0.9, drifted) * uSnow * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, frozen * cloudShade(vPlace), ice);
      }
      if (uRain > 0.0 && ice < 0.4) {
        for (int i = 0; i < 2; i++) {
          vec2 at = vPlace * 4.6 + float(i) * 0.5;
          vec2 cell = floor(at);
          float luck = fract(sin(dot(cell, vec2(12.99, 78.23)) + float(i)) * 437.58);
          float age = uTime * 1.3 + luck * 9.0;
          float again = fract(sin(floor(age) * 7.7 + luck * 90.0) * 91.7);
          age = fract(age);
          float away = distance(fract(at), vec2(0.35 + 0.3 * luck, 0.35 + 0.3 * again));
          float ring = smoothstep(0.07, 0.0, abs(away - age * 0.32)) * (1.0 - age);
          if (again < uRain) diffuseColor.rgb += ring * 0.2;
        }
      }`,
  });

  // Where a river leaves the land it falls, in streaks that thin out into spray. `stream` is
  // how far down it has come, and how far across.
  const falls = extend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), shared, {
    vertexTop: 'attribute vec2 home; attribute vec3 stream; attribute float wet; attribute float move; varying vec3 vStream; varying vec2 vPlace; varying float vWet, vMove;',
    begin: 'vPlace = position.xz; vFade = fadeAt(home); vStream = stream; vWet = wet; vMove = move; transformed.y += liftAt(position.xz);',
    fragmentTop: 'uniform float uTime, uNight; varying vec3 vStream; varying vec2 vPlace; varying float vWet, vMove; float speck(float n) { return fract(sin(n * 12.99) * 437.58); }',
    start: `
      if (waveDepth(vPlace) < 0.0) discard;
      float strand = floor(vStream.y * 16.0);
      float winter = seasonsAt(patchLuck(vPlace * 1.7)).w;
      float falling = sqrt(vStream.x) * 3.2 - uTime * 1.5 * mix(1.0, 0.35, winter);
      float piece = speck(strand + floor(falling * 2.2 + speck(strand) * 5.0) * 7.0);
      if (vWet < 0.02 || piece < vStream.x * 1.25 - 0.22 + (1.0 - vMove) * 0.25) discard;`,
    drabColour: `
      diffuseColor.rgb *= 0.86 + 0.24 * piece;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.93, 0.98), winter * 0.5) * cloudShade(vPlace) * (1.0 - 0.25 * uGloom);`,
    emissive: 'totalEmissiveRadiance += shineAt(vPlace) + diffuseColor.rgb * vec3(0.16, 0.2, 0.22) * (1.0 - 0.75 * uNight) + diffuseColor.rgb * auroraOn(vPlace);',
  });

  // Roads lie on the ground, and are always drawn just in front of it.
  const road = extend(new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), shared, ON_GROUND);

  const models = {};
  for (const [stage, look] of Object.entries(STAGE_LOOK)) {
    models[stage] = extend(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      ...shared, uLight: { value: look.light }, uMove: { value: look.move }, uDrab: { value: look.drab },
    }, {
      vertexTop: `
        attribute float sway;
        attribute float glow;
        attribute float paint;
        attribute vec3 pose;
        attribute float hover;
        uniform float uNight;
        varying vec2 vPlace;
        ${AT_HOME}
        ${GROWING}
        ${PULSE}
        ${SWELL}
        uniform float uWindows;
        uniform vec3 uRoofs[${COLOURS.roof.length}];
        varying vec3 vLamp;
        uniform float uMove;
        uniform float uDrab;
        uniform float uLight;
        varying float vGlow;
        varying vec3 vShine;`,
      colour: `
        vec4 year = ownSeason(instanceMatrix[3].xyz);
        if (paint > 2.5) vColor.rgb = plantColour(vColor.rgb, year, instanceMatrix[3].xyz);
        else if (paint > 1.5) vColor.rgb = color * uRoofs[int(chance(vec3(instanceMatrix[3].x, 71.0, instanceMatrix[3].z)) * ${COLOURS.roof.length}.0)];
        else if (paint > 0.5) vColor.rgb = color;`,
      begin: `
        grow(transformed, year);
        vGlow = glow;
        vPlace = instanceMatrix[3].xz + position.xz * 0.5;
        if (glow < -1.5 || pose != vec3(0.0)) { // an animal
          float own = float(gl_InstanceID) * 1.7;
          if (glow > -3.5 && glow < -1.5) { // legs swing from the hip, and fold away under a lying animal
            transformed.x += (0.09 - transformed.y) * pose.x * (glow > -2.5 ? 0.75 : -0.75);
            transformed.y = mix(transformed.y, 0.09, pose.z);
          } else if (glow > -4.5 && glow < -3.5) { // the head goes down to the grass, and chews
            float low = pose.y * (1.2 + 0.07 * sin(uTime * 6.0 + own)) + 0.05 * sin(uTime * 0.9 + own) - 0.08 * abs(pose.x);
            vec2 neck = transformed.xy - vec2(0.085, 0.145);
            transformed.xy = vec2(0.085, 0.145 - 0.02 * pose.y) + vec2(neck.x * cos(low) + neck.y * sin(low), neck.y * cos(low) - neck.x * sin(low));
          } else if (glow > -5.5 && glow < -4.5) {
            float swish = sin(uTime * 4.0 + own) * smoothstep(-0.2, 0.6, sin(uTime * 0.7 + own * 2.0));
            transformed.z += (0.18 - transformed.y) * swish * 0.6;
          }
          if (glow > -5.5) transformed.y += abs(pose.x) * 0.008 - pose.z * 0.058;
        }
        vec3 place = instanceMatrix[3].xyz;
        vLamp = vec3(1.0, 0.62, 0.22);
        if (glow > 0.65 && glow < 1.5) {
          vec3 who = vec3(place.x, floor((glow - 0.7) * 1000.0 + 0.5) * 3.0, place.z);
          float busy = 0.5 + chance(vec3(place.z, 41.0, place.x)); // some houses are livelier
          float taste = chance(who + 19.0);
          if (!isOn(who, uWindows * busy, ${HOMES.windowChanges.toFixed(1)}, uTime)) vLamp *= 0.0;
          else if (taste > 0.95) vLamp = vec3(0.35, 0.55, 0.85); // the cool light of a screen
          else vLamp = mix(vec3(0.8, 0.4, 0.12), vec3(1.0, 0.72, 0.36), taste);
        }
        vShine = shineAt(place.xz) * 0.6;
        float wind = sin(uTime * 1.3 + place.x * 0.6 + place.z * 0.4)
          + 0.4 * sin(uTime * 2.9 + place.x * 1.7 - place.z);
        // Everything sways the way the wind blows, however it is turned, and leans over in a storm.
        vec3 blown = (vec3(0.8, 0.0, -0.6) * mat3(instanceMatrix)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
        transformed += blown * length(instanceMatrix[1].xyz) * sway * uMove * (wind * uWind * 0.05 + max(0.0, uWind - 1.2) * 0.085);
        if (glow < -0.5 && glow > -1.5) { // the sails of a windmill, around their hub
          float turn = uTime * uMove * 0.7 + place.x;
          vec2 arm = transformed.xy - vec2(0.0, 1.0);
          transformed.xy = vec2(0.0, 1.0) + vec2(arm.x * cos(turn) - arm.y * sin(turn), arm.x * sin(turn) + arm.y * cos(turn));
        }
        if (glow > 3.95) { // falling water
          vGlow = 0.0;
          vColor.rgb *= 1.0 + 0.3 * uMove * sin(uTime * 7.0 + position.y * 11.0 + position.x * 9.0);
          transformed.x += 0.025 * uMove * sin(uTime * 3.0 + position.y * 5.0);
        } else if (glow > 2.95) { // a carving
          vGlow = 0.0;
          vShine += color.rgb * uLight * (0.12 + 1.1 * pulseAt((glow - 3.0) / 0.9)) * (0.75 + 0.45 * uNight);
        } else if (glow > 1.5) {
          transformed.y *= 1.0 + 0.18 * sin(uTime * 9.0 + position.x * 40.0) + 0.1 * sin(uTime * 15.0);
          transformed.x += 0.02 * sin(uTime * 7.0) * position.y * 4.0;
          transformed.y *= mix(0.45, 1.0, uLight);
        }
        if (hover > 3.5) { // a water lily follows the water under it
          transformed.y += uMove * swell((instanceMatrix * vec4(transformed, 1.0)).xz);
        } else if (hover > 0.5) {
          // A ruined island falls while its new drawing appears.
          if (uDrab > 0.9 && uWave.w > 1.5) {
            float fell = fadeAt(place.xz);
            transformed.y += 2.4 * (1.0 - fell * fell);
          }
          if (hover > 1.5) { // 2: loose pieces that circle around, 3: whole rings that turn the other way
            float turn = uTime * uMove * (hover > 2.5 ? -0.3 : 0.12);
            transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz;
          }
          transformed.y += uMove * (0.05 + 0.04 * min(hover, 2.0)) * sin(uTime * 0.7 + place.x + (hover > 2.5 ? 0.9 : (hover - 1.0) * (1.3 + position.x * 4.0)));
        }
        ${WAVE_ON_MODEL}`,
      fragmentTop: `
        uniform float uNight;
        uniform float uLight;
        uniform float uDrab;
        varying vec2 vPlace;
        varying float vGlow;
        varying vec3 vLamp;
        varying vec3 vShine;`,
      drabColour: `
        if (vGlow < 1.5) {
          float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, grey * vec3(1.0, 0.9, 0.74), uDrab);
          if (vGlow > -5.5) diffuseColor.rgb = weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.16);
        }`,
      emissive: `
        totalEmissiveRadiance += vShine + diffuseColor.rgb * auroraOn(vPlace);
        if (vGlow > 1.5) totalEmissiveRadiance += diffuseColor.rgb * 0.8;
        else if (vGlow > 0.5) totalEmissiveRadiance += vLamp * uNight * 1.3 * uLight;`,
    });
  }

  // Chimney smoke: each puff rises, drifts, swells and fades away by shrinking.
  const smoke = extend(new THREE.MeshLambertMaterial({ color: 0xe6e6e6 }), shared, {
    vertexTop: `${AT_HOME} uniform float uFires;`,
    begin: `
      vec3 place = instanceMatrix[3].xyz;
      float age = fract(uTime * 0.13 + instanceMatrix[0].x);
      transformed *= sin(age * 3.14159) * (0.5 + age * 0.9);
      // Asks whether the fire burned when this puff left the chimney, so smoke
      // begins and ends at the bottom.
      if (!isOn(vec3(place.x, 23.0, place.z), uFires, ${HOMES.fireChanges.toFixed(1)}, uTime - age / 0.13)) transformed *= 0.0;
      ${WAVE_ON_MODEL}
      transformed += vec3(0.28 * age * age * uWind, age * 1.1, 0.06 * sin(age * 6.0 + place.x) - 0.21 * age * age * uWind);`,
    // The matrix carries a place and a starting age, not a real turn or size.
    project: `
      vec4 mvPosition = modelViewMatrix * vec4(transformed + place, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
  });

  // Warm light on the ground around fires and houses after dark.
  const groundLight = (colour) => Object.assign(extend(new THREE.MeshBasicMaterial({
    vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }), shared, { begin: `vec3 place = instanceMatrix[3].xyz;\n${WAVE_ON_MODEL}` }), { color: colour });
  const glow = groundLight(LIFE.glow);
  const homeGlow = groundLight(LIFE.homeGlow);

  // The ground around standing stones brightens as they do, also a little by day.
  const pulse = extend(new THREE.MeshBasicMaterial({
    vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }), shared, {
    vertexTop: 'uniform float uTime, uNight;',
    colour: 'vColor.rgb *= (0.12 + 0.5 * uNight) * (0.65 + 0.35 * sin(uTime * 1.1));',
    begin: `vec3 place = instanceMatrix[3].xyz;\n${WAVE_ON_MODEL}`,
  });

  // Shadows follow the same rules, so nothing casts a shadow while it is hidden.
  const shadow = extend(new THREE.MeshDepthMaterial(), shared, {
    vertexTop: `attribute float paint;\n${AT_HOME}\n${GROWING}`,
    begin: `
      vec3 place = instanceMatrix[3].xyz;
      grow(transformed, ownSeason(place));
      ${WAVE_ON_MODEL}
      if (uWave.w > 1.5 && vFade < 0.5) transformed *= 0.0;
      if (uWave.w < -1.5 && vFade >= 0.5) transformed *= 0.0;
      vFade = uWave.w > 0.0 ? 2.0 : -1.0; // whole shadows, without the grain`,
  });

  const groundShadow = extend(new THREE.MeshDepthMaterial(), shared, { ...ON_GROUND, emissive: '' });

  return {
    groundShadow, ground, road, water, falls, models, smoke, glow, homeGlow, pulse, shadow,
    // The eight roof colours of the land being drawn.
    setRoofs(list) { list.forEach((hex, i) => roofs[i].setHex(hex)); },
    // `picture` comes from drawStones.
    setStones(picture) { stones.value?.dispose(); stones.value = picture; },
    hasWave: () => wave.value.w !== 0,
    // `power` goes from 0 to 1: a full recovery makes the edge stronger.
    setWave(x, z, radius, side, width = 1, power = 0) {
      wave.value.set(x, z, radius, side);
      // The edge grows out of nothing, so nothing jumps when the circle begins.
      const begun = Math.min(1, Math.max(0.001, radius / width));
      front.value.set(width * begun, SHOW.frontLift * power * begun, SHOW.frontGlow * power * begun, power);
    },
    // `picture` comes from drawStarts; `side` is 1 to fade in and -1 to fade out.
    setFade(picture, seconds, side) {
      starts.value = picture;
      wave.value.set(0, 0, seconds, side * 2);
    },
    clearWave() {
      wave.value.set(0, 0, 0, 0);
      starts.value = null;
    },
  };
}

// Sparks that fly up as the edge of the circle passes them. As with smoke, the
// matrix carries a place, and a random number instead of a real size.
export function createSparkMaterial() {
  const wave = { value: new THREE.Vector4(0, 0, 0, 0) };
  const speed = { value: 1 };
  const material = extend(new THREE.MeshBasicMaterial(), {
    uWave: wave, uFront: { value: new THREE.Vector4(1, 0, 0, 0) }, uStarts: { value: null }, uSpeed: speed,
  }, {
    vertexTop: 'uniform float uSpeed;',
    begin: `
      vec3 place = instanceMatrix[3].xyz;
      float luck = instanceMatrix[0].x;
      float since = uWave.z <= 0.0 ? -1.0 : (uWave.z - distance(place.xz, uWave.xy)) / uSpeed - luck * 0.25;
      float age = since / (${SHOW.sparkSeconds.toFixed(2)} * (0.55 + 0.3 * luck));
      vFade = 1.0;
      if (age < 0.0 || age > 1.0) transformed *= 0.0;
      else {
        float slowing = 1.0 - (1.0 - age) * (1.0 - age);
        float turn = luck * 40.0 + age * 5.0;
        transformed *= (0.5 + luck) * min(1.0, age * 8.0) * (1.0 - age * age);
        transformed += vec3(cos(turn) * 0.22 * age, slowing * (0.7 + fract(luck * 7.0) * 1.3), sin(turn) * 0.22 * age);
      }`,
    project: `
      vec4 mvPosition = modelViewMatrix * vec4(transformed + place, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
  });
  return {
    material,
    set(x, z, radius, tilesPerSecond) {
      wave.value.set(x, z, radius, 0);
      speed.value = tilesPerSecond;
    },
  };
}

// Puts the starting time of every tile in a picture the graphics chip can read.
export function drawStarts(tiles, startOf) {
  let reach = 1;
  for (const { x, z } of tiles) reach = Math.max(reach, Math.abs(x), Math.abs(z));
  const middle = reach + 2; // a margin, because reeds and trees lean over the edge
  const size = middle * 2 + 1;
  const data = new Float32Array(size * size);
  for (const tile of tiles) data[(tile.z + middle) * size + tile.x + middle] = startOf(tile);
  const picture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.FloatType);
  picture.needsUpdate = true;
  return picture;
}

// Puts the stones of the river in a picture, one for each tile, for AROUND_STONES.
export function drawStones({ props }) {
  const stones = props.filter(({ wake }) => wake);
  const middle = stones.reduce((most, { home: [x, z] }) => Math.max(most, Math.abs(x), Math.abs(z)), 0) + 2;
  const size = middle * 2 + 1;
  const data = new Float32Array(size * size * 4);
  for (const { x, z, home, wake } of stones) data.set([x, z, wake.size * wake.flow, wake.way], ((home[1] + middle) * size + home[0] + middle) * 4);
  const picture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  picture.needsUpdate = true;
  return picture;
}
