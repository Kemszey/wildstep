// Checks the rules. Open tests.html to run these. They never touch any save.
import {
  addAnomaly, addDays, advanceTo, clearedToday, enterSteps, isLost, isLocked, isUnusuallyHigh, landToday, newSave, parseSteps, usualSteps,
} from './rules.js';
import { createStore } from './save.js';
import { realDay } from './clock.js';
import { findLakes, createWorld, tileKey } from './world.js';
import { chancesIn, natureOf } from './nature.js';
import { createLandscape } from './landscape.js';
import { daylight, sunAt } from './sun.js';
import { ANOMALIES, BLOOMS, COLOURS, CROP_NAMES, GROWTH, HOUSES, NATURE, PALETTES, SEASONS, STAGE_LOOK, SUMMER_FLOWERS, WOODS } from './settings.js';
import { createMaterials } from './materials.js';
import { planFade } from './fading.js';
import { CITY, findTowns, SHAPES } from './towns.js';
import { countNetworks, takenTiles } from './country.js';
import { anomaliesOn } from './anomalies.js';
import { createHerd } from './animals.js';
import { auroraAt, weatherAt } from './forecast.js';
import { homeLife } from './habits.js';
import { NAMES, seasonName, sharesOf, yearAt } from './seasons.js';
import { modelShape } from './models.js';
import { BRIDGE_STYLES } from './bridges.js';
import { planRiver, riverOf } from './rivers.js';
import { courseOf, riftOf } from './rift.js';
import { deepAt, hiddenBy, wallAt } from './cliffs.js';
import { GORGE_STYLES } from './gorgebridges.js';
import { placeFireflies } from './fireflies.js';
import { WALKERS, liveOneDay } from './walkers.js';

const START = '2027-01-01';
const day = (n) => addDays(START, n); // day(0) is the first day

const tests = [];
const test = (name, run) => tests.push({ name, run });
function same(actual, expected, what = 'value') {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: expected ${e}, got ${a}`);
}
function fails(run, what) {
  try { run(); } catch { return; }
  throw new Error(`${what} should have been refused`);
}

// Walks the listed steps, one day after another. null is a day without an entry.
function walk(steps, save = newSave(42), from = 0) {
  return steps.reduce((s, n, i) => (n === null ? s : enterSteps(s, day(from + i), n)), save);
}
// The tiles of water between the two banks that a bridge joins.
const tilesUnder = ([ax, az, bx, bz]) => {
  const [dx, dz] = [Math.sign(bx - ax), Math.sign(bz - az)];
  const list = [];
  for (let [x, z] = [ax + dx, az + dz]; x !== bx || z !== bz; x += dx, z += dz) list.push([x, z]);
  return list;
};
const stages = (save, n) => landToday(save, day(n)).map((t) => t.stage);
const growthOn = (save, n) => save.entries.find((e) => e.date === day(n)).growth;

test('The first entry always grows something, even a tiny one', () => {
  const save = walk([5]);
  same([growthOn(save, 0).kind, growthOn(save, 0).size, growthOn(save, 0).spots[0]], ['settlement', 1, [0, 0]]);
  same(landToday(save, day(0)).length, 1);
});

test('Usual is the average of the entries before today', () => {
  same(usualSteps(walk([4000, 6000, 9999]), day(2)), 5000);
});

test('Usual looks at the last 14 entries only', () => {
  same(usualSteps(walk([10000, ...Array(14).fill(5000)]), day(15)), 5000);
});

test('Usual is never below 2,000', () => {
  same(usualSteps(walk([700, 700, 700]), day(3)), 2000);
});

test('Under 30% of usual: saved, but no growth and not in the average', () => {
  const save = walk([10000, 2999]);
  same(save.entries[1].steps, 2999);
  same(growthOn(save, 1), null);
  same(usualSteps(save, day(2)), 10000);
  same(landToday(save, day(2)).length, 1);
});

test('Exactly 30% of usual counts', () => {
  same(growthOn(walk([10000, 3000]), 1).size, 0.3);
});

test('A small entry does not stop decay', () => {
  same(stages(walk([10000, 100]), 2), ['dim']);
});

test('Unusually high numbers are noticed', () => {
  const save = walk([5000, 5000, 5000]);
  same(isUnusuallyHigh(save, day(3), 15000), false, '3 times usual');
  same(isUnusuallyHigh(save, day(3), 15001), true, 'above 3 times usual');
  same(isUnusuallyHigh(newSave(1), day(0), 12000), false, 'ordinary first entry');
  same(isUnusuallyHigh(newSave(1), day(0), 40001), true, 'above 40,000');
});

test('Changing today changes the size, never the kind', () => {
  for (let n = 1; n < 40; n++) {
    const before = walk([5000]);
    const small = enterSteps(before, day(n), 2000);
    const big = enterSteps(small, day(n), 10000);
    same(growthOn(big, n).kind, growthOn(small, n).kind, 'kind');
    same([growthOn(small, n).size, growthOn(big, n).size], [0.4, 2], 'size');
    same(big.entries.length, 2, 'entries');
    const downAndUp = enterSteps(enterSteps(big, day(n), 0), day(n), 10000);
    same(downAndUp, big, 'after going to 0 and back');
  }
});

test('Yesterday is locked once a new day has been entered', () => {
  const save = walk([5000, 5000]);
  same(isLocked(save, day(0)), true);
  same(isLocked(save, day(1)), false);
  fails(() => enterSteps(save, day(0), 9000), 'Changing yesterday');
});

test('Today is not missed until it is over', () => {
  same(stages(walk([5000]), 1), ['healthy'], 'the next day');
  same(stages(walk([5000]), 2), ['dim'], 'after one missed day');
});

test('Decay: dim after 1 day, weeds after 7, ruins after 14, and ruins stay', () => {
  const save = walk([5000]);
  const after = (missed) => stages(save, missed + 1);
  same([0, 1, 6, 7, 13, 14, 28, 400].map((n) => after(n)[0]),
    ['healthy', 'dim', 'dim', 'weeds', 'weeds', 'ruins', 'ruins', 'ruins']);
});

test('The newest growth decays first', () => {
  const save = walk([5000, 5000, 5000]);
  same(stages(save, 4), ['healthy', 'healthy', 'dim'], '1 missed day');
  same(stages(save, 10), ['dim', 'dim', 'weeds'], '7 missed days');
  same(stages(save, 23), ['ruins', 'ruins', 'ruins'], '20 missed days');
});

test('Each walking day repairs one stage, and new growth is healthy', () => {
  let save = walk([5000]);
  const seen = [];
  for (let n = 15; n < 18; n++) {
    save = enterSteps(save, day(n), 5000);
    seen.push(stages(save, n));
  }
  same(seen, [['weeds', 'healthy'], ['dim', 'healthy', 'healthy'], Array(4).fill('healthy')]);
});

test('Repair is exactly one stage for old and new growth, however long the gap', () => {
  const order = ['healthy', 'dim', 'weeds', 'ruins'];
  for (const size of [1, 2, 5, 40]) {
    for (let gap = 0; gap < 28; gap++) {
      const save = walk(Array(size).fill(5000));
      const n = size + gap;
      const before = stages(save, n);
      const after = stages(enterSteps(save, day(n), 5000), n);
      same(after.slice(0, -1), before.map((s) => order[Math.max(0, order.indexOf(s) - 1)]), `${size} things, ${gap} days`);
      same(after.at(-1), 'healthy');
    }
  }
});

test('Lowering today below 30% takes back the repair and the growth', () => {
  const save = enterSteps(walk([5000]), day(8), 5000);
  same(landToday(save, day(8)).length, 2);
  same(stages(enterSteps(save, day(8), 10), 8), ['weeds']);
});

test('Within 28 days things can be repaired; after that a walk starts afresh', () => {
  const save = walk([5000, 5000]);
  same(isLost(save, day(29)), false, '27 missed days');
  same(landToday(enterSteps(save, day(29), 5000), day(29)).length, 3, 'repaired after 27');
  same(isLost(save, day(30)), true, '28 missed days');
  same(landToday(save, day(30)).length, 2, 'ruins still standing after 28');
  same(landToday(enterSteps(save, day(30), 5000), day(30)).length, 1, 'afresh after 28');
  same(isLost(enterSteps(save, day(30), 5000), day(30)), false, 'no longer lost once walked');
});

test('Starting afresh keeps every tile, clears the ruins and lights a campfire', () => {
  const old = walk(Array(40).fill(5000), newSave(8));
  const tilesOf = (save, n) => createLandscape(8, landToday(save, day(n)), clearedToday(save, day(n))).tiles;
  const before = tilesOf(old, 80);
  let save = enterSteps(old, day(80), 5000);
  const after = tilesOf(save, 80);
  same([...before.keys()].every((key) => after.has(key)), true, 'every tile kept');
  same([...after.values()].every((tile) => tile.stage === 'healthy'), true, 'no decay left');
  same(landToday(save, day(80)).map((t) => [t.kind, t.village.campfire, t.stage]), [['settlement', true, 'healthy']]);
  same(save.entries.length, 41, 'entries kept');

  // Taking the entry back brings the ruins back too.
  same(landToday(enterSteps(save, day(80), 0), day(80)).length, 40, 'ruins back');

  // The old land fills up again before it gets much bigger, and never shrinks.
  for (let n = 81; n < 100; n++) save = enterSteps(save, day(n), 5000);
  const regrown = tilesOf(save, 99);
  same([...before.keys()].every((key) => regrown.has(key)), true, 'still every tile');
  if (regrown.size > before.size * 1.15) throw new Error(`Grew from ${before.size} to ${regrown.size}`);

  // Losing it a second time keeps it all again.
  const twice = enterSteps(save, day(150), 5000);
  same([...regrown.keys()].every((key) => tilesOf(twice, 150).has(key)), true, 'kept twice');
});

test('On a small land everything fades nearly together', () => {
  const save = walk(Array(5).fill(5000));
  same(stages(save, 7), Array(5).fill('dim'), '2 missed days');
  same(stages(save, 13), Array(5).fill('weeds'), '8 missed days');
});

test('Looking at the land changes nothing in the save', () => {
  const save = walk([5000, 4000]);
  const before = JSON.stringify(save);
  landToday(save, day(100));
  advanceTo(save, day(100));
  same(JSON.stringify(save), before);
});

test('Opening the app every day or once gives the same land', () => {
  let daily = walk([5000, 5000]);
  for (let n = 2; n < 20; n++) daily = advanceTo(daily, day(n));
  same(landToday(daily, day(20)), landToday(walk([5000, 5000]), day(20)));
});

test('The same seed and steps give the same land; seeds differ', () => {
  const steps = Array.from({ length: 30 }, (_, i) => 4000 + i * 100);
  same(walk(steps), walk(steps));
  const kinds = (seed) => walk(steps, newSave(seed)).entries.map((e) => e.growth.kind).join();
  if (kinds(1) === kinds(2)) throw new Error('Two seeds gave the same land');
});

test('Every kind of growth turns up in a year', () => {
  const save = walk(Array(365).fill(5000));
  same([...new Set(save.entries.map((e) => e.growth.kind))].sort(), Object.keys(chancesIn(save.nature)).sort());
});

test('Days are counted correctly across summer time and leap years', () => {
  same(addDays('2027-03-27', 2), '2027-03-29');
  same(addDays('2027-10-30', 2), '2027-11-01');
  same(addDays('2028-02-28', 1), '2028-02-29');
  same(realDay(new Date(2027, 0, 5, 23, 59, 59)), '2027-01-05');
});

test('Typed numbers are read correctly', () => {
  same(['6200', ' 6 200 ', '6,200', '6.200', '6\u00a0200', '12,345'].map(parseSteps), [6200, 6200, 6200, 6200, 6200, 12345]);
  same(['', 'abc', '-5', '6.5', '6,20', '1e4', '12 34'].map(parseSteps), Array(7).fill(null));
});

// A pretend storage, so real progress is never touched.
function pretendStorage(items = {}) {
  return {
    items,
    getItem: (k) => items[k] ?? null,
    setItem: (k, v) => { items[k] = v; },
    removeItem: (k) => { delete items[k]; },
  };
}

test('Saving and reading back gives the same progress', () => {
  const storage = pretendStorage();
  const save = walk([5000, 100, 7000]);
  createStore('a', storage).write(save);
  same(createStore('a', storage).read(), save);
});

test('A new save keeps its seed', () => {
  const store = createStore('a', pretendStorage());
  same(store.read().seed, store.read().seed);
});

test('Test saves and real saves are separate', () => {
  const storage = pretendStorage();
  createStore('real', storage).write(walk([5000]));
  createStore('test', storage).read();
  createStore('test', storage).clear();
  same(createStore('real', storage).read().entries.length, 1);
});

test('A damaged or newer save is refused and left untouched', () => {
  for (const text of ['{oops', '{"version":6}', 'null']) {
    const storage = pretendStorage({ a: text });
    fails(() => createStore('a', storage).read(), text);
    same(storage.items.a, text);
  }
});

test('The starting land has no gaps, for 500 seeds', () => {
  for (let seed = 0; seed < 500; seed++) {
    const { tiles } = createWorld(seed * 7919);
    const reached = new Set([tileKey(0, 0)]);
    const queue = [[0, 0]];
    while (queue.length) {
      const [x, z] = queue.pop();
      for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        const key = tileKey(nx, nz);
        if (tiles.has(key) && !reached.has(key)) {
          reached.add(key);
          queue.push([nx, nz]);
        }
      }
    }
    same(reached.size, tiles.size, `seed ${seed * 7919}`);
  }
});

// Years of walking with ups and downs, for several seeds.
const years = [3, 77, 12345, 4000000000].map((seed) =>
  walk(Array.from({ length: 365 }, (_, i) => 3000 + ((i * 7919 + seed) % 9000)), newSave(seed)));

test('A year of growth is one piece, with no gaps or holes, for 4 seeds', () => {
  // The last one was lost and grown over again for half a year.
  let again = years[1];
  for (let n = 420; n < 600; n++) again = enterSteps(again, day(n), 3000 + ((n * 7919) % 9000));
  const lands = [...years.map((save) => [save, 364]), [again, 599]];
  for (const [save, n] of lands) {
    const { tiles, radius } = createLandscape(save.seed, landToday(save, day(n)), clearedToday(save, day(n)));
    const flood = (start, inside) => {
      const reached = new Set([tileKey(...start)]);
      const queue = [start];
      while (queue.length) {
        const [x, z] = queue.pop();
        for (const next of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
          if (reached.has(tileKey(...next)) || !inside(...next)) continue;
          reached.add(tileKey(...next));
          queue.push(next);
        }
      }
      return reached.size;
    };
    same(flood([0, 0], (x, z) => tiles.has(tileKey(x, z))), tiles.size, 'connected land');
    const edge = Math.ceil(radius) + 1;
    const outside = flood([edge, edge], (x, z) => Math.max(Math.abs(x), Math.abs(z)) <= edge && !tiles.has(tileKey(x, z)));
    same(outside + tiles.size, (edge * 2 + 1) ** 2, 'land plus outside');
  }
});

test('Nothing grows on top of something else', () => {
  for (const save of years) {
    const things = landToday(save, day(364));
    const spots = things.flatMap((t) => [...t.spots, ...(t.fields ?? [])].map((s) => tileKey(...s)));
    same(new Set(spots).size, spots.length);
    const roads = things.flatMap((t) => (t.road ?? []).map((s) => tileKey(...s)));
    same(new Set(roads).size, roads.length, 'roads');
    const inTheWay = new Set(things.flatMap((t) => [...(t.fields ?? []), ...(['water', 'settlement'].includes(t.kind) ? t.spots : [])]).map((s) => tileKey(...s)));
    const bridged = new Set(things.flatMap((t) => (t.bridges ?? []).flatMap(tilesUnder)).map((s) => tileKey(...s)));
    same(roads.filter((key) => inTheWay.has(key) && !bridged.has(key)), [], 'roads under water, houses or fields');
  }
});

test('Ponds stay few and grow into lakes', () => {
  for (const save of years) {
    const things = landToday(save, day(364));
    const early = findLakes(things.slice(0, 40)).length;
    const lakes = findLakes(things).map((lake) => lake.length).sort((a, b) => b - a);
    if (early > 4) throw new Error(`${early} lakes after 40 days`);
    if (lakes.length > 12) throw new Error(`${lakes.length} lakes after a year`);
    // Only lands that lean towards lakes get really large ones.
    if (lakes[0] < (save.nature.main === 'lakes' ? 60 : 15)) throw new Error(`The largest lake has only ${lakes[0]} tiles`);
  }
});

test('Every hill rises, and water always has a shore', () => {
  for (const save of years) {
    const things = landToday(save, day(364));
    const { corner, tileAt } = createLandscape(save.seed, things);
    for (const thing of things) {
      if (thing.kind === 'hill') {
        const top = Math.max(...thing.spots.flatMap(([x, z]) => [corner(x, z)[1], corner(x + 1, z + 1)[1]]));
        if (top < 0.3) throw new Error(`Flat ${thing.kind} on ${thing.date}, size ${thing.size}`);
      }
      if (thing.kind === 'water') {
        for (const [x, z] of thing.spots) {
          for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
            if (!tileAt(x + dx, z + dz)) throw new Error(`Water at the edge on ${thing.date}`);
          }
        }
      }
    }
  }
});

test('Tomorrow never moves what grew before', () => {
  const save = years[0];
  const early = landToday(advanceTo(walk(Array(20).fill(5000)), day(20)), day(20));
  const later = landToday(walk(Array(21).fill(5000)), day(20));
  same(later.slice(0, 20).map((t) => [t.spots, t.tiles]), early.map((t) => [t.spots, t.tiles]));
  same(save.land.every((t) => t.spots.length > 0 && !('plan' in t)), true, 'finished land');
});

test('Making today smaller keeps the same place', () => {
  for (let n = 1; n < 40; n++) {
    const big = enterSteps(walk([5000]), day(n), 15000);
    const small = enterSteps(big, day(n), 1600);
    const all = new Set(growthOn(big, n).spots.map(String));
    same(growthOn(small, n).spots.every((spot) => all.has(String(spot))), true, `day ${n}`);
  }
});

test('Settlements stay few, meet, and grow into towns with at most two cities', () => {
  let cities = 0;
  for (const save of years) {
    const things = landToday(save, day(364));
    const settled = things.filter((t) => t.kind === 'settlement');
    const fires = settled.filter((t) => t.village.campfire).length;
    same(fires, new Set(settled.map((t) => t.village.id)).size, 'campfires');
    const towns = findTowns(things);
    cities += towns.filter((t) => t.level === CITY).length;
    if (towns.length > GROWTH.settlementsMost) throw new Error(`${towns.length} settlements`);
    if (towns.filter((t) => t.level === CITY).length > 2) throw new Error('Too many cities');
    if (towns[0].level < 2) throw new Error('No town after a year');
  }
  same(cities > 0, true, 'some land has a city');
});

test('Roads link places, and fields lie on real land', () => {
  let links = 0;
  for (const save of years) {
    const things = landToday(save, day(364));
    const { tiles, roads, roadLines } = createLandscape(save.seed, things);
    const towns = findTowns(things).filter((t) => !t.camp).length;
    const fields = things.flatMap((t) => t.fields ?? []);
    console.log(`country, seed ${save.seed}: ${towns} towns in ${countNetworks(things)} networks, ${roads.length} road tiles, ${fields.length} field tiles of ${tiles.size}`);
    links += towns - countNetworks(things);
    if (fields.length < 40) throw new Error(`only ${fields.length} tiles of field`);
    for (const line of roads.flatMap(roadLines)) for (const { x, z } of line) if (!Number.isFinite(x + z)) throw new Error('a broken road');
    for (const [x, z] of [...fields, ...roads.map((t) => [t.x, t.z])]) same(tiles.has(tileKey(x, z)), true, `land at ${x},${z}`);
  }
  if (links < 4) throw new Error(`only ${links} links`);
});

test('Changing today keeps the road and the field in place', () => {
  let save = newSave(77);
  let [roads, fields] = [0, 0];
  for (let n = 0; n < 200; n++) {
    const today = (...steps) => steps.reduce((s, count) => enterSteps(s, day(n), count), save).entries.at(-1).growth;
    const [small, big] = [today(3000), today(12000)];
    if (big?.road || big?.fields) {
      const places = (g) => [g.road, g.fields, g.spots, g.tiles];
      same(places(today(3000, 12000)), places(big), `up, day ${n}`);
      same(places(today(12000, 3000)), places(small), `down, day ${n}`);
      same(small.road, big.road, `road, day ${n}`);
      same(small.fields, big.fields?.slice(0, small.fields.length), `field, day ${n}`);
      if (big.road) roads++;
      if (big.fields) fields++;
    }
    save = enterSteps(save, day(n), 6000);
  }
  if (!roads || !fields) throw new Error(`nothing to check: ${roads} roads, ${fields} fields`);
});

// Everything about an anomaly that must hold on any land.
function checkAnomalies(save, things) {
  const { tiles } = createLandscape(save.seed, things);
  const own = things.flatMap((t) => t.anomaly?.tiles ?? []).map((tile) => tileKey(...tile));
  same(new Set(own).size, own.length, 'anomalies on top of each other');
  const others = takenTiles(things.map(({ anomaly, ...thing }) => thing));
  same(own.filter((key) => others.has(key)), [], 'something grew on an anomaly');
  for (const { at, tiles: ground } of anomaliesOn(things)) for (const tile of [at, ...ground]) same(tiles.has(tileKey(...tile)), true, 'land under it');
}

test('Anomalies are rare, differ between lands, and nothing grows over them', () => {
  const mixes = [...Array(12)].map((_, seed) => {
    const save = seed < 4 ? years[seed] : walk(Array(365).fill(6000), newSave(seed * 101));
    const things = landToday(save, day(364));
    checkAnomalies(save, things);
    const found = anomaliesOn(things);
    if (found.length < 3 || found.length > 14) throw new Error(`${found.length} anomalies in a year`);
    for (const [kind, { most }] of Object.entries(ANOMALIES.kinds)) same(found.filter((a) => a.kind === kind).length <= most, true, `${kind}: not too many`);
    const first = things.findIndex((t) => t.anomaly);
    if (first < ANOMALIES.after) throw new Error(`the first one came on day ${first}`);
    return `${first}: ${found.map((a) => a.look).join(' ')}`;
  });
  console.log(`anomalies: ${mixes.join(' | ')}`);
  same(new Set(mixes).size, mixes.length, 'different mixes');
});

test('Changing today never moves an anomaly, and bigger days bring more of them', () => {
  let save = newSave(77);
  let [small, big] = [0, 0];
  for (let n = 0; n < 150; n++) {
    const today = (...steps) => steps.reduce((s, count) => enterSteps(s, day(n), count), save).entries.at(-1).growth?.anomaly;
    const [less, more] = [today(2500), today(15000)];
    same(today(2500, 15000), more, `up, day ${n}`);
    same(today(15000, 2500), less, `down, day ${n}`);
    if (less) { small++; same(less, more, `day ${n}`); }
    if (more) big++;
    save = enterSteps(save, day(n), 5000);
  }
  same(big > small, true, `${big} on big days, ${small} on small ones`);
});

test('Test mode can add every look of every anomaly, in every stage', () => {
  let save = walk(Array(60).fill(6000), newSave(5));
  same(addAnomaly(newSave(5), day(0), 'island'), null, 'empty land');
  for (const [kind, { looks }] of Object.entries(ANOMALIES.kinds)) for (const _ of looks) save = addAnomaly(save, day(59), kind) ?? save;
  const things = landToday(save, day(59));
  checkAnomalies(save, things);
  same(new Set(anomaliesOn(things).map(({ look }) => look)).size, 9, 'looks');
  for (const stage of Object.keys(STAGE_LOOK)) {
    const strange = createLandscape(5, things.map((t) => ({ ...t, stage }))).props.filter((p) => p.model.includes(':'));
    same(strange.length, anomaliesOn(things).length, stage);
    for (const { model, x, y, z } of strange) {
      const { position } = modelShape(model).attributes;
      if (![x, y, z, ...position.array].every(Number.isFinite)) throw new Error(`${model} is broken`);
    }
  }
  same(enterSteps(save, day(60), 6000).land.filter((t) => t.anomaly).length, anomaliesOn(things).length, 'kept the next day');
});

test('A land from before roads and fields keeps everything, and gets them as it grows', () => {
  const now = walk(Array(120).fill(6000), newSave(77));
  const old = { ...now, land: now.land.map(({ road, fields, ...thing }) => thing) };
  const later = Array.from({ length: 60 }).reduce((s, _, i) => enterSteps(s, day(120 + i), 6000), old);
  const places = (things) => things.map((t) => [t.spots, t.tiles]);
  same(places(later.land.slice(0, old.land.length)), places(old.land), 'old things');
  same(later.land.some((t) => t.fields), true, 'new fields');
  same(takenTiles(later.land).size > takenTiles(old.land).size, true);
});

test('Every shape of building exists, and a place mixes many of them', () => {
  for (const name of Object.values(SHAPES).flat()) modelShape(name);
  for (const save of years) {
    const looks = createLandscape(save.seed, landToday(save, day(364))).props
      .filter((p) => /^(house|tall|row|shop|block)-/.test(p.model)).map((p) => `${p.model} ${p.colour}`);
    if (new Set(looks).size < looks.length * 0.4) throw new Error(`only ${new Set(looks).size} looks for ${looks.length} buildings`);
  }
});

test('Mountains and giant woods gather, and every mountain rises', () => {
  for (const save of years) {
    const things = landToday(save, day(364));
    const { corner } = createLandscape(save.seed, things);
    for (const mountain of findLakes(things, 'mountain')) {
      const top = Math.max(...mountain.flatMap(([x, z]) => [corner(x, z)[1], corner(x + 1, z + 1)[1]]));
      if (top < 0.3) throw new Error(`Flat mountain of ${mountain.length} tiles`);
    }
    for (const kind of ['mountain', 'oldwood']) {
      const days = things.filter((thing) => thing.kind === kind).length;
      const groups = findLakes(things, kind).length;
      if (groups > 2 + days / 3) throw new Error(`${days} days of ${kind} lie in ${groups} places`);
    }
  }
});

test('Shorelines bend, but the middle of every tile stays what it is', () => {
  for (const save of years) {
    const { tiles, shoreOf, props, groundAt, waterLevel } = createLandscape(save.seed, landToday(save, day(364)));
    for (const { x, z, kind } of tiles.values()) {
      const wet = shoreOf(x, z)?.(0.5, 0.5) ?? -1;
      if (kind === 'rift') continue; // a river may come to its edge
      if (wet > 0 !== (kind === 'water' || kind === 'river')) throw new Error(`${kind} at ${x},${z} is ${wet > 0 ? 'wet' : 'dry'}`);
    }
    for (const { model, x, z } of props) {
      if (/^(redwood|sequoia|round|pine|oak|birch|house|tall|row|shop|farm|barn)/.test(model) && groundAt(x, z) < waterLevel) throw new Error(`${model} stands in the water`);
    }
  }
});

test('No style of houses is all one colour', () => {
  const family = (hex) => {
    const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (most - least < 26) return most > 200 ? 'white' : 'grey';
    return most === b ? 'blue' : most === g ? 'green' : g - b > (r - g) * 0.8 ? 'yellow' : 'red';
  };
  for (const [name, { cottage, plaster, roofs }] of Object.entries(HOUSES)) {
    for (const list of [cottage, plaster]) if (new Set(list.map(family)).size < 3) throw new Error(`${name}: ${list.map(family)}`);
    same(roofs.length, 8, `${name} roofs`);
  }
});
test('Cows and sheep walk about, stay in their pasture, and sleep at night', () => {
  let count = 0;
  for (const save of years) {
    const { props, groundAt } = createLandscape(save.seed, landToday(save, day(364)));
    let last = 1;
    const herd = createHerd(() => (last = (last * 48271) % 2147483647) / 2147483647);
    herd.settle({ props, groundAt });
    const animals = props.filter((p) => p.pen);
    const begun = animals.map(({ live }) => [live.x, live.z]);
    const places = animals.map(({ pen }) => new Set(pen.map((tile) => tileKey(...tile))));
    for (let i = 0; i < 3000; i++) {
      herd.step(0.1, i > 2000);
      animals.forEach(({ live: { x, y, z } }, n) => {
        if (!Number.isFinite(x + y + z) || !places[n].has(tileKey(Math.round(x), Math.round(z)))) throw new Error(`escaped to ${x}, ${z}`);
      });
    }
    const moved = animals.filter(({ live }, n) => Math.hypot(live.x - begun[n][0], live.z - begun[n][1]) > 0.1).length;
    if (moved < animals.length / 2) throw new Error(`only ${moved} of ${animals.length} moved`);
    same(animals.filter(({ live }) => live.down < 0.9).length, 0, 'awake at night');
    count += animals.length;
  }
  console.log(`animals on 4 lands: ${count}`);
  if (count < 10) throw new Error(`only ${count} animals`);
});

test('Weather comes from steps and chance, and is always the same for the same day', () => {
  const count = (save, from, to) => {
    const seen = { clear: 0, rain: 0, snow: 0, thunder: 0 };
    for (let n = from; n < to; n++) {
      for (let hour = 0; hour < 24; hour += 3) {
        const { kind, strength } = weatherAt(save, day(n), hour);
        if (!(strength >= 0 && strength <= 1)) throw new Error(`${kind} ${strength}`);
        seen[kind]++;
      }
    }
    return seen;
  };
  const usual = count(years[1], 0, 365);
  console.log('weather in a year', JSON.stringify(usual));
  for (const kind of ['rain', 'snow', 'thunder']) if (!usual[kind]) throw new Error(`no ${kind}`);
  if (usual.clear < 365 * 8 * 0.45) throw new Error('too little clear weather');
  same(count(years[1], 0, 365), usual);
  same(weatherAt(newSave(5), day(0), 12).kind, 'clear', 'before the first walk');
  const forgotten = count(walk(Array(20).fill(5000)), 30, 200);
  same(forgotten.thunder, 0, 'neglect is drab');
  const lost = walk(Array(20).fill(5000));
  for (let n = 30; n < 200; n++) if (weatherAt(lost, day(n), 12).strength > 0.3) throw new Error('too exciting for neglect');
});

test('Seasons last two weeks each, follow each other, and begin where the seed says', () => {
  const save = walk([5000]);
  const seen = Array.from({ length: 112 }, (_, n) => seasonName(yearAt(save, day(n), 0)));
  const first = NAMES.indexOf(seen[0]);
  seen.forEach((name, n) => same(name, NAMES[(first + Math.floor(n / SEASONS.days)) % 4], `day ${n}`));
  same(new Set(Array.from({ length: 40 }, (_, seed) => seasonName(yearAt(newSave(seed), day(0))))).size, 4, 'first seasons');
  let last = -1;
  for (let n = 0; n < 112; n += 0.25) {
    const year = yearAt(save, day(Math.floor(n)), (n % 1) * 24);
    if (year < last) throw new Error(`time went backwards on day ${n}`);
    last = year;
    const sum = sharesOf(year).reduce((a, b) => a + b);
    if (Math.abs(sum - 1) > 1e-9 || sharesOf(year).some((share) => share < 0)) throw new Error(`shares on day ${n}`);
  }
  same(sharesOf(yearAt(save, day(0), 0))[first] > 0.999, true, 'the first season is there at once');
});

test('Weather follows the season', () => {
  const seen = Object.fromEntries(NAMES.map((name) => [name, { clear: 0, rain: 0, snow: 0, thunder: 0 }]));
  for (const save of years) {
    for (let n = 0; n < 365; n++) {
      for (let hour = 0; hour < 24; hour += 3) seen[seasonName(yearAt(save, day(n), hour))][weatherAt(save, day(n), hour).kind]++;
    }
  }
  console.log('weather by season', JSON.stringify(seen));
  const { spring, summer, autumn, winter } = seen;
  same(summer.snow, 0, 'snow in summer');
  same(winter.snow > winter.rain * 3, true, 'snow in winter');
  same(summer.thunder > Math.max(spring.thunder, autumn.thunder, winter.thunder), true, 'most thunder in summer');
  same(autumn.rain > Math.max(spring.rain, summer.rain, winter.rain), true, 'most rain in autumn');
});

test('Ruined islands lie on the ground, and rise again', () => {
  for (const look of ANOMALIES.kinds.island.looks) {
    for (let number = 0; number < 40; number++) {
      const shape = modelShape(`island-dead:${look}:${number}`);
      shape.computeBoundingBox();
      const { min } = shape.boundingBox;
      if (!(min.y < -0.05 && min.y > -0.7)) throw new Error(`${look} ${number} has its lowest point at ${min.y}`);
    }
  }
  let save = walk(Array(60).fill(6000), newSave(5));
  for (let i = 0; i < 4; i++) save = addAnomaly(save, day(59), 'island') ?? save;
  const islands = (stage) => createLandscape(5, landToday(save, day(59)).map((t) => ({ ...t, stage }))).props.filter((p) => p.model.startsWith('island'));
  same(islands('ruins').every(({ y }) => y < 1.6), true, 'on the ground');
  same(islands('ruins').length, islands('healthy').length, 'none lost');
  same(islands('weeds').every(({ y }) => y > 2.5), true, 'still floating');
});

test('Fireflies live on healthy land only, and there are not too many', () => {
  for (const save of years) {
    const healthy = placeFireflies(createLandscape(save.seed, landToday(save, day(364))));
    if (healthy.length < 50 || healthy.length > 4000) throw new Error(`${healthy.length} fireflies`);
    if (!healthy.every(({ x, y, z, luck }) => [x, y, z, ...luck].every(Number.isFinite))) throw new Error('one has no proper place');
    same(placeFireflies(createLandscape(save.seed, landToday(save, day(400)))).length, 0, 'fireflies in ruins');
  }
});

test('Neglected stones crack, and ruined ones break', () => {
  for (const look of ANOMALIES.kinds.stones.looks) {
    for (let number = 0; number < 40; number++) {
      const tall = ['stones', 'stones-worn', 'stones-dead'].map((state) => {
        const shape = modelShape(`${state}:${look}:${number}`);
        const { position } = shape.attributes;
        if (![...position.array].every(Number.isFinite)) throw new Error(`${state} ${look} ${number} is broken`);
        shape.computeBoundingBox();
        const { min, max } = shape.boundingBox;
        if (Math.max(-min.x, -min.z, max.x, max.z) > 2.3) throw new Error(`${state} ${look} ${number} reaches ${JSON.stringify(shape.boundingBox)}`);
        return position.count;
      });
      same(new Set(tall).size, 3, 'three different looks');
    }
  }
});

test('A river keeps clear of the first camp, never pinches off, and differs between lands', () => {
  const plans = Array.from({ length: 150 }, (_, seed) => planRiver(seed * 7919));
  for (const plan of plans) {
    const river = riverOf(plan);
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) if (Math.hypot(x, z) < 7.5 && river.isWet(x, z)) throw new Error(`river at ${x},${z}`);
    // From one end to the other over tiles that share a side.
    const wet = new Set();
    for (let x = -45; x <= 45; x++) for (let z = -45; z <= 45; z++) if (river.isWet(x, z)) wet.add(tileKey(x, z));
    const first = [...wet].reduce((a, b) => (Math.hypot(...a.split(',').map(Number)) <= Math.hypot(...b.split(',').map(Number)) ? a : b));
    const reached = new Set([first]);
    const queue = [first.split(',').map(Number)];
    while (queue.length) {
      const [x, z] = queue.pop();
      for (const next of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        const key = tileKey(...next);
        if (wet.has(key) && !reached.has(key)) { reached.add(key); queue.push(next); }
      }
    }
    // It may leave this square and come back, but no loose bits lie in the middle of it.
    for (const key of wet) if (!reached.has(key) && Math.hypot(...key.split(',').map(Number)) < 20) throw new Error(`a gap at ${key}`);
  }
  const both = plans.filter((plan) => plan.second).length;
  if (both < 25 || both > 90) throw new Error(`${both} of 150 lands have two rivers`);
  same(new Set(plans.map(({ size }) => size)).size, 3, 'sizes');
});

test('The course of a saved river never changes', () => {
  const river = riverOf({ size: 'river', main: { x: 0, z: 0, angle: 0.7, flow: 1, half: 1.25, away: 11, waves: [[6, 60, 1], [2, 24, 2], [0.4, 11, 3]] } });
  const course = Array.from({ length: 81 * 81 }, (_, i) => (river.isWet((i % 81) - 40, Math.floor(i / 81) - 40) ? i : 0));
  same(course.reduce((sum, i) => (sum * 31 + i) % 1000003, 7), 855446, 'the course');
});

test('The land reveals its river right across, and nothing is built in it', () => {
  for (const save of years) {
    const river = riverOf(save.nature.river);
    const things = landToday(save, day(364));
    const { tiles, tileAt, rift } = createLandscape(save.seed, things, [], save.nature);
    const stream = [...tiles.values()].filter(({ kind }) => kind === 'river');
    if (stream.length < 40) throw new Error(`only ${stream.length} tiles of river`);
    for (const { x, z, kind } of tiles.values()) if (!rift.has(tileKey(x, z))) same(river.isWet(x, z), kind === 'river', `${kind} at ${x},${z}`);
    const used = things.flatMap((t) => [...t.spots, ...(t.fields ?? []), ...(t.anomaly?.tiles ?? [])]);
    same(used.filter(([x, z]) => river.isWet(x, z)), [], 'in the river');
    // Beside every tile of river there is a bank, or more river, or else the land ends there.
    const lonely = stream.filter(({ x, z }) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => tileAt(x + dx, z + dz)).length < 2);
    same(lonely.length, 0, 'lonely tiles');
    // Nothing is cut out of it: the parts that are there are whole, and lie close together.
    same(river.missing(new Set(tiles.keys()), []), [], 'cut out of the river');
  }
});

test('Rivers run down the screen, towards the waterfall we see', () => {
  for (let seed = 0; seed < 150; seed++) {
    const plan = planRiver(seed * 7919);
    const river = riverOf(plan);
    for (const strand of [plan.main, plan.second].filter(Boolean)) {
      const flow = Math.cos(strand.angle) + Math.sin(strand.angle) >= 0 ? 1 : -1;
      const down = flow * (Math.cos(strand.angle) + Math.sin(strand.angle)) / Math.SQRT2;
      if (strand === plan.main && down < 0.55) throw new Error(`seed ${seed}: nearly level, ${down}`);
    }
    const flows = [];
    for (let x = -30; x <= 30; x += 2) for (let z = -30; z <= 30; z += 2) if (river.foot(x, z)?.strand === plan.main) flows.push(Math.cos(river.wayAt(x, z)) + Math.sin(river.wayAt(x, z)));
    if (flows.reduce((sum, value) => sum + value, 0) <= 0) throw new Error(`seed ${seed} flows up`);
  }
});

test('Bridges cross water from bank to bank, and join places', () => {
  let count = 0;
  for (const save of [...years, ...[1, 2, 3, 36, 57].map((seed) => walk(Array(365).fill(6000), newSave(seed)))]) {
    const things = landToday(save, day(364));
    const { tileAt, props } = createLandscape(save.seed, things, [], save.nature);
    const bridges = things.flatMap((t) => t.bridges ?? []);
    for (const ends of bridges) {
      const [ax, az, bx, bz] = ends;
      same(ax === bx || az === bz, true, 'straight');
      for (const at of [[ax, az], [bx, bz]]) same(['water', 'river', 'rift'].includes(tileAt(...at).kind), false, 'dry banks');
      const under = tilesUnder(ends).map((at) => tileAt(...at));
      for (const { kind, road } of under) same(['water', 'river', 'rift'].includes(kind) && road, true, 'water and road under it');
      same(under.every(({ kind }) => kind === 'rift') || under.every(({ kind }) => kind !== 'rift'), true, 'over the rift or over water, never both');
    }
    same(props.filter(({ model }) => model.startsWith('bridge-')).length, bridges.length, 'drawn');
    console.log(`bridges, seed ${save.seed}: ${bridges.length}, ${props.filter(({ model }) => model.startsWith('bridge-')).map(({ model }) => model).join(' ')}`);
    count += bridges.length;
  }
  if (count < 9) throw new Error(`only ${count} bridges on 9 lands`);
  for (const style of new Set(Object.values(BRIDGE_STYLES).flat())) {
    for (const tiles of [1, 2, 3, 4, 5, 6]) for (const state of ['', '-worn', '-ruin']) {
      if (![...modelShape(`bridge-${style}-${tiles}${state}`).attributes.position.array].every(Number.isFinite)) throw new Error(`${style} ${tiles}${state} is broken`);
    }
  }
});

const riftSeeds = Array.from({ length: 400 }, (_, seed) => seed).filter((seed) => natureOf(seed).rift);

test('Some lands have a rift, away from the camp, and a river that meets it ends there', () => {
  if (riftSeeds.length < 60 || riftSeeds.length > 140) throw new Error(`${riftSeeds.length} of 400 lands have a rift`);
  let falling = 0;
  for (const seed of riftSeeds) {
    const { river: plan, rift: own } = natureOf(seed);
    const [river, rift] = [riverOf(plan), riftOf(own)];
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) if (Math.hypot(x, z) < 7.5 && rift.has(tileKey(x, z))) throw new Error(`seed ${seed}: rift at ${x},${z}`);
    if (plan.main.ends !== undefined) falling++;
    // Water reaches only the wall that we look at.
    const wet = rift.stations.filter(({ rims }) => river.wetAt(...rims[-1]) > 0).length;
    same([wet > 0, rift.stations.filter(({ rims }) => river.wetAt(...rims[1]) > 0).length], [plan.main.ends !== undefined, 0], `seed ${seed}: water at its edges`);
  }
  if (falling < riftSeeds.length * 0.4) throw new Error(`the river falls into only ${falling} of ${riftSeeds.length}`);
});

test('Rifts lie at many different angles, and we always look at their far wall', () => {
  // How far each is turned from level, in degrees on the screen.
  const tilts = riftSeeds.map((seed) => Math.atan(0.5 * Math.tan(natureOf(seed).rift.angle + Math.PI / 4)) * 180 / Math.PI);
  if (tilts.some((tilt) => Math.abs(tilt) > 36)) throw new Error('one is too steep');
  const share = (list) => list.length / tilts.length;
  for (const [name, part] of [['left', share(tilts.filter((tilt) => tilt < -12))], ['level', share(tilts.filter((tilt) => Math.abs(tilt) <= 12))], ['right', share(tilts.filter((tilt) => tilt > 12))]]) {
    if (part < 0.2) throw new Error('only ' + Math.round(part * 100) + '% of them lie ' + name);
  }
});

test('A rift that is only partly reached is less deep, so that it never shows below the land', () => {
  for (const seed of riftSeeds.slice(0, 30)) {
    const rift = riftOf(natureOf(seed).rift);
    const all = hiddenBy(rift, () => true);
    const strip = hiddenBy(rift, (x, z) => rift.inside(x, z) > -2.1);
    rift.stations.forEach((station, n) => {
      same(deepAt(all.stations[n], -1), deepAt(station, -1), 'whole depth inland');
      if (deepAt(strip.stations[n], -1) > deepAt(station, -1)) throw new Error('deeper than planned');
    });
    same(hiddenBy(rift, () => false).stations.every((station) => deepAt(station, -1) < 1.3), true, 'shallow without land');
  }
});

test('The course of a saved rift never changes', () => {
  const rift = riftOf({ x: 9, z: 8, angle: -0.8, half: 2.1, steps: 26, luck: 12345, waves: [[1.1, 21, 2], [0.4, 8, 1]] });
  const course = Array.from({ length: 61 * 61 }, (_, i) => (rift.inside((i % 61) - 20, Math.floor(i / 61) - 20) > 0 ? i : 0));
  same(course.reduce((sum, i) => (sum * 31 + i) % 1000003, 7), 676316, 'the course');
});

test('The land reveals its rift right across, nothing is built in it, and bridges cross it', () => {
  let bridges = 0;
  for (const seed of riftSeeds.slice(0, 6)) {
    const save = walk(Array(240).fill(6000), newSave(seed, natureOf(seed)));
    const things = landToday(save, day(239));
    const course = courseOf(save.nature);
    const { tiles, props, rift, cliffs, rimAt } = createLandscape(seed, things, [], save.nature);
    if (!cliffs.size) throw new Error(`seed ${seed}: no rift to be seen`);
    for (const { x, z, kind } of tiles.values()) same(kind === 'rift', rift.has(tileKey(x, z)), `seed ${seed}: ${kind} at ${x},${z}`);
    const used = things.flatMap((t) => [...t.spots, ...(t.fields ?? []), ...(t.anomaly?.tiles ?? [])]);
    same(used.filter(([x, z]) => rift.has(tileKey(x, z))), [], 'in the rift');
    same(course.missing(new Set(tiles.keys()), []), [], 'cut out of it');
    same(things.flatMap((t) => (['mountain', 'oldwood'].includes(t.kind) ? t.spots.filter(([x, z]) => rift.isBefore(x, z)) : [])), [], 'hides it');
    for (const pieces of cliffs.values()) for (const [n, side] of pieces) {
      const heights = wallAt(rift, n, side, rimAt(n, side).y).flat().map(([, y]) => y);
      if (!heights.every((y, i) => Number.isFinite(y) && (i === 0 || y <= heights[i - 1] + 1e-9))) throw new Error('a wall is not in order');
    }
    bridges += props.filter(({ model }) => Object.values(GORGE_STYLES).flat().some((style) => model.startsWith(`bridge-${style}-`))).length;
  }
  if (bridges < 2) throw new Error(`only ${bridges} bridges over 6 rifts`);
  for (const style of new Set(Object.values(GORGE_STYLES).flat())) {
    for (const tiles of [2, 3, 4, 5, 6, 7, 8, 9, 10]) for (const state of ['', '-worn', '-ruin']) {
      if (![...modelShape(`bridge-${style}-${tiles}${state}`).attributes.position.array].every(Number.isFinite)) throw new Error(`${style} ${tiles}${state} is broken`);
    }
  }
});

test('The aurora comes on some nights only, for a whole night, and only with a rift', () => {
  const save = newSave(riftSeeds[0], natureOf(riftSeeds[0]));
  const nights = Array.from({ length: 365 }, (_, n) => auroraAt(save, day(n), 22));
  const count = nights.filter(Boolean).length;
  if (count < 90 || count > 170) throw new Error(`${count} nights in a year`);
  nights.forEach((lit, n) => same(auroraAt(save, day(n + 1), 2), lit, 'the same after midnight'));
  const none = Array.from({ length: 50 }, (_, seed) => seed).find((seed) => !natureOf(seed).rift);
  same(Array.from({ length: 60 }, (_, n) => auroraAt(newSave(none, natureOf(none)), day(n), 22)).some(Boolean), false, 'without a rift');
});

test('A land from before rivers keeps everything, and gets one outside what has grown', () => {
  const { river, rift, ...nature } = natureOf(77);
  const old = { ...walk(Array(120).fill(6000), newSave(77, nature)), version: 4 };
  const storage = pretendStorage({ a: JSON.stringify(old) });
  let save = createStore('a', storage).read();
  same([save.land, save.entries], [old.land, old.entries], 'nothing lost');
  same(save.nature.rift, null, 'only new lands get a rift');
  const kinds = (l) => [...l.tiles.values()].map((t) => [t.x, t.z, t.kind]);
  same(kinds(createLandscape(77, landToday(save, day(119)), [], save.nature)), kinds(createLandscape(77, landToday(old, day(119)), [], nature)), 'the same land');
  for (let n = 120; n < 330; n++) save = enterSteps(save, day(n), 6000);
  same([...createLandscape(77, landToday(save, day(329)), [], save.nature).tiles.values()].some(({ kind }) => kind === 'river'), true, 'a river later');
});

test('Lights and fires follow the hour and the season', () => {
  const at = (month, hour) => homeLife(new Date(2027, 0, 15, hour), month === 0 ? 1 : 0);
  for (let hour = 0; hour < 24; hour++) {
    for (const share of Object.values(at(0, hour))) if (!(share >= 0 && share <= 0.65)) throw new Error(`hour ${hour}: ${share}`);
  }
  same(at(0, 20).windows > at(0, 3).windows * 4, true, 'most people sleep at three');
  same(at(0, 18).fires > at(6, 18).fires * 2, true, 'more fires in winter');
});

test('Every building and its ruin can be drawn', () => {
  for (const save of years) {
    for (const n of [364, 390]) {
      for (const { model, x, y, z } of createLandscape(save.seed, landToday(save, day(n))).props) {
        modelShape(model);
        if (![x, y, z].every(Number.isFinite)) throw new Error(`${model} has no proper place`);
      }
    }
  }
});

test('A save from step 2 is upgraded without losing anything', () => {
  const now = walk([5000, 100, 7000, 6000], newSave(42, null));
  const bare = ({ kind, size, date, neglect }) => ({ kind, size, date, neglect });
  const old = {
    ...now,
    version: 1,
    land: now.land.map(bare),
    entries: now.entries.map((e) => ({ ...e, growth: e.growth && { kind: e.growth.kind, size: e.growth.size } })),
  };
  const storage = pretendStorage({ a: JSON.stringify(old) });
  const sorted = (things) => things.map((t) => Object.entries(t).sort(([a], [b]) => a.localeCompare(b)));
  same(sorted(landToday(createStore('a', storage).read(), day(3))), sorted(landToday(now, day(3))));
  same(JSON.parse(storage.items.a).version, 5);
});

// A land from before characters existed, as it was saved then.
const beforeCharacters = (days) => {
  const { nature, ...save } = walk(Array(days).fill(6000), newSave(77, null));
  return { ...save, version: 3 };
};

test('A land from before characters stays exactly as it is, and follows one from then on', () => {
  const old = beforeCharacters(120);
  const storage = pretendStorage({ a: JSON.stringify(old) });
  let save = createStore('a', storage).read();
  same([save.version, save.nature.main, save.nature.since], [5, natureOf(77).main, day(120)]);
  same([save.land, save.entries], [old.land, old.entries], 'nothing lost');
  const things = landToday(old, day(119));
  const looks = (l) => [l.roofs, l.props.map((p) => [p.key, p.colour, p.stage]), [...l.tiles.values()].map((t) => [t.x, t.z, t.kind, t.crop, t.own])];
  const was = createLandscape(77, things, [], null);
  same(looks(createLandscape(77, landToday(save, day(119)), [], save.nature)), looks(was), 'looks');
  same([...was.tiles.values()].every((t) => t.own === 0), true, 'first colours');
  for (let n = 120; n < 200; n++) save = enterSteps(save, day(n), 6000);
  const later = createLandscape(77, landToday(save, day(199)), [], save.nature);
  for (const { x, z, own } of was.tiles.values()) if (own === 0 && later.tileAt(x, z).own !== 0 && later.tileAt(x, z).patch < 120) throw new Error(`${x},${z} changed colour`);
  same([...later.tiles.values()].some((t) => t.own === 1), true, 'new colours');
  same(save.land.some((t) => t.date >= day(120) && !(t.kind in GROWTH.chances)), true, 'new kinds');
});

test('Every character turns up, and has everything it needs', () => {
  const all = Array.from({ length: 400 }, (_, seed) => natureOf(seed * 7919));
  for (const [part, list] of Object.entries({ main: NATURE.leans, second: NATURE.leans, colours: PALETTES, woods: WOODS, houses: HOUSES, bloom: BLOOMS, summer: SUMMER_FLOWERS })) {
    same([...new Set(all.map((nature) => nature[part]))].sort(), Object.keys(list).sort(), part);
  }
  same(new Set(all.map((nature) => JSON.stringify(nature))).size > 380, true, 'few are alike');
  same(all.every(({ main, second, crops }) => main !== second && new Set(crops).size === 4), true);
  same(CROP_NAMES.every((name) => COLOURS.crops[name]), true, 'ground for every crop');
  for (const { roofs } of Object.values(HOUSES)) same(roofs.length, COLOURS.roof.length, 'roofs');
  for (const { model } of Object.values(BLOOMS)) modelShape(model);
  for (const name of Object.values(WOODS).flat()) modelShape(name);
});

test('After a year each lean gives a very different land, in every stage', () => {
  const seen = {};
  for (const lean of Object.keys(NATURE.leans)) {
    let seed = 1;
    while (natureOf(seed).main !== lean) seed++;
    const save = walk(Array(365).fill(6000), newSave(seed));
    const things = landToday(save, day(364));
    const count = {};
    const landscape = createLandscape(seed, things);
    for (const { kind } of landscape.tiles.values()) count[kind] = (count[kind] ?? 0) + 1;
    seen[lean] = { ...count, highest: Math.max(...[...landscape.tiles.values()].map(({ x, z }) => landscape.corner(x, z)[1])), all: landscape.tiles.size, props: landscape.props.length };
    for (const stage of Object.keys(STAGE_LOOK)) {
      for (const { model, x, y, z } of createLandscape(seed, things.map((t) => ({ ...t, stage }))).props) {
        if (![x, y, z].every(Number.isFinite)) throw new Error(`${model} has no proper place`);
        if (![...modelShape(model).attributes.position.array.slice(0, 9)].every(Number.isFinite)) throw new Error(`${model} is broken`);
      }
    }
  }
  console.log('lands after a year', JSON.stringify(seen));
  const most = (kinds) => Object.keys(seen).sort((a, b) => kinds.reduce((sum, k) => sum + (seen[b][k] ?? 0) - (seen[a][k] ?? 0), 0))[0];
  same([most(['water']), most(['mountain']), most(['trees', 'oldwood']), most(['field'])], ['lakes', 'mountains', 'forest', 'farmland']);
  same(seen.mountains.highest > 3, true, 'high mountains');
});

test('The sun follows Norrköping: long summer days, short winter ones', () => {
  const at = (text) => sunAt(new Date(text)).height;
  const near = (actual, expected, what) => {
    if (Math.abs(actual - expected) > 1.5) throw new Error(`${what}: expected about ${expected}, got ${actual}`);
  };
  near(at('2027-06-21T10:57:00Z'), 54.8, 'midsummer noon');
  near(at('2027-12-21T10:53:00Z'), 8, 'midwinter noon');
  same(daylight(at('2027-06-21T18:30:00Z')) > 0.9, true, 'light on a June evening');
  same(daylight(at('2027-12-21T18:30:00Z')), 0, 'dark on a December evening');
});

const looksLike = (stage) => {
  const save = years[2];
  const things = landToday(save, day(364)).map((thing) => ({ ...thing, stage }));
  return createLandscape(save.seed, things).props;
};
const has = (props, part) => props.some((p) => p.model.includes(part));

test('Each stage has its own look', () => {
  const [healthy, dim, weeds, ruins] = ['healthy', 'dim', 'weeds', 'ruins'].map(looksLike);
  const signs = (props) => ['weed', 'crack', '-ruin', '-dead', 'flower'].map((part) => has(props, part));
  same(signs(healthy), [false, false, false, false, true], 'healthy');
  same(signs(dim), [false, false, false, false, true], 'dim');
  same(signs(weeds), [true, true, false, false, false], 'weeds');
  same(signs(ruins), [true, true, true, true, false], 'ruins');
  const standing = ruins.filter((p) => /^(house|tall)/.test(p.model) && !p.model.endsWith('-ruin'));
  same(standing.length, 0, 'houses still standing');
});

test('Campfires and tents make way once a place has houses', () => {
  for (const save of years) {
    let camps = 0;
    for (const n of [0, 1, 2, 3, 5, 8, 20, 60, 364]) {
      const things = landToday(save, day(n)).slice(0, n + 1);
      const { props } = createLandscape(save.seed, things);
      const camping = findTowns(things).filter((town) => town.camp);
      const fires = props.filter((p) => p.model === 'campfire').length;
      same(fires, camping.reduce((sum, town) => sum + town.members.length, 0), `campfires on day ${n}`);
      if (!camping.length) same(has(props, 'tent'), false, `tents on day ${n}`);
      camps += fires;
    }
    same(camps > 0, true, 'the land begins with a campfire');
    const first = landToday(save, day(0)).slice(0, 1).map((thing) => ({ ...thing, stage: 'ruins' }));
    same(has(createLandscape(save.seed, first).props, 'campfire-out'), true, 'a neglected camp');
  }
});

test('Neglected places are dark, still and without smoke', () => {
  for (const stage of ['weeds', 'ruins']) {
    const { light, move, puffs } = STAGE_LOOK[stage];
    same([light, move, puffs], [0, 0, 0], stage);
  }
});

test('A land that fully recovers looks exactly as it did before', () => {
  let save = walk(Array(12).fill(5000), newSave(9));
  const before = createLandscape(9, landToday(save, day(11))).props.map((p) => p.key);
  for (let n = 30; n < 34; n++) save = enterSteps(save, day(n), 5000);
  const things = landToday(save, day(33));
  same(things.every((t) => t.stage === 'healthy'), true, 'healthy');
  const after = createLandscape(9, things.slice(0, 12)).props.map((p) => p.key);
  same(after, before);
});

test('New growth is not hidden while it animates', () => {
  const materials = createMaterials();
  same(materials.hasWave(), false, 'at the start');
  materials.setWave(0, 0, 5, 1);
  materials.clearWave();
  same(materials.hasWave(), false, 'after a wave');
});

test('Decay fades patch by patch, newest first, in about 5 seconds', () => {
  const save = walk(Array(30).fill(5000), newSave(5));
  const things = landToday(save, day(29));
  const at = (n) => createLandscape(5, landToday(save, day(n)));
  const { seconds, startOf } = planFade(at(29), at(45));
  same(Math.round(seconds * 10) / 10, 5, 'seconds');
  const starts = things.map((thing) => {
    const all = new Set(thing.spots.map(([x, z]) => startOf(at(29).tileAt(x, z))));
    same(all.size, 1, `one start for the patch of ${thing.date}`);
    return [...all][0];
  });
  same(starts, [...starts].sort((a, b) => b - a), 'newest first');
  same(new Set(starts).size, 30, 'different starts');

  // Only patches that change take their turn, so a small change is quick.
  const oneDay = planFade(at(30), at(31));
  same(oneDay.seconds < seconds, true, 'one missed day is shorter');
});

test('Each sample walker lives a believable year, the same one every time', () => {
  const live = (key, days) => {
    let save = newSave(9);
    let lost = false;
    for (let n = 0; n < days; n++) {
      save = liveOneDay(save, day(n), key);
      lost ||= isLost(save, day(n));
    }
    return { save, lost };
  };
  const walked = {};
  for (const key of Object.keys(WALKERS)) {
    const { save, lost } = live(key, 365);
    walked[key] = save.entries.length;
    if (key !== 'patchy') same(lost, false, `${key}: land lost`);
    same(save.entries.some((e) => isUnusuallyHigh({ ...save, entries: [] }, e.date, e.steps)), false, `${key}: needs confirming`);
  }
  same([walked.active, walked.steady > 340, walked.gentle > 230 && walked.gentle < 300,
    walked.patchy > 120 && walked.patchy < 240], [365, true, true, true], JSON.stringify(walked));
  same(live('patchy', 60).save, live('patchy', 60).save, 'repeatable');
});

const list = document.getElementById('results');
let failed = 0;
for (const { name, run } of tests) {
  const item = document.createElement('li');
  item.className = 'pass';
  item.textContent = name;
  try {
    run();
  } catch (error) {
    failed++;
    item.className = 'fail';
    item.textContent = `${name} (${error.message})`;
  }
  list.append(item);
}
document.getElementById('summary').textContent = failed
  ? `${failed} of ${tests.length} tests failed`
  : `All ${tests.length} tests passed`;
