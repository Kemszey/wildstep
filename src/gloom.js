// How neglected the water looks. Every tile belongs to one day's growth, and after an absence some of those
// are repaired while others next to them are not. On land that gives patches, but water flows: it changes
// slowly from place to place, never in steps. 0 is healthy, 1 dim, 2 weeds and 3 ruins, with everything between.
import { STAGE_LOOK } from './settings.js';

const LOOKS = Object.values(STAGE_LOOK);
const LEVELS = Object.fromEntries(Object.keys(STAGE_LOOK).map((stage, i) => [stage, i]));
const REACH = 3.5; // tiles

// Gives a function for any place on the land. Scars are for the land only: the sea and the rivers run
// clear again when the repair days are over. A small lake can stay dry.
export function gloomOf(tiles) {
  const levels = new Map();
  let [least, most] = [3, 0];
  for (const { x, z, kind, stage, scar } of tiles.values()) {
    if (kind !== 'sea' && kind !== 'river' && kind !== 'water') continue;
    const level = scar && kind !== 'water' ? 0 : LEVELS[stage];
    levels.set(`${x},${z}`, level);
    least = Math.min(least, level);
    most = Math.max(most, level);
  }
  if (!levels.size) return () => 0;
  if (least === most) return () => most;

  const known = new Map();
  const near = Math.floor(REACH);
  const around = (x, z) => {
    const key = `${x},${z}`;
    if (!known.has(key)) {
      let [sum, weights] = [0, 0];
      for (let dx = -near; dx <= near; dx++) {
        for (let dz = -near; dz <= near; dz++) {
          const level = levels.get(`${x + dx},${z + dz}`);
          const weight = Math.max(0, 1 - (dx * dx + dz * dz) / REACH ** 2) ** 2;
          if (level !== undefined) { sum += level * weight; weights += weight; }
        }
      }
      known.set(key, weights ? sum / weights : 0);
    }
    return known.get(key);
  };
  return (px, pz) => {
    const [x, z] = [Math.floor(px), Math.floor(pz)];
    const [u, v] = [px - x, pz - z];
    return (around(x, z) * (1 - u) + around(x + 1, z) * u) * (1 - v) + (around(x, z + 1) * (1 - u) + around(x + 1, z + 1) * u) * v;
  };
}

// How drab water of this level is, and how much it moves. `salt` goes from 0 to 1 towards the sea, which
// turns grey in ruins but keeps rolling, and is never as brown as dead water on land.
export function lookOfWater(level, salt) {
  const i = Math.min(LOOKS.length - 2, Math.floor(level));
  const [drab, move] = ['drab', 'move'].map((name) => LOOKS[i][name] + (LOOKS[i + 1][name] - LOOKS[i][name]) * (level - i));
  return [drab * (1 - 0.4 * salt), Math.max(0.55 * salt, move)];
}