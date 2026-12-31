// A row of small buttons on a panel, each with a part of its own below the row. One part shows at a time.
//
// In index.html: a <div class="tabs"> of buttons with `data-tab`, the id of their part.
// With `canClose`, a second tap on the lit button closes its part again.
export function setUpTabs(panel, { canClose = false, onOpen = {} } = {}) {
  const buttons = [...panel.querySelectorAll('.tabs [data-tab]')];
  const partOf = (button) => document.getElementById(button.dataset.tab);

  function show(chosen) {
    for (const button of buttons) {
      button.classList.toggle('lit', button === chosen);
      button.setAttribute('aria-expanded', String(button === chosen));
      partOf(button).hidden = button !== chosen;
    }
    if (chosen) onOpen[chosen.dataset.tab]?.();
  }

  for (const button of buttons) {
    button.setAttribute('aria-controls', button.dataset.tab);
    button.addEventListener('click', () => {
      const isOpen = button.classList.contains('lit');
      if (!isOpen || canClose) show(isOpen ? null : button);
    });
  }
  show(null);
  return { closeAll: () => show(null), openFirst: () => show(buttons[0]) };
}
