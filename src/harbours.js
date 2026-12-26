// Where people live by the sea: the bay for each harbour, and the place of the lighthouse.
// No drawing happens here. What a harbour looks like follows from its town: see landscape.js.
//
// The seed plans these places at the start and they are saved with the coast, because the cliffs
// open there. Lands by the sea from before harbours look for them in the same way.
import { GROWTH, LIGHTHOUSE, SEA } from './settings.js';
import { findTowns } from './towns.js';
import { walkShore } from './sea.js';
import { coastOf } from './coast.js';
import { takenTiles } from './country.js';
import { tileKey } from './world.js';

const round = (value) => Math.round(value * 100) / 100;
const known = new WeakMap(); // plans that have been read before

// The answer is { bays: [[x, z, the way out to sea]], light: [x, z] or null }. The light has
// an island planned for it if there is a good one, or a place on the beach, which is kept free from the
// start. On cliffs it finds a place once the land is there.
export function placesBy(sea, river) {
  if (!sea.exists) return { bays: [], light: null };
  const { plan } = sea;
  if (!known.has(plan)) known.set(plan, plan.bays ? { bays: plan.bays, light: plan.light } : findPlaces(sea, river));
  return known.get(plan);
}

export function findPlaces(sea, river) {
  const { plan, inside } = sea;
  const { apart, from } = SEA.harbour;
  const shore = walkShore(sea, 0, 44, 0.5);
  const spots = shore.map(({ x, z, out: [ox, oz] }, n) => {
    const away = Math.hypot(x, z);
    const wet = river.wetAt(x, z);
    const facing = (ox + oz) * Math.SQRT1_2;
    if (away < from || wet > -2.6 || facing < -0.1) return null;
    // Deep water in front for the pier, and beyond it room to sail.
    for (let k = 1; k <= 7; k++) if (inside(x + ox * k, z + oz * k) < (k < 4 ? k * 0.6 : 1.7)) return null;
    // The shore must be fairly straight, or better still, bend around the harbour.
    let [bent, sheltered] = [0, 0];
    for (const side of [-3.4, -1.7, 1.7, 3.4]) {
      const deep = inside(x - oz * side, z + ox * side);
      bent += Math.abs(deep);
      sheltered -= deep;
    }
    if (!shore[n - 8] || !shore[n + 8] || bent > 3.4) return null;
    return { x, z, out: [ox, oz], score: away + bent * 1.2 - Math.min(2, sheltered) * 0.8 - facing * 2.5 };
  }).filter(Boolean).sort((a, b) => a.score - b.score);

  const bays = [];
  // A cliff opens for one harbour only.
  const most = plan.inlet || plan.coast === 'cliffs' ? 1 : SEA.harbour.most;
  for (const { x, z, out: [ox, oz] } of spots) {
    if (bays.length >= most) break;
    if (bays.every(([bx, bz]) => Math.hypot(bx - x, bz - z) >= apart)) bays.push([round(x), round(z), round(Math.atan2(oz, ox))]);
  }
  return { bays, light: bays.length ? findIsle(sea, bays) ?? findPoint(sea, river, shore, bays) : null };
}

// The nearest large island, for the lighthouse, or null.
function findIsle({ plan }, bays) {
  const [x, z] = bays[0];
  const away = ([ix, iz]) => Math.hypot(ix - x, iz - z);
  const [isle] = (plan.islets ?? []).filter((islet) => islet[2] > 1.7 && away(islet) < 19 && bays.every(([bx, bz]) => Math.hypot(islet[0] - bx, islet[1] - bz) >= LIGHTHOUSE.fromHarbour))
    .sort((a, b) => away(a) - away(b));
  return isle ? [round(isle[0]), round(isle[1])] : null;
}

// On a low coast: where the beach reaches out, between the harbours.
function findPoint({ plan }, river, shore, bays) {
  if (SEA.cliffHeight[plan.coast]) return null;
  const toBay = (x, z) => bays.reduce((least, [bx, bz]) => Math.min(least, Math.hypot(bx - x, bz - z)), Infinity);
  let [best, most] = [null, -Infinity];
  shore.forEach(({ x: sx, z: sz, out: [ox, oz] }, n) => {
    const [before, after] = [shore[n - 9], shore[n + 9]];
    if (!before || !after) return;
    const [x, z] = [sx - ox * 1.1, sz - oz * 1.1];
    if (Math.hypot(x, z) < 9 || river.wetAt(x, z) > -2.6 || toBay(x, z) < LIGHTHOUSE.fromHarbour + 1) return;
    const reach = (sx - (before.x + after.x) / 2) * ox + (sz - (before.z + after.z) / 2) * oz;
    const score = reach * 2.5 + (ox + oz) * 1.2 + Math.min(9, toBay(x, z)) * 0.3 - Math.hypot(x, z) * 0.35;
    if (score > most) [best, most] = [[round(x), round(z)], score];
  });
  return best;
}

// Without such a place: high and level ground at the shore, where the coast reaches out, away from houses,
// harbours, woods and everything else that has grown. null if the land has no such place yet.
function findHeadland(land, ground, course, bays, spots) {
  const { sea, wetAt } = course;
  const coast = coastOf(sea, course.riverPlan);
  const rise = (x, z) => (coast.exists ? coast.heightAt(x, z) : 0);
  const houses = [...spots, ...land.filter(({ kind }) => kind === 'settlement' || kind === 'farm').flatMap((thing) => thing.spots)];
  const woods = land.filter(({ kind }) => ['oldwood', 'trees', 'mountain'].includes(kind)).flatMap((thing) => thing.spots);
  const giants = land.filter(({ kind }) => kind === 'oldwood').flatMap((thing) => thing.spots);
  const taken = takenTiles(land);
  for (const spot of spots) taken.add(tileKey(...spot));
  const nearest = (list, x, z) => list.reduce((least, [ox, oz]) => Math.min(least, Math.hypot(ox - x, oz - z)), Infinity);
  const shore = walkShore(sea, 0, 44, 0.5);
  let [best, most] = [null, -Infinity];
  shore.forEach(({ x: sx, z: sz, out: [ox, oz] }, n) => {
    const [before, after] = [shore[n - 9], shore[n + 9]];
    if (!before || !after) return;
    const back = rise(sx - ox * 1.8, sz - oz * 1.8) > 0.5 ? 1.8 : 1.1; // further from the edge of a cliff
    const [x, z] = [sx - ox * back, sz - oz * back];
    if (Math.hypot(x, z) < 8 || wetAt(x, z) > -2.6 || nearest(bays, x, z) < LIGHTHOUSE.fromHarbour) return;
    // All the ground around it is there already, and nothing has grown on it.
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const tile = [Math.round(x) + dx, Math.round(z) + dz];
      if (Math.hypot(tile[0] - x, tile[1] - z) < 1.2 && (!ground.has(tileKey(...tile)) || taken.has(tileKey(...tile)))) return;
    }
    const high = rise(x, z);
    for (let i = 0; i < 8; i++) if (Math.abs(rise(x + Math.cos(i * Math.PI / 4) * 0.7, z + Math.sin(i * Math.PI / 4) * 0.7) - high) > 0.3) return;
    if (nearest(houses, x, z) < LIGHTHOUSE.calm || nearest(woods, x, z) < LIGHTHOUSE.fromForest || nearest(giants, x, z) < LIGHTHOUSE.fromGiants) return;
    const reach = (sx - (before.x + after.x) / 2) * ox + (sz - (before.z + after.z) / 2) * oz;
    const score = high * 1.6 + Math.min(4, nearest(woods, x, z)) * 0.5 + reach * 2.5 + (ox + oz) * 1.2 - Math.abs(nearest(bays, x, z) - 10) * 0.15;
    if (score > most) [best, most] = [[round(x), round(z)], score];
  });
  return best;
}

// Tiles near the lighthouse, or near the place planned for it, for things that have to stay away.
export function nearLight(land, far, course) {
  if (!course.sea.exists) return () => false;
  const light = land.find(({ lighthouse }) => lighthouse)?.lighthouse ?? placesBy(course.sea, course).light;
  return light ? (x, z) => Math.hypot(x - light[0], z - light[1]) < far : () => false;
}

// The first tile of land behind a bay, where a road ends.
export function landingOf([x, z, way], course) {
  for (let back = 0.6; back < 7; back += 0.3) {
    const tile = [x - Math.cos(way) * back, z - Math.sin(way) * back].map(Math.round);
    if (!course.has(tileKey(...tile))) return tile;
  }
  return null;
}
export const landings = (land) => land.flatMap(({ harbour }) => (harbour ? [harbour.landing] : []));

// The harbour or the lighthouse that comes with a settlement's growth, or neither. They are saved
// with it, and so they never move.
export function planHarbour(land, ground, course, spots) {
  const { sea } = course;
  const { bays, light } = placesBy(sea, course);
  if (!bays.length) return {};
  const towns = findTowns(land).filter((town) => !town.camp);
  const nearest = (town, [x, z]) => town.spots.reduce((least, [sx, sz]) => Math.min(least, Math.hypot(sx - x, sz - z)), Infinity);
  const has = (number) => land.some(({ harbour }) => harbour?.number === number);
  const { buildings, reach, lightFrom } = SEA.harbour;
  for (const [number, bay] of bays.entries()) {
    if (has(number) || !ground.has(tileKey(...bay.slice(0, 2).map(Math.round)))) continue;
    const landing = landingOf(bay, course);
    if (!landing || !ground.has(tileKey(...landing))) continue;
    const near = towns.filter((town) => town.buildings >= buildings && nearest(town, bay) <= reach).sort((a, b) => nearest(a, bay) - nearest(b, bay))[0];
    if (near) return { harbour: { number, bay, landing, village: near.members[0].id } };
  }
  const built = land.find(({ harbour }) => harbour)?.harbour;
  if (!built || land.some(({ lighthouse }) => lighthouse)) return {};
  const town = towns.find(({ members }) => members.some(({ id }) => id === built.village));
  if (!(town?.buildings >= Math.max(lightFrom, GROWTH.townSizes[0]))) return {};
  // Lands from before may have built something at the place planned for it.
  const isGood = light && (sea.isletAt(...light)?.deep > 0 || (!SEA.cliffHeight[sea.plan.coast]
    && land.every(({ kind, spots: list }) => list.every(([x, z]) => Math.hypot(x - light[0], z - light[1]) > (['settlement', 'farm', 'oldwood'].includes(kind) ? 3.5 : 1.5)))));
  if (isGood && !ground.has(tileKey(...light.map(Math.round)))) return {}; // it has not come into sight yet
  const lighthouse = isGood ? light : findHeadland(land, ground, course, bays, spots);
  return lighthouse ? { lighthouse } : {};
}
