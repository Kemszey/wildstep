// The rock along the sea: where cliffs stand, how high, and the shape of their walls. No drawing
// happens here, and unlike the plan in sea.js, this may change freely.
//
// The sea stays where it is, and the land rises towards the edge. Cliffs stand only where the
// rock faces us: a wall that faces away would hide the water behind it, so there the shore is low.
import { SEA } from './settings.js';
import { randomAt } from './world.js';
import { riverOf } from './rivers.js';
import { walkShore } from './sea.js';
import { placesBy } from './harbours.js';

const STEP = 0.45;         // from one station of the edge to the next
export const RIM = 0.55;   // how far from the water the rock breaks off
const REACH = 60;          // how far along the coast there can be cliffs

const between = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const smooth = (from, to, value) => { const t = between(from, to, value); return t * t * (3 - 2 * t); };

const none = { exists: false, stations: [], stacks: [], heightAt: () => 0, wallAt: () => 0 };
const known = new WeakMap(); // plans that have been read before

// `sea` and `plan` (of the river) are what the seed has planned.
export function coastOf(sea, plan) {
  if (!sea.exists || !SEA.cliffHeight[sea.plan.coast]) return none;
  if (!known.has(sea.plan)) known.set(sea.plan, findCoast(sea, riverOf(plan)));
  return known.get(sea.plan);
}

function findCoast(sea, river) {
  const { plan, mainland, open } = sea;
  const luck = (n, salt) => randomAt(plan.luck, n, 0, salt);
  const slopeAt = (x, z) => {
    const [dx, dz] = [mainland(x + 0.05, z) - mainland(x - 0.05, z), mainland(x, z + 0.05) - mainland(x, z - 0.05)];
    const long = Math.hypot(dx, dz) || 1;
    return [dx / long, dz / long, long / 0.1];
  };

  // The edge of the rock, from one end of the coast to the other, in and out of the fjord.
  const stations = walkShore(sea, -RIM, REACH, STEP);
  const { bays, light } = placesBy(sea, river);
  const toBay = (x, z) => bays.reduce((least, [bx, bz]) => Math.min(least, Math.hypot(bx - x, bz - z)), Infinity);

  const [low, high] = SEA.cliffHeight[plan.coast];
  const full = low + (high - low) * luck(0, 520);
  // Crests and dips of uneven length, from 0 to 1.
  const noise = (s, long, salt) => {
    const t = s / long;
    const n = Math.floor(t);
    const [from, to] = [luck(n, salt), luck(n + 1, salt)];
    return from + (to - from) * smooth(0, 1, t - n);
  };
  // A river needs a valley, and the first camp level ground.
  const calm = (px, pz) => smooth(-0.45, -1.9, river.wetAt(px, pz)) * smooth(4, 8.5, Math.hypot(px, pz));
  // Which way the coast faces, without its small bends.
  const facing = stations.map((_, n) => {
    const near = stations.slice(Math.max(0, n - 9), n + 10);
    return near.reduce((sum, { out: [nx, nz] }) => sum + (nx + nz) * Math.SQRT1_2, 0) / near.length;
  });
  const wetness = stations.map(({ x: px, z: pz }) => river.wetAt(px, pz));
  // The cliff rises and dips, but runs on: it never comes down to the sand between two crests.
  const wished = stations.map(({ x: px, z: pz }, n) => {
    const s = n * STEP;
    const wave = smooth(0.28, 0.72, noise(s, 9.5, 521) * 0.68 + noise(s, 4.3, 522) * 0.32);
    const crest = light ? Math.max(wave, smooth(6, 2, Math.hypot(px - light[0], pz - light[1]))) : wave; // the lighthouse stands high
    const inFjord = smooth(0.5, 2.5, mainland(px, pz) - open(px, pz));
    const dip = SEA.cliffDip + (0.8 - SEA.cliffDip) * inFjord;
    return full * (dip + (1.08 - dip) * crest) * smooth(0.02, 0.4, facing[n]);
  });
  // Where the coast turns away for only a short while, the cliff stays, but low.
  const lowest = full * SEA.cliffDip;
  for (let n = 0; n < wished.length; n++) {
    if (wished[n] >= lowest) continue;
    let end = n;
    while (end < wished.length && wished[end] < lowest) end++;
    const short = n > 0 && end < wished.length && (end - n) * STEP < SEA.cliffGap;
    if (short && facing.slice(n, end).every((value) => value > -0.2)) wished.fill(lowest, n, end);
    n = end;
  }
  // Only a river and the bay of a harbour open it. The cliff comes down to them little by little.
  wetness.forEach((wet, n) => {
    const away = toBay(stations[n].x, stations[n].z);
    wished[n] = Math.min(wished[n], 1 + Math.max(0, -wet - 2) * 0.3, 1 + Math.max(0, away - 5) * 0.4) * smooth(-0.45, -1.6, wet) * smooth(...SEA.harbour.opens, away);
  });
  // Gently from place to place.
  stations.forEach((station, n) => {
    let [sum, total] = [0, 0];
    for (let i = -5; i <= 5; i++) {
      const weight = 6 - Math.abs(i);
      sum += (wished[n + i] ?? 0) * weight;
      total += weight;
    }
    station.high = sum / total * smooth(0.12, 0.7, sum / total); // a wall, or none
  });
  const standing = stations.filter((station) => station.high > 0.02);

  // How high the rock is at the nearest part of the edge, evened out, and how far that is.
  function shoreBy(px, pz) {
    const squares = stations.map(({ x: sx, z: sz }) => (px - sx) ** 2 + (pz - sz) ** 2);
    const least = squares.reduce((a, b) => Math.min(a, b), Infinity);
    let [sum, total] = [0, 0];
    squares.forEach((square, n) => {
      if (square - least > 3) return;
      const weight = Math.exp((least - square) / 0.5);
      sum += stations[n].high * weight;
      total += weight;
    });
    return { own: sum / total, away: Math.sqrt(least) };
  }
  // From 0, where the shore is low and the land rises softly behind it, to 1, where it breaks off as a wall.
  const wallAt = (px, pz) => smooth(0.3, 0.75, shoreBy(px, pz).own);

  // How much higher the ground is because of the cliffs. It slopes down again inland.
  const found = new Map();
  function heightAt(px, pz) {
    const key = `${px.toFixed(2)},${pz.toFixed(2)}`;
    if (found.has(key)) return found.get(key);
    let most = 0;
    let [ax, az] = [px, pz];
    const deep = mainland(px, pz);
    if (deep < 1.7 && deep > -SEA.cliffReach) {
      if (deep > -RIM - 0.05) { // in front of the rock: as high as the rock behind it
        const [nx, nz] = slopeAt(px, pz);
        ax -= nx * (deep + RIM + 0.05); az -= nz * (deep + RIM + 0.05);
      }
      for (const { x: sx, z: sz, out: [nx, nz], high: tall } of standing) {
        const [dx, dz] = [ax - sx, az - sz];
        if (Math.abs(dx) > SEA.cliffReach || Math.abs(dz) > SEA.cliffReach) continue;
        const away = Math.hypot(dx, dz);
        if (away >= SEA.cliffReach || tall <= most) continue;
        const t = 1 - away / SEA.cliffReach;
        const behind = away < 0.5 ? 1 : Math.max(smooth(1.5, 0.5, away), smooth(-0.1, 0.5, -(dx * nx + dz * nz) / away));
        most = Math.max(most, tall * (0.5 * t + 0.5 * t * t * (3 - 2 * t)) * behind);
      }
      if (most) {
        // Where the shore itself is low, the ground rises gently from it.
        const { own, away } = shoreBy(ax, az);
        most = Math.min(most, own * 1.25 + Math.max(0, away - 0.7) * 0.55) * calm(ax, az);
      }
    }
    if (most < 0.015) most = 0;
    found.set(key, most);
    return most;
  }
  return { exists: true, stations, stacks: planStacks(sea, river, stations, luck, toBay), heightAt, wallAt };
}

// Pillars and arches in the sea, in groups with open water between them. Arches and pillars take turns,
// and none comes back before all the others have been, so that every stretch of cliff looks different.
const ARCHES = [['arch'], ['gates'], ['window', 'stump'], ['buttress']];
const PILLARS = [['needle', 'needle', 'needle'], ['block', 'needle'], ['worn', 'stump'], ['twins'], ['stack', 'worn', 'stump'], ['stack']];
function planStacks({ mainland, open }, river, stations, luck, toBay) {
  const decks = [ARCHES, PILLARS].map((list, d) => list.map((group, i) => [luck(i, 540 + d), group]).sort((a, b) => a[0] - b[0]).map(([, group]) => group));
  const first = luck(0, 542) < 0.5 ? 0 : 1;
  const [near, far] = SEA.stacksApart;
  const found = [];
  let count = 0;
  for (let n = Math.round(luck(1, 542) * 20); n < stations.length; n++) {
    const { x, z, out: [ox, oz], high } = stations[n];
    // Not in the fjord, where boats need the room, and not at the mouth of a river or in front of a harbour.
    if (high < 1.15 || mainland(x, z) - open(x, z) > 0.5 || river.wetAt(x, z) > -3 || toBay(x, z) < 6.5) continue;
    const deck = decks[(count + first) % 2];
    const group = deck[Math.floor(count / 2) % deck.length];
    const tall = Math.min(1.2, Math.max(0.75, high / 2.4));
    group.forEach((kind, i) => {
      const l = (salt) => luck(count * 4 + i, salt);
      const attached = kind === 'buttress';
      const wide = ARCHES.some(([name]) => name === kind);
      // The later ones of a group stand further out and to one side, and are smaller.
      const side = (luck(count, 543) < 0.5 ? -1 : 1) * (i * (0.85 + l(544) * 0.35) + (i && ['window', 'block'].includes(group[0]) ? 0.9 : 0));
      const size = tall * (wide ? 0.98 + l(545) * 0.24 : 0.78 + l(545) * 0.4) * (1 - i * 0.16);
      const away = (wide ? 1.75 : 1.5) + l(546) * 0.5 + i * 0.45;
      let [px, pz] = [x + ox * away - oz * side, z + oz * away + ox * side];
      // One that grows out of the cliff does so at an angle, to the side where we can look through it.
      const [ax, az] = [-1, 1].map((way) => [ox * 0.64 - oz * 0.77 * way, oz * 0.64 + ox * 0.77 * way]).sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
      if (attached) [px, pz] = [x + ox * 0.12 + ax * 0.95 * size, z + oz * 0.12 + az * 0.95 * size];
      // The tile of water it belongs to: for that one, where its leg stands.
      let home = [px, pz].map(Math.round);
      for (let far = 0.6; attached && far < 3 && (far === 0.6 || mainland(...home) < 0.6); far += 0.2) home = [px + ax * far, pz + az * far].map(Math.round);
      if (!attached && mainland(px, pz) < 0.65) return;
      found.push({
        kind, x: px, z: pz, home, foamAt: attached ? [px + ax * 0.62 * size, pz + az * 0.62 * size] : [px, pz], luck: l(547), scale: size,
        // An arch lets us look through it.
        turn: attached ? Math.atan2(-az, ax) : wide ? Math.PI / 4 + (l(548) - 0.5) * 0.9 + (l(549) < 0.5 ? Math.PI : 0) : l(548) * Math.PI * 2,
        stretch: attached ? [1.25, (high * 0.92) / (1.9 * size), 1] : [0.95 + l(550) * 0.3, 0.88 + l(551) * 0.34, 0.95 + l(552) * 0.25],
      });
    });
    count++;
    n += Math.round((near + (far - near) * luck(count, 553)) / STEP);
  }
  return found;
}

// The rows of corners of a wall of chalk, as shares of the way down.
export const ROWS = [0, 0.05, 0.28, 0.52, 0.8, 1];
export const COLUMNS = 2; // for each piece between two stations

// One column of corners, from `top` down to `foot`. The wall is sheer. Buttresses stand out from
// top to bottom, with gullies between them, so that the edge of the grass is scalloped.
export function columnAt(plan, c, { x, z, out }, { top, foot, rise }) {
  const noise = (long, salt) => { // sharp folds, of uneven width
    const t = c / long;
    const [from, to] = [0, 1].map((i) => randomAt(plan.luck, Math.floor(t) + i, 0, salt));
    return from + (to - from) * (t - Math.floor(t));
  };
  const folds = noise(8, 531) * 0.22 + noise(3.4, 532) * 0.3 + randomAt(plan.luck, c, 0, 533) * 0.07;
  const strong = smooth(0.1, 1, rise);
  return ROWS.map((share, k) => {
    const rough = k > 1 ? (randomAt(plan.luck, c, k, 534) - 0.5) * 0.05 : 0;
    const away = strong * Math.min(0.56, 0.03 + folds * (0.6 + 0.4 * share) + 0.13 * share * share + rough);
    return [x + out[0] * away, top + (foot - top) * share, z + out[1] * away];
  });
}