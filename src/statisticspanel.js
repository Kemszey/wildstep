// Shows the statistics: the total on top, and four tabs below it. The numbers are worked out in
// statistics.js, the timeline in mood.js, and the bar of today is in todaybar.js.
import { inWords } from './backup.js';
import { DECAY, PAUSE } from './settings.js';
import { timeline } from './mood.js';
import { sumUp } from './statistics.js';
import { setUpTabs } from './tabs.js';
import { setUpTodayBar } from './todaybar.js';
import { count, inKm, write } from './words.js';

const SVG = 'http://www.w3.org/2000/svg';
const ROUND_ENDS = PAUSE.days * 10 / (2 * Math.PI * 30); // in days: the ring is 10 thick, with a radius of 30
const NAMES = { more: 'more steps', less: 'fewer steps', rest: 'rested', neglect: 'neglected', none: 'no data' };

function iconOf(name) {
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', '0 0 10 10');
  icon.setAttribute('class', 'icon');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#m-${name}`);
  icon.append(use);
  return icon;
}

export function setUpStatistics({ store, clock, name }) {
  const panel = document.getElementById('statistics');
  const find = (selector) => panel.querySelector(selector);
  const row = find('.timeline');
  const bar = setUpTodayBar({ store, clock, name });
  const sums = () => sumUp(store.read(), clock.today());

  // The word and its line are those of the latest day, and always there. A tap on a day only adds what
  // that day was; a second tap on it takes that away again. Nothing is chosen at first.
  let days = [];
  let chosen = null;
  function choose(place) {
    chosen = place;
    [...row.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === place)));
    if (place === null) {
      find('.what').textContent = '';
      return;
    }
    const { look, steps } = days[place];
    const latest = place === days.length - 1 ? 'Latest: ' : '';
    if (steps) write(find('.what'), latest, [look, count(steps, 'step')], '.');
    else write(find('.what'), [look, { rest: 'Rested', neglect: 'Neglected', none: 'No data' }[look]], '.');
  }

  function showMood() {
    days = timeline(store.read(), clock.today());
    row.replaceChildren(...days.map(({ date, look }, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = look;
      button.setAttribute('aria-label', `${inWords(date)}: ${NAMES[look]}`);
      button.append(iconOf(look));
      button.addEventListener('click', () => { if (!slid) choose(chosen === i ? null : i); });
      return button;
    }));
    const { look, word, line } = days.at(-1);
    find('.word').textContent = word;
    find('.word').className = `word ${look}`;
    find('.line').textContent = line;
    choose(null);
  }

  // The icons are small for a finger, so it can also slide along the row.
  let from = null;
  let slid = false;
  const placeAt = (x) => {
    const { left, width } = row.getBoundingClientRect();
    return Math.min(days.length - 1, Math.max(0, Math.floor((x - left) / width * days.length)));
  };
  row.addEventListener('pointerdown', ({ clientX }) => { [from, slid] = [placeAt(clientX), false]; });
  row.addEventListener('pointermove', ({ clientX, buttons }) => {
    if (!buttons || from === null) return;
    const place = placeAt(clientX);
    if (place !== from) slid = true;
    if (slid && place !== chosen) choose(place);
  });
  // The click that ends a slide comes first, and must not count as a tap. A key press has no slide before it.
  window.addEventListener('pointerup', () => setTimeout(() => { [from, slid] = [null, false]; }));
  window.addEventListener('pointercancel', () => { [from, slid] = [null, false]; });

  function showRest() {
    const { paused, left, neglected, away } = sums();
    find('.ring .left').textContent = left;
    // What is left ends at the top. The round ends stick out by half the thickness of the ring, so the
    // line itself is that much shorter; with one day left only a dot remains.
    const length = left === PAUSE.days ? left : Math.max(0.01, left - ROUND_ENDS);
    find('.ring .arc').style.strokeDasharray = `${length} ${PAUSE.days}`;
    find('.ring .arc').style.strokeDashoffset = (left + length) / 2 - PAUSE.days;
    find('.ring .arc').style.visibility = left ? '' : 'hidden';
    const rested = ['You have ', ['rest', 'rested'], ' for ', ['time', count(paused, 'day')], '. '];
    if (!paused) write(find('.rested'), 'You can ', ['rest', 'rest'], ' for ', ['time', count(left, 'day')], '.');
    else if (left) write(find('.rested'), ...rested, 'You have another ', ['time', count(left, 'day')], ' left.');
    else write(find('.rested'), ...rested, 'You have no ', ['time', 'days'], ' left.');
    find('.neglected').textContent = neglected;
    write(find('.neglected + p'), ['time', neglected === 1 ? 'Day' : 'Days'], ' of ', ['neglect', 'neglect'], '.');
    write(find('.away'), 'Current ', ['neglect', 'neglect'], ' sits at ', ['time', count(away, 'day')], '.');
    find('.dots').replaceChildren(...Array.from({ length: DECAY.lostAfter }, (_, i) => {
      const dot = document.createElement('i');
      dot.className = i < away ? 'on' : '';
      return dot;
    }));
  }

  function showRecords() {
    const all = sums();
    for (const each of ['highest', 'beaten', 'streak', 'longest']) find(`#records .${each}`).textContent = all[each];
    find('.beaten + p').textContent = all.beaten === 1 ? 'Time beaten.' : 'Times beaten.';
  }

  const tabs = setUpTabs(panel, { canClose: true, onOpen: { today: bar.show, mood: showMood, rest: showRest, records: showRecords } });

  panel.addEventListener('opening', () => {
    // The latest steps, also if they were typed in another window.
    const all = sums();
    tabs.closeAll();
    find('.empty').hidden = Boolean(all);
    find('.full').hidden = find('.tabs').hidden = !all;
    if (!all) return;
    find('.total').textContent = all.steps;
    write(find('.since'), 'Total ', ['steps', 'steps'], ` since day one (`, ['time', inWords(all.first)], ').');
    write(find('.distance'), 'That\'s roughly a distance of ', ['time', `${inKm(all.km)} km`], '.');
  });
  panel.addEventListener('closing', bar.finish);
}
