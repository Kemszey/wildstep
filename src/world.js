// Decides where new land and features go. No drawing happens here.
import { coastOf } from './coast.js';
import { GROWTH, LAND, LIGHTHOUSE, RIVERS, SEA, SETTLING } from './settings.js';
import { findTowns } from './towns.js';
import { fieldCount, planCountry, takenTiles } from './country.js';
import { planAnomaly } from './anomalies.js';
import { growthIn, placesIn, regionFor, shareOf } from './nature.js';
import { courseOf } from './rift.js';
import { landings, nearLight } from './harbours.js';

// A repeatable "random" number from 0 to 1 for a place on the map.
// `salt` gives different numbers for different uses of the same place.
export function randomAt(seed, x, z, salt = 0) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Chance that changes slowly from place to place, from -1 to 1. `size` is how many tiles one change takes.
// The pattern lies at an odd angle, so that it never follows the tiles.
export function slowChance(seed, x, z, size, salt) {
  const [px, pz] = [(x * 0.819 + z * 0.574) / size, (z * 0.819 - x * 0.574) / size];
  const [cx, cz] = [Math.floor(px), Math.floor(pz)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [u, v] = [ease(px - cx), ease(pz - cz)];
  const at = (dx, dz) => randomAt(seed, cx + dx, cz + dz, salt);
  return 2 * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v) - 1;
}

export const tileKey = (x, z) => `${x},${z}`;

export const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];

// The first patch: a rough circle of grass tiles around the middle.
export function createWorld(seed) {
  const tiles = new Map();
  const reach = LAND.startRadius + 1;
  // Three gentle waves around the edge make the outline uneven, without gaps.
  const waves = [2, 3, 5].map((count, i) => ({
    count,
    shift: randomAt(seed, i, 0, 1) * Math.PI * 2,
  }));

  for (let x = -reach; x <= reach; x++) {
    for (let z = -reach; z <= reach; z++) {
      const angle = Math.atan2(z, x);
      const wobble = waves.reduce((sum, w) => sum + Math.sin(angle * w.count + w.shift), 0) * 0.3;
      if (Math.hypot(x, z) <= LAND.startRadius + wobble) {
        tiles.set(tileKey(x, z), { x, z, kind: 'grass' });
      }
    }
  }
  return { seed, tiles };
}

// Every tile that is land: the first patch plus all that has grown.
export function groundKeys(seed, land) {
  const ground = new Set(createWorld(seed).tiles.keys());
  for (const thing of land) for (const [x, z] of thing.tiles) ground.add(tileKey(x, z));
  return ground;
}

const distance = (x, z, [cx, cz]) => Math.hypot(x - cx, z - cz);

// The item with the lowest score.
function best(items, score) {
  let winner = null;
  let lowest = Infinity;
  for (const item of items) {
    const value = score(item);
    if (value < lowest) [winner, lowest] = [item, value];
  }
  return winner;
}

const middleOf = (tiles) => [
  tiles.reduce((sum, [x]) => sum + x, 0) / tiles.length,
  tiles.reduce((sum, [, z]) => sum + z, 0) / tiles.length,
];

// An ordered list of new tiles at the edge of the land, close to `near`.
// Every tile touches the land or an earlier tile, so any first part of the
// list is also one connected piece. That is what lets a day grow or shrink.
// `extra` can make some starting places less wanted than others.
// With `square`, the first four tiles form a square, which a hill needs to rise.
// It spreads to places that `avoid` names only when there is no other room.
// With `loose` it gets an uneven shape, for ponds.
// The river is left out, also where it cannot be seen yet.
function newTiles(seed, ground, day, count, near, scatter, { river, square = false, loose = false, extra = () => 0, avoid = () => false }) {
  const edge = new Map();
  for (const key of ground) {
    const [x, z] = key.split(',').map(Number);
    for (const [dx, dz] of SIDES) {
      const next = tileKey(x + dx, z + dz);
      if (!ground.has(next) && !river.has(next)) edge.set(next, [x + dx, z + dz]);
    }
  }
  let starts = [...edge.values()].map((tile) => [tile]);
  if (square) {
    starts = starts.flatMap(([[x, z]]) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(
      ([dx, dz]) => [[x, z], [x + dx, z], [x + dx, z + dz], [x, z + dz]]))
      .filter((block) => block.every((tile) => !ground.has(tileKey(...tile)) && !river.has(tileKey(...tile))));
  }
  const list = [...best(starts, ([[x, z]]) =>
    distance(x, z, near) + randomAt(seed ^ day, x, z, 200) * scatter + extra(x, z))];
  const taken = new Set(list.map((tile) => tileKey(...tile)));

  while (list.length < count) {
    const middle = middleOf(list);
    const options = new Map(); // tile -> how many chosen tiles it touches
    for (const [x, z] of list) {
      for (const [dx, dz] of SIDES) {
        const key = tileKey(x + dx, z + dz);
        if (!ground.has(key) && !taken.has(key) && !river.has(key)) options.set(key, (options.get(key) ?? 0) + 1);
      }
    }
    // In a corner between the land and the river there may be no more room. Then it goes on elsewhere.
    if (!options.size) for (const key of edge.keys()) if (!taken.has(key)) options.set(key, 1);
    const next = best([...options].map(([key, touching]) => ({ tile: key.split(',').map(Number), touching })),
      ({ tile, touching }) => distance(...tile, middle) * (loose ? 0.7 : 1) - touching * (loose ? 0.2 : 0.6) + randomAt(seed ^ day, ...tile, 201) * (loose ? 1.5 : 0.3)
        + (loose ? boxShare([...list, tile]) * GROWTH.lakesUnbox : 0) + (avoid(...tile) ? 50 : 0));
    list.push(next.tile);
    taken.add(tileKey(...next.tile));
  }
  return list;
}

// Empty places the new tiles would close in completely. They become grass.
function holesBeside(ground, tiles) {
  const LARGEST = 60;
  const holes = new Map();
  for (const [x, z] of tiles) {
    for (const [dx, dz] of SIDES) {
      const start = tileKey(x + dx, z + dz);
      if (ground.has(start) || holes.has(start)) continue;
      const found = new Map([[start, [x + dx, z + dz]]]);
      const queue = [...found.values()];
      while (queue.length && found.size <= LARGEST) {
        const [qx, qz] = queue.pop();
        for (const [sx, sz] of SIDES) {
          const key = tileKey(qx + sx, qz + sz);
          if (ground.has(key) || found.has(key)) continue;
          found.set(key, [qx + sx, qz + sz]);
          queue.push([qx + sx, qz + sz]);
        }
      }
      if (found.size <= LARGEST) for (const [key, tile] of found) holes.set(key, tile);
    }
  }
  return [...holes.values()];
}

const tileCount = (kind, size) =>
  Math.round(GROWTH.tiles[kind].fixed + GROWTH.tiles[kind].perSize * size);

const buildingCount = (size) => (size < 0.7 ? 1 : size < 1.4 ? 2 : size < 2.3 ? 3 : 4);

// Places for new buildings in a town, best first, or null if there is no room.
// They may take plain grass, and new land beside it.
// It grows towards `goals` that are near, and keeps some open land between itself and `strangers`.
function widenTown(seed, day, count, town, goals, strangers, ground, used) {
  const built = new Set(town.spots.map((spot) => tileKey(...spot)));
  const land = new Set(ground);
  // A small place is airy. A large one is built closer together.
  const spacing = Math.max(0, 0.9 - town.buildings * 0.04);
  const nearest = (list, x, z) => list.reduce((least, spot) => Math.min(least, distance(x, z, spot)), Infinity);
  const joining = Math.min(...town.spots.map((spot) => nearest(goals, ...spot))) <= GROWTH.townsJoinWithin;
  const fires = town.members.map((member) => member.middle);

  // No place is a circle: each is longer one way, and its outline follows the lie of the land.
  const { id: first } = town.members[0];
  const way = randomAt(seed, first, 0, 262) * Math.PI;
  const long = Math.sqrt(1 + randomAt(seed, first, 0, 263) * SETTLING.long);
  const away = (x, z) => {
    const [dx, dz] = [x - town.middle[0], z - town.middle[1]];
    return Math.hypot((dx * Math.cos(way) + dz * Math.sin(way)) / long, (dz * Math.cos(way) - dx * Math.sin(way)) * long)
      - slowChance(seed, x, z, 4.5, 264) * SETTLING.uneasy;
  };

  // Streets are kept open: one avenue through each campfire, and a street in
  // every fourth row. They are only built on when there is no other room.
  const onStreet = (x, z) => {
    const [mx, mz] = best(fires, (fire) => distance(x, z, fire));
    return x === mx || (z - mz) % 4 === 0;
  };

  const free = new Map();
  const REACH = 3; // far enough to continue on the other side of a few trees
  const look = ([x, z]) => {
    for (let dx = -REACH; dx <= REACH; dx++) {
      for (let dz = -REACH; dz <= REACH; dz++) {
        const tile = [x + dx, z + dz];
        const key = tileKey(...tile);
        // The green around each campfire stays open.
        if (free.has(key) || used.has(key) || built.has(key) || fires.some((fire) => distance(...tile, fire) < 1.4)
          || nearest(strangers, ...tile) < SETTLING.never) continue;
        free.set(key, tile);
      }
    }
  };
  town.spots.forEach(look);

  const spots = [];
  while (spots.length < count) {
    const options = [...free].filter(([key, [x, z]]) => land.has(key)
      || SIDES.some(([dx, dz]) => land.has(tileKey(x + dx, z + dz))));
    const next = best(options, ([, [x, z]]) => away(x, z)
      + (onStreet(x, z) ? 8 : 0)
      + (joining ? nearest(goals, x, z) * 0.6 : 0)
      + 2.5 * Math.max(0, SETTLING.green - nearest(strangers, x, z))
      + randomAt(seed ^ day, x, z, 202) * 1.5
      + AROUND.filter(([dx, dz]) => built.has(tileKey(x + dx, z + dz))).length * spacing);
    if (!next) return null;
    const [key, tile] = next;
    free.delete(key);
    built.add(key);
    land.add(key);
    spots.push(tile);
  }
  return spots;
}

// Tiles where nothing new may stand: whatever has grown, and the river.
const occupied = (land, river) => {
  const taken = takenTiles(land);
  return { has: (key) => taken.has(key) || river.has(key) };
};

function planSettlement(seed, land, ground, day, nature, river) {
  const most = tileCount('settlement', GROWTH.largest);
  const towns = findTowns(land);
  const { most: mostPlaces, per, joins, large, apart = GROWTH.settlementsApart } = placesIn(seed, nature);
  const allowed = Math.min(mostPlaces, GROWTH.settlementsAtFirst + Math.floor(sizeOf(ground, river) / per));

  if (towns.length >= allowed) {
    const count = buildingCount(GROWTH.largest);
    const grown = occupied(land, river);
    const isLit = nearLight(land, LIGHTHOUSE.townsStay, river); // nobody wants that light in the bedroom
    const used = { has: (key) => grown.has(key) || isLit(...key.split(',').map(Number)) };
    // Once there are enough cities, other places stop just before they become one.
    const citySize = GROWTH.townSizes.at(-1);
    // How much of its share each place has. Whoever has the least is likely to be next.
    // Villages that have met do not get more for it, or together they would rival the great city.
    const filled = (town) => town.buildings / Math.max(...town.members.map(({ id }) => shareOf(seed, nature, id)));
    const fullest = Math.max(1, ...towns.map(filled));
    const order = towns.filter((town, rank) => rank < GROWTH.citiesMost || town.buildings + count < citySize)
      .map((town) => ({
        town,
        wish: town.buildings >= large ? -town.buildings
          : randomAt(seed ^ day, ...town.middle, 206) * SETTLING.luck - filled(town) / fullest,
      })).sort((a, b) => b.wish - a.wish);
    for (const { town } of order) {
      // Grows towards its harbour, and towards places it can join if that is how people live here.
      const beside = towns.filter((other) => other !== town).flatMap((other) => other.spots);
      const spots = widenTown(seed, day, count, town, [...(joins ? beside : []), ...landings(land)], joins ? [] : beside, ground, used);
      if (!spots) continue;
      const { id, middle } = best(town.members, (member) => distance(...spots[0], member.middle));
      return { spots, base: 0, raise: newTiles(seed, ground, day, most, spots[0], 3, { river }), village: { id, middle } };
    }
  }

  // A new settlement begins with a campfire. The very first is in the middle.
  const first = towns.length === 0;
  const base = first ? 0 : GROWTH.newVillageTiles;
  const settled = towns.flatMap((town) => town.spots);
  const crowding = (x, z) => 1.5 * settled.reduce(
    (worst, spot) => Math.max(worst, apart - distance(x, z, spot)), 0) + (isLit(x, z) ? 40 : 0);
  const isLit = nearLight(land, LIGHTHOUSE.calm + 2, river);
  const raise = newTiles(seed, ground, day, base + most, [0, 0], 5, { river, extra: crowding });
  const plot = first ? [...createWorld(seed).tiles.values()].map(({ x, z }) => [x, z]) : raise.slice(0, base);
  const centre = first ? [0, 0] : best(plot, ([x, z]) => distance(x, z, middleOf(plot)));
  const tents = plot.filter(([x, z]) => distance(x, z, centre) >= 1)
    .sort((a, b) => distance(...a, centre) + randomAt(seed ^ day, ...a, 203)
      - distance(...b, centre) - randomAt(seed ^ day, ...b, 203))
    .slice(0, buildingCount(GROWTH.largest));
  const lastId = Math.max(0, ...towns.flatMap((town) => town.members.map((member) => member.id)));
  return {
    spots: [centre, ...tents], base, raise,
    village: { id: lastId + 1, middle: centre, campfire: true },
  };
}

// Groups the water into lakes: tiles that touch, corners included. The same goes for
// other kinds that gather, like mountains.
export function findLakes(land, wanted = 'water') {
  const left = new Map(land.filter((thing) => thing.kind === wanted)
    .flatMap((thing) => thing.spots.map((spot) => [tileKey(...spot), spot])));
  const lakes = [];
  while (left.size) {
    const [[key, start]] = left;
    left.delete(key);
    const lake = [start];
    for (let i = 0; i < lake.length; i++) {
      for (const [dx, dz] of AROUND) {
        const next = tileKey(lake[i][0] + dx, lake[i][1] + dz);
        if (!left.has(next)) continue;
        lake.push(left.get(next));
        left.delete(next);
      }
    }
    lakes.push(lake);
  }
  return lakes;
}

// How much of a lake is one plain rectangle, from 0 to 1.
export function boxShare(tiles) {
  const wet = new Set(tiles.map((tile) => tileKey(...tile)));
  let largest = 0;
  for (const [x, z] of tiles) {
    let wide = Infinity;
    for (let deep = 0; wet.has(tileKey(x, z + deep)); deep++) {
      let n = 0;
      while (n < wide && wet.has(tileKey(x + n, z + deep))) n++;
      wide = n;
      largest = Math.max(largest, wide * (deep + 1));
    }
  }
  return largest / tiles.length;
}

// An ordered list of tiles that make a lake bigger, or null if it is hemmed in.
// It may take plain grass as well as new land, but nothing that has grown.
function widenLake(seed, day, count, lake, others, ground, blocked, joinWithin) {
  const water = new Set(lake.map((tile) => tileKey(...tile)));
  const middle = middleOf(lake);
  // The nearest other water, if it is close enough to join.
  const toOther = ([x, z]) => others.reduce((least, tile) => Math.min(least, distance(x, z, tile)), Infinity);
  const joining = Math.min(...lake.map(toOther)) <= joinWithin;
  const list = [];
  const young = lake.length < GROWTH.lakesShape; // a large lake has its bays already
  while (list.length < count) {
    const options = new Map(); // tile -> how much water is around it, corners included
    for (const [x, z] of [...lake, ...list]) {
      for (const [dx, dz] of SIDES) {
        const key = tileKey(x + dx, z + dz);
        if (options.has(key) || water.has(key) || blocked(x + dx, z + dz)) continue;
        options.set(key, AROUND.filter(([ax, az]) => water.has(tileKey(x + dx + ax, z + dz + az))).length);
      }
    }
    if (options.size === 0) return null;
    const next = best([...options].map(([key, touching]) => ({ tile: key.split(',').map(Number), key, touching })),
      // The lie of the land decides where a lake likes to go, so it gets bays, arms and headlands
      // of its own. Filling every corner first would make it a square.
      ({ tile, key, touching }) => distance(...tile, middle) * GROWTH.lakesRound
        + (list.length ? distance(...tile, middleOf(list)) * 0.3 : 0)
        + (joining ? toOther(tile) * GROWTH.lakesPull : 0)
        - Math.min(touching, 4) * GROWTH.lakesFill + (touching < 2 ? 0.7 : 0) - (ground.has(key) ? 0 : 0.6)
        + (young ? boxShare([...lake, ...list, tile]) * GROWTH.lakesUnbox : 0)
        - slowChance(seed, ...tile, GROWTH.lakesBay, 206) * GROWTH.lakesWind
        + randomAt(seed ^ day, ...tile, 204) * 0.7);
    list.push(next.tile);
    water.add(next.key);
  }
  return list;
}

// How much land there is. The sea does not count, or a land by the sea would get too much of everything.
function sizeOf(ground, { sea }) {
  if (!sea.exists) return ground.size;
  let count = 0;
  for (const key of ground) if (!sea.has(key)) count++;
  return count;
}

function planWater(seed, land, ground, day, nature, river) {
  const cliffs = coastOf(river.sea, nature?.river);
  const isHigh = (x, z) => cliffs.exists && cliffs.heightAt(x, z) > 0; // no lakes on the slopes behind a cliff
  const { lakesAtFirst, tilesPerLake, lakeLarge, lakesJoinWithin } = growthIn(nature);
  const most = tileCount('water', GROWTH.largest);
  const lakes = findLakes(land);
  const allowed = lakesAtFirst + Math.floor(sizeOf(ground, river) / tilesPerLake);

  if (lakes.length >= allowed) {
    const used = occupied(land, river);
    const stream = river.exists ? [...ground].filter(river.isStream).map((key) => key.split(',').map(Number)) : [];
    const villages = land.filter((thing) => thing.village?.campfire).map((thing) => thing.village.middle);
    const blocked = (x, z) => used.has(tileKey(x, z)) || river.sea.inside(x, z) > -SEA.beach - SEA.lakesApart || isHigh(x, z)
      || villages.some((middle) => distance(x, z, middle) <= GROWTH.villageRadius + 0.5);
    // Young lakes come first, before other growth hems them in. A lake that is
    // already large only grows when no other can.
    const order = lakes.map((lake) => ({
      lake,
      wish: randomAt(seed ^ day, ...lake[0], 205) - lake.length / lakeLarge * 0.5
        - (lake.length >= lakeLarge ? lake.length : 0),
    })).sort((a, b) => b.wish - a.wish);
    for (const { lake } of order) {
      const others = lakes.filter((other) => other !== lake).flat();
      // A lake near the river grows towards it, until they meet.
      const toStream = stream.reduce((least, tile) => Math.min(least, ...lake.map(([x, z]) => distance(x, z, tile))), Infinity);
      if (toStream > 1.5 && toStream <= RIVERS.lakesJoinWithin) others.push(...stream);
      const raise = widenLake(seed, day, most, lake, others, ground, blocked, lakesJoinWithin);
      if (raise) return { raise };
    }
  }

  // A new pond, away from other water.
  const water = lakes.flat();
  const crowding = (x, z) => 2 * water.reduce(
    (worst, tile) => Math.max(worst, GROWTH.lakesApart - distance(x, z, tile)), 0)
    + 5 * Math.max(0, SEA.beach + SEA.lakesApart + 1.5 + river.sea.inside(x, z)) + (isHigh(x, z) ? 40 : 0);
  return { raise: newTiles(seed, ground, day, most, regionFor(seed, nature, 'water', day, sizeOf(ground, river)), 5, { river, loose: true, extra: crowding, avoid: isHigh }) };
}

// Mountains and giant woods. One place grows until it is large, and only then another
// begins. Like lakes, they may take plain grass, but nothing that has grown.
const planGathered = (kind) => (seed, land, ground, day, nature, river) => {
  const most = tileCount(kind, GROWTH.largest);
  const { large, per } = growthIn(nature).gather[kind];
  const isLit = nearLight(land, LIGHTHOUSE.woodsStay, river); // nothing tall right behind the lighthouse
  const groups = findLakes(land, kind).sort((a, b) => b.length - a.length);
  const young = groups.filter((group) => group.length < large);
  if (young.length || groups.length > sizeOf(ground, river) / per) {
    const used = occupied(land, river);
    const villages = land.filter((thing) => thing.village?.campfire).map((thing) => thing.village.middle);
    const blocked = (x, z) => used.has(tileKey(x, z)) || river.rift.isBefore(x, z) || isLit(x, z)
      || villages.some((middle) => distance(x, z, middle) <= GROWTH.villageRadius + 0.5);
    for (const group of [...young, ...groups.filter((other) => !young.includes(other))]) {
      const raise = widenLake(seed, day, most, group, [], ground, blocked, 0);
      if (raise) return { raise };
    }
  }
  const have = groups.flat();
  // Not in front of the rift, and with some room to spread beside it.
  const hides = (x, z) => river.rift.isBefore(x, z);
  const crowding = (x, z) => have.reduce((worst, tile) => Math.max(worst, 9 - distance(x, z, tile)), 0)
    + (hides(x, z) || isLit(x, z) ? 40 : 0) + [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dz]) => hides(x + dx, z + dz)).length * 6;
  return { raise: newTiles(seed, ground, day, most, regionFor(seed, nature, kind, day, sizeOf(ground, river), true), 3.5, { river, square: true, extra: crowding, avoid: (x, z) => hides(x, z) || isLit(x, z) }) };
};

// The river (or rift) beside new land, right across, with both its banks. That is how the land gets to
// the other side. Every tile touches the land or an earlier tile.
function riverBeside(river, ground, tiles) {
  if (!river.exists) return [];
  const wanted = new Map(river.missing(ground, tiles).map((tile) => [tileKey(...tile), tile]));
  const list = [];
  const added = new Set();
  for (let more = true; more;) {
    more = false;
    for (const [key, [x, z]] of wanted) {
      if (ground.has(key)) { wanted.delete(key); continue; }
      if (!SIDES.some(([dx, dz]) => ground.has(tileKey(x + dx, z + dz)) || added.has(tileKey(x + dx, z + dz)))) continue;
      wanted.delete(key);
      added.add(key);
      list.push([x, z]);
      more = true;
    }
  }
  return list;
}

// The new land an anomaly brings with it, the river beside it, and any gaps that would close in.
export function landUnder({ tiles }, before, river) {
  const ground = new Set(before);
  const list = [];
  const add = (extra) => {
    for (const tile of extra) {
      if (ground.has(tileKey(...tile))) continue;
      ground.add(tileKey(...tile));
      list.push(tile);
    }
  };
  add(tiles);
  add(riverBeside(river, ground, list));
  add(holesBeside(ground, list));
  return list;
}

// Gives a day's growth its place. `plan` is the most it could cover; the size
// decides how much of the plan is used. Keeping the plan until the day is over
// is what keeps the place fixed when today's steps change.
//   spots: the tiles with trees, water, hill, tents or houses on them
//   tiles: all the new land it takes. Bare `cleared` tiles are used like empty space,
//          so a lost land fills up again from the middle before it gets any bigger.
//          New land beside the river brings that part of the river with it, see rivers.js.
//   road, fields: sometimes, with a settlement: tiles of older land, see country.js
//   lanes: the tiles of that road that are only a small lane
//   bridges: where that road crosses water, as [x, z, x, z] of the banks it joins
//           A farm brings fields of its own, on new land.
//   harbour, lighthouse: by the sea, with a settlement, see harbours.js
//   anomaly: now and then something strange, see anomalies.js
// `nature` is the character the land follows, or null: see nature.js.
export function placeGrowth(seed, land, cleared, day, growth, nature = null) {
  const { kind, size } = growth;
  const ground = groundKeys(seed, land);
  const river = courseOf(nature); // and the rift or the sea, in lands that have one
  const isLit = nearLight(land, kind === 'farm' ? LIGHTHOUSE.calm : LIGHTHOUSE.woodsStay, river);
  const farFromLight = (x, z) => (isLit(x, z) ? 40 : 0);
  const makePlan = { settlement: planSettlement, water: planWater, mountain: planGathered('mountain'), oldwood: planGathered('oldwood') }[kind]
    ?? (() => ({ raise: newTiles(seed, ground, day, tileCount(kind, GROWTH.largest),
      regionFor(seed, nature, kind, day, sizeOf(ground, river)), nature ? 3.5 : 5, { river, square: kind === 'hill', extra: kind === 'farm' || kind === 'trees' ? farFromLight : undefined }) }));
  let { plan } = growth;
  if (!plan) {
    plan = makePlan(seed, land, ground, day, nature, river);
    if (kind === 'settlement') plan = { ...plan, ...planCountry(seed, land, ground, day, plan, river) };
    const anomaly = planAnomaly(seed, land, ground, day, plan, river);
    if (anomaly) plan = { ...plan, anomaly };
  }

  const { needs, ...anomaly } = plan.anomaly ?? {};
  const covered = plan.raise.slice(0, (plan.base ?? 0) + tileCount(kind, size));
  const spots = kind === 'settlement'
    ? plan.spots.slice(0, buildingCount(size) + (plan.village.campfire ? 1 : 0))
    : kind === 'farm' ? covered.slice(0, 1) : covered;
  // A growing lake or town also covers grass that was already there.
  const tiles = [];
  const add = (extra) => {
    for (const tile of extra) {
      if (ground.has(tileKey(...tile))) continue;
      ground.add(tileKey(...tile));
      tiles.push(tile);
    }
  };
  add(spots);
  add(covered);
  if (kind === 'water') add(spots.flatMap(([x, z]) => AROUND.map(([dx, dz]) => [x + dx, z + dz])));
  if (needs <= size) add(anomaly.tiles);
  const grown = tiles.length;
  add(riverBeside(river, ground, tiles));
  const banks = tiles.length;
  add(holesBeside(ground, tiles));
  if (banks > grown || tiles.length > banks) {
    // Filling a gap may reach another part of the river.
    add(riverBeside(river, ground, tiles.slice(banks)));
    add(holesBeside(ground, tiles));
  }
  // Together with the bare tiles there must be no holes either.
  add(holesBeside(new Set([...ground, ...cleared.map((tile) => tileKey(...tile))]), tiles));

  return {
    ...growth, plan, spots, tiles,
    ...(plan.village && { village: plan.village }),
    ...(plan.road && { road: plan.road }),
    ...(plan.bridges && { bridges: plan.bridges }),
    ...(plan.lanes && { lanes: plan.lanes }),
    ...(plan.harbour && { harbour: plan.harbour }),
    ...(plan.lighthouse && { lighthouse: plan.lighthouse }),
    ...(kind === 'farm' && { fields: covered.slice(1) }),
    ...(plan.fields && { fields: plan.fields.slice(0, fieldCount(size)) }),
    ...(needs <= size && { anomaly }),
  };
}
