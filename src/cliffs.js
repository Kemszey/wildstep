// The shape of the rift's walls: layers of rock, each standing a little further in than the
// one above it, which leaves ledges between them. No drawing happens here, and unlike the
// plan in rift.js, this may change freely.
import { LAND, RIFT } from './settings.js';
import { randomAt } from './world.js';

// Where each layer ends (a share of the depth), and how far in it stands (a share of the width).
const LAYERS = [[0.09, 0], [0.2, 0.03], [0.36, 0.08], [0.5, 0.11], [0.74, 0.17], [1, 0.2]];
// Much darker than the mountains, so that it stands out beside them, but never black.
export const GREYS = [0x545a5e, 0x40464b, 0x5f6163, 0x474d53, 0x515254, 0x3a4046];

const between = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));

// We look at the far wall. The near one, which hides behind its own edge, is less deep, so that
// nothing of the rift ever shows below the land in front of it.
// Looking down at 30 degrees, each tile further back hides 0.577 more of the depth.
// Where the rift is turned, we look across it at a slant, and so further down. `most` is how
// much the land in front can hide (see hiddenBy).
export const deepAt = ({ width, longer, most = Infinity }, side) => Math.min(most, side === 1 ? RIFT.deepNear : Math.min(RIFT.deep, RIFT.deepNear + 0.577 * width) * longer) * between(0, 2.6, width) ** 0.8;

// The same rift, but nowhere so deep that it shows below the land that is there now. While only
// a part has been reached it is less deep, and it deepens as the land in front of it grows.
export function hiddenBy(rift, tileAt) {
  const most = rift.stations.map(({ rims, width, longer }) => {
    const [x, z] = rims[-1];
    let far = 0;
    while (far < 24 && tileAt(Math.round(x + (far + 0.5) * Math.SQRT1_2), Math.round(z + (far + 0.5) * Math.SQRT1_2))) far += 0.5;
    return Math.max(0.8, 0.577 * (far - 0.35 * width * longer) + LAND.soilDepth * 0.7);
  });
  // Gently from place to place, so that no steps show in the rock.
  const lowest = most.map((_, n) => Math.min(...most.slice(Math.max(0, n - 2), n + 3)));
  const stations = rift.stations.map((station, n) => {
    const around = lowest.slice(Math.max(0, n - 2), n + 3);
    return { ...station, most: Math.min(lowest[n] + 0.4, around.reduce((sum, value) => sum + value, 0) / around.length) };
  });
  return { ...rift, stations };
}

// From one side of the rift to the other.
export const inwards = (rift, side) => rift.across.map((value) => value * -side);

// The wall below one station: for each layer its upper and its lower corner. `carved` goes
// to 1 where falling water has worn the ledges away.
export function wallAt(rift, n, side, top, carved = 0) {
  const station = rift.stations[n];
  const deep = deepAt(station, side);
  const [ix, iz] = inwards(rift, side);
  const [x, z] = station.rims[side];
  const luck = (salt, wide, k) => randomAt(rift.plan.luck, Math.floor((n + k * 3) / wide), k * 4 + side + 1, salt);
  // The same, but changing gently along the wall.
  const slow = (salt, k) => {
    const at = n / 5 + k * 0.37;
    const [a, b] = [0, 1].map((i) => randomAt(rift.plan.luck, Math.floor(at) + i, k * 4 + side + 1, salt));
    const t = at % 1;
    return a + (b - a) * t * t * (3 - 2 * t);
  };
  const slim = Math.min(1, station.width / 2) * (1 - 0.85 * carved);
  let [before, into] = [0, 0];
  return LAYERS.map(([share, step], k) => {
    // Blocks of different sizes have broken off, so that no layer is straight.
    // Here and there one stands out far, as a broad ledge, or two layers are one high wall.
    const broad = Math.max(0, slow(459, k) - 0.55) * 1.5;
    into = Math.max(into, step * station.width * (1 - 0.7 * carved) + (luck(450, 2, k) * 0.2 + luck(451, 1, k) * 0.12 + broad) * slim * (k ? 1 : 0.3));
    const low = k === LAYERS.length - 1 ? 1 : Math.max(before + 0.03, share + (luck(452, 3, k) - 0.5) * 0.05 + (slow(449, k) - 0.5) * 0.13);
    const place = (part) => [x + ix * into, top - deep * part, z + iz * into];
    const layer = [place(before), place(low)];
    before = low;
    return layer;
  });
}
