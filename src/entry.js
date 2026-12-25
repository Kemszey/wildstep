// The step field, the Save button and the "is this right?" question.
import { STEPS } from './settings.js';
import { advanceTo, enterSteps, isLocked, isUnusuallyHigh, parseSteps } from './rules.js';

const pretty = (n) => n.toLocaleString('en-GB');

export function setUpEntry({ store, clock, onChange }) {
  const form = document.getElementById('entry');
  const field = document.getElementById('steps');
  const button = document.getElementById('save');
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
    if (newDay || document.activeElement !== field) field.value = entry ? entry.steps : '';
    button.textContent = entry ? 'Update' : 'Save';
    onChange(save);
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
    if (steps === 0 && !todaysEntry(save)) {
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
    const counts = todaysEntry(store.read()).growth !== null;
    status.textContent = counts
      ? `Saved: ${pretty(steps)} steps today.`
      : `Saved: ${pretty(steps)} steps. That's too few for the land to grow today.`;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit().catch((error) => {
      console.error(error);
      status.textContent = 'Your steps could not be saved. Nothing has been lost; please try again.';
    });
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
