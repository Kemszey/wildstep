// Draws the landscape, and shows new growth, decay and recovery as they happen.
import * as THREE from 'three';
import { ANOMALIES, BOATS, COLOURS, LAND, SHOW, STAGE_LOOK } from './settings.js';
import { randomAt, SIDES } from './world.js';
import { createLandscape, isWater, pick } from './landscape.js';
import { mixHex } from './nature.js';
import { glowShape, modelShape, paleGlowShape, smokeShape, sparkShape } from './models.js';
import { createMaterials, createSparkMaterial, drain, drawStarts, drawStones, LIFE } from './materials.js';
import { drawLeaves } from './leaves.js';
import { planFade } from './fading.js';
import { createHerd } from './animals.js';
import { createFleet } from './boats.js';
import { drawFireflies } from './fireflies.js';
import { drawMist } from './mist.js';
import { WET } from './rivers.js';
import { gloomOf, lookOfWater } from './gloom.js';
import { deepAt, GREYS, inwards, wallAt } from './cliffs.js';
import { columnAt, COLUMNS, RIM, ROWS } from './coast.js';

class Triangles {
  positions = [];
  colours = [];
  moves = [];
  homes = [];
  wets = []; // for water: how far from the shoreline
  streams = []; // and how far along and across the river, and how strongly it flows
  besides = []; // how much the first two change one small step towards the light
  currents = []; // how many tiles inside the river it lies, plus 2: that part stays open in winter
  seas = []; // how far out to sea and along the coast, how salt it is, and how free to move
  colour = new THREE.Color();
  look = STAGE_LOOK.healthy; // the stage of the tile being drawn
  home = [0, 0];             // and its place

  add(a, b, c, hex, shade = 1) {
    this.positions.push(...a, ...b, ...c);
    drain(this.colour.setHex(hex), this.look.drab).multiplyScalar(shade);
    this.moves.push(this.look.move, this.look.move, this.look.move);
    this.homes.push(...this.home, ...this.home, ...this.home);
    for (let i = 0; i < 3; i++) this.colours.push(this.colour.r, this.colour.g, this.colour.b);
  }

  // The same, with a colour for each corner, and for water also how drab it is and how much it moves.
  blend(corners, hexes, shade = 1, looks = null) {
    corners.forEach((corner, i) => {
      this.positions.push(...corner);
      const [drab, move] = looks ? looks[i] : [this.look.drab, this.look.move];
      drain(this.colour.setHex(hexes[i]), drab).multiplyScalar(shade);
      this.colours.push(this.colour.r, this.colour.g, this.colour.b);
      this.moves.push(move);
      this.homes.push(...this.home);
    });
  }

  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.setAttribute('home', new THREE.Float32BufferAttribute(this.homes, 2));
    geometry.setAttribute('move', new THREE.Float32BufferAttribute(this.moves, 1));
    if (this.wets.length) geometry.setAttribute('wet', new THREE.Float32BufferAttribute(this.wets, 1));
    if (this.streams.length) geometry.setAttribute('stream', new THREE.Float32BufferAttribute(this.streams, 3));
    if (this.besides.length) geometry.setAttribute('beside', new THREE.Float32BufferAttribute(this.besides, 2));
    if (this.currents.length) geometry.setAttribute('current', new THREE.Float32BufferAttribute(this.currents, 1));
    if (this.seas.length) geometry.setAttribute('sea', new THREE.Float32BufferAttribute(this.seas, 4));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }
}

const TOP_COLOURS = {
  grass: 'grass', trees: 'forest', settlement: 'yard', hill: 'slope', field: 'grass',
  mountain: 'slope', oldwood: 'oldwood', marsh: 'marsh', meadow: 'meadow', farm: 'yard', rift: 'grass', beach: 'grass', sea: 'sand',
};
// From which height there is bare rock, and snow.
const ROCKY = { hill: [0.5, 1.15], mountain: [1.5, 3.9] };
const PARTS = 5; // a tile with a shoreline is drawn in this many parts each way
const between = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));

// A place part of the way between two others, in everything that is known about them.
const mixAt = (p, q, share) => p.map((value, n) => value + (q[n] - value) * share);
const mixSpot = (p, q, t) => ({
  look: mixAt(p.look, q.look, t), at: mixAt(p.at, q.at, t), level: mixAt(p.level, q.level, t), stream: mixAt(p.stream, q.stream, t), beside: mixAt(p.beside, q.beside, t),
  wet: p.wet + (q.wet - p.wet) * t, current: p.current + (q.current - p.current) * t, cut: 0, shore: p.shore && q.shore && mixAt(p.shore, q.shore, t), hex: mixHex(p.hex, q.hex, t), deep: mixHex(p.deep, q.deep, t),
});
// A place at a cliff, as part of the land above it, and as part of the shore below it.
const above = (p) => ({ ...p, at: [p.at[0], p.at[1] + p.lift, p.at[2]], hex: p.grassy });
const below = (p) => ({ ...p, cut: -p.cut });
// What is left of a shape outside the rift, where `cut` is below 0.
function outside(corners) {
  return corners.flatMap((p, i) => {
    const q = corners[(i + 1) % corners.length];
    const edge = p.cut > 0 !== q.cut > 0 ? [mixSpot(p, q, p.cut / (p.cut - q.cut))] : [];
    return p.cut > 0 ? edge : [p, ...edge];
  });
}

// The pieces of the rift that belong to one tile: layers of rock with mossy ledges between
// them, and the river, where it falls in.
function drawCliffs({ rift, rimAt, wetAt }, pieces, ground, falls, moss, rock, flowing) {
  // Two triangles that face `way`.
  const quad = (a, b, c, d, hex, way, shade) => {
    const [u, v] = [[0, 1, 2].map((i) => c[i] - a[i]), [0, 1, 2].map((i) => d[i] - b[i])];
    const facing = (u[1] * v[2] - u[2] * v[1]) * way[0] + (u[2] * v[0] - u[0] * v[2]) * way[1] + (u[0] * v[1] - u[1] * v[0]) * way[2];
    const [p, q, r, s] = facing > 0 ? [a, b, c, d] : [a, d, c, b];
    ground.add(p, q, r, hex, shade);
    ground.add(p, r, s, hex, shade * 0.95);
  };
  for (const [n, side] of pieces) {
    const [ix, iz] = inwards(rift, side);
    const rims = [rimAt(n, side), rimAt(n + 1, side)];
    const [here, next] = rims.map(({ y, carved }, i) => wallAt(rift, n + i, side, y + 0.03, carved));
    here.forEach(([upper, lower], k) => {
      const [upper2, lower2] = next[k];
      const luck = randomAt(rift.plan.luck, n, k * 2 + side, 454);
      const dark = 1 - 0.11 * k; // less light gets down there
      // The layers differ in colour, and each of them from place to place. Some moss hangs over the edge.
      const patch = randomAt(rift.plan.luck, Math.floor((n + k * 2) / 3), k * 2 + side, 460);
      const stone = mixHex(mixHex(GREYS[k], GREYS[Math.floor(patch * 6)], 0.5), pick(rock, luck), 0.1);
      quad(upper, upper2, lower2, lower, luck < 0.16 && k < 4 ? mixHex(stone, moss, 0.25) : stone, [ix, 0.2, iz], dark * (0.84 + luck * 0.32));
      if (k === here.length - 1) return;
      const mossy = randomAt(rift.plan.luck, Math.floor(n / 2), k * 2 + side, 455);
      quad(lower, lower2, next[k + 1][0], here[k + 1][0], mixHex(GREYS[k], moss, mossy < 0.75 ? 0.85 : 0.3), [0, 1, 0], dark * 1.04);
    });
    if (side < 0) { // the floor, deep in the mist
      const [a, b] = [n, n + 1].map((i) => wallAt(rift, i, 1, rimAt(i, 1).y + 0.03).at(-1)[1]);
      quad(here.at(-1)[1], next.at(-1)[1], b, a, 0x39464d, [0, 1, 0], 0.6);
    }
    // A rough lip of rock on the edge itself, but not under water.
    const wets = rims.map(({ x, z }) => wetAt(x, z));
    if (Math.max(...wets) < -0.12) {
      const backs = rims.map(({ x, y, z }, i) => {
        const away = 0.07 + randomAt(rift.plan.luck, n + i, side, 456) * 0.2;
        return [x - ix * away, y + 0.012, z - iz * away];
      });
      quad(here[0][0], next[0][0], backs[1], backs[0], mixHex(GREYS[2], moss, randomAt(rift.plan.luck, n, side, 457) * 0.6), [0, 1, 0], 1);
    }
    if (Math.max(...wets) < 0.02 || !flowing) continue;
    const [PIECES, DROPS] = [3, 8];
    const edge = Array.from({ length: PIECES + 1 }, (_, i) => {
      const [x, z] = ['x', 'z'].map((axis) => rims[0][axis] + (rims[1][axis] - rims[0][axis]) * (i / PIECES));
      return { x, z, wet: wetAt(x, z) };
    });
    const deep = deepAt(rift.stations[n], side) * 0.95;
    const drop = ({ x, z }, share) => [x + ix * (0.62 * Math.sqrt(share) - 0.03), LAND.waterLevel + 0.02 - deep * share, z + iz * (0.52 * Math.sqrt(share) - 0.03)];
    for (let i = 0; i < PIECES; i++) {
      const [s, t] = [edge[i], edge[i + 1]];
      if (Math.max(s.wet, t.wet) < 0.02) continue;
      const across = [(n * PIECES + i) / 5, (n * PIECES + i + 1) / 5];
      for (let m = 0; m < DROPS; m++) {
        const [from, to] = [m / DROPS, (m + 1) / DROPS];
        const hexes = [mixHex(...COLOURS.fall, from), mixHex(...COLOURS.fall, to)];
        const corners = [[drop(s, from), 0, s.wet, 0], [drop(t, from), 0, t.wet, 1], [drop(t, to), 1, t.wet, 1], [drop(s, to), 1, s.wet, 0]];
        for (const list of [[0, 1, 2], [0, 2, 3]]) {
          falls.blend(list.map((c) => corners[c][0]), list.map((c) => hexes[corners[c][1]]));
          for (const c of list) {
            falls.wets.push(corners[c][2]);
            falls.streams.push(corners[c][1] ? to : from, across[corners[c][3]], 1);
          }
        }
      }
    }
  }
}

// The wall of a cliff at the sea: sheer white chalk below a rim of turf, with ochre stains that
// run down it, and green where the waves reach. Very different from the dark layers of the rift.
const CHALK = [0xf6f7f6, 0xf7f4ea, 0xf0f3f5]; // each land has its own
const chalkOf = (plan) => CHALK[Math.floor(randomAt(plan.luck, 0, 0, 524) * CHALK.length)];
function drawCrags({ coast, brinkAt, isCrag, sea }, pieces, ground, turf) {
  const { luck } = sea.plan;
  const chalk = chalkOf(sea.plan);
  const quad = (a, b, c, d, hex, shade) => { ground.add(a, d, c, hex, shade); ground.add(a, c, b, hex, shade * 0.98); };
  for (const n of pieces) {
    const ends = [n, n + 1].map((i) => ({ ...coast.stations[i], ...brinkAt(i) }));
    const spots = Array.from({ length: COLUMNS + 1 }, (_, i) => {
      const mix = (from, to) => from + (to - from) * (i / COLUMNS);
      const [p, q] = ends;
      const place = { x: mix(p.x, q.x), z: mix(p.z, q.z), out: [mix(p.out[0], q.out[0]), mix(p.out[1], q.out[1])] };
      const c = n * COLUMNS + i;
      return { ...place, c, top: mix(p.top, q.top) + 0.012, corners: columnAt(sea.plan, c, place, { top: mix(p.top, q.top) + 0.012, foot: mix(p.foot, q.foot), rise: mix(p.rise, q.rise) }) };
    });
    for (let i = 0; i < COLUMNS; i++) {
      const [here, next] = [spots[i], spots[i + 1]];
      const { c } = here;
      const stain = randomAt(luck, c, 0, 526);
      for (let k = 0; k < ROWS.length - 1; k++) {
        let hex = mixHex(chalk, 0xcfcfc6, randomAt(luck, c, k, 525) * 0.3);
        if (k === 0) hex = mixHex(turf, 0x6f6038, 0.5);
        else if (stain < 0.12) hex = mixHex(hex, 0xd9a860, 0.42 - k * 0.09); // it fades on its way down
        else if (stain > 0.88) hex = mixHex(hex, 0x9aa283, 0.07 * k);
        if (k === ROWS.length - 2) hex = mixHex(hex, 0x83906f, 0.5);
        quad(here.corners[k], next.corners[k], next.corners[k + 1], here.corners[k + 1], hex, (k ? 1.15 : 1) * (0.93 + randomAt(luck, c, k, 527) * 0.12));
      }
      const back = ({ x, z, out, top, c: own }) => { const away = 0.1 + randomAt(luck, own, 0, 529) * 0.12; return [x - out[0] * away, top, z - out[1] * away]; };
      quad(back(here), back(next), next.corners[0], here.corners[0], mixHex(turf, 0x7d8a4a, randomAt(luck, c, 0, 530) * 0.4), 1);
    }
    // Where the wall ends, its side is closed.
    for (const [spot, open] of [[spots[0], !isCrag(n - 1)], [spots[COLUMNS], !isCrag(n + 1)]]) {
      if (!open) continue;
      const inner = (k) => [spot.x - spot.out[0] * 0.12, spot.corners[k][1], spot.z - spot.out[1] * 0.12];
      for (let k = 0; k < ROWS.length - 1; k++) {
        const hex = k ? mixHex(chalk, 0xb9b9ae, 0.4) : mixHex(turf, 0x6f6038, 0.5);
        const [a, b, c, d] = [spot.corners[k], inner(k), inner(k + 1), spot.corners[k + 1]];
        quad(a, b, c, d, hex, 1);
        quad(b, a, d, c, hex, 1);
      }
    }
  }
}

// The sea never dries up and never quite rests, but where nobody cares for the land it turns grey.
const gloomIn = new WeakMap(); // the water of each landscape, worked out once
const saltAt = (sea, x, z) => (sea.exists ? between(-2.4, 0.3, sea.inside(x, z)) : 0);

// The ground of the given tiles: tops, water, and soil where the land ends.
function drawGround(landscape, tiles, isShown, materials) {
  const { seed, tileAt, cornersOf, palettes, shoreOf, river, rift, sea, cliffs, edgeNear, edgePiece, sloped, coast, liftOf, riseAt, skerryAt, crags } = landscape;
  if (!gloomIn.has(landscape)) gloomIn.set(landscape, gloomOf(landscape.tiles));
  const gloomAt = gloomIn.get(landscape);
  const ground = new Triangles();
  const water = new Triangles();
  const falls = new Triangles();
  const walls = new Triangles(); // the cliffs at the sea

  // The foot of the soil leans in under the land.
  const foot = (corner, x, z) => {
    let [inX, inZ] = [0, 0];
    for (const [tx, tz] of [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]]) {
      if (tileAt(tx, tz)) { inX += tx - x + 0.5; inZ += tz - z + 0.5; }
    }
    const length = Math.hypot(inX, inZ) || 1;
    const deep = Math.max(LAND.soilDepth * (0.95 + 0.2 * Math.sin(x * 0.7 + z * 0.45 + 1.5 * Math.sin(z * 0.38)) + (randomAt(seed, x, z, 5) - 0.5) * 0.3), rift.rockAt(corner[0], corner[2]));
    return [corner[0] + (inX / length) * 0.35, corner[1] - liftOf(x, z) - deep, corner[2] + (inZ / length) * 0.35];
  };
  // The way out of the land at one of its corners, so that falling water has no gaps there.
  const outward = (x, z) => {
    let [outX, outZ] = [0, 0];
    for (const [tx, tz] of [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]]) if (tileAt(tx, tz) && isShown(tx, tz)) { outX -= tx - x + 0.5; outZ -= tz - z + 0.5; }
    const length = Math.hypot(outX, outZ) || 1;
    return [outX / length, outZ / length];
  };
  const lowered = (p, y) => [p[0], y, p[2]];

  for (const { x, z, kind, stage, paved, crop, own } of tiles) {
    // The land's own colours, or the first ones where it is older than its character.
    const colourOf = (name, luck) => (own === 1 ? pick(palettes.own[name], luck)
      : own === 0 ? pick(palettes.old[name], luck) : mixHex(pick(palettes.old[name], luck), pick(palettes.own[name], luck), own));
    const salt = kind === 'sea';
    const look = { ...STAGE_LOOK[stage], ...(isWater({ kind }) && Object.fromEntries(lookOfWater(gloomAt(x, z), saltAt(sea, x, z)).map((value, n) => [['drab', 'move'][n], value]))) };
    ground.look = salt ? look : STAGE_LOOK[stage]; // the bed of the sea goes with its water
    ground.home = [x, z];
    water.home = [x, z];
    falls.look = look;
    falls.home = [x, z];
    const points = cornersOf(x, z);
    const [a, b, c, d] = points;
    const shades = randomAt(seed, x, z, 10);

    const [rocky, snowy] = (kind === 'hill' && own > 0 ? null : ROCKY[kind]) ?? [Infinity, Infinity]; // newer hills are green
    const uneven = kind === 'mountain' ? Math.sin(x * 0.8 + 1.7 * Math.sin(z * 0.6)) * 0.35 + (shades - 0.5) * 0.25 : 0; // no straight lines around a mountain
    const topColour = (height) => (height > snowy + uneven ? COLOURS.snow
      : height > rocky + uneven ? colourOf('rock', kind === 'mountain' ? 0.5 + 0.45 * Math.sin(x * 0.31 + z * 0.23) : shades)
        : COLOURS.crops[crop] ? pick(COLOURS.crops[crop], shades) : colourOf(paved ? 'paving' : TOP_COLOURS[kind], shades));
    const wetness = shoreOf(x, z);
    const pieces = cliffs.get(`${x},${z}`);
    const rising = crags.get(`${x},${z}`);
    walls.look = STAGE_LOOK[stage];
    walls.home = [x, z];
    if (rising) drawCrags(landscape, rising, walls, colourOf('grass', 0.3));
    // How much each corner is lifted by the cliffs.
    const lifts = coast.exists ? [liftOf(x, z), liftOf(x + 1, z), liftOf(x + 1, z + 1), liftOf(x, z + 1)] : [0, 0, 0, 0];
    const lifted = Math.max(...lifts) > 0;
    const islands = sea.exists && sea.plan.coast === 'islands';
    if (pieces) drawCliffs(landscape, pieces, ground, falls, mixHex(colourOf('grass', 0.3), 0x5d8a34, 0.4), palettes.own.rock, STAGE_LOOK[stage].move > 0);
    let net = null;
    if (!wetness && !rift.near(x, z)) {
      ground.add(a, d, c, topColour((a[1] + d[1] + c[1] - lifts[0] - lifts[3] - lifts[2]) / 3));
      ground.add(a, c, b, topColour((a[1] + c[1] + b[1] - lifts[0] - lifts[2] - lifts[1]) / 3), 0.97);
    } else {
      // Beside water the ground is a fine net that slopes down to its bed, and the water
      // is another net, which the waves can move.
      const top = isWater({ kind }) ? colourOf('grass', shades) : topColour(0);
      const coastal = sea.inside(x, z) > -3.5 || islands;
      // Waves come to rest where the sea ends.
      const ends = salt ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([dx, dz]) => !tileAt(x + dx, z + dz)) : [];
      const openAt = (u, v) => ends.reduce((least, [dx, dz]) => Math.min(least, Math.max(dx < 0 ? u : dx ? 1 - u : 0, dz < 0 ? v : dz ? 1 - v : 0)), 1);
      net = Array.from({ length: (PARTS + 1) ** 2 }, (_, i) => {
        const [u, v] = [(i % (PARTS + 1)) / PARTS, Math.floor(i / (PARTS + 1)) / PARTS];
        const [from, right, down] = v >= u ? [a, [d, c], [a, d]] : [a, [a, b], [b, c]];
        const at = [0, 1, 2].map((n) => from[n] + (right[1][n] - right[0][n]) * u + (down[1][n] - down[0][n]) * v);
        const [l0, l1, l2, l3] = lifts;
        const whole = !lifted ? 0 : v >= u ? l0 + (l2 - l3) * u + (l3 - l0) * v : l0 + (l1 - l0) * u + (l2 - l1) * v;
        at[1] -= whole;
        const lift = whole && riseAt(at[0], at[2], whole);
        const wet = wetness ? wetness(u, v) : -1;
        const cut = lifted ? sea.mainland(at[0], at[2]) + RIM : rift.inside(at[0], at[2]);
        // Towards the rift the grass gets thin and stony.
        const bare = cut > -0.9 && !lifted ? between(-0.9, 0, cut) * (0.35 + 0.65 * randomAt(seed, Math.round(at[0] * 5), Math.round(at[2] * 5), 458)) : 0;
        const [px, pz] = [x - 0.5 + u, z - 0.5 + v];
        // The colour of the water changes slowly from place to place, not from tile to tile.
        const slow = 0.5 + 0.3 * Math.sin(px * 0.45 + 1.4 * Math.sin(pz * 0.31)) + 0.2 * Math.sin(pz * 0.7 - px * 0.2);
        const gloom = gloomAt(px, pz);
        let deep = mixHex(colourOf('water', 0), colourOf('water', 0.99), slow);
        for (const [mud, share] of [[COLOURS.mud, between(1, 2, gloom)], [COLOURS.dryMud, between(2, 3, gloom)]]) if (share > 0) deep = mixHex(deep, mixHex(mud[0], mud[mud.length - 1], slow), share);
        let grassy = top;
        let dome = 0;
        let hex = mixHex(bare ? mixHex(top, 0x8a9070, bare * 0.7) : top, mixHex(COLOURS.sand, COLOURS.bank, between(-0.06, 0.08, wet)), between(-0.24, -0.1, wet));
        let shore = null;
        let pulled = null; // where the sea is drawn over its edge: how far that is, how far along it, how strongly
        let dip = 0;
        if (coastal) {
          const out = sea.inside(at[0], at[2]);
          const s = sea.along(at[0], at[2]);
          const open = sea.open(at[0], at[2]);
          const isle = islands ? sea.isletAt(at[0], at[2]) : null;
          // In a fjord the water is deep, dark and quiet. Behind an island the waves come to rest.
          const sheltered = sea.plan.inlet ? between(0.4, 3, sea.mainland(at[0], at[2]) - open) : 0;
          const saline = between(-0.7, 0.5, out);
          const [near, far, farthest] = COLOURS.sea;
          const depth = out + (slow - 0.5) * 1.6 + sheltered * 3.4 * between(0, 0.9, out);
          deep = mixHex(deep, depth < 2.4 ? mixHex(near, far, between(0.1, 2.4, depth)) : mixHex(far, farthest, between(2.4, 7.5, depth)), saline);
          // Waves are born away from the edge, and grow on their way in. Between them and the edge
          // the water slides outwards, and bends down just before it falls.
          const edge = out > 0 ? edgeNear(at[0], at[2]) : null;
          const room = edge ? Math.min(2.8, (out + edge.away) * 0.5) : 0; // less where the sea is narrow
          const pull = edge ? between(room, 0, edge.away) : 0;
          if (pull > 0) {
            pulled = [edge.away, edge.along + 100, -pull * between(0.1, 1.2, out) * edge.clear];
            dip = 0.09 * between(0.8, 0, edge.away) ** 2;
          }
          const free = (1 - 0.78 * sheltered) * (isle ? 0.15 + 0.85 * between(0.1, 2, -isle.deep) : 1);
          shore = [islands ? open : out + (Math.max(out, 3.6) - out) * between(0.5, 1, sheltered), s, saline, Math.min(openAt(u, v), 1 - pull * pull * (3 - 2 * pull)) * free];
          // Sand runs up between the grass in uneven tongues, and is dark where the waves have been.
          const tongue = 0.3 * Math.sin(s * 1.7 + 1.4 * Math.sin(s * 0.6)) + 0.14 * Math.sin(s * 4.3);
          const wetSand = between(-0.42, -0.16, out + 0.07 * Math.sin(s * 2.9));
          const [dry, damp] = COLOURS.beach;
          const sandy = between(-1.95, -1.5, out + tongue) * (river.exists ? between(0.05, -0.25, river.wetAt(px, pz)) || between(-1.1, -0.7, out) : 1);
          const grain = randomAt(seed, Math.round(at[0] * 5), Math.round(at[2] * 5), 531);
          const stone = mixHex(mixHex(pick(palettes.own.rock, slow * 0.99), 0xd8b8a4, 0.32), 0xffffff, grain * 0.14); // smooth, warm granite
          const sand = mixHex(mixHex(dry, 0xdcc48e, randomAt(seed, Math.round(at[0] * 5), Math.round(at[2] * 5), 503) * 0.6), damp, wetSand);
          // By way of withered grass: green mixed with sand would shine like neon.
          hex = sandy < 0.5 ? mixHex(hex, 0x8f8a52, sandy * 2) : mixHex(0x8f8a52, sand, sandy * 2 - 1);
          if (islands) {
            const wetRock = mixHex(stone, 0x4a4f4c, 0.62 * between(-0.2, 0.02, out));
            if (isle && isle.deep > -1.2) { // an island: bare at the water, grass and heather in the middle
              dome = sea.domeAt(at[0], at[2]);
              const bush = between(0.42, 0.72, isle.deep + 0.3 * (grain - 0.5) + 0.12 * Math.sin(px * 2.3 + pz * 1.7));
              hex = mixHex(wetRock, mixHex(colourOf('grass', shades), 0x7c8a4e, 0.35), isle.islet[2] > 1 ? bush : bush * 0.4);
            } else if (sandy > 0) hex = mixHex(hex, wetRock, skerryAt(s) * sandy);
          }
          // Above a cliff the turf goes right to its edge. Below it lie wet stones instead of sand.
          if (lifted) {
            const cliffy = between(0.05, 0.5, lift);
            grassy = mixHex(hex, mixHex(top, 0x8a8a6c, between(-0.7, 0, cut) * grain * 0.7), cliffy);
            hex = mixHex(hex, mixHex(0xdcd8c9, 0x8f9891, grain * 0.55 + 0.3 * wetSand), cliffy); // pale shingle
          }
        }
        const [along, across, flows] = river.exists && wet > -0.3 ? river.stream(at[0], at[2]) : [0, 0, 0]; // where it really lies, so that the current runs smoothly
        // The same step as aside in the water of materials.js. Where two rivers meet it could jump.
        const next = flows ? river.stream(at[0] - 0.12, at[2] + 0.088) : [along, across];
        const beside = [next[0] - along, next[1] - across].map((step) => (Math.abs(step) < 0.4 ? step : 0));
        return {
          look: lookOfWater(gloom, saltAt(sea, px, pz)), beside, current: river.exists ? Math.max(0, river.wetAt(at[0], at[2]) / WET + 2) : 0,
          stream: pulled ?? [along, across, flows * between(-0.3, 0, river.wetAt(px, pz)) * between(1.6, 0, sea.inside(at[0], at[2]))],
          cut, wet, at: [at[0], sloped(at[1], wet) - dip + dome, at[2]], level: [at[0], LAND.waterLevel - dip, at[2]], deep,
          hex, shore, lift, grassy,
        };
      });
      const part = (p, q, r, shade) => {
        if (lifted) {
          // Up on the cliff, and down at the water. The wall between them is drawn by itself.
          for (const [corners, wetToo] of [[[p, q, r].map(above), false], [[p, q, r].map(below), true]]) {
            const left = outside(corners);
            for (let i = 2; i < left.length; i++) piece(left[0], left[i - 1], left[i], shade, wetToo);
          }
          bankAt([p, q, r]);
          return;
        }
        if (Math.max(p.cut, q.cut, r.cut) > 0) {
          const left = outside([p, q, r]);
          for (let i = 2; i < left.length; i++) piece(left[0], left[i - 1], left[i], shade);
          return;
        }
        piece(p, q, r, shade);
      };
      // Closes the step between the two, exactly along the line where the ground was split. So there
      // is never a gap, also where the rock in front of it has not begun yet, or is just too low.
      const bankAt = (corners) => {
        const line = corners.flatMap((p, i) => {
          const q = corners[(i + 1) % 3];
          if (p.cut > 0 === q.cut > 0) return [];
          const t = p.cut / (p.cut - q.cut);
          return [{ at: mixAt(p.at, q.at, t), lift: p.lift + (q.lift - p.lift) * t, hex: mixHex(p.hex, q.hex, t), grassy: mixHex(p.grassy, q.grassy, t) }];
        });
        if (line.length < 2 || Math.max(line[0].lift, line[1].lift) < 0.002) return;
        let [s, t] = line;
        const inner = corners.find(({ cut }) => cut <= 0).at;
        // The side that faces the water.
        if ((t.at[2] - s.at[2]) * (inner[0] - s.at[0]) - (t.at[0] - s.at[0]) * (inner[2] - s.at[2]) > 0) [s, t] = [t, s];
        // The rock stands in front of it. What shows above that is turf.
        const hex = mixHex(s.hex, s.grassy, between(0.05, 0.25, Math.min(s.lift, t.lift)));
        const high = ({ at, lift }) => [at[0], at[1] + lift, at[2]];
        walls.add(high(s), s.at, t.at, hex);
        walls.add(high(s), t.at, high(t), hex);
      };
      const piece = (p, q, r, shade, wetToo = true) => {
        const wettest = Math.max(p.wet, q.wet, r.wet);
        if (Math.min(p.wet, q.wet, r.wet) < 0.16) ground.blend([p.at, q.at, r.at], [p.hex, q.hex, r.hex], shade);
        if (wettest < -0.1 || !wetToo) return;
        water.blend([p.level, q.level, r.level], [p.deep, q.deep, r.deep], 1, [p.look, q.look, r.look]);
        water.wets.push(p.wet, q.wet, r.wet);
        water.streams.push(...p.stream, ...q.stream, ...r.stream);
        if (river.exists) water.besides.push(...p.beside, ...q.beside, ...r.beside);
        if (river.exists) water.currents.push(p.current, q.current, r.current);
        if (sea.exists) for (const { shore } of [p, q, r]) water.seas.push(...(shore ?? [-9, 0, 0, 1]));
      };
      for (let i = 0; i < PARTS; i++) {
        for (let j = 0; j < PARTS; j++) {
          const first = j * (PARTS + 1) + i;
          const [na, nb, nc, nd] = [net[first], net[first + 1], net[first + PARTS + 2], net[first + PARTS + 1]];
          part(na, nd, nc, j >= i ? 1 : 0.97);
          part(na, nc, nb, j > i ? 1 : 0.97);
        }
      }
    }

    // Corner places in the same order as `points`, to find each side's ends.
    const places = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]];
    const way = net && river.exists ? river.wayAt(x, z) : 0;
    SIDES.forEach(([dx, dz], side) => {
      const next = (side + 1) % 4;
      const [p, q] = [points[side], points[next]];
      if (isShown(x + dx, z + dz)) return;
      const [p2, q2] = [foot(p, ...places[side]), foot(q, ...places[next])];
      const rocks = between(1.1, 1.7, Math.max(p[1] - p2[1], q[1] - q2[1])); // the rock around the rift
      const soil = salt ? mixHex(COLOURS.seaBed, 0x000000, randomAt(seed, x, z, 6 + side) * 0.15) : mixHex(colourOf('soil', randomAt(seed, x, z, 6 + side)), pick(GREYS, randomAt(seed, x, z, 6 + side)), rocks);
      const turf = colourOf('turf', shades);
      if (net) {
        // The river runs over the edge here: the soil follows its bed, and the water falls.
        const row = PARTS + 1;
        const edge = Array.from({ length: row }, (_, i) => net[[i, i * row + PARTS, PARTS * row + PARTS - i, (PARTS - i) * row][side]]);
        // The sea runs over on the sides that we see. A river may also come in here instead.
        // While new sea is still on its way, the old edge keeps its waterfall. How far along it a
        // place is, is then measured across the screen.
        const waits = salt && tileAt(x + dx, z + dz) && dx + dz > 0;
        const overSea = waits ? { begin: (p[2] - p[0]) * 0.71, long: (q[2] - q[0] - p[2] + p[0]) * 0.71 } : salt ? edgePiece(x, z, side) : null;
        const leaves = salt ? overSea : Math.cos(way) * dx + Math.sin(way) * dz > 0.12;
        const mix = (from, to, share) => from.map((value, n) => value + (to[n] - value) * share);
        const strips = Array.from({ length: PARTS }, (_, i) => [i, edge[i], edge[i + 1]]);
        for (let [i, s, t] of lifted ? strips.flatMap(([n, from, to]) => [[n, above(from), above(to)], [n, below(from), below(to)]]) : strips) {
          if (s.cut > 0 && t.cut > 0) continue; // the rift is open here
          if (s.cut > 0) s = mixSpot(s, t, s.cut / (s.cut - t.cut));
          else if (t.cut > 0) t = mixSpot(t, s, t.cut / (t.cut - s.cut));
          const [low, lower] = [mix(p2, q2, i / PARTS), mix(p2, q2, (i + 1) / PARTS)];
          const [s1, t1] = [lowered(s.at, s.at[1] - 0.16), lowered(t.at, t.at[1] - 0.16)];
          const rim = salt ? soil : Math.max(s.wet, t.wet) > -0.1 ? COLOURS.bank : kind === 'beach' ? COLOURS.beach[1] : turf;
          ground.add(s.at, t.at, t1, rim);
          ground.add(s.at, t1, s1, rim);
          ground.add(s1, t1, lower, soil);
          ground.add(s1, lower, low, soil, 0.93);
          if (Math.max(s.wet, t.wet) < 0.02) continue;
          if (!leaves || look.move < 0.05) {
            // Closes the opening between the water and its bed.
            const [s2, t2] = [s, t].map(({ at, level }) => [at[0], Math.max(at[1], level[1] + 0.01), at[2]]);
            ground.blend([s2, t2, t.at], [s.deep, t.deep, t.deep], 0.8);
            ground.blend([s2, t.at, s.at], [s.deep, t.deep, s.deep], 0.8);
            continue;
          }
          // It shoots out a little, and ends in spray far below.
          const DROPS = salt ? 6 : 5;
          const [shoots, deep] = salt ? [0.26, 2.9] : [0.38, 2.3];
          const [o, o2] = [outward(...places[side]), outward(...places[next])]; // shared by neighbouring sides, so that no strand comes loose
          const ways = new Map([[s, i], [t, i + 1]].map(([at, n]) => [at, mix(o, o2, n / PARTS)]));
          const drop = (at, share) => { const { level, wet } = at; const [wx, wz] = ways.get(at); const far = shoots * Math.sqrt(share) - (salt ? 0.012 : 0.03); return [level[0] + wx * far, level[1] + (salt ? 0.005 : 0.02) - deep * share, level[2] + wz * far, wet]; };
          const hexAt = (at, share) => (salt ? mixHex(at.deep, mixHex(...COLOURS.seaFall, share), between(0, 0.22, share)) : mixHex(...COLOURS.fall, share));
          for (let n = 0; n < DROPS; n++) {
            const [a0, b0, a1, b1] = [drop(s, n / DROPS), drop(t, n / DROPS), drop(s, (n + 1) / DROPS), drop(t, (n + 1) / DROPS)];
            const [ha, hb, ha1, hb1] = [hexAt(s, n / DROPS), hexAt(t, n / DROPS), hexAt(s, (n + 1) / DROPS), hexAt(t, (n + 1) / DROPS)];
            falls.blend([a0, b0, b1].map((at) => at.slice(0, 3)), [ha, hb, hb1], 1, [s.look, t.look, t.look]);
            falls.blend([a0, b1, a1].map((at) => at.slice(0, 3)), [ha, hb1, ha1], 1, [s.look, t.look, s.look]);
            falls.wets.push(a0[3], b0[3], b1[3], a0[3], b1[3], a1[3]);
            // Along the sea the streaks run on from tile to tile, and from those on the water.
            const across = salt ? overSea.begin + 100 + overSea.long * i / PARTS : (i + side * 20) / PARTS;
            const next = across + (salt ? overSea.long : 1) / PARTS;
            const sort = salt ? 2 : 1;
            falls.streams.push(n / DROPS, across, sort, n / DROPS, next, sort, (n + 1) / DROPS, next, sort, n / DROPS, across, sort, (n + 1) / DROPS, next, sort, (n + 1) / DROPS, across, sort);
          }
        }
        return;
      }
      const [p1, q1] = [lowered(p, p[1] - 0.16), lowered(q, q[1] - 0.16)];
      ground.add(p, q, q1, turf);
      ground.add(p, q1, p1, turf);
      ground.add(p1, q1, q2, soil);
      ground.add(p1, q2, p2, soil, 0.93);
    });
  }

  const group = new THREE.Group();
  const land = ground.mesh(materials.ground);
  land.castShadow = true;
  land.customDepthMaterial = materials.groundShadow;
  land.receiveShadow = true;
  group.add(land);
  if (walls.positions.length) {
    // The land above casts their shadow. If they did so themselves, they would be striped by it.
    const rock = walls.mesh(materials.ground);
    rock.receiveShadow = true;
    group.add(rock);
  }
  if (water.positions.length) {
    const surface = water.mesh(materials.water);
    surface.receiveShadow = true;
    group.add(surface);
  }
  if (falls.positions.length) group.add(falls.mesh(materials.falls));
  return group;
}

// Country roads: two wheel tracks with grass between them.
function drawRoads({ roadLines, groundAt }, tiles, materials) {
  const strips = new Triangles();
  for (const tile of tiles) {
    strips.look = STAGE_LOOK[tile.stage];
    strips.home = [tile.x, tile.z];
    const lines = roadLines(tile);
    const wide = tile.lane ? 0.7 : 1; // lanes to farms are narrower
    lines.forEach((line, n) => {
      // Where roads meet, the tracks run together.
      const bands = lines.length === 1
        ? [[-0.23, -0.05, COLOURS.road], [-0.05, 0.05, COLOURS.roadMiddle], [0.05, 0.23, COLOURS.road]]
        : [[-0.23, 0, COLOURS.road], [0, 0.23, COLOURS.road]];
      const place = ({ x, z, along: [dx, dz] }, side) => {
        const [px, pz] = [x - dz * side * wide, z + dx * side * wide];
        return [px, groundAt(px, pz) + 0.02 + n * 0.001, pz];
      };
      for (let i = 0; i < line.length - 1; i++) {
        for (const [left, right, hex] of bands) {
          const [a, b, c, d] = [place(line[i], left), place(line[i], right), place(line[i + 1], right), place(line[i + 1], left)];
          strips.add(a, b, c, hex);
          strips.add(a, c, d, hex);
        }
      }
    });
  }
  if (!strips.positions.length) return new THREE.Group();
  const mesh = strips.mesh(materials.road);
  // Lit like the flat ground around it, whichever way the strips are turned.
  const { normal } = mesh.geometry.attributes;
  for (let i = 0; i < normal.count; i++) if (normal.getY(i) < 0) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  mesh.receiveShadow = true;
  return mesh;
}

const helper = new THREE.Object3D();
function placeProp(mesh, index, prop, size = 1) {
  const { x, y, z, turn } = prop.live ?? prop; // animals walk about
  // A new island rises out of the land while it grows.
  helper.position.set(x, y - 0.02 - (prop.floats ?? 0) * (1 - Math.min(1, size)), z);
  helper.rotation.set(0, turn, 0);
  helper.scale.set(...prop.stretch).multiplyScalar(prop.scale * size);
  helper.updateMatrix();
  if (prop.rise) helper.matrix.elements[1] += prop.rise * helper.scale.x; // slanted, not turned: posts stay upright
  mesh.setMatrixAt(index, helper.matrix);
}

// Animals are placed again for every picture. `pose` tells the graphics chip how
// far the legs swing, how low the head is, and how far the animal has lain down.
const grazing = new Set(); // every mesh of animals being shown
function moveAnimals(mesh) {
  const { animals, size = 1 } = mesh.userData;
  const { pose } = mesh.geometry.attributes;
  animals.forEach((prop, i) => {
    const { phase, stride, head, down, pose: sails } = prop.live;
    placeProp(mesh, i, prop, size);
    if (sails) pose.setXYZW(i, ...sails); // a boat, see boats.js
    else pose.setXYZW(i, Math.sin(phase) * stride, head, down, 0);
  });
  mesh.instanceMatrix.needsUpdate = true;
  pose.needsUpdate = true;
}

// One shape drawn many times, which is cheap for phones.
function drawProps(props, materials) {
  const groups = new Map();
  for (const prop of props) {
    const key = `${prop.model}|${prop.stage}|${prop.live ? 1 : 0}`; // those that move by themselves apart
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(prop);
  }
  const group = new THREE.Group();
  const colour = new THREE.Color();
  for (const list of groups.values()) {
    const { model, stage } = list[0];
    const mesh = new THREE.InstancedMesh(list[0].live ? modelShape(model).clone() : modelShape(model), materials.models[stage], list.length);
    list.forEach((prop, i) => {
      placeProp(mesh, i, prop);
      mesh.setColorAt(i, colour.setHex(prop.colour).multiplyScalar(prop.shade));
    });
    mesh.castShadow = !list[0].berth && !['crack', 'stalks', 'blooms', 'cow', 'sheep', 'heather', 'cosmos', 'daisy', 'fern', 'tulip', 'cottongrass', 'flax', 'lily', 'marram', 'shell'].includes(model);
    mesh.customDepthMaterial = materials.shadow;
    mesh.receiveShadow = !['tuft', 'flower', 'flower-spring', 'poppy', 'sunflower', 'weed', 'heather', 'cosmos', 'daisy', 'fern', 'tulip', 'cottongrass', 'flax', 'marram'].includes(model);
    mesh.userData.props = list;
    if (list[0].live) {
      mesh.geometry.setAttribute('pose', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4));
      mesh.userData.animals = list;
      mesh.frustumCulled = false;
      grazing.add(mesh);
      moveAnimals(mesh);
    }
    group.add(mesh);
  }
  return group;
}

const LIGHTS = ['campfire', 'tent', 'tent-ridge', 'tent-round', 'lamp', 'clocktower', 'hall', 'windmill'];
function drawSmokeAndGlow(props, materials) {
  const group = new THREE.Group();
  const homes = props.filter((p) => modelShape(p.model).userData.chimney);
  const matrix = new THREE.Matrix4();
  const top = new THREE.Vector3();
  const puffs = homes.flatMap((home) => {
    const count = STAGE_LOOK[home.stage].puffs;
    top.set(...modelShape(home.model).userData.chimney)
      .multiply(helper.scale.set(...home.stretch)).multiplyScalar(home.scale)
      .applyAxisAngle(THREE.Object3D.DEFAULT_UP, home.turn);
    return Array.from({ length: count }, (_, i) => {
      matrix.makeTranslation(home.x + top.x, home.y + top.y, home.z + top.z);
      matrix.elements[0] = i / count + (home.shade * 37) % 1; // the puff's starting age
      return matrix.clone();
    });
  });
  if (puffs.length) {
    const smoke = new THREE.InstancedMesh(smokeShape, materials.smoke, puffs.length);
    puffs.forEach((puff, i) => smoke.setMatrixAt(i, puff));
    smoke.frustumCulled = false;
    group.add(smoke);
  }

  const lights = props.filter((p) => STAGE_LOOK[p.stage].light > 0
    && (LIGHTS.includes(p.model) || homes.includes(p)));
  const atHome = lights.filter((p) => homes.includes(p));
  const always = lights.filter((p) => !homes.includes(p));
  for (const [list, material] of [[atHome, materials.homeGlow], [always, materials.glow]]) {
    if (!list.length) continue;
    const glow = new THREE.InstancedMesh(glowShape, material, list.length);
    const strength = new THREE.Color();
    list.forEach((light, i) => {
      const reach = { campfire: 1.7, tent: 0.6, 'tent-ridge': 0.6, 'tent-round': 0.6, lamp: 0.75, clocktower: 1.3, hall: 1.1 }[light.model] ?? 0.85;
      helper.position.set(light.x, light.y + 0.1, light.z);
      helper.rotation.set(0, 0, 0);
      helper.scale.set(reach, 1, reach);
      helper.updateMatrix();
      glow.setMatrixAt(i, helper.matrix);
      glow.setColorAt(i, strength.setScalar(STAGE_LOOK[light.stage].light * (material === materials.glow ? 1 : 0.4 + (light.shade * 53) % 1 * 0.6)));
    });
    group.add(glow);
  }

  const shining = props.filter((p) => p.shine && STAGE_LOOK[p.stage].light > 0);
  if (shining.length) {
    const glow = new THREE.InstancedMesh(paleGlowShape, materials.pulse, shining.length);
    const colour = new THREE.Color();
    shining.forEach(({ x, y, z, shine, shineY = y, stage }, i) => {
      helper.position.set(x, shineY + 0.05, z);
      helper.rotation.set(0, 0, 0);
      helper.scale.set(1.8, 1, 1.8);
      helper.updateMatrix();
      glow.setMatrixAt(i, helper.matrix);
      glow.setColorAt(i, colour.setHex(shine).multiplyScalar(STAGE_LOOK[stage].light));
    });
    group.add(glow);
  }
  return group;
}

// Sparks waiting all over the land for the circle to reach them.
function drawSparks({ seed, tiles, cornersOf }, material, power) {
  const perTile = Math.min(SHOW.sparksPerTile, SHOW.sparksMost / tiles.size) * power;
  const places = [];
  for (const { x, z } of tiles.values()) {
    const count = Math.floor(perTile + randomAt(seed, x, z, 60));
    const height = cornersOf(x, z).reduce((sum, corner) => sum + corner[1], 0) / 4;
    for (let i = 0; i < count; i++) {
      places.push([x - 0.5 + randomAt(seed, x, z, 61 + i * 4), height, z - 0.5 + randomAt(seed, x, z, 62 + i * 4),
        randomAt(seed, x, z, 63 + i * 4), randomAt(seed, x, z, 64 + i * 4)]);
    }
  }
  const mesh = new THREE.InstancedMesh(sparkShape, material, places.length);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  places.forEach(([x, y, z, luck, shade], i) => {
    matrix.makeTranslation(x, y, z);
    matrix.elements[0] = luck;
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour.setHex(pick(COLOURS.spark, shade)));
  });
  mesh.frustumCulled = false;
  return mesh;
}

// Frees the graphics memory of shapes that belong to one drawing only.
function discard(group) {
  group.removeFromParent();
  group.traverse((part) => {
    if (grazing.delete(part)) part.geometry.dispose();
    if (part.isInstancedMesh) part.dispose();
    else if (part.isMesh || part.isPoints) part.geometry.dispose();
  });
}

const easeOut = (t) => 1 - (1 - t) ** 3;
const overshoot = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const progress = (now, start, length) => Math.min(1, Math.max(0, (now - start) / length));

const middleOf = (parts) => ({
  x: parts.reduce((sum, p) => sum + p.x, 0) / parts.length,
  z: parts.reduce((sum, p) => sum + p.z, 0) / parts.length,
});

const STAGES = Object.keys(STAGE_LOOK); // from healthy to ruins

// Compares two landscapes: did places get better or worse, and by how many stages?
function compareStages(before, after) {
  const better = [];
  let worse = 0;
  let most = 0;
  for (const { x, z, stage } of before.tiles.values()) {
    const now = after.tileAt(x, z);
    const change = now ? STAGES.indexOf(now.stage) - STAGES.indexOf(stage) : 1;
    if (change < 0) better.push(now);
    if (change > 0) worse++;
    most = Math.max(most, -change);
  }
  return { changed: better.length + worse > 0, recovering: better.length > worse, most, better };
}

export function createLand(scene, seed, nature) {
  const herd = createHerd();
  const fleet = createFleet();
  const plain = createMaterials(); // for growth being animated
  const sparks = createSparkMaterial();
  // Finished drawings take turns with these, so an old and a new one can overlap.
  const sets = [createMaterials(), createMaterials()];
  let current = null; // the landscape being shown
  let drawn = null;   // the finished part of the drawing, with its materials
  let show = null;    // what is being animated

  function drawAll(landscape, isTileShown = () => true, isPropShown = () => true, isRoadShown = () => true) {
    const materials = drawn?.materials === sets[0] ? sets[1] : sets[0];
    materials.clearWave();
    materials.setRoofs(landscape.roofs);
    materials.setLeaves(drawLeaves(landscape));
    materials.setStones(drawStones(landscape), landscape.sea.out, landscape.sea.plan?.inlet ? 1 : landscape.sea.plan?.coast === 'islands' ? -1 : 0);
    const group = new THREE.Group();
    const shown = (x, z) => landscape.tileAt(x, z) !== undefined && isTileShown(x, z);
    const props = landscape.props.filter(isPropShown);
    group.add(
      drawGround(landscape, [...landscape.tiles.values()].filter(({ x, z }) => isTileShown(x, z)), shown, materials),
      drawRoads(landscape, landscape.roads.filter(isRoadShown), materials),
      drawProps(props, materials),
      drawSmokeAndGlow(props, materials),
      drawFireflies(landscape),
      drawMist(landscape, shown),
    );
    scene.add(group);
    return { group, materials };
  }

  function replaceDrawing(next) {
    if (drawn) discard(drawn.group);
    drawn = next;
  }

  // Ends the animation, leaving the drawing as it was last built.
  function stopShow() {
    if (!show) return;
    discard(show.group);
    if (show.wave) {
      discard(show.wave.old.group);
      show.wave.fade?.picture.dispose();
    }
    drawn.materials.clearWave();
    show = null;
  }

  // Shows what has changed. Returns the middle of the new growth if it is
  // being animated, or null if there is nowhere to look.
  function update(things, cleared, animate) {
    const before = current;
    current = createLandscape(seed, things, cleared, nature);
    plain.setRoofs(current.roofs);
    plain.setLeaves(drawLeaves(current));
    plain.setStones(drawStones(current), current.sea.out);
    herd.settle(current);
    fleet.settle(current);
    stopShow();
    if (!animate || !before) {
      replaceDrawing(drawAll(current));
      return null;
    }

    const { changed, recovering, most, better } = compareStages(before, current);
    // Where only a part of the land comes back, that is what there is to see.
    const isPartly = recovering && better.length < before.tiles.size * 0.6;
    // New growth, as opposed to old things that only look different now.
    const oldProps = new Set(before.props.map((p) => p.key));
    const newTiles = [...current.tiles.values()].filter(({ x, z }) => !before.tileAt(x, z));
    // Grass that a growing lake has covered.
    const flooded = [...current.tiles.values()].filter(({ x, z, kind }) => {
      const was = before.tileAt(x, z);
      return kind === 'water' && was && !isWater(was);
    });
    // The banks around it get a new shape too.
    const hasLake = (landscape, x, z) => landscape.tileAt(x, z)?.kind === 'water';
    const NEAR = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [dx, dz]));
    const banks = [...current.tiles.values()].filter(({ x, z }) => before.tileAt(x, z) && current.shoreOf(x, z)
      && !flooded.some((tile) => tile.x === x && tile.z === z)
      && NEAR.some(([dx, dz]) => hasLake(current, x + dx, z + dz) !== hasLake(before, x + dx, z + dz)));
    // Grass that a mountain or a giant wood has spread over.
    const spread = [...current.tiles.values()].filter(({ x, z, kind }) => (kind === 'mountain' || kind === 'oldwood')
      && before.tileAt(x, z) && before.tileAt(x, z).kind !== kind);
    const newRoads = current.roads.filter(({ x, z }) => !before.tileAt(x, z)?.road);
    const ploughed = [...current.tiles.values()].filter(({ x, z, kind }) => {
      const was = before.tileAt(x, z);
      return kind === 'field' && was && was.kind !== 'field';
    });
    const newProps = current.props.filter((p) => {
      const was = before.tileAt(...p.home);
      if (!was || (p.grownOn && !before.dates.has(p.grownOn))) return true;
      return !oldProps.has(p.key) && was.stage === p.stage;
    });
    // Anomalies come last, for the finest moment.
    const strange = newProps.filter((p) => p.floats || p.shine);
    const big = [...newProps.filter((p) => !p.small && !strange.includes(p)), ...strange];
    const small = newProps.filter((p) => p.small);
    const growing = spread.length > 0 || big.length > 0 || newTiles.length > 0 || flooded.length > 0 || newRoads.length > 0;
    if (!growing && !changed) {
      replaceDrawing(drawAll(current));
      return null;
    }

    // Mountains that rise higher because new ones have joined them.
    const changedKind = new Set(spread);
    const rising = !growing || changed ? [] : [...current.tiles.values()].filter((tile) => {
      const { x, z, kind } = tile;
      if (before.shoreOf(x, z) || current.shoreOf(x, z)) return false;
      if (changedKind.has(tile)) return true;
      if (kind !== 'mountain' || !before.tileAt(x, z)) return false;
      const was = before.cornersOf(x, z);
      return current.cornersOf(x, z).some((corner, i) => Math.abs(corner[1] - was[i][1]) > 0.01);
    });
    const lifted = new Set(rising.map(({ x, z }) => `${x},${z}`));
    const hidden = new Set(newProps);
    const carried = lifted.size ? current.props.filter((p) => !hidden.has(p) && lifted.has(String(p.home))) : [];
    for (const prop of carried) hidden.add(prop);
    const laid = new Set(newRoads);
    const next = growing
      ? drawAll(current, (x, z) => before.tileAt(x, z) !== undefined && !lifted.has(`${x},${z}`), (p) => !hidden.has(p), (tile) => !laid.has(tile))
      : drawAll(current);
    const watched = growing ? middleOf(strange.length ? strange : big.length ? big : [...newTiles, ...flooded, ...spread, ...newRoads]) : null;

    let wave = null;
    if (changed) {
      const start = growing ? SHOW.glideSeconds : 0.1;
      if (recovering) {
        // Recovery spreads in a circle from the new growth, or only over the part that comes back.
        const from = (isPartly ? middleOf(better) : watched) ?? { x: 0, z: 0 };
        const reach = isPartly ? Math.max(5, ...better.map(({ x, z }) => Math.hypot(x - from.x, z - from.z))) + 4 // the water around it changes too
          : Math.max(before.radius, current.radius) + Math.hypot(from.x, from.z) + 1;
        const speed = reach / SHOW.waveSeconds;
        wave = {
          old: drawn, start, from, speed, fadesAt: isPartly ? reach : Infinity,
          // From ruins to healthy is the grandest; one stage is gentler.
          power: 0.25 + 0.75 * (most / (STAGES.length - 1)),
          width: Math.max(SHOW.frontWidth, speed * SHOW.frontSeconds),
          seconds: SHOW.waveSeconds + SHOW.sparkSeconds, // until the last sparks are gone
        };
      } else {
        // Decay fades one patch after another, the newest first.
        const { seconds, startOf } = planFade(before, current);
        wave = { old: drawn, start, seconds, fade: { picture: drawStarts([...before.tiles.values()], startOf) } };
      }
      drawn = next;
    } else {
      replaceDrawing(next);
    }

    const group = new THREE.Group();
    if (wave?.power) group.add(drawSparks(isPartly ? { ...current, tiles: new Map(better.map((tile) => [`${tile.x},${tile.z}`, tile])) } : current, sparks.material, wave.power));
    let lift = null;
    if (rising.length) {
      // Both shapes have the same corners in the same order, so one can turn into the other.
      const drawingOf = (landscape) => drawGround(landscape, rising.map(({ x, z }) => landscape.tileAt(x, z)), () => true, plain);
      const ground = drawingOf(current);
      const [from, to] = [drawingOf(before), ground].map((drawing) => ['position', 'color'].map((name) => drawing.children[0].geometry.attributes[name].array.slice()));
      const stones = drawProps(carried, plain);
      group.add(ground, stones);
      lift = { geometry: ground.children[0].geometry, from, to, stones, heights: new Map(carried.map((p) => [p, before.heightAt(p.x, p.z) - current.heightAt(p.x, p.z)])) };
    }
    const tileGap = Math.min(0.12, SHOW.risingFor / Math.max(1, newTiles.length + flooded.length));
    const tiles = newTiles.map((tile, i) => {
      // Sides stay visible while rising, except beside water, which lies lower.
      const besideWater = (x, z) => {
        const other = current.tileAt(x, z);
        return other !== undefined && Boolean(current.shoreOf(x, z) && current.shoreOf(tile.x, tile.z));
      };
      const mesh = drawGround(current, [tile], besideWater, plain);
      mesh.visible = false;
      group.add(mesh);
      return { mesh, start: SHOW.glideSeconds + i * tileGap };
    });
    // The water is already there; the old grass on top of it sinks away.
    // The same goes for fields, where the grass first lies just above the soil.
    const sinking = [...flooded, ...banks, ...ploughed].map(({ x, z }, i) => {
      const mesh = drawGround(before, [before.tileAt(x, z)], () => true, plain);
      const above = i < flooded.length ? 0 : i < flooded.length + banks.length ? 0.006 : 0.012;
      mesh.position.y = above;
      group.add(mesh);
      return { mesh, above, start: SHOW.glideSeconds + (i < flooded.length ? i : i < flooded.length + banks.length ? flooded.length / 2 : i - banks.length) * tileGap };
    });
    // The old edge of the land stays until the new land beside it rises.
    const moved = (a, b) => a.some((corner, i) => Math.hypot(corner[0] - b[i][0], corner[2] - b[i][2]) > 0.03);
    const busy = new Set([...flooded, ...banks, ...ploughed, ...spread, ...rising].map(({ x, z }) => `${x},${z}`));
    if (newTiles.length) {
      for (const { x, z, kind } of current.tiles.values()) {
        const was = before.tileAt(x, z);
        if (!was || kind === 'sea' || busy.has(`${x},${z}`) || !moved(current.cornersOf(x, z), before.cornersOf(x, z))) continue;
        const mesh = drawGround(before, [was], (tx, tz) => before.tileAt(tx, tz) !== undefined, plain);
        mesh.position.y = 0.006;
        group.add(mesh);
        sinking.push({ mesh, above: 0.006, start: SHOW.glideSeconds });
      }
    }
    const moving = newTiles.length + flooded.length;
    const landed = SHOW.glideSeconds + moving * tileGap + (moving ? SHOW.riseSeconds * 0.6 : 0);
    // A new road is laid from one end to the other.
    const roads = newRoads.map((tile, i) => {
      const mesh = drawRoads(current, [tile], plain);
      mesh.visible = false;
      group.add(mesh);
      return { mesh, start: landed + i * Math.min(0.15, SHOW.roadFor / newRoads.length) };
    });
    const secondsFor = (prop) => (prop.floats || prop.shine ? ANOMALIES.riseSeconds : SHOW.popSeconds);
    const gap = Math.min(0.35, SHOW.poppingFor / Math.max(1, big.length));
    const props = !growing ? [] : [
      ...small.map((prop, i) => ({ prop, start: landed + (i / small.length) * 0.5 })),
      ...big.map((prop, i) => ({ prop, start: landed + 0.2 + i * gap })),
    ].map(({ prop, start }) => {
      const mesh = drawProps([prop], plain);
      mesh.visible = false;
      group.add(mesh);
      return { mesh, prop, start, length: secondsFor(prop) };
    });
    // A building that makes way for a larger one stays until its turn comes.
    const spotOf = (p) => `${p.x},${p.z}`;
    const wasThere = new Map(before.props.filter((p) => !p.small).map((p) => [spotOf(p), p]));
    const leaving = props.filter(({ prop }) => !prop.small && wasThere.has(spotOf(prop))).map(({ prop, start }) => {
      const mesh = drawProps([wasThere.get(spotOf(prop))], plain);
      group.add(mesh);
      return { mesh, start };
    });
    scene.add(group);
    const end = Math.max(
      wave ? wave.start + wave.seconds : 0,
      lift ? SHOW.glideSeconds + SHOW.liftSeconds : 0,
      ...[...tiles, ...sinking, ...roads, ...props].map((part) => part.start + (part.length ?? SHOW.riseSeconds)),
    ) + 0.1;
    show = { group, tiles, sinking, roads, props, leaving, wave, lift, end, growing, began: performance.now() };
    if (wave) moveWave(0);
    if (lift) moveLift(0);

    if (!watched) return null;
    if (isPartly) return { ...middleOf(better), recovering: true };
    // Something high up is seen further back, so the view moves there to have it in the middle.
    const high = Math.max(0, ...strange.map((p) => p.floats ?? 0)) * 1.1;
    return { x: watched.x - high, z: watched.z - high, recovering: changed && recovering };
  }

  function moveWave(now) {
    const { old, start, seconds, from, speed, width, fade, fadesAt } = show.wave;
    const passed = progress(now, start, seconds) * seconds;
    if (fade) {
      drawn.materials.setFade(fade.picture, passed, 1);
      old.materials.setFade(fade.picture, passed, -1);
    } else {
      // Past the part that comes back, the edge of the circle dies away over the land that still sleeps.
      const power = show.wave.power * (1 - progress(speed * passed, fadesAt, 3));
      drawn.materials.setWave(from.x, from.z, speed * passed, 1, width, power);
      old.materials.setWave(from.x, from.z, speed * passed, -1, width, power);
      sparks.set(from.x, from.z, speed * passed, speed);
    }
  }

  // `t` goes from 0, the old height, to 1.
  function moveLift(t) {
    const { geometry, from, to, stones, heights } = show.lift;
    const share = t * t * (3 - 2 * t);
    ['position', 'color'].forEach((name, n) => {
      const attribute = geometry.attributes[name];
      for (let i = 0; i < attribute.array.length; i++) attribute.array[i] = from[n][i] + (to[n][i] - from[n][i]) * share;
      attribute.needsUpdate = true;
    });
    geometry.computeVertexNormals();
    for (const mesh of stones.children) {
      mesh.userData.props.forEach((prop, i) => placeProp(mesh, i, { ...prop, y: prop.y + heights.get(prop) * (1 - share) }));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Called for every picture. Returns true while something is changing.
  function tick(now) {
    if (!show) return false;
    const seconds = (now - show.began) / 1000;
    if (show.wave) moveWave(seconds);
    if (show.lift && seconds < SHOW.glideSeconds + SHOW.liftSeconds + 0.2) moveLift(progress(seconds, SHOW.glideSeconds, SHOW.liftSeconds));
    for (const { mesh, start } of show.tiles) {
      const t = progress(seconds, start, SHOW.riseSeconds);
      mesh.visible = t > 0;
      mesh.position.y = (easeOut(t) - 1) * 2.5;
    }
    for (const { mesh, start } of show.roads) mesh.visible = seconds >= start;
    for (const { mesh, start, above } of show.sinking) {
      const t = progress(seconds, start, SHOW.riseSeconds);
      mesh.visible = t < 1;
      mesh.position.y = above - 0.4 * t * t;
    }
    for (const { mesh, prop, start, length } of show.props) {
      const t = progress(seconds, start, length);
      mesh.visible = t > 0;
      if (t === 0) continue;
      const size = Math.max(0.01, overshoot(t));
      mesh.children[0].userData.size = size;
      placeProp(mesh.children[0], 0, prop, size);
      mesh.children[0].instanceMatrix.needsUpdate = true;
    }
    for (const { mesh, start } of show.leaving) mesh.visible = seconds < start + 0.12;
    if (seconds >= show.end) {
      const { growing } = show;
      stopShow();
      if (growing) replaceDrawing(drawAll(current));
    }
    return true;
  }

  // Lets the animals and the boats live for a moment.
  function live(seconds, night) {
    herd.step(seconds, night);
    fleet.step(seconds, { night, storm: LIFE.wind.value > BOATS.stormFrom, winter: LIFE.year.value >= 3 });
    for (const mesh of grazing) moveAnimals(mesh);
  }

  return { update, tick, live, startle: herd.startle, landscape: () => current, radius: () => current.radius };
}
