// When people are at home: how many windows are lit, and how many fires burn.
// The graphics chip then decides which ones, and lets them change now and then.
import { HOMES } from './settings.js';

// Reads a list of [hour, value] and blends between the two nearest hours.
function atHour(list, hour) {
  const next = list.findIndex(([at]) => at > hour);
  const [[from, a], [to, b]] = [list[next - 1], list[next]];
  return a + ((b - a) * (hour - from)) / (to - from);
}

// `cold` goes from 0 in summer to 1 in winter.
export function homeLife(date, cold = 0.5) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const { summerFires, winterFires } = HOMES;
  return {
    windows: atHour(HOMES.windows, hour),
    fires: atHour(HOMES.fires, hour) * (summerFires + (winterFires - summerFires) * cold),
  };
}