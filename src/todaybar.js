// The bar of today: minus, a stretch, flame, a stretch, plus. What was reached lights up, and the flame
// and the plus say so.
//
// It fills slowly, but only the first time it is seen after steps were banked. After that it is simply
// there. A tap finishes it at once.
import { TODAY } from './settings.js';
import { sumUp, todayOf } from './statistics.js';
import { count, write } from './words.js';

const isCalm = matchMedia('(prefers-reduced-motion: reduce)');

// `name` is where the land is saved. The number that was last seen filling up is kept beside it.
export function setUpTodayBar({ store, clock, name }) {
  const part = document.getElementById('today');
  const find = (selector) => part.querySelector(selector);
  const icons = [...part.querySelectorAll('.goals .icon')];
  const fills = [...part.querySelectorAll('.stretch span')];
  const lines = [...part.querySelectorAll('.says')];
  const seenName = `${name}-today`;
  let finish = () => {};

  const hasSeen = (what) => { try { return localStorage.getItem(seenName) === what; } catch { return true; } };
  const noteSeen = (what) => { try { localStorage.setItem(seenName, what); } catch (error) { console.error(error); } };

  // The bar as a list of small steps, each with the seconds it takes.
  function stepsOf({ steps, average, needed, first, rested, counts, beaten, fills: [near, far] }, streak) {
    const say = (i, ...pieces) => () => {
      write(lines[i].querySelector('p'), ...pieces);
      lines[i].classList.add('on');
    };
    const light = (i) => () => icons[i].classList.add('on');
    const fill = (i, share) => () => {
      fills[i].style.transitionDuration = `${TODAY.stretches[i] * Math.max(0.3, share)}s`;
      fills[i].style.width = `${share * 100}%`;
    };
    const parts = [];
    const add = (seconds, ...actions) => parts.push({ seconds, run: () => actions.forEach((act) => act()) });
    const need = ['You need ', ['steps', count(needed, 'step')], streak ? ' to keep the streak alive.' : ' to begin a new streak.'];

    if (rested) add(0, say(0, 'You are ', ['rest', 'resting'], ' today. The streak can wait.'));
    else if (!steps) add(0, first ? say(0, 'Bank your first ', ['steps', 'steps'], ' to begin.') : say(0, ...need));
    if (!steps) return parts;

    add(TODAY.icon, light(0));
    add(TODAY.stretches[0] * Math.max(0.3, near), fill(0, near));
    if (!counts) {
      add(TODAY.icon, say(1, ...need));
      return parts;
    }
    add(TODAY.icon, light(1), streak === 1 ? say(1, 'That was day one of a new streak.')
      : say(1, 'You\'ve managed to keep the streak alive by banking the needed ', ['steps', count(needed, 'step')], '.'));
    if (far > 0) add(TODAY.stretches[1] * Math.max(0.3, far), fill(1, far));
    if (beaten) {
      add(TODAY.icon, light(2), say(2, 'You\'ve banked enough to get past your rolling average, currently sitting at ', ['steps', count(average, 'step')], '.'));
    }
    return parts;
  }

  function show() {
    finish();
    const [save, today] = [store.read(), clock.today()];
    const now = todayOf(save, today);
    find('.banked').textContent = now.steps;
    find('.average').textContent = now.average ?? '–';
    part.classList.add('still');
    for (const each of [...icons, ...lines]) each.classList.remove('on');
    for (const each of fills) each.style.width = '0';

    const parts = stepsOf(now, sumUp(save, today)?.streak ?? 0);
    const what = `${today} ${now.steps}`;
    if (!now.steps || isCalm.matches || hasSeen(what)) {
      for (const { run } of parts) run();
      return;
    }
    noteSeen(what);
    part.getBoundingClientRect(); // the empty bar has to be there before it can fill up
    part.classList.remove('still');
    let timer = 0;
    const next = () => {
      const step = parts.shift();
      if (!step) { finish = () => {}; return; }
      step.run();
      timer = setTimeout(next, step.seconds * 1000);
    };
    finish = () => {
      finish = () => {};
      clearTimeout(timer);
      part.classList.add('still');
      for (const { run } of parts.splice(0)) run();
    };
    timer = setTimeout(next, 350);
  }

  part.addEventListener('click', () => finish());
  return { show, finish: () => finish() };
}
