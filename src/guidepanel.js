// The guide: a few short pages with a tab for each, and a reminder to install the app until it is.
import { APP_WINDOW, lookAt, reminderFor, runsAsApp } from './install.js';
import { setUpTabs } from './tabs.js';
import { write } from './words.js';

// The user wrote these texts, in the voice of the narrator (see narrator.js): do not soften or explain
// them. The titles are the tabs, so they have to be short. No spoilers, and never the word "walk".
// Each line is a paragraph: words, or a list of pieces for `write` when some of them have a colour.
const PAGES = [
  { title: 'STEPS', text: [
    'You figured out the human body and can now… move. Congratulations. I\'d be joyous, but I\'m more relieved than anything else.',
    ['Take all your ', ['steps', 'steps'], ' and bank them by ', ['time', '23:59'], ' or I\'ll have to do a lot of paperwork, which would be highly inconvenient for me… and you.'],
    'And no, time-travelling revisions are denied. Try to keep the fiction within plausible limits.',
  ] },
  { title: 'LAND', text: [
    'Good news: you\'re only competing against yourself. Bad news: I still have to watch and pretend I care.',
    'Work at least a third as hard as I do and I\'ll have something to grow. Admittedly a low bar to set for yourself, but we can go bigger if you\'re feeling enthusiastic about life.',
    'Or, you know, I can just sit here and wallow in the utter lack of telemetry if you find that to be more amusing.',
  ] },
  { title: 'REST', text: [
    [['time', 'Thirty days'], ' a year to tap out, no interrogation required.'],
    'No one wins, no one loses. And I get to sit here in glorious, uninterrupted quiet. So, I guess someone wins.',
    'Just call it on the day, will you? I need proper notice to enjoy the silence.',
  ] },
  { title: 'NEGLECT', text: [
    'Oh, you\'re leaving already? Fantastic. I\'ll dust off the sensors to make sure they\'re ready to capture the inevitable downfall of your legacy.',
    ['You\'ll have ', ['time', 'thirty days'], ' to undo the damage you did, bit by bit, but ghost me beyond that and the only thing I\'ll leave you will be bare ground, as aggressively boring as the day we met.'],
    'What a dramatic full-circle moment that would be, wouldn\'t you say?',
  ] },
];
// Whether the reminder is still needed is kept on the device: `closed` by its cross, or `installed`.
// Chrome and Edge share this between browser and app. If one of them offers to install the app after
// all, it was removed, and the reminder comes back.
const KEPT = 'wildstep-reminder';
function keep(what) {
  try { localStorage.setItem(KEPT, what); } catch (error) { console.error(error); }
}
function isNeeded() {
  if (runsAsApp()) return false;
  try {
    const kept = localStorage.getItem(KEPT);
    return kept !== 'closed' && (kept !== 'installed' || Boolean(window.installOffer));
  } catch { return true; }
}

// In a low window, such as the browser of a phone, the reminder and a text do not fit together. There
// the reminder stands in the place of the text until a tab is chosen (see the same height in style.css).
const LOW = matchMedia('(max-height: 880px)');

export function setUpGuide() {
  const panel = document.getElementById('guide');
  const find = (selector) => panel.querySelector(selector);
  const row = find('.tabs');
  PAGES.forEach(({ title, text }, i) => {
    const [button, page] = ['button', 'section'].map((kind) => document.createElement(kind));
    [button.type, button.textContent, button.dataset.tab] = ['button', title, `guide-${i + 1}`];
    [page.id, page.className] = [button.dataset.tab, 'sheet'];
    for (const pieces of text) {
      const paragraph = document.createElement('p');
      paragraph.className = 'voice';
      write(paragraph, ...[pieces].flat());
      page.append(paragraph);
    }
    row.append(button);
    panel.append(page);
  });
  const tabs = setUpTabs(panel);

  write(find('.how'), ...reminderFor(lookAt(navigator.userAgent, navigator.maxTouchPoints)));
  panel.addEventListener('opening', () => {
    const reminds = isNeeded();
    find('.reminder').hidden = !reminds;
    if (reminds && LOW.matches) tabs.closeAll();
    else tabs.openFirst();
  });
  find('.dismiss').addEventListener('click', () => {
    keep('closed');
    find('.reminder').hidden = true;
    if (!find('.tabs .lit')) tabs.openFirst();
  });

  const noteInstalled = () => {
    keep('installed');
    find('.reminder').hidden = true;
  };
  if (runsAsApp()) noteInstalled();
  window.addEventListener('appinstalled', noteInstalled);
  // On a computer, the page itself may move into the new app.
  APP_WINDOW.addEventListener('change', () => { if (runsAsApp()) noteInstalled(); });

  return { needsInstalling: isNeeded, remindAgain: () => localStorage.removeItem(KEPT) };
}
