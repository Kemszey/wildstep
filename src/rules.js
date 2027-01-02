// The rules of growth and decay. No drawing and no saving happens here:
// every function takes a save and returns an answer or a new save.
//
// A save looks like this:
//   version, seed
//   nature         the character of the land, see nature.js
//   entries        every day's steps, and what that day grew (or null). A day can be `paused`.
//                  Until it is locked it also remembers what it grew before (`held`)
//   land           what has grown, up to the last finished day, oldest first
//   cleared        bare tiles, free to grow on again. Only older saves have them: until January 2027 a
//                  land was cleared after 30 missed days. Now nothing that has grown is ever lost
//   closedThrough  the last finished day; those days never change again
//   missed         days in a row without an entry that counts
//   mend, repair   what is still to be healed after an absence, see repair.js
//
// Days are written as text, such as '2026-12-24'.
import { DECAY, GROWTH, PAUSE, REPAIR, STEPS } from './settings.js';
import { groundKeys, landUnder, placeGrowth, randomAt } from './world.js';
import { anomaliesOn, isShown, placeAnomaly } from './anomalies.js';
import { chancesIn, natureOf, natureOn } from './nature.js';
import { planRiver } from './rivers.js';
import { repairDay } from './repair.js';
import { courseOf } from './rift.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function dayNumber(day) {
  const [year, month, date] = day.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, date) / DAY_MS);
}

export function addDays(day, count) {
  return new Date((dayNumber(day) + count) * DAY_MS).toISOString().slice(0, 10);
}

export function newSave(seed, nature = natureOf(seed)) {
  return { version: 7, seed, nature, closedThrough: null, missed: 0, mend: 0, repair: null, entries: [], land: [], cleared: [] };
}

// Reads what was typed: "6200", "6 200", "6,200" and "6.200" all mean 6200.
// Gives null if it is not a whole number.
export function parseSteps(text) {
  const typed = text.trim();
  if (!/^(\d+|\d{1,3}([\s.,']\d{3})+)$/.test(typed)) return null;
  return Number(typed.replace(/\D/g, ''));
}

const countingBefore = (save, day) => save.entries.filter((e) => e.date < day && e.growth);

export function usualSteps(save, day) {
  const recent = countingBefore(save, day).slice(-STEPS.usualEntries);
  if (recent.length === 0) return STEPS.usualMinimum;
  const average = recent.reduce((sum, e) => sum + e.steps, 0) / recent.length;
  return Math.max(STEPS.usualMinimum, average);
}

export function isUnusuallyHigh(save, day, steps) {
  if (steps > STEPS.highAlways) return true;
  return countingBefore(save, day).length >= STEPS.highNeedsEntries
    && steps > usualSteps(save, day) * STEPS.highShare;
}

// What an open day grew, also if it was paused or changed to too few steps since. So the same
// thing comes back in the same place.
function heldOn(save, day) {
  const entry = save.entries.find((e) => e.date === day);
  return entry?.growth ?? entry?.held ?? null;
}

// The kind depends only on the seed and the day, never on the steps.
function pickKind(seed, day, nature) {
  const kinds = Object.entries(chancesIn(nature));
  const total = kinds.reduce((sum, [, chance]) => sum + chance, 0);
  let left = randomAt(seed, dayNumber(day), 0, 100) * total;
  for (const [kind, chance] of kinds) {
    left -= chance;
    if (left < 0) return kind;
  }
  return kinds[0][0];
}

// Whether someone has been away for so long that their first day back always counts.
export const wasLongAway = ({ missed }) => missed >= DECAY.longAway;

function growthFor(save, day, steps) {
  if (steps === 0) return null;
  const first = countingBefore(save, day).length === 0;
  const usual = usualSteps(save, day);
  // The first day back after a long time always counts, like the very first day.
  if (!first && !wasLongAway(save) && steps < usual * STEPS.smallShare) return null;

  const already = heldOn(save, day);
  // On repair days most of the effort goes into repair, and only something small is new.
  const isRepairing = save.repair || save.missed >= REPAIR.slight;
  const size = Math.min(isRepairing ? REPAIR.newGrowth : GROWTH.largest, Math.max(first ? 1 : GROWTH.smallest, steps / usual));
  // An empty land begins with a campfire.
  const { land, cleared } = save;
  const nature = natureOn(save.nature, day);
  const kind = already?.kind ?? (land.length === 0 ? GROWTH.firstKind : pickKind(save.seed, day, nature));
  return placeGrowth(save.seed, land, cleared, dayNumber(day), {
    plan: already?.plan,
    kind,
    size: Math.round(size * 100) / 100,
  }, nature);
}

// Brings an older save up to date without losing anything.
export function upgrade(save) {
  let result = save;
  if (result.version === 1) {
    // These had no places yet. Everything gets one, in order.
    const { seed, closedThrough } = result;
    const land = [];
    for (const thing of result.land) land.push(finished(placeGrowth(seed, land, [], dayNumber(thing.date), thing)));
    const entries = result.entries.map((entry) => (entry.growth && entry.date > closedThrough
      ? { ...entry, growth: placeGrowth(seed, land, [], dayNumber(entry.date), entry.growth) }
      : entry));
    result = { ...result, version: 2, land, entries };
  }
  if (result.version === 2) result = { ...result, version: 3, cleared: [] };
  if (result.version === 3) {
    // The land gets a character, but whatever has grown already stays as it is.
    const last = result.entries.filter((entry) => entry.growth).map((entry) => entry.date).sort().at(-1);
    result = { ...result, version: 4, nature: { ...natureOf(result.seed), ...(last && { since: addDays(last, 1) }) } };
  }
  if (result.version === 4) {
    // It gets a river too, on ground that is still empty, so that nothing has to move.
    const { seed, nature, land, cleared, entries } = result;
    const tiles = [...cleared, ...[...land, ...entries.map((entry) => entry.growth)].flatMap((growth) => [
      ...(growth?.tiles ?? []), ...(growth?.plan?.raise ?? []), ...(growth?.plan?.spots ?? []), ...(growth?.plan?.anomaly?.tiles ?? [])])];
    const farthest = tiles.reduce((most, [x, z]) => Math.max(most, Math.hypot(x, z)), 0);
    result = { ...result, version: 5, nature: nature && { ...nature, river: planRiver(seed, farthest), rift: null, sea: null } }; // only new lands can have a rift or a sea
  }
  if (result.version === 5) result = { ...result, version: 6 }; // from here on a day can be paused
  if (result.version === 6) result = { ...result, version: 7, mend: 0, repair: null }; // and an absence takes days to repair
  return result;
}

// Once a day is over its size is final, so the plan is no longer needed.
function finished({ plan, ...growth }) {
  return growth;
}

// How many days of neglect it takes this thing to reach a stage.
// `position` counts from the oldest thing, which is 0.
function daysUntil(stage, position, count) {
  const age = count > 1 ? (count - 1 - position) / (count - 1) : 0; // newest 0, oldest 1
  const spread = Math.min(1, (count - 1) / DECAY.fullSpread);
  return Math.ceil(stage.newest + (stage.oldest - stage.newest) * age * spread);
}

// Which stage a thing looks like now: -1 is healthy, then 0, 1, 2 for DECAY.stages.
const stageIndex = (neglect, position, count) =>
  DECAY.stages.findLastIndex((stage) => neglect >= daysUntil(stage, position, count));

const stageOf = (thing, i, count) => {
  const index = Math.max(stageIndex(thing.neglect, i, count), (thing.hurt ?? 0) - 1);
  return { index, name: thing.scar ?? DECAY.stages[index]?.name ?? 'healthy' };
};

// An active day repairs, and adds the new growth.
function afterWalking(save, entry) {
  const { land, repair, mend } = repairDay(save, {
    day: dayNumber(entry.date), date: entry.date, steps: entry.steps, usual: usualSteps(save, entry.date),
  }, stageOf);
  return { land: [...land, { ...finished(entry.growth), date: entry.date, neglect: 0 }], cleared: save.cleared, repair, mend };
}

const closedEntry = ({ held, typed, ...entry }) => entry;

function closeDay(save, day) {
  const entry = save.entries.find((e) => e.date === day);
  if (entry?.growth) {
    // The land now holds the details, so the entry keeps only a summary.
    const { kind, size } = entry.growth;
    const entries = save.entries.map((e) => (e === entry ? { ...e, growth: { kind, size } } : e));
    return { ...save, entries, closedThrough: day, missed: 0, ...afterWalking(save, entry) };
  }
  const entries = entry ? save.entries.map((e) => (e === entry ? closedEntry(e) : e)) : save.entries;
  if (entry?.paused) return { ...save, entries, closedThrough: day }; // nothing gained, nothing lost
  const land = save.land.map((thing) => (thing.scar ? thing : { ...thing, neglect: thing.neglect + 1 }));
  return { ...save, entries, closedThrough: day, missed: save.missed + 1, land };
}

// Finishes every day before today. Today itself stays open.
export function advanceTo(save, today) {
  let result = save;
  while (result.closedThrough && result.closedThrough < addDays(today, -1)) {
    result = closeDay(result, addDays(result.closedThrough, 1));
  }
  return result;
}

export const isLocked = (save, day) => save.closedThrough !== null && day <= save.closedThrough;

// Replaces what was entered for today. The last button pressed before midnight is what counts.
function withEntry(save, today, entry) {
  const held = entry.growth ? null : heldOn(save, today);
  return {
    ...save,
    closedThrough: save.closedThrough ?? addDays(today, -1),
    entries: [...save.entries.filter((e) => e.date !== today), { ...entry, ...(held && { held }) }],
  };
}

// Types in, or changes, today's steps.
export function enterSteps(save, today, steps) {
  if (isLocked(save, today)) throw new Error('This day is locked.');
  if (!Number.isInteger(steps) || steps < 0 || steps > STEPS.most) throw new Error('Not a possible number of steps.');
  const current = advanceTo(save, today);
  return withEntry(current, today, { date: today, steps, growth: growthFor(current, today, steps) });
}

// The pause days: how many are left, today's included if it is paused, and when there are new ones.
export function pausesOn(save, today) {
  const first = save.entries.map(({ date }) => date).sort()[0] ?? today;
  const years = Math.max(0, Math.floor((dayNumber(today) - dayNumber(first)) / PAUSE.year));
  const [from, renews] = [years, years + 1].map((n) => addDays(first, n * PAUSE.year));
  const paused = save.entries.filter((e) => e.paused && e.date >= from && e.date < renews);
  const isPaused = paused.some(({ date }) => date === today);
  return {
    isPaused,
    left: Math.max(0, PAUSE.days - paused.length),
    renews,
    begun: countingBefore(save, today).length > 0, // before that there is nothing to pause
  };
}

// Pauses today. `typed` is the number in the step field, kept in case the pause was a mistake.
export function pauseToday(save, today, typed = null) {
  if (isLocked(save, today)) throw new Error('This day is locked.');
  const current = advanceTo(save, today);
  const { isPaused, left, begun } = pausesOn(current, today);
  if (isPaused) return current;
  if (!begun || left === 0) throw new Error('There is no pause day to use.');
  return withEntry(current, today, { date: today, steps: 0, growth: null, paused: true, ...(typed && { typed }) });
}

// The save as it stands today, including today's entry if there is one.
function stateToday(save, today) {
  const current = advanceTo(save, today);
  const entry = current.entries.find((e) => e.date === today);
  return entry?.growth && !isLocked(current, today) ? { ...afterWalking(current, entry), missed: 0 } : current;
}

// For test mode: adds an anomaly to the newest day that has none. Gives null if
// nothing has grown yet, or if there is no room.
export function addAnomaly(save, today, kind) {
  const { land } = stateToday(save, today);
  const thing = land.findLast(({ anomaly }) => !anomaly);
  if (!thing) return null;
  const luck = dayNumber(thing.date) + anomaliesOn(land).length * 1000;
  const ground = groundKeys(save.seed, land);
  const anomaly = placeAnomaly(save.seed, land, ground, luck, kind, land.at(-1).spots[0], [], courseOf(save.nature));
  if (!anomaly) return null;
  const current = advanceTo(save, today);
  const tiles = [...thing.tiles, ...landUnder(anomaly, ground, courseOf(save.nature))];
  return {
    ...current,
    land: current.land.map((other) => (other.date === thing.date ? { ...other, anomaly, tiles } : other)),
    entries: current.entries.map((entry) => (entry.date === thing.date && !isLocked(current, entry.date)
      ? { ...entry, growth: { ...entry.growth, anomaly, tiles, plan: { ...entry.growth.plan, anomaly: { ...anomaly, needs: 0 } } } } : entry)),
  };
}

// Everything that has grown, oldest first, and the stage each thing is in.
export function landToday(save, today) {
  const { land } = stateToday(save, today);
  return land.map(({ anomaly, ...thing }, i) => ({
    ...thing,
    ...(isShown(anomaly) && { anomaly }), // retired kinds stay in the save, but are not shown
    stage: stageOf(thing, i, land.length).name,
  }));
}

// How far the land has come back after an absence: the repair days, if there are any now, and how neglected
// it is in days, which is as many as it still takes to repair.
export function repairToday(save, today) {
  const { repair, mend, missed, land } = stateToday(save, today);
  return { repair, neglect: Math.max(repair?.left ?? 0, mend) + missed, scars: land.filter(({ scar }) => scar).length, missed };
}

// Bare tiles left from land that was cleared, in older saves.
export const clearedToday = (save, today) => stateToday(save, today).cleared;
