// The two living pictures on the statistics: the rings that breathe (Rest) and the heartbeat (Neglect).
// Tune them with BREATH and PULSE in settings.js. They only move while they can be seen.
import { BREATH, DECAY, PAUSE, PULSE } from './settings.js';
import { blend, colourOf, dot as drawDot, drift, isCalm, setUpCanvas } from './canvas.js';

// How full the lungs are, 0 to 1. Breathing out takes longer than breathing in, as it does in calm people.
export function lungs(time) {
  const { inhale, exhale } = BREATH, now = time % (inhale + exhale);
  return now < inhale ? (1 - Math.cos(now / inhale * Math.PI)) / 2 : (1 + Math.cos((now - inhale) / exhale * Math.PI)) / 2;
}

// A dot for each rest day, and rings that breathe inside them. All rings breathe together, but each has
// waves of its own and spins at a speed of its own, so that they weave through each other. Once every day
// is used the rings stay small and breathe very faintly, and a soft light goes round the grey dots.
export function setUpBreath(canvas) {
  let [used, start] = [0, 0];
  const { inhale, exhale, small, large, rings, line, ripple, changes, spin, faster, dots, colours, asleep } = BREATH;

  const { play } = setUpCanvas(canvas, (c, w, h, seconds) => {
    const calm = isCalm.matches;
    const isAsleep = used >= PAUSE.days;
    const time = calm ? inhale : seconds;
    const light = time / (inhale + exhale) % 1 * PAUSE.days; // the dot where the light is
    for (let i = 0; i < PAUSE.days; i++) {
      const turn = (i + 0.5) / PAUSE.days * 2 * Math.PI - Math.PI / 2;
      // Used days turn grey clockwise, from the top. The light comes up softly and leaves a short trail.
      const behind = (light - i + PAUSE.days) % PAUSE.days;
      const near = behind > PAUSE.days - 1 ? behind - PAUSE.days + 1 : Math.max(0, 1 - behind / asleep.trail);
      const lit = isAsleep && !calm ? near * asleep.light * Math.min(1, time) : 0;
      const colour = colourOf(i >= used ? colours.rest : blend(colours.used, colours.light, lit));
      drawDot(c, w / 2 + Math.cos(turn) * dots.radius, h / 2 + Math.sin(turn) * dots.radius, dots.size, colour);
    }

    const r = small + (isAsleep ? asleep.grows : large - small) * lungs(time);
    c.strokeStyle = colourOf(isAsleep ? asleep.colour : colours.rest);
    c.lineWidth = line;
    for (let ring = 0; ring < rings; ring++) {
      // Waves of several lengths, each growing and shrinking by chance, so that the ring stays round.
      const now = (start + time) * changes + ring * 0.29;
      const waves = [3, 4, 5, 6, 7].map((n) => [n, drift(now + n * 0.37, n + ring * 40), drift(now + n * 0.61, n + 20 + ring * 40)]);
      const turned = spin * (1 + ring * faster) * (ring % 2 ? -1 : 1) * time / 60 * 2 * Math.PI;
      c.beginPath();
      for (let i = 0; i < 120; i++) {
        const turn = i / 120 * 2 * Math.PI;
        const away = r * (1 + ripple * waves.reduce((sum, [n, x, y]) => sum + x * Math.cos(n * turn) + y * Math.sin(n * turn), 0));
        c.lineTo(w / 2 + Math.cos(turn + turned) * away, h / 2 + Math.sin(turn + turned) * away);
      }
      c.closePath();
      c.stroke();
    }
  });

  return (days) => {
    [used, start] = [days, Math.random() * 1000]; // other waves each time
    play();
  };
}

// One heartbeat, in pixels from its middle: how far above the line.
const BEAT = [[-15, 0], [-10, -8], [0, 52], [8, -27], [14, 0]];
const bump = (x, at, wide, high) => high * Math.exp(-(((x - at) / wide) ** 2));
function beatAt(x) {
  const i = BEAT.findIndex(([to], n) => n > 0 && x >= BEAT[n - 1][0] && x <= to);
  if (i < 0) return bump(x, -32, 7, 7) + bump(x, 36, 10, 11);
  const [[x0, y0], [x1, y1]] = [BEAT[i - 1], BEAT[i]];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

// A light draws one heartbeat on a line, again and again. With each day of neglect it gets lower, slower
// and browner, until the line is flat.
export function setUpPulse(canvas) {
  let neglect = 0;
  const { quickest, slowest, line, edge, level, trail, ghost, turns, dot, colours } = PULSE;

  const { play } = setUpCanvas(canvas, (c, w, h, seconds) => {
    const calm = isCalm.matches;
    const gone = Math.min(1, neglect / DECAY.lostAfter);
    const beat = seconds / (quickest + (slowest - quickest) * gone) % 1; // where the light is, 0 to 1
    const yAt = (x) => level - beatAt(x - w / 2) * (1 - gone);

    // Bright right behind the light, and fading until it comes round again.
    const colour = blend(colours.healthy, colours.neglected, Math.min(1, neglect / turns));
    const shade = (age) => colourOf(colour, calm ? 1 : Math.max(ghost, 1 - age / trail));
    const places = Array.from({ length: 41 }, (_, i) => i / 40);
    const glow = c.createLinearGradient(edge, 0, w - edge, 0);
    for (const at of places) if (at <= beat) glow.addColorStop(at, shade(beat - at));
    glow.addColorStop(beat, shade(0));
    glow.addColorStop(beat, shade(1));
    for (const at of places) if (at > beat) glow.addColorStop(at, shade(beat - at + 1));
    c.beginPath();
    for (let x = edge; x <= w - edge; x += 0.5) c.lineTo(x, yAt(x));
    c.strokeStyle = glow;
    c.lineWidth = line;
    c.stroke();
    if (calm) return;

    const x = edge + beat * (w - 2 * edge);
    drawDot(c, x, yAt(x), dot, colourOf(colours.light, Math.min(1, beat * 20, (1 - beat) * 20))); // it comes and goes softly
  });

  return (days) => {
    neglect = days;
    play();
  };
}
