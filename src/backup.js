// Backups: a land as a file, to keep somewhere safe or to open on another device.
//
// The file is plain text (.txt), because every phone and computer can save, send and open that.
// Chrome on Android refuses to share most other kinds.
//
// WHAT AN OLDER FILE LOOKS LIKE MUST ALWAYS STAY READABLE. If the file ever changes, raise
// FORMAT and keep reading the older ones.
import { landToday, upgrade } from './rules.js';
import { looksRight, NEWEST } from './save.js';
import { BACKUP } from './settings.js';
import { createLandscape } from './landscape.js';

const FORMAT = 1;
const LARGEST = 20e6; // letters; a land of a year has about 130,000

// A number that changes if even one letter of the save does. It finds damage; it is not a secret lock.
function checkOf(text) {
  let sum = 2166136261;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 16777619);
  return (sum >>> 0).toString(16);
}

const refuse = (text) => { throw Object.assign(new Error(text), { forUser: true }); };

// `made` is the day of the backup, `test` whether the land comes from test mode.
export function pack(save, { made, test }) {
  return JSON.stringify({
    about: 'A backup of a Wildstep land. Open it in Wildstep, with "Open a backup". Please do not change this file.',
    app: 'wildstep', format: FORMAT, test, made, check: checkOf(JSON.stringify(save)), save,
  });
}

// Reads such a file, and tries everything the app will do with it, before anything is replaced.
// Stops with an error whose text can be shown if something is wrong.
export function unpack(text, { today, test }) {
  let file = null;
  try { if (text.length < LARGEST) file = JSON.parse(text.trim()); } catch { /* told below */ }
  if (file?.app !== 'wildstep') {
    refuse(text.includes('"app":"wildstep"') ? 'This backup is damaged, so it was not opened.' : 'This is not a Wildstep backup.');
  }
  if (file.format > FORMAT || file.save?.version > NEWEST) refuse('This backup comes from a newer version of Wildstep. Close Wildstep, open it again, and then try once more.');
  if (file.test && !test) refuse('This backup comes from test mode, so it cannot replace your real land.');
  try {
    if (file.check !== checkOf(JSON.stringify(file.save)) || !looksRight(file.save) || !/^\d{4}-\d\d-\d\d$/.test(file.made)) throw new Error('It does not add up.');
    const save = upgrade(file.save);
    createLandscape(save.seed, landToday(save, test ? file.made : today), [], save.nature);
    return { save, made: file.made };
  } catch (error) {
    console.error(error);
    return refuse('This backup is damaged, so it was not opened.');
  }
}

// Where the land is kept in this browser, next to the one that was there before and the date of the
// last backup. `dayName` is where test mode keeps its pretend day, which belongs to the land.
export function createVault(name, dayName = null, storage = localStorage) {
  const [beforeName, dateName] = [`${name}-before`, `${name}-backup`];
  const readAs = (key) => { try { return JSON.parse(storage.getItem(key)); } catch { return null; } };
  const put = (key, value) => (value === null || value === undefined ? storage.removeItem(key) : storage.setItem(key, value));
  const all = () => ({ save: storage.getItem(name), backup: storage.getItem(dateName), day: dayName && storage.getItem(dayName) });

  // The land that is there now is set aside first. If there is no room for that, nothing changes.
  // After a wrong file and then the right one, it is still the land from before both that is kept.
  function replace({ save, backup, day }, opening) {
    const [now, before] = [all(), readAs(beforeName)];
    const kept = opening && before?.opened && before.opened === now.save ? before : now;
    storage.setItem(beforeName, JSON.stringify({ ...kept, opened: opening ? save : null }));
    put(name, save);
    put(dateName, backup);
    if (dayName) put(dayName, day);
  }
  return {
    // The land of now, or null if it cannot be read.
    land() { const save = readAs(name); return looksRight(save) ? save : null; },
    // The day of the last backup of this land, or null.
    lastBackup(seed = readAs(name)?.seed) { const last = readAs(dateName); return last && last.seed === seed ? last.date : null; },
    noteBackup: (date) => put(dateName, JSON.stringify({ date, seed: readAs(name).seed })),
    open: ({ save, made }) => replace({ save: JSON.stringify(save), backup: JSON.stringify({ date: made, seed: save.seed }), day: made }, true),
    before() { try { const save = JSON.parse(readAs(beforeName).save); return looksRight(save) ? save : null; } catch { return null; } },
    // For a rescue: there is no button for it. The two lands change places, so it can itself be undone.
    goBack() { const before = readAs(beforeName); if (before?.save) replace(before, false); },
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dateOf = (day) => { const [year, month, date] = day.split('-').map(Number); return new Date(year, month - 1, date); };
export const inWords = (day) => dateOf(day).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

// What to say about a land when two are compared.
export const factsOf = ({ entries }) => ({
  active: entries.filter(({ growth }) => growth).length,
  steps: entries.reduce((sum, entry) => sum + entry.steps, 0),
  last: entries.map(({ date }) => date).sort().at(-1) ?? null,
});

// Whether the land in a backup is `older` or `newer` than the one of now, the `same`, or `level`:
// another land that was last updated on the same day.
export function compareLands(backup, now) {
  const related = backup.seed === now.seed;
  if (related && JSON.stringify(backup.entries) === JSON.stringify(now.entries)) return 'same';
  const [theirs, ours] = [factsOf(backup), factsOf(now)];
  if (theirs.last !== ours.last) return (theirs.last ?? '') < (ours.last ?? '') ? 'older' : 'newer';
  if (!related) return 'level';
  return theirs.steps < ours.steps ? 'older' : 'newer';
}

export const daysFrom = (day, today) => Math.round((dateOf(today) - dateOf(day)) / DAY_MS);
// Whether it is time for a new backup. A land that has not changed since the last one needs none.
export function isDue({ entries }, last, today) {
  const fresh = entries.filter(({ paused }) => !paused).map(({ date }) => date).filter((date) => !last || date > last).sort();
  return fresh.length > 0 && daysFrom(last ?? fresh[0], today) > BACKUP.remindAfter;
}
