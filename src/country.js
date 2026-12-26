// Decides where roads and fields go. No drawing happens here.
// Both come with a settlement's growth and are saved with it, so they never move.
import { BRIDGES, GROWTH } from './settings.js';
import { riverOf } from './rivers.js';
import { findTowns } from './towns.js';
import { landings, planHarbour } from './harbours.js';
import { randomAt, SIDES, tileKey } from './world.js';

const distance = (x, z, [cx, cz]) => Math.hypot(x - cx, z - cz);
const keysOf = (tiles = []) => tiles.map((tile) => tileKey(...tile));

// Every tile that something has grown on, roads and fields included.
export const takenTiles = (land) => new Set(land.flatMap(({ spots, road, fields, anomaly, lighthouse }) => [
  ...keysOf(spots), ...keysOf(road), ...keysOf(fields), ...keysOf(anomaly?.tiles), ...keysOf(lighthouse && tilesAround(lighthouse))]));
// The open ground around the lighthouse.
const tilesAround = ([x, z]) => [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dz) => [Math.round(x) + dx, Math.round(z) + dz])).filter((tile) => distance(x, z, tile) < 1.7);

// A list that always gives back the item with the lowest cost first.
class Queue {
  items = [];

  add(cost, value) {
    const { items } = this;
    let i = items.push({ cost, value }) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up].cost <= items[i].cost) break;
      [items[up], items[i]] = [items[i], items[up]];
      i = up;
    }
  }

  take() {
    const { items } = this;
    const first = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      for (let i = 0; ;) {
        let low = i;
        for (const down of [i * 2 + 1, i * 2 + 2]) if (down < items.length && items[down].cost < items[low].cost) low = down;
        if (low === i) break;
        [items[low], items[i]] = [items[i], items[low]];
        i = low;
      }
    }
    return first;
  }
}

// Which places can already reach each other by road. Gives every town and every
// stretch of road the number of the network it belongs to.
function findNetworks(towns, roads) {
  const stretch = new Map(); // road tile -> its stretch
  let count = towns.length;
  for (const [key, tile] of roads) {
    if (stretch.has(key)) continue;
    stretch.set(key, count);
    const queue = [tile];
    while (queue.length) {
      const [x, z] = queue.pop();
      for (const [dx, dz] of SIDES) {
        const next = tileKey(x + dx, z + dz);
        if (!roads.has(next) || stretch.has(next)) continue;
        stretch.set(next, count);
        queue.push(roads.get(next));
      }
    }
    count++;
  }
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : find(parent[i]));
  towns.forEach(({ spots }, i) => {
    for (const [x, z] of spots) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const touching = stretch.get(tileKey(x + dx, z + dz));
        if (touching !== undefined) parent[find(touching)] = find(i);
      }
    }
  });
  return { townNetwork: (i) => find(i), roadNetwork: (key) => find(stretch.get(key)) };
}

// Places that roads should join. A town with enough houses on both banks of the river
// counts as two, and so it gets a bridge of its own.
function findPlaces(land, river) {
  return findTowns(land).filter((town) => !town.camp).flatMap((town) => {
    const banks = new Map();
    for (const spot of town.spots) banks.set(river.side(...spot), [...(banks.get(river.side(...spot)) ?? []), spot]);
    const large = [...banks.values()].filter((spots) => spots.length >= BRIDGES.halfTown);
    return large.length > 1 ? large.map((spots) => ({ ...town, spots })) : [town];
  });
}

// The number of separate road networks that places with houses belong to.
export function countNetworks(land, river = riverOf(null)) {
  const towns = findPlaces(land, river);
  const { townNetwork } = findNetworks(towns, new Map(land.flatMap(({ road = [] }) => road.map((tile) => [tileKey(...tile), tile]))));
  return new Set(towns.map((_, i) => townNetwork(i))).size;
}

// The easiest way to a place that no road reaches yet, or an empty list. It goes round
// water where it can. Otherwise it crosses in a straight line, on a bridge.
function planRoad(seed, land, ground, building, river, harbour) {
  const nothing = { road: [], bridges: [] };
  // A harbour is a place to reach as well.
  const towns = [...findPlaces(land, river), ...landings([...land, { harbour }]).map((tile) => ({ spots: [tile], middle: tile, landing: tile }))];
  if (towns.length < 2) return nothing;
  const roads = new Map(land.flatMap(({ road = [] }) => road.map((tile) => [tileKey(...tile), tile])));
  const { townNetwork, roadNetwork } = findNetworks(towns, roads);
  const networks = [...new Set(towns.map((_, i) => townNetwork(i)))];
  if (networks.length < 2) return nothing;

  const wet = new Set(land.filter(({ kind }) => kind === 'water').flatMap(({ spots }) => keysOf(spots)));
  const isWet = (key) => wet.has(key) || (ground.has(key) && river.has(key));
  const have = land.flatMap(({ bridges = [] }) => bridges.map(([ax, az, bx, bz]) => [(ax + bx) / 2, (az + bz) / 2]));

  // How hard it is to pass each tile that is not plain grass.
  const passing = new Map(building.map((spot) => [tileKey(...spot), Infinity]));
  for (const { kind, spots, fields, size, anomaly } of land) {
    for (const key of keysOf(spots)) passing.set(key, GROWTH.roadCosts[kind] ?? Infinity);
    if (kind === 'trees' && size >= 2) passing.set(tileKey(...spots[0]), Infinity); // a giant tree
    for (const key of [...keysOf(fields), ...keysOf(anomaly?.tiles)]) passing.set(key, Infinity);
  }
  const costOf = (x, z) => {
    const key = tileKey(x, z);
    if (!ground.has(key) || isWet(key)) return Infinity;
    if (roads.has(key)) return 0.2;
    const beside = SIDES.map(([dx, dz]) => tileKey(x + dx, z + dz));
    return (passing.get(key) ?? 1) + randomAt(seed, x, z, 210) * 0.9 // winds a little
      + (beside.some((side) => !ground.has(side)) ? 1.5 : 0)          // keeps off the edge
      + (beside.some((side) => roads.has(side)) ? 0.6 : 0);           // does not run beside another road
  };
  // The way over the water that begins beside this tile: the far bank, the tiles between, and the cost.
  const crossingFrom = ([x, z], [dx, dz]) => {
    const over = [];
    let [cx, cz] = [x + dx, z + dz];
    const overRift = river.rift.has(tileKey(cx, cz));
    const isShore = () => river.sea?.has(tileKey(cx, cz)); // nobody bridges the sea
    for (; isWet(tileKey(cx, cz)); cx += dx, cz += dz) {
      if (isShore()) return null;
      over.push([cx, cz]);
      if (over.length > (overRift ? BRIDGES.longestRift : BRIDGES.longest)) return null;
      if (river.rift.has(tileKey(cx, cz)) !== overRift) return null; // not where a river falls in
    }
    if (!over.length || costOf(cx, cz) === Infinity) return null;
    const old = over.filter((tile) => roads.has(tileKey(...tile))).length;
    if (old === over.length) return { end: [cx, cz], over, cost: 0.2 * old + costOf(cx, cz) };
    const middle = [(x + cx) / 2, (z + cz) / 2];
    if (old || have.some((place) => distance(...place, middle) < BRIDGES.apart)) return null;
    return { end: [cx, cz], over, cost: BRIDGES.cost + BRIDGES.costPerTile * over.length + costOf(cx, cz) };
  };
  // The tiles beside a town's buildings, better the nearer they are to its centre.
  const gates = ({ spots, middle, landing }) => (landing && costOf(...landing) < Infinity ? [landing] : spots.flatMap(([x, z]) => SIDES.map(([dx, dz]) => [x + dx, z + dz])))
    .filter((tile) => costOf(...tile) < Infinity)
    .map((tile) => ({ tile, extra: Math.min(16, distance(...tile, middle) * 1.3) }));

  for (const from of networks) {
    const goals = new Map();
    const costs = new Map();
    const cameFrom = new Map(); // tile -> the ones before it, the last first
    const queue = new Queue();
    const begin = (tile, cost) => {
      const key = tileKey(...tile);
      if (cost >= (costs.get(key) ?? Infinity)) return;
      costs.set(key, cost);
      queue.add(cost, tile);
    };
    towns.forEach((town, i) => {
      for (const { tile, extra } of gates(town)) {
        const key = tileKey(...tile);
        if (townNetwork(i) === from) begin(tile, extra);
        else goals.set(key, Math.min(goals.get(key) ?? Infinity, extra));
      }
    });
    for (const [key, tile] of roads) {
      if (isWet(key)) continue; // no turning on a bridge
      if (roadNetwork(key) === from) begin(tile, 0);
      else goals.set(key, 0);
    }

    let [end, least] = [null, GROWTH.roadLongest];
    while (queue.items.length) {
      const { cost, value: [x, z] } = queue.take();
      if (cost >= least) break;
      const here = tileKey(x, z);
      if (cost > costs.get(here)) continue;
      if (goals.has(here) && cost + goals.get(here) < least) [end, least] = [[x, z], cost + goals.get(here)];
      for (const [dx, dz] of SIDES) {
        const crossing = crossingFrom([x, z], [dx, dz]);
        const next = crossing?.end ?? [x + dx, z + dz];
        const total = cost + (crossing?.cost ?? costOf(...next));
        const key = tileKey(...next);
        if (total >= (costs.get(key) ?? Infinity)) continue;
        costs.set(key, total);
        cameFrom.set(key, [...(crossing?.over ?? []).reverse(), [x, z]]);
        queue.add(total, next);
      }
    }
    if (!end) continue;
    const path = [end];
    for (let before; (before = cameFrom.get(tileKey(...path[0])));) path.unshift(...before.reverse());
    // Each new bridge is saved as the two tiles of land it joins.
    const bridges = [];
    path.forEach((tile, i) => {
      const key = tileKey(...tile);
      if (!isWet(key) || roads.has(key) || isWet(tileKey(...path[i - 1]))) return;
      let last = i;
      while (isWet(tileKey(...path[last + 1]))) last++;
      bridges.push([...path[i - 1], ...path[last + 1]]);
    });
    return { road: path.filter((tile) => !roads.has(tileKey(...tile))), bridges };
  }
  return nothing;
}

// The most that a day's field could cover, row by row, or an empty list.
function planField(seed, land, ground, day, village, taken, river) {
  const towns = findTowns(land);
  const town = towns.find(({ members }) => members.some(({ id }) => id === village.id));
  if (!town || town.camp || randomAt(seed ^ day, ...town.middle, 211) > GROWTH.fieldChance) return [];
  const ids = new Set(town.members.map(({ id }) => id));
  const have = land.reduce((sum, thing) => sum + (thing.fields && thing.village && ids.has(thing.village.id) ? thing.fields.length : 0), 0);
  if (have >= Math.min(GROWTH.fieldsMost, 4 + town.buildings * GROWTH.fieldsPerBuilding)) return [];

  // A ring around every building stays free, so places can still grow.
  const houses = towns.flatMap(({ spots }) => spots);
  const free = new Map();
  for (const key of ground) {
    if (taken.has(key) || river.has(key)) continue;
    const [x, z] = key.split(',').map(Number);
    const away = town.spots.reduce((least, spot) => Math.min(least, distance(x, z, spot)), Infinity);
    if (away > GROWTH.fieldReach || houses.some(([hx, hz]) => Math.max(Math.abs(hx - x), Math.abs(hz - z)) < 2)) continue;
    free.set(key, away);
  }
  const worked = new Set(land.flatMap(({ road, fields }) => [...keysOf(road), ...keysOf(fields)]));

  let [winner, lowest] = [[], Infinity];
  for (const key of free.keys()) {
    const [x, z] = key.split(',').map(Number);
    for (const [wide, deep] of [[4, 3], [3, 4], [3, 3], [4, 2], [2, 4], [3, 2], [2, 3]]) {
      const plot = [];
      for (let dz = 0; dz < deep; dz++) for (let dx = 0; dx < wide; dx++) plot.push([x + dx, z + dz]);
      if (!plot.every((tile) => free.has(tileKey(...tile)))) continue;
      const centre = [x + (wide - 1) / 2, z + (deep - 1) / 2];
      // Good fields are large, near the houses, and beside other fields or a road.
      const beside = plot.some(([px, pz]) => SIDES.some(([dx, dz]) => worked.has(tileKey(px + dx, pz + dz))));
      const score = free.get(key) + Math.max(0, 6 - distance(...centre, town.middle)) * 0.8
        - plot.length * 0.45 - (beside ? 1.5 : 0) + randomAt(seed ^ day, x, z, 212) * 2;
      if (score < lowest) [winner, lowest] = [plot, score];
    }
  }
  return winner;
}

export const fieldCount = (size) => Math.round(GROWTH.tiles.field.fixed + GROWTH.tiles.field.perSize * size);

// The harbour, the road and the field that come with a settlement's growth.
export function planCountry(seed, land, ground, day, { spots, village }, river) {
  const { harbour, lighthouse } = planHarbour(land, ground, river, spots);
  const { road, bridges } = planRoad(seed, land, ground, spots, river, harbour);
  const taken = new Set([...takenTiles(land), ...keysOf(spots), ...keysOf(road)]);
  const fields = planField(seed, land, ground, day, village, taken, river);
  return { ...(harbour && { harbour }), ...(lighthouse && { lighthouse }), ...(road.length && { road }), ...(bridges.length && { bridges }), ...(fields.length && { fields }) };
}
