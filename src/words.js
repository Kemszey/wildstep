// Small helpers for the text on panels and pop-ups.

// Puts words in a place. Each piece is plain text, or [look, words] for bold coloured words, where
// the look is one of the colours in style.css, such as `steps`, `rest`, `time` or `place`.
export function write(place, ...pieces) {
  place.replaceChildren(...pieces.map((piece) => {
    if (typeof piece === 'string') return piece;
    const bold = document.createElement('b');
    [bold.className, bold.textContent] = piece;
    return bold;
  }));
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
