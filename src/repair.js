// Coming back after an absence: what each active day restores, and what stays a ruin for good.
// No drawing and no saving happens here. Tune it with REPAIR in settings.js.
//
// After 1 to 9 missed days everything heals, in as many active days as were missed (`mend` in the save).
// After a longer absence the repair days begin (`repair` in the save): as many as were missed, 30 at most.
// Each of them restores some things completely, and everything around them stays as it is. When they are
// over, whatever is still broken has become a scar: it is never repaired, and never decays any further.
//
//   repair: since   the day it began
//           days    how many repair days there are, and how many are `left`
//           usual   the rolling average on that day. Steps are measured against who you were then, or
//                   thirty strong days would soon count as ordinary ones
//           start   the place where life returns first
//           total   how many things were broken, and how many of them should be back by now (`done`)
//           scars   how many of them stay broken whatever happens
//
// A thing that waits for these days is `hurt`: 1 for dim, 2 for weeds, 3 for ruins. It can get worse, but not
// better by itself while new things grow. A scar holds the name of the stage it stays in, as `scar`.
import { REPAIR } from './settings.js';
import { randomAt } from './world.js';

const mix = (from, to, share) => from + (to - from) * share;

// What a day is worth, for steps that are `effort` times the average: between the three numbers of `worth`.
export function worthOf(effort, worth) {
  const [few, usual, most] = REPAIR.efforts;
  const at = Math.min(most, Math.max(few, effort));
  return at < usual ? mix(worth[0], worth[1], (at - few) / (usual - few)) : mix(worth[1], worth[2], (at - usual) / (most - usual));
}

// The share of the land that can be saved after so many days away, for few, average and many steps.
export function savedAfter(days) {
  const share = (days - REPAIR.sure) / (REPAIR.most - REPAIR.sure);
  return REPAIR.saves.shortest.map((saved, i) => mix(saved, REPAIR.saves.longest[i], share));
}

const placeOf = (thing) => thing.spots[0] ?? thing.tiles[0];

// Who is repaired first. Life spreads from one place, so that whole quarters are saved or given up, and
// here and there a thing is passed over, so that single ruins are left among the living.
function inOrder(seed, things, [x, z]) {
  const turn = new Map(things.map((thing) => {
    const [tx, tz] = placeOf(thing);
    const away = Math.hypot(tx - x, tz - z);
    const passedOver = away > 0 && randomAt(seed, tx, tz, 262) < REPAIR.passedOver;
    return [thing, away * mix(0.75, 1.25, randomAt(seed, tx, tz, 261)) + (passedOver ? 1e6 : 0)];
  }));
  return [...things].sort((a, b) => turn.get(a) - turn.get(b));
}

const healed = ({ hurt, ...thing }) => ({ ...thing, neglect: 0 });

// The repair days that begin with this one.
function begin({ seed, land, missed, repair }, { day, date, usual }) {
  const days = Math.min(REPAIR.most, Math.max(missed, repair?.left ?? 0));
  const broken = land.filter(({ hurt }) => hurt);
  const homes = broken.filter(({ kind }) => kind === 'settlement');
  const list = homes.length ? homes : broken;
  const chance = mix(...REPAIR.scarChance, (days - REPAIR.slight) / (REPAIR.sure - 1 - REPAIR.slight));
  const isSure = days >= REPAIR.sure;
  // Going away again halfway does not undo a long absence: what could not be saved then, cannot be now.
  const lost = !repair ? 0 : repair.days < REPAIR.sure ? repair.scars
    : Math.max(repair.scars, Math.floor(repair.total * (1 - savedAfter(repair.days)[1])));
  const leaves = broken.length > 1 && (isSure || randomAt(seed, day, 0, 263) < chance);
  return {
    since: date, days, left: days, usual: Math.round(usual),
    start: list.length ? placeOf(list[Math.floor(randomAt(seed, day, 0, 260) * list.length)]) : [0, 0],
    total: broken.length, done: 0,
    scars: Math.min(broken.length, Math.max(lost, !leaves ? 0 : isSure ? 1 : Math.round(broken.length * REPAIR.smallScar), leaves ? 1 : 0)),
  };
}

// What an active day does to the land. `stageOf` gives the name of the stage that a thing is in, and its
// place from healthy (-1) to ruins (2). Gives the new `land`, `repair` and `mend`.
export function repairDay(save, { day, date, steps, usual }, stageOf) {
  const { seed, missed } = save;
  let { land, repair = null, mend = 0 } = save;
  const names = new Map(land.map((thing, i) => [thing.date, stageOf(thing, i, land.length)]));

  if (missed >= REPAIR.slight) {
    land = land.map((thing) => (thing.neglect > 0 && !thing.scar ? { ...thing, hurt: names.get(thing.date).index + 1 } : thing));
    repair = begin({ seed, land, missed, repair }, { day, date, usual });
    mend = 0;
  } else if (missed > 0) mend = Math.min(REPAIR.slight - 1, mend + missed);

  // Slight neglect heals from the heart of the land outwards.
  const back = new Set();
  const faded = land.filter(({ neglect, hurt, scar }) => neglect > 0 && !hurt && !scar);
  if (faded.length) {
    const left = Math.max(1, mend);
    const count = left === 1 ? faded.length : Math.ceil((faded.length / left) * worthOf(steps / usual, REPAIR.pace));
    for (const thing of inOrder(seed, faded, placeOf(land[0])).slice(0, count)) back.add(thing);
    mend = back.size === faded.length ? 0 : left - 1;
  } else mend = 0;

  let isOver = false;
  if (repair) {
    const { days, left, total, scars, start } = repair;
    const effort = steps / repair.usual;
    const most = total - scars;
    const broken = land.filter(({ hurt }) => hurt);
    const isSure = days >= REPAIR.sure;
    const done = repair.done + (isSure ? total * worthOf(effort, savedAfter(days)) : most * worthOf(effort, REPAIR.pace)) / days;
    const should = !isSure && left === 1 ? most : Math.min(most, Math.ceil(done - 1e-6));
    const order = inOrder(seed, broken, start);
    // What stays behind has to look broken, not just a little dim.
    const last = order.findLastIndex((thing) => names.get(thing.date).index > 0);
    if (scars && last >= 0) order.push(...order.splice(last, 1));
    for (const thing of order.slice(0, Math.max(0, should - (total - broken.length)))) back.add(thing);
    isOver = left === 1 || should === most;
    repair = isOver ? null : { ...repair, left: left - 1, done };
  }

  land = land.map((thing) => {
    if (back.has(thing)) return healed(thing);
    if (!isOver || !thing.hurt) return thing;
    const { name, index } = names.get(thing.date);
    return { ...healed(thing), scar: index > 0 ? name : 'weeds' };
  });
  return { land, repair, mend };
}