// The shapes of bridges. A name says everything: bridge-stone-3 is a stone bridge over three
// tiles of water. `-worn` is a neglected one, and `-ruin` one that has fallen in.
// A bridge lies along z, with its middle over 0, and 0 is the height of the banks.
import * as THREE from 'three';
import { isGorge, makeGorgeBridges } from './gorgebridges.js';

export const BRIDGE_STYLES = {
  // By the size of the place nearby. Repeats are more common.
  country: ['logs', 'arched', 'arched', 'trestle', 'covered', 'stone'],
  village: ['arched', 'covered', 'covered', 'stone', 'stone', 'trestle'],
  town: ['lanterns', 'lanterns', 'iron', 'stone', 'covered'],
  city: ['iron', 'cable', 'cable', 'lanterns'],
};

export const bridgeSpan = (tiles) => tiles + 0.5; // from one end of the deck to the other

export function makeBridges({ build, box, post, ball, LAMP }) {
  const WOOD = [0x8a6a4a, 0x7f6043, 0x967552];
  const DARK = 0x5d4532;
  const STONE = [0xa9a497, 0x9b968a, 0xb5b0a3];
  const BED = -0.5; // how deep the pillars go

  // A block between two places along the bridge, with a top and a bottom of its own at each end.
  function slab(z0, z1, top0, top1, low0, low1, left, right) {
    const p = [[left, low0, z0], [right, low0, z0], [right, top0, z0], [left, top0, z0], [left, low1, z1], [right, low1, z1], [right, top1, z1], [left, top1, z1]];
    const sides = [[0, 3, 2, 1], [4, 5, 6, 7], [3, 7, 6, 2], [0, 1, 5, 4], [0, 4, 7, 3], [1, 2, 6, 5]];
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(sides.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]).flatMap((i) => p[i]), 3));
    return shape;
  }

  const makeGorge = makeGorgeBridges({ build, box, post, slab, LAMP });

  return function makeBridge(name) {
    const [, style, count, state] = name.split('-');
    const tiles = Number(count);
    const span = bridgeSpan(tiles);
    if (isGorge(style)) return makeGorge(style, tiles, state, span); // over the rift
    const stony = style === 'stone' || style === 'lanterns';
    const ruined = state === 'ruin';
    const worn = state === 'worn';
    const rise = { logs: 0.03, arched: 0.13 + tiles * 0.045, trestle: 0.05, covered: 0.07, stone: 0.12 + tiles * 0.03, lanterns: 0.13 + tiles * 0.03, iron: 0.08, cable: 0.09 }[style];
    const wide = { logs: 0.23, stone: 0.31, lanterns: 0.34, iron: 0.33, cable: 0.33 }[style] ?? 0.28; // half the width
    const deck = (t) => 0.035 + rise * (1 - (2 * t - 1) ** 2); // `t` goes from 0 to 1 along the bridge
    const steel = style === 'iron' || style === 'cable';
    const zOf = (t) => (t - 0.5) * span;
    const luck = (i) => Math.abs(Math.sin(i * 12.9 + tiles * 4.7) * 437.5) % 1;
    // In ruins the middle has fallen into the water, with ragged ends.
    const gone = (t, i = 0) => ruined && Math.abs(t - 0.5) < 0.2 + (luck(i) - 0.5) * 0.12;
    const pieces = [];
    const add = (shape, hex, more = {}) => pieces.push({ shape, hex, ...more });
    const tilt = (t) => Math.atan2(-(deck(t + 0.01) - deck(t - 0.01)), span * 0.02);

    if (stony) {
      const arches = Math.max(1, Math.round(tiles / 2));
      const parts = arches * 10;
      const low = (t) => {
        // Round arches between pillars.
        const within = ((t * 1.04 - 0.02) * arches) % 1;
        const across = Math.abs(within - 0.5) / 0.41;
        return across >= 1 || t < 0.02 || t > 0.98 ? BED : BED + (deck(t) - 0.09 - BED) * Math.sqrt(1 - across * across);
      };
      for (let i = 0; i < parts; i++) {
        const [t0, t1] = [i / parts, (i + 1) / parts];
        if (gone((t0 + t1) / 2, i)) continue;
        const [d0, d1] = [deck(t0), deck(t1)];
        const hex = STONE[Math.floor(luck(i) * 3)];
        add(slab(zOf(t0), zOf(t1), d0, d1, Math.min(low(t0), d0 - 0.07), Math.min(low(t1), d1 - 0.07), -wide, wide), hex);
        add(slab(zOf(t0), zOf(t1), d0 + 0.012, d1 + 0.012, d0 - 0.01, d1 - 0.01, -wide + 0.07, wide - 0.07), style === 'stone' ? 0xc0ad86 : 0xb8b2a6);
        for (const side of [-1, 1]) {
          if ((worn || ruined) && luck(i + side * 40) < 0.3) continue; // stones missing from the wall
          const [a, b] = side < 0 ? [-wide - 0.012, -wide + 0.06] : [wide - 0.06, wide + 0.012];
          add(slab(zOf(t0), zOf(t1), d0 + 0.1, d1 + 0.1, d0 - 0.02, d1 - 0.02, a, b), STONE[(i + (side > 0 ? 1 : 0)) % 3]);
        }
      }
      for (const t of [0.02, 0.98, ...(style === 'lanterns' && tiles > 2 ? [0.5] : [])]) {
        if (gone(t)) continue;
        for (const side of [-1, 1]) {
          add(box(0.1, 0.22, 0.1), STONE[1], { at: [side * (wide - 0.02), deck(t) + 0.05, zOf(t)] });
          if (style !== 'lanterns') continue;
          add(post(0.012, 0.016, 0.26), 0x2f3338, { at: [side * (wide - 0.02), deck(t) + 0.28, zOf(t)] });
          add(box(0.055, 0.075, 0.055), 0xffe9b8, { at: [side * (wide - 0.02), deck(t) + 0.43, zOf(t)], glow: LAMP });
          add(post(0.005, 0.05, 0.04, 4), 0x2f3338, { at: [side * (wide - 0.02), deck(t) + 0.485, zOf(t)] });
        }
      }
      if (ruined) for (let i = 0; i < 7; i++) add(new THREE.DodecahedronGeometry(0.07 + luck(i) * 0.05, 0), STONE[i % 3], { at: [(luck(i + 9) - 0.5) * 0.7, -0.14, (luck(i + 20) - 0.5) * span * 0.45], turn: [i, i * 2, 0] });
      return build(pieces);
    }

    // Everything else has a deck of planks on two beams.
    const planks = Math.round(span / 0.105);
    for (let i = 0; i < planks; i++) {
      const t = (i + 0.5) / planks;
      if (gone(t, i) || (worn && luck(i) < 0.14)) continue;
      const logs = style === 'logs';
      add(logs ? post(0.042, 0.042, wide * 2.1, 6) : box(wide * 2, 0.03, 0.092), steel ? [0x8d9196, 0x83878c][i % 2] : WOOD[Math.floor(luck(i + 5) * 3)], {
        at: [(luck(i + 30) - 0.5) * 0.03, deck(t), zOf(t)], turn: logs ? [0, 0, Math.PI / 2] : [tilt(t), (luck(i + 60) - 0.5) * (worn || ruined ? 0.25 : 0.04), 0],
      });
    }
    const steps = Math.max(4, tiles * 3);
    // Something that follows the deck, `above` it, on both sides.
    const along = (above, thick, across, make) => {
      for (let i = 0; i < steps; i++) {
        const [t0, t1] = [i / steps, (i + 1) / steps];
        if (gone((t0 + t1) / 2, i + 80)) continue;
        for (const side of [-1, 1]) {
          const x = side * across;
          make(slab(zOf(t0), zOf(t1), deck(t0) + above + thick, deck(t1) + above + thick, deck(t0) + above, deck(t1) + above, x - 0.018, x + 0.018), i, side);
        }
      }
    };
    along(-0.09, 0.07, wide * 0.72, (shape) => add(shape, steel ? 0x4a5058 : DARK));

    // Legs that stand in the water.
    const legCount = steel ? 0 : Math.max(0, tiles - (style === 'arched' ? 2 : 1));
    const legs = Array.from({ length: legCount }, (_, i) => (i + 1) / (legCount + 1));
    for (const t of legs) {
      for (const side of [-1, 1]) {
        const high = deck(t) - 0.05 - BED;
        const broken = gone(t);
        add(post(0.028, 0.034, broken ? high * 0.8 : high), DARK, { at: [side * (wide * 0.8), BED + (broken ? high * 0.4 : high / 2), zOf(t)], turn: [broken ? 0.18 * side : 0, 0, side * 0.08] });
      }
      if (!gone(t)) add(box(wide * 1.9, 0.045, 0.05), DARK, { at: [0, deck(t) - 0.1, zOf(t)] });
      if (style === 'trestle' && !gone(t)) for (const side of [-1, 1]) add(box(0.025, 0.55, 0.025), DARK, { at: [0, deck(t) - 0.28, zOf(t)], turn: [0, 0, side * 0.95] });
    }
    // Banks: a sill of stones under both ends.
    for (const end of [-1, 1]) for (const side of [-1, 0, 1]) add(new THREE.DodecahedronGeometry(0.1, 0), STONE[side + 1], { at: [side * wide * 0.8, -0.05, end * (span / 2 - 0.05)], turn: [side, end, 0] });

    const missing = (i, side) => (worn || ruined) && luck(i * 3 + side * 7 + 100) < 0.35;
    if (style === 'arched' || style === 'trestle' || style === 'logs') {
      const high = style === 'logs' ? 0.15 : 0.19;
      const sides = style === 'logs' ? [1] : [-1, 1]; // a plain log bridge has one handrail
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (gone(t, i + 80) || (style === 'logs' && i % 2)) continue;
        for (const side of sides) if (!missing(i, side)) add(box(0.032, high + 0.05, 0.032), style === 'logs' ? DARK : 0xffffff, { at: [side * (wide - 0.01), deck(t) + high / 2, zOf(t)], wall: style !== 'logs' });
      }
      along(high, 0.028, wide - 0.01, (shape, i, side) => { if (sides.includes(side) && !missing(i, side)) add(shape, style === 'logs' ? 0x967552 : 0xffffff, { wall: style !== 'logs' }); });
      if (style !== 'logs') along(high * 0.5, 0.02, wide - 0.01, (shape, i, side) => { if (!missing(i + 50, side)) add(shape, 0xffffff, { wall: true }); });
    }

    if (style === 'covered') {
      const wallHigh = 0.42;
      const bays = Math.max(3, tiles * 2 + 1);
      for (let i = 0; i < bays; i++) {
        const [t0, t1] = [i / bays, (i + 1) / bays];
        const t = (t0 + t1) / 2;
        if (gone(t, i + 80)) continue;
        for (const side of [-1, 1]) {
          const x = side * (wide + 0.01);
          // Boards below, an open strip in the middle, and boards above it.
          if (!missing(i, side)) add(slab(zOf(t0), zOf(t1), deck(t0) + 0.2, deck(t1) + 0.2, deck(t0) - 0.08, deck(t1) - 0.08, x - 0.014, x + 0.014), 0xffffff, { wall: true });
          add(slab(zOf(t0), zOf(t1), deck(0.5) + wallHigh, deck(0.5) + wallHigh, deck(0.5) + wallHigh - 0.1, deck(0.5) + wallHigh - 0.1, x - 0.014, x + 0.014), 0xf0f0f0, { wall: true });
          add(box(0.036, wallHigh, 0.036), DARK, { at: [x, deck(t0) + wallHigh / 2, zOf(t0) + 0.018] });
          // The roof has holes when nobody cares for it.
          if (!missing(i + 30, side)) {
            add(box(0.02, 0.4, (span / bays) * 1.02 + (i === 0 || i === bays - 1 ? 0.05 : 0)), i % 2 ? 0xffffff : 0xf1f1f1, {
              at: [side * (wide * 0.55), deck(0.5) + wallHigh + 0.105, zOf(t) + (i === 0 ? -0.025 : i === bays - 1 ? 0.025 : 0)], turn: [0, 0, side * 0.98], roof: true,
            });
          }
        }
      }
      for (const end of [-1, 1]) {
        const z = end * (span / 2 - 0.02);
        // The gable, with the way in under it.
        const gable = new THREE.BufferGeometry();
        const [y, top] = [deck(0.5) + wallHigh - 0.05, deck(0.5) + wallHigh + 0.2];
        gable.setAttribute('position', new THREE.Float32BufferAttribute([-wide, y, z, wide, y, z, 0, top, z, wide, y, z, -wide, y, z, 0, top, z], 3));
        add(gable, 0xffffff, { wall: true });
        for (const side of [-1, 1]) add(box(0.05, wallHigh + 0.1, 0.05), 0xf0ece0, { at: [side * wide, deck(0) + wallHigh / 2, z] });
      }
    }

    if (style === 'iron') {
      // Two great arches above the deck, which hangs from them.
      const parts = Math.max(8, tiles * 5);
      const high = 0.34 + tiles * 0.09;
      const bow = (t) => 0.05 + high * (1 - (2 * t - 1) ** 2);
      for (let i = 0; i < parts; i++) {
        const [t0, t1] = [i / parts, (i + 1) / parts];
        if (gone((t0 + t1) / 2, i + 80)) continue;
        for (const side of [-1, 1]) {
          const x = side * (wide + 0.015);
          add(slab(zOf(t0), zOf(t1), bow(t0) + 0.03, bow(t1) + 0.03, bow(t0) - 0.035, bow(t1) - 0.035, x - 0.026, x + 0.026), 0xffffff, { wall: true });
          if (i && bow(t0) - deck(t0) > 0.08 && !missing(i, side)) add(box(0.014, bow(t0) - deck(t0), 0.014), 0xd8dadc, { at: [x, (bow(t0) + deck(t0)) / 2, zOf(t0)], wall: true });
        }
        if (i > parts * 0.3 && i < parts * 0.72 && i % 2 === 0) add(box(wide * 2, 0.022, 0.03), 0xffffff, { at: [0, bow(t0) + 0.01, zOf(t0)], wall: true });
      }
      along(0.12, 0.02, wide - 0.035, (shape) => add(shape, 0x4a5058));
      for (const t of [0.03, 0.97]) for (const side of [-1, 1]) {
        add(box(0.1, 0.62, 0.12), STONE[1], { at: [side * (wide + 0.015), deck(t) - 0.24, zOf(t)] });
        add(box(0.05, 0.06, 0.05), 0xffe9b8, { at: [side * (wide + 0.015), deck(t) + 0.1, zOf(t)], glow: LAMP });
      }
    }

    if (style === 'cable') {
      // Slim towers, with the deck hanging from a fan of cables.
      const tall = 0.62 + tiles * 0.07;
      const towers = tiles < 3 ? [0.5] : [0.27, 0.73];
      const line = (from, to, side) => {
        const [z0, z1] = [zOf(from[0]), zOf(to[0])];
        const length = Math.hypot(z1 - z0, to[1] - from[1]);
        add(box(0.012, 0.012, length), 0xe4e6e8, { at: [side * (wide + 0.02), (from[1] + to[1]) / 2, (z0 + z1) / 2], turn: [-Math.atan2(to[1] - from[1], z1 - z0), 0, 0] });
      };
      for (const tower of towers) {
        const fallen = ruined && tower >= 0.5; // one of them has come down
        for (const side of [-1, 1]) {
          const high = fallen ? 0.35 : tall;
          add(box(0.06, high - BED, 0.075), 0xffffff, { at: [side * (wide + 0.02), (high + BED) / 2, zOf(tower)], wall: true });
          if (fallen) continue;
          add(box(0.04, 0.03, 0.04), 0xffe9b8, { at: [side * (wide + 0.02), tall + 0.015, zOf(tower)], glow: LAMP });
          const reach = towers.length > 1 ? 0.24 : 0.46;
          for (const way of [-1, 1]) for (let i = 1; i <= 4; i++) {
            const t = tower + way * reach * (i / 4);
            if (!gone(t, i + 80) && !missing(i, side)) line([tower, tall - (4 - i) * 0.07], [t, deck(t) + 0.02], side);
          }
        }
        if (!fallen) add(box(wide * 2, 0.04, 0.05), 0xffffff, { at: [0, tall - 0.12, zOf(tower)], wall: true });
      }
      along(0.1, 0.018, wide - 0.02, (shape) => add(shape, 0x4a5058));
    }

    // What has fallen lies in the bed of the river.
    if (ruined) {
      for (let i = 0; i < 5 + tiles; i++) {
        add(box(wide * 1.5, 0.026, 0.08), WOOD[i % 3], { at: [(luck(i + 9) - 0.5) * 0.5, -0.1 + luck(i) * 0.05, (luck(i + 20) - 0.5) * span * 0.5], turn: [luck(i + 3) * 0.5, i * 1.3, (luck(i + 4) - 0.5) * 0.9] });
      }
    }
    return build(pieces);
  };
}
