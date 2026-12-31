// Where fallen leaves lie in autumn: under and around the trees that lose them, never out in the open.
import * as THREE from 'three';
import { SEASONS } from './settings.js';
import { modelShape, SEASONAL } from './models.js';

const { mapParts: PARTS, blown } = SEASONS.leaves;

const isLarch = (model) => model === 'larch';

// How far the leaves of a model reach from its middle, or 0 if it has none.
const crowns = new Map();
export function crownOf(model) {
  if (!crowns.has(model)) {
    const { position, paint } = modelShape(model).attributes;
    let wide = 0;
    for (let i = 0; i < position.count; i++) if (paint?.getX(i) === SEASONAL.LEAF || paint?.getX(i) >= SEASONAL.LARCH) wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)));
    crowns.set(model, wide);
  }
  return crowns.get(model);
}

// A small picture of the land from above, for the ground in materials.js: 255 is full of leaves, 0 has
// none. It has two layers: leaves, and the golden needles of larches.
export function drawLeaves({ props, radius }) {
  const middle = Math.ceil(radius + 2) * PARTS;
  const size = middle * 2;
  const data = new Uint8Array(size * size * 2);
  for (const { model, x, z, scale, floats, live } of props) {
    if (floats || live || !crownOf(model)) continue;
    const crown = crownOf(model) * scale;
    const reach = crown + blown;
    const [from, to] = [x, z].map((at) => at * PARTS + middle).reduce(([low, high], at) => [[...low, Math.max(0, Math.floor(at - reach * PARTS))], [...high, Math.min(size - 1, Math.ceil(at + reach * PARTS))]], [[], []]);
    for (let j = from[1]; j <= to[1]; j++) {
      for (let i = from[0]; i <= to[0]; i++) {
        const away = Math.hypot((i + 0.5 - middle) / PARTS - x, (j + 0.5 - middle) / PARTS - z);
        const share = Math.min(1, Math.max(0, (reach - away) / (reach - crown * 0.5)));
        const spot = (j * size + i) * 2 + Number(isLarch(model));
        data[spot] = 255 - (255 - data[spot]) * (1 - share * share * (3 - 2 * share)); // trees close together add up
      }
    }
  }
  const picture = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}
