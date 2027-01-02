// The campfire of Today: how the number counts up, and the fire that follows it. No text or panel here.
// Tune it with CAMPFIRE in settings.js. It was found on a test page, design/ideas/today-roar.html.
//
// Places on the way are shares of the rolling average: the fire lights where a day begins to count (about
// 0.3), and roars at 1. On the very first day there is no average yet, so then it only lights. On the first
// day back after a long time any number counts, so with few steps it lights halfway.
import { CAMPFIRE, STEPS } from './settings.js';
import { blend, chance, clamp, colourOf, dot as drawDot, drift, halo, soft } from './canvas.js';
import { lungs } from './vitals.js';

const { colours, wait, holds } = CAMPFIRE;
const { red, yellow, green, blue, cream, amber } = colours;
const dot = (c, x, y, r, colour, alpha = 1) => drawDot(c, x, y, r, colourOf(colour, alpha));

// ---- The way of the number ----

// How fast the number moves at each place, where 1 is full speed. It never stands still on the way: it
// sinks into slow motion before the streak and the average, rolls through, and picks up speed again.
function speedAt(p, { share, mark, counts, beaten }) {
  const bell = (place) => Math.exp(-(((p - place) / CAMPFIRE.slowWithin) ** 2));
  const slow = 1 - (1 - CAMPFIRE.slowest) * Math.max(counts ? bell(mark) : 0, beaten ? bell(1) : 0);
  const setsOff = Math.min(1, p / 0.08) ** 0.5;
  const lands = Math.min(1, (share - p) / (0.3 * Math.max(1, share / 2))) ** 0.75;
  const speed = (slow ** -4 + setsOff ** -4 + lands ** -4) ** -0.25; // the slowest of the three, without corners between them
  return speed * (1 + 3 * Math.max(0, p - 2)); // far past the average it hurries, or nothing else would get any time
}

// What happens when, in seconds, for a day as `todayOf` describes it. `now` gives the place of the number.
// `flame` and `plus` are the moments of the fire and the roar, or Infinity if there is none.
export function planCount({ steps, average, needed, first, longAway, rested, counts, beaten }) {
  const full = first ? steps / 0.6 : average; // the first day: lit halfway, and no roar
  const share = rested || !steps ? 0 : steps / full;
  const mark = first ? 0.3 : longAway ? Math.min(STEPS.smallShare, share / 2) : needed / average;
  const plan = { rested, share, mark, counts: counts && share > 0, beaten: beaten && share > 0 };
  const total = share && CAMPFIRE.seconds * (0.35 + 0.65 * Math.min(1.35, share));
  // `times[i]` belongs to the place share * i / parts.
  const parts = Math.round(Math.max(3000, share * 1500)), times = [0];
  if (share) for (let i = 0; i < parts; i++) times.push(times[i] + 1 / speedAt((i + 0.5) / parts * share, plan));
  const scale = share ? total / times.at(-1) : 1;
  const now = (t) => {
    const due = (t - wait) / scale;
    if (!share || due <= 0) return 0;
    if (due >= times[parts]) return share;
    let [a, b] = [0, parts];
    while (b - a > 1) {
      const half = (a + b) >> 1;
      if (times[half] <= due) a = half; else b = half;
    }
    return (a + (due - times[a]) / (times[b] - times[a])) / parts * share;
  };
  const at = (place) => wait + times[Math.min(parts, Math.ceil(place / share * parts - 1e-6))] * scale;
  const end = wait + total;
  return {
    ...plan, now, end,
    flame: plan.counts ? at(mark) : Infinity,
    plus: plan.beaten ? at(1) : Infinity,
    stepsAt: (t) => (t >= end ? (rested ? 0 : steps) : Math.round(now(t) * full)),
    settled: end + 12, // by now everything burns as it will go on burning
  };
}

// Red until the fire lights, and then yellow at once. From there it fades to green, which it is at the average.
export function numberColour(plan, t) {
  if (plan.rested) return blue;
  const lit = soft((t - plan.flame) / 0.25);
  return lit < 1 ? blend(red, yellow, lit) : blend(yellow, green, soft((plan.now(t) - plan.mark - 0.05) / (0.95 - plan.mark)));
}

// ---- Pieces of the picture ----

// One tongue of fire is one soft shape: round at the foot, with a thin tip that the air pulls about.
function tongue(c, x, foot, tall, wide, shades, k, t) {
  const [left, right] = [[], []];
  for (let v = 0; v <= 1.001; v += 0.05) {
    const half = wide * Math.sin(Math.PI * Math.min(1, 0.22 + v * 0.78) ** 0.85) ** 0.8 * (1 - v * 0.35) * (1 + 0.2 * v * drift(t * 2.6 - v * 3, k + 60));
    const middle = x + v * v * wide * 1.3 * drift(t * 1.5 - v * 1.4, k) + v * wide * 0.45 * drift(t * 3.2 - v * 2.6, k + 30);
    left.push([middle - half, foot - v * tall]);
    right.push([middle + half, foot - v * tall]);
  }
  const shade = c.createLinearGradient(0, foot, 0, foot - tall);
  for (const [at, colour, alpha] of shades) shade.addColorStop(at, colourOf(colour, alpha));
  c.beginPath();
  for (const [px, py] of [...left, ...right.reverse()]) c.lineTo(px, py);
  c.fillStyle = shade;
  c.fill();
}

const HEART = blend(yellow, [255, 255, 255], 0.5);
function flames(c, x, foot, tall, wide, t) {
  if (tall < 2) return;
  const high = (n) => tall * (0.9 + 0.14 * drift(t * 2.2 + n, n + 70));
  for (const side of [-1, 1]) tongue(c, x + side * wide * 0.8, foot, high(side + 5) * 0.56, wide * 0.46, [[0, amber, 0.9], [1, red, 0.35]], side + 5, t);
  tongue(c, x, foot, high(1), wide, [[0, amber, 0.95], [0.5, blend(amber, red, 0.6), 0.9], [1, red, 0.35]], 1, t);
  tongue(c, x + 1, foot, high(2) * 0.68, wide * 0.65, [[0, yellow, 0.9], [0.6, amber, 0.9], [1, amber, 0.1]], 2, t);
  tongue(c, x - 1, foot, high(3) * 0.38, wide * 0.38, [[0, HEART, 0.95], [1, yellow, 0.3]], 3, t);
}

// Two logs: one behind the fire and one in front of it, which glow from within.
const BACK = [-26, 4, 20, -5];
const FRONT = [-20, -5, 26, 4];
function log(c, x, foot, [x0, y0, x1, y1], colour, glow, t) {
  const line = (inset, style, wide) => {
    c.beginPath();
    c.moveTo(x + x0 + (x1 - x0) * inset, foot + y0 + (y1 - y0) * inset);
    c.lineTo(x + x1 - (x1 - x0) * inset, foot + y1 - (y1 - y0) * inset);
    c.strokeStyle = style;
    c.lineWidth = wide;
    c.stroke();
  };
  line(0, colourOf(colour), 8);
  if (glow > 0) line(0.15, colourOf(red, glow * (0.35 + 0.3 * drift(t * 1.3 + x0, 6))), 2.5);
}
const back = (c, x, foot, glow, t) => log(c, x, foot, BACK, colours.log, glow, t);
const front = (c, x, foot, glow, t) => log(c, x, foot, FRONT, colours.nearLog, glow * 0.6, t);

function smoke(c, x, foot, high, strength, t) {
  for (let n = 0; n < 16; n++) {
    const life = (t * 0.16 + n / 16) % 1;
    dot(c, x + 20 * drift(t * 0.3 + life * 2.5, 4) * life + 4 * chance(n, 5), foot - 8 - life * high, 2 + 6 * life, cream, 0.17 * strength * (1 - life) * Math.min(1, life * 6));
  }
}

// Sparks that keep rising, and sparks that fly apart once.
function rising(c, x, foot, many, high, wide, t) {
  for (let n = 0; n < many; n++) {
    const life = (t * (0.28 + 0.12 * chance(n, 11)) + (chance(n, 12) + 1) / 2) % 1;
    dot(c, x + wide * chance(n, 13) * (0.5 + life) + wide * life * drift(t * 0.9 + n, n), foot - 12 - life * high, 1.4 * (1 - life * 0.5), blend(yellow, amber, 0.5), Math.min(1, life * 8) * (1 - life));
  }
}
function burst(c, x, y, since, many, reach, k = 0) {
  if (since < 0 || since > 2.2) return;
  const far = 1 - Math.exp(-since * 2.6);
  for (let n = 0; n < many; n++) {
    const turn = -Math.PI / 2 + chance(n, k + 51) * 1.9, speed = 0.35 + 0.65 * (chance(n, k + 52) + 1) / 2;
    dot(c, x + Math.cos(turn) * reach * speed * far, y + Math.sin(turn) * reach * 0.8 * speed * far + 16 * since * since, 1.7 * (1 - since / 2.4), blend(yellow, amber, (chance(n, k + 53) + 1) / 2), 1 - since / 2.2);
  }
}

// It leaps up when it catches, and then settles.
const leap = (since, much) => (since <= 0 ? 0 : soft(since * 2.6) * (1 + much * Math.exp(-since * 2.2) * Math.abs(Math.sin(since * 4))));

// ---- A rest day ----

// The fire burns low and blue, and breathes like the rings of Rest. A little warmth is left at its foot,
// which shows through where the blue begins.
function drawResting(c, x, foot, t) {
  const { height, warmth: warm } = CAMPFIRE.rest;
  const air = lungs(t), tall = height * (0.84 + 0.26 * air), wide = 5.5 + tall * 0.1;
  halo(c, x, foot - tall * 0.6, 34 + 14 * air, blue, 0.34);
  halo(c, x, foot - 4, 24, amber, 0.34 * warm * (0.85 + 0.15 * drift(t * 1.6, 3)));
  back(c, x, foot, 0.9 * warm, t);

  const high = (k) => tall * (0.92 + 0.12 * drift(t * 1.3 + k, k + 70));
  const flame = (dx, tallness, wideness, shades, k) => tongue(c, x + dx, foot - 2, tallness, wideness, shades, k, t * 0.7);
  const hearth = [[0, blend(amber, yellow, 0.5), Math.min(1, 1.5 * warm)], [0.55, amber, Math.min(1, 1.25 * warm)], [1, red, 0.15 * warm]];
  flame(0, high(4) * 0.62, wide * 1.2, hearth, 4);
  for (const side of [-1, 1]) flame(side * wide * 1.45, high(side + 9) * 0.5, wide * 0.5, hearth, side + 9);
  const cold = (from) => [[0, blue, 0.95 - 0.95 * warm], [from, blue, 0.9 - 0.75 * warm], [Math.min(0.68, from + 0.28), blend(blue, cream, 0.06), 0.88], [1, blue, 0.3]];
  for (const side of [-1, 1]) flame(side * wide * 0.8, high(side + 5) * 0.6, wide * 0.5, cold(0.4), side + 5);
  flame(0, high(1), wide, cold(0.34), 1);
  flame(0.5, high(2) * 0.66, wide * 0.55, [[0, blend(blue, cream, 0.5), 0.75 - 0.75 * warm], [0.5, blend(blue, cream, 0.5), 0.5 - 0.3 * warm], [1, blend(blue, cream, 0.3), 0.2]], 2);
  front(c, x, foot, 1.3 * warm, t);
  drawFireflies(c, x, foot, t);
}

// A few fireflies, with the colours they have in the land. Each wanders in its own way, lights up and goes
// dark in its own time, and then begins again somewhere else. The places are spread over all the empty
// room on both sides of the fire, high and low: one that follows another is never close to it.
function drawFireflies(c, x, foot, t) {
  const many = CAMPFIRE.rest.fireflies;
  for (let n = 0; n < many; n++) {
    const turns = t / (4.6 + 1.4 * chance(n, 91)) + (chance(n, 92) + 1) / 2, now = turns % 1;
    const place = n + Math.floor(turns) * many + 1;
    const lit = soft(now / 0.2) * soft((0.75 - now) / 0.3) * soft(t * 0.8 - n * 0.12);
    if (lit <= 0) continue;
    const across = ((place * 0.7549) % 1) * 2 - 1, up = (place * 0.5698) % 1;
    const fx = x + Math.sign(across) * (40 + (x - 60) * Math.abs(across)) + 14 * drift(t * 0.24 + n * 5, n + 93) + 3 * drift(t * 0.9 + n, n + 94);
    const fy = foot - 4 - 68 * up + 8 * drift(t * 0.28 + n * 7, n + 96) + 2 * drift(t * 1.1 + n, n + 97);
    halo(c, fx, fy, 5.5, colours.fireflyGlow, 0.6 * lit);
    dot(c, fx, fy, 0.95, colours.firefly, lit);
  }
}

// ---- The whole picture ----

// It lies behind the whole panel, so that the roar can rise between the two numbers. `foot` is where the
// fire stands, and `t` the seconds since the number set off.
export function drawCampfire(c, w, h, foot, plan, t) {
  const x = w / 2;
  if (plan.rested) {
    drawResting(c, x, foot, t);
    return;
  }
  const p = plan.now(t), since = t - plan.flame, roar = t - plan.plus;
  const caught = soft(since * 1.6), glow = Math.min(1, p / plan.mark), fed = clamp((p - plan.mark) / (1 - plan.mark)), extra = clamp(p - 1);
  // Just before the average it holds its breath, and then it roars.
  const held = roar < 0 ? soft((roar + holds) / (holds - 0.1)) : 1, on = soft(roar * 5), flash = roar > 0 ? Math.exp(-roar * 2.6) : 0;
  const tense = held * (1 - on);

  if (roar > 0) { // its light falls on the whole panel
    const all = c.createRadialGradient(x, foot - 30, 0, x, foot - 30, w * 0.62);
    const alpha = on * (0.13 + 0.42 * flash) * (0.94 + 0.06 * drift(t * 4, 9));
    all.addColorStop(0, colourOf(blend(amber, yellow, flash), alpha));
    all.addColorStop(0.45, colourOf(amber, alpha * 0.4));
    all.addColorStop(1, colourOf(red, 0));
    c.fillStyle = all;
    c.fillRect(0, 0, w, h);
  }
  const size = 24 + 38 * caught * (1 - 0.5 * tense) + 22 * on;
  halo(c, x, foot - size * 0.55, size, caught ? amber : red, 0.3 * glow * (0.88 + 0.12 * drift(t * 4, 3)));

  for (const late of [0, 0.22]) { // two waves over the ground
    const wave = (roar - late) / 1.5;
    if (wave <= 0 || wave >= 1) continue;
    const far = 1 - Math.exp(-wave * 3.4);
    c.beginPath();
    c.ellipse(x, foot, far * w * (late ? 0.4 : 0.56), far * (late ? 10 : 15), 0, 0, 2 * Math.PI);
    c.strokeStyle = colourOf(blend(yellow, amber, far), 0.8 * (1 - wave));
    c.lineWidth = (late ? 2 : 3) * (1 - wave) + 0.3;
    c.stroke();
  }
  if (caught < 1) smoke(c, x, foot, 74, (0.25 + 0.75 * glow) * (plan.share ? 1 : 0.5) * (1 - caught), t);

  if (held > 0 && roar < 0) for (let n = 0; n < 34; n++) { // it breathes in, and takes sparks from all around with it
    const way = clamp((roar + holds - 0.25 * (chance(n, 21) + 1) / 2) / 0.48);
    if (way <= 0 || way >= 1) continue;
    const turn = chance(n, 22) * Math.PI + way * 2.2, r = (1 - way * way) * (62 + 52 * (chance(n, 23) + 1) / 2);
    dot(c, x + Math.cos(turn) * r, foot - 14 - Math.abs(Math.sin(turn)) * r * 0.62, 0.8 + 0.9 * way, blend(amber, yellow, way), Math.sin(way * Math.PI) * 0.95);
  }

  back(c, x, foot, glow, t);
  const whirl = (isBehind) => { // half of the sparks pass behind the fire
    if (roar <= 0) return;
    const many = 46 + Math.round(40 * extra);
    for (let n = 0; n < many; n++) {
      const life = (t * (0.24 + 0.05 * chance(n, 71)) + n / many) % 1, turn = t * 2.4 + n * 2.4 + life * 5;
      if ((Math.sin(turn) < 0) !== isBehind) continue;
      const r = (14 + 30 * life + 4 * chance(n, 72)) * soft(roar * 1.5);
      dot(c, x + Math.cos(turn) * r, foot - 6 - life * (foot - 10) + Math.sin(turn) * r * 0.2, 1.6 * (1 - life * 0.5), blend(yellow, amber, (chance(n, 73) + 1) / 2), Math.min(1, life * 8) * (1 - life) * (isBehind ? 0.55 : 1));
    }
  };
  whirl(true);
  const pillar = (foot - 8) * 0.84 * CAMPFIRE.height * (0.95 + 0.05 * extra);
  const shot = roar > 0 ? soft(roar * 4.2) * (1 + 0.2 * Math.exp(-roar * 2.2) * Math.abs(Math.sin(roar * 4))) : 0;
  const camp = leap(since, 0.6) * (41 + 8 * fed) * (1 - 0.74 * tense) * (1 - on);
  flames(c, x, foot - 2, camp + shot * pillar, (9 + 4 * fed) * (1 - 0.45 * tense) * (1 - on) + on * (18 + 9 * flash), t);
  front(c, x, foot, glow, t);
  whirl(false);
  burst(c, x, foot - 12, since, 20, 46);
  burst(c, x, foot - 26, roar, 76, 165, 7);
  if (caught && roar < 0) rising(c, x, foot, 4, 44, 10, t);

  // Embers sail around the fire, and more of them through the whole panel after the roar. When the fire
  // holds its breath it pulls them closer, and the roar blows them out again.
  const pulled = 1 - 0.45 * tense;
  const ember = (n, age, wide, from, high, strength) => {
    const life = (age * (0.11 + 0.03 * chance(n, 31)) + (chance(n, 34) + 1) / 2) % 1;
    const ex = x + (chance(n, 32) * w * wide + 16 * drift(t * 0.3 + n, n)) * pulled, ey = from - life * high + 7 * drift(t * 0.35 + n * 3, n + 40);
    dot(c, ex, ey, 1.25 + 0.5 * chance(n, 33), blend(amber, red, life * 0.7), strength * Math.sin(life * Math.PI) * (0.62 + 0.38 * drift(t * 1.8 + n, n + 80)));
  };
  const { embers } = CAMPFIRE;
  if (since > 0) for (let n = 0; n < 24 * embers; n++) ember(n, since, 0.47, foot + 14, 84, 0.85 * soft(since * 0.9 - n * 0.02));
  if (roar > 0) for (let n = 100; n < 100 + (62 + 26 * extra) * embers; n++) {
    const stays = n % 5 ? 1 : clamp(1 - (roar - 3) / 4); // a part of them goes out after a while
    if (stays) ember(n, roar, 0.5 * soft(0.25 + roar), h * 1.03, h * 1.06, 0.8 * stays * soft(roar * 1.3 - 0.1));
  }
}