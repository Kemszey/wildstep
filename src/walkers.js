// Pretend people for the test panel. The same land and day always give the same steps.
import { dayNumber, enterSteps } from './rules.js';
import { randomAt } from './world.js';

const between = (low, high, luck) => Math.round(low + (high - low) * luck);

// Each `steps` gets the day's number and a way to draw luck from 0 to 1,
// and gives the steps for that day, or null for a day without an entry.
export const WALKERS = {
  steady: {
    name: 'Steady',
    about: 'About 7,500 steps, nearly every day',
    steps: (day, luck) => (luck(day, 1) < 0.03 ? null : between(6000, 9000, luck(day, 2))),
  },
  patchy: {
    name: 'Patchy',
    about: 'Good weeks, missed days and long breaks',
    steps(day, luck) {
      // One break of 10 to 38 days in every 100 days, so some lands lie in ruins for a while.
      const block = Math.floor(day / 100);
      const start = 15 + luck(block, 3) * 45;
      const length = 10 + luck(block, 4) * 28;
      const place = day - block * 100;
      if (place >= start && place < start + length) return null;
      return luck(day, 1) < 0.3 ? null : between(2500, 11000, luck(day, 2));
    },
  },
  active: {
    name: 'Very active',
    about: '14,000 to 24,000 steps, every day',
    steps: (day, luck) => between(14000, 24000, luck(day, 2)),
  },
  gentle: {
    name: 'Gentle',
    about: '1,000 to 2,600 steps, about 5 days a week',
    steps: (day, luck) => (luck(day, 1) < 0.28 ? null : between(1000, 2600, luck(day, 2))),
  },
};

// The save after a walker has lived this day, with or without walking.
export function liveOneDay(save, day, walker) {
  const steps = WALKERS[walker].steps(dayNumber(day), (n, salt) => randomAt(save.seed, n, 0, 300 + salt));
  return steps === null ? save : enterSteps(save, day, steps);
}
