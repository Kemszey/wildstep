// Checks the rules. Open tests.html to run these. They never touch any save.
import {
  addAnomaly, addDays, advanceTo, clearedToday, enterSteps, isLocked, isUnusuallyHigh, landToday, newSave, parseSteps, pausesOn, pauseToday, repairToday, usualSteps, wasLongAway,
} from './rules.js';
import { createStore } from './save.js';
import { isRecord, pulseOf, sumUp, todayOf } from './statistics.js';
import { planCount } from './campfire.js';
import { drawFireworks, planShow } from './fireworks.js';
import { levelOf } from './recordspanel.js';
import { playsAgain } from './statisticspanel.js';
import { wordsOfToday } from './todaypanel.js';
import { lungs } from './vitals.js';
import { levelsOf } from './moodline.js';
import { timeline } from './mood.js';
import { MOOD_LINES, MOOD_WORDS } from './narrator.js';
import { daysTo, LANDMARKS, landmarksOf } from './landmarks.js';
import { compareLands, createVault, factsOf, isDue, pack, unpack } from './backup.js';
import { paceOf, setUpPages } from './pages.js';
import * as POPUPS from './popups.js';
import { keepEndTogether, withColours } from './words.js';
import { realDay } from './clock.js';
import { lookAt, recommendationFor, reminderFor } from './install.js';
import { boxShare, findLakes, createWorld, tileKey } from './world.js';
import { chancesIn, natureOf, placesIn } from './nature.js';
import { createLandscape } from './landscape.js';
import { createLand } from './land.js';
import { daylight, offsetIn, sunAt } from './sun.js';
import { countdownAt } from './countdown.js';
import { ANOMALIES, BLOOMS, BOATS, BRIDGES, COLOURS, COUNTDOWN, CROP_NAMES, GROWTH, HOUSES, NATURE, PALETTES, SEA, SEASONS, STAGE_LOOK, SUMMER_FLOWERS, WOODS, PLACES } from './settings.js';
import { createMaterials, drawStones } from './materials.js';
import { gloomOf } from './gloom.js';
import { crownOf, drawLeaves } from './leaves.js';
import { planFade } from './fading.js';
import { CITY, findTowns, SHAPES } from './towns.js';
import { countNetworks, takenTiles } from './country.js';
import { anomaliesOn } from './anomalies.js';
import { createHerd } from './animals.js';
import { createFleet } from './boats.js';
import { placesBy } from './harbours.js';
import { LIGHTHOUSES } from './harbourshapes.js';
import { auroraAt, blowsAt, shadowsOn, weatherAt } from './forecast.js';
import { goodStart, shareInShade } from './cloudshadows.js';
import { homeLife } from './habits.js';
import { NAMES, seasonName, sharesOf, yearAt } from './seasons.js';
import { modelShape } from './models.js';
import { BRIDGE_STYLES } from './bridges.js';
import { planRiver, riverOf } from './rivers.js';
import { courseOf, riftOf } from './rift.js';
import { seaOf } from './sea.js';
import { coastOf } from './coast.js';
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
  same(usualSteps(walk([10000, ...Array(15).fill(5000)]), day(16)), 5000);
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
    same([growthOn(small, n).size, growthOn(big, n).size], [0.4, n <= 10 ? 2 : 0.5], 'size'); // on repair days new things stay small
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

test('Decay: dim after 1 day, weeds after 10, ruins after 20, and ruins stay', () => {
  const save = walk([5000]);
  const after = (missed) => stages(save, missed + 1);
  same([0, 1, 9, 10, 19, 20, 30, 400].map((n) => after(n)[0]),
    ['healthy', 'dim', 'dim', 'weeds', 'weeds', 'ruins', 'ruins', 'ruins']);
});

test('The newest growth decays first', () => {
  const save = walk([5000, 5000, 5000]);
  same(stages(save, 4), ['healthy', 'healthy', 'dim'], '1 missed day');
  same(stages(save, 13), ['dim', 'dim', 'weeds'], '10 missed days');
  same(stages(save, 29), ['ruins', 'ruins', 'ruins'], '26 missed days');
  // In a large land the oldest holds out longer, but all of it is in ruins within 30 days.
  const large = walk(Array(60).fill(5000));
  const ends = [1, 5, 10, 14, 20, 26, 29].map((missed) => { const all = stages(large, 60 + missed); return [all[0], all.at(-1)]; });
  same(ends, [['healthy', 'dim'], ['dim', 'dim'], ['dim', 'weeds'], ['weeds', 'weeds'], ['weeds', 'ruins'], ['ruins', 'ruins'], ['ruins', 'ruins']], 'oldest and newest');
});

// Comes back on day `n` and is active every day, with `effort` times the average from before, until the
// land is as healed as it will ever be. `days` says how many days that took.
function comeBack(save, n, effort = 1) {
  const began = n;
  do {
    const usual = repairToday(save, day(n)).repair?.usual ?? usualSteps(save, day(n));
    save = enterSteps(save, day(n), Math.ceil(usual * effort));
  } while (repairToday(save, day(n)).neglect > 0 && ++n < began + 60);
  return { save, last: n, days: n - began + 1, scars: repairToday(save, day(n)).scars };
}

test('Under 10 missed days everything heals, in as many active days', () => {
  const old = walk(Array(40).fill(6000));
  for (const away of [1, 2, 5, 9]) {
    const { save, last, days, scars } = comeBack(old, 40 + away);
    same([days, scars], [away, 0], `${away} days away`);
    same(new Set(stages(save, last)).size, 1, 'all healthy');
    if (comeBack(old, 40 + away, 3).days > days) throw new Error('More steps must not take longer');
  }
  const first = stages(enterSteps(old, day(45), 6000), 45);
  if (first[0] !== 'healthy' || !first.includes('dim')) throw new Error('It heals from the heart outwards, a part each day');
});

test('After a long absence a part is saved, and the rest stays behind as scars', () => {
  const size = 40;
  const old = walk(Array(size).fill(6000), newSave(150));
  const saved = (away, effort) => { const { days, scars } = comeBack(old, size + away, effort); return [days, Math.round(100 * (1 - scars / size))]; };
  const close = ([days, share], [d, s], what) => { if (days !== d || Math.abs(share - s) > 3) throw new Error(`${what}: ${days} days, ${share}%`); };
  close(saved(30, 1), [30, 60], '30 average days');
  close(saved(30, 3), [30, 85], '30 very strong days');
  same(saved(200, 1), saved(30, 1), 'never more than 30 repair days, and no harder after that');
  close(saved(20, 1), [20, 85], '20 days away');
  for (const away of [20, 25, 29, 30, 100]) if (saved(away, 20)[1] >= 100) throw new Error(`${away} days away, and everything was saved`);
});

test('From 10 to 19 missed days it is up to chance whether something small stays behind', () => {
  const left = (away) => Array.from({ length: 24 }, (_, seed) => comeBack(walk(Array(12).fill(6000), newSave(seed + 1, null)), 12 + away).scars);
  const [ten, nineteen] = [left(10), left(19)];
  const share = (list) => list.filter((n) => n > 0).length / list.length;
  if (!(share(ten) > 0 && share(ten) < 0.5 && share(nineteen) > 0.5 && share(nineteen) < 1)) throw new Error(`${share(ten)} and ${share(nineteen)}`);
  same(Math.max(...ten, ...nineteen), 1, 'never more than something small');
  same(left(10), ten, 'the same each time');
});

test('The first day back restores something, and everything around it stays in decay', () => {
  for (const away of [12, 25, 50]) {
    const old = walk(Array(40).fill(6000), newSave(150));
    const few = (steps) => { const list = stages(enterSteps(old, day(40 + away), steps), 40 + away).slice(0, 40); return list.filter((stage) => stage === 'healthy').length; };
    const [usual, most] = [few(6000), few(18000)];
    if (usual < 1 || usual > 6 || most < usual) throw new Error(`${away} days away: ${usual}, and ${most} with many steps`);
    const now = enterSteps(old, day(40 + away), 18000);
    same(landToday(now, day(40 + away)).at(-1).size, 0.5, 'and one small new thing');
    same(stages(enterSteps(now, day(40 + away), 6000), 40 + away), stages(enterSteps(old, day(40 + away), 6000), 40 + away), 'an update is as if it was entered at once');
  }
});

test('Only active days use up repair days', () => {
  let save = walk(Array(30).fill(6000));
  save = enterSteps(save, day(60), 6000);
  const left = (n) => repairToday(save, day(n)).repair.left;
  same(left(60), 29);
  save = pauseToday(save, day(61));
  save = enterSteps(save, day(62), 100); // too few
  same([left(61), left(62), left(65)], [29, 29, 29], 'rest, too few steps, and missed days');
  save = enterSteps(save, day(65), 6000);
  same(left(65), 28);
});

test('A scar stays as it is for good', () => {
  const { save, last } = comeBack(walk(Array(30).fill(6000), newSave(150)), 60);
  const scarsOn = (land, n) => landToday(land, day(n)).filter(({ scar }) => scar).map(({ date, stage, neglect }) => [date, stage, neglect]);
  const scars = scarsOn(save, last);
  if (scars.length < 8 || scars.some(([, stage]) => stage !== 'ruins')) throw new Error(JSON.stringify(scars));
  same(scarsOn(save, last + 15), scars, 'neglect adds nothing to it');
  const later = comeBack(save, last + 1 + 5);
  same(scarsOn(later.save, later.last), scars, 'and steps repair nothing of it');
  const size = growthOn(enterSteps(later.save, day(later.last + 1), 12000), later.last + 1).size;
  if (size <= 0.5) throw new Error('From now on all steps are for new things again');
});

test('Going away again during the repair days saves nothing that was lost', () => {
  const old = walk(Array(40).fill(6000), newSave(150));
  const { scars } = comeBack(old, 70);
  let save = old;
  for (let n = 70; n < 99; n++) save = enterSteps(save, day(n), 6000); // one repair day left
  const again = comeBack(save, 99 + 10);
  if (again.scars < scars - 1) throw new Error(`${again.scars} scars, and ${scars} without going away again`);
});

test('The state of the water changes slowly from place to place', () => {
  let save = walk(Array(90).fill(6000), newSave(150));
  for (let n = 130; n < 140; n++) save = enterSteps(save, day(n), 6000);
  const { tiles } = createLandscape(150, landToday(save, day(139)));
  const gloomAt = gloomOf(tiles);
  const wet = [...tiles.values()].filter(({ kind }) => kind === 'sea' || kind === 'river');
  const levels = wet.map(({ x, z }) => gloomAt(x, z));
  if (Math.min(...levels) > 0.1 || Math.max(...levels) < 2.9) throw new Error('There should be clear and dead water');
  for (const { x, z } of wet) for (const [dx, dz] of [[0.2, 0], [0, 0.2]]) if (Math.abs(gloomAt(x + dx, z + dz) - gloomAt(x, z)) > 0.45) throw new Error(`a step at ${x},${z}`);
  const healed = comeBack(save, 140);
  const clear = gloomOf(createLandscape(150, landToday(healed.save, day(healed.last))).tiles);
  same(Math.max(...wet.map(({ x, z }) => (tiles.get(tileKey(x, z)).kind === 'sea' ? clear(x, z) : 0))) < 1.5, true, 'the sea is clear again');
});
test('Lowering today below 30% takes back the repair and the growth', () => {
  const save = enterSteps(walk([5000]), day(11), 5000);
  same(landToday(save, day(11)).length, 2);
  same(stages(enterSteps(save, day(11), 10), 11), ['weeds']);
});

test('The first day back after 30 missed days always counts, but is nothing special', () => {
  const isLongAway = (land, on) => { const at = advanceTo(land, on); return wasLongAway(at) && !at.entries.some((e) => e.date === on && e.growth); };
  const save = walk(Array(20).fill(10000)); // the last steps are on day 19, so 30 days are missed on day 50
  const back = (n, steps, from = save) => enterSteps(from, day(n), steps);
  same([1, 2999].map((steps) => growthOn(back(49, steps), 49)), [null, null], 'after 29 missed days the 30% still holds');
  same([growthOn(back(50, 0), 50), isLongAway(back(50, 0), day(50))], [null, true], 'no steps are no comeback');
  const sizes = [1, 2999, 10000, 90000].map((steps) => growthOn(back(50, steps), 50).size);
  same(sizes, [0.3, 0.3, 0.5, 0.5], 'as large as on any other repair day');
  for (const steps of [1, 90000]) {
    const now = back(50, steps);
    same([stages(now, 50).length, stages(now, 50).at(-1)], [21, 'healthy'], 'everything is still there');
    same([isLongAway(now, day(50)), sumUp(now, day(50)).streak, sumUp(now, day(50)).away, timeline(now, day(50)).at(-1).few], [false, 1, 0, false]);
  }
  same(growthOn(back(51, 100, back(50, 100)), 51), null, 'the day after, the 30% holds again');
  same(landToday(back(50, 10000, back(50, 100)), day(50)).at(-1).spots, landToday(back(50, 10000), day(50)).at(-1).spots, 'an update moves nothing');
  // Resting changes nothing about it.
  const rested = pauseToday(save, day(50));
  same([isLongAway(rested, day(51)), growthOn(back(51, 100, rested), 51).size], [true, 0.3]);
  // What the app says and shows.
  const before = todayOf(save, day(50)), few = todayOf(back(50, 800), day(50));
  same([before.needed, few.counts, few.beaten, todayOf(save, day(49)).needed], [1, true, false, 3000]);
  for (const steps of [1, 800, 2999, 10000]) {
    const plan = planCount(todayOf(back(50, steps), day(50)));
    same([plan.flame > 0.5, plan.flame < plan.end, plan.plus < Infinity, plan.stepsAt(plan.end)], [true, true, steps >= 10000, steps], `${steps} steps`);
  }
});

test('A land is never lost, however long someone stays away', () => {
  for (const seed of [8, 150]) {
    const old = walk(Array(40).fill(5000), newSave(seed));
    const plain = (save, n) => landToday(save, day(n)).map(({ stage, neglect, hurt, scar, ...thing }) => thing);
    const tilesOf = (save, n) => createLandscape(seed, landToday(save, day(n)), clearedToday(save, day(n))).tiles;
    for (const away of [29, 30, 31, 50, 300]) {
      const n = 40 + away;
      same(stages(old, n), Array(40).fill('ruins'), `${away} days: ruins`);
      const save = enterSteps(old, day(n), 5000);
      same(plain(save, n).slice(0, 40), plain(old, n), `${away} days: nothing is gone or moved`);
      const [before, after] = [tilesOf(old, n), tilesOf(save, n)];
      same([...before.keys()].every((key) => after.has(key)), true, 'every tile kept');
      same(stages(enterSteps(save, day(n), 0), n), Array(40).fill('ruins'), 'taking the steps back brings the ruins back');
      const { save: later, last } = comeBack(save, n + 1);
      same(plain(later, last).slice(0, 40), plain(old, n), `${away} days: nor at the end of the repair days`);
    }
  }
});

test('What an older version has cleared stays as it is, and is grown over again', () => {
  const closed = advanceTo(walk(Array(30).fill(5000), newSave(8)), day(31));
  const bare = [...new Map(closed.land.flatMap(({ tiles }) => tiles).map((tile) => [String(tile), tile])).values()];
  let save = { ...closed, land: [], cleared: bare };
  for (let n = 62; n < 72; n++) save = enterSteps(save, day(n), 5000);
  const { tiles } = createLandscape(8, landToday(save, day(71)), clearedToday(save, day(71)));
  same(bare.every(([x, z]) => tiles.has(tileKey(x, z))), true, 'every tile kept');
  same(landToday(save, day(71)).length, 10);
  same(landToday(save, day(71))[0].kind, 'settlement', 'begun with a camp');
});
test('On a small land everything fades nearly together', () => {
  const save = walk(Array(5).fill(5000));
  same(stages(save, 7), Array(5).fill('dim'), '2 missed days');
  same(stages(save, 16), Array(5).fill('weeds'), '11 missed days');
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

const refused = (run, words) => {
  try { run(); } catch (error) { if (error.forUser && error.message.includes(words)) return; throw error; }
  throw new Error('should have been refused: ' + words);
};

test('A backup brings back exactly the same land, in every kind of land', () => {
  for (const seed of [3, 4, 6, 7, 14, 118]) {
    const save = walk(Array(60).fill(6000), newSave(seed, natureOf(seed)));
    const found = unpack(pack(save, { made: day(59), test: false }), { today: day(80), test: false });
    same(found, { save, made: day(59) });
  }
  // Some apps add a mark or an empty line.
  const save = walk([5000]);
  same(unpack('\uFEFF' + pack(save, { made: day(0), test: false }) + '\r\n', { today: day(0), test: false }).save, save);
});

test('Backups of older versions can still be opened', () => {
  const { nature, ...old } = { ...walk(Array(20).fill(6000), newSave(77, null)), version: 3 };
  const { save } = unpack(pack(old, { made: day(19), test: false }), { today: day(19), test: false });
  same([save.version, save.land, save.entries], [7, old.land, old.entries]);
});

test('Damaged, strange, newer and test files are refused, with a reason', () => {
  const save = walk([5000, 6000, 7000]);
  const text = pack(save, { made: day(2), test: false });
  const open = (file, test = false) => () => unpack(file, { today: day(2), test });
  for (const other of ['', 'hello', '{}', 'null', '[1]', '{"app":"other"}']) refused(open(other), 'not a Wildstep backup');
  refused(open(text.slice(0, -40)), 'damaged');
  refused(open(text.replace('6000', '6001')), 'damaged');
  refused(open(pack({ ...save, seed: 'x' }, { made: day(2), test: false })), 'damaged');
  refused(open(pack({ ...save, land: [{}] }, { made: day(2), test: false })), 'damaged');
  refused(open(pack({ ...save, version: 8 }, { made: day(2), test: false })), 'newer version');
  refused(open(text.replace('"format":1', '"format":2')), 'newer version');
  refused(open(pack(save, { made: day(2), test: true })), 'test mode');
  same(open(text, true)().save, save, 'a real one opens in test mode');
});

test('Opening a backup keeps the land from before, and going back returns it', () => {
  const [mine, wrong, right] = [walk([5000, 6000], newSave(1)), walk([4000], newSave(2)), walk([7000], newSave(3))];
  const storage = pretendStorage({ a: JSON.stringify(mine), day: day(1), other: 'untouched' });
  const vault = createVault('a', 'day', storage);
  same([vault.lastBackup(), vault.before()], [null, null]);
  vault.noteBackup(day(1));
  vault.open({ save: wrong, made: day(0) });
  same([vault.land(), vault.before(), vault.lastBackup(), storage.items.day], [wrong, mine, day(0), day(0)]);
  vault.open({ save: right, made: day(0) });
  same([vault.land(), vault.before()], [right, mine], 'after a second file');
  vault.goBack();
  same([vault.land(), vault.before(), vault.lastBackup(), storage.items.day], [mine, right, day(1), day(1)], 'back');
  vault.open({ save: wrong, made: day(0) });
  same(vault.before(), mine, 'mine is kept again');
  storage.items.a = JSON.stringify(walk([4000, 5000], newSave(2)));
  vault.open({ save: right, made: day(0) });
  same(vault.before().entries.length, 2, 'a land that was walked on is kept');
  same(storage.items.other, 'untouched');
  storage.items.a = JSON.stringify(newSave(9));
  same(vault.lastBackup(), null, 'another land has no backup yet');
  same(factsOf(mine).active, 2);
});

test('A new backup is due after two weeks, but only if there is something new', () => {
  const save = walk(Array(10).fill(6000));
  same([14, 15].map((n) => isDue(save, null, day(n))), [false, true], 'never made one');
  same([18, 19].map((n) => isDue(save, day(4), day(n))), [false, true], 'made one on day 4');
  same(isDue(save, day(9), day(200)), false, 'nothing new since');
  same(isDue(newSave(1), null, day(200)), false, 'an empty land');
  same(isDue(save, day(40), day(12)), false, 'a clock that was wrong');
});

test('The statistics add up steps, days and streaks', () => {
  same(sumUp(newSave(1), day(0)), null, 'nothing yet');
  let save = walk([4000, 6000, 8000]);
  save = walk([5000, 5000, 5000, 5000], save, 5); // days 3 and 4 are missed
  save = enterSteps(save, day(9), 100); // too few to count, but they are in the totals
  const sums = sumUp(save, day(9));
  same([sums.first, sums.steps, sums.km, sums.highest], [day(0), 38100, 28.575, 8000]);
  same([sums.active, sums.neglected, sums.paused, sums.left], [7, 2, 0, 30]);
  same([sums.streak, sums.longest], [4, 4], 'today is not over yet');
  same([sums.beaten, sums.away, sumUp(save, day(12)).away], [2, 0, 3], 'records beaten, and neglect in a row');
  const later = sumUp(save, day(10));
  same([later.streak, later.neglected], [0, 3], 'a day too small breaks a streak');
  same(sumUp(walk([5000, 5000]), day(2)).streak, 2, 'today does not count before its steps are in');
});

test('The heartbeat weakens day by day and recovers together with the land', () => {
  const save = walk(Array(30).fill(6000)); // the last steps are on day 29
  same(pulseOf(newSave(1), day(3)), 0, 'nothing yet');
  same([30, 31, 32, 36].map((n) => pulseOf(save, day(n))), [0, 1, 2, 6], 'today is not over yet');
  same(pulseOf(pauseDays(save, 30, 5), day(35)), 0, 'rest does no harm');
  for (const [away, most] of [[1, 1], [5, 5], [9, 9], [12, 12], [29, 29], [50, 30], [200, 30]]) {
    let again = save;
    const beats = [];
    for (let n = 30 + away; n < 34 + away; n++) { again = enterSteps(again, day(n), 6000); beats.push(pulseOf(again, day(n))); }
    same(beats, [1, 2, 3, 4].map((done) => Math.max(0, most - done)), `${away} days away`);
  }
});

test('The rings breathe in for four seconds and out for six', () => {
  same([0, 2, 4, 7, 10].map((time) => Math.round(lungs(time) * 1000) / 1000), [0, 0.5, 1, 0.5, 0]);
});

test('The graph of Mood keeps its height on rested days and falls to the floor on neglected ones', () => {
  let save = walk([4000, 8000]);
  save = pauseDays(save, 2, 1);
  save = enterSteps(save, day(4), 2000); // day 3 is missed
  same(levelsOf(timeline(save, day(4))).slice(-6), [0, 0.5, 1, 1, 0, 0.25]);
});

test('The timeline compares each day with the day before', () => {
  let save = walk([5000, 6000, 4000]);
  save = pauseDays(save, 3, 2);
  save = enterSteps(save, day(5), 3000); // after a rest any steps are more
  save = enterSteps(save, day(7), 100); // day 6 is missed, day 7 is too small
  const moods = timeline(save, day(7));
  same(moods.map(({ look }) => look), [...Array(7).fill('none'), 'more', 'more', 'less', 'rest', 'rest', 'more', 'neglect', 'more']);
  same(moods.map(({ few }) => few).lastIndexOf(true), 14, 'too few steps');
  same(MOOD_LINES.few.includes(moods[14].line), true);
  same([moods[0].word, moods[0].line], ['Unplugged', 'Offline.']);
  same(timeline(save, day(8)).at(-1), moods.at(-1), 'today is not there before its steps are');
  same(timeline(newSave(1), day(0)), []);
  same(timeline(walk([5000]), day(0)).length, 15, 'the first day');
});

test('Each day keeps its line, and all lines come before one returns', () => {
  const save = walk(Array.from({ length: 60 }, (_, i) => 5000 + i));
  const lines = Array.from({ length: 4 }, (_, i) => timeline(save, day(14 + 15 * i))).flat();
  same(new Set(lines.slice(0, 20).map(({ line }) => line)).size, 20);
  same(new Set(lines.slice(20, 40).map(({ line }) => line)).size, 20);
  same(lines.some(({ line }, i) => line === lines[i - 1]?.line), false, 'never twice in a row');
  same(timeline(save, day(20)).slice(0, 5), timeline(save, day(16)).slice(4, 9), 'the same a few days later');
  // No word belongs to two moods.
  const words = Object.values(MOOD_WORDS).flat(2);
  same(new Set(words).size, words.length);
  same(Object.entries(MOOD_LINES).map(([, list]) => list.length), [20, 20, 20, 20, 4]);
  // The longer it lasts, the stronger the word.
  same(timeline(walk([5000]), day(23)).map(({ strength }) => strength), [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2]);
});

test('Today follows the rules', () => {
  const save = walk(Array(15).fill(10000));
  const at = (steps) => todayOf(enterSteps(save, day(15), steps), day(15));
  same([at(800).needed, at(800).average, at(800).counts], [3000, 10000, false]);
  same([at(2999).counts, at(3000).counts], [false, true]);
  same([at(9999).beaten, at(10000).beaten, at(12000).beaten], [false, true, true]);
  same(todayOf(newSave(1), day(0)).first, true);
  same([todayOf(walk([200]), day(0)).counts, todayOf(walk([200]), day(0)).average], [true, null], 'the first day always counts');
  same(todayOf(pauseToday(save, day(15)), day(15)).rested, true);
});

test('The number of today rolls on without standing still, and lights the fire in time', () => {
  const save = walk(Array(15).fill(10000));
  const planFor = (steps) => planCount(todayOf(enterSteps(save, day(15), steps), day(15)));
  for (const steps of [1, 800, 2999, 3000, 6200, 9999, 10000, 11400, 18600, 60000, 200000]) {
    const plan = planFor(steps);
    let before = 0;
    for (let t = 1; t < plan.end - 0.5; t += 0.1) {
      const p = plan.now(t);
      if (!(p > before)) throw new Error(`${steps} steps: it stands still after ${t.toFixed(1)} seconds`);
      before = p;
    }
    same([plan.stepsAt(0), plan.stepsAt(plan.end)], [0, steps]);
    same([plan.flame < Infinity, plan.plus < Infinity], [steps >= 3000, steps >= 10000], `${steps} steps`);
    if (steps >= 3000) same(Math.abs(plan.stepsAt(plan.flame) - 3000) <= 60, true, 'the fire lights at the streak');
    if (steps >= 10000) same([Math.abs(plan.stepsAt(plan.plus) - 10000) <= 60, plan.flame < plan.plus, plan.plus <= plan.end], [true, true, true], 'the roar comes at the average');
    if (plan.end > 21) throw new Error(`${steps} steps take too long`);
  }
  // Without an average there is a fire, but no roar. Without steps nothing counts up.
  const first = planCount(todayOf(walk([200]), day(0)));
  same([first.flame < first.end, first.plus, first.stepsAt(first.end)], [true, Infinity, 200]);
  for (const still of [save, pauseToday(save, day(15))]) same(planCount(todayOf(still, day(15))).share, 0);
});

test('The fireworks count through every record, and end with the real numbers', () => {
  const showOf = (steps) => { const all = sumUp(walk(steps), day(steps.length - 1)); return { all, plan: planShow(all) }; };
  const many = Array.from({ length: 90 }, (_, i) => 3000 + i * 50);
  for (const steps of [[5000], [5000, 7000], [5000, 7000, 6000, 9000, 9000], many]) {
    const { all, plan } = showOf(steps);
    same(all.records.at(-1), all.highest, 'the last record is the highest count');
    let before = 0;
    for (let t = 0; t <= plan.settled; t += 0.05) {
      const { highest } = plan.shownAt(t);
      if (highest < before) throw new Error('the number went back');
      before = highest;
    }
    same(plan.shownAt(0), { highest: 0, beaten: 0 });
    for (const t of [plan.bang, plan.settled]) same(plan.shownAt(t), { highest: all.highest, beaten: all.beaten });
    same(plan.strands, Math.min(60, all.beaten), 'one strand for each time beaten');
    same(plan.bang < 8, true, 'no long wait, however many records');
  }
});

test('The ring closes only while the current streak is the longest one', () => {
  const closes = (steps, on) => planShow(sumUp(walk(steps), day(on))).closes < Infinity;
  same(closes([5000], 0), true, 'from the very first day');
  same(closes([5000, 5000, 5000], 2), true);
  same(closes([5000, 5000, 5000, null, 5000], 4), false);
  same(closes([5000, 5000, null, 5000, 5000], 4), true, 'caught up');
  same(closes([5000, 5000], 6), false, 'after the streak has ended');
});

test('Records play again on the same day for a new record, or when the ring closes', () => {
  const at = (record, streak, longest) => levelOf(record, { streak, longest });
  same([at(false, 2, 9), at(false, 9, 9), at(true, 2, 9), at(true, 9, 9), at(false, 0, 0)], [0, 1, 2, 3, 0]);
});

test('The fireworks can be drawn at any moment, in any size', () => {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  const homes = { streak: [30, 190], longest: [310, 190] };
  const years = Array.from({ length: 90 }, (_, i) => 3000 + i * 50);
  for (const [steps, on] of [[[5], 0], [[5000, 7000, null, 6000], 3], [[5000, 7000], 9], [years, 89]]) {
    const plan = planShow(sumUp(walk(steps), day(on)));
    for (const [w, h] of [[340, 219], [370, 236]]) for (let t = 0; t <= plan.settled + 5; t += 0.45) drawFireworks(c, w, h, plan, t, homes);
  }
});

test('The fire plays once a day, and again when the streak or the average is newly reached', () => {
  let kept = null;
  const opens = (now) => { const plays = playsAgain(kept, now); if (plays) kept = now; return plays; };
  // Too few, still too few, the streak, back to too few and up again, the average, more, and the next day.
  const days = ['5 a 0', '5 a 0', '5 a 1', '5 a 0', '5 a 1', '5 a 2', '5 a 2', '5 a 1', '5 b 0', '6 b 0'];
  same(days.map(opens), [true, false, true, false, false, true, false, false, true, true]);
  same([playsAgain('5 a', '5 a 0'), playsAgain('5 a', '5 b 0')], [false, true], 'kept by an older version');
});

test('Today has a sentence for every kind of day', () => {
  const save = walk(Array(15).fill(10000));
  const says = (land, on) => wordsOfToday(todayOf(land, day(on)), sumUp(land, day(on))?.streak ?? 0).map((piece) => (typeof piece === 'string' ? piece : piece[1])).join('');
  const at = (steps) => says(enterSteps(save, day(15), steps), 15);
  const need = 'You need at least 3000 steps to keep the streak of 15 alive.';
  same([says(save, 15), at(800)], [need, need]);
  same(says(save, 17), 'You need at least 3000 steps today to start a new streak.');
  same(at(6200), 'You\'ve kept the streak alive by banking at least 3000 steps. It\'s now up to 16.');
  same(at(12000), 'You\'ve banked enough to beat your rolling average of 10000 steps.');
  same([says(walk([200]), 0), says(enterSteps(save, day(17), 5000), 17)], Array(2).fill('That was day one of a new streak.'));
  same(says(save, 45), 'You need at least 1 step today to start a new streak.', 'after a long time away');
  same(says(enterSteps(save, day(45), 200), 45), 'That was day one of a new streak.');
  same(says(pauseToday(save, day(15)), 15), 'Today, you rest. Today, you do you.\nThe world can wait.');
});

test('Older and newer backups are told apart', () => {
  const now = walk([5000, 6000, 7000]);
  same(compareLands(now, now), 'same');
  same(compareLands(walk([5000, 6000]), now), 'older');
  same(compareLands(walk([5000, 6000, 7000, 100]), now), 'newer');
  same(compareLands(walk([5000, 6000, 500]), now), 'older', 'from earlier on the same day');
  same(compareLands(walk([5000, 6000, 7000], newSave(2)), now), 'level', 'another land');
});

// Pauses these days, one after another.
const pauseDays = (save, from, count) => Array.from({ length: count }).reduce((s, _, i) => pauseToday(s, day(from + i)), save);

test('On a paused day nothing grows and nothing decays', () => {
  const save = walk(Array(25).fill(6000));
  const rested = pauseDays(save, 25, 30);
  same(landToday(rested, day(55)), landToday(save, day(25)), 'healthy after 30 days');
  same(stages(rested, 56).some((stage) => stage === 'dim'), true, 'decay goes on after a missed day');
  // A neglected land stays as it is.
  const weeds = stages(save, 36);
  same(weeds.includes('weeds'), true);
  same(stages(pauseDays(save, 36, 10), 46), weeds, 'neglected');
  // What grows afterwards grows as usual.
  same(landToday(enterSteps(rested, day(55), 6000), day(55)).length, 26);
  same(usualSteps(rested, day(55)), 6000, 'the usual does not change');
});

test('The last button pressed before midnight counts', () => {
  const walked = walk([5000, 6000, 7000, 8000]);
  const paused = pauseToday(walked, day(3), 8000);
  same([landToday(paused, day(3)).length, paused.entries.at(-1).steps], [3, 0], 'steps, then pause');
  same(pausesOn(paused, day(3)), { isPaused: true, left: 29, renews: day(365), begun: true });
  const again = enterSteps(paused, day(3), 8000);
  same(landToday(again, day(4)), landToday(walked, day(4)), 'pause, then steps: the same thing in the same place');
  same(pausesOn(again, day(3)).left, 30, 'the pause day is back');
  same(landToday(enterSteps(enterSteps(paused, day(3), 100), day(3), 8000), day(4)), landToday(walked, day(4)), 'too few steps in between');
  same(landToday(enterSteps(paused, day(3), 100), day(5)).some(({ stage }) => stage === 'dim'), true, 'too few steps end the pause');
  // Once it is locked only what is needed stays.
  same(advanceTo(paused, day(4)).entries.at(-1), { date: day(3), steps: 0, growth: null, paused: true });
  fails(() => pauseToday(advanceTo(paused, day(4)), day(3)), 'a locked day');
});

test('There are 30 pause days a year, counted from the first day', () => {
  fails(() => pauseToday(newSave(1), day(0)), 'a pause before the first steps');
  fails(() => pauseToday(walk([5000]), day(0)), 'a pause on the first day');
  const spent = pauseDays(walk([5000]), 1, 30);
  same(pausesOn(spent, day(31)), { isPaused: false, left: 0, renews: day(365), begun: true });
  fails(() => pauseToday(spent, day(31)), 'a 31st pause day');
  same(pauseToday(spent, day(30)).entries.length, 31, 'pressing it twice uses one day');
  same([pausesOn(spent, day(364)).left, pausesOn(spent, day(365)).left], [0, 30], 'new ones after a year');
  same(pausesOn(pauseToday(spent, day(365)), day(365)).left, 29);
});

test('A pause does not break a streak or lower an average', () => {
  let save = pauseDays(walk([7000, 7000, 7000, 7000]), 4, 3);
  save = walk([7000, 7000, 7000], save, 7);
  const sums = sumUp(save, day(9));
  same([sums.longest, sums.streak, todayOf(save, day(10)).average, sums.active, sums.neglected], [7, 7, 7000, 7, 0]);
  same([sums.paused, sums.left], [3, 27]);
  same(sumUp(walk([7000], pauseDays(walk([7000]), 2, 1), 3), day(3)).longest, 1, 'a missed day before it still breaks one');
  same(sumUp(pauseDays(walk([7000, 7000]), 2, 2), day(4)).streak, 2, 'still going after a pause');
  same(isDue(pauseDays(walk([5000]), 1, 20), day(0), day(20)), false, 'pauses alone need no backup');
});

test('Landmarks are reached one by one, and the bar starts again at each', () => {
  const list = [{ km: 3, name: 'Pond' }, { km: 6, name: 'Hill' }, { km: 12, name: 'Moonbase' }];
  const at = (steps) => landmarksOf(walk(steps), day(9), list);
  same(landmarksOf(newSave(1), day(0), list), { reached: [], current: list[0], left: 3, toGo: 3, share: 0 });
  same([at([2000]).share, at([2000]).toGo], [0.5, 1.5], 'half way');
  const next = at([2000, 2000, 6000]); // 7.5 km
  same([next.reached.map(({ name, date }) => [name, date]), next.current.name, next.left], [[['Pond', day(1)], ['Hill', day(2)]], 'Moonbase', 1]);
  same([next.share, next.toGo], [0.25, 4.5]);
  same([at([20000]).current, at([20000]).share, at([20000]).reached.length], [null, 1, 3], 'all in one day');
  same([daysTo(7.5, 5000), daysTo(0.1, 5000), daysTo(5, null)], [2, 1, null], 'no average on day one');
});

test('Every landmark has a name and a text, from near to far, and none says "walk"', () => {
  same(LANDMARKS.length, 65);
  LANDMARKS.forEach(({ km, name, text }, i) => {
    same(km > (LANDMARKS[i - 1]?.km ?? 0) && name.length > 3 && text.length > 20 && text.length < 110, true, `number ${i + 1}`);
    same(/walk|you've|you did/i.test(name + text), false, `words of number ${i + 1}`);
    same([/^The /.test(name), /[[\]{}]/.test(withColours(text).flat().join(''))], [false, false], `name and brackets of number ${i + 1}`);
  });
});

test('Pages begin at the latest one, and the arrows stop at both ends', () => {
  const [place, back, forward] = ['div', 'button', 'button'].map((kind) => document.createElement(kind));
  const pages = setUpPages({ place, back, forward });
  const now = () => [[...place.children].findIndex((page) => page.classList.contains('on')), back.disabled, forward.disabled];
  const fresh = (count) => Array.from({ length: count }, () => document.createElement('div'));
  pages.fill(fresh(3));
  same(now(), [2, false, true], 'the latest');
  back.click();
  same(now(), [1, false, false]);
  back.click();
  back.click();
  same(now(), [0, true, false], 'the first');
  forward.click();
  same(now(), [1, false, false]);
  pages.fill(fresh(1));
  same(now(), [0, true, true], 'only one');
  const all = Array.from({ length: 64 }, (_, i) => paceOf(i)).reduce((sum, pause) => sum + pause, 0);
  same(all < 5000, true, 'holding goes past all of them in a few seconds');
});

test('A record is more steps than on any day before, and the first day is none', () => {
  same(isRecord(walk([5000]), day(0)), false, 'the first day');
  same([7000, 7001].map((steps) => isRecord(walk([5000, 7000, steps]), day(2))), [false, true], 'as many is not more');
  same(isRecord(walk([5000, 7000]), day(2)), false, 'nothing banked today');
  same(sumUp(walk([5000, 7000, 7001]), day(2)).beaten, 2, 'as in Records');
});

test('A bold word at the end of a text never stands alone, and plain words fill their lines', () => {
  const ends = (...pieces) => keepEndTogether(pieces).map((piece) => (typeof piece === 'string' ? piece : piece[1])).join('').replace(/\u00a0/g, '_');
  same(ends('Preserving your shoes in mint condition.'), 'Preserving your shoes in mint condition.');
  same(ends('Add more or rest before ', ['time', '23:59'], '.'), 'Add more or rest before_23:59.');
  same(ends('So enter your ', ['steps', 'steps'], ' here.'), 'So enter your steps here.');
  same(ends('Since day one (', ['time', 'May 1, 2027'], ').'), 'Since day one (May 1, 2027).');
  same(ends('Banked.\nBy ', ['time', '23:59'], '.'), 'Banked.\nBy_23:59.');
  same([ends(''), ends('Short.'), ends()], ['', 'Short.', '']);
});

test('Every pop-up tells a fact, and only offers what is possible', () => {
  const factOf = ({ fact }) => fact.flatMap((piece) => (typeof piece === 'string' ? piece : piece[1])).join('').replace(/\s/g, ' ');
  const date = '1 May 2027';
  const all = [
    POPUPS.banked(6200), POPUPS.newRecord(9000), POPUPS.resting(3), POPUPS.tooLow(true, true), POPUPS.landmark(LANDMARKS[0]), POPUPS.holdOn(50000),
    POPUPS.noRestLeft(date), POPUPS.notYet(), POPUPS.invalid(200000), POPUPS.newDay(), POPUPS.failed('It broke.'), POPUPS.alreadyLocked(),
  ];
  for (const message of all) {
    same([factOf(message).endsWith('.'), /  |undefined|\bwalk/i.test(factOf(message) + (message.voice ?? ''))], [true, false], message.title);
  }
  same(factOf({ fact: POPUPS.landmark({ name: 'Pond', km: 3.04, text: 'Small.' }).name }), 'Pond, 3 km.');
  same(withColours('Dug in [1930] in {Oz}, [2 km] deep.'), ['Dug in ', ['time', '1930'], ' in ', ['place', 'Oz'], ', ', ['time', '2 km'], ' deep.'], 'times, distances and places are coloured');
  same(factOf(POPUPS.banked(1)), '1 step banked. You can update them until 23:59.');
  same(factOf(POPUPS.resting(1)), 'Nothing lost, nothing gained. 1 rest day left. You can still bank steps today.');
  same([[true, true], [false, false]].map((both) => factOf(POPUPS.tooLow(...both))), [
    'Your steps are banked, but your streak will break. Nothing will grow and decay may begin to set in. Add more or rest before 23:59.',
    'Your steps are banked, but nothing will grow and decay may begin to set in. Add more before 23:59.',
  ]);
  same(factOf(POPUPS.noRestLeft(date)), `You have 0 rest days left. New ones arrive on ${date}.`);
});
test('A full browser store changes nothing', () => {
  const storage = pretendStorage({ a: JSON.stringify(walk([5000])) });
  const was = storage.items.a;
  const full = { getItem: (key) => storage.getItem(key), removeItem: (key) => storage.removeItem(key), setItem() { throw new Error('full'); } };
  fails(() => createVault('a', null, full).open({ save: walk([4000], newSave(2)), made: day(0) }), 'a full store');
  same(storage.items.a, was);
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
  // The last one lay in ruins for a while, and then grew for another half a year.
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
    if (lakes[0] < (save.nature.main === 'lakes' ? 50 : 12)) throw new Error(`The largest lake has only ${lakes[0]} tiles`);
  }
});

test('Lakes have bays and headlands, and are no rectangles', () => {
  // Without the care for their shape, a quarter of them are.
  const lakes = Array.from({ length: 14 }, (_, i) => walk(Array(80).fill(8000), newSave(i + 1)))
    .flatMap((save) => findLakes(landToday(save, day(79)))).filter((lake) => lake.length >= 6);
  const boxes = lakes.filter((lake) => boxShare(lake) >= 0.7).length;
  if (lakes.length < 15 || boxes / lakes.length > 0.05) throw new Error(`${boxes} of ${lakes.length} lakes are rectangles`);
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
    if (towns.length > placesIn(save.seed, save.nature).most) throw new Error(`${towns.length} settlements`);
    if (towns.filter((t) => t.level === CITY).length > 2) throw new Error('Too many cities');
    if (towns[0].buildings < 25) throw new Error('No large place after a year');
  }
  same(cities > 0, true, 'some land has a city');
});

test('Lands differ in how many places they have, and how large those become', () => {
  for (const pattern of Object.keys(PLACES)) {
    const seeds = Array.from({ length: 300 }, (_, seed) => seed).filter((seed) => natureOf(seed).places === pattern).slice(0, 2);
    same(seeds.length, 2, pattern);
    for (const seed of seeds) {
      const save = walk(Array(365).fill(6000), newSave(seed));
      const towns = findTowns(landToday(save, day(364)));
      const [first, second] = towns.map((town) => town.buildings);
      const told = `${pattern}, seed ${seed}: ${towns.map((town) => town.buildings)}`;
      console.log(told);
      if (towns.length > PLACES[pattern].most) throw new Error(`too many places: ${told}`);
      if (!PLACES[pattern].joins && towns.some((town) => town.members.length > 1)) throw new Error(`places have merged: ${told}`);
      const fits = { metropolis: first > second * 1.8, twins: second > first * 0.45, towns: second > first * 0.4, town: second < first * 0.8, villages: first < 60 && towns.length > 6 }[pattern];
      if (!fits) throw new Error(told);
    }
  }
  // A land from before this keeps its pattern too, and it is the one its seed gives.
  const { places, ...older } = natureOf(12);
  same(placesIn(12, older), PLACES[places]);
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

test('Roads run in long bends, and leave fields and trees alone', () => {
  let [all, sharp] = [0, 0];
  for (const save of years) {
    const { roads, roadLines, tileAt, props } = createLandscape(save.seed, landToday(save, day(364)), [], save.nature);
    const trees = props.filter(({ model }) => /^(redwood|sequoia|pine|spruce|larch|round|oak|willow|birch|poplar)/.test(model));
    for (const tile of roads) {
      const lines = roadLines(tile);
      if (lines.length === 1) {
        const [[ax, az], [bx, bz]] = [lines[0][0].along, lines[0].at(-1).along];
        all++;
        if (ax * bx + az * bz < 0.5) sharp++; // it turns by more than 60 degrees within one tile
      }
      for (const { x, z, along: [dx, dz] } of lines.flat()) {
        if (Math.hypot(x - tile.x, z - tile.z) > 1.2) throw new Error(`seed ${save.seed}: the road at ${tile.x},${tile.z} strays`);
        for (const side of [-0.2, 0.2]) {
          const [px, pz] = [x - dz * side, z + dx * side];
          const under = tileAt(Math.round(px), Math.round(pz));
          if (!under) throw new Error(`seed ${save.seed}: the road at ${tile.x},${tile.z} hangs over the edge`);
          if (under.crop && 0.5 - Math.max(Math.abs(px - under.x), Math.abs(pz - under.z)) > 0.1) throw new Error(`seed ${save.seed}: the road at ${tile.x},${tile.z} runs over a field`);
        }
        const tree = trees.find((prop) => Math.hypot(prop.x - x, prop.z - z) < 0.2);
        if (tree) throw new Error(`seed ${save.seed}: ${tree.model} on the road at ${tile.x},${tile.z}`);
      }
    }
  }
  console.log(`${sharp} of ${all} tiles of road turn sharply`);
  if (sharp > all * 0.07) throw new Error(`${sharp} of ${all} tiles of road turn sharply`);
});

test('Lanes lead to most farms, and older lands get them as they grow', () => {
  const seeds = Array.from({ length: 60 }, (_, seed) => seed).filter((seed) => natureOf(seed).main === 'farmland').slice(0, 2);
  const reached = (things) => {
    const roads = new Set(things.flatMap(({ road = [] }) => road.map((tile) => tileKey(...tile))));
    const farms = things.filter(({ kind }) => kind === 'farm');
    const near = farms.filter(({ spots, fields }) => [...spots, ...fields].some(([x, z]) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => roads.has(tileKey(x + dx, z + dz))))));
    return near.length / farms.length;
  };
  for (const seed of seeds) {
    const save = walk(Array(300).fill(6000), newSave(seed));
    const things = landToday(save, day(299));
    if (reached(things) < 0.5) throw new Error(`seed ${seed}: only ${Math.round(reached(things) * 100)}% of the farms`);
    for (const { road = [], lanes = [] } of things) {
      const all = new Set(road.map(String));
      same(lanes.every((tile) => all.has(String(tile))), true, 'a lane is part of the road');
    }
    const strip = ({ lanes, ...thing }) => (lanes ? { ...thing, road: thing.road.filter((tile) => !lanes.some((lane) => String(lane) === String(tile))) } : thing);
    const old = { ...save, land: save.land.map(strip), entries: save.entries.map((entry) => (entry.growth ? { ...entry, growth: strip(entry.growth) } : entry)) };
    const before = reached(landToday(old, day(299)));
    const after = reached(landToday(walk(Array(60).fill(6000), old, 300), day(359)));
    console.log(`lanes, seed ${seed}: ${Math.round(reached(things) * 100)}% of the farms; without ${Math.round(before * 100)}%, and 60 days later ${Math.round(after * 100)}%`);
    if (after < before + 0.15) throw new Error(`seed ${seed}: an older land goes from ${before} to ${after}`);
  }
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

// The kinds that are retired keep working, so that a new kind can be built on them.
const withAll = (run) => () => {
  const kinds = Object.values(ANOMALIES.kinds);
  const before = kinds.map(({ retired }) => retired);
  for (const kind of kinds) kind.retired = false;
  try { run(); } finally { kinds.forEach((kind, i) => { kind.retired = before[i]; }); }
};

test('Retired anomalies come to no land and are not shown, but nothing is lost', () => {
  for (const save of years) same(save.land.some(({ anomaly }) => anomaly), false, 'none in a new land');
  let old;
  withAll(() => { old = walk(Array(120).fill(6000), newSave(101)); })();
  const had = anomaliesOn(old.land);
  same(had.length > 0, true, 'an older land has some');
  const things = landToday(old, day(119));
  same(anomaliesOn(things).length, 0, 'not shown');
  same(createLandscape(101, things, [], old.nature).props.some(({ model }) => model.includes(':')), false, 'not drawn');
  const later = walk(Array(100).fill(6000), old, 120);
  same(anomaliesOn(later.land).slice(0, had.length), had, 'still in the save');
  same(anomaliesOn(later.land).length - had.length <= 1, true, 'no new ones'); // at most the one of the day that was open
  // A land that began without them gets new ones as it grows.
  const began = walk(Array(100).fill(6000), newSave(202));
  withAll(() => same(anomaliesOn(landToday(walk(Array(60).fill(6000), began, 100), day(159))).length > 0, true, 'they come later'))();
});

test('Anomalies are rare, differ between lands, and nothing grows over them', withAll(() => {
  const mixes = [...Array(10)].map((_, seed) => {
    const save = walk(Array(365).fill(6000), newSave((seed + 2) * 101));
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
}));

test('Changing today never moves an anomaly, and bigger days bring more of them', withAll(() => {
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
}));

test('Test mode can add every look of every anomaly, in every stage', withAll(() => {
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
}));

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
      if (wet > 0 !== (kind === 'water' || kind === 'river' || kind === 'sea')) throw new Error(`${kind} at ${x},${z} is ${wet > 0 ? 'wet' : 'dry'}`);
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

test('Ruined islands lie on the ground, and rise again', withAll(() => {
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
}));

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
    const { tiles, tileAt, rift, sea } = createLandscape(save.seed, things, [], save.nature);
    const stream = [...tiles.values()].filter(({ kind }) => kind === 'river');
    if (stream.length < 40) throw new Error(`only ${stream.length} tiles of river`);
    for (const { x, z, kind } of tiles.values()) if (!rift.has(tileKey(x, z)) && !sea.isSea(x, z)) same(river.isWet(x, z), kind === 'river', `${kind} at ${x},${z}`);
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
      const course = courseOf(save.nature);
      if (under.every(({ kind }) => kind === 'river')) same(course.side(ax, az) !== course.side(bx, bz), true, `seed ${save.seed}: the bridge at ${ends} reaches the other bank`);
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
    for (const ends of things.flatMap((t) => t.bridges ?? [])) {
      if (!tilesUnder(ends).some((tile) => rift.has(tileKey(...tile)))) continue;
      const square = course.rift.squareness(ends.slice(0, 2), ends.slice(2));
      if (square < BRIDGES.squareness) throw new Error(`seed ${seed}: the bridge at ${ends} runs along the rift (${square.toFixed(2)})`);
    }
    bridges += props.filter(({ model }) => Object.values(GORGE_STYLES).flat().some((style) => model.startsWith(`bridge-${style}-`))).length;
  }
  if (bridges < 2) throw new Error(`only ${bridges} bridges over 6 rifts`);
  const straight = riftOf({ x: 0, z: 0, angle: 0, half: 2, steps: 30, luck: 1, waves: [] }); // it runs along x
  same([straight.squareness([0, -4], [0, 4]), straight.squareness([-4, 4], [4, 4]), straight.squareness([0, 3], [0, 4])], [1, 0, 0], 'across, along, and on one side');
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

const seaSeeds = Array.from({ length: 400 }, (_, seed) => seed).filter((seed) => natureOf(seed).sea);
const someOfEach = Object.keys(SEA.coasts).flatMap((coast) => seaSeeds.filter((seed) => natureOf(seed).sea.coast === coast).slice(0, 2));

test('About half of all lands have a sea, never with a rift, and never at the top', () => {
  if (seaSeeds.length < 165 || seaSeeds.length > 235) throw new Error(`${seaSeeds.length} of 400 lands have a sea`);
  let mouths = 0;
  const kinds = {};
  const sides = [0, 0, 0];
  for (const seed of seaSeeds) {
    const { river: plan, rift, sea: own } = natureOf(seed);
    const [river, sea] = [riverOf(plan), seaOf(own)];
    same(rift, null, `seed ${seed}: rift`);
    const turned = (own.angle - Math.PI / 4) * 180 / Math.PI;
    if (Math.abs(turned) > 86) throw new Error(`seed ${seed}: sea at the top`);
    sides[turned < -28 ? 0 : turned < 28 ? 1 : 2]++;
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) if (Math.hypot(x, z) < 7 && sea.has(tileKey(x, z))) throw new Error(`seed ${seed}: beach at ${x},${z}`);
    // A river that gets there ends a little way out, and no other one touches the sea.
    if (plan.main.ends !== undefined) mouths++;
    let far = 0;
    for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) if (river.isWet(x, z)) far = Math.max(far, sea.inside(x, z));
    if (far > 6) throw new Error(`seed ${seed}: a river ${far} out at sea`);
    kinds[own.coast] = (kinds[own.coast] ?? 0) + 1;
  }
  if (mouths < seaSeeds.length * 0.3) throw new Error(`only ${mouths} rivers reach the sea`);
  for (const coast of Object.keys(SEA.coasts)) if (!(kinds[coast] > seaSeeds.length * 0.12)) throw new Error(`too few with ${coast}: ${kinds[coast]}`);
  if (Math.min(...sides) < seaSeeds.length * 0.2) throw new Error(`uneven sides: ${sides}`);
});

const FROZEN = { cliffs: 817062, fjord: 796813, islands: 798834 }; // never change these
test('The coast of a saved sea never changes', () => {
  const sea = seaOf({ coast: 'beach', angle: 0.9, away: 11, waves: [[4, 60, 1], [1, 22, 2], [0.15, 8, 3]], luck: 12345 });
  const coast = Array.from({ length: 81 * 81 }, (_, i) => (sea.isSea((i % 81) - 40, Math.floor(i / 81) - 40) ? i : 0));
  same(coast.reduce((sum, i) => (sum * 31 + i) % 1000003, 7), 484418, 'the coast');
  // Here every place counts, and not only which tiles are sea: the shoreline itself may not move.
  const sumOf = (more) => {
    const own = seaOf({ angle: 0.9, away: 11, waves: [[4, 60, 1], [1, 22, 2], [0.15, 8, 3]], luck: 12345, ...more });
    return Array.from({ length: 81 * 81 }, (_, i) => Math.round(Math.max(-9, Math.min(5, own.inside((i % 81) - 40, Math.floor(i / 81) - 40))) * 100)).reduce((sum, n) => (sum * 31 + n + 1000) % 1000003, 7);
  };
  same({
    cliffs: sumOf({ coast: 'cliffs' }),
    fjord: sumOf({ coast: 'fjord', inlet: { x: 9, z: 12, angle: 4.6, long: 21, half: 2.4, bend: [1.8, 18, 2] } }),
    islands: sumOf({ coast: 'islands', islets: [[14, 17, 2.4, 1.2, 1, 2, 3, 0.6], [5, 24, 1.1, 1.1, 4, 5, 6, 0.3], [22, 8, 3, 1.25, 2, 1, 5, 0.8]] }),
  }, FROZEN, 'the other coasts');
});

test('Islands are few and large, with room for boats around them', () => {
  let count = 0;
  const lands = seaSeeds.filter((seed) => natureOf(seed).sea.coast === 'islands');
  for (const seed of lands) {
    const plan = natureOf(seed).sea;
    const sea = seaOf(plan);
    const names = new Set(plan.islets.map((islet) => islet[8]));
    if (names.size < 1 || names.size > SEA.islets.most) throw new Error(`seed ${seed}: ${names.size} islands`);
    count += names.size;
    for (const [x, z, , , , , , , name] of plan.islets) {
      if (sea.open(x, z) < SEA.islets.channel) throw new Error(`seed ${seed}: an island at the beach`);
      for (const [ox, oz, , , , , , , other] of plan.islets) if (name !== other && Math.hypot(ox - x, oz - z) < SEA.islets.apart) throw new Error(`seed ${seed}: two islands too close`);
    }
  }
  if (count / lands.length < 2.5) throw new Error(`only ${count / lands.length} islands on average`);
});

test('The ground rises to a wall or softly, never with a step in between', () => {
  for (const coast of ['cliffs', 'fjord']) for (const seed of seaSeeds.filter((s) => natureOf(s).sea.coast === coast).slice(0, 4)) {
    const save = walk(Array(150).fill(6000), newSave(seed, natureOf(seed)));
    const { crags, brinkAt, coast: rock, tiles } = createLandscape(seed, landToday(save, day(149)), [], save.nature);
    const drawn = new Set([...crags.values()].flat());
    rock.stations.forEach(({ x, z }, n) => {
      if (n + 1 >= rock.stations.length || !tiles.has(tileKey(Math.round(x), Math.round(z)))) return;
      const next = rock.stations[n + 1];
      if (!tiles.has(tileKey(Math.round((x + next.x) / 2), Math.round((z + next.z) / 2)))) return;
      const low = Math.min(brinkAt(n).rise, brinkAt(n + 1).rise);
      if (low > 0.12 && !drawn.has(n)) throw new Error(`seed ${seed}: a step of ${low} without a wall at ${x},${z}`);
      if (rock.wallAt(x, z) === 0 && brinkAt(n).rise > 0.05) throw new Error(`seed ${seed}: a step of ${brinkAt(n).rise} on the beach at ${x},${z}`);
    });
  }
});

test('A cliff runs on, and opens only for a river, a harbour or where the coast turns away', () => {
  for (const seed of seaSeeds.filter((s) => natureOf(s).sea.coast === 'cliffs')) {
    const { sea, river } = natureOf(seed);
    const { stations } = coastOf(seaOf(sea), river);
    const { wetAt } = riverOf(river);
    const { bays } = placesBy(seaOf(sea), riverOf(river));
    for (let n = 1; n < stations.length; n++) {
      if (stations[n].high >= 0.6 || stations[n - 1].high < 0.6) continue;
      let end = n;
      while (end < stations.length && stations[end].high < 0.6) end++;
      if (end === stations.length) break;
      const gap = stations.slice(n, end);
      if (gap.some(({ x, z }) => wetAt(x, z) > -2 || bays.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 3)) || gap.length * 0.45 > 10) continue;
      throw new Error(`seed ${seed}: a gap of ${gap.length} pieces at ${gap[0].x.toFixed(1)},${gap[0].z.toFixed(1)}`);
    }
  }
});

test('Pillars and arches differ from their neighbours, and stand in open water', () => {
  const kinds = new Set();
  for (const seed of seaSeeds.filter((s) => ['cliffs', 'fjord'].includes(natureOf(s).sea.coast))) {
    const { sea, river } = natureOf(seed);
    const { mainland } = seaOf(sea);
    const { wetAt } = riverOf(river);
    const { stacks } = coastOf(seaOf(sea), river);
    if (sea.coast === 'cliffs' && stacks.length < 4) throw new Error(`seed ${seed}: only ${stacks.length}`);
    const firsts = stacks.filter(({ x, z }, n) => !n || Math.hypot(x - stacks[n - 1].x, z - stacks[n - 1].z) > 4);
    firsts.forEach(({ kind }, n) => { if (n && kind === firsts[n - 1].kind) throw new Error(`seed ${seed}: two of ${kind} in a row`); });
    stacks.forEach(({ kind, x, z, home, scale, stretch }, n) => {
      kinds.add(kind);
      if (mainland(...home) <= 0) throw new Error(`seed ${seed}: ${kind} does not belong to the water`);
      if (![x, z, scale, ...stretch].every(Number.isFinite)) throw new Error(`seed ${seed}: ${kind} is broken`);
      if (kind !== 'buttress' && mainland(x, z) < 0.6) throw new Error(`seed ${seed}: ${kind} on land`);
      if (wetAt(x, z) > -0.5) throw new Error(`seed ${seed}: ${kind} in the river`);
      for (const other of stacks.slice(n + 1)) if (Math.hypot(other.x - x, other.z - z) < 0.55) throw new Error(`seed ${seed}: ${kind} stands in ${other.kind}`);
    });
  }
  same(kinds.size, 10, 'kinds');
  for (const kind of kinds) for (const state of ['', '-ruin']) {
    if (![...modelShape(`sea-${kind}${state}`).attributes.position.array].every(Number.isFinite)) throw new Error(`${kind}${state} is broken`);
  }
});

test('Every coast shows what belongs to it', () => {
  for (const coast of ['cliffs', 'fjord', 'islands']) {
    let [high, isles] = [0, 0];
    for (const seed of seaSeeds.filter((s) => natureOf(s).sea.coast === coast).slice(0, 5)) {
      const save = walk(Array(150).fill(6000), newSave(seed, natureOf(seed)));
      const things = landToday(save, day(149));
      const { tiles, sea, coast: rock, liftOf, props } = createLandscape(seed, things, [], save.nature);
      high += Math.max(0, ...rock.stations.map((station) => station.high)) > 1 ? 1 : 0;
      isles += [...tiles.values()].filter(({ islet }) => islet).length > 3 ? 1 : 0;
      for (let x = -3; x <= 4; x++) for (let z = -3; z <= 4; z++) if (liftOf(x, z) > 0.35) throw new Error(`seed ${seed}: the camp is lifted ${liftOf(x, z)}`);
      // Rock stands only where we can see it. Its low ends may bend around a corner.
      for (const { high: tall, out: [ox, oz] } of rock.stations) if (tall > 1.1 && ox + oz <= 0) throw new Error(`seed ${seed}: rock that faces away`);
      if (coast !== 'islands') for (const { x, z } of tiles.values()) {
        if (sea.mainland(x, z) > -1 || sea.mainland(x, z) < -3) continue;
        if (!tiles.has(tileKey(x + 1, z)) && [[2, 0], [1, 1], [1, -1]].every(([dx, dz]) => tiles.has(tileKey(x + dx, z + dz)))) throw new Error(`seed ${seed}: a hole at ${x + 1},${z}`);
      }
      const used = things.flatMap((t) => [...t.spots, ...(t.fields ?? []), ...(t.road ?? [])]);
      for (const [x, z] of used) if (sea.isletAt(x, z)?.deep > 0) throw new Error(`seed ${seed}: built on an island`);
      if (props.some(({ x, y, z }) => ![x, y, z].every(Number.isFinite))) throw new Error(`seed ${seed}: a thing without a place`);
      // The depth never jumps, or its colour would show a hard line.
      for (let x = -30; x < 30; x += 0.7) for (let z = -30; z < 30; z += 0.7) {
        const [a, b] = [sea.inside(x, z), sea.inside(x + 0.1, z)].map((deep) => Math.max(-3, Math.min(7.5, deep)));
        if (Math.max(a, b) > -0.5 && Math.abs(a - b) > 0.6) throw new Error(`seed ${seed}: the depth jumps by ${Math.abs(a - b)} at ${x},${z}`);
      }
    }
    if (coast === 'islands' ? isles < 4 || high : high < 4) throw new Error(`${coast}: ${high} lands with rock, ${isles} with islands`);
  }
});

test('The land reveals its sea, and nothing is built in it or on the beach', () => {
  for (const seed of someOfEach) {
    const save = walk(Array(240).fill(6000), newSave(seed, natureOf(seed)));
    const things = landToday(save, day(239));
    const { tiles, tileAt, props, sea, shoreOf } = createLandscape(seed, things, [], save.nature);
    const count = (kind) => [...tiles.values()].filter((tile) => tile.kind === kind).length;
    if (count('sea') < 100 || count('beach') < 20) throw new Error(`seed ${seed}: ${count('sea')} of sea, ${count('beach')} of beach`);
    const used = things.flatMap((t) => [...t.spots, ...(t.fields ?? []), ...(t.road ?? []), ...(t.anomaly?.tiles ?? []), ...(t.bridges ?? []).flatMap(([ax, az, bx, bz]) => [[ax, az], [bx, bz]])]);
    same(used.filter((tile) => sea.has(tileKey(...tile))), [], `seed ${seed}: built on the coast`);
    for (const { x, z, kind } of tiles.values()) {
      same(kind === 'sea', sea.isSea(x, z), `seed ${seed}: ${kind} at ${x},${z}`);
      const wet = shoreOf(x, z)?.(0.5, 0.5) ?? -1;
      if (kind === 'sea' && wet <= 0) throw new Error(`seed ${seed}: dry sea at ${x},${z}`);
      if (kind === 'beach' && wet > 0) throw new Error(`seed ${seed}: wet beach at ${x},${z}`);
      // No holes: along the coast there is land or sea on both sides, or it ends there.
      if (kind === 'sea' && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => !tileAt(x + dx, z + dz))) throw new Error(`seed ${seed}: loose sea at ${x},${z}`);
    }
    if (props.some(({ x, y, z }) => ![x, y, z].every(Number.isFinite))) throw new Error('a thing without a place');
  }
});

test('The sea is drawn over its edge without jumps, and parts around every rock', () => {
  let rocks = 0;
  for (const seed of someOfEach) {
    const save = walk(Array(150).fill(6000), newSave(seed, natureOf(seed)));
    const landscape = createLandscape(seed, landToday(save, day(149)), [], save.nature);
    const { tiles, sea, edgeNear, edgePiece, props } = landscape;
    let falling = 0;
    for (const { x, z, kind } of tiles.values()) {
      if (kind !== 'sea') continue;
      for (let side = 0; side < 4; side++) {
        const piece = edgePiece(x, z, side);
        if (!piece) continue;
        falling++;
        const { away, along } = edgeNear((piece.p[0] + piece.q[0]) / 2, (piece.p[2] + piece.q[2]) / 2);
        if (away > 0.02 || !Number.isFinite(along)) throw new Error(`seed ${seed}: the edge is ${away} from itself`);
      }
      // Where the streaks show, places close together are close along the edge as well.
      const [a, b] = [edgeNear(x, z), edgeNear(x + 0.1, z)];
      if (a && b && a.away < 2 && a.away > 0.3 && a.clear > 0.7 && b.clear > 0.7 && Math.abs(a.along - b.along) > 1.2) throw new Error(`seed ${seed}: a jump of ${Math.abs(a.along - b.along)} at ${x},${z}`);
    }
    if (falling < 8) throw new Error(`seed ${seed}: the sea falls at ${falling} places only`);
    const { data, width } = drawStones(landscape).image;
    same(props.filter(({ model, wake }) => model.startsWith('sea-') && !wake?.rock), [], 'rocks without foam');
    const inSea = props.filter(({ wake }) => wake?.rock);
    rocks += inSea.length;
    let drawn = 0;
    for (let i = width * width; i < width * width * 4; i++) if (data[i * 4 + 2] > 0) drawn++;
    same(drawn, inSea.length, `seed ${seed}: rocks with foam`);
  }
  if (rocks < 10) throw new Error(`only ${rocks} rocks`);
});

test('The waterfall of the sea has no gaps, also where its edge bends sharply', () => {
  let sharp = 0;
  for (const seed of [115, 150, 217]) { // each had a gap once
    const save = walk(Array(60).fill(8000), newSave(seed));
    const { tiles, tileAt, cornersOf, edgePiece } = createLandscape(seed, landToday(save, day(59)), [], save.nature);
    for (const { x, z, kind } of tiles.values()) {
      if (kind !== 'sea') continue;
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dz], side) => {
        if (tileAt(x + dx, z + dz)) return;
        const [p, q] = [cornersOf(x, z)[side], cornersOf(x, z)[(side + 1) % 4]];
        const [outX, outZ] = [q[2] - p[2], p[0] - q[0]];
        const facesUs = (outX + outZ) / Math.hypot(outX, outZ) > -0.2;
        same(Boolean(edgePiece(x, z, side)), facesUs, 'seed ' + seed + ' at ' + [x, z, side]);
        if (facesUs && outX * dx + outZ * dz < 0) sharp++;
      });
    }
  }
  same(sharp >= 3, true, 'sharp bends were tried');
});

test('The edge of the land flows, without folds, and nothing hangs over it', () => {
  let [turns, count] = [0, 0];
  for (const save of [...years, walk(Array(10).fill(5000), newSave(11))]) {
    const { tiles, tileAt, cornersOf, corner, props } = createLandscape(save.seed, landToday(save, day(364)), [], save.nature);
    const across = (a, b, c) => (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
    for (const { x, z, kind } of tiles.values()) {
      const [a, b, c, d] = cornersOf(x, z);
      if (kind !== 'sea' && Math.min(across(a, b, c), across(a, c, d)) < 0.02) throw new Error(`seed ${save.seed}: tile ${x},${z} is folded`);
      const middle = [x, 0, z];
      [[a, b, 0, -1], [b, c, 1, 0], [c, d, 0, 1], [d, a, -1, 0]].forEach(([p, q, dx, dz]) => {
        if (tileAt(x + dx, z + dz) || kind === 'sea') return;
        if (across(p, q, middle) / Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.25) throw new Error(`seed ${save.seed}: tile ${x},${z} has lost its middle`);
        // How sharply the edge turns at a corner, compared with 90 degrees.
        const next = [[x + dz, z - dx], [x + dx + dz, z + dz - dx]].map((tile) => tileAt(...tile));
        if (!next[0] || next[1] || (dz ? z : x) % 1) return;
        const end = dx + dz < 0 ? (dz ? corner(x - 1, z) : corner(x, z + 2)) : dz ? corner(x + 2, z + 1) : corner(x + 1, z - 1);
        const [near, far] = Math.hypot(end[0] - p[0], end[2] - p[2]) < Math.hypot(end[0] - q[0], end[2] - q[2]) ? [p, q] : [q, p];
        const [m, n] = [[near[0] - far[0], near[2] - far[2]], [end[0] - near[0], end[2] - near[2]]];
        turns += Math.abs(Math.atan2(m[0] * n[1] - m[1] * n[0], m[0] * n[0] + m[1] * n[1]));
        count++;
      });
    }
    for (const { model, x, z, home, edge } of props) {
      if (edge || !/^(cow|sheep|flower|tuft|fir|round|sunflower|poppy|apple|wheat|bale)$/.test(model)) continue;
      const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dz]) => [home[0] + dx, home[1] + dz]).filter((tile) => tileAt(...tile));
      const carried = near.some((tile) => { const places = cornersOf(...tile); return places.every((p, i) => across(p, places[(i + 1) % 4], [x, 0, z]) > -0.01); });
      if (!carried) throw new Error(`seed ${save.seed}: ${model} at ${x.toFixed(2)},${z.toFixed(2)} hangs in the air`);
    }
  }
  if (turns / count > 0.3) throw new Error(`straight parts of the edge turn ${(turns / count).toFixed(2)} on average`);
});

test('The wind blows to every side over time, turns little within a day, and never straight away from us', () => {
  const save = walk(Array(5).fill(5000));
  let [left, right, towards] = [0, 0, 0];
  for (let n = 0; n < 300; n++) {
    const ways = [0, 3, 6, 9, 12, 15, 18, 21].map((hour) => blowsAt(save, day(n), hour));
    if (Math.min(...ways) < -36 || Math.max(...ways) > 216) throw new Error('away from us, where rain would shrink to dots');
    if (Math.max(...ways) - Math.min(...ways) > 41) throw new Error('it turns too much in one day');
    same(blowsAt(save, day(n), 13), ways[4], 'the same within three hours');
    if (ways[4] < 60) right++; else if (ways[4] > 120) left++; else towards++;
  }
  if (Math.min(left, right, towards) < 50) throw new Error(`right ${right}, towards us ${towards}, left ${left}`);
});

test('Every day has cloud shadows of its own, within the limits', () => {
  const save = walk([5000]);
  const all = Array.from({ length: 365 }, (_, n) => shadowsOn(save, day(n)));
  same(shadowsOn(save, day(7)), all[7], 'the same all day');
  const limits = { dark: [0.38, 0.42], size: [22, 30], speed: [0.6, 2], cover: [0.05, 0.55] };
  for (const [name, [least, most]] of Object.entries(limits)) {
    const values = all.map((one) => one[name]).sort((a, b) => a - b);
    same(values[0] >= least && values.at(-1) <= most, true, name);
    same(values.at(-1) - values[0] > (most - least) * 0.85, true, name + ' differs from day to day');
  }
  const calm = all.filter(({ speed }) => speed < 1.05).length;
  same(calm > 140 && calm < 240, true, calm + ' calm days');
});

test('When the app opens, there is some sun and some shade on the land', () => {
  const save = walk([5000]);
  let missed = 0;
  for (let n = 0; n < 60; n++) {
    const shadows = shadowsOn(save, day(n));
    const radius = [6, 12, 25][n % 3];
    const land = Array.from({ length: (radius * 2 + 1) ** 2 }, (_, i) => [i % (radius * 2 + 1) - radius, Math.floor(i / (radius * 2 + 1)) - radius])
      .filter(([x, z]) => Math.hypot(x, z) <= radius);
    const share = shareInShade(land, goodStart(land, shadows), shadows);
    if (share < 0.15 || share > 0.65) missed++;
  }
  same(missed <= 3, true, missed + ' of 60 without');
});

test('Fences follow the ground, and every piece begins where another one ends', () => {
  let steep = 0;
  for (const save of years) {
    const { props, groundAt, waterLevel } = createLandscape(save.seed, landToday(save, day(364)));
    const pieces = props.filter(({ model }) => model === 'fence').map(({ x, y, z, turn, rise, stretch: [long] }) => [-0.5, 0.5].map((part) => (
      [x + Math.cos(turn) * long * part, y + rise * long * part, z - Math.sin(turn) * long * part])));
    const known = new Set(pieces.map(([, to]) => to.map((n) => n.toFixed(2)).join()));
    let loose = 0;
    for (const [from, to] of pieces) {
      if (Math.abs(from[1] - to[1]) > 0.03) steep++;
      const above = from[1] - Math.max(groundAt(from[0], from[2]), waterLevel - 0.04);
      if (Math.abs(above) > 0.02) throw new Error(`a post stands ${above.toFixed(2)} off the ground`);
      const near = [0, 0.005, -0.005].some((a) => [0, 0.005, -0.005].some((b) => [0, 0.005, -0.005].some((c) => known.has([from[0] + a, from[1] + b, from[2] + c].map((n) => n.toFixed(2)).join()))));
      if (!near) loose++;
    }
    if (loose > pieces.length * 0.02) throw new Error(`${loose} of ${pieces.length} pieces are loose`);
  }
  if (!steep) throw new Error('no fence on a slope');
});

test('Fallen leaves lie only around the trees that lose them', () => {
  const PARTS = SEASONS.leaves.mapParts;
  const mapOf = (props) => {
    const { data, width } = drawLeaves({ props, radius: 6 }).image;
    return (x, z, layer = 0) => data[(Math.floor(z * PARTS + width / 2) * width + Math.floor(x * PARTS + width / 2)) * 2 + layer];
  };
  const tree = (model, x, z, more) => ({ model, x, z, scale: 1, ...more });
  const at = mapOf([tree('round', 2, -3), tree('pine', -4, 0), tree('spruce', -4, 3), tree('redwood', 0, 4), tree('round', 4, 4, { floats: 2 }), tree('larch', -2, -4)]);
  same([at(-2, -4), at(-2, -4, 1) > 200, at(2, -3, 1)], [0, true, 0], 'golden needles only under larches');
  if (at(2, -3) < 200) throw new Error('no leaves under a tree');
  same([at(-3, 2), at(3.6, -3), at(-4, 0), at(-4, 3), at(0, 4), at(4, 4)], [0, 0, 0, 0, 0, 0], 'leaves elsewhere');
  same(['round', 'oak', 'birch', 'willow', 'larch', 'apple', 'green'].filter((model) => !crownOf(model)), [], 'trees without leaves');
  same(['pine', 'spruce', 'redwood', 'sequoia', 'round-dead', 'rock'].filter(crownOf), [], 'leaves from others');
  same(mapOf([])(0, 0), 0);
});

test('Every sea has places for harbours, and islands and beaches keep one for a lighthouse', () => {
  for (const seed of seaSeeds) {
    const { sea: plan, river } = natureOf(seed);
    const sea = seaOf(plan);
    const { bays, light } = placesBy(sea, riverOf(river));
    same([bays, light], [plan.bays, plan.light], `seed ${seed}: saved`);
    if (!bays.length || bays.length > SEA.harbour.most) throw new Error(`seed ${seed}: ${bays.length} bays`);
    if (light && !(sea.isletAt(...light)?.deep > 0.5) && Math.abs(sea.inside(...light) + 1.1) > 0.4) throw new Error('seed ' + seed + ': a lighthouse beside its island or beach');
    for (const [x, z, way] of bays) {
      if (Math.abs(sea.inside(x, z)) > 0.5) throw new Error(`seed ${seed}: a bay away from the shore`);
      if (sea.inside(x + Math.cos(way) * 3, z + Math.sin(way) * 3) < 1.5) throw new Error(`seed ${seed}: no room to sail`);
      if (riverOf(river).wetAt(x, z) > -1) throw new Error(`seed ${seed}: a harbour in the river`);
    }
  }
});

test('Harbours and the lighthouse come within the year, never move, and stand in every stage', () => {
  const models = new Set();
  for (const seed of someOfEach) {
    const nature = natureOf(seed);
    let save = walk(Array(150).fill(6000), newSave(seed, nature));
    const placed = (n) => landToday(save, day(n)).flatMap(({ harbour, lighthouse }) => [harbour, lighthouse].filter(Boolean));
    const early = placed(149);
    save = walk(Array(100).fill(6000), save, 150);
    const late = placed(249);
    same(late.slice(0, early.length), early, `seed ${seed}: they have moved`);
    const things = landToday(save, day(249));
    same(things.filter(({ lighthouse }) => lighthouse).length, 1, `seed ${seed}: lighthouses`);
    const [lx, lz] = things.find(({ lighthouse }) => lighthouse).lighthouse;
    const least = (kinds) => Math.min(99, ...things.filter(({ kind }) => kinds.includes(kind)).flatMap(({ spots }) => spots).map(([x, z]) => Math.hypot(x - lx, z - lz)));
    if (least(['settlement', 'farm']) < 4.5) throw new Error('seed ' + seed + ': a house ' + least(['settlement', 'farm']) + ' from the lighthouse');
    if (least(['oldwood']) < 3) throw new Error('seed ' + seed + ': giants at the lighthouse');
    if (!things.some(({ harbour }) => harbour)) throw new Error(`seed ${seed}: no harbour`);
    for (const stage of Object.keys(STAGE_LOOK)) {
      const { props } = createLandscape(seed, things.map((t) => ({ ...t, stage })), [], nature);
      for (const { model, x, y, z } of props) {
        if (![x, y, z].every(Number.isFinite)) throw new Error(`seed ${seed}: ${model} has no proper place`);
        models.add(model);
      }
      same(props.some(({ model }) => model.startsWith('pier-')), true, `seed ${seed}: a pier`);
      if (stage === 'weeds') same(props.some(({ model }) => /^boat-.*-worn$/.test(model)), true, `seed ${seed}: waterlogged boats`);
      if (stage === 'ruins') same(props.some(({ model }) => /^boat-.*-dead$/.test(model)), true, `seed ${seed}: stranded boats`);
      if (stage === 'ruins' || stage === 'weeds') same(props.some(({ berth }) => berth), false, 'boats that still sail in ruins');
    }
  }
  for (const name of LIGHTHOUSES) for (const state of ['', '-worn', '-ruin']) models.add(`lighthouse-${name}${state}`);
  for (const model of models) if (![...modelShape(model).attributes.position.array].every(Number.isFinite)) throw new Error(`${model} is broken`);
});

test('Boats have a deck that can be seen from above', () => {
  for (const kind of ['row', 'fishing', 'sail', 'cutter', 'ferry']) {
    const shape = modelShape(`boat-${kind}`);
    const { array } = (shape.index ? shape.toNonIndexed() : shape).attributes.position;
    let up = 0; // level surfaces: those of cabins cancel out, top and bottom, so that the deck is left
    for (let i = 0; i < array.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.slice(i, i + 9);
      if (ay > 0.03 && Math.max(Math.abs(ay - by), Math.abs(ay - cy)) < 1e-4) up += ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2;
    }
    if (!(up > 0.02)) throw new Error(`boat-${kind}: ${up}`);
  }
});

test('What steps aside for a road never ends up beside the land', () => {
  // In this land a tuft of grass did, and then nothing could be drawn at all.
  const save = walk(Array(60).fill(9000), newSave(221));
  const { props, tileAt } = createLandscape(221, landToday(save, day(60)));
  same(props.every(({ home }) => tileAt(...home) !== undefined), true);
});

test('A land can be drawn on every repair day, and boats that were washed ashore stay wrecks', () => {
  for (const seed of [150, 3, 4, 6]) {
    const nature = natureOf(seed);
    let save = walk(Array(110).fill(9000), newSave(seed, nature));
    const land = createLand({ add() {}, remove() {} }, seed, nature);
    for (let n = 150; n < 181; n++) {
      save = enterSteps(save, day(n), 9000);
      land.update(landToday(save, day(n)), [], n % 2 === 1);
      for (const { model, berth, stage, pen } of land.landscape().props) {
        if (/^boat-(row|sail|fishing|cutter|ferry)$/.test(model) && !berth && stage !== 'weeds') throw new Error(`seed ${seed}, day ${n}: a ${model} without a berth`);
      }
    }
  }
});

test('Boats keep to the open sea, and are home by night, in a storm and when neglected', () => {
  for (const seed of someOfEach) {
    const save = walk(Array(200).fill(6000), newSave(seed, natureOf(seed)));
    const landscape = createLandscape(seed, landToday(save, day(199)), [], save.nature);
    let last = seed + 7;
    const fleet = createFleet(() => (last = (last * 48271) % 2147483647) / 2147483647);
    fleet.settle(landscape);
    const boats = [...fleet.boats.values()];
    const went = new Set();
    for (let t = 0; t < 4000; t++) {
      fleet.step(0.1);
      const out = boats.filter(({ doing }) => doing !== 'moored');
      if (out.length > BOATS.most) throw new Error('too many boats: ' + out.length);
      out.forEach((a, i) => out.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.z - b.z) < 1) throw new Error('seed ' + seed + ': ' + a.kind + ' and ' + b.kind + ' meet while ' + a.doing + ' and ' + b.doing); }));
      for (const boat of boats) {
        if (boat.doing !== 'moored') went.add(boat);
        if (!(landscape.sea.inside(boat.x, boat.z) > 0.1) || landscape.tileAt(Math.round(boat.x), Math.round(boat.z))?.kind !== 'sea') throw new Error(`seed ${seed}: a ${boat.kind} on land while ${boat.doing}`);
        if (boat.was && Math.hypot(boat.x - boat.was[0], boat.z - boat.was[1]) > (t ? 0.2 : 99)) throw new Error(`seed ${seed}: a ${boat.kind} jumps`);
        boat.was = [boat.x, boat.z];
      }
    }
    if (went.size < 2) throw new Error(`seed ${seed}: only ${went.size} of ${boats.length} boats went out`);
    for (let t = 0; t < 6000 && boats.some(({ doing }) => doing !== 'moored'); t++) fleet.step(0.1, seed % 2 ? { night: true } : { storm: true });
    same(boats.filter(({ doing }) => doing !== 'moored').length, 0, `seed ${seed}: still out`);
  }
});

test('A sea from before harbours keeps everything, and gets them as it grows', () => {
  const [seed] = someOfEach;
  const nature = natureOf(seed);
  const { bays, light, ...sea } = nature.sea;
  const save = walk(Array(100).fill(6000), newSave(seed, { ...nature, sea }));
  const old = { ...save, land: save.land?.map?.(({ harbour, lighthouse, ...thing }) => thing) ?? save.land };
  const later = walk(Array(160).fill(6000), { ...old, entries: old.entries.map((entry) => (entry.growth ? { ...entry, growth: (({ harbour, lighthouse, ...growth }) => growth)(entry.growth) } : entry)) }, 100);
  const things = landToday(later, day(259)); // these lands look for a good place, which may take a while
  same([things.some(({ harbour }) => harbour), things.some(({ lighthouse }) => lighthouse)], [true, true], 'harbour and lighthouse');
});

test('A land from before rivers keeps everything, and gets one outside what has grown', () => {
  const { river, rift, sea, ...nature } = natureOf(77);
  const old = { ...walk(Array(120).fill(6000), newSave(77, nature)), version: 4 };
  const storage = pretendStorage({ a: JSON.stringify(old) });
  let save = createStore('a', storage).read();
  same([save.land, save.entries], [old.land, old.entries], 'nothing lost');
  same([save.nature.rift, save.nature.sea], [null, null], 'only new lands get a rift or a sea');
  const kinds = (l) => [...l.tiles.values()].map((t) => [t.x, t.z, t.kind]);
  same(kinds(createLandscape(77, landToday(save, day(119)), [], save.nature)), kinds(createLandscape(77, landToday(old, day(119)), [], nature)), 'the same land');
  for (let n = 120; n < 400; n++) save = enterSteps(save, day(n), 6000);
  same([...createLandscape(77, landToday(save, day(399)), [], save.nature).tiles.values()].some(({ kind }) => kind === 'river'), true, 'a river later');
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
  same(JSON.parse(storage.items.a).version, 7);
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
  same([save.version, save.nature.main, save.nature.since], [7, natureOf(77).main, day(120)]);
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

test('The sun follows the clock of the device, also in Canada', () => {
  const sweden = offsetIn('Europe/Stockholm');
  const places = ['America/Toronto', 'America/Vancouver', 'America/St_Johns'].map((name) => [name, offsetIn(name)]);
  // Also days on which only one of them has summer time.
  for (const day of ['2027-01-15', '2027-03-05', '2027-03-20', '2027-06-21', '2027-11-03', '2027-12-21']) for (let hour = 0; hour < 24; hour += 3) {
    const wall = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
    const heightIn = (offsetOf) => {
      const rough = new Date(wall + offsetOf(new Date(wall)) * 60000);
      return sunAt(rough, offsetOf).height;
    };
    for (const [name, offsetOf] of places) {
      const difference = Math.abs(heightIn(offsetOf) - heightIn(sweden));
      if (difference > 0.5) throw new Error(`${name}, ${day} at ${hour}: ${difference} degrees apart`);
    }
  }
  const afternoon = new Date('2027-03-05T18:00:00Z'); // 13:00 in Toronto, 19:00 in Sweden
  same([daylight(sunAt(afternoon, places[0][1]).height), daylight(sunAt(afternoon, sweden).height)], [1, 0], 'day in Toronto, night in Sweden');
});

test('The sun follows Norrköping: long summer days, short winter ones', () => {
  const sweden = offsetIn('Europe/Stockholm');
  const at = (text) => sunAt(new Date(text), sweden).height;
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
  for (let n = 21; n < 30; n++) save = enterSteps(save, day(n), 5000); // after 9 missed days
  const things = landToday(save, day(29));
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
    let isGone = false;
    for (let n = 0; n < days; n++) {
      save = liveOneDay(save, day(n), key);
      isGone ||= wasLongAway(advanceTo(save, day(n)));
    }
    return { save, isGone };
  };
  const walked = {};
  for (const key of Object.keys(WALKERS)) {
    const { save, isGone } = live(key, 365);
    walked[key] = save.entries.length;
    if (key !== 'patchy') same(isGone, false, `${key}: away for 30 days`);
    same(save.entries.some((e) => isUnusuallyHigh({ ...save, entries: [] }, e.date, e.steps)), false, `${key}: needs confirming`);
  }
  same([walked.active, walked.steady > 340, walked.gentle > 230 && walked.gentle < 300,
    walked.patchy > 120 && walked.patchy < 240], [365, true, true, true], JSON.stringify(walked));
  same(live('patchy', 60).save, live('patchy', 60).save, 'repeatable');
});

test('The app knows each device, and where an installed app begins with a land of its own', () => {
  const safari = 'Version/26.0 Mobile/15E148 Safari/604.1';
  const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  const kit = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';
  for (const [agent, touches, device, apart] of [
    [`${phone} ${safari}`, 5, 'iphone', true],
    [`${phone} CriOS/143.0 Mobile/15E148 Safari/604.1`, 5, 'iphone', true],
    [`${phone} Mobile/15E148 [FBAN/FBIOS]`, 5, 'iphone', true],
    [`${mac} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15`, 5, 'iphone', true], // an iPad
    [`${mac} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15`, 0, 'mac', true],
    [`${mac} ${kit} Safari/537.36`, 0, 'mac', false],
    [`${mac} Gecko/20100101 Firefox/146.0`, 0, 'mac', true],
    [`Mozilla/5.0 (Linux; Android 10; K) ${kit} Mobile Safari/537.36`, 5, 'android', false],
    [`Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 5, 'android', false],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${kit} Safari/537.36`, 0, 'windows', false],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${kit} Safari/537.36 Edg/143.0.0.0`, 10, 'windows', false],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 0, 'windows', false],
  ]) same(lookAt(agent, touches), { device, apart }, agent);
});

test('Each device gets its own words about installing', () => {
  const said = (pieces) => pieces.map((piece) => (typeof piece === 'string' ? piece : piece[1])).join('');
  for (const [device, apart, place] of [['iphone', true, 'Home Screen'], ['android', false, 'Home Screen'], ['windows', false, 'Taskbar'], ['mac', true, 'Dock'], ['mac', false, 'Dock']]) {
    const text = said(recommendationFor({ device, apart }));
    same([text.includes(place), /Share button/.test(text)], [true, apart], `${device}: ${text}`);
    same(said(reminderFor({ device })).includes(place), true, `${device}, reminder`);
  }
});

test('The countdown runs to 23:59 and turns from cream to amber', () => {
  const at = (hours, minutes) => countdownAt(new Date(2026, 5, 1, hours, minutes));
  same(at(0, 0), { text: '23:59', colour: COUNTDOWN.from }, 'midnight');
  same(at(16, 8).text, '07:51', 'afternoon');
  same(at(23, 59), { text: '00:00', colour: COUNTDOWN.to }, 'the last minute');
});

const list = document.getElementById('results');
// With ?part=1/4 only every fourth test runs, so that four tabs can share the work.
const [part, parts] = (new URLSearchParams(location.search).get('part') ?? '1/1').split('/').map(Number);
const chosen = tests.filter((_, i) => i % parts === part - 1);
let failed = 0;
for (const { name, run } of chosen) {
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
  ? `${failed} of ${chosen.length} tests failed`
  : `All ${chosen.length} tests passed`;
