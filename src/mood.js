// The timeline of the last days: what each one was, and what the narrator says about it.
// No drawing happens here. Nothing is saved: a day keeps its word and its line because they follow
// from the land, the day, and how many days like it came before.
import { DECAY, MOOD } from './settings.js';
import { addDays, dayNumber } from './rules.js';
import { MOOD_LINES, MOOD_WORDS, NO_DATA } from './narrator.js';
import { randomAt } from './world.js';

// The place of the nth pick in a list: all of it comes once, in an order of its own, before anything
// comes back, and never twice in a row.
function pickAt(length, nth, seed, salt) {
  const order = (lap) => Array.from({ length }, (_, i) => i)
    .sort((a, b) => randomAt(seed, lap, a, salt) - randomAt(seed, lap, b, salt));
  const lap = Math.floor(nth / length);
  const now = order(lap);
  if (lap > 0 && length > 1 && now[0] === order(lap - 1).at(-1)) now.push(now.shift());
  return now[nth % length];
}
const SALTS = { more: 501, less: 502, rest: 503, neglect: 504, few: 505 };

// Every day since the first, up to and with `last`. An arrow compares with the day before, and with
// nothing at all after a day that was rested or neglected, so that coming back is always "more".
function moodsUntil(entries, last) {
  const byDate = new Map(entries.map((entry) => [entry.date, entry]));
  const moods = [];
  let [resting, away, before] = [0, 0, 0];
  for (let date = entries[0].date; date <= last; date = addDays(date, 1)) {
    const { steps = 0, growth = null, paused = false } = byDate.get(date) ?? {};
    resting = paused ? resting + 1 : 0;
    if (!paused) away = growth ? 0 : away + 1; // a rested day neither adds to neglect nor ends it
    const look = paused ? 'rest' : steps === 0 ? 'neglect' : steps >= before ? 'more' : 'less';
    const change = Math.abs(steps / before - 1);
    const few = look !== 'rest' && steps > 0 && !growth;
    const strength = few ? () => 0 : {
      rest: () => MOOD.restDays.filter((days) => resting >= days).length,
      neglect: () => DECAY.stages.slice(1).filter(({ newest }) => away >= newest).length, // weeds, ruins
    }[look] ?? (() => (before === 0 ? 1 : MOOD.changes.filter((limit) => change >= limit).length));
    moods.push({ date, look, steps, strength: strength(), few });
    before = steps;
  }
  return moods;
}

// The last days, oldest first. It ends with today once something was stored, or else with yesterday.
export function timeline(save, today) {
  const entries = save.entries.filter(({ date }) => date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!entries.length) return [];
  const last = entries.at(-1).date === today ? today : addDays(today, -1);
  const seen = {};
  const nth = (name) => { seen[name] = (seen[name] ?? -1) + 1; return seen[name]; };
  const moods = moodsUntil(entries, last).map((mood) => {
    const { look, strength, few } = mood;
    const [words, kind] = [MOOD_WORDS[look][strength], few ? 'few' : look];
    return {
      ...mood,
      word: words[pickAt(words.length, nth(look + strength), save.seed, SALTS[look] + 10 * (strength + 1))],
      line: MOOD_LINES[kind][pickAt(MOOD_LINES[kind].length, nth(kind), save.seed, SALTS[kind])],
    };
  });
  const start = addDays(last, 1 - MOOD.days);
  const missing = Math.max(0, dayNumber(entries[0].date) - dayNumber(start));
  return [
    ...Array.from({ length: missing }, (_, i) => ({ date: addDays(start, i), look: 'none', steps: 0, strength: 0, few: false, ...NO_DATA })),
    ...moods.slice(missing - MOOD.days),
  ];
}
