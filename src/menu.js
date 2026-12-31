// The menu: a row of icon buttons below the top row, and one panel at a time below that.
// The land behind it gets darker but keeps moving. Tapping it, the same icon or the menu button
// closes the menu again.
//
// To add a panel: a <div class="sheets"> with its <section class="sheet">s, and a button with
// `data-opens` in the row, both in index.html. A panel hears "opening" just after it appears, and
// "closing" when it is gone.
const LEAVING = 380; // milliseconds in which the icons and a panel fade out: see style.css

export function setUpMenu({ isBusy }) {
  const opener = document.getElementById('menu-open');
  const [row, shade] = [document.getElementById('menu'), document.getElementById('shade')];
  const buttons = [...row.querySelectorAll('[data-opens]')];
  const labels = new Map(buttons.map((button) => [button, button.title]));
  let isOpen = false;
  let current = null;

  // Fades something out. Whatever is tapped meanwhile does not have to wait: `hurry` ends it at once.
  const leaving = new Set();
  function fadeOut(part, onGone = () => {}) {
    const end = () => {
      clearTimeout(timer);
      leaving.delete(end);
      part.hidden = true;
      part.inert = false;
      part.classList.remove('leaving');
      onGone();
    };
    const timer = setTimeout(end, LEAVING);
    leaving.add(end);
    part.inert = true;
    part.classList.add('leaving');
  }
  const hurry = () => { for (const end of [...leaving]) end(); };

  function show(button) {
    hurry();
    if (current) {
      const panel = document.getElementById(current.dataset.opens);
      current.classList.remove('lit');
      current.setAttribute('aria-expanded', 'false');
      fadeOut(panel, () => panel.dispatchEvent(new Event('closing')));
      if (button) hurry(); // another panel takes its place
    }
    current = button;
    if (!button) return;
    const panel = document.getElementById(button.dataset.opens);
    button.classList.add('lit');
    button.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    panel.scrollTop = 0;
    panel.dispatchEvent(new Event('opening'));
  }

  function set(open) {
    if (open === isOpen || (open && isBusy())) return;
    isOpen = open;
    show(null);
    if (open) row.hidden = false;
    else fadeOut(row);
    shade.classList.toggle('on', open);
    opener.classList.toggle('lit', open);
    opener.setAttribute('aria-expanded', String(open));
  }
  const close = () => set(false);

  opener.addEventListener('click', () => set(!isOpen));
  shade.addEventListener('click', close);
  for (const button of buttons) button.addEventListener('click', () => show(button === current ? null : button));
  // The rest of the main screen still works, and takes you back to the land.
  document.getElementById('recentre').addEventListener('click', close);
  for (const name of ['click', 'focusin']) document.getElementById('entry').addEventListener(name, close);
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen || document.querySelector('dialog[open]')) return;
    close();
    opener.focus();
  });

  return {
    close,
    open(name) {
      set(true);
      const button = buttons.find(({ dataset }) => dataset.opens === name);
      if (isOpen && button !== current) show(button);
    },
    // A red dot on one of the icons, and then also on the menu button. `why` says it in words.
    mark(name, due, why) {
      const button = buttons.find(({ dataset }) => dataset.opens === name);
      button.classList.toggle('due', due);
      button.title = due ? `${labels.get(button)}: ${why}` : labels.get(button);
      button.setAttribute('aria-label', button.title);
      const any = buttons.some(({ classList }) => classList.contains('due'));
      opener.classList.toggle('due', any);
      opener.title = any ? 'Menu: there is something new' : 'Menu';
      opener.setAttribute('aria-label', opener.title);
    },
  };
}
