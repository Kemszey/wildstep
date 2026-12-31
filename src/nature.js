// The character of a land: what it leans towards, and its own colours and favourites.
// The seed picks it once and it is saved, so new choices here never change an old land.
//
// A land from before characters existed has `since`: what grew before that day keeps
// its old look, and what grows from then on follows the character.
// Everywhere, `null` means no character: the way lands were at first.
import { BLOOMS, COLOURS, CROP_NAMES, GROWTH, HOUSES, NATURE, NEW_NAMES, PALETTES, PLACES, PLACES_IN, SETTLING, SUMMER_FLOWERS, WOODS } from './settings.js';
import { describeRiver, planRiver } from './rivers.js';
import { planRift } from './rift.js';
import { planSea } from './sea.js';
import { randomAt } from './world.js';

const pick = (list, amount) => list[Math.floor(amount * list.length)];

// A land has a rift, or the sea, or neither. Both would be in each other's way.
function planLandmarks(seed) {
  const { river, rift } = planRift(seed, planRiver(seed));
  return rift ? { river, rift, sea: null } : { rift, ...planSea(seed, river) };
}

export function natureOf(seed) {
  const luck = (i) => randomAt(seed, i, 0, 400);
  const leans = Object.keys(NATURE.leans);
  const main = pick(leans, luck(0));
  const crops = CROP_NAMES.filter((name) => name !== 'pasture')
    .map((name, i) => [name, luck(20 + i)]).sort((a, b) => a[1] - b[1]).map(([name]) => name);
  return {
    main,
    second: pick(leans.filter((lean) => lean !== main), luck(1)),
    colours: pick(Object.keys(PALETTES), luck(2)),
    woods: pick(Object.keys(WOODS), luck(3)),
    houses: pick(Object.keys(HOUSES), luck(4)),
    bloom: pick(Object.keys(BLOOMS), luck(5)),
    summer: pick(Object.keys(SUMMER_FLOWERS), luck(6)),
    crops: ['pasture', ...crops.slice(0, 3)],
    places: pick(PLACES_IN[main], luck(60)),
    ...planLandmarks(seed), // `river`, and `rift` or `sea` in some lands
  };
}

// How people settle here. Lands from before this was saved get it from their seed, from now on.
export const placesIn = (seed, nature) => PLACES[nature?.places ?? pick(PLACES_IN[nature?.main ?? 'farmland'], randomAt(seed, 60, 0, 400))];
// How large the settlement with this number (from 1) becomes, compared with the others.
export function shareOf(seed, nature, id) {
  const { shares } = placesIn(seed, nature);
  const swapped = id < 3 && randomAt(seed, 0, 0, 260) < SETTLING.elsewhere ? 3 - id : id;
  return shares[Math.min(swapped, shares.length) - 1] * (1 + (randomAt(seed, id, 0, 261) - 0.5) * 2 * SETTLING.uneven);
}

// The character that something grown on this day follows, or null.
export const natureOn = (nature, date) => (nature && (!nature.since || date >= nature.since) ? nature : null);

// How likely each kind of growth is.
export function chancesIn(nature) {
  if (!nature) return GROWTH.chances;
  const chances = { ...NATURE.chances };
  for (const [lean, share] of [[nature.main, 1], [nature.second, NATURE.secondShare]]) {
    for (const [kind, more] of Object.entries(NATURE.leans[lean].more)) chances[kind] += more * share;
  }
  if (nature.places) chances.settlement *= PLACES[nature.places].more;
  return chances;
}

// The values in GROWTH, with those that this kind of land changes.
export const growthIn = (nature) => (nature ? { ...GROWTH, ...NATURE.leans[nature.main].growth } : GROWTH);

// Where a kind of growth gathers, so that a land gets a wooded side, a mountain side
// and a side with lakes. Some of it still strays, which looks more natural.
// `steady` leaves out the strays.
export function regionFor(seed, nature, kind, day, landSize, steady = false) {
  const third = NATURE.regions[kind];
  if (!nature || third === undefined || (!steady && randomAt(seed, day, 0, 250) < NATURE.strays)) return [0, 0];
  const angle = (randomAt(seed, 0, 0, 251) + third / 3 + (randomAt(seed, third, 0, 252) - 0.5) * 0.12) * Math.PI * 2;
  const reach = Math.sqrt(landSize / Math.PI) * NATURE.regionReach;
  return [Math.cos(angle) * reach, Math.sin(angle) * reach];
}

export function mixHex(a, b, share) {
  const part = (shift) => {
    const [from, to] = [(a >> shift) & 255, (b >> shift) & 255];
    return Math.round(from + (to - from) * share) << shift;
  };
  return part(16) | part(8) | part(0);
}

// Every colour of the ground, as lists to choose from.
function groundColours({ grass, soil, rock, water }, bloom) {
  const all = (list, other, share) => list.map((hex) => mixHex(hex, other, share));
  return {
    grass, soil, rock, water,
    forest: all(grass, 0x2f5a2a, 0.3),
    oldwood: all(grass, 0x24421f, 0.55),
    yard: all(grass, 0xb09a60, 0.35),
    slope: all(grass, rock[0], 0.1),
    marsh: all(grass, 0x4d5a34, 0.55),
    meadow: all(grass, bloom, 0.2),
    turf: all(grass, 0x2f4a20, 0.35),
    sand: COLOURS.beach,
    tuft: [mixHex(grass[0], 0x2f6a2a, 0.35), mixHex(grass[1], 0x2f6a2a, 0.2), mixHex(grass[3], 0xffffff, 0.12)],
    paving: all(COLOURS.paving, rock[0], 0.35),
  };
}

const plain = {
  ...groundColours(COLOURS, 0xffffff),
  forest: COLOURS.forest, yard: COLOURS.yard, slope: COLOURS.slope, turf: [COLOURS.turf], tuft: COLOURS.tuft, paving: COLOURS.paving,
};
export const paletteOf = (nature) => (nature ? groundColours(PALETTES[nature.colours], BLOOMS[nature.bloom].colour) : plain);

// How people build here. Every two neighbouring wall colours also give one in between,
// so that few houses are alike.
export function styleOf(nature) {
  const { cottage, plaster, roofs } = HOUSES[nature.houses];
  const more = (list) => list.flatMap((hex, i) => [hex, mixHex(hex, list[(i + 1) % list.length], 0.5)]);
  return { cottage: more(cottage), plaster: more(plaster), roofs };
}

// In words, for the test panel.
const called = (name) => NEW_NAMES[name] ?? name;
export const describe = (nature) => (nature
  ? `${NATURE.leans[nature.main].name}, some ${NATURE.leans[nature.second].name.toLowerCase()}\n  colours ${nature.colours}, trees ${nature.woods}, houses ${nature.houses}\n  meadows of ${called(nature.bloom)}, summers of ${nature.summer}\n  fields: ${nature.crops.map(called).join(', ')}\n  people: ${nature.places ? PLACES[nature.places].name : 'as the seed says'}\n  river: ${describeRiver(nature.river)}\n  rift: ${nature.rift ? nature.river.main.ends === undefined ? 'yes' : 'yes, and the river falls in' : 'none'}\n  sea: ${nature.sea ? `${nature.sea.coast}${nature.river.main.ends === undefined ? '' : ', and the river runs into it'}` : 'none'}`
  : 'none');
