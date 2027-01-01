// Shows the statistics: the total on top, and five tabs below it. The numbers are worked out in
// statistics.js, the timeline in mood.js and its graph in moodline.js. Today and its
// campfire are in todaypanel.js, Records and its fireworks in recordspanel.js, and the breathing rings and the heartbeat in vitals.js.
import { inWords } from './backup.js';
import { timeline } from './mood.js';
import { setUpMoodLine } from './moodline.js';
import { setUpRecords } from './recordspanel.js';
import { pulseOf, sumUp } from './statistics.js';
import { setUpTabs } from './tabs.js';
import { setUpToday } from './todaypanel.js';
import { setUpBreath, setUpPulse } from './vitals.js';
import { count, inKm, write } from './words.js';

const SVG = 'http://www.w3.org/2000/svg';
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

// Whether something plays that was last seen as `kept`: once for each day, and again on the same day only
// when it got further than before. Both are written as "seed date level".
export function playsAgain(kept, now) {
  const [[seed, date, level = 0], [newSeed, newDate, newLevel]] = [(kept ?? '').split(' '), now.split(' ')];
  return seed !== newSeed || date !== newDate || Number(newLevel) > Number(level);
}

export function setUpStatistics({ store, clock, name }) {
  const panel = document.getElementById('statistics');
  const find = (selector) => panel.querySelector(selector);
  const row = find('.timeline');
  const graph = find('.graph');
  const picture = find('.graph canvas');
  const line = setUpMoodLine(picture);
  const showToday = setUpToday({ store, clock, isNew });
  const showRecords = setUpRecords({ store, clock, isNew });
  const breathe = setUpBreath(find('#rest canvas'));
  const beat = setUpPulse(find('#neglect canvas'));
  const sums = () => sumUp(store.read(), clock.today());

  // The word and its line are those of the latest day, and always there. A tap on a day only adds what
  // that day was; a second tap on it takes that away again. Nothing is chosen at first.
  let days = [];
  let chosen = null;
  function choose(place) {
    chosen = place;
    line.choose(place);
    [...row.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === place)));
    if (place === null) {
      find('.what').textContent = '';
      return;
    }
    const { look, steps } = days[place];
    if (steps) write(find('.what'), [look, count(steps, 'step')], '.');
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
    const { look, word, line: says } = days.at(-1);
    find('.word').textContent = word;
    find('.word').className = `word ${look}`;
    write(find('.line'), says);
    line.show(days, isNew('mood', days.at(-1).date));
    choose(null);
  }

  // The graph of Mood, the fire of Today and the fireworks of Records play only once a day. After that they
  // are just there. The last two can get further on the same day, which is their `level`.
  function isNew(what, date, level = 0) {
    const [place, newest] = [`${name}-${what}`, `${store.read().seed} ${date} ${level}`];
    try {
      if (!playsAgain(localStorage.getItem(place), newest)) return false;
      localStorage.setItem(place, newest);
      return true;
    } catch {
      return false;
    }
  }

  // A tap on the graph counts as one on the icon below it. A finger can also slide along both.
  let from = null;
  let slid = false;
  const placeAt = (x) => {
    const { left, width } = row.getBoundingClientRect();
    return Math.min(days.length - 1, Math.max(0, Math.floor((x - left) / width * days.length)));
  };
  picture.addEventListener('click', ({ clientX }) => {
    const place = placeAt(clientX);
    if (!slid) choose(chosen === place ? null : place);
  });
  graph.addEventListener('pointerdown', ({ clientX }) => { [from, slid] = [placeAt(clientX), false]; });
  graph.addEventListener('pointermove', ({ clientX, buttons }) => {
    if (!buttons || from === null) return;
    const place = placeAt(clientX);
    if (place !== from) slid = true;
    if (slid && place !== chosen) choose(place);
  });
  // The click that ends a slide comes first, and must not count as a tap. A key press has no slide before it.
  window.addEventListener('pointerup', () => setTimeout(() => { [from, slid] = [null, false]; }));
  window.addEventListener('pointercancel', () => { [from, slid] = [null, false]; });

  function showRest() {
    const { paused, left, renews } = sums();
    breathe(paused);
    const more = left > 1 ? ['You can do so another ', ['time', `${left} times`], '.']
      : left ? ['You can do so ', ['time', 'one more time'], '.']
        : ['Wait until ', ['time', inWords(renews)], ' for more.'];
    if (!paused) write(find('.rested'), 'You can ', ['rest', 'rest'], ' for ', ['time', count(left, 'day')], '.');
    else write(find('.rested'), 'You have ', ['rest', 'rested'], ' for ', ['time', count(paused, 'day')], '.\n', ...more);
  }

  function showNeglect() {
    const { neglected, away } = sums();
    beat(pulseOf(store.read(), clock.today()));
    write(find('.away'), 'Current ', ['neglect', 'neglect'], ' sits at ', ['time', count(away, 'day')], '.\nIn total: ', ['time', count(neglected, 'day')], '.');
  }

  const tabs = setUpTabs(panel, { canClose: true, onOpen: { today: showToday, mood: showMood, rest: showRest, neglect: showNeglect, records: showRecords } });

  panel.addEventListener('opening', () => {
    // The latest steps, also if they were typed in another window.
    const all = sums();
    tabs.closeAll();
    find('.empty').hidden = Boolean(all);
    find('.full').hidden = find('.tabs').hidden = !all;
    if (!all) return;
    find('.total').textContent = all.steps;
    write(find('.since'), 'Total ', ['steps', 'steps'], ' since ', ['time', inWords(all.first)], '.');
    write(find('.distance'), 'That\'s roughly a distance of ', ['time', `${inKm(all.km)} km`], '.');
  });
}
