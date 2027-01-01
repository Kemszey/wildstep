// The rift: a rare landmark, where the ground has slowly been pulled apart. No drawing here.
//
// Like the river it is planned by the seed at the very start, saved as a plan, and revealed
// as the land grows. So HOW A PLAN IS READ (`offsetAt` and `widthAt`) MUST NEVER CHANGE.
// It runs across the screen, more or less tilted, so that we always look at its far wall.
import { RIFT } from './settings.js';
import { riverOf } from './rivers.js';
import { seaOf } from './sea.js';
import { deepAt } from './cliffs.js';
import { randomAt } from './world.js';

const BESIDE = 2.1; // how much land comes with it on both sides
const STEP = 0.5; // tiles between two places where its edges are known; straight in between
const FULL = Math.PI * 2;
const round = (value) => Math.round(value * 1000) / 1000;
const mix = (a, b, share) => a + (b - a) * share;

const noRift = { exists: false, inside: () => -99, has: () => false, near: () => false, isBefore: () => false, rockAt: () => 0, missing: () => [], side: () => 0, stations: [] };
const known = new WeakMap(); // plans that have been read before

// Answers questions about a planned rift. Without a plan there is none.
export function riftOf(plan) {
  if (!plan) return noRift;
  if (known.has(plan)) return known.get(plan);
  const [cos, sin] = [Math.cos(plan.angle), Math.sin(plan.angle)];
  const end = plan.steps * STEP; // half its length
  // How much longer our line of sight across it is than when it lies level on the screen.
  const longer = 1 / Math.max(0.4, Math.cos(plan.angle + Math.PI / 4));
  const placeOf = (s, c) => [plan.x + cos * s - sin * c, plan.z + sin * s + cos * c];

  // How far its middle lies beside a straight line, and how wide it is on each side of that.
  const offsetAt = (s) => plan.waves.reduce((sum, [high, long, shift]) => sum + high * Math.sin((s / long) * FULL + shift), 0);
  const widthAt = (i, side) => plan.half * Math.min(1, Math.max(0, (plan.steps - Math.abs(i)) * STEP / 4) ** 0.55)
    * (0.78 + 0.44 * randomAt(plan.luck, i, side, 440));

  const stations = Array.from({ length: plan.steps * 2 + 1 }, (_, n) => {
    const i = n - plan.steps;
    const [s, c] = [i * STEP, offsetAt(i * STEP)];
    const [high, low] = [c + widthAt(i, 1), c - widthAt(i, -1)];
    return { s, high, low, width: high - low, longer, middle: placeOf(s, (high + low) / 2), rims: { 1: placeOf(s, high), [-1]: placeOf(s, low) } };
  });

  const local = (x, z) => [(x - plan.x) * cos + (z - plan.z) * sin, (z - plan.z) * cos - (x - plan.x) * sin];
  // How far inside the edge a place is: 0 at the edge, more in the rift, below 0 on land.
  function inside(x, z) {
    const [s, c] = local(x, z);
    if (Math.abs(s) >= end) return -Math.hypot(Math.abs(s) - end, c - offsetAt(Math.sign(s) * end));
    const at = s / STEP + plan.steps;
    const [a, b] = [stations[Math.floor(at)], stations[Math.floor(at) + 1]];
    return Math.min(mix(a.high, b.high, at % 1) - c, c - mix(a.low, b.low, at % 1));
  }

  // The tiles it touches, with a strip of land all around, in stretches one tile long.
  let stretches = null;
  function course() {
    if (stretches) return stretches;
    stretches = new Map();
    const reach = Math.ceil(end + 5);
    const [mx, mz] = [Math.round(plan.x), Math.round(plan.z)];
    for (let x = mx - reach; x <= mx + reach; x++) {
      for (let z = mz - reach; z <= mz + reach; z++) {
        if (inside(x, z) < -BESIDE) continue;
        const part = Math.floor(local(x, z)[0]);
        if (!stretches.has(part)) stretches.set(part, []);
        stretches.get(part).push({ key: `${x},${z}`, tile: [x, z] });
      }
    }
    return stretches;
  }

  const rift = {
    exists: true,
    plan,
    stations,
    across: [-sin, cos], // from the low edge to the high one
    inside,
    // Nothing may stand on these tiles: the rift, and the crumbling edge beside it.
    has: (key) => { const [x, z] = key.split(',').map(Number); return inside(x, z) > -0.45; },
    near: (x, z) => inside(x, z) > -1.4, // it may cut into this tile
    // Just in front of it, as we see it, where something high would hide it.
    isBefore(x, z) {
      if (inside(x, z) < -RIFT.view - 1) return false;
      for (let t = 0; t <= RIFT.view; t += 0.5) if (inside(x - t * Math.SQRT1_2, z - t * Math.SQRT1_2) > -0.5) return true;
      return false;
    },
    // How deep the rock goes down here, where the land is cut off beside the rift.
    rockAt(x, z) {
      const [s, c] = local(x, z);
      const out = -inside(x, z);
      if (Math.abs(s) >= end || out > BESIDE + 0.5) return 0;
      const station = this.stations[Math.round(s / STEP) + plan.steps];
      const share = Math.min(1, Math.max(0, (c - station.low) / Math.max(0.01, station.width)));
      return mix(mix(deepAt(station, -1), deepAt(station, 1), share), 1.15, Math.min(1, Math.max(0, out) / BESIDE));
    },
    // As with the river: the parts that new land reveals, always right across.
    missing(ground, tiles) {
      const parts = course();
      const open = new Set([...parts].filter(([, part]) => part.some(({ key }) => ground.has(key))).map(([s]) => s));
      for (const [x, z] of tiles) if (inside(x, z) >= -BESIDE) for (const i of [-3, -2, -1, 0, 1, 2, 3]) open.add(Math.floor(local(x, z)[0]) + i);
      const found = [...open].sort((a, b) => a - b);
      found.forEach((s, n) => {
        if (n > 0 && s - found[n - 1] <= RIFT.closesWithin) for (let t = found[n - 1] + 1; t < s; t++) open.add(t);
      });
      return [...open].flatMap((s) => parts.get(s) ?? []).filter(({ key }) => !ground.has(key)).map(({ tile }) => tile);
    },
    // Places with the same number can be reached from each other without crossing it.
    side(x, z) {
      const [s, c] = local(x, z);
      return Math.abs(s) > end ? 0 : c > offsetAt(s) ? 1 : 2;
    },
    // How squarely a bridge between two places crosses it: 1 is right across, 0 is along it or not
    // across at all. It is measured against the way the rift runs there, with its bends.
    squareness([ax, az], [bx, bz]) {
      const [from, to] = [this.side(ax, az), this.side(bx, bz)];
      if (!from || !to || from === to) return 0;
      const [s] = local((ax + bx) / 2, (az + bz) / 2);
      const way = plan.angle + Math.atan((offsetAt(s + 3) - offsetAt(s - 3)) / 6);
      return Math.abs((bz - az) * Math.cos(way) - (bx - ax) * Math.sin(way)) / Math.hypot(bx - ax, bz - az);
    },
  };
  known.set(plan, rift);
  return rift;
}

// Gives some lands a rift. Where the river reaches it, the river falls in and ends there.
// The answer is both plans, because the river's may change.
export function planRift(seed, river) {
  const luck = (i) => randomAt(seed, i, 0, 441);
  if (luck(0) >= RIFT.share) return { river, rift: null };
  const TRIES = 80;
  // Chosen once, so that every tilt is as likely as any other. From above it is turned further
  // than it looks to us, because we look down at 30 degrees.
  const turned = Math.atan(2 * Math.tan((luck(1) * 2 - 1) * RIFT.tilt * Math.PI / 180));
  for (let i = 0; i < TRIES; i++) {
    const own = (n) => randomAt(seed, i, n, 442);
    const between = ([from, to], n) => from + (to - from) * own(n);
    const angle = -Math.PI / 4 + turned * (i < 65 ? 1 : 0.6); // less only where it fits nowhere
    // Below the camp on the screen, where the river comes past the camp first. Or sometimes above it.
    const below = own(1) < 0.8;
    const away = between(RIFT.away, 2) * (below ? 1 : -1);
    const along = (own(3) - 0.5) * 14;
    const rift = {
      x: round(-away * Math.sin(angle) + along * Math.cos(angle)), z: round(away * Math.cos(angle) + along * Math.sin(angle)),
      angle: round(angle), half: round(between(RIFT.half, 4)), steps: Math.round(between(RIFT.long, 5) / 2 / STEP),
      luck: Math.floor(own(6) * 1e9),
      waves: [[round(0.7 + own(7) * 0.9), round(17 + own(8) * 10), round(own(9) * FULL)], [round(0.25 + own(10) * 0.3), round(6.5 + own(11) * 3), round(own(12) * FULL)]],
    };
    const { inside, stations } = riftOf(rift);
    if (stations.some(({ rims }) => Object.values(rims).some(([x, z]) => Math.hypot(x, z) < RIFT.clear))) continue;

    // Follows the river downstream, to see where it meets the rift.
    const stream = riverOf(river).main;
    let [first, last, close] = [null, null, false];
    for (let s = -90; s <= 90 && last === null; s += 0.25) {
      const deep = inside(...stream.placeAt(s * stream.flow));
      if (deep > 0) first ??= s;
      else if (first !== null) last = s;
      else if (deep > -2 - river.main.half) close = true;
    }
    let own_ = river;
    if (first !== null) {
      const [x, z] = stream.placeAt(first * stream.flow);
      const s = (x - rift.x) * Math.cos(angle) + (z - rift.z) * Math.sin(angle);
      const straight = Math.abs(Math.sin(stream.wayAt(first * stream.flow) - angle)); // 1 is right across
      if (!below || straight < 0.6 || Math.abs(s) > rift.steps * STEP - 4.5) continue;
      // It ends as far in as it can without its water touching the other edge.
      const withEnd = (share) => ({ ...river, main: { ...river.main, ends: round((first + (last - first) * share) * stream.flow) } });
      const wetOn = (plan, side) => { const { wetAt } = riverOf(plan); return Math.max(...stations.map(({ rims }) => wetAt(...rims[side]))); };
      own_ = [0.75, 0.6, 0.5, 0.4, 0.3].map(withEnd).find((plan) => wetOn(plan, 1) < -0.25 && wetOn(plan, -1) > 0.3);
      if (!own_) continue;
    } else if (close || i < 45) continue; // with a waterfall is better

    // A second river must stay clear of it.
    if (own_.second) {
      const other = riverOf(river).second;
      let clear = first === null || river.second.meets * stream.flow < first - 5;
      for (let t = 0; t < 90 && clear; t += 0.5) clear = inside(...other.placeAt(t)) < -4;
      if (!clear) { const { second, ...rest } = own_; own_ = rest; }
    }
    return { river: own_, rift };
  }
  return { river, rift: null };
}

// The river and the rift or the sea together: everything the land reveals but never builds on.
export function courseOf(nature) {
  const river = riverOf(nature?.river);
  const rift = riftOf(nature?.rift);
  const sea = seaOf(nature?.sea);
  if (!rift.exists && !sea.exists) return { ...river, rift, sea, isStream: river.has };
  if (sea.exists) {
    return {
      exists: true,
      rift,
      sea,
      isStream: (key) => river.has(key) && !sea.has(key),
      wetAt: river.wetAt,
      riverPlan: nature.river, // which coastOf needs
      has: (key) => sea.has(key) || river.has(key),
      side: river.side,
      missing(ground, tiles) {
        // Where the river runs out, each of them reveals the other.
        const list = [];
        const all = new Set(ground);
        let last = tiles;
        for (let i = 0; i < 3; i++) {
          const more = [];
          for (const part of [river, sea]) for (const tile of part.missing(all, [...last, ...more])) { all.add(`${tile[0]},${tile[1]}`); more.push(tile); }
          list.push(...more);
          last = more;
        }
        return list;
      },
    };
  }
  return {
    exists: true,
    rift,
    sea,
    isStream: (key) => river.has(key) && !rift.has(key),
    has: (key) => rift.has(key) || river.has(key),
    side: (x, z) => river.side(x, z) + rift.side(x, z) * 10,
    missing(ground, tiles) {
      // Where the river falls into the rift, each of them reveals the other.
      const list = river.missing(ground, tiles);
      const all = new Set(ground);
      const add = (more) => { for (const [x, z] of more) all.add(`${x},${z}`); };
      add(list);
      for (let i = 0; i < 2; i++) {
        for (const other of [rift, river]) {
          const more = other.missing(all, i ? [] : tiles);
          add(more);
          list.push(...more);
        }
      }
      return list;
    },
  };
}
