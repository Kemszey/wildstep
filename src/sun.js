// Where the sun is over Norrköping, from the date and time.
import { SKY } from './settings.js';

const RAD = Math.PI / 180;

// `height` is in degrees above the horizon (below zero is night).
// `turn` is the direction in radians: 0 is south, and it grows towards west.
export function sunAt(date) {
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
