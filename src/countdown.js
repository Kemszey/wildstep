// The clock at the top: how long today's steps can still be changed.
// Its colour goes slowly from calm to "look here" as the day passes.
import { COUNTDOWN } from './settings.js';

const DAY = 23 * 60 + 59; // the day locks at 23:59

export function countdownAt(date) {
  const left = DAY - (date.getHours() * 60 + date.getMinutes());
  const two = (n) => String(n).padStart(2, '0');
  const share = 1 - left / DAY;
  const colour = COUNTDOWN.from.map((part, i) => Math.round(part + (COUNTDOWN.to[i] - part) * share));
  return { text: `${two(Math.floor(left / 60))}:${two(left % 60)}`, colour };
}

export function setUpCountdown({ clock }) {
  const place = document.getElementById('countdown');
  function tick() {
    const { text, colour } = countdownAt(clock.now());
    const words = `DAY LOCKS IN ${text}`;
    if (place.textContent === words) return;
    place.textContent = words;
    place.style.color = `rgb(${colour.join(' ')})`;
  }
  tick();
  setInterval(tick, 1000);
}
