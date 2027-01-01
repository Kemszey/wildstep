// What the living pictures on the statistics share (vitals.js, moodline.js, campfire.js, fireworks.js).
export const isCalm = matchMedia('(prefers-reduced-motion: reduce)');
export const colourOf = (parts, alpha = 1) => `rgb(${parts.join(' ')} / ${alpha})`;
export const blend = (from, to, part) => from.map((v, i) => Math.round(v + (to[i] - v) * part));
export const clamp = (v, from = 0, to = 1) => Math.min(to, Math.max(from, v));
export const soft = (v) => { const p = clamp(v); return p * p * (3 - 2 * p); };

// Chance, the same each time, and chance that changes slowly and never repeats. Both go from -1 to 1, and
// each `k` gives another one.
export const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
export function drift(time, k) {
  const i = Math.floor(time), part = soft(time - i);
  return chance(i, k) * (1 - part) + chance(i + 1, k) * part;
}

export function dot(c, x, y, r, colour) {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, 2 * Math.PI);
  c.fillStyle = colour;
  c.fill();
}

export function halo(c, x, y, r, colour, alpha) {
  if (r <= 0 || alpha <= 0) return;
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, part] of [[0, 1], [0.35, 0.5], [0.7, 0.12], [1, 0]]) glow.addColorStop(at, colourOf(colour, alpha * part));
  c.fillStyle = glow;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// Draws again and again until the canvas is hidden, as when another tab is opened. `draw` gets a clean
// canvas, its size, and how many seconds it has been moving. With reduced motion it draws only once, and
// again when `redraw` is called.
export function setUpCanvas(canvas, draw) {
  let [frame, seconds, before] = [0, 0, null];

  function once() {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w) return false;
    const [wide, high] = [w, h].map((side) => Math.round(side * devicePixelRatio));
    if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high];
    const c = canvas.getContext('2d');
    c.setTransform(wide / w, 0, 0, high / h, 0, 0);
    c.clearRect(0, 0, w, h);
    c.lineCap = c.lineJoin = 'round';
    draw(c, w, h, seconds);
    return true;
  }

  function next(now) {
    // No leap after the app was in the background.
    seconds += Math.min(0.1, Math.max(0, (now - (before ?? now)) / 1000));
    before = now;
    if (once() && !isCalm.matches) frame = requestAnimationFrame(next);
  }

  const redraw = () => { if (isCalm.matches) once(); };
  window.addEventListener('resize', redraw);
  return {
    redraw,
    play() {
      cancelAnimationFrame(frame);
      [seconds, before] = [0, null];
      next(performance.now());
    },
  };
}
