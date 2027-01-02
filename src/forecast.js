// Decides the weather from the steps, chance and the season of the land.
// No drawing happens here. The same land, day and steps always give the same weather.
import { AURORA, CLOUD_SHADOWS, SEASONS, WEATHER } from './settings.js';
import { advanceTo, dayNumber } from './rules.js';
import { randomAt } from './world.js';
import { seasonName, yearAt } from './seasons.js';

// `kind` is clear, rain, snow or thunder. `strength` goes from 0 (a drizzle, or a
// few flakes) to 1 (a downpour, or a blizzard).
export const CLEAR = { kind: 'clear', strength: 0 };

export function weatherAt(save, today, hour, season = seasonName(yearAt(save, today, hour))) {
  if (!save.entries.length) return CLEAR;
  const day = dayNumber(today);
  const part = Math.floor(hour / WEATHER.hours);
  const luck = (salt) => randomAt(save.seed, day, part, salt);

  const walked = save.entries.find((entry) => entry.date === today)?.growth?.size;
  const energy = walked ?? 0.8; // 1 is a usual day
  const { chance, cold, thunder, rougher } = SEASONS.weather[season];
  if (luck(230) > chance * (0.7 + 0.3 * energy)) return CLEAR;

  // Cold comes for a few days at a time.
  const isCold = randomAt(save.seed, Math.floor(day / WEATHER.coldDays), 0, 232) < cold;
  // Neglect is drab, never exciting: thin rain or snow is all it gets.
  if (!walked && advanceTo(save, today).missed >= WEATHER.drabAfter) return { kind: isCold ? 'snow' : 'rain', strength: luck(231) * 0.3 };

  const strength = Math.min(1, luck(231) * (0.55 + 0.45 * energy) + rougher);
  if (isCold) return { kind: 'snow', strength };
  // The more you walk, the more spectacular it gets.
  if (luck(233) < thunder * energy * energy) return { kind: 'thunder', strength: Math.max(0.4, strength) };
  return { kind: 'rain', strength };
}

// Where the wind blows to on the screen, in degrees: see `windWays` in settings.js.
export function blowsAt(save, today, hour) {
  const day = dayNumber(today);
  const [from, to] = WEATHER.windWays;
  return from + (to - from) * randomAt(save.seed, day, 0, 235)
    + (randomAt(save.seed, day, Math.floor(hour / WEATHER.hours), 236) * 2 - 1) * WEATHER.windShifts;
}

// The shadows of clouds on this day, if it is clear: see `CLOUD_SHADOWS` in settings.js.
export function shadowsOn(save, today) {
  const luck = (salt) => randomAt(save.seed, dayNumber(today), 0, salt);
  const between = ([from, to], share) => from + (to - from) * share;
  const fresh = luck(237) ** 1.8; // a fresh breeze is rarer than a faint one
  return {
    dark: between(CLOUD_SHADOWS.dark, luck(238)),
    size: between(CLOUD_SHADOWS.size, luck(239)),
    speed: between(CLOUD_SHADOWS.speed, fresh),
    breeze: between(CLOUD_SHADOWS.breeze, fresh),
    cover: between(CLOUD_SHADOWS.cover, (luck(240) + luck(241)) / 2),
  };
}

// Whether light rises out of the rift tonight, if the sky is clear. A night belongs to the
// day it began on, so it does not change at midnight.
export function auroraAt(save, today, hour) {
  if (!save.nature?.rift) return false;
  return randomAt(save.seed, dayNumber(today) - (hour < 12 ? 1 : 0), 0, 234) < AURORA.chance;
}
