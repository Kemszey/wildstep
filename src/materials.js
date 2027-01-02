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
  beam: { value: new THREE.Vector4(0, 0, 0, 0) }, // of the lighthouse: its place, the way it points, and how bright: see lighthouse.js
  wind: { value: 1 },
  blow: { value: new THREE.Vector2(0.8, -0.6) }, // the way it blows, as x and z: see blowsAt in forecast.js
  heave: { value: 0 }, // how high the sea goes, from 0 to 1 in the heaviest storm
  roll: { value: 0 },  // the time of its waves, which hurry in a storm
  drift: { value: new THREE.Vector2() }, // how far the shadows of clouds have moved, in tiles
  shade: { value: new THREE.Vector3(0, 0.1, 0) }, // those shadows: how dark, one part of their size, and where they begin
};

// Patches of chance, for snow, water and mist.
const BUMPS = `
  // In whole numbers, so that rounding can never make neighbouring places disagree.
  float luckAt(vec2 cell) {
    uint n = uint(int(cell.x)) * 1597334677u ^ uint(int(cell.y)) * 3812015801u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    return float((n ^ (n >> 16u)) >> 8u) / 16777216.0;
  }
  float bumps(vec2 p) {
    vec2 cell = floor(p), part = p - cell;
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(luckAt(cell), luckAt(cell + vec2(1.0, 0.0)), part.x), mix(luckAt(cell + vec2(0.0, 1.0)), luckAt(cell + vec2(1.0, 1.0)), part.x), part.y) - 0.5;
  }`;

// What weather does to a surface. Clouds cast wide soft shadows, rain darkens the
// land, and snow lies on everything that faces up, starting in patches.
// `luck` lets some trees and patches of grass meet each season earlier than others.
const WEATHER = `${BUMPS}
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
  uniform vec2 uDrift, uBlow; // uBlow is the way the wind blows, one tile long
  uniform vec3 uShade;
  // The shadows of clouds: from chance, in sizes that travel at different speeds, so that each one slowly
  // changes its shape on the way. They take away more of the warm light than of the blue.
  vec3 cloudShade(vec2 p) {
    if (uShade.x < 0.004) return vec3(1.0);
    vec2 from = (p - uDrift) * uShade.y, slower = (p - uDrift * 0.86) * uShade.y;
    from += 0.6 * vec2(bumps(from * 0.9 + 40.0), bumps(from * 0.9 + 90.0));
    float n = 0.95 * bumps(mat2(0.83, 0.56, -0.56, 0.83) * from) + 0.4 * bumps(mat2(0.36, -0.93, 0.93, 0.36) * slower * 2.3 + 30.0)
      + 0.14 * bumps(mat2(0.95, 0.31, -0.31, 0.95) * slower * 5.1 + 60.0);
    return 1.0 - uShade.x * smoothstep(uShade.z - 0.05, uShade.z + 0.07, n) * vec3(1.0, 0.95, 0.82);
  }
  // Where snow lies: wide drifts, smaller patches between them, and frayed edges, all from chance and at
  // odd angles. Even waves would show as stripes. Everything is white well before a winter cover (snowLies).
  float snowOn(vec2 p) {
    if (uSnow < 0.01) return 0.0;
    if (uSnow > 0.84) return 1.0;
    vec2 bent = p + 1.1 * vec2(bumps(p * 0.45 + 20.0), bumps(p * 0.45 + 70.0));
    float drifts = 0.55 * bumps(mat2(0.83, 0.56, -0.56, 0.83) * bent * 0.42 + 110.0)
      + 0.5 * bumps(mat2(0.36, -0.93, 0.93, 0.36) * bent * 1.05 + 160.0)
      + 0.24 * bumps(mat2(0.95, 0.31, -0.31, 0.95) * bent * 2.7 + 230.0)
      + 0.13 * bumps(mat2(0.6, 0.8, -0.8, 0.6) * p * 7.5 + 310.0);
    float late = clamp(0.45 + 0.62 * drifts, 0.04, 0.72);
    return smoothstep(late, late + 0.1, uSnow);
  }
  // Fir trees hold snow however steep they are: needles goes from 1 at the foot of each tier to 2 at
  // its tip, and the ends of the branches stay green. It is 0 for everything else.
  vec3 weathered(vec3 colour, vec3 facing, mat4 view, vec2 p, float dark, float needles) {
    colour *= 1.0 - dark * uWet;
    float up = dot(normalize(facing), (view * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float lying = snowOn(p);
    return cloudShade(p) * mix(colour, vec3(0.93, 0.97, 1.0), lying * (needles > 0.5 ? smoothstep(-0.03, 0.03, needles - 1.21 - 0.11 * sin(p.x * 43.0 + needles * 5.0) * sin(p.y * 37.0 + p.x * 9.0)) * smoothstep(-0.1, 0.1, up) : smoothstep(0.3, 0.65, up)) * 0.94);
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
    return seasonsAt(paint < 3.5 || paint > 13.5 || (paint > 9.5 && paint < 10.5) ? chance(vec3(place.x, 13.0, place.z)) : patchLuck(place.xz));
  }
  void grow(inout vec3 at, vec4 year) {
    if (paint < 2.5) return;
    if (paint < 3.5 || paint > 13.5) at = mix(heart, at, dot(year, vec4(0.78, 1.06, 0.95, 0.0)));
    else if (paint < 4.5) return;
    else if (paint < 5.5) at.y *= dot(year, vec4(0.7, 1.5, 1.0, 0.5));
    else if (paint < 6.5) at.y *= dot(year, vec4(0.45, 1.0, 0.4, 0.12));
    else if (paint < 7.5) at.y *= dot(year, vec4(1.0, 0.75, 0.3, 0.1));
    else if (paint < 8.5) at *= dot(year, vec4(1.15, 1.0, 0.5, 0.0));
    else if (paint < 9.5) at *= year.x * 1.2;
    else if (paint < 10.5) at = mix(heart, at, dot(year, vec4(0.0, 0.7, 1.0, 0.0)));
    else if (paint < 11.5) at *= year.y;
  }
  vec3 plantColour(vec3 c, vec4 year, vec3 place) {
    if (paint > 13.5) { // a larch: fresh green, then deep green, then pure gold, never red
      float light = dot(c, vec3(0.3, 0.59, 0.11)) / 0.3;
      vec3 gold = mix(vec3(0.76, 0.4, 0.04), vec3(0.88, 0.6, 0.08), chance(vec3(place.z, 29.0, place.x)));
      return year.x * c * vec3(1.5, 1.45, 0.75) + year.y * c * vec3(0.62, 0.8, 0.6) + (year.z + year.w) * gold * mix(1.0, light, 0.6);
    }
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

// Chance for water. `bumps` is a pattern that keeps its shape; carried along, it slides like a
// picture. In `living` every point rises and falls in a time of its own, so that no wave keeps
// its shape for long. Nothing on the water may come from even sine waves: those show as stripes.
const LIVING = `
  float restless(vec2 cell, float t) {
    float luck = luckAt(cell);
    return 0.5 * sin(6.2832 * luck + t * (0.6 + 0.8 * fract(luck * 57.0)));
  }
  float living(vec2 p, float t) {
    vec2 cell = floor(p), part = p - cell;
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(restless(cell, t), restless(cell + vec2(1.0, 0.0), t), part.x), mix(restless(cell + vec2(0.0, 1.0), t), restless(cell + vec2(1.0, 1.0), t), part.x), part.y);
  }`;

// How high the water of a lake stands at a place. A lake rests: the sea rolls and a river runs,
// but here there is only a faint breath of wind, and now and then a wide ring that spreads.
// The waves must travel further than they change: bumps that rise and fall on the spot look
// like stones just below the surface. Water lilies ride on the same waves.
const SWELL = `
  float swell(vec2 p) {
    float breeze = 0.24 + 0.22 * min(uWind, 2.4); // only a storm wakes it up
    vec2 lane = vec2(dot(p, uBlow), dot(p, vec2(-uBlow.y, uBlow.x))); // with the wind, and across it
    lane += 0.9 * vec2(living(p * 0.27 + 40.0, uTime * 0.09), living(p * 0.27 + 140.0, uTime * 0.08)); // so that no crest is straight
    float high = 0.056 * living(vec2(lane.x * 0.85 - uTime * 0.36, lane.y * 0.34) + 210.0, uTime * 0.35)
      + 0.034 * living(mat2(0.9, 0.44, -0.44, 0.9) * vec2(lane.x * 1.4 - uTime * 0.55, lane.y * 0.6) + 330.0, uTime * 0.5);
    // Breaths of wind wander over the lake: a shimmer here, a mirror there.
    high *= breeze * (0.8 + 1.1 * living(vec2(lane.x * 0.2 - uTime * 0.07, lane.y * 0.2) + 510.0, uTime * 0.15));
    vec2 cell = floor(p / 3.2);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 at = cell + vec2(float(i), float(j));
      float luck = fract(sin(dot(at, vec2(12.99, 78.23))) * 437.58);
      float age = uTime * (0.06 + 0.04 * fract(luck * 31.0)) + luck * 9.0;
      float turn = floor(age);
      age -= turn;
      float rare = step(0.6, fract(luck * 17.3 + turn * 0.618)); // most of the time there is none
      vec2 middle = (at + 0.2 + 0.6 * fract(vec2(luck * 7.3, luck * 13.7) + turn * vec2(0.37, 0.61))) * 3.2;
      float edge = (distance(p, middle) - age * 2.6) * 2.6;
      high += 0.03 * rare * exp(-edge * edge) * smoothstep(0.0, 0.15, age) * (1.0 - age) * (1.0 - age);
    }
    return high;
  }`;

// The ripples of a river: patches of chance that are carried along at different speeds, so
// that they never line up or repeat. Even waves would show as stripes from further away.
const RIPPLES = `
  float ripples(vec2 lane, vec2 p) {
    float along = lane.x + 200.0;
    vec2 bent = vec2(along, lane.y + 50.0) + 0.7 * vec2(bumps(p * 0.8 + 90.0), bumps(p * 0.8 + 140.0));
    float high = 0.05 * bumps(vec2(bent.x * 1.1 - uTime * 0.9, bent.y * 1.5))
      + 0.036 * bumps(mat2(0.8, 0.6, -0.6, 0.8) * vec2(bent.x * 2.0 - uTime * 2.3, bent.y * 2.4) + 300.0)
      + 0.02 * bumps(mat2(0.6, -0.8, 0.8, 0.6) * vec2(bent.x * 3.0 - uTime * 2.6, bent.y * 3.2) + 500.0);
    return high * (0.75 + 1.1 * bumps(vec2(along * 0.35 - uTime * 0.25, bent.y * 0.6))); // livelier in some places
  }`;

// The waves of the sea: long crests that roll in towards the shore, much slower and wider than
// anything on a lake. Each one swells up, bends, and is gone after a few tiles, while others rise
// beside it. Some cross at an angle, and they come in groups with calmer water between.
// `sea` is how far out a place is, how far along the coast, how salt the water is, and how free to move.
const SURGE = `
  uniform float uHeave, uRoll;
  float surge(vec4 sea, vec2 p) {
    float bent = sea.x + 2.0 * living(p * 0.19 + 70.0, uRoll * 0.16);
    float side = sea.y + 0.7 * sin(bent * 0.5);
    float high = 0.25 * living(vec2(bent * 0.62 + uRoll * 0.34 + 90.0, side * 0.21 + 90.0), uRoll * 0.75)
      + 0.14 * living(mat2(0.88, 0.47, -0.47, 0.88) * vec2(bent * 0.95 + uRoll * 0.48 + 150.0, side * 0.42 + uRoll * 0.07 + 200.0), uRoll * 0.9)
      + 0.11 * living(mat2(0.84, -0.54, 0.54, 0.84) * vec2(bent * 0.85 + uRoll * 0.42 + 350.0, side * 0.5 - uRoll * 0.08 + 260.0), uRoll * 0.85)
      + 0.045 * living(mat2(0.8, -0.6, 0.6, 0.8) * vec2(bent * 1.6 + uRoll * 0.65 + 250.0, side * 1.1 + 300.0), uRoll * 1.4);
    high *= 0.85 + 1.1 * living(vec2(bent * 0.17 + uRoll * 0.09 + 30.0, side * 0.13 + 60.0), uRoll * 0.3);
    // A storm raises mountains further out, with steep crests and wide hollows. They calm down over a long
    // way in, so that hardly anything is left of them at the piers, which reach up to 3.5 tiles out.
    float storm = uHeave * uHeave * smoothstep(1.8, 9.0, sea.x);
    high *= 1.0 + 0.25 * uHeave + 1.5 * storm;
    high += storm * (0.9 * max(0.0, high) * max(0.0, high) - 0.03);
    return high * smoothstep(-0.1, 2.6, sea.x) * sea.w;
  }`;

// The current of a river, parting around its stones. uStones is a small picture that holds
// one stone for each tile: its place, its size (below 0 where the river is planned the other
// way than it flows) and the way the water runs. `lane` is how far along and across the river
// a place is; the threads follow it, so they bend around the stones.
const AROUND_STONES = `
  uniform highp sampler2D uStones;
  float partAround(vec2 p, inout vec2 lane) {
    float foam = 0.0;
    int wide = textureSize(uStones, 0).x;
    ivec2 tile = ivec2(round(p)) + wide / 2;
    if (min(tile.x, tile.y) < 1 || max(tile.x, tile.y) > wide - 2) return 0.0;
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

// The sea around its rocks. Every wave that hits one throws up foam, first on the side of the
// sea. The foam spreads, thins out into lace and drifts on to the beach, each time a little
// differently. `out_` is how far out a place is: breakers follow it, so they hang back at a rock
// and close again behind it. uStones holds up to three rocks for each tile, and last of all
// whether there is any nearby, because most of the sea has none.
const AROUND_ROCKS = `
  float surfAround(vec2 p, inout float out_) {
    int wide = textureSize(uStones, 0).x;
    ivec2 tile = ivec2(round(p)) + wide / 2;
    if (min(tile.x, tile.y) < 1 || max(tile.x, tile.y) > wide - 2) return 0.0;
    if (texelFetch(uStones, tile + ivec2(0, 4 * wide), 0).x < 0.5) return 0.0;
    float foam = 0.0, lag = 0.0;
    float coarse = grainAt(p * 5.0 + 20.0), fine = grainAt(p * 12.0 - uTime * 0.25);
    for (int n = 1; n < 4; n++) for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec4 rock = texelFetch(uStones, tile + ivec2(i, j + n * wide), 0);
      if (rock.z < 0.01) continue;
      vec2 in_ = vec2(cos(rock.w), sin(rock.w)), from = (p - rock.xy) / rock.z;
      vec2 at = vec2(dot(from, in_), dot(from, vec2(-in_.y, in_.x))); // towards the beach, and along it
      float away = max(length(at), 0.001), luck = fract(rock.x * 7.3 + rock.y * 3.1);
      if (away > 6.0) continue;
      for (int k = 0; k < 2; k++) { // the last two waves
        float turn = uTime * (0.15 + 0.06 * luck) + luck * 9.0 + 0.5 * float(k) + 0.12 * sin(uTime * 0.31 + luck * 20.0);
        float part = fract(turn), strong = 0.55 + 0.45 * speck(vec2(floor(turn) + float(k) * 9.0, floor(luck * 90.0)));
        float ring = length(at - vec2(1.1 * part, 0.0)) - 0.95 - 1.7 * strong * sqrt(part) - 0.5 * (coarse - 0.5);
        float lace = smoothstep(0.15 + 0.6 * part, 0.45 + 0.5 * part, fine + 0.25 * coarse);
        float early = mix(smoothstep(0.7, -0.6, at.x / away), 1.0, smoothstep(0.0, 0.3, part));
        foam = max(foam, smoothstep(0.12, 0.0, ring) * smoothstep(-0.5 - 1.1 * part, 0.0, ring) * lace * early * strong * smoothstep(0.0, 0.07, part) * pow(1.0 - part, 1.3));
      }
      // The water never quite rests against the rock itself.
      foam = max(foam, 0.85 * smoothstep(1.12 + 0.4 * coarse + 0.1 * sin(uTime * 1.1 + luck * 30.0 + at.y * 2.0), 1.0, away));
      // Streaks behind it, on their way to the beach.
      float streak = grainAt(vec2(at.x * 0.8 - uTime * 0.5 + luck * 50.0, at.y * 2.6 + luck * 20.0));
      foam = max(foam, 0.55 * smoothstep(0.5, 0.85, streak + 0.2 * fine) * smoothstep(1.25 + 0.15 * at.x, 0.5, abs(at.y)) * smoothstep(0.4, 1.2, at.x) * smoothstep(4.6, 1.4, at.x));
      lag = max(lag, 1.3 * rock.z * exp(-at.y * at.y * 0.45) * smoothstep(-1.2, 0.8, at.x) * smoothstep(5.0, 1.0, at.x));
    }
    out_ -= lag;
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
  fragmentTop: 'varying vec2 vPlace; uniform sampler2D uLeaves;',
  // In autumn fallen leaves lie in the grass around the trees that lose them: see leaves.js. From
  // far away they are too small to draw one by one, and only colour the ground.
  drabColour: `
    vec4 year = seasonsAt(patchLuck(vPlace));
    float grassy = greenness(diffuseColor.rgb);
    // The gold of ripe corn is green in spring.
    vec3 field = diffuseColor.rgb;
    float corn = smoothstep(2.35, 2.5, field.g / max(field.b, 0.001)) * step(field.g, field.r);
    diffuseColor.rgb = mix(field, vec3(0.62, 1.05, 0.2) * field.g, corn * year.x * 0.85);
    diffuseColor.rgb = seasoned(diffuseColor.rgb, year);
    float finest = fwidth(vPlace.x) * 13.0;
    vec2 strewnBy = texture2D(uLeaves, vPlace * ${SEASONS.leaves.mapParts.toFixed(1)} / vec2(textureSize(uLeaves, 0)) + 0.5).rg;
    float strewn = strewnBy.r * ${SEASONS.leaves.most.toFixed(2)};
    // The needles of larches are too fine to draw one by one: they colour the ground golden.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.4, 0.05), strewnBy.g * 0.5 * year.z * grassy);
    if (year.z * grassy * strewn > 0.002) {
      // Three layers, turned at odd angles. In each of them a leaf lies anywhere in its square, turned
      // and shaped in a way of its own, so that no rows or columns can be seen.
      float leaf = 0.0;
      vec3 fallen = vec3(0.0);
      for (int n = 0; n < 3; n++) {
        float turn = 0.4 + float(n) * 1.13;
        vec2 at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vPlace * (7.3 + float(n) * 0.9) + float(n) * 17.3;
        vec2 cell = floor(at);
        vec4 luck = fract(sin(vec4(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)), dot(cell, vec2(73.16, 52.24)), dot(cell, vec2(26.65, 94.67)))) * 43758.5);
        vec2 off = at - cell - 0.22 - 0.56 * luck.yz;
        float lies = luck.w * 40.0;
        off = mat2(cos(lies), sin(lies), -sin(lies), cos(lies)) * off * vec2(1.0, 1.5 + 0.7 * luck.y) / (0.85 + 0.3 * luck.z);
        float here = step(luck.x, strewn) * step(dot(off, off), 0.036);
        fallen = mix(fallen, mix(vec3(0.62, 0.1, 0.03), vec3(0.85, 0.42, 0.05), fract(lies)), here);
        leaf = max(leaf, here);
      }
      float near = smoothstep(1.2, 0.5, finest);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.74, 0.26, 0.04), fallen, near), mix(strewn * 0.2, leaf, near) * year.z * grassy);
    }
    diffuseColor.rgb = weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.3, 0.0);`,
  emissive: 'totalEmissiveRadiance += shineAt(vPlace) + diffuseColor.rgb * auroraOn(vPlace);',
};

// Each drawing has its own set, so two drawings can be on either side of a wave.
export function createMaterials() {
  // All zeros means no wave. (An empty Vector4 would end in 1, and hide everything.)
  const wave = { value: new THREE.Vector4(0, 0, 0, 0) };
  const front = { value: new THREE.Vector4(1, 0, 0, 0) };
  const starts = { value: null };
  const stones = { value: null };
  const leaves = { value: null };
  const out = { value: new THREE.Vector2(1, 0) }; // the way out to sea
  const quiet = { value: 0 }; // 1 where a fjord keeps the breakers out, -1 among islands
  const roofs = COLOURS.roof.map((hex) => new THREE.Color(hex));
  const shared = { uWave: wave, uFront: front, uStarts: starts, uStones: stones, uLeaves: leaves, uOut: out, uQuiet: quiet, uTime: LIFE.time, uNight: LIFE.night, uYear: LIFE.year, uHeave: LIFE.heave, uRoll: LIFE.roll,
    uWindows: LIFE.windows, uFires: LIFE.fires,
    uSnow: LIFE.snow, uWet: LIFE.wet, uRain: LIFE.rain, uGloom: LIFE.gloom, uWind: LIFE.wind, uDrift: LIFE.drift, uShade: LIFE.shade, uBlow: LIFE.blow, uAurora: LIFE.aurora, uAuroraTime: LIFE.time, uRift: LIFE.rift, uRoofs: { value: roofs } };

  const ground = extend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), shared, ON_GROUND);
  const water = extend(new THREE.MeshLambertMaterial({ vertexColors: true }), shared, {
    ...ON_GROUND,
    // The water rises and falls, see SWELL. It is calm at the shore, under ice and when neglected.
    vertexTop: `${ON_GROUND.vertexTop} uniform float uTime; attribute float move; attribute float wet; attribute vec3 stream; attribute vec2 beside; attribute float current; attribute vec4 sea;
      uniform vec2 uOut; varying float vWet, vMove, vFlow, vSlope, vCurrent; varying vec3 vStream; varying vec4 vSea; varying float vHigh;
      ${LIVING}
      ${SWELL}
      ${RIPPLES}
      ${SURGE}`,
    begin: `${ON_GROUND.begin}
      vWet = wet;
      vCurrent = current - 2.0;
      vMove = move * (1.0 - seasonsAt(patchLuck(position.xz * 1.7)).w);
      vSea = sea;
      vHigh = 0.0;
      if (sea.z > 0.0) vMove = mix(vMove, move * (1.0 - seasonsAt(patchLuck(position.xz * 1.7)).w * (1.0 - smoothstep(0.3, 1.0, sea.x))), sea.z);
      vStream = stream;
      vFlow = move * max(0.0, stream.z); // below 0 the sea is drawn to its edge
      // How much the water slants towards the light is measured at every corner, a small step
      // aside, and blended between them. If each flat piece caught the light by itself, the
      // surface would show as triangles.
      vec2 aside = 0.16 * vec2(-0.75, 0.55);
      // A river has hardly any swell, but uneven ripples of its own.
      float calm = vMove * (0.22 + 0.78 * smoothstep(0.0, 0.45, wet)) * (1.0 - 0.85 * max(0.0, stream.z)) * (1.0 - 0.7 * sea.z) * mix(1.0, sea.w, sea.z);
      float high = swell(position.xz);
      transformed.y += high * calm;
      vSlope = 0.0;
      if (sea.z < 1.0) {
        vSlope = calm * (high - swell(position.xz + aside)) / 0.16;
        vSlope /= 1.0 + 6.0 * abs(vSlope) * (1.0 - min(1.0, max(0.0, stream.z))); // on a lake no wave stands out hard
      }
      if (vFlow > 0.0) {
        float lively = vFlow * smoothstep(0.0, 0.3, wet);
        high = ripples(stream.xy, position.xz);
        transformed.y += lively * high;
        vSlope += lively * (high - ripples(stream.xy + beside, position.xz + aside)) / 0.16;
      }
      vSlope *= 1.4; // blending evens the light out a little, so it is made stronger
      if (sea.z > 0.0) {
        high = surge(sea, position.xz);
        vec4 next = sea + vec4(dot(aside, uOut), dot(aside, vec2(-uOut.y, uOut.x)), 0.0, 0.0);
        vSlope = mix(vSlope, 0.55 * clamp(vMove * (high - surge(next, position.xz + aside)) / 0.16, -0.3 - 0.12 * uHeave, 0.3 + 0.12 * uHeave), sea.z);
        vHigh = vMove * high;
        transformed.y += vMove * sea.z * high;
      }`,
    fragmentTop: `${ON_GROUND.fragmentTop} uniform float uTime, uQuiet, uHeave, uRoll; varying float vHigh, vWet, vMove, vFlow, vSlope, vCurrent; varying vec3 vStream; varying vec4 vSea;
      float speck(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
      float grainAt(vec2 p) {
        vec2 cell = floor(p), part = p - cell;
        part *= part * (3.0 - 2.0 * part);
        return mix(mix(speck(cell), speck(cell + vec2(1.0, 0.0)), part.x), mix(speck(cell + vec2(0.0, 1.0)), speck(cell + vec2(1.0, 1.0)), part.x), part.y);
      }
      // Floating ice: above 0 on a floe, more towards its middle. Floes are round where they meet, of many
      // sizes, and shrink the further out they are (far, from 0 to 1), until most of them are gone.
      float floesAt(vec2 p, float far) {
        vec2 cell = floor(p);
        float first = 9.0, all = 0.0, luck = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 at = cell + vec2(float(i), float(j));
          float own = speck(at);
          float away = distance(p, at + 0.5 + 0.34 * vec2(sin(uTime * 0.11 + own * 40.0), cos(uTime * 0.09 + own * 70.0))) - 0.5 * speck(at + 9.0) * speck(at + 9.0);
          all += exp(-13.0 * away);
          if (away < first) { first = away; luck = own; }
        }
        float others = -log(max(all - exp(-13.0 * first), 0.000001)) / 13.0;
        return min(others - first, 1.5 * (0.46 - first)) - 0.07 - 0.18 * far - 0.9 * smoothstep(luck, luck + 0.3, far * 1.15);
      }
      // How uneven the edge of a sheet of ice is, and how thick its patches of snow lie.
      float jagged(vec2 p) { return 0.5 * (grainAt(p * 1.1 + 20.0) - 0.5) + 0.22 * (grainAt(p * 3.3 + 50.0) - 0.5); }
      float patchesOn(vec2 p) { return 0.75 * grainAt(p * 1.4 + 5.0) + 0.25 * grainAt(p * 4.5 + 5.0); }
      ${AROUND_STONES}
      ${AROUND_ROCKS}`,
    // Rain draws rings on the water, here and there.
    drabColour: `
      // The waves catch the light on one side, and are darker on the other.
      diffuseColor.rgb *= 1.0 + 2.2 * vSlope;
      diffuseColor.rgb += mix(vec3(0.13, 0.15, 0.14) * smoothstep(0.03, 0.18, vSlope), vec3(0.3, 0.33, 0.3) * smoothstep(0.08, 0.24, vSlope), clamp(vStream.z, 0.0, 1.0)) * (1.0 - uGloom) * (1.0 - vSea.z);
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
      // The sea: breakers that roll in one after another, each with an edge of its own, and
      // leave a lace of foam behind. Further out, wind makes small white caps.
      if (vSea.z > 0.01) {
        float out_ = vSea.x, s = vSea.y + 100.0, white = 0.0;
        float spray = surfAround(vPlace, out_);
        // Under a storm the sea turns to slate.
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(0.78, 1.08, 1.12), 0.5 * uHeave * vSea.z);
        for (int i = 0; i < 3; i++) {
          float turn = uTime * 0.075 + float(i) / 3.0 + 0.5 * grainAt(vec2(s * 0.11, float(i) * 7.0));
          float part = fract(turn), number = floor(turn) + float(i) * 31.0;
          float front = mix(2.5 + 1.6 * uHeave, -0.08, part) + 0.55 * (grainAt(vec2(s * 0.5 + number * 13.0, number * 5.0)) - 0.5) + 0.14 * (grainAt(vec2(s * 2.3, number * 3.0)) - 0.5);
          float behind = out_ - front;
          float crest = smoothstep(-0.035, 0.0, behind) * smoothstep((0.13 + 0.12 * part) * (1.0 + 0.9 * uHeave), 0.02, behind);
          float lace = smoothstep(0.0, 0.05, behind) * smoothstep(0.25 + 0.6 * part, 0.05, behind) * smoothstep(0.5, 0.8, grainAt(vPlace * 6.5 + number));
          float broken = smoothstep(0.62, 0.38, grainAt(vec2(s * 0.7 + number * 9.0, number * 2.0 + part)) - 0.45 * part);
          white = max(white, (crest + 0.55 * lace) * broken * smoothstep(0.0, 0.3, part) * smoothstep(1.0, 0.86, part));
        }
        white *= mix(1.0, smoothstep(0.55, 0.92, vSea.w), max(0.0, uQuiet));
        // Ice calms the breakers, except in a storm.
        white *= 1.0 - 0.85 * seasonsAt(0.5).w * (1.0 - uHeave) * smoothstep(2.5, 1.5, out_);
        // Each cap is a thin, broken line that comes up, rolls a little and is gone.
        float blow = min(uWind, 2.6);
        vec2 sail = vec2(out_ * 1.15 + uTime * 0.3 + 0.8 * grainAt(vec2(s * 0.5, out_ * 0.3)), s * 0.36 + 0.5 * speck(vec2(floor(out_ * 0.8), 3.0)));
        vec2 cell = floor(sail), in_ = fract(sail);
        float luck = speck(cell), age = fract(uTime * (0.09 + 0.06 * luck) + luck * 7.0);
        float line = in_.x - 0.45 - 0.2 * (grainAt(vec2(s * 1.6, cell.x * 5.0)) - 0.5);
        float thick = smoothstep(0.42, 0.1, abs(in_.y - 0.5) + 0.2 * grainAt(vec2(s * 3.1, cell.x)));
        float cap = smoothstep(-0.02, 0.01, line) * smoothstep(0.26 * thick + 0.01, 0.0, line) * thick
          * smoothstep(0.25, 0.75, grainAt(vPlace * vec2(8.0, 8.0) + cell) + 0.5 * smoothstep(0.06, 0.0, line));
        cap *= sin(age * 3.14) * step(0.97 - 0.2 * blow, speck(cell + 17.0 + floor(uTime * (0.09 + 0.06 * luck) + luck * 7.0)));
        white = max(white, cap * smoothstep(2.4, 3.6, out_) * smoothstep(0.1, 0.5, vSea.w) * (0.32 + 0.16 * blow));
        white = max(white, 0.9 * spray);
        // The highest crests break in a storm. Torn foam slides down behind them, in streaks along the wind.
        if (uHeave > 0.02) {
          vec2 gale = vec2(dot(vPlace, uBlow), dot(vPlace, vec2(-uBlow.y, uBlow.x)));
          // Threads that lie along the crest, and are pulled apart into lace.
          float torn = 0.6 * grainAt(vec2(vSea.x * 4.5 + uRoll * 0.9 + 1.2 * grainAt(vPlace * 1.4), s * 0.9)) + 0.4 * grainAt(vPlace * 9.0 + 7.0), streaks = 0.6 * grainAt(vec2(gale.x * 0.7 - uTime * 0.5, gale.y * 3.3 + 2.6 * grainAt(vPlace * 0.7 + 90.0))) + 0.4 * grainAt(vPlace * 3.7 + 50.0);
          float top_ = vHigh + 0.16 * (grainAt(vPlace * 1.7 + 30.0) - 0.5);
          float height = smoothstep(0.2, 0.75, top_);
          float breaking = smoothstep(0.74 - 0.26 * height, 0.94 - 0.2 * height, torn) * smoothstep(0.0, 0.25, height) * (0.6 + 0.3 * height);
          float trailing = smoothstep(0.02, 0.22, top_) * smoothstep(0.6, 0.85, streaks) * 0.3;
          white = max(white, uHeave * max(breaking, trailing));
        }
        // Near its edge the water is drawn outwards, faster and faster, in long streaks that go on
        // in the waterfall. Here the stream is how far the edge is, and how far along it.
        if (vStream.z < -0.01) {
          float pull = -vStream.z, d = max(0.0, vStream.x);
          float gone = d + 0.55 * d * d + uTime * 0.85;
          float strand = grainAt(vec2(gone * 0.6, vStream.y * 10.0));
          float broad = grainAt(vec2(gone * 0.6 + 30.0, vStream.y * 3.2));
          diffuseColor.rgb *= 1.0 - 0.1 * pull * smoothstep(0.45, 0.85, broad);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.8, 0.88), pull * min(1.0, vMove * 1.5) * close * (0.2 * smoothstep(0.68, 1.0, strand) * smoothstep(0.3, 0.75, broad) + 0.07 * smoothstep(0.3, 0.0, d)));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.96, 0.97), white * vSea.z * min(1.0, vMove * 1.3) * 0.9);
      }
      diffuseColor.rgb *= cloudShade(vPlace) * (1.0 - 0.25 * uGloom);
      // In winter the water freezes over, one patch after another.
      float wet = smoothstep(0.0, 0.05, diffuseColor.b - diffuseColor.r); // not dried out
      diffuseColor.rgb = mix(weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.0, 0.0), diffuseColor.rgb, wet);
      // All ice follows one rule, so that river, lake and sea run into each other without a seam. A whole
      // sheet lies on still water and along every shore. The current keeps the middle of a river open, also
      // where it crosses a lake or enters the sea, and the waves keep the sea open further out.
      float ice = wet * smoothstep(0.2, 0.7, seasonsAt(patchLuck(vPlace * 1.7)).w);
      if (ice > 0.0) {
        float off = vSea.x;
        // In a fjord and around islands the water is still, so that more of it freezes.
        if (abs(uQuiet) > 0.5) off = min(off, (vSea.w - 0.1) * 4.0 + 9.0 * clamp(-vStream.z * 4.0, 0.0, 1.0));
        off = mix(-1.0, off, smoothstep(0.0, 0.7, vSea.z)); // the sea begins little by little, or a straight line would show
        float current = vCurrent - 0.45 * max(0.0, off); // it gets weaker out at sea
        vec2 rests = vec2(0.36 - current, 0.75 * (1.0 - 0.5 * uHeave) - off); // from the current, and from the waves
        // Ice stands a little above the water: we see its top, and below that its thick edge.
        vec2 view = normalize(vec2(viewMatrix[0][2], viewMatrix[2][2])), near = 0.085 * view;
        float down = dFdy(dot(vPlace, view));
        vec2 nearer = rests + clamp(dFdy(rests) / (abs(down) < 0.00001 ? 0.00001 : down), -1.0, 1.0) * 0.085;
        float sheet = min(rests.x, rests.y) - jagged(vPlace), above_ = min(nearer.x, nearer.y) - jagged(vPlace + near);
        float edge = sheet, top_ = above_;
        // Beyond the sheet drift floes. They need the sea: in a river the current takes them away.
        float reach = (2.1 + 1.6 * (grainAt(vPlace * 0.45 + 60.0) - 0.5)) * (1.0 - 0.35 * uHeave);
        float salt = smoothstep(0.15, 0.95, vSea.z), swept = smoothstep(-0.1, 1.1, current);
        if (salt > 0.0 && off < reach + 0.4) {
          float far = max(smoothstep(0.4, reach + 0.3, off), 0.75 * swept), less = 1.2 * (1.0 - salt);
          vec2 p = vPlace * 1.9 + 0.35 * vec2(sin(uTime * 0.05), cos(uTime * 0.037)) + 0.3 * vec2(grainAt(vPlace * 2.1), grainAt(vPlace * 2.1 + 40.0)) + 0.13 * vec2(grainAt(vPlace * 6.5 + 80.0), grainAt(vPlace * 6.5 + 15.0));
          edge = max(edge, floesAt(p, far) - less);
          top_ = max(top_, floesAt(p + 1.9 * near, far) - less);
          // Slush makes the water between them pale and still.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.56, 0.64), 0.45 * ice * salt * (1.0 - swept) * smoothstep(reach, 0.5, off));
        }
        float soft = max(0.03, 2.0 * fwidth(vPlace.x) + 2.0 * fwidth(vPlace.y));
        ice *= smoothstep(0.0, soft, max(edge, top_));
        // Clear blue ice with drifts of snow on the sheet, white snow on the floes, and a blue-green edge.
        float bare = mix(0.6, 0.44, salt); // lakes keep more clear ice, so that they still look like lakes
        vec3 frozen = mix(mix(vec3(0.55, 0.74, 0.83), vec3(0.62, 0.78, 0.85), salt), vec3(0.84, 0.91, 0.95), smoothstep(bare, bare + 0.08, patchesOn(vPlace)));
        frozen = mix(mix(vec3(0.88, 0.94, 0.97), vec3(0.7, 0.85, 0.9), smoothstep(0.22, 0.0, top_)), frozen, smoothstep(0.02, 0.17, sheet));
        frozen = mix(vec3(0.17, 0.42, 0.53), frozen, smoothstep(0.0, soft, top_));
        diffuseColor.rgb = mix(diffuseColor.rgb, frozen * cloudShade(vPlace), ice * 0.95);
      }
      // Three layers that lie at odd angles to each other. In each, a drop falls anywhere in its
      // square, at a moment and a pace of its own, and mostly there is none. So no rows can be seen.
      if (uRain > 0.0 && ice < 0.4 && close > 0.01) {
        for (int i = 0; i < 3; i++) {
          float n = float(i), angle = 0.5 + n * 1.13;
          vec2 at = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * vPlace * (2.1 + 0.37 * n) + n * 13.7;
          vec2 cell = floor(at);
          float luck = speck(cell + n * 31.0);
          float age = uTime * (0.55 + 0.6 * speck(cell + 47.0 + n)) + luck * 9.0, turn = floor(age);
          vec2 fall = cell + vec2(mod(turn, 61.0) * 1.7, mod(turn, 53.0) * 2.3) + n * 19.0; // new chances every time
          age = (age - turn) * 1.7;
          float wide = 0.09 + 0.09 * speck(fall + 5.0);
          float away = distance(at - cell, 0.19 + 0.62 * vec2(speck(fall + 11.0), speck(fall + 23.0)));
          float ring = smoothstep(0.028, 0.0, abs(away - age * wide)) * max(0.0, 1.0 - age);
          if (speck(fall + 37.0) < 0.25 + 0.4 * uRain) diffuseColor.rgb += ring * 0.24 * close;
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
      float salt = step(1.5, vStream.z); // the edge of the sea: broader, slower and softer
      float strand = floor(vStream.y * mix(16.0, 11.0, salt));
      float winter = seasonsAt(patchLuck(vPlace * 1.7)).w;
      float falling = sqrt(vStream.x) * mix(3.2, 2.4, salt) - uTime * mix(1.5 * mix(1.0, 0.35, winter), 0.75, salt);
      float piece = speck(strand + floor(falling * 2.2 + speck(strand) * 5.0) * 7.0);
      if (vWet < 0.02 || piece < vStream.x * 1.25 - mix(0.22, 0.4, salt) + (1.0 - vMove) * 0.25) discard;`,
    drabColour: `
      diffuseColor.rgb *= 0.86 + 0.24 * piece;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.93, 0.98), winter * 0.5 * (1.0 - salt)) * (1.0 - salt * 0.85 * smoothstep(0.1, 0.85, vStream.x)) * cloudShade(vPlace) * (1.0 - 0.25 * uGloom);`,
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
        attribute vec4 pose;
        attribute float hover;
        uniform float uNight;
        varying vec2 vPlace;
        ${AT_HOME}
        ${GROWING}
        ${PULSE}
        ${LIVING}
        ${SWELL}
        ${SURGE}
        uniform vec2 uOut;
        uniform float uWindows;
        uniform vec3 uRoofs[${COLOURS.roof.length}];
        varying vec3 vLamp;
        uniform float uMove;
        uniform float uDrab;
        uniform float uLight;
        varying float vGlow;
        varying float vNeedles;
        varying vec3 vShine;`,
      colour: `
        vec4 year = ownSeason(instanceMatrix[3].xyz);
        if (paint > 2.5) vColor.rgb = plantColour(vColor.rgb, year, instanceMatrix[3].xyz);
        else if (paint > 1.5) vColor.rgb = color * uRoofs[int(chance(vec3(instanceMatrix[3].x, 71.0, instanceMatrix[3].z)) * ${COLOURS.roof.length}.0)];
        else if (paint > 0.5) vColor.rgb = color;`,
      begin: `
        grow(transformed, year);
        vGlow = glow;
        vNeedles = max(0.0, paint - (paint > 13.5 ? 13.0 : 11.0));
        vPlace = instanceMatrix[3].xz + position.xz * 0.5;
        if (glow < -1.5 || (pose.xyz != vec3(0.0) && hover < 4.5)) { // an animal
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
          // Who lives there follows from the place, but a boat keeps its own number: it moves.
          vec2 owner = hover > 4.5 ? vec2(float(gl_InstanceID) * 3.0 + 5.0, 7.0) : place.xz;
          vec3 who = vec3(owner.x, floor((glow - 0.7) * 1000.0 + 0.5) * 3.0, owner.y);
          float busy = 0.5 + chance(vec3(owner.y, 41.0, owner.x)); // some houses are livelier
          float taste = chance(who + 19.0);
          if (!isOn(who, uWindows * busy, ${HOMES.windowChanges.toFixed(1)}, uTime)) vLamp *= 0.0;
          else if (taste > 0.95) vLamp = vec3(0.35, 0.55, 0.85); // the cool light of a screen
          else vLamp = mix(vec3(0.8, 0.4, 0.12), vec3(1.0, 0.72, 0.36), taste);
        }
        vShine = shineAt(place.xz) * 0.6;
        float wind = sin(uTime * 1.3 + place.x * 0.6 + place.z * 0.4)
          + 0.4 * sin(uTime * 2.9 + place.x * 1.7 - place.z);
        // Everything sways the way the wind blows, however it is turned, and leans over in a storm.
        vec3 blown = (vec3(uBlow.x, 0.0, uBlow.y) * mat3(instanceMatrix)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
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
        if (hover > 4.5) { // a boat rides on the waves of the sea; pose is where it is, its speed, and how free the water is
          if (hover > 5.5) { // foam that is left behind, spreads and melts away
            float age = fract(uTime * 0.45 + fract(hover) * 1.7);
            float number = floor((hover - 6.0) / 0.13 + 0.5); // see the slivers in harbourshapes.js
            float middle = (mod(number, 2.0) > 0.5 ? 1.0 : -1.0) * (0.03 + mod(number, 3.0) * 0.022);
            transformed.x = middle * (1.0 + 2.2 * age) + (transformed.x - middle) * sin(3.1416 * sqrt(age)) * 1.3; // each one melts away as it widens the trail
            transformed.z -= age * (0.35 + 0.5 * pose.z);
            vColor.rgb = mix(vec3(0.7, 0.86, 0.9), vec3(0.14, 0.4, 0.55), smoothstep(0.1, 0.9, age));
            transformed *= step(0.25, pose.z);
          }
          vec2 at = (instanceMatrix * vec4(transformed, 1.0)).xz, off = at - instanceMatrix[3].xz;
          vec4 here = vec4(pose.x + dot(off, uOut), pose.y + dot(off, vec2(-uOut.y, uOut.x)), 1.0, pose.w);
          float open = 1.0 - seasonsAt(patchLuck(place.xz * 1.7)).w * (1.0 - smoothstep(0.3, 1.0, pose.x));
          transformed.y += (hover > 5.5 ? 0.022 : 0.0) + uMove * open * surge(here, at) / length(instanceMatrix[1].xyz);
        } else if (hover > 3.5) { // a water lily follows the water under it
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
        varying float vNeedles;
        varying vec3 vLamp;
        varying vec3 vShine;`,
      drabColour: `
        if (vGlow < 1.5) {
          float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, grey * vec3(1.0, 0.9, 0.74), uDrab);
          if (vGlow > -5.5) diffuseColor.rgb = weathered(diffuseColor.rgb, vNormal, viewMatrix, vPlace, 0.16, vNeedles);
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
      transformed += vec3(0.0, age * 1.1, 0.0);
      transformed.xz += uBlow * 0.35 * age * age * uWind + vec2(-uBlow.y, uBlow.x) * 0.06 * sin(age * 6.0 + place.x);`,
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
    // `picture` comes from drawLeaves.
    setLeaves(picture) { leaves.value?.dispose(); leaves.value = picture; },
    // `picture` comes from drawStones, and then the way out to sea, if there is one.
    setStones(picture, [x, z] = [1, 0], calm = false) { quiet.value = Number(calm); stones.value?.dispose(); stones.value = picture; out.value.set(x, z); },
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

// Puts what stands in moving water in a picture with a few layers, one spot for each tile:
// first the stones of the river, for AROUND_STONES, and then the rocks in the sea, for AROUND_ROCKS.
export function drawStones({ props }) {
  const stones = props.filter(({ wake }) => wake);
  const middle = stones.reduce((most, { home: [x, z] }) => Math.max(most, Math.abs(x), Math.abs(z)), 0) + 2;
  const size = middle * 2 + 1;
  const data = new Float32Array(size * size * 4 * 5);
  const spot = (x, z, layer) => ((z + middle + layer * size) * size + x + middle) * 4;
  for (const { x, z, home: [hx, hz], wake } of stones) {
    if (!wake.rock) {
      data.set([x, z, wake.size * wake.flow, wake.way], spot(hx, hz, 0));
      continue;
    }
    data.set([...(wake.at ?? [x, z]), wake.size, wake.way], spot(hx, hz, wake.rock));
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) data[spot(hx + dx, hz + dz, 4)] = 1;
  }
  const picture = new THREE.DataTexture(data, size, size * 5, THREE.RGBAFormat, THREE.FloatType);
  picture.needsUpdate = true;
  return picture;
}