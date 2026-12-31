// Shows the landmark ahead, and below it a list of those that were reached. The places are in landmarks.js.
import { inWords } from './backup.js';
import { daysTo, LANDMARKS, landmarksOf } from './landmarks.js';
import { todayOf } from './statistics.js';
import { count, landmarkAt, write } from './words.js';

// `name` is where the land is saved. How many landmarks were already looked at is kept beside it, and how
// many a pop-up has told of today, so that updating the steps does not tell it again.
export function setUpLandmarks({ store, clock, menu, name }) {
  const panel = document.getElementById('landmarks');
  const find = (selector) => panel.querySelector(selector);
  const list = find('.list');
  const seenName = `${name}-landmarks`;

  function keptOf(seed) {
    try {
      const kept = JSON.parse(localStorage.getItem(seenName));
      return kept?.seed === seed ? kept : {};
    } catch { return {}; }
  }
  function keep(seed, what) {
    try { localStorage.setItem(seenName, JSON.stringify({ ...keptOf(seed), seed, ...what })); } catch (error) { console.error(error); }
  }

  // The landmark that was reached between two saves of today, or null. After several at once it is the
  // furthest; the others are in the list.
  function newOne(before, after) {
    const today = clock.today();
    const { reached } = landmarksOf(after, today);
    const { told } = keptOf(after.seed);
    const known = Math.max(landmarksOf(before, today).reached.length, told?.date === today ? told.count : 0);
    if (reached.length <= known) return null;
    keep(after.seed, { told: { date: today, count: reached.length } });
    return reached.at(-1);
  }

  // The dot goes as soon as the panel is opened.
  function remind(save) {
    menu.mark('landmarks', landmarksOf(save, clock.today()).reached.length > (keptOf(save.seed).count ?? 0), 'you reached a new one');
  }

  // The date, then the name and how far, then the text: each begins on a line of its own.
  function itemOf({ date, name, km, text }) {
    const item = document.createElement('li');
    const [when, what, about] = Array.from({ length: 3 }, () => document.createElement('p'));
    write(when, ['time', inWords(date)]);
    write(what, ...landmarkAt({ name, km }));
    about.textContent = text;
    item.append(when, what, about);
    return item;
  }

  // The text fades out where the list goes on.
  function fade() {
    list.classList.toggle('above', list.scrollTop > 1);
    list.classList.toggle('below', list.scrollTop + list.clientHeight < list.scrollHeight - 1);
  }

  panel.addEventListener('opening', () => {
    const [save, today] = [store.read(), clock.today()];
    const { current, reached, toGo, share } = landmarksOf(save, today);

    find('.bar span').style.width = `${share * 100}%`;
    find('.to-go').textContent = current ? `${toGo < 10 ? Math.ceil(toGo * 10) / 10 : Math.ceil(toGo)} KM TO GO` : 'ALL REACHED';
    find('.share').textContent = `${Math.floor(share * 100)}%`;
    find('.ahead .which').textContent = current ? 'Current landmark:' : 'You have gone further than every landmark there is.';
    write(find('.ahead .name'), ...(current ? landmarkAt(current) : []));
    find('.ahead .about').textContent = current?.text ?? '';
    // The same average as in the statistics. It is of active days only, so it tells active days. There is none on day one.
    const days = current && daysTo(toGo, todayOf(save, today).average);
    find('.when').hidden = !days;
    if (days) write(find('.when'), 'Based on your rolling average, you will reach it in about ', ['time', count(days, 'active day')], '.');

    // The newest is on top.
    find('.unlocked').hidden = !reached.length;
    find('.reached').textContent = `${reached.length}/${LANDMARKS.length}`;
    list.replaceChildren(...reached.map(itemOf).reverse());
    list.scrollTop = 0;
    fade();
    keep(save.seed, { count: reached.length });
    remind(save);
  });
  list.addEventListener('scroll', fade, { passive: true });
  window.addEventListener('resize', fade);

  return { remind, newOne };
}
