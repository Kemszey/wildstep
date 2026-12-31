// Decides what a settlement looks like as it grows. No drawing happens here.
// A save only holds where the buildings are. What they look like follows from the
// size of the place, so a cottage can become a town house without changing the save.
import { COLOURS, GROWTH } from './settings.js';
import { randomAt, tileKey } from './world.js';

export const HAMLET = 0;
export const VILLAGE = 1;
export const TOWN = 2;
export const CITY = 3;

const distance = (x, z, [cx, cz]) => Math.hypot(x - cx, z - cz);

// Settlements that have grown into each other count as one place.
export function findTowns(land) {
  const villages = new Map(); // id -> the settlement and its tiles
  const at = new Map();       // tile -> settlement id
  for (const { kind, village, spots } of land) {
    if (kind !== 'settlement') continue;
    if (!villages.has(village.id)) villages.set(village.id, { id: village.id, middle: village.middle, spots: [], buildings: 0, camp: true });
    const place = villages.get(village.id);
    place.spots.push(...spots);
    place.buildings += spots.length - (village.campfire ? 1 : 0);
    if (!village.campfire) place.camp = false; // somebody has built a house
    for (const spot of spots) at.set(tileKey(...spot), village.id);
  }

  const towns = [];
  const seen = new Set();
  for (const first of villages.values()) {
    if (seen.has(first.id)) continue;
    seen.add(first.id);
    const members = [first];
    for (const { spots } of members) {
      for (const [x, z] of spots) {
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            const id = at.get(tileKey(x + dx, z + dz));
            if (id === undefined || seen.has(id)) continue;
            seen.add(id);
            members.push(villages.get(id));
          }
        }
      }
    }
    members.sort((a, b) => a.id - b.id);
    towns.push({
      members,
      middle: members[0].middle, // the oldest part is the centre
      spots: members.flatMap((m) => m.spots),
      camp: members.every((m) => m.camp), // only tents so far
      buildings: members.reduce((sum, m) => sum + m.buildings, 0),
    });
  }

  // The largest places come first. Only the first few may be cities.
  towns.sort((a, b) => b.buildings - a.buildings || a.members[0].id - b.members[0].id);
  towns.forEach((town, rank) => {
    const level = GROWTH.townSizes.filter((size) => town.buildings >= size).length;
    town.level = rank < GROWTH.citiesMost ? level : Math.min(level, TOWN);
    // How far its centre reaches: more in a large place than in one that has just become a town.
    const usual = [1, 1, 60, 120][town.level];
    town.core = town.level < TOWN ? 1 : Math.min(1.6, Math.max(0.75, Math.sqrt(town.buildings / usual)));
  });
  return towns;
}

const pick = (list, amount) => list[Math.floor(amount * list.length)];

// The shapes there are of each kind, drawn in buildings.js. Letters that are
// repeated are more common.
export const SHAPES = {
  tent: ['tent', 'tent', 'tent-ridge', 'tent-round'],
  house: [...'aabbcdefg'].map((letter) => `house-${letter}`),
  tall: [...'aabcdefg'].map((letter) => `tall-${letter}`),
  row: [...'abcdefg'].map((letter) => `row-${letter}`),
  shop: [...'abcd'].map((letter) => `shop-${letter}`),
  block: [...'abcdefg'].map((letter) => `block-${letter}`),
};
const WALLS = {
  tent: COLOURS.tent, house: COLOURS.cottage, tall: COLOURS.cottage, row: COLOURS.plaster, shop: COLOURS.plaster,
  block: COLOURS.plaster, hall: COLOURS.plaster, clocktower: COLOURS.brick, windmill: COLOURS.mill,
};

// One building: its model, the colour of its walls, and its own proportions.
// `number` is its place in the order its own settlement was built, so special
// buildings stay where they are. `style` is one of HOUSES in settings.js.
export function chooseBuilding(seed, { level, middle, core = 1 }, { x, z, number, main, large, tent, style }) {
  const luck = (salt) => randomAt(seed, x, z, salt);
  const away = distance(x, z, middle);
  const made = (kind) => {
    // Town houses stand wall to wall, so they vary in height but hardly in width.
    const cottage = kind === 'house' || kind === 'tall';
    const wide = cottage ? 0.92 + luck(97) * 0.16 : 0.96 + luck(97) * 0.06;
    const high = SHAPES[kind] ? 0.92 + luck(98) * 0.2 : 1;
    return {
      model: SHAPES[kind] ? pick(SHAPES[kind], luck(95)) : kind,
      colour: pick(style?.[{ house: 'cottage', tall: 'cottage', row: 'plaster', shop: 'plaster', block: 'plaster', hall: 'plaster' }[kind]] ?? WALLS[kind], luck(90)),
      stretch: SHAPES[kind] ? [wide, high, cottage ? 0.94 + luck(99) * 0.14 : wide] : [1, 1, 1],
    };
  };
  if (tent) return made('tent');
  if (main && level === CITY && number === 3) return made('clocktower');
  if (main && level >= TOWN && number === 2) return made('hall');
  // Windmills stand at the edge, where there is wind.
  if (level >= VILLAGE && number % 12 === 6 && number < 40 && away >= [0, 2.5, 5, 7.5][level] * core) return made('windmill');

  const row = luck(94) < 0.4 ? 'shop' : 'row';
  const edge = away / core + (luck(96) - 0.5) * 2.4; // old and new, high and low, mix where they meet
  if (level === CITY && edge < 3.9) return made('block');
  if (level === CITY && edge < 7) return made(row);
  if (level === TOWN && edge < 3.5) return made(row);
  return made(large || luck(93) < level * 0.2 ? 'tall' : 'house');
}

// How far from the centre the streets are paved.
export const pavedWithin = ({ level, core }) => [0, 0, 5, 9][level] * core;

// What is left of a building. `luck` picks one of two shapes.
export function ruinOf(model, luck) {
  const kind = model.split('-')[0];
  if (kind === 'tent') return 'tent-fallen';
  const name = kind === 'shop' ? 'row' : kind;
  return SHAPES[kind] && luck < 0.5 ? `${name}-b-ruin` : `${name}-ruin`;
}