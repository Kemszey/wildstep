// The shapes of a harbour: piers, boathouses, warehouses, cranes, boats and lighthouses.
// In all of them 0 is the height of the water, and the front looks out to sea.
import * as THREE from 'three';
import { ends, hipped, slopes } from './buildings.js';

const WOOD = 0x8a6a4a;
const DARK_WOOD = 0x5d4633;
const GREY_WOOD = 0x8f8577; // planks that have been out in the weather
const STONE = 0xa7a49a;
const DARK_STONE = 0x7f7d76;
const IRON = 0x4c5157;
const WHITE = 0xf4f1e6;
const ROPE = 0xcbb68a;
const ANY = 0xffffff; // painted later

export const LIGHTHOUSES = ['banded', 'white', 'stone', 'iron', 'cottage'];

// Always the same small unevenness for the same number.
const uneven = (n) => { const value = Math.sin(n * 91.17 + 3.1) * 43758.5453; return value - Math.floor(value) - 0.5; };

// The hull of a boat: pointed in front, and narrower below. It turns every surface outwards by itself.
function hull(long, wide, high, { low = -0.09, stern = 0.72, bow = 0.045 } = {}) {
  const rows = [[-0.5, stern, 0.012], [-0.12, 1, 0], [0.24, 0.82, 0.008], [0.5, 0.05, bow]].map(([z, w, up]) => [
    [-w * wide * 0.3, low, z * long * 0.86], [w * wide * 0.3, low, z * long * 0.86], [w * wide / 2, high + up, z * long], [-w * wide / 2, high + up, z * long]]);
  const triangles = [];
  const quad = (a, b, c, d) => triangles.push([a, b, c], [a, c, d]);
  for (let i = 0; i < 3; i++) for (const [p, q] of [[0, 1], [1, 2], [3, 0]]) quad(rows[i][p], rows[i][q], rows[i + 1][q], rows[i + 1][p]);
  quad(...rows[0]);
  quad(...rows[3]);
  const corners = triangles.flatMap(([a, b, c]) => {
    const [u, v] = [b, c].map((p) => p.map((value, n) => value - a[n]));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = [0, 1, 2].reduce((sum, n) => sum + normal[n] * ((a[n] + b[n] + c[n]) / 3 - [0, high * 0.4, 0][n]), 0);
    return out < 0 ? [a, c, b] : [a, b, c];
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  return shape;
}
// A flat surface seen from above, like the deck: corners from the stern to the bow.
function deck(long, wide, stern = 0.72) {
  const rows = [[-0.48, stern], [-0.12, 1], [0.24, 0.82], [0.47, 0.06]].map(([z, w]) => [w * wide * 0.46, z * long]);
  const corners = rows.slice(1).flatMap(([w, z], i) => {
    const [w0, z0] = rows[i];
    return [[-w0, 0, z0], [w, 0, z], [w0, 0, z0], [-w0, 0, z0], [-w, 0, z], [w, 0, z]].flat(); // in this order it faces up
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  return shape;
}
// A sail, seen from both sides: corners as [height, along].
function cloth(corners, belly = 0.05) {
  const middle = [0, 1].map((n) => corners.reduce((sum, corner) => sum + corner[n], 0) / corners.length);
  const list = corners.flatMap(([y, z], i) => {
    const [ny, nz] = corners[(i + 1) % corners.length];
    const [a, b, c] = [[0, y, z], [0, ny, nz], [belly, ...middle]];
    return [...a, ...b, ...c, ...b, ...a, ...c];
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  return shape;
}

export function makeHarbours({ build, box, post, cone, ball, WINDOW, LAMP, SAILS, WAKE }) {
  const stone = (size, at, hex = STONE, turn = [at[0] * 7, at[2] * 9, 0.4]) => ({ shape: new THREE.DodecahedronGeometry(size, 0), hex, at, turn });
  const pane = (x, y, z, w, h, facing = 0, hex = 0x5d7484, more = { glow: WINDOW }) => {
    const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][facing];
    const turn = [0, facing * Math.PI / 2, 0];
    return [
      { shape: new THREE.PlaneGeometry(w + 0.035, h + 0.035), hex: WHITE, at: [x + dx * 0.007, y, z + dz * 0.007], turn },
      { shape: new THREE.PlaneGeometry(w, h), hex, at: [x + dx * 0.012, y, z + dz * 0.012], turn, ...more },
    ];
  };
  // A house with its end towards the water.
  const house = (width, wall, depth, pitch, floor = 0.1, z = 0) => [
    { shape: box(width, wall, depth), hex: ANY, wall: true, at: [0, floor + wall / 2, z] },
    { shape: slopes(depth / 2 + 0.05, width / 2 + 0.05, pitch), hex: ANY, roof: true, at: [0, floor + wall - 0.01, z], turn: [0, Math.PI / 2, 0] },
    { shape: ends(depth / 2, width / 2 + 0.03, pitch), hex: ANY, wall: true, at: [0, floor + wall - 0.01, z], turn: [0, Math.PI / 2, 0] },
    ...[-1, 1].map((side) => ({ shape: box(0.03, wall, 0.03), hex: WHITE, at: [side * width / 2, floor + wall / 2, z + depth / 2] })),
  ];
  const piles = (list, top = 0.13, hex = DARK_WOOD) => list.map(([x, z], i) => ({ shape: post(0.02, 0.024, top + 0.42, 5), hex, at: [x, top / 2 - 0.2 + uneven(i) * 0.02, z], turn: [uneven(i + 9) * 0.06, 0, uneven(i + 20) * 0.06] }));
  const barrel = (x, y, z, hex = 0x8a5f3c) => ({ shape: post(0.035, 0.035, 0.085, 7), hex, at: [x, y + 0.042, z] });
  const crate = (x, y, z, size = 0.08, hex = 0xb08a60) => ({ shape: box(size, size * 0.8, size), hex, at: [x, y + size * 0.4, z], turn: [0, x * 9 + z * 5, 0] });

  // A pier of planks, `long` in half tiles. A long one ends in a platform with a lamp.
  // worn has lost a few planks, and others hang askew under green slime.
  function pier(long, broken, worn = false) {
    const reach = long / 2;
    const wide = long > 4 ? 0.3 : 0.2;
    const pieces = [];
    const count = Math.round((reach + 0.55) / 0.115);
    for (let i = 0; i < count; i++) {
      const z = -0.5 + i * 0.115;
      const gone = (broken && uneven(i + long) > (z > reach * 0.55 ? -0.2 : 0.25)) || (worn && z > 0 && uneven(i + long) > 0.3);
      const askew = broken || (worn && uneven(i + 30) > 0.12);
      if (gone) continue;
      const low = askew ? uneven(i + 40) * 0.05 : uneven(i) * 0.008;
      pieces.push({ shape: box(wide + uneven(i + 3) * 0.03, 0.022, 0.1), hex: worn && i % 4 === 1 ? 0x66724a : [WOOD, GREY_WOOD, 0x987a58][i % 3], at: [0, 0.13 + low, z], turn: [askew ? uneven(i + 60) * 0.3 : 0, uneven(i + 7) * 0.05, askew ? uneven(i + 80) * 0.35 : 0] });
    }
    const rows = [];
    for (let z = 0; z <= reach; z += 0.5) rows.push([-wide / 2, z], [wide / 2, z]);
    pieces.push(...piles(rows.filter((_, i) => !broken || uneven(i + 11) < 0.3), 0.17));
    if (!broken) for (const side of [-1, 1]) pieces.push({ shape: box(0.025, 0.03, reach + 0.3), hex: DARK_WOOD, at: [side * wide * 0.42, 0.105, reach / 2 - 0.15] });
    if (long > 4 && !broken) {
      pieces.push(
        { shape: box(0.5, 0.024, 0.34), hex: GREY_WOOD, at: [0, 0.13, reach + 0.1] },
        ...piles([[-0.24, reach - 0.04], [0.24, reach - 0.04], [-0.24, reach + 0.25], [0.24, reach + 0.25]], 0.2),
        ...(worn ? [{ shape: post(0.01, 0.016, 0.36, 5), hex: 0x7a4a34, at: [0.25, 0.28, reach + 0.2], turn: [0.25, 0, -0.75] }] : [{ shape: post(0.01, 0.016, 0.36, 5), hex: IRON, at: [0.18, 0.32, reach + 0.18] },
        { shape: box(0.05, 0.06, 0.05), hex: 0xe9dfb8, at: [0.18, 0.52, reach + 0.18], glow: LAMP },
        { shape: cone(0.05, 0.04, 4), hex: IRON, at: [0.18, 0.57, reach + 0.18], turn: [0, Math.PI / 4, 0] }]),
        barrel(-0.18, 0.14, reach + 0.12), barrel(-0.11, 0.14, reach + 0.19, 0x74553c), crate(-0.17, 0.14, reach + 0.01, 0.07),
      );
    }
    return build(pieces);
  }

  // Boathouses: the doors open to the water, and a slip of logs runs down into it.
  const slip = (z) => [
    ...[-0.09, 0.09].map((x) => ({ shape: box(0.03, 0.025, 0.55), hex: DARK_WOOD, at: [x, 0.02, z + 0.24], turn: [0.27, 0, 0] })),
    ...[0.08, 0.2, 0.32, 0.44].map((d) => ({ shape: box(0.26, 0.018, 0.03), hex: GREY_WOOD, at: [0, 0.075 - d * 0.27, z + d], turn: [0.27, 0, 0] })),
  ];
  const doors = (z, w, h, floor, hex, open) => (open ? [
    { shape: new THREE.PlaneGeometry(w, h), hex: 0x231d19, at: [0, floor + h / 2, z + 0.006] },
    ...[-1, 1].map((side) => ({ shape: box(w / 2, h, 0.016), hex, at: [side * (w / 2 + 0.05), floor + h / 2, z + 0.09], turn: [0, side * -1.1, 0] })),
  ] : [
    { shape: new THREE.PlaneGeometry(w + 0.03, h + 0.02), hex: WHITE, at: [0, floor + h / 2, z + 0.006] },
    ...[-1, 1].map((side) => ({ shape: new THREE.PlaneGeometry(w / 2 - 0.008, h), hex, at: [side * w / 4, floor + h / 2, z + 0.011] })),
  ]);
  const underfoot = (w, d, z) => [
    { shape: box(w + 0.05, 0.12, d * 0.8), hex: DARK_STONE, at: [0, 0.03, z - d * 0.1] },
    ...piles([[-w / 2, z + d / 2 - 0.03], [w / 2, z + d / 2 - 0.03]], 0.1),
  ];
  const BOATHOUSES = {
    a: () => [...underfoot(0.44, 0.62, 0), ...house(0.44, 0.27, 0.62, 0.22), ...doors(0.31, 0.26, 0.23, 0.1, 0x3f4a44, false), ...slip(0.33), ...pane(0.22, 0.25, -0.1, 0.08, 0.08, 1), ...pane(0, 0.43, 0.31, 0.05, 0.05)],
    b: () => [...underfoot(0.5, 0.56, 0), ...house(0.5, 0.24, 0.56, 0.28), ...doors(0.28, 0.3, 0.21, 0.1, 0x6b4a33, true), ...slip(0.3),
      { shape: hull(0.3, 0.13, 0.05), hex: 0xb5453a, at: [0, 0.16, 0.22] }, ...pane(-0.25, 0.24, 0, 0.08, 0.08, 3)],
    // With a loft for the nets, and a beam to lift them.
    c: () => [...underfoot(0.46, 0.66, 0), ...house(0.46, 0.42, 0.66, 0.24), ...doors(0.33, 0.26, 0.22, 0.1, 0x4f5f55, false), ...slip(0.35), ...pane(0, 0.44, 0.33, 0.11, 0.1),
      { shape: box(0.025, 0.03, 0.2), hex: DARK_WOOD, at: [0, 0.68, 0.42] }, { shape: box(0.008, 0.2, 0.008), hex: ROPE, at: [0, 0.57, 0.5] }, ...pane(0.23, 0.3, -0.12, 0.08, 0.1, 1), ...pane(0.23, 0.3, 0.14, 0.08, 0.1, 1)],
    // Out on stilts, with a gallery around it.
    d: () => [...piles([[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.06], [0.26, 0.06], [-0.26, 0.4], [0.26, 0.4]], 0.14), { shape: box(0.6, 0.03, 0.82), hex: GREY_WOOD, at: [0, 0.14, 0.06] },
      ...house(0.44, 0.26, 0.54, 0.2, 0.15), ...doors(0.27, 0.13, 0.2, 0.15, 0x4a3728, false), ...pane(-0.15, 0.3, 0.27, 0.06, 0.08), ...pane(0.15, 0.3, 0.27, 0.06, 0.08), ...pane(0.22, 0.3, 0, 0.09, 0.09, 1), ...pane(-0.22, 0.3, 0, 0.09, 0.09, 3),
      ...[-0.28, 0, 0.28].map((x) => ({ shape: box(0.014, 0.12, 0.014), hex: WHITE, at: [x, 0.21, 0.46] })), { shape: box(0.58, 0.012, 0.014), hex: WHITE, at: [0, 0.27, 0.46] }],
  };
  const fallenHouse = (w, d, h) => build([
    { shape: box(w + 0.05, 0.12, d), hex: DARK_STONE, at: [0, 0.03, 0] },
    { shape: box(w, h, 0.03), hex: ANY, wall: true, at: [0, 0.08 + h / 2, -d / 2], turn: [0.06, 0, 0] },
    { shape: box(0.03, h * 0.7, d * 0.6), hex: ANY, wall: true, at: [-w / 2, 0.08 + h * 0.35, -d * 0.18], turn: [0, 0, 0.08] },
    { shape: box(0.03, h * 0.4, d * 0.4), hex: ANY, wall: true, at: [w / 2, 0.08 + h * 0.2, -d * 0.26] },
    { shape: box(w * 0.9, 0.025, d * 0.6), hex: ANY, roof: true, at: [0.05, 0.16, 0.06], turn: [0.35, 0.3, 0.3] },
    ...[[-0.1, 0.24, 0.9], [0.14, 0.2, -0.7], [0, 0.18, 1.3]].map(([x, y, lean]) => ({ shape: box(0.025, 0.42, 0.025), hex: DARK_WOOD, at: [x, y, 0.05], turn: [0.5, 0, lean] })),
  ]);

  // Warehouses in a town, tall and narrow, with a hoist under the ridge.
  function warehouse(floors, width) {
    const wall = 0.12 + floors * 0.26;
    const front = 0.33;
    return build([
      { shape: box(width + 0.05, 0.14, 0.72), hex: DARK_STONE, at: [0, 0.07, 0] },
      ...house(width, wall, 0.66, 0.3, 0.12),
      ...Array.from({ length: floors }, (_, n) => {
        const y = 0.26 + n * 0.26;
        const hatch = { shape: new THREE.PlaneGeometry(0.13, 0.17), hex: 0x5d4230, at: [0, y, front + 0.01] };
        return [hatch, ...[-1, 1].flatMap((side) => pane(side * width * 0.33, y, front, 0.075, 0.1)), ...[-0.17, 0.12].flatMap((z) => [...pane(width / 2, y, z, 0.08, 0.1, 1), ...pane(-width / 2, y, z, 0.08, 0.1, 3)])];
      }).flat(),
      { shape: new THREE.PlaneGeometry(0.11, 0.12), hex: 0x5d4230, at: [0, wall + 0.2, front + 0.01] },
      { shape: box(0.03, 0.035, 0.24), hex: DARK_WOOD, at: [0, wall + 0.33, front + 0.1] },
      { shape: box(0.007, wall * 0.62, 0.007), hex: ROPE, at: [0, wall * 0.7 + 0.11, front + 0.2] },
      crate(0, wall * 0.36, front + 0.2, 0.09),
    ]);
  }

  // A crane of wood in a town, and of iron in a city.
  function crane(iron) {
    const hex = iron ? 0xc48a2c : DARK_WOOD;
    const [high, reach] = iron ? [1.02, 0.9] : [0.66, 0.6];
    return build([
      ...(iron ? [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]].map(([x, z]) => ({ shape: box(0.035, 0.42, 0.035), hex: IRON, at: [x, 0.38, z], turn: [-z * 0.5, 0, x * 0.5] })) : [{ shape: post(0.1, 0.13, 0.16, 7), hex: DARK_STONE, at: [0, 0.22, 0] }]),
      { shape: box(iron ? 0.26 : 0.14, 0.18, iron ? 0.24 : 0.14), hex: iron ? 0xa3412f : WOOD, at: [0, iron ? 0.68 : 0.36, -0.03] },
      { shape: box(0.045, high - 0.3, 0.045), hex, at: [0, high * 0.62 + 0.1, 0] },
      { shape: box(0.04, 0.045, Math.hypot(reach, 0.36)), hex, at: [0, high + 0.02, reach / 2], turn: [-Math.atan2(0.36, reach), 0, 0] },
      { shape: box(0.014, 0.014, reach * 0.95), hex: IRON, at: [0, high + 0.14, reach / 2 - 0.02], turn: [-0.12, 0, 0] },
      { shape: box(0.008, 0.62, 0.008), hex: IRON, at: [0, high - 0.12, reach - 0.02] },
      crate(0, high - 0.5, reach - 0.02, 0.1),
    ]);
  }

  // Quays of stone, one tile long, that join up along the shore.
  const quay = (broken) => build([
    { shape: box(1.06, 0.5, 0.86), hex: STONE, at: [0, broken ? -0.13 : -0.09, 0], turn: broken ? [0.05, 0, 0.04] : [0, 0, 0] },
    ...[-0.4, -0.13, 0.14, 0.41].map((x, i) => ({ shape: box(0.25, 0.03, 0.12), hex: [0xc2beb2, 0xb5b1a5][i % 2], at: [x, broken ? 0.13 + uneven(i) * 0.05 : 0.17, 0.38], turn: [0, 0, broken ? uneven(i + 5) * 0.4 : 0] })),
    ...(broken ? [stone(0.13, [0.3, -0.02, 0.6]), stone(0.1, [-0.25, -0.03, 0.62], DARK_STONE)] : [
      { shape: post(0.028, 0.034, 0.08, 7), hex: IRON, at: [-0.3, 0.21, 0.32] }, { shape: post(0.028, 0.034, 0.08, 7), hex: IRON, at: [0.3, 0.21, 0.32] },
      { shape: box(0.04, 0.24, 0.02), hex: DARK_WOOD, at: [0.02, 0.02, 0.45] }]),
  ]);

  const boatOnLand = [
    { shape: hull(0.52, 0.22, 0.09), hex: ANY, wall: true, at: [0, 0.14, 0], turn: [0, 0, Math.PI] },
    ...[-0.13, 0.13].map((z) => ({ shape: box(0.26, 0.04, 0.03), hex: DARK_WOOD, at: [0, 0.02, z] })),
  ];
  const nets = [-0.3, 0, 0.3].map((x) => ({ shape: post(0.011, 0.014, 0.34, 4), hex: WOOD, at: [x, 0.17, 0] }));

  // How the boat, or lighthouse, that is being made has fared: 'worn' or 'dead', or null when it is well.
  let state = null;
  const inState = (name, make) => () => { state = name; try { return make(); } finally { state = null; } };
  // A neglected boat lies full of water and leans over. A dead one was thrown on its side, with its mast broken and a hole in it.
  const lost = (long, pieces) => {
    const shape = build([...pieces.map((piece) => ({ ...piece, glow: 0, sway: 0 })), ...(state === 'dead' ? [
      { shape: new THREE.CircleGeometry(long * 0.1, 5), hex: 0x1d1916, at: [long * 0.18, 0.02, long * 0.06], turn: [0, Math.PI / 2, 0], stretch: [1.5, 0.7, 1] },
      ...[-0.1, 0.02, 0.14].map((z) => ({ shape: box(0.02, long * 0.16, 0.022), hex: GREY_WOOD, at: [long * 0.16, 0.05 + long * 0.05, z * long], turn: [0, 0, 0.35] })),
      ...[[0.42, -0.2, 0.5], [0.5, 0.15, 1.3], [0.36, 0.34, 2.2]].map(([x, z, turn]) => ({ shape: box(0.035, 0.014, long * 0.24), hex: GREY_WOOD, at: [-x * long, long * 0.06 + 0.12, z * long], turn: [0, turn, -0.62] })),
    ] : [])]);
    return state === 'dead' ? shape.rotateZ(0.6).rotateX(-0.1).translate(0, 0.05 + long * 0.07, 0).scale(1.3, 1.3, 1.3) : shape.rotateZ(0.2).rotateX(-0.08).translate(0, -0.035 - long * 0.02, 0);
  };
  // All pieces of a boat ride on the waves. `wakes` are the slivers of foam behind it.
  const boat = (long, pieces) => state ? lost(long, pieces) : build([
    ...pieces.map((piece) => ({ hover: SAILS, ...piece })),
    ...Array.from({ length: 7 }, (_, i) => ({
      shape: new THREE.CircleGeometry(1, 4).rotateX(-Math.PI / 2).scale(0.013 + (i % 3) * 0.004, 1, 0.1 + (i % 2) * 0.05), hex: WHITE,
      at: [(i % 2 ? 1 : -1) * (0.03 + (i % 3) * 0.022), 0, -long * 0.46], hover: WAKE + i * 0.13,
    })),
  ]);
  const person = (z, y, hex) => state ? [] : [{ shape: cone(0.034, 0.1, 5), hex, at: [0, y + 0.05, z] }, { shape: ball(0.022), hex: 0xe0b48e, at: [0, y + 0.115, z] }];
  const inside = (long, wide, y, hex = 0xb08a5e) => ({ shape: deck(long, wide), hex, at: [0, y, 0] });
  const mast = (high, z, y = 0.05) => state === 'dead' && high > 0.5
    ? { shape: post(0.01, 0.016, high * 0.62, 5), hex: DARK_WOOD, at: [0, y + high * 0.31, z] }
    : { shape: post(0.008, 0.013, high, 5), hex: 0xb8915f, at: [0, y + high / 2, z] };
  // Sails rot away: only a rag is left, and then nothing.
  const sails = (list) => list.map(([corners, belly, hex, sway]) => (state ? { shape: cloth(corners.map(([y, z], i) => [i ? corners[0][0] + (y - corners[0][0]) * 0.3 : y, z * 0.8]), 0.02), hex: 0x9a8f7a } : { shape: cloth(corners, belly), hex, sway })).slice(0, state === 'dead' ? 0 : state ? 1 : 9);
  // Lamps and booms that hang in the rigging come down with the mast.
  const aloft = (piece) => (state === 'dead' ? [] : [piece]);
  const BOATS_BY_NAME = {
    'boat-row': () => boat(0.46, [
      { shape: hull(0.46, 0.19, 0.055), hex: ANY, wall: true }, inside(0.44, 0.18, 0.045, 0x6f5238),
      ...[-0.1, 0.06].map((z) => ({ shape: box(0.16, 0.012, 0.035), hex: 0xcaa878, at: [0, 0.06, z] })),
      ...person(-0.03, 0.055, 0x3f5f7a),
      ...[-1, 1].map((side) => ({ shape: box(0.26, 0.009, 0.012), hex: 0xd8c39a, at: [side * 0.17, 0.055, 0.03], turn: [0, side * 0.25, side * -0.24] })),
    ]),
    'boat-fishing': () => boat(0.72, [
      { shape: hull(0.72, 0.27, 0.11, { bow: 0.07 }), hex: ANY, wall: true }, { shape: hull(0.73, 0.275, 0.02, { low: -0.1, bow: -0.01 }), hex: 0x7d3328 }, inside(0.69, 0.25, 0.1),
      { shape: box(0.15, 0.16, 0.17), hex: WHITE, at: [0, 0.18, -0.13] }, { shape: box(0.18, 0.02, 0.21), hex: 0x3f5560, at: [0, 0.265, -0.13] },
      ...pane(0, 0.2, -0.045, 0.09, 0.055).slice(1), ...pane(0.075, 0.2, -0.13, 0.07, 0.055, 1).slice(1), ...pane(-0.075, 0.2, -0.13, 0.07, 0.055, 3).slice(1),
      mast(0.42, 0.06, 0.1), ...aloft({ shape: box(0.012, 0.012, 0.28), hex: 0xb8915f, at: [0, 0.34, 0.16], turn: [-0.5, 0, 0] }),
      ...aloft({ shape: ball(0.02), hex: 0xffe2a0, at: [0, 0.52, 0.06], glow: LAMP }), crate(0.05, 0.1, 0.13, 0.055), { shape: ball(0.05), hex: 0x4f7a68, at: [-0.04, 0.115, 0.16], stretch: [1.1, 0.6, 1.1] },
    ]),
    'boat-sail': () => boat(0.68, [
      { shape: hull(0.68, 0.23, 0.08, { bow: 0.05 }), hex: ANY, wall: true }, inside(0.65, 0.21, 0.075, 0xcaa06a), { shape: box(0.11, 0.05, 0.17), hex: WHITE, at: [0, 0.1, 0.06] },
      mast(0.86, 0.06, 0.07), { shape: box(0.012, 0.012, 0.36), hex: 0xb8915f, at: [0, 0.17, -0.12] },
      ...sails([[[[0.19, 0.04], [0.9, 0.05], [0.19, -0.29]], 0.05, 0xfdfbf2, 0.25], [[[0.13, 0.33], [0.72, 0.07], [0.15, 0.09]], 0.04, 0xf3ead2, 0.25]]),
      ...person(-0.2, 0.08, 0xc0563f),
    ]),
    // An old working boat with brown sails.
    'boat-cutter': () => boat(0.98, [
      { shape: hull(0.98, 0.33, 0.13, { bow: 0.08 }), hex: ANY, wall: true }, inside(0.94, 0.31, 0.12), { shape: box(0.17, 0.07, 0.2), hex: 0x8a5a3c, at: [0, 0.155, -0.28] },
      mast(1.12, 0.1, 0.11), mast(0.66, -0.33, 0.11), { shape: box(0.012, 0.012, 0.34), hex: 0xb8915f, at: [0, 0.21, 0.58], turn: [-0.18, 0, 0] },
      ...sails([[[[0.26, 0.08], [0.98, 0.09], [1.06, -0.2], [0.26, -0.24]], 0.07, 0xa5553a, 0.2], [[[0.26, -0.35], [0.68, -0.35], [0.26, -0.58]], 0.04, 0xb5633f, 0.2], [[[0.26, 0.72], [1.02, 0.12], [0.24, 0.14]], 0.05, 0xc27a4c, 0.2]]),
      ...aloft({ shape: ball(0.022), hex: 0xffe2a0, at: [0, 1.25, 0.1], glow: LAMP }),
    ]),
    // A small white steamer with two rows of windows.
    'boat-ferry': () => boat(1.3, [
      { shape: hull(1.3, 0.42, 0.17, { bow: 0.07, stern: 0.85 }), hex: 0xf4f3ec }, { shape: hull(1.31, 0.425, 0.03, { low: -0.1, bow: 0, stern: 0.85 }), hex: ANY, wall: true }, inside(1.25, 0.4, 0.16, 0xb99468),
      { shape: box(0.3, 0.15, 0.72), hex: 0xfaf9f4, at: [0, 0.235, -0.06] }, { shape: box(0.33, 0.018, 0.78), hex: 0xd9d4c4, at: [0, 0.315, -0.06] }, { shape: box(0.22, 0.12, 0.3), hex: 0xfaf9f4, at: [0, 0.38, 0.08] }, { shape: box(0.25, 0.016, 0.34), hex: 0x4f5f66, at: [0, 0.448, 0.08] },
      ...[-0.32, -0.18, -0.04, 0.1, 0.24].flatMap((z) => [...pane(0.15, 0.245, z, 0.075, 0.06, 1).slice(1), ...pane(-0.15, 0.245, z, 0.075, 0.06, 3).slice(1)]), ...pane(0, 0.39, 0.23, 0.16, 0.05).slice(1),
      { shape: post(0.055, 0.06, 0.24, 8), hex: ANY, wall: true, at: [0, 0.47, -0.2] }, { shape: post(0.057, 0.057, 0.04, 8), hex: 0x2d3033, at: [0, 0.6, -0.2] }, mast(0.36, 0.36, 0.17), { shape: ball(0.022), hex: 0xffe2a0, at: [0, 0.55, 0.36], glow: LAMP },
    ]),
    // What is left of one, half under water.
    'boat-wreck': () => build([
      { shape: hull(0.72, 0.27, 0.11), hex: 0x6a5b4c, at: [0, -0.02, 0], turn: [0.16, 0, 0.5] },
      { shape: post(0.008, 0.013, 0.5, 5), hex: GREY_WOOD, at: [-0.14, 0.16, 0.05], turn: [0.2, 0, 1] },
      ...[-0.16, 0, 0.15].map((z) => ({ shape: box(0.018, 0.16, 0.02), hex: GREY_WOOD, at: [0.13, 0.06, z], turn: [0, 0, -0.3] })),
    ]),
  };

  // Lighthouses. `light` is the height of the lamp, which the beam goes out from.
  const lantern = (y, size, hex) => [
    { shape: post(size * 1.55, size * 1.4, 0.05, 10), hex: IRON, at: [0, y - 0.02, 0] },
    ...Array.from({ length: 8 }, (_, i) => ({ shape: box(0.01, 0.1, 0.01), hex: IRON, at: [Math.cos(i * 0.785) * size * 1.45, y + 0.05, Math.sin(i * 0.785) * size * 1.45] })),
    { shape: post(size * 0.92, size * 0.92, 0.2, 8), hex: 0xffe9b0, at: [0, y + 0.11, 0], glow: LAMP },
    ...[0, 1, 2, 3].map((i) => ({ shape: box(0.016, 0.2, 0.016), hex: IRON, at: [Math.cos(i * 1.571 + 0.78) * size * 0.95, y + 0.11, Math.sin(i * 1.571 + 0.78) * size * 0.95] })),
    { shape: cone(size * 1.25, 0.15, 8), hex, at: [0, y + 0.285, 0] }, { shape: ball(0.022), hex, at: [0, y + 0.375, 0] },
  ];
  const lit = (geometry, light) => { geometry.userData.light = light; return geometry; };
  // Neglect: rust runs down from the gallery, ivy climbs up, and boards cover a broken window.
  const REACH = { 1.84: 0.19, 1.54: 0.175, 1.47: 0.245, 1.79: 0.08, 1.45: 0.135 }; // how thick the tower is up there, by the height of its lamp
  const raise = (pieces, light) => lit(build(state ? [
    ...pieces.map((piece) => (piece.glow === LAMP ? { ...piece, hex: 0x59615f, glow: 0 } : piece)),
    ...[0.2, 0.75, 1.15, 1.9, 2.8, 4.4, 5.6].map((a, i) => { const long = 0.2 + (i % 3) * 0.13; const r = REACH[light] + 0.012; return { shape: box(0.024 + (i % 2) * 0.014, long, 0.012), hex: [0x7d4327, 0x8f5530][i % 2], at: [Math.sin(a) * r, light - 0.17 - long / 2, Math.cos(a) * r], turn: [-0.06, a, 0] }; }),
    ...[[0.5, 0.06, 0.13], [0.62, 0.22, 0.1], [0.78, 0.35, 0.075], [0.98, 0.08, 0.11], [0.3, 0.05, 0.09], [0.7, 0.48, 0.05]].map(([a, y, size], i) => { const r = light === 1.45 ? 0.36 : 0.29 - y * 0.12; return { shape: ball(size), hex: [0x4a6a35, 0x5d7a3c][i % 2], at: [Math.sin(a) * r, y + 0.03, Math.cos(a) * r], stretch: [1, 1.15, 1] }; }),
    ...[0.35, -0.3].map((lean, i) => ({ shape: box(0.14, 0.026, 0.014), hex: GREY_WOOD, at: [Math.SQRT1_2 * (REACH[light] + 0.075), light - 0.62 + i * 0.03, Math.SQRT1_2 * (REACH[light] + 0.075)], turn: [0, Math.PI / 4, lean] })),
    { shape: box(0.01, 0.1, 0.01), hex: IRON, at: [REACH[light] + 0.06, light - 0.2, 0.12], turn: [0.5, 0, 0.9] },
  ] : pieces), light);
  // The tower in rings: [radius, height, colour], from the bottom up.
  const tower = (rings, sides = 10) => { let y = 0; return rings.map(([low, high, tall, hex]) => { y += tall; return { shape: post(high, low, tall, sides), hex, at: [0, y - tall / 2, 0] }; }); };
  const round = (y, r, turn = 0.785) => ({ shape: new THREE.PlaneGeometry(0.07, 0.1), hex: 0x5d7484, at: [Math.sin(turn) * (r + 0.008), y, Math.cos(turn) * (r + 0.008)], turn: [0, turn, 0], glow: WINDOW });
  const base = (r) => ({ shape: post(r, r + 0.05, 0.14, 10), hex: DARK_STONE, at: [0, 0, 0] });
  const RED = 0xb8392e;
  const TOWERS = {
    banded: () => raise([base(0.3), ...tower([[0.26, 0.243, 0.34, WHITE], [0.243, 0.226, 0.34, RED], [0.226, 0.21, 0.34, WHITE], [0.21, 0.194, 0.34, RED], [0.194, 0.178, 0.34, WHITE]]), round(0.5, 0.236), round(1.18, 0.204), ...lantern(1.73, 0.12, RED)], 1.84),
    white: () => raise([base(0.34), ...tower([[0.3, 0.17, 1.35, 0xfaf8f0], [0.2, 0.2, 0.05, 0x3f5f7a]], 8), round(0.45, 0.255), round(0.95, 0.208), ...lantern(1.43, 0.125, 0x3f5f7a)], 1.54),
    stone: () => raise([base(0.36), ...tower([[0.32, 0.3, 0.42, 0x9a968a], [0.29, 0.26, 0.42, 0xaaa598], [0.26, 0.235, 0.42, 0x98948a], [0.27, 0.27, 0.07, 0x87847b]], 9), round(0.62, 0.275), round(1.05, 0.245), ...lantern(1.36, 0.14, 0x4f5a52)], 1.47),
    // Iron legs around a thin stair, as on Swedish skerries.
    iron: () => raise([
      ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * Math.PI / 3; return { shape: post(0.014, 0.018, 1.7, 5), hex: RED, at: [Math.cos(a) * 0.22, 0.83, Math.sin(a) * 0.22], turn: [-Math.sin(a) * 0.115, 0, Math.cos(a) * 0.115] }; }),
      ...[0.4, 0.85, 1.3].map((y, n) => ({ shape: new THREE.TorusGeometry(0.27 - n * 0.052, 0.011, 4, 6).rotateX(Math.PI / 2), hex: RED, at: [0, y, 0] })),
      { shape: post(0.075, 0.075, 1.65, 8), hex: WHITE, at: [0, 0.82, 0] }, round(0.7, 0.075), round(1.3, 0.075), { shape: post(0.36, 0.4, 0.12, 8), hex: DARK_STONE, at: [0, 0, 0] }, ...lantern(1.68, 0.115, RED),
    ], 1.79),
    // The keeper lives in the house around it.
    cottage: () => raise([
      { shape: box(0.66, 0.16, 0.5), hex: DARK_STONE, at: [0, 0.02, 0] }, { shape: box(0.6, 0.34, 0.44), hex: 0xf3ecd8, at: [0, 0.25, 0] },
      { shape: hipped(0.35, 0.27, 0.13, 0.05, 0.24), hex: 0x9a4a38, at: [0, 0.41, 0] }, ...pane(-0.17, 0.27, 0.22, 0.09, 0.11), ...pane(0.17, 0.27, 0.22, 0.09, 0.11), ...pane(0.3, 0.27, 0, 0.09, 0.11, 1), ...pane(-0.3, 0.27, 0, 0.09, 0.11, 3),
      { shape: new THREE.PlaneGeometry(0.1, 0.19), hex: 0x3f5f7a, at: [0, 0.18, 0.226] }, { shape: post(0.13, 0.15, 0.95, 8), hex: 0xf8f3e4, at: [0, 0.85, 0] }, round(1.05, 0.13), ...lantern(1.34, 0.105, 0x9a4a38),
    ], 1.45),
  };
  // Broken off halfway, with the lantern beside it.
  const brokenTower = (hexes, r) => build([
    base(r + 0.04), ...tower([[r, r * 0.92, 0.3, hexes[0]], [r * 0.92, r * 0.86, 0.3, hexes[1]]], 9), { shape: post(r * 0.6, r * 0.86, 0.22, 5), hex: hexes[0], at: [r * 0.12, 0.7, 0], turn: [0.1, 0.4, -0.16] },
    { shape: post(r * 0.72, r * 0.72, 0.03, 9), hex: 0x2d2a27, at: [0, 0.605, 0] },
    { shape: post(r * 0.72, r * 0.8, 0.42, 9), hex: hexes[1], at: [r * 1.75, r * 0.5, 0.18], turn: [1.4, 0, 0.9] }, { shape: cone(0.15, 0.15, 8), hex: IRON, at: [r * 1.3, 0.06, 0.55], turn: [2.1, 0, 0.5] },
    ...[[-0.35, 0.03, 0.22], [-0.2, 0.02, 0.42], [0.1, 0.03, 0.4], [0.5, 0.02, -0.12]].map((at, i) => stone(0.06 + (i % 2) * 0.03, at, hexes[i % 2])),
  ]);

  return {
    ...Object.fromEntries([2, 3, 4, 5, 6, 7].flatMap((long) => [[`pier-${long}`, () => pier(long, false)], [`pier-${long}-worn`, () => pier(long, false, true)], [`pier-${long}-ruin`, () => pier(long, true)]])),
    ...Object.fromEntries(Object.entries(BOATHOUSES).map(([letter, make]) => [`boathouse-${letter}`, () => build(make())])),
    'boathouse-ruin': () => fallenHouse(0.46, 0.62, 0.3),
    'warehouse-a': () => warehouse(2, 0.52), 'warehouse-b': () => warehouse(3, 0.46), 'warehouse-c': () => warehouse(2, 0.64),
    'warehouse-ruin': () => fallenHouse(0.52, 0.68, 0.62),
    'crane-wood': () => crane(false), 'crane-iron': () => crane(true),
    'crane-ruin': () => build([{ shape: post(0.1, 0.13, 0.16, 7), hex: DARK_STONE, at: [0, 0.2, 0] }, { shape: box(0.045, 0.5, 0.045), hex: DARK_WOOD, at: [0.05, 0.42, 0], turn: [0.1, 0, -0.25] }, { shape: box(0.04, 0.045, 0.7), hex: DARK_WOOD, at: [0.2, 0.2, 0.3], turn: [0.2, 0.5, 0.3] }]),
    quay: () => quay(false), 'quay-ruin': () => quay(true),
    'boat-up': () => build(boatOnLand),
    nets: () => build([...nets, { shape: box(0.62, 0.012, 0.012), hex: WOOD, at: [0, 0.32, 0] },
      ...[[-0.2, 0.17, 0x5d8a7a], [-0.02, 0.2, 0x74624a], [0.17, 0.15, 0x5a7d94]].map(([x, h, hex]) => ({ shape: box(0.15, h, 0.012), hex, at: [x, 0.31 - h / 2, 0], sway: 1.4, hang: 0.31 })),
      ...[-0.24, -0.1, 0.06, 0.2].map((x, i) => ({ shape: ball(0.019), hex: [0xd9632f, 0xf0c04a][i % 2], at: [x, 0.13 + (i % 2) * 0.03, 0.01], sway: 1.4, hang: 0.31 }))]),
    'nets-ruin': () => build([{ ...nets[0], shape: nets[0].shape.clone(), turn: [0.5, 0, 0.6] }, { shape: box(0.6, 0.012, 0.012), hex: GREY_WOOD, at: [0.05, 0.05, 0.05], turn: [0, 0.4, 0.12] }, { shape: ball(0.09), hex: 0x6b6350, at: [-0.05, 0.02, 0.02], stretch: [1.6, 0.35, 1.1] }]),
    cargo: () => build([crate(-0.13, 0, 0, 0.13), crate(0.03, 0, 0.07, 0.1, 0x9a7350), crate(-0.12, 0.1, 0.01, 0.08, 0xc2a06e), barrel(0.14, 0, -0.03), barrel(0.21, 0, 0.05, 0x74553c), barrel(0.12, 0, 0.13),
      { shape: new THREE.TorusGeometry(0.05, 0.017, 5, 9).rotateX(Math.PI / 2), hex: ROPE, at: [-0.02, 0.02, 0.2] }]),
    ...BOATS_BY_NAME,
    ...Object.fromEntries(['row', 'fishing', 'sail', 'cutter', 'ferry'].flatMap((kind) => ['worn', 'dead'].map((name) => [`boat-${kind}-${name}`, inState(name, BOATS_BY_NAME[`boat-${kind}`])]))),
    ...Object.fromEntries(LIGHTHOUSES.map((name) => [`lighthouse-${name}`, TOWERS[name]])),
    ...Object.fromEntries(LIGHTHOUSES.map((name) => [`lighthouse-${name}-worn`, inState('worn', TOWERS[name])])),
    'lighthouse-banded-ruin': () => brokenTower([WHITE, RED], 0.26), 'lighthouse-white-ruin': () => brokenTower([0xfaf8f0, 0xe8e4d8], 0.29), 'lighthouse-stone-ruin': () => brokenTower([0x9a968a, 0xaaa598], 0.31), 'lighthouse-cottage-ruin': () => brokenTower([0xf3ecd8, 0x9a4a38], 0.27),
    // The iron one bends over instead.
    'lighthouse-iron-ruin': () => build([
      { shape: post(0.36, 0.4, 0.12, 8), hex: DARK_STONE, at: [0, 0, 0] },
      ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * Math.PI / 3; return { shape: post(0.014, 0.018, 0.55 + (i % 3) * 0.2, 5), hex: 0x8a4a36, at: [Math.cos(a) * 0.26 + 0.06, 0.3 + (i % 3) * 0.08, Math.sin(a) * 0.26], turn: [-Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2 - 0.25] }; }),
      { shape: post(0.075, 0.075, 0.6, 8), hex: WHITE, at: [0.08, 0.34, 0], turn: [0, 0, -0.22] }, { shape: post(0.075, 0.075, 0.7, 8), hex: WHITE, at: [0.5, 0.42, 0.1], turn: [0.2, 0, -1.25] },
      { shape: post(0.17, 0.16, 0.05, 10), hex: IRON, at: [0.84, 0.2, 0.18], turn: [0.3, 0, -1.2] }, { shape: cone(0.14, 0.15, 8), hex: RED, at: [0.95, 0.1, 0.3], turn: [1.9, 0, -0.5] },
    ]),
  };
}
