// Works out the shape of the land and every tree, house and flower on it.
// Everything follows from the seed and what has grown, so it always comes out the same.
import { ANOMALIES, BLOOMS, COLOURS, LAND, NATURE, PALETTES, SEA, SUMMER_FLOWERS, WOODS } from './settings.js';
import { natureOf, natureOn, paletteOf, styleOf } from './nature.js';
import { riverOf } from './rivers.js';
import { riftOf } from './rift.js';
import { seaOf } from './sea.js';
import { hiddenBy, inwards, wallAt } from './cliffs.js';
import { coastOf, RIM } from './coast.js';
import { placesBy } from './harbours.js';
import { LIGHTHOUSES } from './harbourshapes.js';
import { BRIDGE_STYLES, bridgeSpan } from './bridges.js';
import { GORGE_STYLES } from './gorgebridges.js';
import { createWorld, randomAt, SIDES, slowChance, tileKey } from './world.js';
import { islandGlow, runeColour } from './wonders.js';
import { chooseBuilding, findTowns, pavedWithin, ruinOf, TOWN, VILLAGE } from './towns.js';

// What a field can hold. Rows of plants say which model stands in them, how many
// rows there are in a tile, how many plants in a row, and their colour.
const CROPS = {
  wheat: { model: 'stalks', rows: 4, plants: 4, colour: 0xe3bd55 },
  rye: { model: 'stalks', rows: 4, plants: 4, colour: 0xcdbd7c },
  rape: { model: 'blooms', rows: 4, plants: 4 },
  cabbage: { model: 'cabbage', rows: 3, plants: 4 },
  orchard: { model: 'apple', rows: 1, plants: 1 }, // as tall as other trees, in straight lines
  hay: {},
  pasture: {},
};
// The first lands chose from those above, in that order. Newer lands have favourites.
const FIRST_CROPS = Object.keys(CROPS);
Object.assign(CROPS, {
  lavender: { model: 'tulip', rows: 4, plants: 5, stripes: [0xe0483e, 0xf6c83c, 0xf28cb4, 0xfaf4e6, 0x9a55b4] }, // the old name of tulips
  vines: { model: 'vine', rows: 2, plants: 3 },
  sunflowers: { model: 'sunflower', rows: 3, plants: 4 },
  pumpkins: { model: 'pumpkin', rows: 2, plants: 3 },
  flax: { model: 'flax', rows: 4, plants: 4 },
});

const DEAD_TREES = { pine: 'pine-dead', spruce: 'pine-dead', larch: 'pine-dead', round: 'round-dead', oak: 'round-dead', willow: 'round-dead', birch: 'birch-dead', poplar: 'birch-dead' };

const GIANTS = /^(redwood|sequoia|giant)/;
const TREES = /^(redwood|sequoia|giant|pine|spruce|larch|round|oak|willow|birch|poplar)/;

export const pick = (list, amount) => list[Math.floor(amount * list.length)];

// What stands in a harbour, by the size of its town. The numbers say how far to one side of the
// middle; those of a pier also how long it is, in half tiles.
const HARBOURS = [
  { wide: 1.9, piers: [[0, 3]], houses: [-0.95], more: [['boat-up', 0.8, -0.5], ['nets', 1.5, -0.8]], boats: ['row', 'row'] },
  { wide: 3, piers: [[0, 5]], houses: [-2.4, -1.65, -0.9, 1], more: [['nets', 1.85, -0.75], ['boat-up', 2.6, -0.45], ['cargo', 0.42, -0.35], ['nets', -3.1, -0.85]], boats: ['fishing', 'row', 'fishing', 'row'] },
  { wide: 3.7, piers: [[0, 6], [2.35, 4]], houses: [-3.05, -2.35, -1.65], stores: ['warehouse-a', 0.55, 'warehouse-c', 1.45], quays: [-0.3, 0.7, 1.7, 2.7], cranes: [['crane-wood', 1.1]], more: [['nets', -3.75, -0.8], ['cargo', 2.1, -0.15], ['cargo', -0.6, -0.2], ['boat-up', 3.4, -0.6]], boats: ['cutter', 'fishing', 'sail', 'fishing', 'sail', 'row'] },
  { wide: 4, piers: [[-2.3, 5], [0, 7], [2.3, 5]], houses: [-3.75], stores: ['warehouse-b', -2.55, 'warehouse-a', -1.75, 'warehouse-c', -0.85, 'warehouse-b', 0.7, 'warehouse-a', 1.5, 'warehouse-b', 2.4], quays: [-2.9, -1.9, -0.9, 0.1, 1.1, 2.1, 3.1], cranes: [['crane-iron', -1.15], ['crane-iron', 1.15]], more: [['cargo', -1.8, -0.12], ['cargo', 0.55, -0.15], ['cargo', 1.8, -0.12], ['boat-up', 3.9, -0.6]], boats: ['ferry', 'cutter', 'cutter', 'fishing', 'fishing', 'sail', 'sail', 'fishing'] },
];
const BOAT_SIZES = { row: [0.46, 0.19], fishing: [0.72, 0.27], sail: [0.68, 0.23], cutter: [0.98, 0.33], ferry: [1.3, 0.42] };
const HULLS = [0xb5453a, 0x2f6f8f, 0x3f7a5a, 0xe9e4d6, 0xd9a441, 0x34495e, 0x8a4a6a, 0x5fa3b0, 0xf1ece0];

// Past being dim: lights out, nothing moves, weeds take over.
const isNeglected = (stage) => stage === 'weeds' || stage === 'ruins';
export const isWater = (tile) => tile?.kind === 'water' || tile?.kind === 'river' || tile?.kind === 'sea';

// `nature` is the character of the land. Things from before it had one look as they did.
export function createLandscape(seed, things, cleared = [], nature = natureOf(seed)) {
  const isOwn = ({ date }) => natureOn(nature, date) !== null;
  // Towns keep one style, which is decided by how the land began.
  const begun = things.length ? isOwn(things[0]) : nature !== null;
  const style = begun && nature ? styleOf(nature) : null;
  const treeTint = nature ? PALETTES[nature.colours].trees : 0xffffff;
  const random = (x, z, salt) => randomAt(seed, x, z, salt);
  const tiles = createWorld(seed).tiles;
  // The first patch and bare old land are as old as the first thing, and share its fate.
  const heart = things[0]?.stage ?? 'healthy';
  for (const [x, z] of cleared) tiles.set(tileKey(x, z), { x, z, kind: 'grass' });
  // `patch` says which day's growth a tile belongs to; the first patch is 0.
  for (const tile of tiles.values()) Object.assign(tile, { stage: heart, scar: things[0]?.scar, patch: 0, own: begun ? 1 : 0 });
  things.forEach((thing, i) => {
    for (const [x, z] of thing.tiles) tiles.set(tileKey(x, z), { x, z, kind: 'grass', stage: thing.stage, scar: thing.scar, patch: i, own: isOwn(thing) ? 1 : 0 });
  });
  things.forEach((thing, owner) => {
    for (const [x, z] of thing.spots) tiles.set(tileKey(x, z), { x, z, kind: thing.kind, owner, stage: thing.stage, scar: thing.scar, patch: owner, own: isOwn(thing) ? 1 : 0 });
  });
  things.forEach((thing, owner) => {
    const { fields = [], stage } = thing;
    if (!fields.length) return;
    const crop = pick(isOwn(thing) ? nature.crops : FIRST_CROPS, random(...fields[0], 140));
    for (const [x, z] of fields) tiles.set(tileKey(x, z), { x, z, kind: 'field', crop, owner, stage, patch: owner, own: isOwn(thing) ? 1 : 0 });
  });
  const tileAt = (x, z) => tiles.get(tileKey(x, z));
  // Every tile on the course of the river is river, also on old land that lies bare.
  const river = riverOf(nature?.river);
  const whole = riftOf(nature?.rift);
  const rift = whole.exists ? hiddenBy(whole, (x, z) => tiles.get(tileKey(x, z))) : whole;
  if (rift.exists) {
    for (const tile of tiles.values()) {
      if (tile.kind !== 'grass' || !rift.has(tileKey(tile.x, tile.z))) continue;
      tile.kind = 'rift';
      tile.mouth = river.isWet(tile.x, tile.z); // here the river comes to its edge
    }
  }
  // The same goes for the sea, and the beach along it.
  const sea = seaOf(nature?.sea);
  if (sea.exists) {
    for (const tile of tiles.values()) {
      if (tile.kind !== 'grass' || !sea.has(tileKey(tile.x, tile.z))) continue;
      const near = sea.isletAt(tile.x, tile.z);
      if (sea.isSea(tile.x, tile.z)) tile.kind = 'sea';
      else if (near?.deep >= 0) Object.assign(tile, { kind: 'beach', islet: near });
      else if (!river.isWet(tile.x, tile.z)) tile.kind = 'beach';
    }
  }
  if (river.exists) for (const tile of tiles.values()) if (tile.kind === 'grass' && river.isWet(tile.x, tile.z)) tile.kind = 'river';
  for (const { anomaly } of things) for (const tile of anomaly?.tiles ?? []) tileAt(...tile).strange = true;

  // Beside older land, the new colours begin softly. Older land itself never changes.
  if (nature?.since) {
    const older = new Set([...tiles.values()].filter((tile) => !tile.own).map(({ x, z }) => tileKey(x, z)));
    for (const tile of older.size ? tiles.values() : []) {
      if (!tile.own) continue;
      let away = 4;
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (older.has(tileKey(tile.x + dx, tile.z + dz))) away = Math.min(away, Math.hypot(dx, dz));
      tile.own = away / 4;
    }
  }

  // Which town each settlement belongs to now, after any have joined.
  const townOf = new Map();
  for (const town of findTowns(things)) for (const { id } of town.members) townOf.set(id, town);
  for (const { kind, spots, village } of things) {
    if (kind !== 'settlement') continue;
    const town = townOf.get(village.id);
    const { middle } = town;
    for (const [x, z] of spots) {
      if (Math.hypot(x - middle[0], z - middle[1]) < pavedWithin(town)) tileAt(x, z).paved = true;
    }
  }
  // Roads, in the order they were laid. A field that a town has grown around is a park.
  const roads = things.flatMap(({ road = [] }) => road.map(([x, z]) => tileAt(x, z)));
  for (const tile of roads) tile.road = true;
  for (const [x, z] of things.flatMap(({ lanes = [] }) => lanes)) tileAt(x, z).lane = true;
  // A tile of water under a bridge knows which way the bridge goes.
  const bridges = things.flatMap((thing, owner) => (thing.bridges ?? []).map((ends) => ({ ends, owner })));
  for (const { ends: [ax, az, bx, bz] } of bridges) {
    const along = [Math.sign(bx - ax), Math.sign(bz - az)];
    for (let [x, z] = [ax + along[0], az + along[1]]; x !== bx || z !== bz; x += along[0], z += along[1]) tileAt(x, z).bridge = along;
  }
  for (const { fields = [], village } of things) {
    if (!fields.length || !village) continue;
    const town = townOf.get(village.id);
    const { middle } = town;
    for (const [x, z] of fields) {
      if (Math.hypot(x - middle[0], z - middle[1]) < pavedWithin(town) - 0.5) tileAt(x, z).crop = 'park';
    }
  }
  // Small gaps between paved places become squares.
  const squares = [...tiles.values()].filter(({ x, z, kind, strange }) => kind === 'grass' && !strange
    && SIDES.filter(([dx, dz]) => tileAt(x + dx, z + dz)?.paved).length >= 2);
  for (const tile of squares) tile.paved = true;

  // How far a corner is from the edge of the hill or mountain it is on; 0 at the edge.
  function depthIn(inside, x, z, most) {
    if (!inside(x, z) || !inside(x - 1, z) || !inside(x, z - 1) || !inside(x - 1, z - 1)) return 0;
    let nearest = most;
    for (let ring = 1; ring < nearest + 1; ring++) {
      for (let i = -ring; i < ring; i++) {
        for (const [tx, tz] of [[x + i, z - ring - 1], [x + i, z + ring], [x - ring - 1, z + i], [x + ring, z + i]]) {
          if (!inside(tx, tz)) nearest = Math.min(nearest, Math.hypot(tx - x + 0.5, tz - z + 0.5));
        }
      }
    }
    return nearest;
  }

  // Hills are highest far from their own edge, and flat where they meet other land.
  // The newer ones are low and round, so that they are never taken for small mountains.
  function hillHeight(x, z) {
    const tile = tileAt(x, z);
    if (tile?.kind !== 'hill') return 0;
    const depth = depthIn((tx, tz) => {
      const other = tileAt(tx, tz);
      return other?.kind === 'hill' && other.owner === tile.owner;
    }, x, z, 5);
    if (!depth) return 0;
    return isOwn(things[tile.owner]) ? 1.5 * (1 - Math.exp(-depth / 2.6)) * (0.92 + random(x, z, 12) * 0.16)
      : (depth - 0.7) * 0.8 * (0.8 + random(x, z, 12) * 0.5);
  }

  // Mountains join, so that they rise higher as they grow wider. The height follows the
  // distance to the edge, evened out, which gives long ridges and only a few tops.
  const inMountain = (x, z) => tileAt(x, z)?.kind === 'mountain';
  const depths = new Map();
  function mountainDepth(x, z) {
    const key = tileKey(x, z);
    if (!depths.has(key)) depths.set(key, depthIn(inMountain, x, z, 13));
    return depths.get(key);
  }
  function mountainHeight(x, z) {
    const own = mountainDepth(x, z);
    if (!own) return 0;
    let around = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) around += mountainDepth(x + dx, z + dz) / 9;
    const depth = own * 0.35 + around * 0.65;
    const wave = Math.sin(x * 0.42 + random(0, 0, 13) * 6 + Math.sin(z * 0.37) * 1.4) * Math.cos(z * 0.33 + random(0, 0, 14) * 6);
    return NATURE.mountainHeight * Math.tanh((0.62 * depth ** 1.2) / NATURE.mountainHeight) * (0.94 + wave * 0.24 + random(x, z, 12) * 0.1);
  }

  // How much higher the ground is behind the cliffs. An old lake stays on level ground.
  const coast = coastOf(sea, nature?.river);
  // The bays that the seed has planned for harbours, and those where one has been built.
  const { bays, light } = placesBy(sea, river);
  const harbours = things.flatMap(({ harbour }) => (harbour ? [harbour] : []));
  const lighthouse = things.find((thing) => thing.lighthouse)?.lighthouse;
  const lights = [light, lighthouse].filter(Boolean); // the island planned for it, and where it stands
  // Where a place is in a bay: to the side of its middle, and out to sea.
  const inBay = ([bx, bz, way], x, z) => [(z - bz) * Math.cos(way) - (x - bx) * Math.sin(way), (x - bx) * Math.cos(way) + (z - bz) * Math.sin(way)];
  const isBay = (x, z) => bays.some((bay) => { const [side, out] = inBay(bay, x, z); return Math.abs(side) < 4.4 && out > -1.8 && out < 5.6; });
  const sizeOfHarbour = ({ bay: [bx, bz], village }) => {
    const town = townOf.get(village);
    const away = town ? Math.min(...town.spots.map(([sx, sz]) => Math.hypot(sx - bx, sz - bz))) : 99;
    return Math.min(town?.level ?? 0, away > SEA.harbour.grownWithin ? VILLAGE : 3);
  };
  const isHarbour = (x, z) => harbours.some((harbour) => { const [side, out] = inBay(harbour.bay, x, z); return Math.abs(side) < HARBOURS[sizeOfHarbour(harbour)].wide + 0.3 && out > -1.45; });
  function cliffHeight(x, z) {
    const high = coast.heightAt(x, z);
    if (!high) return 0;
    let nearest = 3.2;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const [tx, tz] = [Math.round(x) + dx, Math.round(z) + dz];
      if (tileAt(tx, tz)?.kind === 'water') nearest = Math.min(nearest, Math.hypot(tx - x, tz - z));
    }
    return high * Math.max(0, Math.min(1, (nearest - 1.2) / 2));
  }
  const lifts = new Map(); // corner -> that height
  function liftOf(x, z) {
    const key = tileKey(x, z);
    if (!lifts.has(key)) lifts.set(key, coast.exists ? cliffHeight(...nudged(x, z)) : 0);
    return lifts.get(key);
  }

  // The part of it that is left at a place close to the sea. Only where there is a real wall does the
  // land stay high up to its edge; elsewhere it comes down to the sand by itself, without a step.
  const HIGHEST = -1.75;
  function riseAt(x, z, lift) {
    if (!lift) return 0;
    const deep = sea.mainland(x, z);
    if (deep <= HIGHEST) return lift;
    const t = Math.min(1, Math.max(0, (-RIM - deep) / (-RIM - HIGHEST)));
    const wall = coast.wallAt(x, z);
    return lift * (wall + (1 - wall) * t * t * (3 - 2 * t));
  }

  // Low dunes between the beach and the grass, higher in some places.
  function duneHeight(x, z) {
    if (sea.isletAt(x, z)?.deep > -1.2 || isBay(x, z)) return 0;
    const away = (sea.inside(x, z) + SEA.beach + 0.45) / 0.6;
    if (Math.abs(away) > 2.5) return 0;
    const s = sea.along(x, z);
    return SEA.duneHeight * Math.exp(-away * away) * (0.45 + 0.4 * Math.sin(s * 0.8 + 1.5 * Math.sin(s * 0.31)) + 0.3 * random(Math.round(x + 0.5), Math.round(z + 0.5), 16));
  }

  // Tile corners are nudged so the land looks natural. Neighbouring tiles
  // share the same nudged corner, so there are never cracks between them.
  const nudged = (x, z) => [x - 0.5 + (random(x, z, 2) - 0.5) * 0.45, z - 0.5 + (random(x, z, 4) - 0.5) * 0.45];
  // The outer edge of the sea is one flowing line, not a stair of tiles: each corner there
  // moves towards the middle of the ones before and after it.
  const isSeaEdge = (x, z) => {
    const around = [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]].map((tile) => tileAt(...tile));
    return around.some((tile) => !tile) && around.some((tile) => tile) && around.every((tile) => !tile || tile.kind === 'sea');
  };
  const edgesAt = (x, z) => [[1, 0, x, z, x, z - 1], [-1, 0, x - 1, z, x - 1, z - 1], [0, 1, x, z, x - 1, z], [0, -1, x, z - 1, x - 1, z - 1]]
    .filter(([, , ax, az, bx, bz]) => Boolean(tileAt(ax, az)) !== Boolean(tileAt(bx, bz))).map(([dx, dz]) => [x + dx, z + dz]);
  function seaEdge(x, z) {
    const own = nudged(x, z);
    const sides = edgesAt(x, z);
    if (sides.length !== 2) return own;
    let [sumX, sumZ, total] = [own[0], own[1], 1];
    const walks = sides.map((side) => ({ before: [x, z], at: side }));
    for (const weight of [0.95, 0.8, 0.6, 0.35]) {
      // Both ways equally far, or it would pull the edge to one side.
      if (!walks.every(({ at }) => at && isSeaEdge(...at))) break;
      for (const walk of walks) {
        const [px, pz] = nudged(...walk.at);
        sumX += px * weight; sumZ += pz * weight; total += weight;
        const next = edgesAt(...walk.at).filter(([nx, nz]) => nx !== walk.before[0] || nz !== walk.before[1]);
        [walk.before, walk.at] = [walk.at, next.length === 1 ? next[0] : null];
      }
    }
    const [mx, mz] = [sumX / total - own[0], sumZ / total - own[1]];
    const share = Math.min(1, 0.6 / (Math.hypot(mx, mz) || 1));
    return [own[0] + mx * share, own[1] + mz * share];
  }
  // The outer edge of the land flows as well, instead of going in steps from tile to tile. It fills the
  // notches more than it cuts off corners, so that what stands there keeps its ground.
  const around = (x, z) => [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]];
  const isEdge = (x, z) => { const there = around(x, z).filter((tile) => tileAt(...tile)).length; return there > 0 && there < 4; };
  // Every tile keeps this much ground between its middle and its open sides.
  function withRoom(x, z, [px, pz]) {
    for (const [tx, tz] of around(x, z).filter((tile) => tileAt(...tile))) {
      const [sx, sz] = [Math.sign(x - 0.5 - tx), Math.sign(z - 0.5 - tz)];
      if (!tileAt(tx + sx, tz)) px = tx + sx * Math.max(LAND.edgeRoom, (px - tx) * sx);
      if (!tileAt(tx, tz + sz)) pz = tz + sz * Math.max(LAND.edgeRoom, (pz - tz) * sz);
    }
    return [px, pz];
  }
  function landEdge(x, z) {
    const own = nudged(x, z);
    const sides = edgesAt(x, z);
    // The walls of the rift and the cliffs at the sea were made for the edge as it is.
    if (sides.length !== 2 || (rift.exists && rift.inside(x - 0.5, z - 0.5) > -1.5) || (coast.exists && sea.mainland(x - 0.5, z - 0.5) > -2.5)) return own;
    let [sumX, sumZ, total] = [own[0], own[1], 1];
    const walks = sides.map((side) => ({ before: [x, z], at: side }));
    for (const weight of LAND.edgeReach) {
      if (!walks.every(({ at }) => at)) break; // both ways equally far
      for (const walk of walks) {
        const [px, pz] = nudged(...walk.at);
        sumX += px * weight; sumZ += pz * weight; total += weight;
        const next = edgesAt(...walk.at).filter(([nx, nz]) => nx !== walk.before[0] || nz !== walk.before[1]);
        [walk.before, walk.at] = [walk.at, next.length === 1 ? next[0] : null];
      }
    }
    const tilesHere = around(x, z).filter((tile) => tileAt(...tile));
    const [ix, iz] = tilesHere.reduce(([a, b], [tx, tz]) => [a + tx - x + 0.5, b + tz - z + 0.5], [0, 0]);
    const length = Math.hypot(ix, iz);
    const [inX, inZ] = [ix / length, iz / length];
    const [mx, mz] = [sumX / total - x + 0.5, sumZ / total - z + 0.5];
    const built = tilesHere.some((tile) => ['settlement', 'farm'].includes(tileAt(...tile).kind));
    const inwards = Math.min(built ? 0.15 : LAND.edgeCut, Math.max(-LAND.edgeFill, mx * inX + mz * inZ - 0.25));
    const aside = Math.min(0.3, Math.max(-0.3, mz * inX - mx * inZ));
    return withRoom(x, z, [x - 0.5 + inX * inwards - inZ * aside, z - 0.5 + inZ * inwards + inX * aside]);
  }
  // A corner that sticks out, with only one tile, stays well in front of the two beside it. Otherwise
  // the ground there would fold over.
  function tipOf(x, z) {
    const own = landEdge(x, z);
    const there = around(x, z).filter((tile) => tileAt(...tile));
    if (there.length !== 1) return own;
    const [[ax, az], [bx, bz]] = edgesAt(x, z).map((at) => landEdge(...at));
    const [tx, tz] = there[0];
    const [ox, oz] = [(x - 0.5 - tx) * Math.SQRT2, (z - 0.5 - tz) * Math.SQRT2]; // the way out
    let [nx, nz] = [bz - az, ax - bx];
    const long = Math.hypot(nx, nz) * Math.sign(nx * ox + nz * oz);
    [nx, nz] = [nx / long, nz / long];
    const short = 0.24 - ((own[0] - ax) * nx + (own[1] - az) * nz);
    return short > 0 ? withRoom(x, z, [own[0] + nx * short, own[1] + nz * short]) : own;
  }
  const corners = new Map();
  function corner(x, z) {
    const key = tileKey(x, z);
    if (!corners.has(key)) {
      const [px, pz] = sea.exists && isSeaEdge(x, z) ? seaEdge(x, z) : isEdge(x, z) ? tipOf(x, z) : nudged(x, z);
      corners.set(key, [
        px,
        (random(x, z, 3) - 0.5) * 0.14 + hillHeight(x, z) + mountainHeight(x, z) + (sea.exists ? duneHeight(x - 0.5, z - 0.5) * Math.max(0, 1 - liftOf(x, z) * 3) : 0) + liftOf(x, z),
        pz,
      ]);
    }
    return corners.get(key);
  }
  const cornersOf = (x, z) => [corner(x, z), corner(x + 1, z), corner(x + 1, z + 1), corner(x, z + 1)];

  // The edge where the sea falls into the dark, on the sides that we see: straight pieces, each
  // with how far along the edge it begins. Built once, and sorted by tile so that it is quick to search.
  let rim = null;
  const turned = (a, b) => 1.2 * Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
  function findRim() {
    rim = { pieces: new Map(), near: new Map() };
    if (!sea.exists) return rim;
    const from = new Map();
    const led = new Set();
    for (const { x, z, kind } of tiles.values()) {
      if (kind !== 'sea') continue;
      const places = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]];
      SIDES.forEach(([dx, dz], side) => {
        if (tileAt(x + dx, z + dz)) return;
        const [here, next] = [places[side], places[(side + 1) % 4]];
        const [p, q] = [corner(...here), corner(...next)];
        // The way out. It follows from the order of the corners, never from the side of the tile: in a
        // notch the flowing edge can turn a side by more than a right angle.
        const [ex, ez] = [q[2] - p[2], p[0] - q[0]];
        const long = Math.hypot(ex, ez);
        if ((ex + ez) / long <= -0.2) return; // we only see the sides that face us
        const way = [-ez / long, ex / long]; // along it
        const piece = { x, z, side, p, q, next: tileKey(...next), long, way, back: [-ex / long, -ez / long], begin: 0 };
        from.set(tileKey(...here), piece);
        led.add(piece.next);
        rim.pieces.set(`${x},${z},${side}`, piece);
      });
    }
    // Measures along the edge, from each end of it.
    // Where it bends away from the sea, the bend counts too: the streaks fan out there.
    const done = new Set();
    const follow = (piece, begin) => {
      for (; piece && !done.has(piece); piece = from.get(piece.next)) {
        piece.begin = begin;
        done.add(piece);
        begin += piece.long;
        const next = from.get(piece.next);
        if (next && next.way[0] * piece.back[0] + next.way[1] * piece.back[1] < 0) begin += turned(piece.back, next.back);
      }
    };
    for (const [key, piece] of from) if (!led.has(key)) follow(piece, 0);
    for (const piece of rim.pieces.values()) follow(piece, 0);
    for (const piece of rim.pieces.values()) {
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
        const key = tileKey(piece.x + dx, piece.z + dz);
        if (!rim.near.has(key)) rim.near.set(key, []);
        rim.near.get(key).push(piece);
      }
    }
    return rim;
  }
  const edgePiece = (x, z, side) => (rim ?? findRim()).pieces.get(`${x},${z},${side}`);
  // How far a place is from that edge, and how far along it. Null if it is not close. `clear` goes
  // to 0 where two parts of the edge are equally near, because the streaks of one end there.
  function edgeNear(x, z) {
    const spots = ((rim ?? findRim()).near.get(tileKey(Math.round(x), Math.round(z))) ?? []).map(({ p, long, way, back, begin }) => {
      const [fromX, fromZ] = [x - p[0], z - p[2]];
      const on = fromX * way[0] + fromZ * way[1];
      const t = Math.max(0, Math.min(long, on));
      const [ax, az] = [fromX - way[0] * t, fromZ - way[1] * t];
      const away = Math.hypot(ax, az);
      const fan = away < 0.001 || t === on ? 0 : turned(back, [ax / away, az / away]);
      return { away, along: begin + t + (on < 0 ? -fan : fan) };
    });
    if (!spots.length) return null;
    const best = spots.reduce((a, b) => (b.away < a.away ? b : a));
    const rival = spots.reduce((least, { away, along }) => (Math.abs(along - best.along) > Math.min(1.1, 0.5 + 0.9 * best.away) ? Math.min(least, away) : least), Infinity);
    return { ...best, clear: Math.min(1, Math.max(0, (rival - best.away) / 0.35 - 0.3)) };
  }
  // Shores. How wet a place is follows from the water around it, blurred, with some
  // slow waves added. So shorelines curve freely instead of following the tiles.
  // `u` and `v` go from 0 to 1 between the corners of a tile. The answer is 0 at the
  // shoreline, more in the water, and less on dry land.
  const blur = (away) => (away < 0.5 ? 0.75 - away * away : away < 1.5 ? 0.5 * (1.5 - away) ** 2 : 0);
  const bends = [0, 1, 2, 3].map((i) => random(i, 0, 15) * 6.283); // for the rocks along the coast
  // A shore moves freely over these, but not towards houses, roads and fields.
  const SOFT = ['grass', 'trees', 'marsh', 'meadow'];
  const isFirm = (tile) => tile && !isWater(tile) && (!SOFT.includes(tile.kind) || tile.road || tile.paved);
  const shores = new Map();
  // The river has a course of its own, which is not blurred. Where it meets a lake the two add up.
  function shoreOf(x, z) {
    const key = tileKey(x, z);
    if (!shores.has(key)) {
      const [near, firm] = [[], []];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const beside = tileAt(x + dx, z + dz);
        if (beside?.kind === 'water') near.push([dx, dz]);
        else if (isFirm(beside)) firm.push([dx, dz]);
      }
      const flows = river.wetAt(x, z) > -0.6;
      const salty = sea.inside(x, z) > -2.8 || sea.isletAt(x, z)?.deep > 0; // the coast has a course of its own as well
      const wetness = (u, v) => {
        const [px, pz] = [x - 0.5 + u, z - 0.5 + v];
        const stream = (river.exists ? Math.max(0, 0.56 + river.wetAt(px, pz)) : 0) + (salty ? Math.max(0, 0.56 + sea.wetAt(px, pz)) : 0);
        const share = (list) => list.reduce((sum, [dx, dz]) => sum + blur(Math.abs(u - 0.5 - dx)) * blur(Math.abs(v - 0.5 - dz)), 0);
        const lake = share(near);
        if (!lake) return stream - 0.56;
        // Wide bends and small ones, from chance. The water comes further onto the land than the land into
        // the water, or narrow arms would break apart.
        const bend = 0.42 * slowChance(seed, px, pz, 2.7, 15) + 0.14 * slowChance(seed, px, pz, 1.1, 16);
        const moved = bend > 0 ? Math.min(0.32, bend) * (1 - Math.min(1, share(firm) * 1.6)) : Math.max(-0.17, bend);
        return lake + stream - 0.56 + Math.min(1, lake * 6) * (1 - Math.min(1, stream * 3)) * moved;
      };
      // The middle of a tile stays what it is: wet in a pond, dry on land.
      const own = wetness(0.5, 0.5);
      const holds = isWater(tileAt(x, z)) || tileAt(x, z)?.mouth;
      const middle = !near.length ? (holds ? Math.max(0, 0.12 - own) : Math.min(0, -0.2 - own)) : holds ? Math.max(0, 0.3 - own) : Math.min(0, (isFirm(tileAt(x, z)) ? -0.27 : tileAt(x, z)?.kind === 'grass' ? -0.1 : -0.2) - own);
      const wetnessIn = (u, v) => wetness(u, v) + middle * 16 * u * (1 - u) * v * (1 - v);
      // A lake never reaches the edge of the rift. Only the river does.
      const kept = near.length && rift.near(x, z) && !flows;
      shores.set(key, !near.length && !flows && !salty ? null : !kept ? wetnessIn
        : (u, v) => Math.min(wetnessIn(u, v), -0.6 * (rift.inside(x - 0.5 + u, z - 0.5 + v) + 0.2)));
    }
    return shores.get(key);
  }
  // Whether a place lies in front of the edge of the rock, and so down at the water.
  const isBelow = (x, z) => sea.mainland(x, z) > -RIM;
  // The ground slopes down to the water, and on to a shallow bed.
  const sloped = (height, wet) => (wet <= -0.25 ? height
    : wet < 0 ? height + (LAND.waterLevel - height) * (1 + wet / 0.25) : LAND.waterLevel - Math.min(0.1, wet * 0.35));

  // The height and wetness of a place if it is on this tile, or null.
  function placeOn(x, z, tx, tz, slack) {
    const [a, b, c, d] = cornersOf(tx, tz);
    const [la, lb, lc, ld] = coast.exists ? [liftOf(tx, tz), liftOf(tx + 1, tz), liftOf(tx + 1, tz + 1), liftOf(tx, tz + 1)] : [0, 0, 0, 0];
    for (const [p, q, r, lp, lq, lr] of [[a, d, c, la, ld, lc], [a, c, b, la, lc, lb]]) {
      const area = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
      const s = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / area;
      const t = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / area;
      const last = 1 - s - t;
      if (s < -slack || t < -slack || last < -slack) continue;
      const lift = s * lp + t * lq + last * lr;
      const height = s * p[1] + t * q[1] + last * r[1] - lift;
      const up = lift && !isBelow(x, z) ? riseAt(x, z, lift) : 0;
      const wet = shoreOf(tx, tz);
      if (!wet) return { height: height + lift, wet: -1 };
      const own = r === c ? wet(last, t + last) : wet(t + last, t);
      return { height: sloped(height, own) + up + sea.domeAt(x, z), wet: own, up };
    }
    return null;
  }
  const heightOn = (...place) => placeOn(...place)?.height ?? null;
  function heightAt(x, z) {
    const [tx, tz] = [Math.round(x), Math.round(z)];
    return heightOn(x, z, tx, tz, 0.01) ?? Math.min(...cornersOf(tx, tz).map((corner) => corner[1]));
  }

  // The height at any place, also where a nudged corner puts it in the next tile.
  function groundAt(x, z) {
    const [cx, cz] = [Math.round(x), Math.round(z)];
    for (const [dx, dz] of [[0, 0], ...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (!tileAt(cx + dx, cz + dz)) continue;
      const height = heightOn(x, z, cx + dx, cz + dz, 0.001);
      if (height !== null) return height;
    }
    return heightAt(x, z);
  }
  // How wet any place is: above 0 there is water.
  function wetAt(x, z) {
    const [cx, cz] = [Math.round(x), Math.round(z)];
    for (const [dx, dz] of [[0, 0], ...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const place = tileAt(cx + dx, cz + dz) && placeOn(x, z, cx + dx, cz + dz, 0.001);
      if (place) return place.wet;
    }
    return -1;
  }
  const isWet = (x, z) => groundAt(x, z) < LAND.waterLevel + 0.015;
  // Going from the middle of one tile towards the next: where the shoreline is, from 0 to 1.
  function shoreBetween(x, z, dx, dz) {
    const begin = isWet(x, z);
    for (let step = 0.1; step < 1; step += 0.05) if (isWet(x + dx * step, z + dz * step) !== begin) return step;
    return 0.5;
  }

  // The sides of a road tile where the road goes on. An end leads into the town.
  function roadSides({ x, z }) {
    const on = (test) => SIDES.filter(([dx, dz]) => {
      const beside = tileAt(x + dx, z + dz);
      // Nobody gets onto a bridge from the side.
      return beside && test(beside) && !(beside.bridge && beside.bridge[0] * dx + beside.bridge[1] * dz === 0);
    });
    const sides = on((tile) => tile.road);
    // Straight on if it can, rather than round a corner.
    const straight = (list) => (sides.length === 1 ? list.sort((a, b) => (a[0] - b[0]) * sides[0][0] + (a[1] - b[1]) * sides[0][1]) : list);
    for (const more of straight([...on((tile) => tile.paved), ...on((tile) => tile.kind === 'settlement'), ...on((tile) => tile.kind === 'farm')])) {
      if (sides.length < 2 && !sides.includes(more)) sides.push(more);
    }
    return sides;
  }
  // Where the road runs in each tile. It begins in the middle, wandering a little. Then every place
  // moves towards the ones before and after it, so that corners and steps become one long bend.
  const OPEN = ['grass', 'trees', 'meadow', 'marsh', 'hill'];
  const isOpen = (x, z) => {
    const tile = tileAt(x, z);
    if (!tile || tile.bridge) return false;
    return tile.road || (OPEN.includes(tile.kind) && !tile.crop && !tile.strange && !tile.paved
      && [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => { const near = tileAt(x + dx, z + dz); return near && (OPEN.includes(near.kind) || near.kind === 'settlement'); })));
  };
  const HALF_ROAD = 0.24;
  // Whether the road may run here: all of it on its own tile, or on open ground.
  const fitsRoad = (tile, px, pz) => Math.hypot(px - tile.x, pz - tile.z) <= LAND.roadStray
    && [-1, 1].every((dx) => [-1, 1].every((dz) => {
      const [x, z] = [Math.round(px + dx * HALF_ROAD), Math.round(pz + dz * HALF_ROAD)];
      return (x === tile.x && z === tile.z) || isOpen(x, z);
    }));
  function bendRoads() {
    const laid = roads.filter((tile) => !tile.paved && !tile.bridge);
    let at = new Map(laid.map((tile) => [tileKey(tile.x, tile.z), [tile.x, tile.z]]));
    const links = laid.map((tile) => {
      const { x, z } = tile;
      const sides = roadSides(tile);
      const onto = sides.find(([dx, dz]) => tileAt(x + dx, z + dz).bridge);
      const next = sides.map(([dx, dz]) => ({ key: tileKey(x + dx, z + dz), fixed: [x + dx * 0.5, z + dz * 0.5] }));
      return { tile, key: tileKey(x, z), next, onto };
    });
    // A road comes straight onto a bridge, so there it only moves along.
    const kept = ({ tile: { x, z }, onto }, [px, pz]) => (!onto ? [px, pz] : onto[0] ? [px, z] : [x, pz]);
    // Halfway to the next tile there must be room as well, or it would cut the corner of a house or a field.
    const fitsBetween = ({ tile, next }, px, pz) => next.every(({ key, fixed }) => {
      const [bx, bz] = at.get(key) ?? fixed;
      const [mx, mz] = [(px + bx) / 2, (pz + bz) / 2];
      return [-1, 1].every((dx) => [-1, 1].every((dz) => {
        const [x, z] = [Math.round(mx + dx * HALF_ROAD * 0.85), Math.round(mz + dz * HALF_ROAD * 0.85)];
        return (x === tile.x && z === tile.z) || tileKey(x, z) === key || isOpen(x, z);
      }));
    });
    const move = (link, from, to) => {
      const { tile } = link;
      const [x, z] = kept(link, to);
      return [[x, z], [(from[0] + x) / 2, (from[1] + z) / 2], [x, from[1]], [from[0], z]].find(([px, pz]) => fitsRoad(tile, px, pz) && fitsBetween(link, px, pz)) ?? from;
    };
    for (const link of links) {
      const { x, z } = link.tile;
      at.set(link.key, move(link, [x, z], [x + slowChance(seed, x, z, 3, 220) * LAND.roadWander, z + slowChance(seed, x, z, 3, 221) * LAND.roadWander]));
    }
    for (let round = 0; round < LAND.roadSmooth; round++) {
      const moved = new Map();
      for (const link of links) {
        const from = at.get(link.key);
        if (link.next.length < 2) { moved.set(link.key, from); continue; }
        const near = link.next.map(({ key, fixed }) => at.get(key) ?? fixed);
        const middle = [0, 1].map((i) => near.reduce((sum, place) => sum + place[i], 0) / near.length);
        moved.set(link.key, move(link, from, [from[0] + (middle[0] - from[0]) * 0.6, from[1] + (middle[1] - from[1]) * 0.6]));
      }
      at = moved;
    }
    return at;
  }
  const roadAt = bendRoads();

  // The road through one tile, as bent lines of { x, y, z, along }. Each line begins
  // and ends exactly where the next tile's does, so they join smoothly.
  function roadLines(tile) {
    if (tile.paved || tile.bridge) return []; // the paving or the bridge is the road
    const centre = ({ x, z }) => roadAt.get(tileKey(x, z)) ?? [x, z];
    const [mx, mz] = centre(tile);
    const ways = roadSides(tile).map(([dx, dz]) => {
      const beside = tileAt(tile.x + dx, tile.z + dz);
      if (!beside.road || beside.bridge) return [tile.x + dx * 0.5, tile.z + dz * 0.5];
      const [bx, bz] = centre(beside);
      return [(mx + bx) / 2, (mz + bz) / 2];
    });
    const pairs = ways.length === 1 ? [[ways[0], [mx, mz]]]
      : ways.flatMap((a, i) => ways.slice(i + 1).map((b) => [a, b]));
    const STEPS = 6;
    return pairs.map(([[ax, az], [bx, bz]]) => Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS;
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      const [x, z] = [p * ax + q * mx + r * bx, p * az + q * mz + r * bz];
      let [dx, dz] = [(1 - t) * (mx - ax) + t * (bx - mx), (1 - t) * (mz - az) + t * (bz - mz)];
      if (Math.hypot(dx, dz) < 0.001) [dx, dz] = [mx - ax, mz - az]; // where a road ends
      const length = Math.hypot(dx, dz) || 1;
      return { x, z, along: length > 0.001 ? [dx / length, dz / length] : [1, 0] };
    }));
  }
  const onRoads = new Map(); // tile -> places on the roads that run over it
  for (const { x, z, along } of roads.flatMap(roadLines).flat()) {
    const key = tileKey(Math.round(x), Math.round(z));
    onRoads.set(key, [...(onRoads.get(key) ?? []), [x, z, along]]);
  }
  // Moves something to the side of the road, if it would stand on it.
  function offRoad([px, pz], room = 0.36) {
    if (!onRoads.size) return [px, pz];
    const [fromX, fromZ] = [px, pz];
    const nearestOn = (x, z, most) => {
      let [nearest, least] = [null, most];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        for (const place of onRoads.get(tileKey(Math.round(x) + dx, Math.round(z) + dz)) ?? []) {
          const away = Math.hypot(x - place[0], z - place[1]);
          if (away < least) [nearest, least] = [place, away];
        }
      }
      return { nearest, least };
    };
    for (let i = 0; i < 4; i++) {
      const { nearest } = nearestOn(px, pz, room - 0.01);
      if (!nearest) break;
      if (i === 3) {
        // Between roads that meet, it would go from one to the other: it takes the best place around here.
        let best = -Infinity;
        for (let n = 0; n < 24; n++) {
          const [far, angle] = [n < 12 ? 0.4 : 0.7, (n * Math.PI) / 6];
          const [x, z] = [fromX + Math.cos(angle) * far, fromZ + Math.sin(angle) * far];
          const under = tileAt(Math.round(x), Math.round(z));
          if (!under || under.crop || isWater(under)) continue;
          const score = nearestOn(x, z, room).least - far * 0.1;
          if (score > best) [best, px, pz] = [score, x, z];
        }
        break;
      }
      const [x, z, [ax, az]] = nearest;
      const side = (px - x) * -az + (pz - z) * ax < 0 ? -1 : 1;
      [px, pz] = [x - az * side * room, z + ax * side * room];
    }
    return [px, pz];
  }
  const besideRoad = (x, z, place) => offRoad(place);

  const OF_ROADS = ['step', 'crack']; // these may lie on a road
  const AT_WATER = ['jetty', 'fence', 'reeds'];
  const AT_EDGE = /^(fence|bridge|pier|quay|jetty|boat|sea-)/; // these know where they stand
  // Whether a place lies on the ground of a tile or of one beside it, and a little away from the edge of the land.
  const AROUND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const onGround = (x, z, hx, hz) => {
    const near = AROUND.map(([dx, dz]) => [hx + dx, hz + dz]).filter((tile) => tileAt(...tile));
    if (near.length === AROUND.length) return true; // far from any edge
    return near.some(([tx, tz]) => {
      const places = cornersOf(tx, tz);
      return SIDES.every(([dx, dz], i) => {
        const [p, q] = [places[i], places[(i + 1) % 4]];
        const inside = ((q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])) / Math.hypot(q[0] - p[0], q[2] - p[2]);
        return inside > (tileAt(tx + dx, tz + dz) ? 0 : 0.07);
      });
    });
  };
  // Things standing on the land. `small` ones appear together, without fuss.
  const props = [];
  let grownOn = null; // the day whose growth is being put down
  // `home` is the tile a thing belongs to, if it is not the one it stands on.
  function put(model, x, z, options = {}) {
    const [hx, hz] = options.home ?? [Math.round(x), Math.round(z)];
    if (!tileAt(hx, hz)) return; // a tuft that stepped aside for a road, right over the edge of the land
    // Whatever grows or lies around steps aside for a road. Its key stays the same, or it would seem to be new.
    if ((options.small || TREES.test(model) || model === 'rock') && !options.atSea && !options.edge && !OF_ROADS.includes(model)
      && !tileAt(hx, hz).crop && !isWater(tileAt(hx, hz)) && !model.includes(':') && !AT_EDGE.test(model)) {
      const place = offRoad([x, z]);
      if (place[0] !== x || place[1] !== z) {
        options = { ...options, key: options.key ?? `${model}:${x.toFixed(2)},${z.toFixed(2)}`, y: undefined };
        [x, z] = place;
      }
    }
    // Trees step aside for the lighthouse, so that it can be seen from far away.
    if (lighthouse && TREES.test(model) && Math.hypot(x - lighthouse[0], z - lighthouse[1]) < (GIANTS.test(model) ? 3.6 : 2)) return;
    // What stands on land keeps its feet dry: it moves towards the middle of its tile.
    if (!options.atSea && shoreOf(Math.round(x), Math.round(z)) && !isWater(tileAt(hx, hz)) && !AT_WATER.includes(model) && !model.includes(':')) {
      for (let i = 0; i < 6 && isWet(x, z); i++) {
        [x, z] = [x + (hx - x) * 0.3, z + (hz - z) * 0.3];
        options = { ...options, y: undefined };
      }
    }
    // Nothing small hangs over the edge of the land. The key stays the same when the edge moves on
    // as the land grows, or it would seem to be new.
    const key = options.key ?? `${model}:${x.toFixed(2)},${z.toFixed(2)}`;
    if (!options.atSea && !options.edge && !model.includes(':') && !AT_EDGE.test(model)) { // `edge`: on a ledge of the rift
      const [tx, tz] = [Math.round(x), Math.round(z)];
      const ownTile = tileAt(tx, tz) ? [tx, tz] : [hx, hz];
      for (let i = 0; i < 6 && !onGround(x, z, ...ownTile); i++) {
        [x, z] = [x + (ownTile[0] - x) * 0.2, z + (ownTile[1] - z) * 0.2];
        options = { ...options, y: undefined };
      }
    }
    props.push({
      home: [hx, hz],
      grownOn,
      stage: tileAt(hx, hz).stage,
      key,
      model, x, z,
      y: options.y ?? heightAt(x, z),
      turn: options.turn ?? random(Math.round(x * 50), Math.round(z * 50), 30) * Math.PI * 2,
      scale: options.scale ?? 1,
      stretch: options.stretch ?? [1, 1, 1],
      rise: options.rise, // for fences: how steeply they go up, while their posts stay upright
      shade: 0.92 + random(Math.round(x * 50), Math.round(z * 50), 31) * 0.16,
      colour: options.colour ?? 0xffffff,
      small: options.small ?? false,
      pen: options.pen, // for animals: the tiles they may walk on
      berth: options.berth, // for boats: which kind it is, and how it gets in and out
      floats: options.floats, // for islands: how high they are above the land
      wake: options.wake, // for stones in a river or the sea: how the water runs around them
      shine: options.shine, // the colour of a light of its own
      edge: options.edge, // whether it belongs at the rift
      shineY: options.shineY, // where that light falls, if not at its foot
    });
  }
  // A place inside a tile, away from its edges.
  const within = (x, z, salt, spread) => [
    x + (random(x, z, salt) - 0.5) * spread,
    z + (random(x, z, salt + 1) - 0.5) * spread,
  ];

  // The trees of this land, or those that every land had at first.
  const woodsOf = (thing) => (isOwn(thing) ? WOODS[nature.woods] : WOODS.mixed);
  const tintOf = (thing) => (isOwn(thing) ? treeTint : 0xffffff);
  const treeOr = (thing, name) => (thing.stage === 'ruins' ? DEAD_TREES[name] : name);

  function putTrees(thing) {
    const giant = thing.size >= 2 && !isOwn(thing); // newer lands have giant woods instead
    thing.spots.forEach(([x, z], i) => {
      if (giant && i === 0) {
        put(thing.stage === 'ruins' ? 'giant-dead' : 'giant', x, z, { scale: 0.8 + thing.size * 0.12, colour: tintOf(thing) });
        return;
      }
      const count = 2 + Math.floor(random(x, z, 40) * 2.5);
      const main = random(...thing.spots[0], 41);
      for (let n = 0; n < count; n++) {
        const angle = (n / count + random(x, z, 42)) * Math.PI * 2;
        const kind = random(x, z, 43 + n) < 0.75 ? main : random(x, z, 50 + n);
        const place = besideRoad(x, z, [x + Math.cos(angle) * 0.27, z + Math.sin(angle) * 0.27]);
        put(treeOr(thing, pick(woodsOf(thing), kind)), ...place, {
          home: [x, z],
          colour: tintOf(thing),
          scale: (0.75 + random(x, z, 60 + n) * 0.5) * (0.85 + thing.size * 0.12),
        });
      }
    });
  }

  function putWater(thing) {
    for (const [x, z] of thing.spots) {
      if (random(x, z, 70) < 0.4 && !isNeglected(thing.stage)) {
        // It rides on the waves (see materials.js), which are only the same everywhere away from the shore.
        const wet = shoreOf(x, z);
        const depth = ([px, pz]) => wet(px - x + 0.5, pz - z + 0.5);
        const place = [71, 471, 473, 475].map((salt) => within(x, z, salt, 0.5)).reduce((a, b) => (depth(a) > 0.36 || depth(a) >= depth(b) ? a : b));
        if (depth(place) > 0.3 && river.wetAt(...place) < -0.3) put('lily', ...place, { y: LAND.waterLevel + 0.035, small: true });
      }
      SIDES.forEach(([dx, dz], i) => {
        const beside = tileAt(x + dx, z + dz);
        if (!['grass', 'marsh'].includes(beside?.kind) || random(x, z, 73 + i) > 0.55) return;
        const along = (random(x, z, 77 + i) - 0.5) * 0.5;
        const away = shoreBetween(x + dz * along, z + dx * along, dx, dz) - 0.02;
        put('reeds', x + dx * away + dz * along, z + dz * away + dx * along, { scale: 0.8 + random(x, z, 81 + i) * 0.5, home: [x, z] });
      });
    }
  }

  // Reeds along the banks, and stones that the stream breaks on.
  function putRiver(list) {
    for (const { x, z, stage } of list) {
      if (tileAt(x, z).bridge) continue;
      SIDES.forEach(([dx, dz], i) => {
        if (!['grass', 'marsh'].includes(tileAt(x + dx, z + dz)?.kind) || random(x, z, 73 + i) > 0.4) return;
        const along = (random(x, z, 77 + i) - 0.5) * 0.6;
        const away = shoreBetween(x + dz * along, z + dx * along, dx, dz) - 0.02;
        put('reeds', x + dx * away + dz * along, z + dz * away + dx * along, { scale: 0.7 + random(x, z, 81 + i) * 0.5, home: [x, z] });
      });
      // Stones stand on the bed, never on the bank. The water parts around them; when it has dried up, more show.
      const count = random(x, z, 460) > (stage === 'ruins' ? 0.4 : 0.24) ? 0 : stage === 'ruins' ? 1 + Math.floor(random(x, z, 461) * 2) : 1;
      for (let i = 0; i < count; i++) {
        const [px, pz] = within(x, z, 462 + i * 2, 0.7);
        if (groundAt(px, pz) > LAND.waterLevel - 0.065) continue;
        const scale = 0.65 + random(x, z, 468 + i) * 0.75;
        put('river-stone', px, pz, {
          home: [x, z], small: true, y: LAND.waterLevel, scale, colour: pick(paletteOf(nature).rock, random(x, z, 471 + i)),
          wake: i === 0 ? { size: 0.135 * scale, way: river.wayAt(x, z), flow: river.foot(x, z).flow } : undefined,
        });
      }
    }
  }

  // A rock in the sea, with foam around it.
  const putRock = (x, z, px, pz, scale, model = 'sea-rock', more = {}) => put(model, px, pz, {
    home: [x, z], small: true, y: LAND.waterLevel, scale, colour: pick(paletteOf(nature).rock, random(x, z, 585)),
    wake: { rock: 1, size: 0.3 * scale, way: Math.atan2(-sea.out[1], -sea.out[0]) }, ...more,
  });
  // Where the coast among the islands is smooth rock: 1, or sand: 0.
  const skerryAt = (s) => Math.max(0, Math.min(1, 0.8 + 1.6 * Math.sin(s * 0.31 + bends[1]) + 0.8 * Math.sin(s * 0.73 + bends[2])));
  // At the foot of the cliffs lie rocks that have come down, and here and there a pillar or an arch still stands in the sea.
  const CHALK = [0xfffaf0, 0xf6f0e2, 0xece8dc];
  const stacksOn = new Map(); // tile -> the pillars and arches there
  for (const stack of coast.stacks) {
    const key = tileKey(...stack.home);
    stacksOn.set(key, [...(stacksOn.get(key) ?? []), stack]);
  }
  function putFoot(x, z, deep, px, pz) {
    const luck = random(x, z, 581);
    const s = sea.along(x, z);
    // More of them at some headlands, and hardly any in a fjord.
    const group = Math.sin(s * 0.27 + bends[0]) + 0.6 * Math.sin(s * 0.71 + bends[3]) - (sea.mainland(x, z) - sea.open(x, z) > 1 ? 1.2 : 0);
    if (deep < 1.6 && luck > 0.86 - 0.16 * group && sea.inside(px, pz) > 0.25) putRock(x, z, px, pz, 0.45 + random(x, z, 582) ** 2 * 1.1, 'sea-rock', { colour: pick(CHALK, random(x, z, 585)) });
  }
  // Short grass and cushions of pink thrift above the drop.
  function putClifftop(x, z, stage) {
    const small = { home: [x, z], small: true };
    const { rock, tuft } = paletteOf(nature);
    const holds = (place) => sea.mainland(...place) < -RIM - 0.12;
    for (let i = 0; i < 5; i++) {
      const place = within(x, z, 590 + i * 2, 0.95);
      if (holds(place) && random(x, z, 600 + i) < 0.6) put('tuft', ...place, { ...small, scale: 0.6 + random(x, z, 605 + i) * 0.6, colour: pick(tuft, random(x, z, 610 + i)) });
    }
    if (!isNeglected(stage) && random(x, z, 615) < 0.6) {
      const [mx, mz] = within(x, z, 616, 0.6);
      for (let i = 0; i < 6; i++) {
        const place = [mx + (random(x, z, 620 + i) - 0.5) * 0.4, mz + (random(x, z, 626 + i) - 0.5) * 0.4];
        if (holds(place)) put('flower', ...place, { ...small, scale: 0.7 + random(x, z, 632 + i) * 0.35, colour: pick([0xf08fb8, 0xf7a9c8, 0xe87aa8], random(x, z, 638 + i)) });
      }
    }
    const place = within(x, z, 644, 0.8);
    if (holds(place) && random(x, z, 646) < (stage === 'ruins' ? 0.4 : 0.16)) put('rubble', ...place, { ...small, scale: 0.6 + random(x, z, 647) * 0.7, colour: pick(rock, random(x, z, 648)) });
  }
  const colourOfBoat = (x, z) => pick(HULLS, random(Math.round(x * 10), Math.round(z * 10), 701));
  // Where an islander keeps a rowing boat: a short pier at the nearest shore, best on a side that we see.
  function putLanding(x, z, ruined) {
    let best = null;
    for (let i = 0; i < 16; i++) {
      const [ox, oz] = [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)];
      let away = 0.3;
      while (away < 5 && sea.inside(x + ox * away, z + oz * away) < 0) away += 0.1;
      const score = away - (ox + oz) * 0.7;
      if (sea.inside(x + ox * (away + 1), z + oz * (away + 1)) > 0.7 && (!best || score < best.score)) best = { ox, oz, away, score };
    }
    if (!best) return;
    const { ox, oz, away } = best;
    const [px, pz] = [x + ox * away, z + oz * away];
    const home = [px + ox * 0.5, pz + oz * 0.5].map(Math.round);
    if (!tileAt(...home)) return;
    const turn = Math.atan2(ox, oz);
    const { stage } = tileAt(...home);
    put(`pier-2${ruined ? '-ruin' : stage === 'weeds' ? '-worn' : ''}`, px, pz, { home, turn, y: LAND.waterLevel, atSea: true });
    if (stage === 'weeds' || ruined) put(`boat-row-${ruined ? 'dead' : 'worn'}`, px + ox * 0.55 - oz * 0.27, pz + oz * 0.55 + ox * 0.27, { home, turn: turn + (ruined ? 0.5 : 0), y: LAND.waterLevel, atSea: true, colour: colourOfBoat(px, pz) });
    else put('boat-row', px + ox * 0.6 - oz * 0.27, pz + oz * 0.6 + ox * 0.27, { home, turn, y: LAND.waterLevel, atSea: true, colour: colourOfBoat(px, pz), berth: { kind: 'row', way: Math.atan2(oz, ox) } });
  }

  // A harbour grows with its town: from a pier with a boathouse to quays with cranes and a steamer.
  const solids = []; // what boats keep away from, as [x, z, size]
  function putHarbour(harbour) {
    const [bx, bz, way] = harbour.bay;
    const [ox, oz] = [Math.cos(way), Math.sin(way)];
    const luck = (salt) => random(Math.round(bx), Math.round(bz), salt);
    const flip = luck(700) < 0.5 ? -1 : 1; // not every harbour begins on the same side
    const at = (side, out) => [bx - oz * side * flip + ox * out, bz + ox * side * flip + oz * out];
    const shoreAt = (side) => { for (let out = -2.5; out < 3; out += 0.05) if (sea.inside(...at(side, out)) > 0) return out; return 0; };
    // How the shore slants there, so that quays and houses follow it.
    const slantAt = (side) => Math.atan(shoreAt(side + 0.4) - shoreAt(side - 0.4)) * 0.8 * flip;
    const turn = Math.atan2(ox, oz);
    const plan = HARBOURS[sizeOfHarbour(harbour)];
    const quayed = (side) => (plan.quays ?? []).some((middle) => Math.abs(middle - side) < 0.6);
    const add = (model, side, out, { ground = false, ruin = `${model}-ruin`, worn = model, lost = false, ...options } = {}) => {
      const [x, z] = at(side, out);
      const home = [Math.round(x), Math.round(z)];
      const tile = tileAt(...home);
      if (!tile) return;
      const name = lost || tile.stage === 'ruins' ? ruin : tile.stage === 'weeds' ? worn : model;
      if (name) put(name, x, z, { home, turn, atSea: true, y: ground ? Math.max(LAND.waterLevel + 0.02, groundAt(x, z)) : LAND.waterLevel, ...options });
    };
    (plan.quays ?? []).forEach((side, i) => add('quay', side, shoreAt(side) - 0.12, { turn: turn - slantAt(side), y: LAND.waterLevel + (i % 2) * 0.008 })); // never exactly level, or they flicker where they overlap
    plan.houses.forEach((side, i) => {
      const out = shoreAt(side) - 0.32;
      const [x, z] = at(side, out);
      add(`boathouse-${pick('abcd', luck(710 + i * 3))}`, side, out, {
        turn: turn - slantAt(side) * 0.6, colour: pick(style?.cottage ?? COLOURS.cottage, luck(711 + i * 3)), ruin: 'boathouse-ruin', stretch: [0.96 + luck(712 + i * 3) * 0.12, 0.95 + luck(713 + i * 3) * 0.2, 1],
        y: Math.max(LAND.waterLevel, tileAt(Math.round(x), Math.round(z)) ? groundAt(x, z) - 0.07 : 0),
      });
    });
    for (let i = 0; i < (plan.stores?.length ?? 0); i += 2) {
      const [model, side] = [plan.stores[i], plan.stores[i + 1]];
      const [x, z] = at(side, shoreAt(side) - 0.92);
      add(model, side, shoreAt(side) - 0.92, { colour: pick(style?.plaster ?? COLOURS.plaster, luck(740 + i)), ruin: 'warehouse-ruin', stretch: [1, 0.94 + luck(741 + i) * 0.16, 1], y: tileAt(Math.round(x), Math.round(z)) ? groundAt(x, z) - 0.08 : 0 });
    }
    for (const [model, side] of plan.cranes ?? []) add(model, side, shoreAt(side) + 0.02, { ruin: 'crane-ruin', y: LAND.waterLevel + 0.03 });
    plan.more.forEach(([model, side, back], i) => add(model, side, shoreAt(side) + back, {
      ground: !quayed(side), ...(quayed(side) && { y: LAND.waterLevel + 0.17 }), small: true, turn: turn + (model === 'boat-up' ? Math.PI / 2 + (luck(760 + i) - 0.5) * 0.8 : (luck(760 + i) - 0.5) * 0.7),
      colour: model === 'boat-up' ? pick(HULLS, luck(770 + i)) : undefined, ruin: { nets: 'nets-ruin', 'boat-up': 'boat-up' }[model] ?? null, worn: model === 'nets' ? 'nets-ruin' : model,
    }));
    // Piers, and beside them the boats: the largest at the ends, where the water is deep.
    const sides = [];
    for (const [side, long] of plan.piers) {
      const shore = shoreAt(side);
      let half = long;
      while (half > 2 && !tileAt(...at(side, shore + half / 2 + 1.2).map(Math.round))) half--;
      add(`pier-${half}`, side, shore, { worn: `pier-${half}-worn` });
      for (let out = 0.2; out <= half / 2 + 0.3; out += 0.4) solids.push([...at(side, shore + out), 0.3]);
      for (const hand of [-1, 1]) sides.push({ side, hand, shore, half, room: half / 2 - 0.1 });
    }
    // Finds room at the water's edge for a boat that was washed up, beside the piers and the others.
    const stranded = [];
    const strand = (kind, i, colour) => {
      if (stranded.length > 2) return false;
      const long = BOAT_SIZES[kind][0];
      for (let n = 0; n < 24; n++) {
        const side = (luck(800 + i * 30 + n) - 0.5) * 2 * (plan.wide + 1.3);
        const out = shoreAt(side) + (quayed(side) ? 0.85 : 0.3);
        const [x, z] = at(side, out);
        if (!tileAt(Math.round(x), Math.round(z)) || coast.heightAt(...at(side, out - 0.4)) > 0.12) continue;
        if (plan.piers.some(([middle]) => Math.abs(middle - side) < 0.35 + long * 0.55) || stranded.some((other) => Math.abs(other - side) < 1.3)) continue;
        stranded.push(side);
        // The beach may be repaired before the harbour is: the boat stays a wreck until then.
        add(`boat-${kind}`, side, out, { lost: true, ruin: `boat-${kind}-dead`, turn: turn + Math.PI / 2 + (luck(801 + i * 30 + n) - 0.5) * 1.3, y: Math.max(LAND.waterLevel, groundAt(x, z)), colour: pick([0xfaf6ea, 0xd9b98c, 0xe9dcc0, 0xc79a76], luck(802 + i * 30 + n)) });
        return true;
      }
      return false;
    };
    const order = [...plan.boats].sort((a, b) => BOAT_SIZES[b][0] - BOAT_SIZES[a][0]);
    order.forEach((kind, i) => {
      const [long, wide] = BOAT_SIZES[kind];
      const place = sides.filter(({ room }) => room - long > 0.2).sort((a, b) => b.shore + b.room - a.shore - a.room)[0];
      if (!place) return;
      const side = place.side + place.hand * ((place.half > 4 ? 0.27 : 0.12) + wide / 2 + 0.04);
      const out = place.shore + place.room - long / 2;
      const behind = place.taken; // another boat lies in front of it, so it has to go around that one
      place.taken = true;
      place.room -= long + 0.14;
      if (sea.inside(...at(side, out - long / 2)) < 0.12) return;
      const tile = tileAt(...at(side, out).map(Math.round));
      if (tile?.stage === 'ruins') {
        // The storms have thrown some ashore. The steamer went down beside its pier, and of others only bones are left.
        const colour = colourOfBoat(...at(side, out));
        if (kind === 'ferry') add('boat-ferry', side + place.hand * 0.12, out + 0.15, { lost: true, ruin: 'boat-ferry-dead', turn: turn + place.hand * 0.35, y: LAND.waterLevel - 0.13, colour });
        else if (!strand(kind, i, colour) && random(Math.round(bx), i, 795) < 0.5) add('boat-row', side, out, { lost: true, ruin: 'boat-wreck', colour });
        return;
      }
      // One that has to go around another needs open water beside it. Without that it has no berth here.
      const via = behind ? at(side + place.hand * 0.5, out) : undefined;
      if (via && (sea.inside(...via) < 0.2 || tileAt(...via.map(Math.round))?.kind !== 'sea')) return;
      add(`boat-${kind}`, side, out, { worn: `boat-${kind}-worn`, colour: colourOfBoat(...at(side, out)), ...(!isNeglected(tile?.stage) && { berth: {
        kind, way, approach: at(side + (behind ? place.hand * 0.5 : 0), place.shore + place.half / 2 + 0.5 + long / 2), via,
      } }) });
    });
  }
  function putLighthouse([x, z]) {
    const { stage } = tileAt(Math.round(x), Math.round(z));
    const name = pick(LIGHTHOUSES, randomAt(sea.plan.luck, 3, 0, 702));
    put(`lighthouse-${name}${stage === 'ruins' ? '-ruin' : stage === 'weeds' ? '-worn' : ''}`, x, z, { y: groundAt(x, z) - 0.02, turn: Math.PI / 4, scale: 1.05, atSea: true });
  }

  // Islands: bare rock with a few tufts, and pines on those that are large enough. One in a few has a cottage.
  function putIslet(x, z, stage, { deep, islet }) {
    const small = { home: [x, z], small: true };
    const [mx, mz, size] = islet;
    const home = [Math.round(mx), Math.round(mz)];
    const ruined = stage === 'ruins';
    const has = size > 1.6 && random(...home, 650) < 0.5 && !lights.some(([lx, lz]) => Math.hypot(lx - mx, lz - mz) < 1.5);
    if (has && x === home[0] && z === home[1]) {
      const { model, ...look } = chooseBuilding(seed, { level: 0, middle: home }, { x, z, number: 0, style });
      put(ruined ? ruinOf(model, random(x, z, 101)) : model, x, z, { turn: Math.PI / 4 + (random(x, z, 651) - 0.5) * 1.2, ...look, scale: 0.86, home });
      putLanding(x, z, ruined);
      return;
    }
    for (let i = 0; i < 4; i++) {
      const place = within(x, z, 652 + i * 2, 1);
      const own = sea.isletAt(...place)?.deep ?? -1;
      if (own > 0.4 && random(x, z, 660 + i) < 0.7) put('tuft', ...place, { ...small, scale: 0.55 + random(x, z, 664 + i) * 0.6, colour: pick(paletteOf(nature).tuft, random(x, z, 668 + i)) });
    }
    if (size < 1.15) return;
    for (let i = 0; i < 2; i++) {
      const place = within(x, z, 672 + i * 2, 0.9);
      const own = sea.isletAt(...place)?.deep ?? -1;
      if (own < 0.55 || lights.some(([lx, lz]) => Math.hypot(place[0] - lx, place[1] - lz) < 0.85) || random(x, z, 676 + i) > 0.62 || (has && Math.hypot(place[0] - home[0], place[1] - home[1]) < 0.75)) continue;
      const name = random(x, z, 678 + i) < 0.75 ? 'pine' : 'birch';
      put(ruined ? DEAD_TREES[name] : name, ...place, { home: [x, z], scale: 0.55 + random(x, z, 680 + i) * 0.4, colour: treeTint });
    }
  }

  // Tall pale grass on the dunes, driftwood and shells on the sand, and rocks in the surf.
  function putCoast(list) {
    for (const { x, z, kind, stage, islet } of list) {
      const small = { home: [x, z], small: true };
      if (islet) putIslet(x, z, stage, islet);
      else if (kind === 'beach' && coast.heightAt(x, z) > 0.3) putClifftop(x, z, stage);
      else if (kind === 'beach') {
        const bare = sea.plan.coast === 'islands' && skerryAt(sea.along(x, z)) > 0.5; // smooth rock, where hardly anything grows
        if (bare) {
          for (let i = 0; i < 2; i++) if (random(x, z, 570 + i) < 0.4) put('tuft', ...within(x, z, 572 + i * 2, 0.8), { ...small, scale: 0.6 + random(x, z, 576 + i) * 0.5, colour: 0x9fae6a });
          continue;
        }
        const thick = 0.5 + 0.5 * Math.sin(sea.along(x, z) * 0.9 + 1.7 * Math.sin(sea.along(x, z) * 0.37)); // it grows in patches
        for (let i = 0; i < 7; i++) {
          const place = within(x, z, 510 + i * 2, 1);
          const deep = sea.inside(...place);
          if (deep < -0.75 && random(x, z, 524 + i) < 0.25 + thick * 0.7 && river.wetAt(...place) < -0.3 && !isHarbour(...place)) put('marram', ...place, { ...small, scale: 0.75 + random(x, z, 531 + i) * 0.6 });
        }
        const place = within(x, z, 538, 0.8);
        const deep = sea.inside(...place);
        if (deep > -0.3 || river.wetAt(...place) > -0.4 || isHarbour(...place)) continue;
        const luck = random(x, z, 540);
        if (luck < (isNeglected(stage) ? 0.3 : 0.1)) put('driftwood', ...place, { ...small, scale: 0.8 + random(x, z, 541) * 0.6 });
        else if (luck < 0.45 && deep > -1) for (let i = 0; i < 3; i++) put('shell', place[0] + (random(x, z, 542 + i) - 0.5) * 0.4, place[1] + (random(x, z, 545 + i) - 0.5) * 0.4, { ...small, scale: 0.7 + random(x, z, 548 + i) * 0.6, colour: pick(COLOURS.shell, random(x, z, 551 + i)) });
      } else if (kind === 'sea') {
        // Rocks stand together, on some parts of the coast only.
        const stacks = stacksOn.get(tileKey(x, z)) ?? [];
        stacks.forEach(({ kind: name, x: px, z: pz, scale, turn, stretch, luck, foamAt }, i) => putRock(x, z, px, pz, scale, `sea-${name}${stage === 'ruins' ? '-ruin' : ''}`, {
          small: false, turn, stretch, colour: pick(CHALK, luck), wake: i > 2 ? undefined : { rock: i + 1, at: foamAt, size: 0.34 * scale, way: Math.atan2(-sea.out[1], -sea.out[0]) },
        }));
        if (stacks.length || isBay(x, z)) continue; // boats need room
        const s = sea.along(x, z);
        const rocky = Math.sin(s * 0.23 + random(0, 0, 554) * 6.3) + 0.5 * Math.sin(s * 0.61);
        const deep = sea.plan.coast === 'islands' ? sea.open(x, z) : sea.inside(x, z);
        const [sx, sz] = within(x, z, 580, 0.5);
        if (coast.heightAt(x, z) > 0.4 || (deep > 0.7 && deep < 3 && coast.exists && coast.heightAt(x - sea.out[0] * 2.4, z - sea.out[1] * 2.4) > 0.9)) {
          putFoot(x, z, deep, sx, sz);
          continue;
        }
        if (sea.isletAt(x, z)?.deep > -1.6) {
          // Skerries that hardly reach out of the water, around the islands.
          if (random(x, z, 583) < 0.035 && sea.inside(sx, sz) > 0.3) putRock(x, z, sx, sz, 0.5 + random(x, z, 584) * 0.7);
          continue;
        }
        if (rocky < (sea.plan.coast === 'islands' ? 1.1 : 0.75) || deep > 2.8 || river.wetAt(x, z) > -0.5 || random(x, z, 555) > 0.5) continue;
        const count = 1 + Math.floor(random(x, z, 556) * 2.6);
        for (let i = 0; i < count; i++) {
          const place = within(x, z, 557 + i * 2, 0.8);
          const scale = (i ? 0.45 : 0.9) + random(x, z, 564 + i) * 0.7;
          if (sea.inside(...place) > 0.3) put('sea-rock', ...place, { ...small, y: LAND.waterLevel, scale, colour: pick(coast.exists ? CHALK : paletteOf(nature).rock, random(x, z, 568 + i)),
            wake: { rock: i + 1, size: 0.3 * scale, way: Math.atan2(-sea.out[1], -sea.out[0]) } });
        }
      }
    }
  }

  // A bridge looks like the place it belongs to, and so it is built anew as that grows.
  function putBridges({ bridges: list = [] }) {
    for (const [ax, az, bx, bz] of list) {
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const count = Math.abs(bx - ax) + Math.abs(bz - az) - 1;
      const along = [Math.sign(bx - ax), Math.sign(bz - az)];
      const home = [ax + along[0] * Math.ceil(count / 2), az + along[1] * Math.ceil(count / 2)];
      const { stage } = tileAt(...home);
      let level = -1;
      for (const town of townOf.values()) if (town.spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 4 + town.level * 1.5)) level = Math.max(level, town.level);
      const gorge = rift.has(tileKey(...home));
      const styles = (gorge ? GORGE_STYLES : BRIDGE_STYLES)[level === 3 ? 'city' : level === TOWN ? 'town' : level === VILLAGE ? 'village' : 'country'];
      // Nobody builds a very long bridge out of logs.
      const style = pick(count > 3 ? styles.filter((name) => name !== 'logs') : styles, random(...home, 480));
      const end = bridgeSpan(count) / 2;
      const heights = [-end, end].map((away) => groundAt(x + along[0] * away, z + along[1] * away));
      put(`bridge-${style}-${count}${stage === 'ruins' ? '-ruin' : stage === 'weeds' ? '-worn' : ''}`, x, z, {
        home, turn: Math.atan2(along[0], along[1]), y: Math.max(LAND.waterLevel + 0.1, (heights[0] + heights[1]) / 2 + 0.03, Math.max(...heights)),
        colour: ['arched', 'trestle', 'covered', 'iron', 'cable', 'span', 'towers'].includes(style) ? pick(COLOURS.bridge, random(...home, 481)) : 0xffffff,
      });
    }
  }

  // The top and the foot of the rock at a station, and how high it stands there.
  const brinks = new Map();
  function brinkAt(n) {
    if (!brinks.has(n)) {
      const { x, z, out: [ox, oz] } = coast.stations[n];
      const [ax, az] = [x - ox * 0.02, z - oz * 0.02];
      const top = groundAt(ax, az);
      const [cx, cz] = [Math.round(ax), Math.round(az)];
      let rise = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (tileAt(cx + dx, cz + dz)) rise = Math.max(rise, placeOn(ax, az, cx + dx, cz + dz, 0.001)?.up ?? 0);
      brinks.set(n, { top, foot: Math.min(LAND.waterLevel, top) - 0.22, rise });
    }
    return brinks.get(n);
  }
  // The same for the cliffs at the sea: each piece goes from one station to the next.
  const crags = new Map();
  const walled = new Set();
  coast.stations.forEach((here, n) => {
    const next = coast.stations[n + 1];
    if (!next || here.high + next.high < 0.05) return;
    const key = tileKey(Math.round((here.x + next.x) / 2), Math.round((here.z + next.z) / 2));
    if (tiles.has(key) && Math.min(brinkAt(n).rise, brinkAt(n + 1).rise) > 0.1) {
      crags.set(key, [...(crags.get(key) ?? []), n]);
      walled.add(n);
    }
  });

  // The edges of the rift, in pieces that each belong to a tile, and what lies and grows there.
  const cliffs = new Map(); // tile -> its pieces, as [station, side]
  const rims = new Map();
  function rimAt(n, side) {
    const key = tileKey(n, side);
    if (!rims.has(key)) {
      const [x, z] = rift.stations[n].rims[side];
      let carved = 0;
      for (let i = -3; i <= 3; i++) {
        const near = rift.stations[n + i]?.rims[side];
        if (near && tileAt(...near.map(Math.round)) && wetAt(...near) > 0) carved = Math.max(carved, 1 - Math.max(0, Math.abs(i) - 1) / 3);
      }
      rims.set(key, { x, z, y: groundAt(x, z), carved });
    }
    return rims.get(key);
  }
  function putRift() {
    const { rock } = paletteOf(nature);
    for (let n = 0; n < rift.stations.length - 1; n++) {
      for (const side of [-1, 1]) {
        const [a, b] = [n, n + 1].map((i) => rift.stations[i].rims[side]);
        const home = [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
        const tile = tileAt(...home);
        if (!tile) continue;
        cliffs.set(tileKey(...home), [...(cliffs.get(tileKey(...home)) ?? []), [n, side]]);
        const luck = (i) => randomAt(rift.plan.luck, n, i * 2 + side, 453);
        const [ix, iz] = inwards(rift, side);
        const wet = wetAt(...a) > -0.2;
        // Loose rocks along the edge, and more of them once nobody comes here.
        if (luck(0) < (tile.stage === 'ruins' ? 0.6 : 0.3) && !wet && !tile.bridge) {
          const back = 0.16 + luck(1) * 0.25;
          put('rubble', a[0] - ix * back, a[1] - iz * back, { home, small: true, scale: 0.45 + luck(2) * 0.6, colour: pick(rock, luck(3)), edge: true });
        }
        if (side === 1 || rift.stations[n].width < 1.4 || wet) continue;
        // Ferns and grass on the ledges of the wall that we see.
        const wall = wallAt(rift, n, side, rimAt(n, side).y, rimAt(n, side).carved);
        for (let k = 0; k < 3; k++) {
          const [lx, ly, lz] = wall[k][1];
          const [ux, , uz] = wall[k + 1][0];
          if (Math.hypot(ux - lx, uz - lz) < 0.09 || luck(4 + k) > 0.6) continue;
          put(luck(8 + k) < 0.5 && tile.stage !== 'ruins' ? 'fern' : 'tuft', (lx + ux) / 2, (lz + uz) / 2, { home, small: true, y: ly, scale: 0.55 + luck(12 + k) * 0.45, colour: 0x8fae62, edge: true });
        }
      }
    }
  }

  function putHill(thing) {
    for (const [x, z] of thing.spots) {
      const [px, pz] = besideRoad(x, z, within(x, z, 85, 0.5));
      const roll = random(x, z, 87);
      if (roll < (isOwn(thing) ? 0.12 : 0.35)) put('rock', px, pz, { scale: 0.7 + random(x, z, 88) * 0.9 });
      else if (isOwn(thing)) {
        if (roll < 0.5) put(treeOr(thing, pick(woodsOf(thing), random(x, z, 89))), px, pz, { scale: 0.75 + random(x, z, 88) * 0.4, colour: tintOf(thing) });
      } else if (roll < 0.75 && heightAt(px, pz) < 0.6) put(thing.stage === 'ruins' ? 'pine-dead' : 'pine', px, pz, { scale: 0.7 + random(x, z, 88) * 0.4 });
    }
  }

  // Trees at the foot, bare slopes above with a crag here and there, and sometimes an old mine.
  function putMountain(thing) {
    const ruined = thing.stage === 'ruins';
    const { rock } = paletteOf(nature);
    const conifer = ['spruce', 'larch'].includes(woodsOf(thing)[0]) ? woodsOf(thing)[0] : 'pine';
    // The mine faces land that was there before, so that it always stays in the open.
    const open = ([x, z]) => SIDES.find(([dx, dz]) => {
      const beside = tileAt(x + dx, z + dz);
      return beside && beside.patch < tileAt(x, z).patch && beside.kind !== 'mountain' && !isWater(beside);
    });
    const mine = thing.size >= 1.3 && random(...thing.spots[0], 330) < 0.45 ? thing.spots.find(open) : null;
    for (const [x, z] of thing.spots) {
      if (mine && mine[0] === x && mine[1] === z && !tileAt(x, z).road) {
        const [dx, dz] = open(mine);
        put('mine', x + dx * 0.12, z + dz * 0.12, { turn: Math.atan2(dx, dz), y: groundAt(x + dx * 0.4, z + dz * 0.4), home: [x, z] });
        continue;
      }
      const [px, pz] = besideRoad(x, z, within(x, z, 331, 0.5));
      const height = heightAt(px, pz);
      const roll = random(x, z, 333);
      if (height < 1.7 && roll < 0.8 - height * 0.25) {
        const count = 1 + Math.floor(random(x, z, 334) * 2.4);
        for (let i = 0; i < count; i++) {
          put(treeOr(thing, conifer), ...besideRoad(x, z, within(x, z, 335 + i * 2, 0.8)), { home: [x, z], scale: 0.6 + random(x, z, 341 + i) * 0.5, colour: tintOf(thing) });
        }
      } else if (roll > (ruined ? 0.82 : 0.93)) {
        put(ruined ? 'crag-dead' : 'crag', px, pz, { scale: 0.7 + random(x, z, 344) * 0.8, colour: pick(rock, random(x, z, 345)) });
      } else if (roll > (ruined ? 0.5 : 0.86)) {
        put('rubble', px, pz, { scale: 0.7 + random(x, z, 344) * 0.7, colour: pick(rock, random(x, z, 345)), small: true });
      }
    }
  }

  // Giant woods: one enormous tree on almost every tile, above a dark floor full of life.
  function putOldwood(thing) {
    const ruined = thing.stage === 'ruins';
    thing.spots.forEach(([x, z], i) => {
      const { road } = tileAt(x, z);
      if (!road && (i < 3 || random(x, z, 350) < 0.86)) {
        const kind = random(x, z, 351) < 0.6 ? 'redwood' : 'sequoia';
        put(ruined ? `${kind}-dead` : kind, ...within(x, z, 352, 0.42), { home: [x, z], scale: 0.78 + random(x, z, 354) * 0.5 });
      }
      if (road) return;
      const small = { home: [x, z], small: true };
      if (!ruined) for (let n = 0; n < 3; n++) put('fern', ...within(x, z, 363 + n * 2, 0.95), { ...small, scale: 0.7 + random(x, z, 369 + n) * 0.7 });
      const roll = random(x, z, 372);
      if (roll < 0.2 && !isNeglected(thing.stage)) put('toadstool', ...within(x, z, 373, 0.8), { ...small, scale: 0.9 + random(x, z, 375) * 0.6 });
      else if (roll < (ruined ? 0.7 : 0.34)) put('log', ...within(x, z, 373, 0.6), { ...small, scale: 1 + random(x, z, 375) * 0.7 });
    });
  }

  // Wet meadow: tall grass, reeds, white cotton grass and willows.
  function putMarsh(thing) {
    const ruined = thing.stage === 'ruins';
    for (const [x, z] of thing.spots) {
      if (tileAt(x, z).road) continue;
      for (let i = 0; i < 7; i++) {
        const [px, pz] = [x + ((i % 3) - 1) * 0.33 + (random(x, z, 380 + i) - 0.5) * 0.32, z + (Math.floor(i / 3) - 1) * 0.33 + (random(x, z, 387 + i) - 0.5) * 0.32];
        const luck = random(x, z, 394 + i);
        const options = { home: [x, z], small: true };
        if (luck < 0.38) put('tussock', px, pz, { ...options, scale: 0.8 + luck });
        else if (luck < 0.62) put('reeds', px, pz, { ...options, scale: 0.7 + (luck - 0.38) * 1.8 });
        else if (luck < 0.85 && !ruined) put('cottongrass', px, pz, { ...options, scale: 0.8 + (luck - 0.62) * 1.6 });
      }
      if (random(x, z, 402) < 0.3) put(treeOr(thing, 'willow'), ...within(x, z, 403, 0.4), { home: [x, z], scale: 0.95 + random(x, z, 405) * 0.5, colour: tintOf(thing) });
    }
  }

  // Open land full of the flowers this land is known for.
  function putMeadow(thing) {
    if (isNeglected(thing.stage)) return;
    const { model, colour } = BLOOMS[nature.bloom];
    for (const [x, z] of thing.spots) {
      if (tileAt(x, z).road) continue;
      for (let i = 0; i < 9; i++) {
        // Loose rows of three by three, each flower on a place of its own.
        const place = [x + ((i % 3) - 1) * 0.32 + (random(x, z, 400 + i) - 0.5) * 0.3, z + (Math.floor(i / 3) - 1) * 0.32 + (random(x, z, 410 + i) - 0.5) * 0.3];
        put(model, ...place, { home: [x, z], small: true, colour, scale: 0.8 + random(x, z, 420 + i) * 0.7 });
      }
    }
    const [x, z] = thing.spots[0];
    if (thing.size < 0.7 || random(x, z, 430) > 0.55 || tileAt(x, z).road) return;
    for (let i = 0; i < 3; i++) put('hive', x - 0.32 + i * 0.32, z - 0.1 + random(x, z, 431 + i) * 0.15, { home: [x, z], small: true, turn: 0.6 + (random(x, z, 434 + i) - 0.5) * 0.4 });
  }

  // A farm by itself. Its fields are drawn like all others.
  function putFarm(thing) {
    const [x, z] = thing.spots[0];
    const ruined = thing.stage === 'ruins';
    const { model, ...look } = chooseBuilding(seed, { level: 0, middle: [x, z] }, { x, z, number: 0, large: thing.size >= 1.5, style });
    const turn = Math.PI / 4 + (random(x, z, 440) - 0.5) * 1.4;
    put(ruined ? ruinOf(model, random(x, z, 101)) : model, x + 0.06, z + 0.06, { turn, ...look, home: [x, z] });
    put(ruined ? 'silo-ruin' : 'silo', x - 0.36, z - 0.36, { home: [x, z], scale: 0.9 + random(x, z, 441) * 0.3 });
  }

  const built = new Map(); // settlement id -> buildings so far
  function putSettlement(thing) {
    const { id, campfire, middle: [cx, cz] } = thing.village;
    const town = townOf.get(id);
    const ruined = thing.stage === 'ruins';
    const neglected = isNeglected(thing.stage);
    thing.spots.forEach(([x, z], i) => {
      if (campfire && i === 0) {
        // A hamlet that has joined a town keeps its village green until it is larger itself.
        const { buildings } = town.members.find((member) => member.id === id);
        putCentre(buildings >= 15 ? town.level : Math.min(town.level, VILLAGE), x, z, thing.stage, town.camp);
        return;
      }
      const number = built.get(id) ?? 0;
      built.set(id, number + 1);
      let turn = Math.atan2(cx - x, cz - z); // facing the centre
      if (town.camp) {
        const { model, ...look } = chooseBuilding(seed, town, { x, z, tent: true, style });
        put(ruined ? 'tent-fallen' : model, x, z, { turn, ...look });
        return;
      }
      // Streets in a town are straight, so its buildings line up.
      if (town.level >= TOWN) turn = Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);
      else turn += (random(x, z, 100) - 0.5) * 0.5;
      const { model, ...look } = chooseBuilding(seed, town, {
        x, z, number, main: id === town.members[0].id, large: thing.size >= 1.5 && i === 0, style,
      });
      const cottage = /^(house|tall)-/.test(model);
      put(ruined ? ruinOf(model, random(x, z, 101)) : model, x, z, { turn, ...look });
      if (!neglected) putAround(town, x, z, turn, cottage);
      if (town.level < TOWN) putPath(x, z, cx, cz);
    });
  }

  // The heart of a place. The campfire is for a camp: once there are houses it gives way
  // to a well, then to a village tree with a bench, and in a town to a fountain and a market.
  function putCentre(level, x, z, stage, camp) {
    const neglected = isNeglected(stage);
    if (camp) {
      put(neglected ? 'campfire-out' : 'campfire', x, z);
      return;
    }
    if (level < TOWN) {
      if (level < VILLAGE) put('well', x, z, { turn: 0.5, scale: 1.25 });
      else {
        put(stage === 'ruins' ? 'green-dead' : 'green', x, z);
        put('well', x + 0.42, z - 0.42, { turn: 0.5, home: [x, z] });
      }
      if (!neglected) put('lamp', x - 0.36, z + 0.36, { home: [x, z], small: true });
      return;
    }
    put('fountain', x, z, { turn: 0 });
    if (neglected) return;
    SIDES.forEach(([dx, dz], i) => {
      if (tileAt(x + dx, z + dz)?.kind !== 'grass') return;
      put('stall', x + dx * 0.95, z + dz * 0.95, { turn: Math.atan2(-dx, -dz), home: [x, z] });
      put('lamp', x + dx * 0.5 + dz * 0.42, z + dz * 0.5 + dx * 0.42, { turn: i, home: [x, z], small: true });
    });
  }

  // Gardens, street lamps and jetties beside a building.
  function putAround(town, x, z, turn, cottage) {
    // Right and forward, seen from the front door.
    const at = (right, forward) => [
      x + Math.cos(turn) * right + Math.sin(turn) * forward, z - Math.sin(turn) * right + Math.cos(turn) * forward];
    const options = { turn, home: [x, z], small: true };
    if (tileAt(x, z).paved) {
      if (random(x, z, 130) < 0.45) put('lamp', ...at(0.44, 0.45), options);
    } else if (cottage && random(x, z, 131) < 0.75) {
      put(pick(['garden', 'garden', 'woodpile', 'laundry'], random(x, z, 135)), ...at(0.2, -0.38), options);
    }
    if (town.level < VILLAGE || random(x, z, 132) > 0.45) return;
    const shore = SIDES.find(([dx, dz]) => isWater(tileAt(x + dx, z + dz)) && !tileAt(x + dx, z + dz).bridge);
    const away = shore && shoreBetween(x, z, ...shore) - 0.12;
    if (shore) put('jetty', x + shore[0] * away, z + shore[1] * away, { turn: Math.atan2(...shore), y: 0, home: [x, z] });
  }

  // Stepping stones from the door to the centre.
  function putPath(x, z, cx, cz) {
    const length = Math.hypot(cx - x, cz - z);
    if (length > 5) return;
    for (let step = 0.55; step < length - 0.5; step += 0.27) {
      const sway = (random(x, Math.round(step * 100), 92) - 0.5) * 0.12;
      const sx = x + ((cx - x) * step - (cz - z) * sway) / length;
      const sz = z + ((cz - z) * step + (cx - x) * sway) / length;
      const under = tileAt(Math.round(sx), Math.round(sz));
      const isClear = offRoad([sx, sz], 0.28)[0] === sx; // the road is there already
      if (under && isClear && !under.road && !under.strange && (under.kind === 'grass' || under.owner === undefined)) put('step', sx, sz, { small: true, home: [x, z] });
    }
  }

  // Crops in rows that follow the shape of the field, with animals, fences and barns.
  function putFields({ kind, fields = [], stage }) {
    if (!fields.length) return;
    const neglected = isNeglected(stage);
    const dead = stage === 'ruins';
    const inside = new Set(fields.map((tile) => tileKey(...tile)));
    const across = random(...fields[0], 141) < 0.5;
    // A place in a tile: u and v go from 0 to 1 between its real corners.
    const placeIn = (x, z, u, v) => {
      const [a, b, c, d] = cornersOf(x, z);
      return [0, 2].map((i) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v);
    };
    const barn = fields.length >= 5 && random(...fields[0], 142) < (kind === 'farm' ? 0.85 : 0.4) && tileAt(...fields[0]).crop !== 'park';

    fields.forEach(([x, z], n) => {
      const { crop } = tileAt(x, z);
      const add = (model, u, v, options = {}) => {
        const [px, pz] = placeIn(x, z, u, v);
        // Known by its place in the tile, because the corners move when the land grows on.
        put(model, px, pz, { home: [x, z], y: groundAt(px, pz), small: true, key: `${model}:${x},${z}:${u.toFixed(3)},${v.toFixed(3)}`, ...options });
      };
      const pen = fields.filter((tile, i) => tileAt(...tile).crop === 'pasture' && !(barn && i === 0));
      if (barn && n === 0) {
        put(dead ? 'barn-ruin' : 'barn', x, z, {
          turn: across ? 0 : Math.PI / 2, colour: pick(COLOURS.barn, random(x, z, 143)), stretch: [1, 0.95 + random(x, z, 144) * 0.2, 1],
        });
        return;
      }
      if (crop === 'park') {
        add(dead ? 'round-dead' : 'round', 0.3 + random(x, z, 145) * 0.4, 0.3 + random(x, z, 146) * 0.4, { scale: 0.6 + random(x, z, 147) * 0.3 });
        return;
      }
      const { model, rows = 0, plants, colour, stripes } = CROPS[crop];
      // Rows of one colour run on through the whole field, two and two.
      const stripe = (row) => stripes[(((Math.floor(((across ? z : x) * rows + row) / 2) % 3) + 3) % 3 + Math.floor(random(...fields[0], 157) * 5)) % stripes.length];
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < plants; i++) {
          const luck = random(x * 8 + row, z * 8 + i, 148);
          // Neglected fields thin out, and in the end only weeds are left.
          if (model !== 'apple' && (dead || (neglected && luck < 0.55))) continue;
          const [along, over] = [(i + 0.5) / plants + (model === 'vine' ? 0 : (luck - 0.5) * 0.08), (row + 0.5) / rows];
          const name = model === 'apple' && dead ? 'round-dead' : model;
          add(name, ...(across ? [along, over] : [over, along]), {
            colour: stripes ? stripe(row) : colour,
            scale: model === 'vine' ? 1 : (0.85 + luck * 0.35) * ({ apple: 1.55, sunflower: 0.8 }[name] ?? 1),
            ...(name === 'sunflower' && { turn: Math.PI / 4 + (luck - 0.5) * 0.5 }),
            ...(name === 'vine' && { turn: across ? 0 : Math.PI / 2 }),
          });
        }
      }
      if (neglected) return;
      if (crop === 'hay' && random(x, z, 149) < 0.65) add('bale', 0.3 + random(x, z, 150) * 0.4, 0.3 + random(x, z, 151) * 0.4);
      if (crop === 'pasture' && random(x, z, 149) < 0.6) {
        const kind = random(...fields[0], 152) < 0.5 ? 'cow' : 'sheep';
        put(kind, x - 0.2 + random(x, z, 150) * 0.4, z - 0.2 + random(x, z, 151) * 0.4, { small: true, scale: 0.9 + random(x, z, 153) * 0.25, pen });
      }
      if ((crop === 'wheat' || crop === 'rye') && n === 4 && random(x, z, 149) < 0.5) add('scarecrow', 0.5, 0.5);
    });

    // Fences go around animals and apple trees. In ruins most of them have fallen.
    if (!['pasture', 'orchard'].includes(tileAt(...fields[0]).crop)) return;
    for (const [x, z] of fields) {
      const corners = cornersOf(x, z);
      SIDES.forEach(([dx, dz], i) => {
        if (inside.has(tileKey(x + dx, z + dz)) || (dead && random(x, z, 154 + i) < 0.6)) return;
        // Just inside the field, so that two sides meet in one post: in a corner that points outwards,
        // in one that points inwards, and where the fence simply goes on.
        const [a, b] = [corners[i], corners[(i + 1) % 4]].map(([px, , pz], end) => {
          const [ex, ez] = SIDES[(i + (end ? 1 : 3)) % 4];
          const on = !inside.has(tileKey(x + ex, z + ez)) ? -1 : inside.has(tileKey(x + ex + dx, z + ez + dz)) ? 1 : 0;
          return [px + (ex * on - dx) * 0.05, pz + (ez * on - dz) * 0.05];
        });
        // From post to post it follows the ground.
        const posts = [0, 1, 2, 3].map((n) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * n / 3));
        const heights = posts.map((post) => Math.max(groundAt(...post), LAND.waterLevel - 0.04));
        for (let n = 0; n < 3; n++) {
          const [[ax, az], [bx, bz]] = [posts[n], posts[n + 1]];
          const long = Math.hypot(bx - ax, bz - az);
          put('fence', (ax + bx) / 2, (az + bz) / 2, {
            home: [x, z], small: true, key: `fence:${x},${z}:${i},${n}`, y: (heights[n] + heights[n + 1]) / 2, rise: (heights[n + 1] - heights[n]) / long,
            turn: Math.atan2(-(bz - az), bx - ax), stretch: [long, 1, 1],
          });
        }
      });
    }
  }

  const fallen = []; // where islands have come down, and how large they are
  // Something strange. It shares the fate of the land it belongs to.
  const strangeThings = {
    // An island floats lower as the land under it is neglected.
    island([x, z], stage, name) {
      const scale = 0.7 + random(x, z, 292) * 0.85; // from small to very large
      const turn = Math.PI / 4 + (random(x, z, 293) - 0.5) * 1.2; // its front towards us
      if (stage === 'ruins') {
        // It has fallen. It rests on the ground under it, or on the mud of a dry lake.
        const under = ([mx, mz], reach) => [[mx, mz], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [mx + Math.cos(i * 0.785) * reach * scale, mz + Math.sin(i * 0.785) * reach * scale])]
          .filter(([px, pz]) => tileAt(Math.round(px), Math.round(pz)));
        // Near the edge it comes down a little further in, so that nothing hangs in the air.
        let [at, best] = [null, -Infinity];
        for (let dx = -4; dx <= 4; dx++) {
          for (let dz = -4; dz <= 4; dz++) {
            const place = [x + 0.13 + dx, z + 0.13 + dz];
            const score = tileAt(x + dx, z + dz) ? under(place, 1.5).length * 10 - Math.hypot(dx, dz) : -Infinity;
            if (score > best) [at, best] = [place, score];
          }
        }
        const spots = under(at, 0.8);
        const heights = spots.map(([px, pz]) => (isWater(tileAt(Math.round(px), Math.round(pz))) ? LAND.waterLevel : groundAt(px, pz)));
        put(name, ...at, { y: heights.reduce((sum, y) => sum + y, 0) / heights.length, scale, turn, home: [x, z] });
        fallen.push([...at, scale]);
        return;
      }
      // Mountains that have grown under it lift it higher.
      const height = ANOMALIES.islandHeight[stage] + random(x, z, 291) * 0.8 + Math.max(0, tileAt(x, z).kind === 'mountain' ? heightAt(x, z) : 0);
      put(name, x + 0.13, z + 0.13, {
        y: height, floats: height, scale, turn,
        // A beacon also lights up the land below it.
        ...(name.includes(':lighthouse:') && { shine: islandGlow(Number(name.split(':')[2])), shineY: groundAt(x, z) }),
      });
    },
    stones([x, z], stage, name, number) {
      put(name, x, z, { y: groundAt(x, z), shine: runeColour(number) });
    },
  };
  function putAnomaly({ kind, look, at }) {
    const { stage } = tileAt(...at);
    const number = Math.floor(random(...at, 290) * 100000);
    strangeThings[kind](at, stage, `${kind}${stage === 'ruins' ? '-dead' : kind === 'stones' && stage === 'weeds' ? '-worn' : ''}:${look}:${number}`, number);
  }

  const putters = { trees: putTrees, water: putWater, hill: putHill, settlement: putSettlement, mountain: putMountain, oldwood: putOldwood, marsh: putMarsh, meadow: putMeadow, farm: putFarm };
  for (const [owner, thing] of things.entries()) {
    grownOn = thing.date;
    putters[thing.kind](thing);
    putRiver(thing.tiles.map((tile) => tileAt(...tile)).filter((tile) => tile.kind === 'river' && tile.patch === owner));
    if (sea.exists) putCoast(thing.tiles.map((tile) => tileAt(...tile)).filter((tile) => tile.patch === owner));
    putBridges(thing);
    if (thing.harbour) putHarbour(thing.harbour);
    if (thing.lighthouse) putLighthouse(thing.lighthouse);
    putFields(thing);
    if (thing.anomaly) putAnomaly(thing.anomaly);
  }
  grownOn = null;
  if (rift.exists) putRift();
  putRiver(cleared.map((tile) => tileAt(...tile)).filter((tile) => tile.kind === 'river' && tile.patch === 0));

  if (sea.exists) putCoast(cleared.map((tile) => tileAt(...tile)).filter((tile) => tile.patch === 0));

  // Weeds and cracks. They keep their places, and more come as things get worse.
  for (const { x, z, kind, stage } of tiles.values()) {
    if (!isNeglected(stage) || kind === 'water' || kind === 'river' || kind === 'rift' || kind === 'sea' || kind === 'beach') continue;
    const ruined = stage === 'ruins';
    const weeds = Math.floor(random(x, z, 110) * (ruined ? 3 : 2) + (kind === 'settlement' || kind === 'meadow' || kind === 'farm' ? 2 : 0.3));
    for (let i = 0; i < weeds; i++) {
      const angle = (i * 0.38 + random(x, z, 111)) * Math.PI * 2;
      const away = kind === 'settlement' ? 0.4 : 0.15 + random(x, z, 112 + i) * 0.25;
      put('weed', x + Math.cos(angle) * away, z + Math.sin(angle) * away, {
        scale: 0.8 + random(x, z, 116 + i) * 0.7, small: true, home: [x, z],
      });
    }
    if (kind !== 'hill' && kind !== 'mountain' && random(x, z, 120) < (ruined ? 0.6 : 0.35)) {
      const [px, pz] = within(x, z, 121, 0.3);
      if (!isWet(px, pz)) put('crack', px, pz, { y: heightAt(px, pz) + 0.05, scale: 0.8 + random(x, z, 123) * 0.5, small: true, home: [x, z] });
    }
  }

  // Lamps where a road comes to a town, and a signpost where roads meet.
  for (const tile of roads) {
    const { x, z, stage, paved } = tile;
    if (paved || tile.bridge) continue;
    const near = [-2, -1, 0, 1, 2].some((dx) => [-2, -1, 0, 1, 2].some((dz) => tileAt(x + dx, z + dz)?.kind === 'settlement'));
    const [px, pz] = besideRoad(x, z, within(x, z, 222, 1));
    if (roadSides(tile).length > 2) put('signpost', px, pz, { small: true, home: [x, z] });
    else if (near && !isNeglected(stage) && random(x, z, 224) < 0.35) put('lamp', px, pz, { small: true, home: [x, z] });
  }

  // Trees and lamps on the squares of a town.
  for (const { x, z, kind, stage, paved, road } of tiles.values()) {
    if (!paved || road || kind !== 'grass' || things.some(({ village }) => village?.campfire && Math.hypot(village.middle[0] - x, village.middle[1] - z) < 1.1)) continue;
    const roll = random(x, z, 133);
    if (roll < 0.55) put(stage === 'ruins' ? 'round-dead' : 'round', ...within(x, z, 134, 0.3), { scale: 0.6, small: true });
    else if (roll < 0.85 && !isNeglected(stage)) put('lamp', ...within(x, z, 134, 0.5), { small: true });
  }

  const tufts = { old: COLOURS.tuft, own: paletteOf(nature).tuft };
  for (const { x, z, kind, stage, paved, road, own } of tiles.values()) {
    if (paved || !['grass', 'trees', 'meadow', 'marsh', 'oldwood'].includes(kind)) continue;
    const count = Math.floor(LAND.tuftsPerTile * random(x, z, 11) * 2);
    for (let i = 0; i < count; i++) {
      const place = besideRoad(x, z, [x + (random(x, z, 20 + i * 5) - 0.5) * 0.6, z + (random(x, z, 21 + i * 5) - 0.5) * 0.6]);
      put('tuft', ...place, {
        scale: 0.7 + random(x, z, 23 + i * 5) * 0.8,
        colour: pick(own > 0.5 ? tufts.own : tufts.old, random(x, z, 24 + i * 5)),
        small: true,
      });
    }
    if (kind === 'grass' && !road && !isNeglected(stage) && random(x, z, 226) < 0.3) {
      const colour = pick(COLOURS.flower, random(x, z, 227));
      for (let i = 0; i < 3; i++) put('flower-spring', ...within(x, z, 228 + i * 2, 0.75), { colour, small: true });
    }
    // Summer meadows: poppies in some places, tall sunflowers in a few.
    const meadow = kind === 'grass' && !road && !isNeglected(stage) ? random(x, z, 236) : 1;
    if (meadow < 0.26) {
      const [model, count] = meadow < 0.06 ? ['sunflower', 5] : ['poppy', 7];
      const colour = model === 'poppy' ? pick(own ? SUMMER_FLOWERS[nature.summer] : COLOURS.poppy, random(x, z, 237)) : 0xffffff;
      for (let i = 0; i < count; i++) put(model, ...within(x, z, 238 + i * 2, 0.85), { colour, small: true, scale: (0.8 + random(x, z, 253 + i) * 0.45) * (model === 'sunflower' ? 0.72 : 1),
        ...(model === 'sunflower' ? { turn: Math.PI / 4 + (random(x, z, 260 + i) - 0.5) * 0.7 } : {}) });
    }
    if (kind === 'grass' && !road && !isNeglected(stage) && random(x, z, 95) < 0.16) {
      const colour = pick(COLOURS.flower, random(x, z, 96));
      for (let i = 0; i < 4; i++) put('flower', ...within(x, z, 97 + i * 2, 0.7), { colour, small: true });
    }
  }

  // Whatever stood where an island came down is crushed, until the island rises again.
  const crushed = ({ x, z, model }) => !model.includes(':') && fallen.some(([fx, fz, scale]) => Math.hypot(x - fx, z - fz) < 0.95 * scale);
  // Nothing hangs over the edge of the rift either.
  const hangs = ({ x, z, model, edge }) => !edge && !model.includes(':') && !model.startsWith('bridge-') && rift.inside(x, z) > -0.1;
  const standing = fallen.length || rift.exists ? props.filter((prop) => !crushed(prop) && !hangs(prop)) : props;

  let radius = 0;
  for (const { x, z } of tiles.values()) radius = Math.max(radius, Math.hypot(x, z));
  const dates = new Set(things.map((thing) => thing.date));
  return { seed, dates, palettes: { old: paletteOf(null), own: paletteOf(nature) }, roofs: style?.roofs ?? COLOURS.roof, tiles, tileAt, cornersOf, corner, heightAt, groundAt, shoreOf, wetAt, river, rift, sea, coast, liftOf, riseAt, isBelow, skerryAt, crags, isCrag: (n) => walled.has(n), brinkAt, cliffs, rimAt, edgeNear, edgePiece, sloped, waterLevel: LAND.waterLevel, harbours, lighthouse, solids, roads, roadLines, props: standing, radius: radius + 1 };
}
