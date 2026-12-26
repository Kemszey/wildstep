// The menu, and the panels that only hold text. Each button in the menu names the panel it opens
// with `data-opens`. A panel that has something to prepare first listens for the "opening" event.
//
// To add a panel: a <dialog class="panel"> and a button in the menu, both in index.html.
export function setUpMenu({ isBusy }) {
  const menu = document.getElementById('menu');

  document.getElementById('menu-open').addEventListener('click', () => { if (!isBusy()) menu.showModal(); });

  for (const button of menu.querySelectorAll('[data-opens]')) {
    button.addEventListener('click', () => {
      const panel = document.getElementById(button.dataset.opens);
      menu.close();
      panel.dispatchEvent(new Event('opening'));
      panel.showModal();
      panel.scrollTop = 0;
    });
  }

  for (const panel of document.querySelectorAll('dialog.panel')) {
    panel.querySelector('.close')?.addEventListener('click', () => panel.close());
    // A tap beside a panel closes it too, except where a stray tap would skip something (data-stays).
    if ('stays' in panel.dataset) continue;
    panel.addEventListener('click', (event) => {
      const { left, right, top, bottom } = panel.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (event.target === panel && (x < left || x > right || y < top || y > bottom)) panel.close();
    });
  }
}
