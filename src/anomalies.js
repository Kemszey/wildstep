// Decides when something strange appears, and where. No drawing happens here.
// An anomaly comes with a day's growth and is saved with it, so it never moves.
//
// To add a new kind: list it in ANOMALIES (settings.js), give it a place in SITES
// below, a shape in wonders.js, and put it on the land in landscape.js.
import { ANOMALIES, GROWTH } from './settings.js';
import { takenTiles } from './country.js';
import { randomAt, SIDES, tileKey } from './world.js';

const distance = (x, z, [cx, cz]) => Math.hypot(x - cx, z - cz);
const nearest = (x, z, places) => places.reduce((least, place) => Math.min(least, distance(x, z, place)), Infinity);
const block = ([x, z]) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [x + dx, z + dz]));

// How good a tile is for each kind: the lowest score wins, and Infinity is impossible.
// `tiles` lists the ground it needs for itself, where nothing else may grow later.
// At the edge some of that may be new land.
const SITES = {
  island: {
    score: ({ x, z, near, houses, others, peaks, rift }) => distance(x, z, near) + 6 * Math.max(0, 3 + rift.inside(x, z)) + 5 * Math.max(0, 3 - nearest(x, z, peaks))
      + 4 * Math.max(0, 5 - nearest(x, z, houses)) + 3 * Math.max(0, 9 - nearest(x, z, others)),
    tiles: () => [],
  },
  stones: {
    score: ({ x, z, near, houses, others, taken, ground }) => (nearest(x, z, houses) < 3 || block([x, z]).some((tile) => taken.has(tileKey(...tile))) ? Infinity
      : distance(x, z, near) + block([x, z]).filter((tile) => !ground.has(tileKey(...tile))).length * 0.7 + 3 * Math.max(0, 9 - nearest(x, z, others))),
    tiles: block,
  },
};

// Whether it is of a kind that is still in the game.
export const isShown = (anomaly) => Boolean(anomaly) && !ANOMALIES.kinds[anomaly.kind]?.retired;
export const anomaliesOn = (land) => land.flatMap(({ anomaly }) => (anomaly ? [anomaly] : []));

// Finds a place for one anomaly, or gives null if there is no room.
export function placeAnomaly(seed, land, ground, day, kind, near, building, river) {
  const have = anomaliesOn(land);
  const grown = new Set([...takenTiles(land), ...building.map((tile) => tileKey(...tile))]);
  const taken = { has: (key) => grown.has(key) || river.has(key) };
  const houses = land.filter((thing) => thing.kind === 'settlement').flatMap((thing) => thing.spots);
  const others = have.map(({ at }) => at);
  const peaks = land.filter((thing) => thing.kind === 'mountain').flatMap((thing) => thing.spots);
  let [at, lowest] = [null, Infinity];
  // Two steps past the edge, a block of new land still touches the old.
  const places = new Set(ground);
  if (SITES[kind].tiles([0, 0]).length) {
    for (const key of ground) {
      const [x, z] = key.split(',').map(Number);
      for (const [dx, dz] of SIDES) for (const step of [1, 2]) places.add(tileKey(x + dx * step, z + dz * step));
    }
  }
  for (const key of places) {
    const [x, z] = key.split(',').map(Number);
    const score = SITES[kind].score({ x, z, near, houses, others, taken, ground, peaks, rift: river.rift }) + randomAt(seed ^ day, x, z, 240) * 3;
    if (score < lowest) [at, lowest] = [[x, z], score];
  }
  if (!at) return null;
  // Looks this land does not have yet come first. The look is saved, so that
  // adding new ones to the list never changes a land that already has its own.
  const used = have.filter((other) => other.kind === kind).map(({ look }) => look);
  const wish = (look, i) => used.filter((other) => other === look).length + randomAt(seed ^ day, i, 0, 241);
  const [look] = ANOMALIES.kinds[kind].looks.map((name, i) => [name, wish(name, i)]).sort((a, b) => a[1] - b[1])[0];
  return { kind, look, at, tiles: SITES[kind].tiles(at) };
}

// Whether this day brings an anomaly. `needs` is the size the day must have for it.
export function planAnomaly(seed, land, ground, day, { spots = [], raise = [], road = [], fields = [] }, river) {
  if (land.length < ANOMALIES.after) return null;
  const have = anomaliesOn(land);
  const waited = land.length - 1 - land.findLastIndex((thing) => isShown(thing.anomaly));
  // The longer it has been, the likelier it gets, so nobody waits for ever.
  const rate = (Math.PI / 2) * (waited / ANOMALIES.daysBetween ** 2);
  const needs = (randomAt(seed, day, 0, 242) / rate) ** (1 / ANOMALIES.boldness);
  if (needs > GROWTH.largest) return null;

  // Every land gets its own mix: chance decides, but kinds it lacks are likelier.
  const count = (kind) => have.filter((other) => other.kind === kind).length;
  const kinds = Object.keys(ANOMALIES.kinds).filter((kind) => !ANOMALIES.kinds[kind].retired && count(kind) < ANOMALIES.kinds[kind].most)
    .map((kind, i) => [kind, randomAt(seed, day, i, 243) + count(kind) * 0.35]).sort((a, b) => a[1] - b[1]);
  for (const [kind] of kinds) {
    const found = placeAnomaly(seed, land, ground, day, kind, spots[0] ?? raise[0], [...spots, ...raise, ...road, ...fields], river);
    if (found) return { ...found, needs };
  }
  return null;
}
