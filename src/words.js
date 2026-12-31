// Small helpers for the text on panels and pop-ups.

// Puts words in a place. Each piece is plain text, or [look, words] for bold coloured words, where
// the look is one of the colours in style.css, such as `steps`, `rest`, `time` or `place`.
export function write(place, ...pieces) {
  place.replaceChildren(...keepEndTogether(pieces).map((piece) => {
    if (typeof piece === 'string') return piece;
    const bold = document.createElement('b');
    [bold.className, bold.textContent] = piece;
    return bold;
  }));
}

// No short word may stand alone on the last line. `text-wrap: pretty` would do this too, but not every
// browser knows it, and Safari evens out all lines with it, so that they end far too early.
// Bold words never break (style.css), so only the spaces in plain text are changed.
const LAST_LINE = 10; // at least so many letters stay together, and at least two words
export function keepEndTogether(pieces) {
  const kept = [...pieces];
  let [length, together] = [0, false];
  for (let i = kept.length - 1; i >= 0; i -= 1) {
    if (typeof kept[i] !== 'string') {
      length += kept[i][1].length;
      together ||= kept[i][1].includes(' ');
      continue;
    }
    for (let at = kept[i].length - 1; at >= 0; at -= 1) {
      if (kept[i][at] === '\n') return kept;
      if (kept[i][at] === ' ') {
        if (together && length >= LAST_LINE) return kept;
        together = true;
        kept[i] = `${kept[i].slice(0, at)}\u00a0${kept[i].slice(at + 1)}`;
      }
      length += 1;
    }
  }
  return kept;
}

export const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

// Kilometres: one decimal while there are only a few.
export const inKm = (km) => String(km < 10 ? Math.round(km * 10) / 10 : Math.round(km));

// The name of a landmark and how far it is, in pieces for `write`.
export const landmarkAt = ({ name, km }) => [['place', name], ' at ', ['time', `${inKm(km)} km`], '.'];

// Shows a check mark in the place of a button's icon for a moment.
export function tick(button) {
  const use = button.querySelector('use');
  const own = button.dataset.icon ??= use.getAttribute('href');
  use.setAttribute('href', '#i-check');
  clearTimeout(button.ticking);
  button.ticking = setTimeout(() => use.setAttribute('href', own), 1600);
}
