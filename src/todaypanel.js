// Today: the steps, the rolling average, and a campfire that follows the number (campfire.js).
//
// Once a day, the first time this tab is opened with steps banked, the number counts up from 0 and the fire
// grows with it. It plays again that day only when an update newly reaches the streak or the average. A tap
// finishes it at once. At any other time the fire simply burns.
import { CAMPFIRE } from './settings.js';
import { drawCampfire, numberColour, planCount } from './campfire.js';
import { colourOf, drift, isCalm, setUpCanvas } from './canvas.js';
import { sumUp, todayOf } from './statistics.js';
import { count, write } from './words.js';

// The sentence below the fire, in pieces for `write`.
export function wordsOfToday({ steps, average, needed, first, rested, counts, beaten }, streak) {
  const atLeast = ['steps', count(needed, 'step')];
  if (rested) return ['Today, you ', ['rest', 'rest'], '. Today, you do you.\nThe world can wait.'];
  if (!steps && first) return ['Bank your first ', ['steps', 'steps'], ' to begin.'];
  if (!counts && streak) return ['You need at least ', atLeast, ' to keep the streak of ', ['flame', String(streak)], ' alive.'];
  if (!counts) return ['You need at least ', atLeast, ' today to start a new streak.'];
  if (beaten) return ['You\'ve banked enough to beat your rolling average of ', ['steps', count(average, 'step')], '.'];
  if (streak === 1) return ['That was day one of a new streak.'];
  return ['You\'ve kept the streak alive by banking at least ', atLeast, '. It\'s now up to ', ['flame', String(streak)], '.'];
}

// `isNew(what, date, level)` is true the first time it is asked about that day, and at a higher level.
export function setUpToday({ store, clock, isNew }) {
  const part = document.getElementById('today');
  const find = (selector) => part.querySelector(selector);
  const [banked, unit, room, says] = ['.banked', '.unit', '.room', '.says'].map(find);
  let plan = null;
  let [passed, ahead] = [0, 0]; // seconds on the screen, and how far the story is ahead of them

  const { play } = setUpCanvas(find('canvas'), (c, w, h, seconds) => {
    passed = seconds;
    const t = seconds + ahead, roar = t - plan.plus;
    drawCampfire(c, w, h, room.offsetTop + room.offsetHeight - 9, plan, t); // the logs reach 9 below the foot of the fire
    banked.textContent = plan.stepsAt(t);
    banked.style.color = unit.style.color = colourOf(numberColour(plan, t));
    // The number jumps a little when it lights the fire, and once more at the roar, which shakes the panel.
    const jump = (since, much) => (since > 0 && since < 1.2 ? much * Math.exp(-since * 4) * Math.sin(Math.min(Math.PI, since * 8)) : 0);
    banked.style.transform = `scale(${1 + jump(t - plan.flame, 0.2) + jump(roar, 0.38)})`;
    const shake = roar > 0 && roar < 0.5 ? CAMPFIRE.shake * (1 - roar / 0.5) : 0;
    part.style.transform = shake ? `translate(${shake * drift(t * 28, 1)}px, ${shake * drift(t * 28, 2)}px)` : '';
    says.classList.toggle('on', t >= plan.end && (!plan.beaten || roar > 1));
  });

  function show() {
    const [save, today] = [store.read(), clock.today()];
    const now = todayOf(save, today);
    plan = planCount(now);
    find('.average').textContent = now.average ?? '–';
    write(says, ...wordsOfToday(now, sumUp(save, today)?.streak ?? 0));
    const plays = plan.share > 0 && !isCalm.matches && isNew('today', today, now.beaten ? 2 : now.counts ? 1 : 0);
    part.classList.toggle('still', !plays); // the sentence is simply there, or fades in at the end
    ahead = plays ? 0 : plan.settled;
    play();
  }

  part.addEventListener('click', () => {
    if (plan && passed + ahead < plan.end) ahead = plan.settled - passed;
  });
  return show;
}