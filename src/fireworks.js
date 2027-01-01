// The fireworks of Records: one rocket for each record, the explosion that stays, and two comets for the
// streaks. No text or panel here. Tune it with FIREWORKS in settings.js. It was found on test pages, in
// design/ideas: records.html, records-fireworks.html, records-comets.html, records-ring.html and records-veil.html.
//
// Every number has its picture: the green explosion is the highest step count, each amber strand in it one
// time that it was beaten, and each comet a streak. The tail of the longest streak covers half of the ring,
// and that of the current one its share of that. So when both are equal the ring closes.
import { FIREWORKS } from './settings.js';
import { blend, chance, clamp, colourOf, dot as drawDot, drift, halo, soft } from './canvas.js';

const { colours, comet: COMET, veil: VEIL } = FIREWORKS;
const { yellow, green, amber, blue, cream, pink, white, leaf, violet, dying } = colours;
const ROUND = 2 * Math.PI;
const luck = (i, k) => (chance(i, k) + 1) / 2; // from 0 to 1
const dot = (c, x, y, r, colour, alpha = 1) => { if (r > 0 && alpha > 0) drawDot(c, x, y, r, colourOf(colour, alpha)); };
function stroke(c, points, colour, alpha, wide) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.strokeStyle = colourOf(colour, alpha);
  c.lineWidth = wide;
  c.stroke();
}

// ---- What happens when, in seconds ----

// `records` are the highest step counts, one after another, as each was beaten.
export function planShow({ records, streak, longest }) {
  const many = records.length;
  const each = Math.min(FIREWORKS.apart, FIREWORKS.seconds / Math.max(1, many));
  const main = many > 1 ? (many - 1) * each + 0.5 : 0.3; // the last rocket sets off
  const bang = main + 1.15;
  const comets = bang + 0.9;
  const ring = comets + COMET.later + COMET.climbs + Math.PI / COMET.speed; // by now both tails have their full length
  const closed = streak > 0 && streak >= longest;
  return {
    records, streak, longest, each, main, bang, comets,
    strands: Math.min(FIREWORKS.mostStrands, Math.max(0, many - 1)),
    closes: closed ? ring : Infinity,
    end: closed ? ring + 3 : ring, // the show is over,
    settled: ring + 12,            // and by now everything goes on as it will
    // The numbers count along with the rockets.
    shownAt(t) {
      const reached = t >= bang ? many : clamp(Math.floor((t - FIREWORKS.flight) / each) + 1, 0, Math.max(0, many - 1));
      return { highest: records[reached - 1] ?? 0, beaten: Math.max(0, reached - 1) };
    },
  };
}

// ---- Rockets and explosions ----

function rocket(c, x0, y0, x, y, up, size, k) {
  const rise = 1 - (1 - up) ** 2;
  for (let i = 0; i < 20; i++) {
    const part = Math.max(0, rise - i * 0.02);
    dot(c, x0 + (x - x0) * part + 1.3 * drift(up * 9 + i, i + k), y0 + (y - y0) * part, size * (1 - i / 20), i ? amber : white, 1 - i / 20);
  }
}

// A flower of light: sparks on a ball that turns slowly, so that it stays alive while it hangs there.
function flower(c, x, y, r, many, shades, since, t, k, { glitter = 0.5, trails = true, alpha = 1, dots = 1 } = {}) {
  const far = 1 - Math.exp(-since * 3.2), flash = Math.exp(-since * 4), turn = t * 0.16 + k, breath = 1 + 0.025 * Math.sin(t * 0.8 + k);
  halo(c, x, y, r * (1.35 + 0.8 * flash), shades[0], (0.2 + 0.7 * flash) * alpha);
  for (let i = 0; i < many; i++) {
    const high = 1 - 2 * (i + 0.5) / many, wide = Math.sqrt(1 - high * high), angle = i * 2.39996 + turn;
    const depth = Math.sin(angle) * wide, near = 0.5 + 0.5 * depth, reach = r * far * breath * (0.93 + 0.1 * luck(i, k + 3));
    const sx = x + Math.cos(angle) * wide * reach, sy = y + (high * 0.97 + depth * 0.22) * reach + 3 * soft(since / 3) * (1 - wide * 0.5);
    const colour = shades[i % shades.length], twinkle = 1 - glitter * (0.5 + 0.5 * drift(t * 2.6 + i * 1.7, i + k));
    const crackle = glitter * clamp(14 * Math.sin(t * 1.9 + luck(i, k + 5) * 400) - 13.2); // now and then one of them flares up
    if (trails) stroke(c, [[x + (sx - x) * 0.6, y + (sy - y) * 0.6], [sx, sy]], colour, (0.1 + 0.2 * near) * alpha, 0.8);
    if (crackle > 0) halo(c, sx, sy, 7 * crackle * dots, white, 0.7 * crackle * alpha);
    dot(c, sx, sy, (0.75 + 0.75 * near + flash + crackle) * dots, blend(colour, white, clamp(0.75 * flash + crackle)), (0.35 + 0.65 * near) * (0.35 + 0.65 * twinkle) * alpha);
  }
}

// The records before the last: each explosion is a little larger than the one before it.
function drawRockets(c, w, h, { records, each, main, bang }, t, x, y) {
  const shades = [yellow, amber, pink, blue, cream], { flight } = FIREWORKS;
  records.slice(0, -1).forEach((steps, n) => {
    const since = t - n * each - flight, up = 1 + since / flight;
    if (up <= 0 || since > 2.4) return;
    const side = n % 2 ? 1 : -1, size = steps / records.at(-1);
    const px = w / 2 + side * w * (0.15 + 0.27 * luck(n, 5)), py = h * (0.28 + 0.38 * luck(n, 6));
    if (up < 1) rocket(c, px - side * 16, h, px, py, up, 1.8, n);
    else flower(c, px, py + 3 * since ** 2, 12 + 22 * size, 30 + Math.round(30 * size), [shades[n % shades.length]], since, t, n, { alpha: clamp(1.25 - since / 1.9) ** 1.5 });
  });
  const up = (t - main) / (bang - main);
  if (records.length && up > 0 && up < 1) rocket(c, w / 2 - 10, h + 4, x, y, up, 2.8, 0);
}

function drawExplosion(c, x, y, r, since, t) {
  if (since < 0) return;
  const { glitter } = FIREWORKS, flash = Math.exp(-since * 2.2);
  halo(c, x, y, r * 3.2, white, 0.3 * Math.exp(-since * 5));
  flower(c, x, y, r, 190, [green, green, blend(green, yellow, 0.5)], since, t, 1, { glitter });
  flower(c, x, y, r * 0.62, 70, [yellow, blend(green, yellow, 0.6)], Math.max(0, since - 0.12), -t * 1.3, 2, { glitter, trails: false });
  flower(c, x, y, r * 0.26, 22, [white], Math.max(0, since - 0.2), t * 1.6, 3, { glitter, trails: false, dots: 0.9 });
  if (flash > 0.02) for (let i = 0; i < 40; i++) {
    const a = i / 40 * ROUND, far = r * (1 + 0.9 * (1 - Math.exp(-since * 2.4)));
    dot(c, x + Math.cos(a) * far, y + Math.sin(a) * far, 1.3 * flash, yellow, flash);
  }
}

// One amber strand for each time the record was beaten; nothing else in the explosion is amber. They shoot
// out one after another, and lie side by side, so that none hides behind another and they can be counted.
function drawStrands(c, x, y, r, many, bang, t) {
  const { reach, strength } = FIREWORKS.strand, slim = clamp(1.15 - many / 60, 0.55, 1), gap = ROUND / many;
  for (let i = 0; i < many; i++) {
    const since = t - bang - 0.12 - i * Math.min(0.07, 1 / many);
    if (since < 0) continue;
    const place = i * (many % 2 ? (many - 1) / 2 : 1) + 0.13 * chance(i, 71);
    const a = -Math.PI / 2 + place * gap + t * 0.025 + 0.03 * drift(t * 0.5 + i, i + 72), flash = Math.exp(-since * 2.5), sinks = r * 0.17 * soft(since / 2.5);
    const far = r * reach * (1 - Math.exp(-since * 2.8)) * (0.94 + 0.12 * luck(i, 73)) * (1 + 0.015 * Math.sin(t * 0.9 + i * 2));
    const at = (v) => [x + Math.cos(a) * far * v, y + Math.sin(a) * far * v + sinks * v ** 3];
    for (let v = 0.15; v < 0.99; v += 0.05) stroke(c, [at(v), at(v + 0.052)], blend(amber, white, 0.6 * flash), strength * (0.12 + 0.88 * v ** 1.3), (0.7 + 1.1 * v + flash) * slim);
    const run = (t * 0.28 + luck(i, 74)) % 1, shine = 0.85 + 0.15 * drift(t * 2.2 + i, i + 75), tip = at(1);
    dot(c, ...at(0.2 + 0.8 * run), 1.5 * slim, white, strength * Math.sin(Math.PI * run) * 0.9 * (1 - flash)); // a little light that runs out along it
    halo(c, ...tip, (8 + 9 * flash) * slim, amber, strength * shine);
    dot(c, ...tip, (2.1 + 1.6 * flash) * slim, blend(amber, white, 0.35 + 0.6 * flash), strength * shine);
  }
}

// ---- The veil ----

// Chance that goes once round the ring and ends where it began, so that there is no seam.
function around(a, often, shift, k) {
  const part = soft((a / ROUND - 0.75) / 0.25);
  return drift(a * often + shift, k) * (1 - part) + drift((a - ROUND) * often + shift, k) * part;
}

// Thin curtains of light that hang on the closed ring, green above it and violet below. They are born from
// the flash itself: thrown out white and far in the first moment, they fall back and go on waving.
function drawVeil(c, t, since, front, ringAt, tilt) {
  const burst = Math.exp(-since * 1.3), out = 1 - Math.exp(-since * 7), thrown = 1 + 2.1 * burst, sway = t * VEIL.speed, many = 220, columns = [];
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)]; // it tilts with the ring
  for (let i = 0; i <= many; i++) {
    const a = (i % many) / many * ROUND, [x, y, deep] = ringAt(a), side = Math.abs(Math.cos(a));
    const half = (k) => { // how far it reaches, and how bright it is there
      const wave = 0.5 + 0.5 * around(a, 3.2, sway * 0.45, k), fold = 0.6 + 0.4 * (0.5 + 0.5 * around(a, 11, -sway * 0.6, k + 1)), ray = 0.8 + 0.2 * around(a, 34, sway * 0.9, k + 2);
      return [(16 + 32 * wave * (0.55 + 0.45 * (fold - 0.6) / 0.4)) * (0.4 + 0.6 * side) * thrown * out * VEIL.reach + 0.01, (0.38 + 0.62 * wave) * fold * ray];
    };
    const [up, above] = half(88), [down, below] = half(95);
    const clear = (0.3 + 0.7 * side ** 0.8) ** 1.6; // fainter where the ring passes the explosion, so that the middle stays clear
    const strong = out * ((deep > 0 ? 0.75 : 1) * clear * 1.15 / Math.sqrt(Math.max(0.5, Math.abs(Math.sin(a)))) + 0.5 * burst);
    columns.push({ at: [x, y], deep, above: above * strong, below: below * strong, top: [x + up * sin, y - up * cos], foot: [x - down * sin, y + down * cos] });
  }
  const shade = (colour) => blend(colour, white, 0.8 * burst);
  const [leafy, pale, base, paleBelow, deepViolet] = [leaf, blend(yellow, leaf, 0.7), blend(yellow, leaf, 0.25), blend(yellow, violet, 0.7), violet].map(shade);
  c.save();
  c.globalCompositeOperation = 'lighter'; // strips that touch then join without a line between them
  for (let i = 0; i < many; i++) {
    const [l, r] = [columns[i], columns[i + 1]];
    if ((l.deep + r.deep > 0) !== front) continue;
    const top = (l.top[1] + r.top[1]) / 2, foot = Math.max(top + 0.01, (l.foot[1] + r.foot[1]) / 2), ring = clamp(((l.at[1] + r.at[1]) / 2 - top) / (foot - top));
    const fill = c.createLinearGradient(0, top, 0, foot), put = (at, colour, alpha) => fill.addColorStop(clamp(at), colourOf(colour, alpha));
    put(0, leafy, 0);
    put(ring * 0.4, leafy, 0.3 * l.above);
    put(ring * 0.78, pale, 0.72 * l.above);
    put(ring, base, (l.above + l.below) / 2);
    put(ring + (1 - ring) * 0.22, paleBelow, 0.72 * l.below);
    put(ring + (1 - ring) * 0.6, deepViolet, 0.3 * l.below);
    put(1, deepViolet, 0);
    c.beginPath();
    for (const [x, y] of [l.top, r.top, r.at, r.foot, l.foot, l.at]) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  c.restore();
}

// ---- The comets ----

// Each is born from its own number (`homes`), climbs to the ring, and then circles the explosion, always
// opposite the other one. A tail is simply the way it came. Called twice: for what passes behind the
// explosion, and for what passes in front of it.
function drawComets(c, w, x0, y0, size0, plan, t, homes, front) {
  const since = t - plan.comets, isClosed = t > plan.closes, closed = isClosed ? t - plan.closes : 0, { climbs, speed } = COMET;
  // The gyroscope: once it is closed, the whole ring leans over and back, and opens and closes a little.
  const leans = isClosed ? soft(closed / 4) : 0;
  const tilt = (COMET.tilt + leans * (3.5 + 5.5 * Math.sin(closed * 0.55))) * Math.PI / 180, [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
  const [rx, ry] = [w / 2 - 26, COMET.ring * size0 * (1 + leans * 0.34 * Math.sin(closed * 0.37))];
  const ringAt = (a) => { const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry]; return [x0 + x * cos - y * sin, y0 + x * sin + y * cos, Math.sin(a)]; };
  const isBest = plan.closes < Infinity;
  const both = [
    { days: plan.longest, home: homes.longest, begins: 0, turn: 0, alive: isBest },
    { days: plan.streak, home: homes.streak, begins: COMET.later, turn: Math.PI, alive: true }, // burns brighter, because it is alive
  ];
  both.forEach(({ days, home: [hx, hy], begins, turn, alive }, k) => {
    const age = since - begins;
    if (!days || age < 0) return;
    const share = days / plan.longest, strong = alive ? 1 : COMET.calm, size = alive ? 2.5 + 1.1 * share : 3.9;
    const place = (time) => {
      const part = soft((time - begins) / climbs), [x, y, deep] = ringAt((time - climbs) * speed + 1.25 + turn);
      return [hx + (x - hx) * part, hy + (y - hy) * part, 1 + (deep - 1) * part];
    };
    if (front && age < 6) { // the number lights up as it lets go
      halo(c, hx, hy, 46, yellow, 0.85 * strong * Math.min(1, age * 8) * Math.exp(-age * 1.5));
      if (age < 1.6) for (let i = 0; i < 34; i++) {
        const a = -Math.PI * luck(i, k + 50), far = (12 + 34 * luck(i, k + 52)) * (1 - Math.exp(-age * 3));
        dot(c, hx + Math.cos(a) * far, hy + Math.sin(a) * far + 14 * age ** 2, 1.3 * (1 - age / 1.6), i % 3 ? yellow : white, strong * (1 - age / 1.6));
      }
    }
    const long = Math.min(age, Math.PI * Math.max(0.07, share) / speed), steps = Math.max(1, Math.ceil(long * speed * 44)), points = [];
    for (let i = 0; i <= steps; i++) points.push(place(since - long + long * i / steps));
    for (const isGlow of [true, false]) for (let i = 1; i <= steps; i++) { // a soft, wide light first, and the bright line in it
      const part = i / steps, deep = points[i][2], near = 0.72 + 0.28 * deep;
      if ((deep > 0) !== front) continue;
      const colour = blend(dying, blend(yellow, white, alive ? 0.65 * part ** 4 : 0), part);
      stroke(c, [points[i - 1], points[i]], colour, isGlow ? 0.1 * part * strong : (0.1 + 0.8 * part ** 1.7) * strong * near, (isGlow ? 2 + size * 3.6 * part : 0.5 + size * 1.45 * part) * near);
    }
    const lasts = alive ? 1.5 : 2.4;
    for (let i = 0; i < (alive ? COMET.sparks : COMET.sparks / 4); i++) { // what it loses on the way drifts for a moment, and sinks
      const turns = since / lasts + luck(i, k + 3), life = turns % 1, id = Math.floor(turns) * 61 + i;
      if (life * lasts > age) continue;
      const [x, y, deep] = place(since - life * lasts);
      if ((deep > 0) !== front) continue;
      dot(c, x + 15 * life * chance(id, k + 5), y + 13 * life * chance(id, k + 6) + 7 * life * life, (alive ? 1.45 : 1.1) * (1 - life * 0.7), blend(white, yellow, Math.min(1, life * 2.5)), (1 - life) * strong * (0.75 + 0.25 * drift(t * 5 + i, i)));
    }
    const [x, y, deep] = points[steps], near = 0.8 + 0.2 * deep, flicker = alive ? 1 + 0.1 * drift(t * 8, k + 8) : 1;
    if ((deep > 0) !== front) return;
    halo(c, x, y, size * (alive ? 8.5 : 6) * near * flicker, yellow, (alive ? 0.85 : 0.6) * strong);
    if (alive) halo(c, x, y, size * 3 * near * flicker, white, 0.9);
    dot(c, x, y, size * near, alive ? white : blend(yellow, white, 0.35), alive ? 1 : 0.35 + 0.65 * strong);
  });
  if (!isClosed) return;

  // The ring closes: it flares up once, throws off sparks and the veil, and goes on glowing.
  const flash = Math.exp(-closed * 1.3);
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * ROUND, [x, y, deep] = ringAt(a);
    if ((deep > 0) !== front) continue;
    stroke(c, [[x, y], ringAt(a + 0.056)], blend(yellow, white, flash), 0.22 + 0.06 * Math.sin(t * 1.5 - a * 2) + 0.7 * flash, 1.2 + 3.5 * flash);
    if (flash < 0.03) continue;
    const far = (8 + 30 * luck(i, 60)) * (1 - Math.exp(-closed * 2)), b = a + 0.5 * chance(i, 61);
    dot(c, x + Math.cos(b) * far, y + Math.sin(b) * far * 0.8 + 5 * closed ** 2, 1.5 * flash + 0.3, i % 3 ? yellow : white, flash);
  }
  if (!front) halo(c, x0, y0, rx * 1.1, yellow, 0.5 * flash + 0.05);
  drawVeil(c, t, closed, front, ringAt, tilt);
}

// ---- The whole picture ----

// It lies behind the whole panel. `homes` are the places of the two streaks, and `t` the seconds since it began.
export function drawFireworks(c, w, h, plan, t, homes) {
  const size = Math.min(1, h / FIREWORKS.height); // a little smaller in low windows
  const [x, y, r] = [w / 2, h / 2 + FIREWORKS.lower * size, FIREWORKS.radius * size];
  for (let n = 0; n < 30; n++) dot(c, luck(n, 1) * w, luck(n, 2) * h, 0.5 + 0.6 * luck(n, 3), cream, 0.2 + 0.1 * drift(t * 0.9 + n, n)); // stars
  if (!plan.records.length) return;
  drawRockets(c, w, h, plan, t, x, y);
  drawComets(c, w, x, y, size, plan, t, homes, false);
  drawExplosion(c, x, y, r, t - plan.bang, t);
  drawStrands(c, x, y, r, plan.strands, plan.bang, t);
  drawComets(c, w, x, y, size, plan, t, homes, true);
}
