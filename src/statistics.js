// What the statistics know: totals, averages, streaks. No drawing happens here.
// Nothing extra is saved: all of it follows from the entries.
import { DECAY, PAUSE, STATISTICS, STEPS } from './settings.js';
import { addDays, advanceTo, dayNumber, pausesOn, startsAfresh, usualSteps } from './rules.js';

export const kmOf = (steps) => steps * STATISTICS.metresPerStep / 1000;
export const entriesUntil = (save, today) => save.entries.filter(({ date }) => date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));

export function sumUp(save, today) {
  const entries = entriesUntil(save, today);
  if (!entries.length) return null;
  const steps = entries.reduce((sum, entry) => sum + entry.steps, 0);

  let [longest, streak, before] = [0, 0, null];
  for (const { date, growth, paused } of entries) {
    const follows = before && dayNumber(date) === dayNumber(before) + 1;
    if (paused && follows) before = date; // a paused day neither breaks a streak nor makes it longer
    if (!growth) continue; // a day that is too small breaks a streak, as it does not stop decay
    streak = follows ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    before = date;
  }
  const yesterday = addDays(today, -1);
  const lived = entries.filter(({ date, growth, paused }) => date < today && (growth || paused)).length;
  const records = []; // the highest step counts, one after another, as each was beaten
  for (const entry of entries) if (entry.steps > (records.at(-1) ?? 0)) records.push(entry.steps);
  const { left, renews } = pausesOn(save, today);
  return {
    first: entries[0].date,
    steps,
    km: kmOf(steps),
    records,
    highest: records.at(-1) ?? 0,
    beaten: Math.max(0, records.length - 1), // the first steps beat nothing
    active: entries.filter(({ growth }) => growth).length,
    paused: PAUSE.days - left, // in this year of 365 days, so that it adds up with the days left
    left,
    renews, // the day when there are new ones
    neglected: dayNumber(today) - dayNumber(entries[0].date) - lived, // today is not over yet
    away: entries.at(-1).date === today && entries.at(-1).growth ? 0 : advanceTo(save, today).missed, // in a row, now
    streak: before && before >= yesterday ? streak : 0,
    longest,
  };
}

// How neglected the land is, in days, for the heartbeat. Missed days add up, and each active day repairs
// one stage, as in `afterWalking` in rules.js. So after a break it recovers together with the land, while
// the days of neglect in a row are 0 at once. What is beyond repair begins anew, healthy.
export function pulseOf(save, today) {
  const entries = new Map(save.entries.map((entry) => [entry.date, entry]));
  const first = [...entries.keys()].sort()[0];
  let neglect = 0;
  for (let day = first; day && day <= today; day = addDays(day, 1)) {
    const entry = entries.get(day);
    if (entry?.growth) {
      const better = DECAY.stages.findLastIndex(({ newest }) => neglect >= newest) - 1;
      neglect = better < 0 || neglect >= DECAY.lostAfter ? 0 : DECAY.stages[better].newest;
    } else if (!entry?.paused && day < today) neglect += 1; // today is not over yet
  }
  return neglect;
}

// Whether today has more steps than any day before it. The first day beats nothing, as in `beaten` above.
export function isRecord(save, today) {
  const best = Math.max(0, ...save.entries.filter(({ date }) => date < today).map(({ steps }) => steps));
  return best > 0 && save.entries.some(({ date, steps }) => date === today && steps > best);
}

// Today's steps against the rolling average. `needed` is where a day begins to count, and `beaten` says
// whether the average was reached. The very first day always counts, and has no average yet. The first day
// back on a lost land (`afresh`) always counts too.
export function todayOf(save, today) {
  const entry = save.entries.find(({ date }) => date === today);
  const first = !save.entries.some(({ date, growth }) => date < today && growth);
  const [steps, usual] = [entry?.steps ?? 0, usualSteps(save, today)];
  const average = Math.round(usual);
  const afresh = !first && startsAfresh(advanceTo(save, today));
  const needed = first || afresh ? 1 : Math.ceil(usual * STEPS.smallShare);
  const counts = Boolean(entry?.growth);
  return { steps, average: first ? null : average, needed, first, afresh, rested: Boolean(entry?.paused), counts, beaten: !first && counts && steps >= average };
}
