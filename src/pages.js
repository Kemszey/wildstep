// Pages that are turned with two arrows. Holding an arrow flips through them, faster and faster.
//
// All pages lie on top of each other in one place (`.pages` in style.css) and one of them shows. So
// the panel is always as high as the longest of them, and the arrows never move.
const HOLD = 400; // milliseconds before holding begins to flip
const SLOWEST = 150; // milliseconds for each page at first
const FASTEST = 50; // and in the end

export const paceOf = (flipped) => Math.max(FASTEST, SLOWEST - flipped * 10);

export function setUpPages({ place, back, forward }) {
  let at = 0;
  let timer = null;
  let wasHeld = false;

  function show(page) {
    at = Math.min(place.children.length - 1, Math.max(0, page));
    [...place.children].forEach((other, i) => other.classList.toggle('on', i === at));
    back.disabled = at <= 0;
    forward.disabled = at >= place.children.length - 1;
  }

  const stop = () => clearTimeout(timer);
  function flip(button, step, flipped = 0) {
    if (button.disabled || !button.getClientRects().length) return; // the end, or the panel was closed
    wasHeld = true;
    show(at + step);
    timer = setTimeout(flip, paceOf(flipped), button, step, flipped + 1);
  }

  for (const [button, step] of [[back, -1], [forward, 1]]) {
    button.addEventListener('pointerdown', (event) => {
      stop();
      wasHeld = false;
      if (event.button === 0) timer = setTimeout(flip, HOLD, button, step);
    });
    for (const name of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(name, stop);
    // Letting go after holding is a click as well, but not one that turns a page. A keyboard gives 0.
    button.addEventListener('click', (event) => { if (!wasHeld || event.detail === 0) show(at + step); });
    button.addEventListener('contextmenu', (event) => event.preventDefault()); // what holding does on a phone
  }
  for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, stop);

  return {
    // Puts in new pages, and shows the last one.
    fill(pages) {
      stop();
      place.replaceChildren(...pages);
      show(pages.length - 1);
    },
  };
}
