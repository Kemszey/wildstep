// The step field, the Save and Pause buttons and the "is this right?" question.
import { PAUSE, STEPS } from './settings.js';
import { inWords } from './backup.js';
import { advanceTo, enterSteps, isLocked, isUnusuallyHigh, parseSteps, pausesOn, pauseToday } from './rules.js';

const pretty = (n) => n.toLocaleString('en-GB');

export function setUpEntry({ store, clock, onChange }) {
  const form = document.getElementById('entry');
  const field = document.getElementById('steps');
  const button = document.getElementById('save');
  const pauseButton = document.getElementById('pause');
  const status = document.getElementById('status');
  const dialog = document.getElementById('confirm');
  const question = document.getElementById('question');
  let shownDay = null;

  const todaysEntry = (save) => save.entries.find((e) => e.date === shownDay);

  // Shows today's number. Leaves the field alone if someone is typing in it,
  // unless a new day has begun.
  function refresh() {
    const day = clock.today();
    const newDay = day !== shownDay;
    shownDay = day;
    const save = store.read();
    const entry = todaysEntry(save);
    if (newDay) status.textContent = '';
    // After a pause the number stays, so that a wrong button is easy to put right.
    const number = entry?.paused ? entry.typed : entry?.steps;
    if (newDay || document.activeElement !== field) field.value = number ?? '';
    button.textContent = number === undefined ? 'Save' : 'Update';
    showPause(save);
    onChange(save);
  }

  // Greyed out when it cannot be used, but a tap still says why.
  function showPause(save) {
    const { isPaused, left, begun } = pausesOn(save, shownDay);
    pauseButton.setAttribute('aria-pressed', String(isPaused));
    pauseButton.setAttribute('aria-disabled', String(!isPaused && (!begun || left === 0)));
    pauseButton.querySelector('b').textContent = isPaused ? 'Paused' : 'Pause';
    pauseButton.querySelector('small').textContent = `${left} left`;
  }

  function pause() {
    if (dayHasChanged()) return;
    const save = store.read();
    if (isLocked(save, shownDay)) {
      status.textContent = 'This day is already locked. Please check the date on your device.';
      return;
    }
    const { isPaused, left, begun, renews } = pausesOn(save, shownDay);
    if (!isPaused && !begun) {
      status.textContent = 'You can pause from the day after your first steps.';
      return;
    }
    if (!isPaused && left === 0) {
      status.textContent = `All ${PAUSE.days} pause days are used. You get new ones on ${inWords(renews)}.`;
      return;
    }
    const typed = parseSteps(field.value);
    if (!isPaused) store.write(pauseToday(save, shownDay, typed > 0 && typed <= STEPS.most ? typed : null));
    field.blur();
    refresh();
    status.textContent = 'Paused today. Nothing grows, and nothing is lost.'
      + (todaysEntry(store.read()).typed ? ' To use your steps instead, press Update.' : '');
  }

  function askIfRight(steps) {
    question.textContent = `${pretty(steps)} steps is a lot. Is this right?`;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
    });
  }

  function dayHasChanged() {
    if (clock.today() === shownDay) return false;
    refresh();
    status.textContent = 'A new day has begun, so yesterday is locked. Type today\'s steps.';
    return true;
  }

  async function submit() {
    if (dayHasChanged()) return;
    const steps = parseSteps(field.value);
    if (steps === null) {
      status.textContent = 'Type your steps as a whole number, like 6200.';
      return;
    }
    if (steps > STEPS.most) {
      status.textContent = 'That number is too big. Please check it.';
      return;
    }
    let save = store.read();
    if (steps === 0 && (!todaysEntry(save) || todaysEntry(save).paused)) {
      status.textContent = 'Type at least 1 step.';
      return;
    }
    if (isLocked(save, shownDay)) {
      status.textContent = 'This day is already locked. Please check the date on your device.';
      return;
    }
    if (isUnusuallyHigh(advanceTo(save, shownDay), shownDay, steps)) {
      if (!await askIfRight(steps)) {
        field.select();
        return;
      }
      if (dayHasChanged()) return;
      save = store.read();
    }

    store.write(enterSteps(save, shownDay, steps));
    field.blur();
    refresh();
    const latest = store.read();
    const counts = todaysEntry(latest).growth !== null;
    const { begun, left } = pausesOn(latest, shownDay);
    status.textContent = counts
      ? `Saved: ${pretty(steps)} steps today.`
      : `Saved: ${pretty(steps)} steps. That's too few for your land to grow.`
        + (begun && left > 0 ? ' You can still press Pause.' : '');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit().catch((error) => {
      console.error(error);
      status.textContent = 'Your steps could not be saved. Nothing has been lost; please try again.';
    });
  });

  pauseButton.addEventListener('click', () => {
    try { pause(); } catch (error) {
      console.error(error);
      status.textContent = 'The pause could not be saved. Nothing has been lost; please try again.';
    }
  });

  refresh();
  form.hidden = false;

  // Notices midnight, coming back to the app, and changes in another tab.
  const check = () => {
    if (!document.hidden && !dialog.open && clock.today() !== shownDay) refresh();
  };
  setInterval(check, 20000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('storage', () => { if (!dialog.open) refresh(); });

  return { refresh };
}
