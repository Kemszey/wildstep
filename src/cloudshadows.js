// Where the shadows of clouds lie. The shader draws them (`cloudShade` in materials.js); this is the same sum,
// so that the app can look for a good moment to begin with. Change both together. No drawing happens here.
import { CLOUD_SHADOWS } from './settings.js';

function luckAt(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 3266489917);
  return ((n ^ (n >>> 16)) >>> 8) / 16777216;
}

function bumps(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((part) => part * part * (3 - 2 * part));
  const near = luckAt(i, j) * (1 - u) + luckAt(i + 1, j) * u;
  const far = luckAt(i, j + 1) * (1 - u) + luckAt(i + 1, j + 1) * u;
  return near * (1 - v) + far * v - 0.5;
}

// From here on a place lies in shade.
export const thresholdOf = (cover) => 0.132 * Math.log((1 - cover) / cover);

export function isShaded(x, z, drift, { size, cover }) {
  let [a, b] = [(x - drift.x) / size, (z - drift.y) / size];
  const [c, d] = [(x - drift.x * 0.86) / size, (z - drift.y * 0.86) / size];
  [a, b] = [a + 0.6 * bumps(a * 0.9 + 40, b * 0.9 + 40), b + 0.6 * bumps(a * 0.9 + 90, b * 0.9 + 90)];
  const n = 0.95 * bumps(0.83 * a - 0.56 * b, 0.56 * a + 0.83 * b)
    + 0.4 * bumps((0.36 * c + 0.93 * d) * 2.3 + 30, (-0.93 * c + 0.36 * d) * 2.3 + 30)
    + 0.14 * bumps((0.95 * c - 0.31 * d) * 5.1 + 60, (0.31 * c + 0.95 * d) * 5.1 + 60);
  return n > thresholdOf(cover) + 0.01;
}

// The share of these places, each [x, z], that lies in shade.
export function shareInShade(places, drift, shadows) {
  return places.filter(([x, z]) => isShaded(x, z, drift, shadows)).length / places.length;
}

// The shadows are so large that a small land often lies in the sun from end to end, for a minute or longer.
// So they begin where there is some sun and some shade on it, or whoever looks in for a moment would miss them.
export function goodStart(land, shadows, chance = Math.random) {
  const step = Math.max(1, land.length / 80);
  const places = Array.from({ length: Math.floor(land.length / step) }, (_, i) => land[Math.floor(i * step)]);
  const [least, most] = CLOUD_SHADOWS.atFirst;
  let start;
  for (let tries = 0; tries < 200; tries++) {
    start = { x: chance() * 600, y: chance() * 600 };
    const share = shareInShade(places, start, shadows);
    if (share >= least && share <= most) break;
  }
  return start;
}
