// What the journal knows: totals, streaks, the calendar and distances. No drawing happens here.
import { JOURNAL, SKY } from './settings.js';
import { addDays, dayNumber } from './rules.js';

// Real places only (user's wish). Towns as [name, latitude, longitude]; their distance from
// Norrköping is worked out in a straight line. The rest as [text, kilometres].
const TOWNS = [
  ['Linköping', 58.41, 15.62], ['Örebro', 59.27, 15.21], ['Stockholm', 59.33, 18.07], ['Visby', 57.64, 18.30],
  ['Gothenburg', 57.71, 11.97], ['Oslo', 59.91, 10.75], ['Copenhagen', 55.68, 12.57], ['Helsinki', 60.17, 24.94],
  ['Berlin', 52.52, 13.40], ['Amsterdam', 52.37, 4.90], ['Vienna', 48.21, 16.37], ['London', 51.51, -0.13],
  ['Paris', 48.86, 2.35], ['Rome', 41.90, 12.50], ['Reykjavik', 64.15, -21.94], ['Athens', 37.98, 23.73],
  ['Madrid', 40.42, -3.70], ['Lisbon', 38.72, -9.14], ['Cairo', 30.04, 31.24], ['Dubai', 25.20, 55.27],
  ['New York', 40.71, -74.01], ['Beijing', 39.90, 116.40], ['Tokyo', 35.68, 139.69], ['Cape Town', -33.92, 18.42],
  ['Buenos Aires', -34.60, -58.38], ['Sydney', -33.87, 151.21],
];
const OTHERS = [
  ['the height of the Eiffel Tower', 0.33], ['the height of Kebnekaise', 2.1], ['the length of the Öresund Bridge', 7.8],
  ['the height of Mount Everest', 8.849], ['the depth of the Mariana Trench', 10.9], ['the English Channel at its narrowest', 33],
  ['the way straight up into space', 100], ['straight through the middle of the Earth', 12742],
  ['once around the Earth, along the Equator', 40075], ['twice around the Earth', 80150], ['the way to the Moon', 384400],
];

function straightLine(latitude, longitude) {
  const rad = Math.PI / 180;
  const a = Math.sin((latitude - SKY.latitude) * rad / 2) ** 2
    + Math.cos(latitude * rad) * Math.cos(SKY.latitude * rad) * Math.sin((longitude - SKY.longitude) * rad / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

// Nearest first.
export const PLACES = [
  ...TOWNS.map(([town, latitude, longitude]) => ({ text: `Norrköping to ${town}`, km: straightLine(latitude, longitude) })),
  ...OTHERS.map(([text, km]) => ({ text, km })),
].sort((a, b) => a.km - b.km);

// The last place that was passed and the next one ahead; either can be missing.
export const placesAround = (km) => ({
  passed: PLACES.findLast((place) => place.km <= km) ?? null,
  next: PLACES.find((place) => place.km > km) ?? null,
});

export function sumUpJournal(save, today) {
  const entries = save.entries.filter(({ date }) => date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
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

  // Today only counts once its steps are in.
  const end = entries.at(-1).date === today ? today : addDays(today, -1);
  const days = dayNumber(end) - dayNumber(entries[0].date) + 1 - entries.filter(({ paused }) => paused).length;
  return {
    first: entries[0].date,
    steps,
    km: steps * JOURNAL.metresPerStep / 1000,
    walked: entries.filter(({ growth }) => growth).length,
    best: entries.reduce((most, entry) => (entry.steps > most.steps ? entry : most)),
    longest,
    weekly: days >= 7 ? Math.round(steps / days * 7) : null, // too early to say in the first week
  };
}

// How bright a day is, from 1 to 5, compared with the average day of this person. 1 grew nothing.
function levelOf({ steps, growth }, average) {
  return growth ? 2 + JOURNAL.shades.filter((share) => steps >= average * share).length : 1;
}

// One month, such as '2026-12', as days from Monday on. `blanks` is the empty room before the 1st.
export function monthOf(save, month, today) {
  const counting = save.entries.filter(({ growth }) => growth);
  const average = counting.reduce((sum, entry) => sum + entry.steps, 0) / Math.max(1, counting.length);
  const entries = new Map(save.entries.map((entry) => [entry.date, entry]));
  const first = [...entries.keys()].sort()[0];
  const days = [];
  for (let date = `${month}-01`; date.startsWith(month); date = addDays(date, 1)) {
    const entry = date <= today ? entries.get(date) : null;
    const paused = Boolean(entry?.paused);
    const steps = paused ? null : entry?.steps ?? null;
    days.push({ date, steps, paused, level: steps === null ? 0 : levelOf(entry, average), missed: !entry && Boolean(first) && date > first && date < today });
  }
  return { blanks: (dayNumber(`${month}-01`) + 3) % 7, days }; // day 0, 1 January 1970, was a Thursday
}

export function shiftMonth(month, by) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}
