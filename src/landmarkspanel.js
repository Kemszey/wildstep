// Two tabs: the landmark ahead, and those that were reached, one on a page. The places are in landmarks.js.
import { inWords } from './backup.js';
import { daysTo, landmarksOf } from './landmarks.js';
import { setUpPages } from './pages.js';
import { todayOf } from './statistics.js';
import { setUpTabs } from './tabs.js';
import { count, landmarkAt, withColours, write } from './words.js';

// `name` is where the land is saved. How many landmarks were already looked at is kept beside it, and how
// many a pop-up has told of today, so that updating the steps does not tell it again.
export function setUpLandmarks({ store, clock, menu, name }) {
  const panel = document.getElementById('landmarks');
  const find = (selector) => panel.querySelector(selector);
  const pages = setUpPages({ place: find('.pages'), back: find('.earlier'), forward: find('.later') });
  const tabs = setUpTabs(panel, { onOpen: { 'landmarks-reached': showReached } });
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
  // furthest; the others are on the pages before it.
  function newOne(before, after) {
    const today = clock.today();
    const { reached } = landmarksOf(after, today);
    const { told } = keptOf(after.seed);
    const known = Math.max(landmarksOf(before, today).reached.length, told?.date === today ? told.count : 0);
    if (reached.length <= known) return null;
    keep(after.seed, { told: { date: today, count: reached.length } });
    return reached.at(-1);
  }

  // The dots, on the icon and on the tab, go as soon as the reached landmarks are opened.
  function remind(save) {
    const isNew = landmarksOf(save, clock.today()).reached.length > (keptOf(save.seed).count ?? 0);
    menu.mark('landmarks', isNew, 'you reached a new one');
    find('[data-tab=landmarks-reached]').classList.toggle('due', isNew);
  }

  // The date and which one it is, then the name and how far, then the text: each on a line of its own.
  function pageOf({ date, name, km, text }, i, { length }) {
    const [page, top] = Array.from({ length: 2 }, () => document.createElement('div'));
    const [when, which, what, about] = Array.from({ length: 4 }, () => document.createElement('p'));
    top.className = 'pair';
    which.className = 'which-one';
    write(when, ['time', inWords(date)]);
    which.textContent = `${i + 1}/${length}`;
    write(what, ...landmarkAt({ name, km }));
    write(about, ...withColours(text));
    top.append(when, which);
    page.append(top, what, about);
    return page;
  }

  function showReached() {
    const save = store.read();
    const { reached } = landmarksOf(save, clock.today());
    pages.fill(reached.map(pageOf)); // the latest is the last one, and shows first
    keep(save.seed, { count: reached.length });
    remind(save);
  }

  panel.addEventListener('opening', () => {
    const [save, today] = [store.read(), clock.today()];
    const { current, reached, toGo, share } = landmarksOf(save, today);

    find('.bar span').style.width = `${share * 100}%`;
    find('.to-go').textContent = current ? `${toGo < 10 ? Math.ceil(toGo * 10) / 10 : Math.ceil(toGo)} KM TO GO` : 'ALL REACHED';
    find('.share').textContent = `${Math.floor(share * 100)}%`;
    find('.ahead .which').textContent = current ? '' :'You have gone further than every landmark there is.';
    write(find('.ahead .name'), ...(current ? landmarkAt(current) : []));
    write(find('.ahead .about'), ...withColours(current?.text ?? ''));
    // The same average as in the statistics. It is of active days only, so it tells active days. There is none on day one.
    const days = current && daysTo(toGo, todayOf(save, today).average);
    find('.when').hidden = !days;
    if (days) write(find('.when'), 'Based on your rolling average, you will reach it in about ', ['time', count(days, 'active day')], '.');

    find('.tabs').hidden = !reached.length; // nothing to choose from yet
    tabs.openFirst();
  });

  return { remind, newOne };
}
