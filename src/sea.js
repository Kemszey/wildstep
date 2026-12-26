// The sea: a landmark in about half of all new lands. No drawing here.
//
// Like the river and the rift, the coast is planned by the seed at the very start, saved as a
// plan, and revealed as the land grows. So HOW A PLAN IS READ (`offsetAt`, `open`, `inletAt`,
// `isletAt` and `inside`) MUST NEVER CHANGE, or coasts would move in old lands. How far out the
// sea can be seen is saved with the tiles, so that may change.
//
// There are four coasts: a beach, cliffs that run on unbroken, a fjord that cuts deep into
// the land, and islands. How high the rock stands is not in the plan: see coast.js.
import { SEA } from './settings.js';
import { planRiver, riverOf } from './rivers.js';
import { randomAt } from './world.js';
import { findPlaces } from './harbours.js';

const FULL = Math.PI * 2;
const DOWN = Math.PI / 4; // towards us, down the screen
const LONG = 64;          // how far along the coast the land is ever looked at
const round = (value) => Math.round(value * 1000) / 1000;

// Where two waters meet, the corners between them are round.
const join = (a, b) => { const near = Math.max(0, 2 - Math.abs(a - b)) / 2; return Math.max(a, b) + near * near * 0.5; };

const noSea = { exists: false, inside: () => -99, open: () => -99, mainland: () => -99, isletAt: () => null, domeAt: () => 0, has: () => false, isSea: () => false, wetAt: () => -9, along: () => 0, missing: () => [] };
const known = new WeakMap(); // plans that have been read before

// Answers questions about a planned coast. Without a plan there is no sea anywhere.
export function seaOf(plan) {
  if (!plan) return noSea;
  if (known.has(plan)) return known.get(plan);
  const [cos, sin] = [Math.cos(plan.angle), Math.sin(plan.angle)]; // the way out to sea

  // How far out the shoreline lies, for each place along the coast, and how it slants there.
  const offsetAt = (s) => plan.waves.reduce((sum, [high, long, shift]) => sum + high * Math.sin((s / long) * FULL + shift), plan.away);
  const slantAt = (s) => plan.waves.reduce((sum, [high, long, shift]) => sum + (high * FULL / long) * Math.cos((s / long) * FULL + shift), 0);
  const along = (x, z) => z * cos - x * sin;
  // How far out to sea a place is: 0 at the shoreline, below 0 on land. First without fjord and islands.
  const open = (x, z) => {
    const s = along(x, z);
    return (x * cos + z * sin - offsetAt(s)) / Math.hypot(1, slantAt(s));
  };

  // The fjord runs along a line that bends from side to side: how far along it a place is, and
  // how far inside. It is widest at its mouth and ends round.
  const { inlet, islets = [] } = plan;
  const [inCos, inSin] = inlet ? [Math.cos(inlet.angle), Math.sin(inlet.angle)] : [1, 0];
  function inletAt(x, z) {
    const [dx, dz] = [x - inlet.x, z - inlet.z];
    const [high, wave, shift] = inlet.bend;
    const t = dx * inCos + dz * inSin;
    const on = Math.max(-6, Math.min(inlet.long, t));
    const beside = dz * inCos - dx * inSin - high * (Math.sin((on / wave) * FULL + shift) - Math.sin(shift));
    const side = Math.abs(beside) / Math.hypot(1, (high * FULL / wave) * Math.cos((on / wave) * FULL + shift));
    const wide = on < 0 ? inlet.half - on * 0.35 : inlet.half * (1 - 0.42 * on / inlet.long + 0.12 * Math.sin(on * 0.9 + shift) - 0.12 * Math.sin(shift));
    return { t, deep: t > inlet.long ? wide - Math.hypot(t - inlet.long, side) : wide - side - Math.max(0, -6 - t) * 2 };
  }
  // The island nearest to a place, and how far inside it that is. Null if none is near.
  // The parts of one island (a number at the end tells which) have grown together.
  function isletAt(x, z) {
    let best = null;
    const joined = new Map();
    for (const islet of islets) {
      const [mx, mz, size, long, turn, a, b] = islet;
      const [dx, dz] = [x - mx, z - mz];
      if (Math.abs(dx) > size * 1.8 + 11 || Math.abs(dz) > size * 1.8 + 11) continue; // far enough for the sea to be at its deepest
      const [u, v] = [(dx * Math.cos(turn) + dz * Math.sin(turn)) / long, (dz * Math.cos(turn) - dx * Math.sin(turn)) * long];
      const angle = Math.atan2(v, u);
      const deep = size * (1 + 0.16 * Math.sin(2 * angle + a) + 0.1 * Math.sin(3 * angle + b)) - Math.hypot(u, v);
      const island = islet[8];
      if (island === undefined) {
        if (!best || deep > best.deep) best = { deep, islet };
        continue;
      }
      const other = joined.get(island);
      joined.set(island, !other ? { deep, islet } : { deep: join(deep, other.deep), islet: deep > other.deep ? islet : other.islet });
    }
    for (const one of joined.values()) if (!best || one.deep > best.deep) best = one;
    return best;
  }
  const mainland = inlet ? (x, z) => join(open(x, z), inletAt(x, z).deep) : open;
  const inside = islets.length ? (x, z) => Math.min(open(x, z), -(isletAt(x, z)?.deep ?? -99)) : mainland;

  // Behind a cliff more land shows, or it would be a thin strip that stands up into the air.
  const bank = plan.coast === 'cliffs' || inlet ? SEA.cliffBank : SEA.beach;
  // The beach and the sea in front of it, in stretches one tile long.
  let stretches = null;
  function course() {
    if (stretches) return stretches;
    stretches = new Map();
    for (let x = -LONG - 20; x <= LONG + 20; x++) {
      for (let z = -LONG - 20; z <= LONG + 20; z++) {
        const part = Math.floor(along(x, z));
        if (Math.abs(part) > LONG) continue;
        const deep = open(x, z);
        if (deep < -bank || deep > SEA.widest + 9) continue;
        if (!stretches.has(part)) stretches.set(part, []);
        stretches.get(part).push({ key: `${x},${z}`, tile: [x, z], deep });
      }
    }
    return stretches;
  }
  // The same for the fjord, as far as it lies inland, and for each island with some water around it.
  let inner = null;
  function fjord() {
    if (inner) return inner;
    inner = new Map();
    if (!inlet) return inner;
    const far = Math.ceil(inlet.long + 8);
    for (let x = Math.round(inlet.x) - far; x <= inlet.x + far; x++) {
      for (let z = Math.round(inlet.z) - far; z <= inlet.z + far; z++) {
        if (open(x, z) >= -bank || mainland(x, z) <= -bank) continue;
        const part = Math.floor(Math.max(0, Math.min(inlet.long, inletAt(x, z).t)));
        if (!inner.has(part)) inner.set(part, []);
        inner.get(part).push({ key: `${x},${z}`, tile: [x, z] });
      }
    }
    return inner;
  }
  let shoals = null;
  const around = () => (shoals ??= [...new Set(islets.map((islet, i) => islet[8] ?? `alone ${i}`))].map((name) => {
    const parts = islets.filter((islet, i) => (islet[8] ?? `alone ${i}`) === name);
    const [mx, mz] = parts[0];
    const own = seaOf({ ...plan, islets: parts });
    const far = Math.ceil(Math.max(...parts.map(([px, pz, size]) => Math.max(Math.abs(px - mx), Math.abs(pz - mz)) + size * 1.8 + 2)));
    const list = [];
    for (let x = Math.round(mx) - far; x <= mx + far; x++) for (let z = Math.round(mz) - far; z <= mz + far; z++) {
      const deep = own.isletAt(x, z)?.deep ?? -99;
      if (deep > -1.7 && open(x, z) > -SEA.beach) list.push({ key: `${x},${z}`, tile: [x, z], land: deep > -0.6 });
    }
    return list;
  }));

  const sea = {
    exists: true,
    plan,
    inside,
    open,
    mainland,
    isletAt,
    inletAt,
    // The rounded top of an island: how much higher the ground is there.
    domeAt: (x, z) => {
      const near = islets.length ? isletAt(x, z) : null;
      if (!near || near.deep <= 0) return 0;
      const t = Math.min(1, near.deep / ((near.islet[9] ?? near.islet[2]) * 0.8));
      return near.islet[7] * t * t * (3 - 2 * t);
    },
    along,
    out: [cos, sin],
    // Nothing may be built on these tiles: the sea and the beach.
    has: (key) => { const [x, z] = key.split(',').map(Number); return inside(x, z) > -SEA.beach || isletAt(x, z)?.deep > 0; },
    isSea: (x, z) => inside(x, z) > 0,
    wetAt: (x, z) => Math.min(3, inside(x, z) * 0.45),
    // The part of the coast that new land reveals: beach, and sea in front of it. The sea is
    // widest in the middle of what can be seen, and gets wider as the land grows.
    missing(ground, tiles) {
      const coast = missingCoast(ground, tiles);
      if (inlet) coast.push(...missingFjord(ground, [...tiles, ...coast]));
      if (islets.length) coast.push(...missingIslets(ground, coast));
      else if (bank > SEA.beach) coast.push(...holesIn(ground, [...tiles, ...coast]));
      return coast;
    },
  };
  function missingCoast(ground, tiles) {
      const touched = tiles.filter(([x, z]) => open(x, z) > -SEA.beach - 1.2);
      if (!touched.length) return [];
      const parts = course();
      const shown = new Set([...parts].filter(([, part]) => part.some(({ key }) => ground.has(key))).map(([s]) => s));
      for (const [x, z] of touched) for (let i = -2; i <= 2; i++) shown.add(Math.floor(along(x, z)) + i);
      const runs = [];
      for (const s of [...shown].sort((a, b) => a - b)) {
        if (runs.length && s - runs.at(-1)[1] <= SEA.closesWithin) runs.at(-1)[1] = s;
        else runs.push([s, s]);
      }
      // Among islands we look further out.
      const wide = Math.min(SEA.widest, (SEA.narrowest + Math.sqrt(ground.size) * SEA.widens) * (islets.length ? 1.4 : 1));
      return runs.flatMap(([from, to]) => {
        const [middle, half] = [(from + to) / 2, (to - from) / 2 + 3];
        return Array.from({ length: to - from + 1 }, (_, i) => from + i).flatMap((s) => {
          const reach = 1.8 + wide * Math.sqrt(Math.max(0, 1 - ((s - middle) / half) ** 2)) + 0.7 * Math.sin(s * 0.45 + plan.luck) + 0.5 * Math.sin(s * 0.21 + plan.luck * 2);
          return (parts.get(s) ?? []).filter(({ key, deep }) => deep < reach && !ground.has(key)).map(({ tile }) => tile);
        });
      });
  }
  // The fjord opens right across, with both its banks, so that the land gets to the other side.
  function missingFjord(ground, tiles) {
    const parts = fjord();
    const shown = new Set([...parts].filter(([, part]) => part.some(({ key }) => ground.has(key))).map(([t]) => t));
    for (const [x, z] of tiles) {
      const { t, deep } = inletAt(x, z);
      if (deep > -SEA.beach - 1.2 && t > -2) for (let i = -2; i <= 2; i++) shown.add(Math.floor(t) + i);
    }
    const found = [...shown].sort((a, b) => a - b);
    found.forEach((t, n) => { if (n && t - found[n - 1] <= SEA.closesWithin) for (let i = found[n - 1] + 1; i < t; i++) shown.add(i); });
    return [...shown].flatMap((t) => parts.get(t) ?? []).filter(({ key }) => !ground.has(key)).map(({ tile }) => tile);
  }
  // Places that are left open between the land and the back of the cliffs, with something on at least three sides.
  function holesIn(ground, tiles) {
    const all = new Set(tiles.map(([x, z]) => `${x},${z}`));
    const has = (x, z) => all.has(`${x},${z}`) || ground.has(`${x},${z}`);
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const found = [];
    for (let queue = [...tiles]; queue.length;) {
      const [x, z] = queue.pop();
      for (const [dx, dz] of sides) {
        const [tx, tz] = [x + dx, z + dz];
        if (has(tx, tz) || sides.filter(([ex, ez]) => has(tx + ex, tz + ez)).length < 3) continue;
        all.add(`${tx},${tz}`);
        found.push([tx, tz]);
        queue.push([tx, tz]);
      }
    }
    return found;
  }
  // An island is there as a whole or not at all. So the edge of the sea goes around it.
  function missingIslets(ground, coast) {
    const all = new Set(coast.map(([x, z]) => `${x},${z}`));
    const list = [];
    for (let more = true; more;) {
      more = false;
      for (const shoal of around()) {
        if (!shoal.some(({ key, land }) => land && all.has(key))) continue;
        for (const { key, tile } of shoal) {
          if (all.has(key) || ground.has(key)) continue;
          all.add(key);
          list.push(tile);
          more = true;
        }
      }
    }
    return list;
  }
  known.set(plan, sea);
  return sea;
}

// Walks along the shore from one end to the other, in and out of a fjord. `level` is how deep: 0 at the
// water, less on land. The answer is a list of places a `step` apart, each with the way out to sea.
export function walkShore({ plan, mainland, open, along, out }, level, reach, step) {
  const slopeAt = (x, z) => {
    const [dx, dz] = [mainland(x + 0.05, z) - mainland(x - 0.05, z), mainland(x, z + 0.05) - mainland(x, z - 0.05)];
    const long = Math.hypot(dx, dz) || 1;
    return [dx / long, dz / long, long / 0.1];
  };
  let away = plan.away - 30;
  const place = () => [out[0] * away + out[1] * reach, out[1] * away - out[0] * reach];
  while (open(...place()) < level) away += 0.2;
  let [x, z] = place();
  const list = [];
  for (let n = 0; n < 700; n++) {
    for (let i = 0; i < 3; i++) {
      const [nx, nz, steep] = slopeAt(x, z);
      const off = Math.max(-0.4, Math.min(0.4, (mainland(x, z) - level) / Math.max(0.4, steep)));
      x -= nx * off; z -= nz * off;
    }
    const [nx, nz] = slopeAt(x, z);
    list.push({ x, z, out: [nx, nz] });
    if (along(x, z) > reach) break;
    x -= nz * step; z += nx * step;
  }
  return list;
}

// Gives about half of all lands a sea. The river must run out into it, or stay well away from
// it, so sometimes the land gets another river. The answer is both plans.
export function planSea(seed, river) {
  const luck = (i) => randomAt(seed, i, 0, 500);
  if (luck(0) >= SEA.share) return { river, sea: null };
  // Chosen once, so that every side is as likely as any other. Never at the top of the screen,
  // because rivers run down it.
  const turn = (luck(1) * 2 - 1) * SEA.turn;
  const angle = round(DOWN + turn * Math.PI / 180);
  const kinds = Object.entries(SEA.coasts).filter(([name]) => name !== 'cliffs' || Math.abs(turn) < SEA.cliffTurn);
  let left = luck(2) * kinds.reduce((sum, [, share]) => sum + share, 0);
  const [coast] = kinds.find(([, share]) => (left -= share) < 0) ?? kinds[0];
  for (let i = 0; i < 160; i++) {
    const own = (n) => randomAt(seed, i, n, 502);
    const between = ([from, to], n) => from + (to - from) * own(n);
    const waves = SEA.waves.map(([high, long], n) => [round(between(high, n * 3)), round(between(long, n * 3 + 1)), round(own(n * 3 + 2) * FULL)]);
    const plan = { coast, angle, away: 0, waves, luck: Math.floor(own(10) * 1e9) };
    // Moves it out until the camp is at the right distance from the water.
    const wanted = between(SEA.away[coast], 11);
    const closest = (away) => {
      let least = Infinity;
      for (let s = -30; s <= 30; s += 0.5) least = Math.min(least, Math.hypot(s, waves.reduce((sum, [high, long, shift]) => sum + high * Math.sin((s / long) * FULL + shift), away)));
      return least;
    };
    let [low, high] = [-waves.reduce((sum, [much, , shift]) => sum + much * Math.sin(shift), 0), wanted + 12];
    for (let n = 0; n < 14; n++) {
      const middle = (low + high) / 2;
      if (closest(middle) < wanted) low = middle; else high = middle;
    }
    plan.away = round(high);
    if (coast === 'fjord') {
      plan.inlet = planInlet(plan, own, between);
      if (!plan.inlet) continue;
    }

    const stream = i < 4 ? river : planRiver((seed ^ Math.imul(Math.floor(i / 4), 2654435761)) >>> 0);
    const fitted = fitRiver(stream, plan);
    if (!fitted) continue;
    const whole = coast === 'islands' ? { ...plan, islets: planIslets(seed, plan, fitted) } : plan;
    return { river: fitted, sea: { ...whole, ...findPlaces(seaOf(whole), riverOf(fitted)) } };
  }
  return { river, sea: null };
}

// A fjord that runs more or less across the screen, so that we look at one of its walls. Null
// if it comes too close to the campfire, or out at the coast again.
function planInlet(plan, own, between) {
  const { long, half, bend, clear } = SEA.fjord;
  const s = (own(20) * 2 - 1) * 16;
  const from = plan.waves.reduce((sum, [high, wave, shift]) => sum + high * Math.sin((s / wave) * FULL + shift), plan.away) + 1;
  const [cos, sin] = [Math.cos(plan.angle), Math.sin(plan.angle)];
  const inlet = {
    x: round(cos * from - sin * s), z: round(sin * from + cos * s),
    angle: round(plan.angle + Math.PI + (own(21) * 2 - 1) * 1.05),
    long: round(between(long, 22)), half: round(between(half, 23)),
    bend: [round(between(bend, 24)), round(15 + own(25) * 8), round(own(26) * FULL)],
  };
  // Straight up or down the screen, both walls would be hidden or seen from the side.
  if (Math.abs(Math.sin(inlet.angle - DOWN)) < 0.66) return null;
  const sea = seaOf({ ...plan, inlet });
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) if (Math.hypot(x, z) < clear && sea.inletAt(x, z).deep > 0) return null;
  const [dx, dz] = [Math.cos(inlet.angle), Math.sin(inlet.angle)];
  for (let t = 7; t <= inlet.long; t++) if (sea.open(inlet.x + dx * t, inlet.z + dz * t) > -inlet.half - 3.5) return null;
  return inlet;
}

// A few large islands, each of some parts that overlap, with open water between them, along the
// coast and in front of the river.
function planIslets(seed, plan, river) {
  const { tries, most, parts, size, out, apart, channel } = SEA.islets;
  const sea = seaOf(plan);
  const { wetAt } = riverOf(river);
  const [cos, sin] = [Math.cos(plan.angle), Math.sin(plan.angle)];
  const list = [];
  let count = 0;
  for (let i = 0; i < tries && count < most; i++) {
    const luck = (n) => randomAt(seed, i, n, 504);
    const between = ([from, to], n) => from + (to - from) * luck(n);
    const s = (luck(0) * 2 - 1) * 32;
    const from = plan.waves.reduce((sum, [high, wave, shift]) => sum + high * Math.sin((s / wave) * FULL + shift), plan.away) + between(out, 1);
    let [x, z] = [cos * from - sin * s, sin * from + cos * s];
    const whole = between(size, 2);
    const high = round(0.2 + whole * (0.13 + luck(7) * 0.14));
    // The parts follow each other, more along the coast than out to sea.
    const along = plan.angle + Math.PI / 2 + (luck(3) < 0.5 ? Math.PI : 0) + (luck(4) - 0.5) * 1.3;
    const island = [];
    for (let n = 0; n < Math.round(between([parts[0] - 0.49, parts[1] + 0.49], 5)); n++) {
      const own = (k) => luck(10 + n * 10 + k);
      const wide = whole * (n ? 0.55 + own(0) * 0.4 : 1);
      if (n) {
        const way = along + (own(1) - 0.5) * 1.7;
        const step = (island[n - 1][2] + wide) * (0.72 + own(2) * 0.16);
        [x, z] = [x + Math.cos(way) * step, z + Math.sin(way) * step];
      }
      island.push([round(x), round(z), round(wide), round(1 + own(3) * 0.2), round(own(4) * FULL), round(own(5) * FULL), round(own(6) * FULL), high, count, round(whole)]);
    }
    const fits = island.every(([px, pz, wide]) => {
      const reach = wide * 1.3;
      return sea.open(px, pz) > reach + channel && wetAt(px, pz) < -(reach + 2.5) * 0.45
        && list.every(([ox, oz, other]) => Math.hypot(ox - px, oz - pz) > reach + other * 1.3 + apart);
    });
    if (!fits) continue;
    list.push(...island);
    count++;
  }
  return list;
}

// The river with an end just out at sea, or as it was if it never gets there. Null if they do not go together.
function fitRiver(river, plan) {
  const { inside, out } = seaOf(plan);
  // Follows a strand from `from` onwards, down the stream: where does it reach the sea?
  const mouthOf = (strand, from) => {
    let nearest = -99;
    for (let s = from; s <= 90; s += 0.5) {
      const deep = inside(...strand.placeAt(s * strand.flow));
      if (deep > 0) {
        const way = strand.wayAt(s * strand.flow);
        // It must not run along the beach.
        if (plan.inlet) return inside(...strand.placeAt((s + 1) * strand.flow)) - deep > 0.5 ? s : null;
        const straight = Math.cos(way) * out[0] + Math.sin(way) * out[1];
        return straight > 0.42 ? s : null;
      }
      nearest = Math.max(nearest, deep);
    }
    return nearest < -4 ? Infinity : null;
  };
  const { main, second } = riverOf(river);
  const mouth = mouthOf(main, -90);
  if (mouth === null || mouth < (plan.inlet ? -25 : 6)) return null; // a fjord may lie further up
  // It must not come out on the other side of a fjord.
  const beyond = (strand, s) => {
    let more = 0.5;
    while (more < 3 && (!plan.inlet || inside(...strand.placeAt((s + more + 1) * strand.flow)) > 0.3)) more += 0.25;
    return more;
  };
  const withEnd = (strand, s, flow, read) => (s === Infinity ? strand : { ...strand, ends: round((s + beyond(read, s)) * flow) });
  const result = { ...river, main: withEnd(river.main, mouth, main.flow, main) };
  if (second) {
    // It begins at the other one. If it runs towards that, it must not come out of the sea.
    const own = second.flow > 0 ? mouthOf(second, 0) : (() => {
      for (let t = 0; t <= 90; t += 0.5) if (inside(...second.placeAt(t)) > -4) return null;
      return Infinity;
    })();
    if (own === null || own < 6 || river.second.meets * main.flow > mouth - 6) delete result.second;
    else result.second = withEnd(river.second, own, 1, second);
  }
  return result;
}
