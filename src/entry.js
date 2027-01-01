// The step field and the buttons to rest and to bank steps. What they say is in popups.js. What the
// user sees as "rest" is still called a pause in the code and in the saves.
import { STEPS } from './settings.js';
import { inWords } from './backup.js';
import { alreadyLocked, banked, failed, holdOn, invalid, landmark, newDay, newRecord, noRestLeft, notYet, resting, tooLow } from './popups.js';
import { isRecord, sumUp } from './statistics.js';
import { protect } from './save.js';
import { advanceTo, enterSteps, isLocked, isUnusuallyHigh, parseSteps, pausesOn, pauseToday } from './rules.js';

const PAUSED = 'RESTING'; // what the field says on a paused day

// `newLandmark` tells which landmark was reached between two saves, if any.
export function setUpEntry({ store, clock, popup, newLandmark, onChange }) {
  const form = document.getElementById('entry');
  const field = document.getElementById('steps');
  const button = document.getElementById('save');
  const pauseButton = document.getElementById('pause');
  let shownDay = null;
  let emptied = false; // the number from before the pause was wiped out by hand

  const todaysEntry = (save) => save.entries.find((e) => e.date === shownDay);

  // Shows today's number. Leaves the field alone if someone is typing in it,
  // unless a new day has begun.
  function refresh() {
    const day = clock.today();
    const isNewDay = day !== shownDay;
    shownDay = day;
    const save = store.read();
    const entry = todaysEntry(save);
    if (isNewDay) emptied = false;
    if (isNewDay || document.activeElement !== field) field.value = entry?.paused ? PAUSED : entry?.steps ?? '';
    showStored();
    showPause(save);
    onChange(save);
  }

  // Green once the number in the field is the one that is stored.
  function showStored() {
    const entry = todaysEntry(store.read());
    const stored = Boolean(entry) && !entry.paused && parseSteps(field.value) === entry.steps;
    field.className = stored ? 'stored' : field.value === PAUSED ? 'paused' : '';
    button.classList.toggle('lit', stored);
    button.title = entry ? 'Update your steps' : 'Bank your steps';
    button.setAttribute('aria-label', button.title);
  }

  // On a paused day the field says so. The number from before comes back when the field is
  // touched, so that a wrong button is easy to put right.
  field.addEventListener('focus', () => {
    if (field.value === PAUSED) field.value = (!emptied && todaysEntry(store.read())?.typed) || '';
    showStored();
  });
  field.addEventListener('blur', () => {
    const entry = todaysEntry(store.read());
    if (entry?.paused && (field.value.trim() === '' || field.value === String(entry.typed))) {
      emptied = field.value.trim() === '';
      field.value = PAUSED;
    }
    showStored();
  });
  field.addEventListener('input', showStored);

  // A cross once all pause days are used. A tap still says why it cannot be used.
  function showPause(save) {
    const { isPaused, left, begun } = pausesOn(save, shownDay);
    pauseButton.classList.toggle('lit', isPaused);
    pauseButton.querySelector('use').setAttribute('href', !isPaused && left === 0 ? '#i-none' : '#i-rest');
    pauseButton.setAttribute('aria-pressed', String(isPaused));
    pauseButton.setAttribute('aria-disabled', String(!isPaused && (!begun || left === 0)));
  }

  function pause() {
    if (dayHasChanged()) return;
    const save = store.read();
    if (isLocked(save, shownDay)) {
      popup.show(alreadyLocked());
      return;
    }
    const { isPaused, left, begun, renews } = pausesOn(save, shownDay);
    if (!isPaused && !begun) {
      popup.show(notYet());
      return;
    }
    if (!isPaused && left === 0) {
      popup.show(noRestLeft(inWords(renews)));
      return;
    }
    const typed = parseSteps(field.value);
    if (!isPaused) {
      store.write(pauseToday(save, shownDay, typed > 0 && typed <= STEPS.most ? typed : null));
      emptied = false;
    }
    field.blur();
    popup.show(resting(pausesOn(store.read(), shownDay).left));
    refresh();
  }

  function dayHasChanged() {
    if (clock.today() === shownDay) return false;
    refresh();
    popup.show(newDay());
    return true;
  }

  async function submit() {
    if (dayHasChanged()) return;
    const paused = field.value === PAUSED;
    const before = paused && !emptied ? todaysEntry(store.read())?.typed : null;
    if (paused && !before) {
      field.focus(); // there is no number to store yet
      return;
    }
    const steps = before || parseSteps(field.value);
    let save = store.read();
    const isUpdate = Boolean(todaysEntry(save)) && !todaysEntry(save).paused;
    if (steps === null || steps > STEPS.most || (steps === 0 && !isUpdate)) {
      popup.show(invalid(STEPS.most));
      return;
    }
    if (isLocked(save, shownDay)) {
      popup.show(alreadyLocked());
      return;
    }
    if (isUnusuallyHigh(advanceTo(save, shownDay), shownDay, steps)) {
      if (!await popup.ask(holdOn(steps))) {
        field.select();
        return;
      }
      if (dayHasChanged()) return;
      save = store.read();
    }

    store.write(enterSteps(save, shownDay, steps));
    protect(); // not awaited: the answer changes nothing here
    field.blur();
    const latest = store.read();
    const counts = todaysEntry(latest).growth !== null;
    const { begun, left } = pausesOn(latest, shownDay);
    // The pop-ups come first: what has grown waits behind them.
    // A record is told once: updating the steps after it is only banking again.
    const beaten = isRecord(latest, shownDay) && !isRecord(save, shownDay);
    popup.show(!counts ? tooLow(begun && left > 0, sumUp(latest, shownDay).streak > 0) : beaten ? newRecord(steps) : banked(steps));
    const reached = newLandmark(save, latest);
    if (reached) popup.show(landmark(reached));
    refresh();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit().catch((error) => {
      console.error(error);
      popup.show(failed('Your steps could not be saved.'));
    });
  });

  pauseButton.addEventListener('click', () => {
    try { pause(); } catch (error) {
      console.error(error);
      popup.show(failed('Your rest day could not be saved.'));
    }
  });

  refresh();
  form.hidden = false;

  // Notices midnight, coming back to the app, and changes in another tab.
  const check = () => {
    if (!document.hidden && !popup.isAsking() && clock.today() !== shownDay) refresh();
  };
  setInterval(check, 20000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('storage', () => { if (!popup.isAsking()) refresh(); });

  return { refresh };
}
