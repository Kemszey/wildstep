// Which season it is. Seasons go round by themselves, two weeks each, whatever the
// real calendar says. The seed decides which one a land begins with.
//
// A "year" here is a number: 0 to 1 is spring, then summer, autumn and winter up to 4,
// and 4 to 5 is the next spring. Nothing about seasons is saved.
import { SEASONS } from './settings.js';
import { dayNumber } from './rules.js';
import { randomAt } from './world.js';

export const NAMES = ['spring', 'summer', 'autumn', 'winter'];

export function yearAt(save, today, hour = 12) {
  const begin = Math.floor(randomAt(save.seed, 0, 0, 300) * 4);
  const first = save.entries[0]?.date;
  const days = first ? dayNumber(today) - dayNumber(first) + hour / 24 : 0;
  // The very first season has already arrived; there is nothing for it to follow.
  return begin + Math.max(SEASONS.arrival + 0.1, days / SEASONS.days);
}

export const seasonName = (year) => NAMES[Math.floor(year) % 4];

// How much of each season there is over the whole land, as four shares of 1. Single
// trees and patches of grass change one by one: see seasonsAt in materials.js.
export function sharesOf(year) {
  const shares = [0, 0, 0, 0];
  const now = Math.floor(year) % 4;
  const arrived = Math.min(1, (year % 1) / (SEASONS.arrival + 0.1));
  shares[now] += arrived;
  shares[(now + 3) % 4] += 1 - arrived;
  return shares;
}
