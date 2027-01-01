// Records: four numbers, and fireworks that celebrate them (fireworks.js).
//
// The whole show plays once a day, the first time this tab is opened, and again that day only when a new
// record is set or the current streak catches up with the longest one. A tap finishes it at once. At any
// other time the explosion simply hangs there, and the comets circle it.
import { drawFireworks, planShow } from './fireworks.js';
import { isCalm, setUpCanvas } from './canvas.js';
import { isRecord, sumUp } from './statistics.js';

// How far the day got, for `isNew`: a record counts for more than a ring that closes.
export const levelOf = (record, { streak, longest }) => (record ? 2 : 0) + (streak && streak >= longest ? 1 : 0);

export function setUpRecords({ store, clock, isNew }) {
  const part = document.getElementById('records');
  const canvas = part.querySelector('canvas');
  const numbers = Object.fromEntries(['highest', 'beaten', 'streak', 'longest'].map((name) => [name, part.querySelector(`.${name}`)]));
  let plan = null;
  let [passed, ahead] = [0, 0]; // seconds on the screen, and how far the show is ahead of them
  let homes = null; // where the comets are born: the middle of each streak's number

  function findHomes(w, h) {
    if (homes?.w === w && homes.h === h) return homes;
    const all = canvas.getBoundingClientRect(), text = document.createRange();
    const middleOf = (number) => {
      text.selectNodeContents(number);
      const [across, high] = [text.getBoundingClientRect(), number.getBoundingClientRect()];
      return [(across.left + across.right) / 2 - all.left, (high.top + high.bottom) / 2 - all.top];
    };
    homes = { w, h, streak: middleOf(numbers.streak), longest: middleOf(numbers.longest) };
    return homes;
  }

  const { play } = setUpCanvas(canvas, (c, w, h, seconds) => {
    passed = seconds;
    const t = seconds + ahead;
    for (const [name, number] of Object.entries(plan.shownAt(t))) {
      if (numbers[name].textContent !== String(number)) numbers[name].textContent = number;
    }
    drawFireworks(c, w, h, plan, t, findHomes(w, h));
  });

  part.addEventListener('click', () => {
    if (plan && passed + ahead < plan.end) ahead = plan.settled - passed;
  });

  return function show() {
    const [save, today] = [store.read(), clock.today()];
    const all = sumUp(save, today);
    plan = planShow(all);
    homes = null;
    numbers.streak.textContent = all.streak;
    numbers.longest.textContent = all.longest;
    part.querySelector('.beaten + p').textContent = all.beaten === 1 ? 'Time beaten.' : 'Times beaten.';
    ahead = !isCalm.matches && isNew('records', today, levelOf(isRecord(save, today), all)) ? 0 : plan.settled;
    play();
  };
}
