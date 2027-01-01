// The graph of Mood: a line that draws itself through the last days, above their icons. A small light draws
// it and stays on the newest day. When a day is chosen the light glides there along the line, and a fine
// thread hangs down to the icon of that day. Tune it with MOOD_LINE in settings.js.
import { MOOD_LINE } from './settings.js';
import { clamp, colourOf, dot, isCalm, setUpCanvas, soft } from './canvas.js';

// How high the line is on each day, from 0 to 1, where 1 is the best of these days. A rested day keeps the
// height of the day before, because nothing is lost. A neglected day lies on the floor.
export function levelsOf(days) {
  const most = Math.max(1, ...days.map(({ steps }) => steps));
  let level = 0;
  return days.map(({ look, steps }) => {
    if (look !== 'rest') level = steps / most;
    return level;
  });
}

// `choose` takes the place of a day in the row, or null. Places may lie between two days.
export function setUpMoodLine(canvas) {
  let [days, levels, first, last, draws] = [[], [], 0, 0, true];
  let [chosen, shown, light, focus, before] = [null, 0, 0, 0, 0]; // focus: 0 when no day is chosen, 1 when one is
  const { side, top, foot, takes, least, glide, line, point, colours } = MOOD_LINE;

  const { play, redraw } = setUpCanvas(canvas, (c, w, h, seconds) => {
    const calm = isCalm.matches;
    const isDrawn = calm || !draws;
    const passed = seconds - before;
    before = seconds;
    const xAt = (place) => side + (place + 0.5) / days.length * (w - 2 * side);
    const yOf = (level) => h - foot - level * (h - foot - top);
    const yAt = (place) => {
      const at = clamp(place, first, last), i = Math.min(Math.floor(at), last - 1);
      return yOf(i < first ? levels[last] : levels[i] + (levels[i + 1] - levels[i]) * soft(at - i));
    };

    const time = takes * Math.max(least, (last - first + 1) / days.length); // a short line takes less time
    const head = isDrawn ? last : first + (last - first) * soft(seconds / time);
    const goal = chosen === null ? head : clamp(chosen, first, head);
    light = calm || (chosen === null && !isDrawn && seconds < time && focus < 0.01) ? goal : light + (goal - light) * (1 - Math.exp(-passed * glide));
    focus = calm ? Number(chosen !== null) : focus + ((chosen === null ? 0 : 1) - focus) * (1 - Math.exp(-passed * 9));

    // Every day has its own colour, and they flow into each other.
    const flow = (alpha) => {
      const colour = c.createLinearGradient(xAt(-0.5), 0, xAt(last + 0.5), 0);
      days.forEach(({ look }, i) => colour.addColorStop((i + 0.5) / days.length, colourOf(colours[look], alpha)));
      return colour;
    };
    for (let i = 0; i < first; i++) dot(c, xAt(i), yOf(0), 2, colourOf(colours.none));

    const trace = () => {
      for (let place = first; place < head; place += 0.05) c.lineTo(xAt(place), yAt(place));
      c.lineTo(xAt(head), yAt(head));
    };
    c.beginPath();
    c.moveTo(xAt(first), h);
    trace();
    c.lineTo(xAt(head), h);
    c.fillStyle = flow(0.35);
    c.fill();
    c.globalCompositeOperation = 'destination-out'; // the colour below the line fades towards the floor
    const fade = c.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgb(0 0 0 / 0)');
    fade.addColorStop(1, 'rgb(0 0 0 / 1)');
    c.fillStyle = fade;
    c.fill();
    c.globalCompositeOperation = 'source-over';
    c.beginPath();
    trace();
    c.strokeStyle = flow(1);
    c.lineWidth = line;
    c.stroke();

    // The points pop up as the light goes past.
    for (let i = first; i <= last; i++) {
      const since = head - i + (head >= last ? 1 : 0);
      const pop = 2 * Math.max(0, 1 - Math.abs(since - 0.6) * 2) * (head < last ? 1 : 0);
      if (since > 0) dot(c, xAt(i), yAt(i), point * soft(since) + pop + (i === shown ? 1.5 * focus : 0), colourOf(colours[days[i].look]));
    }

    if (focus > 0.01) {
      const from = (shown < first ? yOf(0) : yAt(shown)) + 10;
      const thread = c.createLinearGradient(0, from, 0, h);
      thread.addColorStop(0, colourOf(colours.light, 0.75 * focus));
      thread.addColorStop(1, colourOf(colours.light, 0.25 * focus));
      c.beginPath();
      c.moveTo(xAt(shown), Math.min(h, from));
      c.lineTo(xAt(shown), Math.min(h, from) + Math.max(0, h - from) * soft(focus));
      c.strokeStyle = thread;
      c.lineWidth = 1.2;
      c.stroke();
    }

    const beat = seconds > time ? 0.5 + 0.5 * Math.cos((seconds - time) * 2) : 1;
    const [x, y] = [xAt(light), yAt(light)];
    const glow = c.createRadialGradient(x, y, 0, x, y, 16);
    glow.addColorStop(0, colourOf(colours.light, 0.25 + 0.25 * beat));
    glow.addColorStop(1, colourOf(colours.light, 0));
    c.fillStyle = glow;
    c.fillRect(x - 16, y - 16, 32, 32);
    dot(c, x, y, 4.5, colourOf(colours.light));
  });

  return {
    // `isNew`: the line draws itself. Otherwise it is simply there.
    show(timeline, isNew = true) {
      [days, draws] = [timeline, isNew];
      levels = levelsOf(days);
      [first, last] = [days.findIndex(({ look }) => look !== 'none'), days.length - 1];
      [chosen, light, focus, before] = [null, isNew ? first : last, 0, 0];
      play();
    },
    choose(place) {
      chosen = place;
      if (place !== null) shown = place; // the thread also fades out where it was
      redraw();
    },
  };
}
