// Shows the journal. What it says is worked out in journal.js.
import { inWords } from './backup.js';
import { monthOf, placesAround, shiftMonth, sumUpJournal } from './journal.js';

const number = (value) => Math.round(value).toLocaleString('en-GB');
const distance = (km) => `${km < 10 ? km.toLocaleString('en-GB', { maximumFractionDigits: 1 }) : number(km)} km`;
const monthName = (month) => new Date(`${month}-15T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const count = (value, word) => `${number(value)} ${word}${value === 1 ? '' : 's'}`;

export function setUpJournal({ store, clock }) {
  const dialog = document.getElementById('journal');
  const find = (selector) => dialog.querySelector(selector);
  const [earlier, later, grid, chosen] = [find('.earlier'), find('.later'), find('.days'), find('.chosen')];
  let save = null;
  let today = null;
  let month = null;

  const say = ({ date, steps, missed, paused }) => `${inWords(date)}: ${paused ? 'Paused' : steps !== null ? count(steps, 'step') : missed ? 'no steps entered' : date === today ? 'no steps yet' : 'nothing to show'}`;

  function choose(button, day) {
    grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    chosen.textContent = say(day);
  }

  function showMonth() {
    const { blanks, days } = monthOf(save, month, today);
    find('.month').textContent = monthName(month);
    earlier.disabled = month <= save.entries.map(({ date }) => date).sort()[0].slice(0, 7);
    later.disabled = month >= today.slice(0, 7);
    grid.replaceChildren(...days.map((day, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = i + 1;
      button.className = `${day.paused ? 'paused' : `level-${day.level}`}${day.date === today ? ' today' : ''}`;
      button.disabled = day.steps === null && !day.missed && !day.paused && day.date !== today;
      button.setAttribute('aria-label', say(day));
      button.setAttribute('aria-pressed', 'false');
      if (i === 0) button.style.gridColumnStart = blanks + 1;
      button.addEventListener('click', () => choose(button, day));
      return button;
    }));
    const walked = days.filter(({ steps }) => steps !== null);
    chosen.textContent = walked.length
      ? `${count(walked.reduce((sum, { steps }) => sum + steps, 0), 'step')} this month. Tap a day to see its steps.`
      : 'No steps this month.';
  }

  function show() {
    // The latest steps, also if they were typed in another window.
    save = store.read();
    today = clock.today();
    const sums = sumUpJournal(save, today);
    find('.empty').hidden = Boolean(sums);
    find('.full').hidden = !sums;
    if (!sums) return;

    const { passed, next } = placesAround(sums.km);
    find('.km').textContent = distance(sums.km);
    find('.since').textContent = `Your total distance since day one, ${inWords(sums.first)}. That is ${count(sums.steps, 'step')}.`;
    find('.passed').textContent = passed ? `Further than: ${passed.text} (${distance(passed.km)})` : '';
    find('.next').textContent = next ? `Next: ${next.text} (${distance(next.km)}). ${distance(next.km - sums.km)} to go.` : '';
    const from = passed?.km ?? 0;
    find('.way').hidden = !next;
    if (next) find('.way span').style.width = `${(sums.km - from) / (next.km - from) * 100}%`;

    find('.best').textContent = count(sums.best.steps, 'step');
    find('.best-day').textContent = inWords(sums.best.date);
    find('.streak').textContent = count(sums.longest, 'day');
    find('.walked').textContent = count(sums.walked, 'day');
    find('.weekly').textContent = sums.weekly === null ? 'After your first week' : count(sums.weekly, 'step');
    month = today.slice(0, 7);
    showMonth();
  }

  for (const [button, by] of [[earlier, -1], [later, 1]]) {
    button.addEventListener('click', () => { month = shiftMonth(month, by); showMonth(); });
  }
  dialog.addEventListener('opening', show);
}
