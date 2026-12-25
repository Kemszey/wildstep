// Draws the landscape, and shows new growth, decay and recovery as they happen.
import * as THREE from 'three';
import { ANOMALIES, COLOURS, LAND, SHOW, STAGE_LOOK } from './settings.js';
import { randomAt, SIDES } from './world.js';
import { createLandscape, isWater, pick } from './landscape.js';
import { mixHex } from './nature.js';
import { glowShape, modelShape, paleGlowShape, smokeShape, sparkShape } from './models.js';
import { createMaterials, createSparkMaterial, drain, drawStarts, drawStones } from './materials.js';
import { planFade } from './fading.js';
import { createHerd } from './animals.js';
import { drawFireflies } from './fireflies.js';
import { drawMist } from './mist.js';
import { deepAt, GREYS, inwards, wallAt } from './cliffs.js';

class Triangles {
  positions = [];
  colours = [];
  moves = [];
  homes = [];
  wets = []; // for water: how far from the shoreline
  streams = []; // and how far along and across the river, and how strongly it flows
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

  // The same, with a colour for each corner.
  blend(corners, hexes, shade = 1) {
    corners.forEach((corner, i) => {
      this.positions.push(...corner);
      drain(this.colour.setHex(hexes[i]), this.look.drab).multiplyScalar(shade);
      this.colours.push(this.colour.r, this.colour.g, this.colour.b);
      this.moves.push(this.look.move);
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
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }
}

const TOP_COLOURS = {
  grass: 'grass', trees: 'forest', settlement: 'yard', hill: 'slope', field: 'grass',
  mountain: 'slope', oldwood: 'oldwood', marsh: 'marsh', meadow: 'meadow', farm: 'yard', rift: 'grass',
};
// From which height there is bare rock, and snow.
const ROCKY = { hill: [0.5, 1.15], mountain: [1.5, 3.9] };
const PARTS = 5; // a tile with a shoreline is drawn in this many parts each way
const between = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));

// A place part of the way between two others, in everything that is known about them.
const mixAt = (p, q, share) => p.map((value, n) => value + (q[n] - value) * share);
const mixSpot = (p, q, t) => ({
  at: mixAt(p.at, q.at, t), level: mixAt(p.level, q.level, t), stream: mixAt(p.stream, q.stream, t),
  wet: p.wet + (q.wet - p.wet) * t, cut: 0, hex: mixHex(p.hex, q.hex, t), deep: mixHex(p.deep, q.deep, t),
});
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

// The ground of the given tiles: tops, water, and soil where the land ends.
function drawGround(landscape, tiles, isShown, materials) {
  const { seed, tileAt, cornersOf, palettes, shoreOf, river, rift, cliffs, sloped } = landscape;
  const ground = new Triangles();
  const water = new Triangles();
  const falls = new Triangles();

  // The foot of the soil leans in under the land.
  const foot = (corner, x, z) => {
    let [inX, inZ] = [0, 0];
    for (const [tx, tz] of [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]]) {
      if (tileAt(tx, tz)) { inX += tx - x + 0.5; inZ += tz - z + 0.5; }
    }
    const length = Math.hypot(inX, inZ) || 1;
    const deep = Math.max(LAND.soilDepth * (0.7 + randomAt(seed, x, z, 5) * 0.6), rift.rockAt(corner[0], corner[2]));
    return [corner[0] + (inX / length) * 0.35, corner[1] - deep, corner[2] + (inZ / length) * 0.35];
  };
  const lowered = (p, y) => [p[0], y, p[2]];

  for (const { x, z, kind, stage, paved, crop, own } of tiles) {
    // The land's own colours, or the first ones where it is older than its character.
    const colourOf = (name, luck) => (own === 1 ? pick(palettes.own[name], luck)
      : own === 0 ? pick(palettes.old[name], luck) : mixHex(pick(palettes.old[name], luck), pick(palettes.own[name], luck), own));
    ground.look = STAGE_LOOK[stage];
    water.look = STAGE_LOOK[stage];
    ground.home = [x, z];
    water.home = [x, z];
    falls.look = STAGE_LOOK[stage];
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
    if (pieces) drawCliffs(landscape, pieces, ground, falls, mixHex(colourOf('grass', 0.3), 0x5d8a34, 0.4), palettes.own.rock, STAGE_LOOK[stage].move > 0);
    let net = null;
    if (!wetness && !rift.near(x, z)) {
      ground.add(a, d, c, topColour((a[1] + d[1] + c[1]) / 3));
      ground.add(a, c, b, topColour((a[1] + c[1] + b[1]) / 3), 0.97);
    } else {
      // Beside water the ground is a fine net that slopes down to its bed, and the water
      // is another net, which the waves can move.
      const mud = { weeds: COLOURS.mud, ruins: COLOURS.dryMud }[stage];
      const top = isWater({ kind }) ? colourOf('grass', shades) : topColour(0);
      net = Array.from({ length: (PARTS + 1) ** 2 }, (_, i) => {
        const [u, v] = [(i % (PARTS + 1)) / PARTS, Math.floor(i / (PARTS + 1)) / PARTS];
        const [from, right, down] = v >= u ? [a, [d, c], [a, d]] : [a, [a, b], [b, c]];
        const at = [0, 1, 2].map((n) => from[n] + (right[1][n] - right[0][n]) * u + (down[1][n] - down[0][n]) * v);
        const wet = wetness ? wetness(u, v) : -1;
        const cut = rift.inside(at[0], at[2]);
        // Towards the rift the grass gets thin and stony.
        const bare = cut > -0.9 ? between(-0.9, 0, cut) * (0.35 + 0.65 * randomAt(seed, Math.round(at[0] * 5), Math.round(at[2] * 5), 458)) : 0;
        const [px, pz] = [x - 0.5 + u, z - 0.5 + v];
        // The colour of the water changes slowly from place to place, not from tile to tile.
        const slow = 0.5 + 0.3 * Math.sin(px * 0.45 + 1.4 * Math.sin(pz * 0.31)) + 0.2 * Math.sin(pz * 0.7 - px * 0.2);
        const deep = mud ? mixHex(mud[0], mud[mud.length - 1], slow) : mixHex(colourOf('water', 0), colourOf('water', 0.99), slow);
        const [along, across, flows] = river.exists && wet > -0.3 ? river.stream(at[0], at[2]) : [0, 0, 0]; // where it really lies, so that the current runs smoothly
        return {
          stream: [along, across, flows * between(-0.3, 0, river.wetAt(px, pz))],
          cut, wet, at: [at[0], sloped(at[1], wet), at[2]], level: [at[0], LAND.waterLevel, at[2]], deep,
          hex: mixHex(bare ? mixHex(top, 0x8a9070, bare * 0.7) : top, mixHex(COLOURS.sand, COLOURS.bank, between(-0.06, 0.08, wet)), between(-0.24, -0.1, wet)),
        };
      });
      const part = (p, q, r, shade) => {
        if (Math.max(p.cut, q.cut, r.cut) > 0) {
          const left = outside([p, q, r]);
          for (let i = 2; i < left.length; i++) part({ ...left[0], cut: -1 }, { ...left[i - 1], cut: -1 }, { ...left[i], cut: -1 }, shade);
          return;
        }
        const wettest = Math.max(p.wet, q.wet, r.wet);
        if (Math.min(p.wet, q.wet, r.wet) < 0.16) ground.blend([p.at, q.at, r.at], [p.hex, q.hex, r.hex], shade);
        if (wettest < -0.1) return;
        water.blend([p.level, q.level, r.level], [p.deep, q.deep, r.deep]);
        water.wets.push(p.wet, q.wet, r.wet);
        water.streams.push(...p.stream, ...q.stream, ...r.stream);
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
      const soil = mixHex(colourOf('soil', randomAt(seed, x, z, 6 + side)), pick(GREYS, randomAt(seed, x, z, 6 + side)), rocks);
      const turf = colourOf('turf', shades);
      if (net) {
        // The river runs over the edge here: the soil follows its bed, and the water falls.
        const row = PARTS + 1;
        const edge = Array.from({ length: row }, (_, i) => net[[i, i * row + PARTS, PARTS * row + PARTS - i, (PARTS - i) * row][side]]);
        const leaves = Math.cos(way) * dx + Math.sin(way) * dz > 0.12; // or else the water comes in here
        const mix = (from, to, share) => from.map((value, n) => value + (to[n] - value) * share);
        for (let i = 0; i < PARTS; i++) {
          let [s, t] = [edge[i], edge[i + 1]];
          if (s.cut > 0 && t.cut > 0) continue; // the rift is open here
          if (s.cut > 0) s = mixSpot(s, t, s.cut / (s.cut - t.cut));
          else if (t.cut > 0) t = mixSpot(t, s, t.cut / (t.cut - s.cut));
          const [low, lower] = [mix(p2, q2, i / PARTS), mix(p2, q2, (i + 1) / PARTS)];
          const [s1, t1] = [lowered(s.at, s.at[1] - 0.16), lowered(t.at, t.at[1] - 0.16)];
          const rim = Math.max(s.wet, t.wet) > -0.1 ? COLOURS.bank : turf;
          ground.add(s.at, t.at, t1, rim);
          ground.add(s.at, t1, s1, rim);
          ground.add(s1, t1, lower, soil);
          ground.add(s1, lower, low, soil, 0.93);
          if (Math.max(s.wet, t.wet) < 0.02) continue;
          if (!leaves || STAGE_LOOK[stage].move === 0) {
            // Closes the opening between the water and its bed.
            const [s2, t2] = [s, t].map(({ at, level }) => [at[0], Math.max(at[1], level[1] + 0.01), at[2]]);
            ground.blend([s2, t2, t.at], [s.deep, t.deep, t.deep], 0.8);
            ground.blend([s2, t.at, s.at], [s.deep, t.deep, s.deep], 0.8);
            continue;
          }
          // It shoots out a little, and ends in spray far below.
          const DROPS = 5;
          const drop = ({ level, wet }, share) => [level[0] + dx * (0.38 * Math.sqrt(share) - 0.03), level[1] + 0.02 - 2.3 * share, level[2] + dz * (0.38 * Math.sqrt(share) - 0.03), wet];
          for (let n = 0; n < DROPS; n++) {
            const [a0, b0, a1, b1] = [drop(s, n / DROPS), drop(t, n / DROPS), drop(s, (n + 1) / DROPS), drop(t, (n + 1) / DROPS)];
            const [hex, hex1] = [mixHex(...COLOURS.fall, n / DROPS), mixHex(...COLOURS.fall, (n + 1) / DROPS)];
            falls.blend([a0, b0, b1].map((at) => at.slice(0, 3)), [hex, hex, hex1]);
            falls.blend([a0, b1, a1].map((at) => at.slice(0, 3)), [hex, hex1, hex1]);
            falls.wets.push(a0[3], b0[3], b1[3], a0[3], b1[3], a1[3]);
            const across = (i + side * 20) / PARTS;
            const next = (i + 1 + side * 20) / PARTS;
            falls.streams.push(n / DROPS, across, 1, n / DROPS, next, 1, (n + 1) / DROPS, next, 1, n / DROPS, across, 1, (n + 1) / DROPS, next, 1, (n + 1) / DROPS, across, 1);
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
    lines.forEach((line, n) => {
      // Where roads meet, the tracks run together.
      const bands = lines.length === 1
        ? [[-0.23, -0.05, COLOURS.road], [-0.05, 0.05, COLOURS.roadMiddle], [0.05, 0.23, COLOURS.road]]
        : [[-0.23, 0, COLOURS.road], [0, 0.23, COLOURS.road]];
      const place = ({ x, z, along: [dx, dz] }, side) => {
        const [px, pz] = [x - dz * side, z + dx * side];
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
  mesh.setMatrixAt(index, helper.matrix);
}

// Animals are placed again for every picture. `pose` tells the graphics chip how
// far the legs swing, how low the head is, and how far the animal has lain down.
const grazing = new Set(); // every mesh of animals being shown
function moveAnimals(mesh) {
  const { animals, size = 1 } = mesh.userData;
  const { pose } = mesh.geometry.attributes;
  animals.forEach((prop, i) => {
    const { phase, stride, head, down } = prop.live;
    placeProp(mesh, i, prop, size);
    pose.setXYZ(i, Math.sin(phase) * stride, head, down);
  });
  mesh.instanceMatrix.needsUpdate = true;
  pose.needsUpdate = true;
}

// One shape drawn many times, which is cheap for phones.
function drawProps(props, materials) {
  const groups = new Map();
  for (const prop of props) {
    const key = `${prop.model}|${prop.stage}`;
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
    mesh.castShadow = !['crack', 'stalks', 'blooms', 'cow', 'sheep', 'heather', 'cosmos', 'daisy', 'fern', 'tulip', 'cottongrass', 'flax', 'lily'].includes(model);
    mesh.customDepthMaterial = materials.shadow;
    mesh.receiveShadow = !['tuft', 'flower', 'flower-spring', 'poppy', 'sunflower', 'weed', 'heather', 'cosmos', 'daisy', 'fern', 'tulip', 'cottongrass', 'flax'].includes(model);
    mesh.userData.props = list;
    if (list[0].live) {
      mesh.geometry.setAttribute('pose', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3));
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
  let better = 0;
  let worse = 0;
  let most = 0;
  for (const { x, z, stage } of before.tiles.values()) {
    const now = after.tileAt(x, z);
    const change = now ? STAGES.indexOf(now.stage) - STAGES.indexOf(stage) : 1;
    if (change < 0) better++;
    if (change > 0) worse++;
    most = Math.max(most, -change);
  }
  return { changed: better + worse > 0, recovering: better > worse, most };
}

export function createLand(scene, seed, nature) {
  const herd = createHerd();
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
    materials.setStones(drawStones(landscape));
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
    plain.setStones(drawStones(current));
    herd.settle(current);
    stopShow();
    if (!animate || !before) {
      replaceDrawing(drawAll(current));
      return null;
    }

    const { changed, recovering, most } = compareStages(before, current);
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
        // Recovery spreads in a circle from the new growth.
        const from = watched ?? { x: 0, z: 0 };
        const reach = Math.max(before.radius, current.radius) + Math.hypot(from.x, from.z) + 1;
        const speed = reach / SHOW.waveSeconds;
        wave = {
          old: drawn, start, from, speed,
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
    if (wave?.power) group.add(drawSparks(current, sparks.material, wave.power));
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
    // Something high up is seen further back, so the view moves there to have it in the middle.
    const high = Math.max(0, ...strange.map((p) => p.floats ?? 0)) * 1.1;
    return { x: watched.x - high, z: watched.z - high, recovering: changed && recovering };
  }

  function moveWave(now) {
    const { old, start, seconds, from, speed, width, power, fade } = show.wave;
    const passed = progress(now, start, seconds) * seconds;
    if (fade) {
      drawn.materials.setFade(fade.picture, passed, 1);
      old.materials.setFade(fade.picture, passed, -1);
    } else {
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

  // Lets the animals live for a moment.
  function live(seconds, night) {
    herd.step(seconds, night);
    for (const mesh of grazing) moveAnimals(mesh);
  }

  return { update, tick, live, startle: herd.startle, landscape: () => current, radius: () => current.radius };
}
