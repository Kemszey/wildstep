// What boats do all day: leave the harbour one after another, sail round islands and rocks, lie
// still for a while to fish, and come home before dark. In a storm they all stay in, and in winter
// most of them. No drawing happens here, and nothing is saved.
import { BOATS, STAGE_LOOK } from './settings.js';
import { SIDES, tileKey } from './world.js';

const between = ([low, high], luck) => low + (high - low) * luck;
const AT_PIER = ['casting', 'leaving', 'docking', 'backing', 'nestling'];
const shortest = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];

// The tiles where a boat can sail: open water, away from rocks, piers and the edge of the sea.
export function findWaters({ tiles, tileAt, sea, props, solids = [] }) {
  const isSea = (x, z) => tileAt(x, z)?.kind === 'sea';
  const rocks = [...solids, ...props.filter(({ wake }) => wake?.rock).map(({ x, z, wake }) => [...(wake.at ?? [x, z]), wake.size + 0.15])];
  const near = new Map();
  for (const rock of rocks) {
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const key = tileKey(Math.round(rock[0]) + dx, Math.round(rock[1]) + dz);
      near.set(key, [...(near.get(key) ?? []), rock]);
    }
  }
  const free = new Set();
  for (const { x, z, kind } of tiles.values()) {
    if (kind !== 'sea' || sea.inside(x, z) < 0.95 || !AROUND.every(([dx, dz]) => isSea(x + dx, z + dz)) || !SIDES.every(([dx, dz]) => tileAt(x + dx * 2, z + dz * 2))) continue;
    if ((near.get(tileKey(x, z)) ?? []).every(([rx, rz, size]) => Math.hypot(rx - x, rz - z) > size + 0.5)) free.add(tileKey(x, z));
  }
  return free;
}

// Every tile that can be reached from here, each with the one before it.
function reachFrom(free, start) {
  const before = new Map([[tileKey(...start), null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i];
    for (const [dx, dz] of AROUND) {
      const key = tileKey(x + dx, z + dz);
      if (before.has(key) || !free.has(key) || (dx && dz && !(free.has(tileKey(x + dx, z)) && free.has(tileKey(x, z + dz))))) continue;
      before.set(key, [x, z]);
      queue.push([x + dx, z + dz]);
    }
  }
  return { before, tiles: queue };
}
const isClear = (free, [ax, az], [bx, bz]) => {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
  for (let i = 0; i <= steps; i++) if (!free.has(tileKey(Math.round(ax + (bx - ax) * i / steps), Math.round(az + (bz - az) * i / steps)))) return false;
  return true;
};
const nearestTo = (free, x, z, most) => {
  let [best, least] = [null, most];
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    const tile = [Math.round(x) + dx, Math.round(z) + dz];
    const away = Math.hypot(tile[0] - x, tile[1] - z);
    if (away < least && free.has(tileKey(...tile))) [best, least] = [tile, away];
  }
  return best;
};

// `random` can be replaced, so that tests always see the same day.
export function createFleet(random = Math.random) {
  const boats = new Map(); // one for every boat, by kind and berth
  let most = 0; // how many may be out at the same time
  let free = new Set();
  let sea = null;
  let begun = false; // boats that come back later, after a repair, start at their berth

  function moor(boat) {
    const { x, z, way } = boat.berth; // `via` is beside the berth, for one that lies behind another
    Object.assign(boat, { x, z, way, doing: 'moored', left: between(BOATS.moored, random()) * (boat.fresh || boat.back ? random() : 1), back: false, path: [], speed: 0, trips: 0 });
  }

  // Gives every boat its living state, as `live` on the prop. One that was out carries on where it was.
  function settle(landscape) {
    sea = landscape.sea;
    const props = landscape.props.filter(({ berth }) => berth);
    free = props.length ? findWaters(landscape) : new Set();
    most = Math.min(BOATS.most, Math.max(1, Math.round(free.size / BOATS.watersPer)));
    const seen = new Set();
    const parts = []; // islands may cut the sea in two: every boat keeps to the part in front of its berth
    const watersAt = (gate) => {
      let part = parts.find((other) => other.has(tileKey(...gate)));
      if (!part) parts.push(part = new Set(reachFrom(free, gate).before.keys()));
      return part;
    };
    for (const prop of props) {
      const id = `${prop.model}:${prop.x.toFixed(1)},${prop.z.toFixed(1)}`;
      seen.add(id);
      const { berth, stage } = prop;
      let boat = boats.get(id);
      const isNew = !boat;
      if (isNew) {
        boat = { fresh: !begun };
        boat.back = begun;
        boats.set(id, boat);
      }
      const gate = berth.approach && nearestTo(free, ...berth.approach, 2.6);
      const waters = gate ? watersAt(gate) : new Set();
      Object.assign(boat, { waters, y: prop.y, kind: berth.kind, berth: { x: prop.x, z: prop.z, way: berth.way, approach: berth.approach, via: berth.via, gate }, sails: waters.size > 12 && STAGE_LOOK[stage].move > 0 });
      const lost = boat.doing !== 'moored' && !waters.has(tileKey(Math.round(boat.x), Math.round(boat.z))) && !AT_PIER.includes(boat.doing);
      if (isNew || !boat.sails || lost) moor(boat);
      show(boat);
      prop.live = boat;
    }
    for (const id of boats.keys()) if (!seen.has(id)) boats.delete(id);
    begun = true;
  }

  // What the drawing needs: the turn, and how the waves move the water under it.
  function show(boat) {
    boat.turn = Math.PI / 2 - boat.way;
    const out = sea.plan.coast === 'islands' ? sea.open(boat.x, boat.z) : sea.inside(boat.x, boat.z);
    const isle = sea.isletAt(boat.x, boat.z);
    boat.pose = [out, sea.along(boat.x, boat.z), Math.min(1, boat.speed / BOATS.speed[boat.kind]), isle ? Math.min(1, Math.max(0.15, -isle.deep / 2)) : 1];
  }

  // A way over the water to a tile, with as few turns as it can. `before` comes from reachFrom.
  function pathTo(boat, goal, before, waters = boat.waters) {
    const tiles = [];
    for (let tile = goal; tile; tile = before.get(tileKey(...tile))) tiles.unshift(tile);
    const path = [tiles[0]];
    for (let i = 0; i < tiles.length - 1;) {
      let next = tiles.length - 1;
      while (next > i + 1 && !isClear(waters, tiles[i], tiles[next])) next--;
      path.push(tiles[next]);
      i = next;
    }
    return path.length > 1 ? path.slice(1) : path; // it is at the first one already
  }
  // `waters` can leave out the places near other boats.
  function findPath(boat, goal, waters = boat.waters) {
    const from = nearestTo(boat.waters, boat.x, boat.z, 4);
    if (!from) return null;
    const { before } = reachFrom(waters, from);
    return before.has(tileKey(...goal)) ? pathTo(boat, goal, before, waters) : null;
  }
  // Another boat is in the way: go around it, or wait a little if there is no other way.
  function goAround(boat) {
    const others = [...boats.values()].filter((other) => other !== boat && other.doing !== 'moored');
    // It stays well away from them. If it is closer than that already, it may still move further away.
    const keeps = others.map((other) => [other, Math.min(BOATS.stopAt + 0.3, Math.hypot(other.x - boat.x, other.z - boat.z))]);
    const waters = new Set([...boat.waters].filter((key) => {
      const [x, z] = key.split(',').map(Number);
      return keeps.every(([other, away]) => Math.hypot(other.x - x, other.z - z) > away);
    }));
    boat.tries = (boat.tries ?? 0) + 1;
    if (boat.tries > 2 && !others.some(({ doing }) => doing === 'yielding')) {
      // They keep waiting for each other: this one makes room, and then tries again.
      boat.tries = 0;
      const from = nearestTo(boat.waters, boat.x, boat.z, 4);
      const { before, tiles } = reachFrom(waters, from);
      // Not in front of the pier of one that is out: when that one comes home, it would back into this one.
      const inWay = ([x, z]) => others.some(({ berth }) => [0, 0.5, 1].some((t) => Math.hypot(
        berth.x + (berth.approach[0] - berth.x) * t - x, berth.z + (berth.approach[1] - berth.z) * t - z) < 2));
      const roomAt = ([x, z]) => others.reduce((least, other) => Math.min(least, Math.hypot(other.x - x, other.z - z)), 6) - Math.hypot(x - boat.x, z - boat.z) * 0.4 + random() - (inWay([x, z]) ? 8 : 0);
      const aside = tiles.slice(1).reduce((a, b) => (!a || roomAt(b) > roomAt(a) ? b : a), null);
      if (aside) Object.assign(boat, { goesHome: boat.doing === 'homing' || boat.goesHome, doing: 'yielding', path: pathTo(boat, aside, before, waters) });
      return;
    }
    const homing = boat.doing === 'homing';
    const goal = homing ? boat.berth.gate : boat.path.at(-1);
    const path = goal && findPath(boat, goal.map(Math.round), waters);
    if (path) boat.path = homing ? [...path, boat.berth.approach] : path;
  }
  // Points along a way, half a tile apart.
  const pointsOn = (path) => path.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = path[i];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    return Array.from({ length: steps }, (_, n) => [ax + (bx - ax) * (n + 1) / steps, az + (bz - az) * (n + 1) / steps]);
  });
  // Looks at a few places, and takes one that is far away and whose way there stays clear of the other boats.
  function findWay(boat) {
    const from = nearestTo(boat.waters, boat.x, boat.z, 4);
    if (!from) return [];
    const { before, tiles } = reachFrom(boat.waters, from);
    const theirs = [...boats.values()].filter((other) => other !== boat && other.doing !== 'moored')
      .flatMap((other) => [[other.x, other.z], ...pointsOn([[other.x, other.z], ...other.path])]);
    let [best, highest] = [[], -Infinity];
    for (let i = 0; i < 10; i++) {
      const goal = tiles[Math.floor(random() * tiles.length)];
      const path = pathTo(boat, goal, before);
      const clear = pointsOn([[boat.x, boat.z], ...path]).reduce((least, [x, z]) => theirs.reduce((l, [ox, oz]) => Math.min(l, Math.hypot(ox - x, oz - z)), least), BOATS.apart);
      const score = clear * 4 + Math.min(12, Math.hypot(goal[0] - boat.x, goal[1] - boat.z)) * 0.5;
      if (score > highest) [best, highest] = [path, score];
    }
    return best;
  }
  function sailOn(boat) {
    boat.path = findWay(boat);
    boat.doing = 'sailing';
    boat.trips--;
    if (!boat.path.length) goHome(boat);
  }
  function goHome(boat) {
    const path = findPath(boat, boat.berth.gate);
    if (!path) return moor(boat); // the land has changed around it
    boat.path = [...path, boat.berth.approach];
    boat.doing = 'homing';
  }

  // Sails towards the next point of its path. True once it has got to the end.
  function follow(boat, seconds, slow) {
    const [goal] = boat.path;
    if (!goal) return true;
    const [dx, dz] = [goal[0] - boat.x, goal[1] - boat.z];
    const away = Math.hypot(dx, dz);
    if (away < (boat.path.length > 1 ? 0.4 : 0.12)) { boat.path.shift(); return !boat.path.length; }
    // Two boats that meet both steer a little to the right, where there is room.
    const right = boat.way + (boat.aside ?? 0);
    const room = boat.aside && [0.8, 1.6].every((far) => boat.waters.has(tileKey(Math.round(boat.x + Math.cos(right) * far), Math.round(boat.z + Math.sin(right) * far))));
    const turn = shortest(Math.atan2(dz, dx) + (room && (boat.path.length > 1 || away > 2) ? boat.aside : 0) - boat.way);
    const top = BOATS.speed[boat.kind] * slow;
    // It sails in curves, and nearly stops for a sharp turn, so that it never circles around its goal.
    const wanted = top * (Math.abs(turn) > 0.9 ? 0.12 : Math.max(0.2, Math.cos(turn))) * (boat.path.length === 1 ? Math.min(1, 0.25 + away) : 1);
    boat.speed += Math.max(-seconds * 0.2, Math.min(seconds * 0.07, wanted - boat.speed));
    boat.way += Math.sign(turn) * Math.min(Math.abs(turn), seconds * (0.22 + 0.5 * Math.min(1, Math.abs(turn))));
    const pace = Math.min(away, boat.speed * seconds);
    const [x, z] = [boat.x + Math.cos(boat.way) * pace, boat.z + Math.sin(boat.way) * pace];
    // Never closer to another boat than this. Only when they have waited for each other for long, they squeeze
    // past, but not past one that is busy at a pier: that one does not look out for others.
    const blocked = !AT_PIER.includes(boat.doing) && [...boats.values()].some((other) => {
      if (other === boat || other.doing === 'moored') return false;
      const limit = BOATS.stopAt * (boat.stuck > 15 && !AT_PIER.includes(other.doing) ? 0.6 : 1);
      const next = Math.hypot(other.x - x, other.z - z);
      return next < limit && next < Math.hypot(other.x - boat.x, other.z - boat.z);
    });
    if (blocked) {
      boat.speed = 0;
      boat.waits = (boat.waits ?? 0) + seconds;
      boat.stuck = Math.min(24, (boat.stuck ?? 0) + seconds);
      if (boat.waits > 1.5) { boat.waits = 0; goAround(boat); }
      return false;
    }
    boat.stuck = Math.max(0, (boat.stuck ?? 0) - seconds * 0.5);
    [boat.x, boat.z] = [x, z];
    return false;
  }

  // Moves slowly to a place without turning. True once it is there.
  function drift(boat, [x, z], seconds) {
    const [dx, dz] = [x - boat.x, z - boat.z];
    const away = Math.hypot(dx, dz);
    if (away < 0.01) return true;
    const pace = Math.min(away, seconds * Math.min(0.12, 0.03 + away * 0.3));
    boat.x += (dx / away) * pace;
    boat.z += (dz / away) * pace;
    return false;
  }

  function live(boat, seconds, stays) {
    boat.left -= seconds;
    const { berth } = boat;
    if (boat.doing === 'moored') {
      boat.speed = 0;
      if (stays || !boat.sails || boat.left > 0) return;
      // One at a time, so that nobody meets in the narrow water between the piers, and never many at sea.
      const out = [...boats.values()].filter(({ doing }) => doing !== 'moored');
      if (out.length >= most) { boat.left = between([10, 60], random()); return; }
      if (out.some((other) => Math.hypot(other.x - berth.approach[0], other.z - berth.approach[1]) < 5)) { boat.left = 4; return; }
      Object.assign(boat, { doing: berth.via ? 'casting' : 'leaving', path: [berth.approach], trips: Math.round(between(BOATS.trips, random())) });
      return;
    }
    // Boats that meet steer aside in good time, and whoever comes second waits.
    let slow = 1;
    let first = true;
    boat.aside = 0;
    for (const other of boats.values()) {
      if (other === boat) { first = false; continue; }
      if (other.doing === 'moored') continue;
      const [dx, dz] = [other.x - boat.x, other.z - boat.z];
      const away = Math.hypot(dx, dz);
      // Somebody is busy at the pier: it waits outside.
      if (boat.doing === 'homing' && AT_PIER.includes(other.doing) && Math.hypot(other.x - berth.approach[0], other.z - berth.approach[1]) < 4 && Math.hypot(boat.x - berth.approach[0], boat.z - berth.approach[1]) < 4.5) slow = 0;
      if (away > BOATS.apart || dx * Math.cos(boat.way) + dz * Math.sin(boat.way) < away * 0.1) continue;
      if (!AT_PIER.includes(boat.doing)) boat.aside = Math.max(boat.aside, 1.1 * Math.min(1, (BOATS.apart - away) / 1.2));
      if ((first || AT_PIER.includes(other.doing) || other.doing === 'resting') && away < BOATS.stopAt + 0.5 && !AT_PIER.includes(boat.doing)) slow = Math.min(slow, 0.35);
    }
    if (stays && ['sailing', 'resting'].includes(boat.doing)) return goHome(boat);
    if (boat.doing === 'casting') { if (drift(boat, berth.via, seconds)) boat.doing = 'leaving'; }
    else if (boat.doing === 'leaving' && follow(boat, seconds, slow * 0.7)) sailOn(boat);
    else if (boat.doing === 'sailing' && follow(boat, seconds, slow)) {
      if (boat.trips <= 0) goHome(boat);
      else if (boat.kind === 'ferry' || boat.kind === 'cutter') sailOn(boat);
      else Object.assign(boat, { doing: 'resting', left: between(BOATS.rests, random()) });
    } else if (boat.doing === 'yielding' && follow(boat, seconds, slow)) {
      if (boat.goesHome || stays) goHome(boat); else sailOn(boat);
      boat.goesHome = false;
    } else if (boat.doing === 'resting') {
      // It drifts, and turns a little with the current.
      boat.speed = Math.max(0, boat.speed - seconds * 0.05);
      boat.x += Math.cos(boat.way) * boat.speed * seconds;
      boat.z += Math.sin(boat.way) * boat.speed * seconds;
      boat.way += seconds * 0.02;
      if (boat.left < 0) sailOn(boat);
    } else if (boat.doing === 'homing' && follow(boat, seconds, slow)) boat.doing = 'docking';
    else if (boat.doing === 'docking') {
      // It turns around in front of its berth, and then goes in backwards.
      boat.speed = 0;
      const turn = shortest(berth.way - boat.way);
      boat.way += Math.sign(turn) * Math.min(Math.abs(turn), seconds * 0.45);
      if (Math.abs(turn) < 0.01) boat.doing = 'backing';
    } else if (boat.doing === 'backing' && drift(boat, berth.via ?? [berth.x, berth.z], seconds)) boat.doing = 'nestling';
    else if (boat.doing === 'nestling' && drift(boat, [berth.x, berth.z], seconds)) moor(boat);
  }
  // `night` and `storm` bring them home, and `winter` keeps the small ones there.
  function step(seconds, { night = false, storm = false, winter = false } = {}) {
    for (const boat of boats.values()) {
      const stays = night || storm || (winter && !BOATS.winter.includes(boat.kind));
      if (boat.fresh) {
        // When the app opens by day, some are already out.
        boat.fresh = false;
        const { tiles } = boat.sails && !stays && random() < 0.5 && [...boats.values()].filter(({ doing }) => doing !== 'moored').length < most ? reachFrom(free, boat.berth.gate) : { tiles: [] };
        const others = [...boats.values()].filter((other) => other !== boat);
        const spots = tiles.filter(([x, z]) => others.every((other) => Math.hypot(other.x - x, other.z - z) > 4));
        if (tiles.length > 12 && spots.length) {
          [boat.x, boat.z] = spots[Math.floor(random() * spots.length)];
          Object.assign(boat, { way: random() * Math.PI * 2, trips: Math.round(between(BOATS.trips, random())) });
          sailOn(boat);
        }
      }
      live(boat, seconds, stays);
      show(boat);
    }
  }

  return { settle, step, boats };
}
