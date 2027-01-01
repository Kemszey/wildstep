// The panel to save and open a backup. What is in the file: see backup.js.
import { compareLands, createVault, daysFrom, factsOf, inWords, isDue, pack, unpack } from './backup.js';
import { runsAsApp } from './install.js';
import { handOver } from './sharing.js';
import { count, tick, write } from './words.js';

// Asks the browser never to clear the land by itself when it runs out of room.
const protect = () => navigator.storage?.persist?.().catch(() => {});

export function setUpBackup({ name, dayName, clock, test, isBusy, menu }) {
  const vault = createVault(name, dayName);
  const panel = document.getElementById('backup');
  const find = (selector) => panel.querySelector(selector);
  const picker = find('input[type="file"]');
  const [first, second, save] = [find('.first'), find('.second'), find('.save')];
  let found = null; // the backup that was opened, waiting for an answer

  // The dot stays until a new backup is saved. Nothing pops up.
  function remind(land) {
    const due = land !== null && isDue(land, vault.lastBackup(land.seed), clock.today());
    menu.mark('backup', due, 'time for a new one');
    save.classList.toggle('red', due);
  }

  function show() {
    const [land, last] = [vault.land(), vault.lastBackup()];
    const days = last && daysFrom(last, clock.today());
    if (!last) find('.last').textContent = 'Latest backup: none yet.';
    else if (days > 1) write(find('.last'), 'Latest backup: ', ['time', `${days} days`], ' ago.');
    else write(find('.last'), 'Latest backup: ', ['time', days === 1 ? 'yesterday' : 'today'], '.');
    save.disabled = !land?.entries.length;
    remind(land);
  }

  // The second panel takes the place of the first, until it is answered.
  function showSecond(shown) {
    second.hidden = !shown;
    first.hidden = shown;
  }
  function closeSecond() {
    found = null;
    showSecond(false);
  }
  function openSecond(asks) {
    find('.asking').hidden = !asks;
    find('.telling').hidden = asks;
    find('.yes').hidden = !asks;
    find('.second h3').hidden = !asks; // the title above says what a message is about
    showSecond(true);
    find('.no').focus({ focusVisible: false });
  }
  function tell(text) {
    found = null;
    write(find('.telling'), text);
    openSecond(false);
  }

  // Nothing may be awaited before the file is handed over, or an iPhone refuses.
  async function hand() {
    const [land, made] = [vault.land(), clock.today()];
    const file = new File([pack(land, { made, test })], `Wildstep ${test ? 'test ' : ''}${made}.txt`, { type: 'text/plain' });
    if (await handOver(file) === 'cancelled') return;
    vault.noteBackup(made);
    protect();
    closeSecond();
    show();
    tick(save);
  }

  const describe = (title, land) => {
    const { active, steps, last } = factsOf(land);
    write(find(`.${title.toLowerCase()} .what`), ['time', count(active, 'day')], ' active, ', ['steps', count(steps, 'step')], '.');
    write(find(`.${title.toLowerCase()} .last-day`), ...(last ? ['Last updated on ', ['time', inWords(last)], '.'] : []));
  };
  const VERDICTS = {
    older: ['This backup is ', ['time', 'older'], ' than your current land.'],
    newer: ['This backup is ', ['time', 'newer'], ' than your current land.'],
    same: ['This backup ', ['time', 'matches'], ' your current land.'],
    level: ['This backup and your current land were ', ['time', 'last updated on the same day'], '.'],
  };

  // The page starts again with the other land.
  function replace() {
    try {
      vault.open(found);
      location.reload();
    } catch (error) {
      console.error(error);
      tell('There was no room to do this safely, so your land has not changed.');
    }
  }

  async function open(file) {
    if (!file || isBusy()) return;
    menu.open('backup');
    try {
      const backup = unpack(await file.text(), { today: clock.today(), test });
      found = backup;
      const now = vault.land();
      if (now && !now.entries.length) { replace(); return; } // nothing to lose
      describe('Backup', found.save);
      if (now) describe('Current', now);
      else {
        find('.current .what').textContent = 'This land cannot be read.';
        find('.current .last-day').textContent = '';
      }
      find('.verdict').hidden = !now;
      if (now) write(find('.verdict'), ...VERDICTS[compareLands(found.save, now)]);
      openSecond(true);
    } catch (error) {
      if (!error.forUser) console.error(error);
      tell(error.forUser ? error.message : 'The backup could not be opened. Your land has not changed.');
    }
  }

  panel.addEventListener('opening', () => { closeSecond(); show(); });
  panel.addEventListener('closing', closeSecond);
  save.addEventListener('click', () => hand().catch((error) => {
    console.error(error);
    tell('The backup could not be made. Your land has not changed.');
  }));
  find('.open').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const [file] = picker.files;
    open(file);
    picker.value = ''; // so the same file can be chosen again
  });
  find('.yes').addEventListener('click', () => { if (found) replace(); });
  find('.no').addEventListener('click', closeSecond);

  // On a computer the file can be dropped anywhere on the window.
  const brings = (event) => event.dataTransfer?.types.includes('Files');
  window.addEventListener('dragover', (event) => { if (brings(event)) event.preventDefault(); });
  window.addEventListener('drop', (event) => {
    if (!brings(event)) return;
    event.preventDefault();
    if (!document.querySelector('dialog[open]')) open(event.dataTransfer.files[0]);
  });

  if (runsAsApp()) protect();

  return { remind };
}
