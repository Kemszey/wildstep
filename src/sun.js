// Where the sun is, from the date and time: the daylight of Norrköping, on the clock of the device.
// So a sunrise at 6:45 there is at 6:45 everywhere, also for someone who lives in Canada.
import { SKY } from './settings.js';

const RAD = Math.PI / 180;

const MINUTE = 60000;

// How many minutes the clocks of a place are behind UTC, counted as getTimezoneOffset does.
export function offsetIn(timeZone) {
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  return (date) => {
    const parts = clock.formatToParts(date);
    const [year, month, day, hour, minute] = ['year', 'month', 'day', 'hour', 'minute'].map((type) => Number(parts.find((part) => part.type === type).value));
    return Math.round((Math.floor(date.getTime() / MINUTE) * MINUTE - Date.UTC(year, month - 1, day, hour, minute)) / MINUTE);
  };
}

// The moment at which the clocks in Norrköping show what the device's clock shows now. Not every place
// has summer time (British Columbia does not change its clocks), so only the clocks themselves count.
const inSweden = offsetIn('Europe/Stockholm');
function sameTimeInSweden(date, offsetOf) {
  const shown = date.getTime() - offsetOf(date) * MINUTE;
  return new Date(shown + inSweden(new Date(shown - 60 * MINUTE)) * MINUTE);
}
// `offsetOf` tells how far the device's clock is from UTC. `height` is in degrees above the horizon (below zero is night).
// `turn` is the direction in radians: 0 is south, and it grows towards west.
export function sunAt(here, offsetOf = (day) => day.getTimezoneOffset()) {
  const date = sameTimeInSweden(here, offsetOf);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - yearStart) / 86400000;
  const tilt = 23.44 * RAD * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + SKY.longitude / 15;
  const hourAngle = (hours - 12) * 15 * RAD;
  const lat = SKY.latitude * RAD;

  const up = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hourAngle);
  const west = Math.cos(tilt) * Math.sin(hourAngle);
  const south = Math.sin(lat) * Math.cos(tilt) * Math.cos(hourAngle) - Math.cos(lat) * Math.sin(tilt);
  return { height: Math.asin(up) / RAD, turn: Math.atan2(west, south) };
}

// 0 is full night, 1 is full day, with a soft change around sunrise and sunset.
export function daylight(sunHeight) {
  const t = Math.min(1, Math.max(0, (sunHeight + 6) / 12));
  return t * t * (3 - 2 * t);
}
