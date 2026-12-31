// The shapes of wild places: more kinds of trees, ancient woods, mountains, marshes,
// meadows, and the crops and silos of lone farms.
import * as THREE from 'three';

export function makeWilds({ build, box, post, cone, ball, LAMP, SEASONAL, twigs }) {
  const { LEAF, GRASS, FLOWER, FRUIT, TUFT, NEEDLES, LARCH } = SEASONAL;
  const BARK = 0x63472f;
  const GREY_WOOD = 0x6a5b4c;
  const WATER = 4; // `glow` that makes the surface shimmer
  const stone = (size) => new THREE.DodecahedronGeometry(size, 0);
  const petal = (size) => new THREE.OctahedronGeometry(size, 0);
  const crown = (radius, hex, at, stretch = [1, 1, 1], sway = 0.7) => (
    { shape: ball(radius), hex, at, stretch, turn: [at[0] * 5, at[1] * 3, at[2] * 5], sway, season: LEAF });
  // Pieces placed evenly around the middle.
  const around = (count, make, shift = 0) => Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2 + shift, i));
  // A thin piece that leans outwards from the middle.
  const leaning = (shape, hex, angle, away, y, lean, more) => ({
    shape, hex, at: [Math.cos(angle) * away, y, Math.sin(angle) * away], turn: [Math.sin(angle) * lean, 0, -Math.cos(angle) * lean], ...more,
  });

  return {
    // A stone in the river. It gets wider below the water, with a dark wet foot, so that it
    // looks like the top of something that stands on the bed.
    'river-stone': () => build([
      { shape: stone(0.13), hex: 0xf4f4f4, at: [0, 0, 0], stretch: [1.15, 0.85, 0.95], turn: [0.4, 0.8, 0.2] },
      { shape: stone(0.16), hex: 0x7d8388, at: [0, -0.06, 0], stretch: [1.08, 0.75, 0.92], turn: [0.1, 0.3, 0] },
    ]),

    // By the sea: a rock with a dark foot under water, dune grass, driftwood and shells.
    'sea-rock': () => build([
      { shape: stone(0.26), hex: 0xe6e6e6, at: [0, 0.1, 0], stretch: [1.1, 1.05, 0.9], turn: [0.4, 0.8, 0.2] },
      { shape: stone(0.17), hex: 0xd2d4d4, at: [0.24, 0.03, 0.08], stretch: [1, 0.9, 1.1], turn: [0.9, 0.2, 0.5] },
      { shape: stone(0.32), hex: 0x5d686c, at: [0.03, -0.12, 0.01], stretch: [1.15, 0.7, 1], turn: [0.1, 0.3, 0] },
    ]),
    // A pillar that the sea has cut off from the cliffs, with grass still on top.
    'sea-stack': () => build([
      { shape: post(0.28, 0.3, 0.5, 7), hex: 0xf4f1e8, at: [0.02, 1.02, 0], turn: [0, 0.4, 0.03] },
      { shape: post(0.31, 0.35, 0.5, 7), hex: 0xe9e5da, at: [0, 0.56, 0.01], turn: [0, 0.8, 0] },
      { shape: post(0.35, 0.42, 0.36, 7), hex: 0xf1ede2, at: [-0.01, 0.16, 0], turn: [0, 0.2, 0] },
      { shape: post(0.43, 0.47, 0.16, 8), hex: 0x8d977c, at: [0, -0.03, 0], turn: [0, 0.6, 0] },
      { shape: post(0.27, 0.3, 0.08, 7), hex: 0x7fa650, at: [0.02, 1.3, 0], turn: [0, 0.4, 0.03], season: GRASS },
      { shape: stone(0.15), hex: 0xe4e0d4, at: [0.5, 0.02, 0.12], turn: [0.9, 0.2, 0.5] },
    ]),
    'sea-stack-ruin': () => build([
      { shape: post(0.24, 0.35, 0.42, 7), hex: 0xe9e5da, at: [0.03, 0.5, 0.01], turn: [0.16, 0.8, 0.12] },
      { shape: post(0.35, 0.42, 0.36, 7), hex: 0xf1ede2, at: [-0.01, 0.16, 0], turn: [0, 0.2, 0] },
      { shape: post(0.43, 0.47, 0.16, 8), hex: 0x8d977c, at: [0, -0.03, 0], turn: [0, 0.6, 0] },
      { shape: post(0.22, 0.27, 0.5, 7), hex: 0xf4f1e8, at: [0.62, 0.02, 0.2], turn: [1.3, 0.3, 0.5] },
      { shape: stone(0.2), hex: 0xe4e0d4, at: [0.36, 0.02, -0.4], turn: [0.9, 0.2, 0.5] },
    ]),
    // A gate that the waves have worn through the chalk. In ruins its roof has come down.
    'sea-arch': () => build([
      { shape: post(0.36, 0.4, 0.66, 7), hex: 0xf4f1e8, at: [-0.42, 0.95, 0], turn: [0, 0.3, 0.03] },
      { shape: post(0.4, 0.46, 0.66, 7), hex: 0xe9e5da, at: [-0.45, 0.3, 0], turn: [0, 0.7, 0] },
      { shape: post(0.21, 0.29, 1.02, 6), hex: 0xf1ede2, at: [0.6, 0.45, 0.02], turn: [0, 0.8, 0.09] },
      { shape: post(0.52, 0.44, 0.38, 9), hex: 0xf4f1e8, at: [0.2, 0.88, 0], turn: [0.04, 0.1, -0.1], stretch: [1.25, 1, 0.56] },
      { shape: post(0.47, 0.52, 0.07, 9), hex: 0x7fa650, at: [0.21, 1.09, 0], turn: [0.04, 0.1, -0.1], stretch: [1.25, 1, 0.56], season: GRASS },
      { shape: post(0.33, 0.37, 0.08, 7), hex: 0x7fa650, at: [-0.41, 1.3, 0], turn: [0, 0.3, 0.03], season: GRASS },
      { shape: post(0.47, 0.51, 0.16, 8), hex: 0x8d977c, at: [-0.45, -0.03, 0] },
      { shape: post(0.31, 0.35, 0.16, 8), hex: 0x8d977c, at: [0.63, -0.03, 0.02] },
    ]),
    'sea-arch-ruin': () => build([
      { shape: post(0.24, 0.36, 0.85, 7), hex: 0xf1ede2, at: [-0.52, 0.35, 0], turn: [0, 0.3, -0.08] },
      { shape: post(0.16, 0.3, 0.6, 6), hex: 0xe9e5da, at: [0.5, 0.22, 0.02], turn: [0, 0.8, 0.14] },
      { shape: post(0.37, 0.41, 0.16, 8), hex: 0x8d977c, at: [-0.55, -0.03, 0] },
      { shape: post(0.31, 0.35, 0.16, 8), hex: 0x8d977c, at: [0.54, -0.03, 0.02] },
      { shape: stone(0.3), hex: 0xf6f3ea, at: [0, 0.02, 0.06], turn: [0.5, 0.2, 0.9] },
      { shape: stone(0.2), hex: 0xe4e0d4, at: [0.12, 0.02, -0.36], turn: [0.9, 0.2, 0.5] },
    ]),
    marram: () => build(around(9, (angle, i) => leaning(cone(0.011, 0.24 + (i % 4) * 0.045, 3), [0xb5bd78, 0xa3b069, 0xc6c78a][i % 3], angle, 0.03 + (i % 3) * 0.02, 0.12, 0.28 + (i % 3) * 0.2, { sway: 2.6 }))),
    driftwood: () => build([
      { shape: post(0.018, 0.035, 0.62), hex: 0xb9ad9b, at: [0, 0.03, 0], turn: [0, 0.3, 1.52] },
      { shape: post(0.008, 0.018, 0.24, 4), hex: 0xaca08e, at: [0.14, 0.08, 0.06], turn: [0.9, 0, 0.7] },
      { shape: post(0.007, 0.015, 0.18, 4), hex: 0xc4b9a8, at: [-0.12, 0.07, -0.03], turn: [-0.8, 0, -0.4] },
    ]),
    shell: () => build([{ shape: cone(0.035, 0.022, 6), hex: 0xffffff, at: [0, 0.018, 0], stretch: [1, 1, 0.8] }]),

    // Trees
    spruce: () => build([
      { shape: post(0.03, 0.05, 0.2), hex: 0x5d4532, at: [0, 0.1, 0] },
      ...[[0.25, 0.4, 0.32], [0.215, 0.36, 0.53], [0.175, 0.33, 0.73], [0.13, 0.3, 0.92], [0.08, 0.28, 1.1]].map(([wide, tall, y], i) => (
        { shape: cone(wide, tall, 7), hex: [0x2a5a48, 0x2f624e, 0x356b54, 0x3b745a, 0x427d61][i], at: [0, y, 0], turn: [0, i * 0.6, 0], sway: 0.8, season: NEEDLES })),
    ]),
    larch: () => build([
      { shape: post(0.02, 0.045, 0.95), hex: 0x7a5a42, at: [0, 0.47, 0] },
      ...twigs(0.22, 0.6, 1), ...twigs(0.16, 0.82, 0.9),
      ...[[0.24, 0.34, 0.44], [0.19, 0.32, 0.66], [0.13, 0.32, 0.88]].map(([wide, tall, y], i) => (
        { shape: cone(wide, tall, 6), hex: [0x6f9f4c, 0x7aaa55, 0x86b560][i], at: [0, y, 0], turn: [0, i * 0.5, 0], sway: 0.8, season: LARCH })),
    ]),
    oak: () => build([
      { shape: post(0.06, 0.1, 0.4), hex: BARK, at: [0, 0.2, 0] },
      ...twigs(0.42, 0.52, 1.1),
      crown(0.27, 0x4f8a3e, [0, 0.66, 0], [1.15, 0.9, 1.15]),
      crown(0.21, 0x5b9747, [0.25, 0.54, 0.06], [1.1, 0.85, 1]),
      crown(0.21, 0x467d38, [-0.22, 0.56, 0.1], [1, 0.85, 1.1]),
      crown(0.18, 0x639f4e, [0.02, 0.54, -0.23], [1.1, 0.85, 1]),
    ]),
    poplar: () => build([
      { shape: post(0.022, 0.045, 0.75), hex: 0x8a7a62, at: [0, 0.37, 0], sway: 0.4 },
      ...twigs(0.3, 0.62, 0.45), ...twigs(0.24, 0.9, 0.4),
      crown(0.15, 0x5f9c48, [0, 0.48, 0], [0.95, 1.7, 0.95]),
      crown(0.14, 0x6aa850, [0.015, 0.84, 0], [0.9, 1.9, 0.9]),
      crown(0.09, 0x77b45b, [0, 1.16, 0], [0.8, 1.9, 0.8]),
    ]),
    // Its branches hang from the crown: they shrink towards its middle, and follow it in the wind.
    willow: () => {
      const middle = [0, 0.72, 0];
      return build([
        { shape: post(0.05, 0.09, 0.56), hex: 0x6f5b43, at: [0, 0.28, 0], sway: 0.5 },
        ...twigs(0.34, 0.6, 1.1),
        { shape: ball(0.29), hex: 0x86ab58, at: middle, stretch: [1.2, 0.75, 1.2], sway: 0.7, season: LEAF },
        ...[[11, 0.3, 0.44], [7, 0.19, 0.3]].flatMap(([count, away, tall]) => around(count, (angle, i) => {
          const long = tall + (i % 3) * 0.06;
          return {
            shape: cone(0.066, long, 4), hex: i % 2 ? 0x93b862 : 0x7da250, at: [Math.cos(angle) * away, 0.74 - long / 2, Math.sin(angle) * away],
            turn: [Math.PI, angle, 0], sway: 0.7, hang: 0.74, heart: middle, season: LEAF,
          };
        }, away)),
      ]);
    },

    // Giant woods, after the redwoods and sequoias of California. Always green.
    redwood: () => build([
      { shape: post(0.045, 0.13, 2.5, 7), hex: 0x9a5336, at: [0, 1.25, 0] },
      ...around(5, (angle, i) => leaning(cone(0.06, 0.4, 4), i % 2 ? 0x8a4830 : 0xa65c3d, angle, 0.115, 0.12, -0.4)),
      ...[[0.36, 0.5, 1.15], [0.38, 0.55, 1.5], [0.33, 0.55, 1.86], [0.26, 0.55, 2.22], [0.17, 0.6, 2.6]].map(([wide, tall, y], i) => (
        { shape: cone(wide, tall, 7), hex: [0x2f5f3a, 0x346840, 0x3a7146, 0x417a4c, 0x498454][i], at: [0, y, 0], turn: [0.05 * (i % 2 ? 1 : -1), i * 0.7, 0], sway: 0.09, season: NEEDLES })),
    ]),
    sequoia: () => build([
      { shape: post(0.09, 0.2, 2.1, 8), hex: 0xa85c3a, at: [0, 1.05, 0] },
      ...around(7, (angle, i) => leaning(cone(0.08, 0.5, 4), i % 2 ? 0x95502f : 0xb4653f, angle, 0.18, 0.14, -0.45)),
      ...[[0, 1.62, 0, 0.36], [0.2, 1.4, 0.1, 0.23], [-0.2, 1.46, -0.06, 0.24], [0.02, 1.42, -0.21, 0.2], [0.05, 1.98, 0.02, 0.3], [-0.03, 2.3, 0, 0.21]].map(([x, y, z, wide], i) => (
        { shape: ball(wide), hex: [0x3f7544, 0x376a3c, 0x457d49, 0x346439, 0x4b854f, 0x568f58][i], at: [x, y, z], turn: [i, i * 2, 0], stretch: [1, 0.85, 1], sway: 0.09 })),
    ]),
    // Burnt out: a black, hollow trunk with a jagged top, or a tall bare mast.
    'redwood-dead': () => build([
      { shape: post(0.02, 0.12, 2.1, 7), hex: 0x54443a, at: [0, 1.05, 0], turn: [0, 0, 0.03] },
      ...[[0.4, 1.2], [2.2, 1.45], [4.1, 1.65], [5.5, 1.35], [1.3, 1.8]].map(([angle, y]) => leaning(post(0.006, 0.02, 0.3, 4), 0x54443a, angle, 0.13, y, 1.2)),
    ]),
    'sequoia-dead': () => build([
      { shape: post(0.14, 0.2, 0.95, 8), hex: 0x4a3c33, at: [0, 0.47, 0] },
      { shape: post(0.11, 0.11, 0.03, 8), hex: 0x1d1815, at: [0, 0.95, 0] },
      ...around(7, (angle, i) => leaning(cone(0.055, 0.25 + (i % 3) * 0.13, 4), 0x4a3c33, angle, 0.115, 1, -0.08)),
      { shape: post(0.06, 0.12, 1.1, 7), hex: 0x5a4a3f, at: [0.35, 0.1, 0.42], turn: [Math.PI / 2, 0, 0.7] }, // the rest has fallen
    ]),
    fern: () => build(around(6, (angle, i) => leaning(cone(0.035, 0.25, 3), i % 2 ? 0x4f8a3c : 0x5f9c48, angle, 0.09, 0.09, 0.95, { sway: 2, season: GRASS }))),
    toadstool: () => build([[0, 0, 1], [0.08, 0.04, 0.7], [-0.04, 0.08, 0.55]].flatMap(([x, z, size]) => [
      { shape: post(0.014 * size, 0.02 * size, 0.09 * size), hex: 0xf0e6d2, at: [x, 0.045 * size, z] },
      { shape: cone(0.055 * size, 0.05 * size, 7), hex: 0xc23b2c, at: [x, 0.105 * size, z] },
    ])),
    log: () => build([
      { shape: post(0.06, 0.075, 0.6, 7), hex: BARK, at: [0, 0.06, 0], turn: [Math.PI / 2, 0, 0] },
      { shape: post(0.045, 0.045, 0.605, 7), hex: 0xb08a5c, at: [0, 0.06, 0], turn: [Math.PI / 2, 0, 0] },
      { shape: ball(0.07), hex: 0x5f8a3f, at: [0, 0.11, 0.08], stretch: [0.9, 0.45, 1.8] },
      { shape: post(0.015, 0.02, 0.16, 4), hex: BARK, at: [0.07, 0.12, -0.12], turn: [0, 0, -0.9] },
    ]),

    // Mountains. Their stone takes the colour of the land's own rock.
    crag: () => build([
      { shape: cone(0.24, 0.75, 5), hex: 0xffffff, at: [0, 0.27, 0], turn: [0.08, 0, -0.1] },
      { shape: cone(0.17, 0.5, 5), hex: 0xe8e8e8, at: [0.2, 0.17, 0.08], turn: [0, 1, -0.2] },
      { shape: cone(0.14, 0.38, 4), hex: 0xdadada, at: [-0.17, 0.12, 0.12], turn: [0.1, 0.6, 0.2] },
    ]),
    'crag-dead': () => build([
      { shape: cone(0.24, 0.4, 5), hex: 0xe0e0e0, at: [0, 0.12, 0], turn: [0.1, 0, -0.25] },
      { shape: cone(0.12, 0.4, 5), hex: 0xffffff, at: [0.27, 0.07, 0.17], turn: [1.4, 0, 0.7] },
      ...[[0.1, 0.26], [-0.18, 0.2], [-0.24, -0.06], [0.2, -0.16]].map(([x, z], i) => (
        { shape: stone(0.05 + (i % 2) * 0.02), hex: 0xd4d4d4, at: [x, 0.03, z], turn: [i, i, 0] })),
    ]),
    rubble: () => build([[0, 0, 0.1], [0.17, 0.06, 0.07], [-0.14, 0.12, 0.08], [0.06, -0.17, 0.06], [-0.17, -0.1, 0.05], [0.22, -0.13, 0.05]].map(([x, z, size], i) => (
      { shape: stone(size), hex: i % 2 ? 0xffffff : 0xd8d8d8, at: [x, size * 0.45, z], turn: [i * 1.3, i, 0] }))),
    // An old mine: a timbered opening, a lamp, and a cart on its rails.
    mine: () => build([
      { shape: stone(0.32), hex: 0x77756f, at: [0, 0.16, -0.24], stretch: [1.2, 1.05, 0.8] },
      { shape: box(0.3, 0.34, 0.06), hex: 0x17130f, at: [0, 0.17, 0] },
      ...[-1, 1].map((side) => ({ shape: box(0.05, 0.38, 0.08), hex: 0x7d5a3c, at: [side * 0.16, 0.19, 0.02], turn: [0, 0, side * 0.06] })),
      { shape: box(0.44, 0.055, 0.1), hex: 0x8a6544, at: [0, 0.39, 0.02] },
      { shape: petal(0.03), hex: 0xffd27a, at: [0.1, 0.32, 0.07], glow: LAMP },
      ...[-0.055, 0.055].map((x) => ({ shape: box(0.014, 0.014, 0.5), hex: 0x5c5a58, at: [x, 0.02, 0.27] })),
      ...[0.1, 0.22, 0.34, 0.46].map((z) => ({ shape: box(0.17, 0.01, 0.03), hex: 0x6b4c34, at: [0, 0.012, z] })),
      { shape: box(0.14, 0.09, 0.18), hex: 0x6f7378, at: [0, 0.09, 0.34] },
      { shape: stone(0.06), hex: 0xb9a26a, at: [0, 0.14, 0.34], stretch: [1, 0.6, 1.3] },
    ]),

    // Marshes
    cottongrass: () => build([[0, 0, 0.3], [0.08, 0.03, 0.24], [-0.05, 0.07, 0.27], [0.02, -0.08, 0.22]].flatMap(([x, z, tall]) => [
      { shape: cone(0.01, tall, 3), hex: 0x8fa860, at: [x, tall / 2, z], sway: 2.5, season: FLOWER },
      { shape: ball(0.032), hex: 0xfbf8ee, at: [x, tall, z], stretch: [1, 1.25, 1], sway: 2.5, season: FLOWER },
    ])),
    tussock: () => build([
      { shape: ball(0.09), hex: 0x6f7d3e, at: [0, 0.01, 0], stretch: [1.2, 0.6, 1.2], season: GRASS },
      ...around(7, (angle, i) => leaning(cone(0.02, 0.26 + (i % 3) * 0.05, 3), i % 2 ? 0x8fa04c : 0x7d9143, angle, 0.06, 0.14, 0.45, { sway: 2, season: TUFT })),
    ]),
    // Meadow flowers. Their colour is the land's own.
    // Low round cushions, covered in blossom.
    heather: () => build([[0, 0, 0.1], [0.13, 0.05, 0.075], [-0.04, 0.13, 0.07]].flatMap(([x, z, size]) => [
      { shape: ball(size), hex: 0xffffff, at: [x, size * 0.45, z], stretch: [1.2, 0.8, 1.2], sway: 0.6, season: FLOWER },
      { shape: ball(size * 0.8), hex: 0x9aa88c, at: [x, size * 0.12, z], stretch: [1.5, 0.5, 1.5], season: FLOWER },
    ])),
    // A large open flower: petals around a yellow middle, turned up towards us.
    cosmos: () => build([[0, 0, 0.24, 1], [0.11, 0.07, 0.18, 0.8]].flatMap(([x, z, tall, size]) => [
      { shape: cone(0.009, tall, 3), hex: 0x9fc878, at: [x, tall / 2, z], sway: 3, season: FLOWER },
      ...around(5, (angle) => ({
        shape: post(0.03 * size, 0.03 * size, 0.01, 5), hex: 0xffffff, at: [x + Math.cos(angle) * 0.038 * size, tall, z + Math.sin(angle) * 0.038 * size],
        turn: [Math.sin(angle) * -0.35, 0, Math.cos(angle) * 0.35], sway: 3, season: FLOWER,
      })),
      { shape: ball(0.018 * size), hex: 0xffe27a, at: [x, tall + 0.008, z], sway: 3, season: FLOWER },
    ])),
    daisy: () => build([[0, 0, 0.16], [0.07, 0.05, 0.12], [-0.05, 0.07, 0.13]].flatMap(([x, z, tall]) => [
      { shape: cone(0.009, tall, 3), hex: 0x7fae55, at: [x, tall / 2, z], sway: 3, season: FLOWER },
      { shape: post(0.042, 0.02, 0.016, 6), hex: 0xffffff, at: [x, tall, z], turn: [0.2, 0, 0.1], sway: 3, season: FLOWER },
    ])),
    hive: () => build([
      ...[-0.1, 0.1].flatMap((x) => [-0.07, 0.07].map((z) => ({ shape: post(0.012, 0.012, 0.1, 4), hex: 0x6b533a, at: [x, 0.04, z] }))),
      { shape: box(0.26, 0.13, 0.2), hex: 0xf0ead8, at: [0, 0.15, 0] },
      { shape: box(0.25, 0.1, 0.19), hex: 0xe6b84a, at: [0, 0.265, 0] },
      { shape: box(0.3, 0.025, 0.24), hex: 0x7a8288, at: [0, 0.328, 0] },
      { shape: box(0.12, 0.016, 0.004), hex: 0x2c241c, at: [0, 0.11, 0.102] },
    ]),

    // Farms
    silo: () => build([
      { shape: post(0.115, 0.12, 0.62, 9), hex: 0xcfd0c8, at: [0, 0.31, 0] },
      ...[0.18, 0.36, 0.54].map((y) => ({ shape: post(0.121, 0.123, 0.016, 9), hex: 0x93968f, at: [0, y, 0] })),
      { shape: cone(0.135, 0.13, 9), hex: 0x8a4a3c, at: [0, 0.685, 0] },
    ]),
    'silo-ruin': () => build([
      { shape: post(0.11, 0.12, 0.3, 9), hex: 0xa9a89c, at: [0, 0.15, 0], turn: [0, 0, 0.06] },
      { shape: post(0.09, 0.09, 0.02, 9), hex: 0x26211c, at: [-0.01, 0.3, 0], turn: [0, 0, 0.06] },
      { shape: post(0.11, 0.11, 0.3, 9), hex: 0x98978c, at: [0.24, 0.09, 0.16], turn: [Math.PI / 2, 0, 0.9] },
    ]),
    // A cup of petals on a stem between two leaves. Every pair of rows has its own colour.
    tulip: () => build([
      { shape: cone(0.012, 0.17, 3), hex: 0x9fc878, at: [0, 0.085, 0], sway: 2.5, season: FLOWER },
      { shape: post(0.042, 0.024, 0.055, 6), hex: 0xffffff, at: [0, 0.18, 0], sway: 2.5, season: FLOWER },
      ...around(3, (angle) => leaning(cone(0.024, 0.05, 3), 0xf0f0f0, angle, 0.026, 0.222, -0.1, { sway: 2.2, season: FLOWER })),
    ]),
    flax: () => build([[0, 0, 0.2], [0.06, 0.04, 0.17], [-0.05, 0.05, 0.18]].flatMap(([x, z, tall]) => [
      { shape: cone(0.022, tall, 3), hex: 0x7aa85c, at: [x, tall / 2, z], sway: 2.5, season: TUFT },
      { shape: petal(0.03), hex: 0x6f9bea, at: [x, tall, z], sway: 2.5, season: FLOWER },
    ])),
    // One length of a low green wall of leaves on a wire. Together they make long rows.
    vine: () => build([
      { shape: post(0.012, 0.014, 0.27, 4), hex: 0x9a7f60, at: [-0.165, 0.13, 0] },
      { shape: box(0.34, 0.008, 0.008), hex: 0xa89c88, at: [0, 0.245, 0] },
      ...[-0.11, 0, 0.11].map((x, i) => ({ shape: ball(0.085), hex: [0x639f42, 0x6ca849, 0x5c973c][i], at: [x, 0.13, 0], turn: [i, i, 0], stretch: [1.15, 1.15, 0.7], sway: 0.4, season: GRASS })),
      ...[[-0.09, 0.09, 0.062], [0.04, 0.1, 0.064], [0.13, 0.08, 0.058], [-0.03, 0.09, -0.062]].map(([x, y, z]) => ({ shape: petal(0.032), hex: 0x6a2f86, at: [x, y, z], stretch: [0.9, 1.4, 0.9], season: FRUIT })),
    ]),
    pumpkin: () => build([
      ...around(4, (angle) => leaning(cone(0.06, 0.12, 4), 0x5c8f3f, angle, 0.09, 0.04, 1, { season: TUFT })),
      { shape: ball(0.08), hex: 0xe07b22, at: [0.02, 0.05, 0.03], stretch: [1.15, 0.8, 1.15], season: FRUIT },
      { shape: post(0.008, 0.012, 0.05, 4), hex: 0x5d7a35, at: [0.02, 0.12, 0.03], season: FRUIT },
    ]),
  };
}
