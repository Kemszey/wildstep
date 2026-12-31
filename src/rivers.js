// The course of a land's river. No drawing happens here.
//
// The seed plans the whole river once, as a winding line that never ends, and the plan is
// saved with the character of the land. The land reveals it as it grows: every new tile on
// the line is river. So nothing about it is saved per tile, and HOW A PLAN IS READ (the
// functions `offset` and `halfAt`) MUST NEVER CHANGE, or rivers would move in old lands.
import { RIVERS } from './settings.js';
import { randomAt } from './world.js';

const FULL = Math.PI * 2;
const round = (value) => Math.round(value * 1000) / 1000;

// Every strand runs along a straight line and winds from side to side of it.
// `s` is how far along the line, and the answer how far beside it.
function offset({ away, waves, joins }, s) {
  let sum = away;
  for (const [high, long, shift] of waves) sum += high * (Math.sin((s / long) * FULL + shift) - (joins ? Math.sin(shift) : 0));
  return sum;
}
// Half the width there. It is never under 0.8, so that the tiles always join up.
const halfAt = ({ half }, s) => Math.max(0.8, half * (1 + 0.13 * Math.sin(s / 7.3 + half * 9) + 0.07 * Math.sin(s / 2.9)));

export const WET = 0.45; // how much wetter it gets for each tile further in
const DRY = -9;
const FAR = 9;    // further beside the line than this, nothing can be wet
const LONG = 110; // how far along a river the land is ever looked at

function strandOf(plan) {
  const [cos, sin] = [Math.cos(plan.angle), Math.sin(plan.angle)];
  const least = plan.joins ? 0 : -Infinity;
  const placeOf = (s, c) => [plan.x + cos * s - sin * c, plan.z + sin * s + cos * c];
  // Water runs towards us, down the screen, so that the waterfall we see is where it leaves.
  // We look from the side where x and z are high.
  const flow = cos + sin >= 0 ? 1 : -1;
  return {
    plan,
    flow,
    // Which way the water runs there, as an angle.
    wayAt: (s) => {
      const [[ax, az], [bx, bz]] = [s - 0.2, s + 0.2].map((t) => placeOf(t, offset(plan, t)));
      return Math.atan2((bz - az) * flow, (bx - ax) * flow);
    },
    // Whether the river comes past here, if it ends somewhere.
    reaches: (x, z) => (plan.ends - ((x - plan.x) * cos + (z - plan.z) * sin)) * flow > 0,
    // Which side of the river a place is on.
    isBeyond: (x, z) => {
      const [dx, dz] = [x - plan.x, z - plan.z];
      return dz * cos - dx * sin > offset(plan, Math.max(least, dx * cos + dz * sin));
    },
    // The nearest point in the middle of the river, or null if that is far away.
    nearest(x, z) {
      const [dx, dz] = [x - plan.x, z - plan.z];
      const [along, beside] = [dx * cos + dz * sin, dz * cos - dx * sin];
      if (along < least - 4 || Math.abs(beside - offset(plan, Math.max(least, along))) > FAR) return null;
      const awayAt = (s) => (s - along) ** 2 + (offset(plan, s) - beside) ** 2;
      let s = Math.max(least, along);
      let lowest = awayAt(s);
      const look = (other) => {
        if (other < least) return;
        const value = awayAt(other);
        if (value < lowest) [s, lowest] = [other, value];
      };
      const start = s;
      for (let i = 1; i <= 5; i++) { look(start + i); look(start - i); }
      for (let step = 0.5; step > 0.01; step /= 2) { const now = s; look(now + step); look(now - step); }
      const away = Math.sqrt(lowest);
      const half = halfAt(plan, s);
      // Some rivers fall into a rift and end there: see rift.js.
      const left = plan.ends === undefined ? Infinity : (plan.ends - s) * flow;
      if (left < -2) return null;
      return { s, away, half, wet: Math.min(half - away, left) * WET, side: beside > offset(plan, s) ? 1 : -1, flow, strand: plan };
    },
    placeAt: (s) => placeOf(s, offset(plan, s)),
  };
}

// The river of a new land. It keeps clear of the first patch, and of everything within
// `farthest` tiles, which is how older lands get one without losing anything.
export function planRiver(seed, farthest = 0) {
  const luck = (i) => randomAt(seed, i, 0, 420);
  const pick = (list, amount) => list[Math.floor(amount * list.length)];
  const size = pick(RIVERS.common, luck(0));
  const bend = RIVERS.bends[0] + (RIVERS.bends[1] - RIVERS.bends[0]) * luck(1);
  const wavesFrom = (i, much) => [
    [round((4.5 + luck(i) * 4) * much), round(52 + luck(i + 1) * 26), round(luck(i + 2) * FULL)],
    [round((1.7 + luck(i + 3) * 1.4) * much), round(21 + luck(i + 4) * 7), round(luck(i + 5) * FULL)],
    [round((0.25 + luck(i + 6) * 0.3) * much), round(10 + luck(i + 7) * 3), round(luck(i + 8) * FULL)],
  ];
  const half = RIVERS.sizes[size];
  // It crosses the screen from the top to the bottom, more or less slanted, on either side of the camp.
  const slant = (luck(2) - 0.5) * 2 * RIVERS.slant;
  const main = { x: 0, z: 0, angle: round(Math.PI / 4 + slant + (luck(3) < 0.5 ? Math.PI : 0)), half, away: 0, waves: wavesFrom(10, bend) };

  // Moves it sideways until it passes at the right distance from the middle.
  const wanted = Math.max(RIVERS.away[0] + luck(4) * (RIVERS.away[1] - RIVERS.away[0]), farthest + 4) + half;
  const closest = (away) => {
    let least = Infinity;
    for (let s = -wanted - 12; s <= wanted + 12; s += 0.5) least = Math.min(least, Math.hypot(s, offset({ ...main, away }, s)));
    return least;
  };
  let [low, high] = [-offset(main, 0), wanted + 30];
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (closest(middle) < wanted) low = middle; else high = middle;
  }
  main.away = round(high);

  // Sometimes a smaller one meets it on the far side: it flows in from above, or branches off downwards.
  const plan = { size, main };
  if (luck(5) < RIVERS.second) {
    const strand = strandOf(main);
    for (let i = 0; i < 12 && !plan.second; i++) {
      const s = (luck(40 + i) - 0.5) * 2 * (12 + farthest);
      const [x, z] = strand.placeAt(s).map(round);
      const second = {
        x, z, joins: true, meets: round(s), half: round(Math.max(0.9, half * 0.72)), away: 0,
        angle: round(main.angle + Math.PI / 2 + (luck(60 + i) - 0.5) * 0.9), waves: wavesFrom(80 + i * 10, bend * 0.7),
      };
      // It must not meet the first one again further on.
      const other = strandOf(second);
      let clear = true;
      for (let t = 5; t < 160 && clear; t++) {
        const place = other.placeAt(t);
        clear = strand.isBeyond(...place) && (strand.nearest(...place)?.away ?? 99) > Math.min(5, 1.5 + t * 0.35);
      }
      if (clear) plan.second = second;
    }
  }
  return plan;
}

const smooth = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const noRiver = { exists: false, wetAt: () => DRY, isWet: () => false, has: () => false, stream: () => [0, 0, 0], foot: () => null, wayAt: () => 0, isBank: () => false, missing: () => [], side: () => 0 };
const known = new WeakMap(); // plans that have been read before

// Answers questions about a planned river. Without a plan there is no river anywhere.
export function riverOf(plan) {
  if (!plan) return noRiver;
  if (known.has(plan)) return known.get(plan);
  const strands = [plan.main, plan.second].filter(Boolean).map(strandOf);

  // How wet a place is: 0 at the shoreline, more in the river, less on land.
  function wetAt(x, z) {
    const [a, b = DRY] = strands.map((strand) => strand.nearest(x, z)?.wet ?? DRY);
    const near = Math.max(0, 0.12 - Math.abs(a - b)) / 0.12;
    return Math.max(a, b) + near * near * 0.03; // the corners where they meet are round
  }

  const feet = new Map(); // tile -> the nearest point of the river
  function foot(x, z) {
    const key = `${x},${z}`;
    if (!feet.has(key)) {
      const [a, b] = strands.map((strand) => strand.nearest(x, z));
      const best = a && b ? (a.wet >= b.wet ? a : b) : a ?? b ?? null;
      feet.set(key, best && { ...best, wet: wetAt(x, z) });
    }
    return feet.get(key);
  }
  const isWet = (x, z) => (foot(x, z)?.wet ?? DRY) > 0;
  const isBank = (x, z) => { const near = foot(x, z); return near !== null && near.wet <= 0 && near.away < near.half + 1.4; };

  // The tiles of every strand, both river and banks, in stretches one tile long.
  let stretches = null;
  function course() {
    stretches ??= strands.map((strand) => {
      const list = new Map();
      const seen = new Set();
      const reach = Math.ceil(strand.plan.half * 1.2 + 2);
      for (let s = strand.plan.joins ? 0 : -LONG; s <= LONG; s += 0.5) {
        const [mx, mz] = strand.placeAt(s).map(Math.round);
        for (let x = mx - reach; x <= mx + reach; x++) {
          for (let z = mz - reach; z <= mz + reach; z++) {
            const key = `${x},${z}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const near = foot(x, z);
            if (near?.strand !== strand.plan || !(near.wet > 0 || isBank(x, z))) continue;
            const part = Math.floor(near.s);
            if (!list.has(part)) list.set(part, []);
            list.get(part).push({ key, tile: [x, z] });
          }
        }
      }
      return list;
    });
    return stretches;
  }

  const river = {
    exists: true,
    main: strands[0],
    second: strands[1],
    wetAt,
    foot,
    isWet, // whether a tile is river: its middle is
    isBank,
    has: (key) => { const [x, z] = key.split(',').map(Number); return isWet(x, z); },
    // For the drawing: how far along and across the stream a place is, and how strongly it flows.
    stream(x, z) {
      const [a, b] = strands.map((strand) => strand.nearest(x, z));
      const best = a && b ? (a.wet >= b.wet ? a : b) : a ?? b;
      if (!best) return [0, 0, 0];
      const apart = a && b ? 0.3 + 0.7 * smooth(0, 0.16, Math.abs(a.wet - b.wet)) : 1;
      return [best.s * best.flow, best.away * best.side, apart];
    },
    // Which way the water runs near a place, as an angle.
    wayAt(x, z) {
      const near = foot(Math.round(x), Math.round(z));
      return near ? strands.find(({ plan: own }) => own === near.strand).wayAt(near.s) : 0;
    },
    // The parts of the river that new land reveals and that are not there yet: always right
    // across, with both banks. Short stretches between two parts are filled in as well, so
    // that nothing is ever cut out of the river.
    missing(ground, tiles) {
      const parts = course();
      const open = parts.map((list) => new Set([...list].filter(([, part]) => part.some(({ key }) => ground.has(key))).map(([s]) => s)));
      for (const [x, z] of tiles) {
        const near = foot(x, z);
        if (!near || !(near.wet > 0 || isBank(x, z))) continue;
        const own = open[strands.findIndex(({ plan: strand }) => strand === near.strand)];
        for (let i = -1; i <= 1; i++) own.add(Math.floor(near.s) + i);
      }
      // Where two rivers meet, the beginning of the one belongs to the other.
      if (strands[1]) {
        const meet = Math.floor(strands[0].nearest(plan.second.x, plan.second.z)?.s ?? 0);
        const beside = [-1, 0, 1].map((i) => meet + i);
        const first = [0, 1, 2, 3];
        if (beside.some((s) => open[0].has(s))) for (const s of first) open[1].add(s);
        else if (first.some((s) => open[1].has(s))) for (const s of beside) open[0].add(s);
      }
      return parts.flatMap((list, i) => {
        const found = [...open[i]].sort((a, b) => a - b);
        found.forEach((s, n) => {
          if (n > 0 && s - found[n - 1] <= RIVERS.closesWithin) for (let t = found[n - 1] + 1; t < s; t++) open[i].add(t);
        });
        return [...open[i]].flatMap((s) => list.get(s) ?? []).filter(({ key }) => !ground.has(key)).map(({ tile }) => tile);
      });
    },
    // Places with the same number can be reached from each other without crossing the river.
    side(x, z) {
      if (plan.main.ends !== undefined && !strands[0].reaches(x, z)) return 0; // it ends before it gets here
      if (!strands[0].isBeyond(x, z)) return 0;
      return strands[1]?.isBeyond(x, z) ? 2 : 1;
    },
  };
  known.set(plan, river);
  return river;
}

// In words, for the test panel.
export const describeRiver = (plan) => (plan ? `${RIVERS.names[plan.size]}${plan.second ? ', and a smaller one that meets it' : ''}` : 'none');
