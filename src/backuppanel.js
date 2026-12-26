// The button and the panel to save and open a backup. What is in the file: see backup.js.
import { ago, createVault, inWords, isDue, pack, sumUp, unpack } from './backup.js';

const NEWS = 'wildstep-news'; // what to say once the page has loaded again

// Phones and tablets have a menu to send a file to another app or to the cloud. On a computer a
// download is simpler. This asks what the device can do, not which brand it is.
const canShare = (file) => matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [file] }));

function download(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// Asks the browser never to clear the land by itself when it runs out of room.
const protect = () => navigator.storage?.persist?.().catch(() => {});

export function setUpBackup({ name, dayName, clock, test, isBusy }) {
  const vault = createVault(name, dayName);
  const dialog = document.getElementById('backup');
  const find = (selector) => dialog.querySelector(selector);
  const picker = find('input[type="file"]');
  const [menu, ask, status] = [find('.menu'), find('.ask'), find('.status')];
  const button = document.getElementById('backups');
  let answer = null; // what "Replace" will do

  // A small dot on the button when a new backup is due. Nothing pops up.
  function remind(land) {
    const due = land !== null && isDue(land, vault.lastBackup(land.seed), clock.today());
    button.classList.toggle('due', due);
    button.title = due ? 'Backup: time for a new one' : 'Backup';
    button.setAttribute('aria-label', button.title);
    return due;
  }

  function show(text = '') {
    const [land, last] = [vault.land(), vault.lastBackup()];
    find('.last').textContent = (last ? `Last backup: ${ago(last, clock.today())}.` : 'No backup of this land yet.') + (remind(land) ? ' Time for a new one.' : '');
    find('.save').disabled = !land?.entries.length;
    const before = vault.before();
    find('.back').hidden = !before?.entries.length;
    menu.hidden = false;
    find('.close').hidden = false;
    ask.hidden = true;
    status.textContent = text;
  }

  // The page starts again with the other land, and then says what has happened.
  function startAgain(news) {
    sessionStorage.setItem(NEWS, news);
    location.reload();
  }

  async function save() {
    const [land, made] = [vault.land(), clock.today()];
    const file = new File([pack(land, { made, test })], `Wildstep ${test ? 'test ' : ''}${made}.txt`, { type: 'text/plain' });
    let text = `Saved as "${file.name}". You will find it where your browser keeps downloads.`;
    if (canShare(file)) {
      try {
        // Nothing may wait before this, or the phone refuses.
        await navigator.share({ files: [file] });
        text = 'Done. Check that the file is where you wanted it.';
      } catch (error) {
        if (error.name === 'AbortError') return show('No backup was made.');
        console.error(error);
        download(file);
      }
    } else download(file);
    vault.noteBackup(made);
    protect();
    return show(text);
  }

  function askFirst(lines, yes, run) {
    find('.yes').textContent = yes;
    find('.question').textContent = lines.filter(Boolean).join('\n');
    answer = run;
    menu.hidden = true;
    find('.close').hidden = true;
    ask.hidden = false;
    status.textContent = '';
    find('.no').focus();
  }

  async function open(file) {
    if (!file || isBusy()) return;
    if (!dialog.open) dialog.showModal();
    show();
    try {
      const found = unpack(await file.text(), { today: clock.today(), test });
      const run = () => { vault.open(found); startAgain(`Opened the backup of ${inWords(found.made)}.`); };
      const now = vault.land();
      if (now && !now.entries.length) return run(); // nothing to lose
      const older = now && now.seed === found.save.seed && found.save.entries.length < now.entries.length;
      return askFirst([
        `This backup: ${sumUp(found.save)}.`,
        now ? `Your land now: ${sumUp(now)}.` : 'Your land now cannot be read.',
        older && 'The backup is older than your land now.',
        'Replace your land with the backup?',
      ], 'Yes, replace it', run);
    } catch (error) {
      if (!error.forUser) console.error(error);
      return show(error.forUser ? error.message : 'The backup could not be opened. Your land has not changed.');
    }
  }

  button.addEventListener('click', () => {
    if (isBusy()) return;
    show();
    dialog.showModal();
  });
  find('.save').addEventListener('click', () => save().catch((error) => {
    console.error(error);
    show('The backup could not be made. Your land has not changed.');
  }));
  find('.open').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const [file] = picker.files;
    open(file);
    picker.value = ''; // so the same file can be chosen again
  });
  find('.back').addEventListener('click', () => {
    const now = vault.land();
    askFirst([`The other land: ${sumUp(vault.before())}.`, now && `Your land now: ${sumUp(now)}.`, 'Go back to the other land?'], 'Yes, go back', () => {
      vault.goBack();
      startAgain('You are back at your other land.');
    });
  });
  find('.yes').addEventListener('click', () => {
    try { answer(); } catch (error) {
      console.error(error);
      show('There was no room to do this safely, so your land has not changed.');
    }
  });
  find('.no').addEventListener('click', () => show('Nothing has changed.'));
  find('.close').addEventListener('click', () => dialog.close());

  // On a computer the file can be dropped anywhere on the window.
  const brings = (event) => event.dataTransfer?.types.includes('Files');
  window.addEventListener('dragover', (event) => { if (brings(event)) event.preventDefault(); });
  window.addEventListener('drop', (event) => {
    if (!brings(event)) return;
    event.preventDefault();
    open(event.dataTransfer.files[0]);
  });

  if (matchMedia('(display-mode: standalone)').matches) protect();

  return {
    remind,
    // What the last page wanted to say, once.
    news() {
      const text = sessionStorage.getItem(NEWS) ?? '';
      sessionStorage.removeItem(NEWS);
      return text;
    },
  };
}
