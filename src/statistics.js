// What the statistics know: totals, averages, streaks. No drawing happens here.
// Nothing extra is saved: all of it follows from the entries.
import { PAUSE, STATISTICS, STEPS } from './settings.js';
import { addDays, advanceTo, dayNumber, pausesOn, usualSteps } from './rules.js';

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
  let [highest, beaten] = [0, 0];
  for (const entry of entries) {
    if (entry.steps <= highest) continue;
    if (highest > 0) beaten += 1; // the first steps beat nothing
    highest = entry.steps;
  }
  const { left } = pausesOn(save, today);
  return {
    first: entries[0].date,
    steps,
    km: kmOf(steps),
    highest,
    beaten,
    active: entries.filter(({ growth }) => growth).length,
    paused: PAUSE.days - left, // in this year of 365 days, so that it adds up with the days left
    left,
    neglected: dayNumber(today) - dayNumber(entries[0].date) - lived, // today is not over yet
    away: entries.at(-1).date === today && entries.at(-1).growth ? 0 : advanceTo(save, today).missed, // in a row, now
    streak: before && before >= yesterday ? streak : 0,
    longest,
  };
}

// Whether today has more steps than any day before it. The first day beats nothing, as in `beaten` above.
export function isRecord(save, today) {
  const best = Math.max(0, ...save.entries.filter(({ date }) => date < today).map(({ steps }) => steps));
  return best > 0 && save.entries.some(({ date, steps }) => date === today && steps > best);
}

// Today's steps against the rolling average. `fills` says how full both stretches of the bar are: the
// first ends where a day begins to count, the second at the average. The very first day always counts.
export function todayOf(save, today) {
  const entry = save.entries.find(({ date }) => date === today);
  const first = !save.entries.some(({ date, growth }) => date < today && growth);
  const [steps, usual] = [entry?.steps ?? 0, usualSteps(save, today)];
  const average = Math.round(usual);
  const needed = first ? 1 : Math.ceil(usual * STEPS.smallShare);
  const counts = Boolean(entry?.growth);
  const beaten = !first && counts && steps >= average;
  const beyond = first || !counts ? 0 : Math.min(1, (steps - needed) / (average - needed));
  return { steps, average: first ? null : average, needed, first, rested: Boolean(entry?.paused), counts, beaten, fills: [counts ? 1 : steps / needed, beaten ? 1 : beyond] };
}
