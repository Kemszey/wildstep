// The shapes of every building, and the small things around them.
// Shapes only: the colours of walls and roofs, and the exact height and width, are
// chosen for each building by towns.js and materials.js. So one shape here gives
// hundreds of different houses, without more work for the phone.
import * as THREE from 'three';

const WHITE = 0xf4f1e6;
const STONE = 0x9a978f;
const SAND = 0xb7b0a0;
const DARK = 0x4a3728;
const IRON = 0x55524f;
const WOOD = 0x6b4a33;
const COPPER = 0x6fa58d;
const ANY = 0xffffff; // painted later

const shapeOf = (corners) => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  return shape;
};
// Roof shapes. `w` and `d` are half the width and depth, and `h` is the height.
// The two slopes of a pitched roof, and the triangles of wall at its ends.
export const slopes = (w, d, h) => shapeOf([
  [-w, 0, d], [w, 0, d], [w, h, 0], [-w, 0, d], [w, h, 0], [-w, h, 0],
  [w, 0, -d], [-w, 0, -d], [-w, h, 0], [w, 0, -d], [-w, h, 0], [w, h, 0],
]);
export const ends = (w, d, h) => shapeOf([[w, 0, d], [w, 0, -d], [w, h, 0], [-w, 0, -d], [-w, 0, d], [-w, h, 0]]);
// Four sides leaning in to a smaller top, which is `tw` by `td`.
export const hipped = (w, d, tw, td, h) => {
  const low = [[-w, 0, d], [w, 0, d], [w, 0, -d], [-w, 0, -d]];
  const top = [[-tw, h, td], [tw, h, td], [tw, h, -td], [-tw, h, -td]];
  const sides = [0, 1, 2, 3].flatMap((i) => {
    const n = (i + 1) % 4;
    return [low[i], low[n], top[n], low[i], top[n], top[i]];
  });
  return shapeOf([...sides, top[0], top[1], top[2], top[0], top[2], top[3]]);
};

export function makeBuildings({ build, box, post, cone, ball, WINDOW, LAMP, SPIN, PARTS, SEASONAL, twigs }) {
  const { LEAF, CROP, BLOOM, FRUIT } = SEASONAL;
  const { LEG, OTHER_LEG, HEAD, TAIL, SHADE } = PARTS;
  // A flat picture on a wall, which is much lighter to draw than a box.
  // `facing` is 0 for the front, then right, back and left.
  const panel = (x, y, z, w, h, hex, facing = 0, more = {}) => (
    { shape: new THREE.PlaneGeometry(w, h), hex, at: [x, y, z], turn: [0, (facing * Math.PI) / 2, 0], ...more });
  const glass = (x, y, z, w, h, sideways = false, facing = sideways ? (x > 0 ? 1 : 3) : (z > 0 ? 0 : 2)) => {
    const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][facing];
    return [
      panel(x + dx * 0.007, y, z + dz * 0.007, w + 0.035, h + 0.035, WHITE, facing),
      panel(x + dx * 0.012, y, z + dz * 0.012, w, h, 0x5d7484, facing, { glow: WINDOW }),
    ];
  };
  // Rows of windows on all four sides.
  function windows(width, depth, floors, { base, storey, front, side, from = 0, w = 0.075, h = 0.11 }) {
    const pieces = [];
    for (let floor = from; floor < floors; floor++) {
      const y = base + (floor + 0.5) * storey;
      for (let i = 0; i < front; i++) {
        const x = ((i + 0.5) / front - 0.5) * (width - 0.06);
        for (const end of [-1, 1]) pieces.push(...glass(x, y, end * (depth / 2), w, h));
      }
      for (let i = 0; i < side; i++) {
        const z = ((i + 0.5) / side - 0.5) * (depth - 0.06);
        for (const end of [-1, 1]) pieces.push(...glass(end * (width / 2), y, z, w, h, true));
      }
    }
    return pieces;
  }
  const footing = (width, depth) => ({ shape: box(width + 0.04, 0.2, depth + 0.04), hex: 0x8b8a84, at: [0, -0.04, 0] });
  const ledge = (width, depth, y, hex = WHITE) => ({ shape: box(width + 0.05, 0.03, depth + 0.05), hex, at: [0, y, 0] });
  const door = (z, x = 0, hex = DARK) => [
    panel(x, 0.15, z + 0.007, 0.13, 0.2, WHITE), panel(x, 0.14, z + 0.012, 0.1, 0.18, hex)];
  const chimney = (x, y, z) => ({ shape: box(0.09, 0.26, 0.09), hex: 0x8f6a5a, at: [x, y, z] });
  const smoking = (geometry, x, y, z) => {
    geometry.userData.chimney = [x, y, z];
    return geometry;
  };

  // A roof over walls of this width and depth, standing at height `y`.
  function roof(kind, width, depth, h, y, boards = false) {
    const [w, d] = [width / 2, depth / 2];
    const cover = (shape, up = 0, turn = [0, 0, 0]) => ({ shape, hex: ANY, roof: true, at: [0, y + up, 0], turn });
    if (kind === 'hip') return [cover(hipped(w + 0.05, d + 0.05, Math.max(0.02, w - d * 0.9), 0.01, h))];
    if (kind === 'mansard') {
      return [
        cover(hipped(w + 0.02, d + 0.02, w - 0.09, d - 0.09, h * 0.8)),
        cover(hipped(w - 0.07, d - 0.07, w * 0.5, 0.02, h * 0.3), h * 0.8),
      ];
    }
    if (kind === 'barn') {
      return [
        cover(hipped(w + 0.04, d + 0.05, w + 0.04, d * 0.6, h * 0.65)),
        cover(slopes(w + 0.04, d * 0.6, h * 0.35), h * 0.65),
        { shape: ends(w + 0.04, d * 0.6, h * 0.35), hex: ANY, roof: true, at: [0, y + h * 0.65, 0] },
      ];
    }
    // A pitched roof. With `front`, its end faces the street.
    const front = kind === 'front';
    const [along, across] = front ? [d + 0.05, w + 0.05] : [w + 0.05, d + 0.06];
    const turn = [0, front ? Math.PI / 2 : 0, 0];
    const pieces = [
      cover(slopes(along, across, h), 0, turn),
      { shape: ends(along - 0.05, across, h), hex: ANY, wall: true, at: [0, y, 0], turn },
    ];
    if (!boards) return pieces;
    // White boards along the edges, as on Swedish cottages.
    const [length, lean] = [Math.hypot(across, h), Math.atan2(h, across)];
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) {
        const [out, half] = [end * along, side * across * 0.5];
        pieces.push(front
          ? { shape: box(length, 0.03, 0.02), hex: WHITE, at: [half, y + h / 2, out], turn: [0, 0, -side * lean] }
          : { shape: box(0.02, 0.03, length), hex: WHITE, at: [out, y + h / 2, half], turn: [side * lean, 0, 0] });
      }
    }
    return pieces;
  }

  // A little window house on the front of a roof.
  const dormer = (x, y, z, w = 0.15) => [
    { shape: box(w, 0.17, 0.2), hex: ANY, wall: true, at: [x, y, z] },
    { shape: slopes(w / 2 + 0.02, 0.11, 0.06), hex: ANY, roof: true, at: [x, y + 0.085, z], turn: [0, Math.PI / 2, 0], stretch: [1.4, 1, 0.9] },
    ...glass(x, y, z + 0.1, w * 0.47, 0.09),
  ];

  // Cottages, with one or two floors.
  function cottage(floors, {
    width = 0.56, depth = 0.42, kind = 'gable', pitch = 0.26, doorAt = 0, doorHex = DARK, stack = [0.14, -0.05],
    porch = false, gableFront = null, shed = false, attic = [], shutters = null, balcony = false,
  }, mirror = false) {
    const storey = 0.27;
    const wall = storey * floors + 0.06;
    const front = depth / 2;
    const pieces = [
      { shape: box(width, wall, depth), hex: ANY, wall: true, at: [0, wall / 2, 0] },
      { shape: box(width + 0.04, 0.08, depth + 0.04), hex: 0x8b8a84 },
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        { shape: box(0.035, wall, 0.035), hex: WHITE, at: [sx * width / 2, wall / 2, sz * front] }))),
      ...roof(kind, width, depth, pitch, wall - 0.01, true),
      { shape: box(0.09, 0.3, 0.09), hex: 0x8f6a5a, at: [stack[0], wall + pitch - 0.06, stack[1]] },
      ...door(front, doorAt, doorHex),
      ...attic.flatMap((x) => dormer(x, wall + 0.1, front - 0.1, 0.14)),
    ];
    const places = width > 0.5 ? [-0.17, 0.17] : [-0.1, 0.1];
    for (let floor = 0; floor < floors; floor++) {
      const y = 0.19 + floor * storey;
      for (const x of floor === 0 ? places : [places[0], ...(balcony ? [] : [doorAt]), places[1]]) {
        const taken = floor === 0 && Math.abs(x - doorAt) < 0.12;
        const hidden = gableFront !== null && Math.abs(x - gableFront) < 0.17;
        if (!taken && !hidden && !(floor && x === doorAt && Math.abs(doorAt - places[1]) < 0.12 && x !== places[1])) {
          pieces.push(...glass(x, y, front, 0.08, 0.095));
          if (shutters) for (const side of [-1, 1]) pieces.push(panel(x + side * 0.075, y, front + 0.01, 0.03, 0.12, shutters));
        }
        if (floor === 0 || x !== doorAt) pieces.push(...glass(x, y, -front, 0.08, 0.095));
      }
      for (const side of [-1, 1]) {
        if (!(shed && side === 1 && floor === 0)) pieces.push(...glass(side * width / 2, y, 0, 0.085, 0.095, true));
      }
    }
    if (kind === 'front') pieces.push(...glass(0, wall + pitch * 0.36, front, 0.06, 0.08));
    if (porch) {
      pieces.push(
        { shape: box(0.28, 0.05, 0.16), hex: 0x9a8a72, at: [doorAt, 0.02, front + 0.08] },
        ...[-0.12, 0.12].map((x) => ({ shape: box(0.022, 0.24, 0.022), hex: WHITE, at: [doorAt + x, 0.16, front + 0.14] })),
        { shape: hipped(0.16, 0.1, 0.11, 0.02, 0.08), hex: ANY, roof: true, at: [doorAt, 0.28, front + 0.08] },
      );
    }
    if (balcony) {
      pieces.push(
        { shape: box(0.26, 0.02, 0.12), hex: WHITE, at: [0, storey + 0.05, front + 0.06] },
        ...[-0.12, -0.06, 0, 0.06, 0.12].map((x) => ({ shape: box(0.012, 0.09, 0.012), hex: WHITE, at: [x, storey + 0.1, front + 0.115] })),
        { shape: box(0.26, 0.012, 0.016), hex: WHITE, at: [0, storey + 0.15, front + 0.115] },
        ...glass(0, storey + 0.17, front, 0.09, 0.16),
      );
    }
    if (gableFront !== null) {
      // A part that comes forward, with a roof end of its own.
      const [w, d] = [0.13, 0.13];
      pieces.push(
        { shape: box(w * 2, wall, d), hex: ANY, wall: true, at: [gableFront, wall / 2, front + d / 2] },
        { shape: slopes(0.19, w + 0.035, pitch * 0.85), hex: ANY, roof: true, at: [gableFront, wall - 0.01, front - 0.02], turn: [0, Math.PI / 2, 0] },
        { shape: ends(0.15, w + 0.035, pitch * 0.85), hex: ANY, wall: true, at: [gableFront, wall - 0.01, front - 0.02], turn: [0, Math.PI / 2, 0] },
        ...[-1, 1].map((side) => ({ shape: box(0.03, wall, 0.03), hex: WHITE, at: [gableFront + side * w, wall / 2, front + d] })),
      );
      for (let floor = 0; floor < floors; floor++) pieces.push(...glass(gableFront, 0.19 + floor * storey, front + d, 0.12, 0.11));
    }
    if (shed) {
      // A lower part built on to the side.
      pieces.push(
        { shape: box(0.17, 0.24, depth * 0.75), hex: ANY, wall: true, at: [width / 2 + 0.08, 0.12, 0] },
        { shape: box(0.23, 0.025, depth * 0.85), hex: ANY, roof: true, at: [width / 2 + 0.09, 0.27, 0], turn: [0, 0, -0.38] },
        ...glass(width / 2 + 0.165, 0.13, 0, 0.09, 0.08, true),
        panel(width / 2 + 0.08, 0.11, depth * 0.375 + 0.008, 0.09, 0.16, WOOD),
      );
    }
    const side = mirror ? -1 : 1;
    return smoking(build(pieces, mirror), side * stack[0], wall + pitch + 0.1, stack[1]);
  }
  const COTTAGES = {
    a: [{}],
    b: [{ width: 0.62, porch: true, doorHex: 0x3f6b5a, stack: [-0.16, -0.05] }],
    c: [{ width: 0.6, gableFront: -0.15, doorAt: 0.1, doorHex: 0x3d5a78, stack: [0.18, -0.06] }],
    d: [{ width: 0.5, shed: true, attic: [0], shutters: 0x4f6b52, stack: [-0.15, -0.05] }],
    e: [{ width: 0.44, depth: 0.5, kind: 'front', pitch: 0.32, doorHex: 0x7a3b32, porch: true, stack: [-0.08, -0.12] }],
    f: [{ width: 0.58, kind: 'barn', pitch: 0.34, attic: [-0.15, 0.15], stack: [0, -0.06], shutters: 0x3d5a78 }],
    g: [{ width: 0.6, depth: 0.44, kind: 'hip', pitch: 0.24, balcony: true, doorHex: 0x8a5a2f, stack: [0.1, 0] }, true],
  };

  // Awnings in stripes, and a sign that hangs over the street.
  const awning = (x, y, z, stripes, hex) => Array.from({ length: stripes }, (_, i) => (
    { shape: box(0.077, 0.015, 0.16), hex: i % 2 ? WHITE : hex, at: [x + i * 0.077, y, z], turn: [0.45, 0, 0] }));
  const sign = (x, y, z, hex) => [
    { shape: box(0.012, 0.012, 0.14), hex: IRON, at: [x, y + 0.07, z + 0.07] },
    { shape: box(0.018, 0.1, 0.1), hex, at: [x, y, z + 0.09] },
  ];

  // Town houses stand side by side, with two to four floors.
  function townHouse({
    width = 0.78, depth = 0.66, floors = 3, kind = 'gable', pitch = 0.36, across = 3, attic = [], stepped = false,
    bay = false, balconies = 0, shop = null, trim = WHITE, tallWindows = false, doorAt = 0.24, stack = [0.22, -0.12],
  }, mirror = false) {
    const [storey, base] = [0.25, 0.06];
    const wall = base + floors * storey;
    const front = depth / 2;
    const size = tallWindows ? { w: 0.07, h: 0.15 } : {};
    const pieces = [
      footing(width, depth),
      { shape: box(width, wall, depth), hex: ANY, wall: true, at: [0, wall / 2, 0] },
      ledge(width, depth, wall - 0.01, trim),
      ledge(width - 0.02, depth - 0.02, base + storey, trim),
      ...windows(width, depth, floors, { base, storey, front: across, side: 2, from: 1, ...size }),
      ...roof(kind, width, depth, pitch, wall),
      ...attic.flatMap((x) => dormer(x, wall + 0.12, front - 0.12)),
      ...door(front, doorAt),
      chimney(stack[0], wall + pitch, stack[1]),
    ];
    if (shop) {
      pieces.push(
        ...glass(-0.1, 0.17, front, 0.4, 0.15),
        ...awning(-0.29, 0.3, front + 0.07, 6, shop),
        ...sign(0.34, 0.42, front, shop),
      );
    } else for (const x of [-0.24, 0]) pieces.push(...glass(x, base + storey / 2, front, 0.075, 0.11));
    if (stepped) {
      // Steps up both sides of the end that faces the street.
      [0.78, 0.52, 0.26].forEach((part, i) => pieces.push(
        { shape: box(width * part, 0.15, 0.06), hex: ANY, wall: true, at: [0, wall + 0.07 + i * 0.14, front - 0.02] },
        { shape: box(width * part + 0.03, 0.022, 0.08), hex: trim, at: [0, wall + 0.15 + i * 0.14, front - 0.02] },
      ));
      pieces.push(...glass(0, wall + 0.12, front + 0.01, 0.09, 0.13));
    }
    if (bay) {
      // A window that stands out from the wall, all the way up.
      const tall = (floors - 1) * storey - 0.05;
      const middle = base + storey + tall / 2 + 0.03;
      pieces.push(
        { shape: box(0.24, tall, 0.1), hex: ANY, wall: true, at: [-0.12, middle, front + 0.05] },
        { shape: hipped(0.14, 0.07, 0.06, 0.01, 0.09), hex: ANY, roof: true, at: [-0.12, middle + tall / 2, front + 0.05] },
      );
      for (let floor = 1; floor < floors; floor++) {
        const y = base + (floor + 0.5) * storey;
        pieces.push(...glass(-0.12, y, front + 0.1, 0.14, 0.12), ...glass(0, y, front + 0.05, 0.05, 0.12, true, 1));
      }
    }
    for (let i = 0; i < balconies; i++) {
      const y = base + (i + 1) * storey + 0.03;
      pieces.push(
        { shape: box(0.3, 0.02, 0.1), hex: SAND, at: [0, y, front + 0.05] },
        { shape: box(0.3, 0.07, 0.01), hex: IRON, at: [0, y + 0.045, front + 0.1] },
      );
    }
    const side = mirror ? -1 : 1;
    return smoking(build(pieces, mirror), side * stack[0], wall + pitch + 0.16, stack[1]);
  }
  const TOWN_HOUSES = {
    'row-a': [{ attic: [-0.19, 0.19] }],
    'row-b': [{ floors: 2, pitch: 0.4, attic: [0], across: 4, stack: [-0.25, -0.1] }],
    'row-c': [{ kind: 'front', stepped: true, pitch: 0.44, width: 0.72, stack: [0.2, -0.15] }],
    'row-d': [{ floors: 4, kind: 'hip', pitch: 0.26, bay: true, width: 0.74, stack: [0.18, 0] }, true],
    'row-e': [{ kind: 'mansard', pitch: 0.32, attic: [-0.2, 0.2], balconies: 2, tallWindows: true, trim: SAND, stack: [0.24, -0.08] }],
    'row-f': [{ floors: 2, kind: 'barn', pitch: 0.42, attic: [-0.2, 0.2], bay: true }],
    'row-g': [{ floors: 4, kind: 'gable', pitch: 0.3, across: 2, width: 0.68, tallWindows: true, attic: [0], stack: [-0.2, -0.1] }],
    'shop-a': [{ shop: 0xb5453a, attic: [-0.19, 0.19] }],
    'shop-b': [{ shop: 0x3f7a5a, floors: 2, kind: 'front', stepped: true, pitch: 0.44, stack: [0.22, -0.15] }, true],
    'shop-c': [{ shop: 0x3f6fa8, floors: 4, kind: 'hip', pitch: 0.24, across: 4, trim: SAND, stack: [-0.2, 0] }],
    'shop-d': [{ shop: 0xd09a35, kind: 'mansard', pitch: 0.3, attic: [0], balconies: 1, stack: [0.24, -0.08] }, true],
  };

  // City blocks: three to six floors, with a ground floor of stone and shops.
  function cityBlock({
    floors = 4, width = 0.88, depth = 0.82, top = 'mansard', across = 4, sides = 3, balconies = null, turret = false,
    gable = false, bands = false, ground = SAND, tallWindows = false, awnings = null,
  }, mirror = false) {
    const [storey, base] = [0.25, 0.08];
    const wall = base + floors * storey;
    const front = depth / 2;
    const size = tallWindows ? { w: 0.065, h: 0.155 } : {};
    let [sx, sy, sz] = [0.2, wall + 0.34, -0.14]; // the chimney that smokes
    const pieces = [
      footing(width, depth),
      { shape: box(width, wall, depth), hex: ANY, wall: true, at: [0, wall / 2, 0] },
      { shape: box(width + 0.02, storey + base, depth + 0.02), hex: ground, at: [0, (storey + base) / 2, 0] },
      ledge(width, depth, base + storey + 0.01),
      ledge(width, depth, wall),
      ...[-0.27, 0.27].flatMap((x) => [-1, 1].flatMap((end) => glass(x, 0.19, end * (front + 0.01), 0.2, 0.15))),
      ...[-0.2, 0.2].flatMap((z) => [-1, 1].flatMap((end) => glass(end * (width / 2 + 0.01), 0.19, z, 0.2, 0.15, true))),
      ...door(front + 0.01),
      ...windows(width, depth, floors, { base, storey, front: across, side: sides, from: 1, ...size }),
    ];
    if (bands) for (let floor = 2; floor < floors; floor++) pieces.push(ledge(width - 0.03, depth - 0.03, base + floor * storey));
    if (top === 'flat') {
      // A roof terrace: a low wall, a stair house, plants and a water tank.
      sy = wall + 0.2;
      pieces.push(
        { shape: box(width - 0.02, 0.02, depth - 0.02), hex: 0x77736b, at: [0, wall + 0.02, 0] },
        ...[-1, 1].flatMap((end) => [
          { shape: box(width + 0.02, 0.1, 0.03), hex: ANY, wall: true, at: [0, wall + 0.06, end * front] },
          { shape: box(0.03, 0.1, depth), hex: ANY, wall: true, at: [end * width / 2, wall + 0.06, 0] },
        ]),
        { shape: box(0.24, 0.2, 0.22), hex: ANY, wall: true, at: [-0.2, wall + 0.12, -0.18] },
        { shape: box(0.28, 0.025, 0.26), hex: 0x5d636b, at: [-0.2, wall + 0.23, -0.18] },
        { shape: post(0.09, 0.09, 0.16, 8), hex: 0x8a6a4c, at: [0.24, wall + 0.2, 0.2] },
        { shape: cone(0.11, 0.07, 8), hex: 0x5d636b, at: [0.24, wall + 0.31, 0.2] },
        ...[-1, 1].map((end) => ({ shape: box(0.02, 0.12, 0.12), hex: WOOD, at: [0.24 + end * 0.06, wall + 0.07, 0.2] })),
        ...[[-0.28, 0.24], [-0.14, 0.28], [-0.02, 0.24]].map(([x, z], i) => (
          { shape: ball(0.055 + i * 0.008), hex: [0x5b9a48, 0x7cab4a, 0x4d8a42][i], at: [x, wall + 0.08, z], sway: 0.05 })),
      );
    } else if (top === 'setback') {
      // The highest floor is smaller, with a terrace around it.
      sy = wall + 0.56;
      pieces.push(
        { shape: box(width, 0.02, depth), hex: 0x77736b, at: [0, wall + 0.02, 0] },
        { shape: box(width - 0.2, 0.26, depth - 0.2), hex: ANY, wall: true, at: [0, wall + 0.13, 0] },
        ...windows(width - 0.2, depth - 0.2, 1, { base: wall + 0.01, storey: 0.25, front: 3, side: 2, w: 0.1, h: 0.13 }),
        ...roof('hip', width - 0.2, depth - 0.2, 0.18, wall + 0.26),
        ...[-1, 1].map((end) => ({ shape: box(width, 0.06, 0.012), hex: IRON, at: [0, wall + 0.06, end * front] })),
        ...[-1, 1].map((end) => ({ shape: box(0.012, 0.06, depth), hex: IRON, at: [end * width / 2, wall + 0.06, 0] })),
      );
    } else {
      pieces.push(
        ...roof(top, width, depth, 0.3, wall),
        ...(top === 'mansard' ? [-0.24, 0.24] : []).flatMap((x) => [-1, 1].flatMap((end) => [
          { shape: box(0.14, 0.16, 0.12), hex: ANY, roof: true, at: [x, wall + 0.11, end * (front - 0.07)] },
          ...glass(x, wall + 0.11, end * (front - 0.01), 0.07, 0.09),
        ])),
        chimney(-0.2, wall + 0.34, 0.1),
      );
    }
    pieces.push(chimney(sx, sy, sz));
    if (gable) {
      // A tall middle part, crowned by a roof end of its own.
      pieces.push(
        { shape: box(0.34, wall + 0.14, 0.05), hex: ANY, wall: true, at: [0, (wall + 0.14) / 2, front + 0.025] },
        { shape: ends(0.16, 0.2, 0.2), hex: ANY, wall: true, at: [0, wall + 0.14, front - 0.11], turn: [0, Math.PI / 2, 0] },
        { shape: slopes(0.19, 0.21, 0.2), hex: ANY, roof: true, at: [0, wall + 0.15, front - 0.11], turn: [0, Math.PI / 2, 0] },
        ...door(front + 0.05),
        ...glass(0, wall + 0.17, front + 0.05, 0.1, 0.13),
      );
      for (let floor = 1; floor < floors; floor++) {
        for (const x of [-0.08, 0.08]) pieces.push(...glass(x, base + (floor + 0.5) * storey, front + 0.05, 0.08, 0.13));
      }
    }
    if (turret) {
      // A round corner under a pointed copper roof.
      const [tx, tz] = [width / 2 - 0.05, front - 0.05];
      pieces.push(
        { shape: post(0.15, 0.15, wall - base - storey + 0.2, 8), hex: ANY, wall: true, at: [tx, (wall + base + storey + 0.2) / 2, tz] },
        { shape: post(0.15, 0.05, 0.12, 8), hex: WHITE, at: [tx, base + storey - 0.04, tz] },
        { shape: post(0.17, 0.17, 0.025, 8), hex: WHITE, at: [tx, wall + 0.2, tz] },
        { shape: cone(0.18, 0.36, 8), hex: COPPER, at: [tx, wall + 0.39, tz] },
      );
      for (let floor = 1; floor < floors; floor++) {
        const y = base + (floor + 0.5) * storey;
        pieces.push(...glass(tx, y, tz + 0.142, 0.06, 0.12), ...glass(tx + 0.142, y, tz, 0.06, 0.12, true));
      }
    }
    if (balconies) {
      for (let floor = 2; floor < floors; floor++) {
        for (const x of balconies) {
          pieces.push(
            { shape: box(0.26, 0.02, 0.09), hex: SAND, at: [x, base + floor * storey + 0.03, front + 0.04] },
            { shape: box(0.26, 0.06, 0.01), hex: IRON, at: [x, base + floor * storey + 0.07, front + 0.085] },
          );
        }
      }
    }
    if (awnings) for (const x of [-0.385, 0.155]) pieces.push(...awning(x, 0.3, front + 0.08, 4, awnings));
    return smoking(build(pieces, mirror), (mirror ? -1 : 1) * sx, sy + 0.16, sz);
  }
  const CITY_BLOCKS = {
    a: [{ balconies: [0] }],
    b: [{ floors: 5, turret: true, bands: true }],
    c: [{ floors: 4, top: 'flat', tallWindows: true, across: 5, awnings: 0x3f7a5a }],
    d: [{ floors: 5, top: 'setback', balconies: [-0.2, 0.2], ground: 0x8f8a80 }],
    e: [{ floors: 4, top: 'hip', gable: true, across: 4 }],
    f: [{ floors: 6, width: 0.8, depth: 0.78, tallWindows: true, bands: true, ground: 0x9a8574 }],
    g: [{ floors: 3, turret: true, awnings: 0xb5453a, tallWindows: true }, true],
  };

  // The town hall: tall windows, white pillars, a copper roof and a flag.
  function hall() {
    const [width, depth, wall] = [0.92, 0.66, 0.74];
    const front = depth / 2;
    return build([
      footing(width, depth),
      { shape: box(width, wall, depth), hex: ANY, wall: true, at: [0, wall / 2, 0] },
      ledge(width, depth, wall),
      ...[-0.44, -0.27, -0.1, 0.1, 0.27, 0.44].map((x) => ({ shape: box(0.035, wall, 0.03), hex: WHITE, at: [x, wall / 2, front + 0.01] })),
      ...[-0.355, -0.185, 0.185, 0.355].flatMap((x) => [0.22, 0.54].flatMap((y) => [-1, 1].flatMap((end) => glass(x, y, end * front, 0.08, 0.18)))),
      ...[-0.16, 0.16].flatMap((z) => [0.22, 0.54].flatMap((y) => [-1, 1].flatMap((end) => glass(end * width / 2, y, z, 0.08, 0.18, true)))),
      ...glass(0, 0.54, front, 0.1, 0.18),
      ...door(front),
      { shape: box(0.3, 0.05, 0.14), hex: STONE, at: [0, 0.02, front + 0.08] },
      { shape: slopes(width / 2 + 0.05, front + 0.06, 0.26), hex: COPPER, at: [0, wall, 0] },
      { shape: ends(width / 2, front + 0.06, 0.26), hex: ANY, wall: true, at: [0, wall, 0] },
      { shape: box(0.2, 0.26, 0.2), hex: WHITE, at: [0, wall + 0.32, 0] },
      ...glass(0, wall + 0.34, 0.1, 0.07, 0.12),
      ...glass(0.1, wall + 0.34, 0, 0.07, 0.12, true),
      { shape: cone(0.18, 0.2, 4), hex: COPPER, at: [0, wall + 0.55, 0], turn: [0, Math.PI / 4, 0] },
      { shape: post(0.007, 0.007, 0.34, 4), hex: WHITE, at: [0, wall + 0.8, 0] },
      { shape: box(0.18, 0.09, 0.008), hex: 0x3f6fa8, at: [0.095, wall + 0.91, 0], sway: 0.6 },
    ]);
  }

  // The city's landmark. Its four clock faces are lit all night.
  function clockTower() {
    const face = (x, z, turned) => [
      { shape: turned ? box(0.02, 0.25, 0.25) : box(0.25, 0.25, 0.02), hex: DARK, at: [x, 1.62, z] },
      { shape: turned ? box(0.03, 0.2, 0.2) : box(0.2, 0.2, 0.03), hex: 0xf7f3e2, at: [x, 1.62, z], glow: LAMP },
      { shape: turned ? box(0.04, 0.09, 0.014) : box(0.014, 0.09, 0.04), hex: DARK, at: [x, 1.655, z] },
      { shape: turned ? box(0.04, 0.014, 0.06) : box(0.06, 0.014, 0.04), hex: DARK, at: turned ? [x, 1.62, z + 0.025] : [x + 0.025, 1.62, z] },
    ];
    return build([
      footing(0.62, 0.62),
      { shape: box(0.6, 0.42, 0.6), hex: SAND, at: [0, 0.21, 0] },
      ledge(0.6, 0.6, 0.42),
      { shape: box(0.42, 1.4, 0.42), hex: ANY, wall: true, at: [0, 1.1, 0] },
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ shape: box(0.06, 1.4, 0.06), hex: 0xd8cfb8, at: [sx * 0.2, 1.1, sz * 0.2] }))),
      ...[0.68, 0.98, 1.28].flatMap((y) => [-1, 1].flatMap((end) => [
        ...glass(0, y, end * 0.21, 0.07, 0.14), ...glass(end * 0.21, y, 0, 0.07, 0.14, true)])),
      ...door(0.3),
      ...[-1, 1].flatMap((end) => [...face(0, end * 0.215, false), ...face(end * 0.215, 0, true)]),
      ledge(0.46, 0.46, 1.81),
      { shape: box(0.34, 0.2, 0.34), hex: 0xd8cfb8, at: [0, 1.92, 0] },
      ...[-1, 1].flatMap((end) => [...glass(0, 1.92, end * 0.17, 0.12, 0.11), ...glass(end * 0.17, 1.92, 0, 0.12, 0.11, true)]),
      { shape: cone(0.32, 0.55, 4), hex: COPPER, at: [0, 2.29, 0], turn: [0, Math.PI / 4, 0] },
      { shape: ball(0.035), hex: 0xe8c25a, at: [0, 2.58, 0] },
    ]);
  }

  // The sails turn in the wind, and stop when the place is neglected.
  const MILL_HUB = 1; // the same height is written in materials.js
  function windmill() {
    const sails = [0, 1, 2, 3].flatMap((i) => {
      const angle = (i * Math.PI) / 2 + 0.4;
      const along = (reach) => [Math.sin(angle) * reach, MILL_HUB + Math.cos(angle) * reach, 0.35];
      const turn = [0, 0, -angle];
      return [
        { shape: box(0.022, 0.62, 0.02), hex: WOOD, at: along(0.31), turn, glow: SPIN },
        { shape: box(0.13, 0.44, 0.01), hex: 0xf0eadb, at: along(0.38), turn, glow: SPIN },
      ];
    });
    return build([
      { shape: post(0.36, 0.38, 0.24, 8), hex: STONE, at: [0, 0.02, 0] },
      { shape: post(0.21, 0.33, 0.8, 8), hex: ANY, wall: true, at: [0, 0.52, 0] },
      { shape: post(0.29, 0.29, 0.03, 8), hex: WOOD, at: [0, 0.42, 0] },
      { shape: cone(0.28, 0.27, 8), hex: ANY, roof: true, at: [0, 1.05, 0] },
      { shape: post(0.03, 0.03, 0.2, 6), hex: DARK, at: [0, MILL_HUB, 0.25], turn: [Math.PI / 2, 0, 0] },
      ...door(0.33),
      ...glass(0, 0.66, 0.262, 0.07, 0.1),
      ...glass(0.262, 0.62, 0, 0.07, 0.1, true),
      ...glass(-0.262, 0.62, 0, 0.07, 0.1, true),
      ...sails,
    ]);
  }

  // What is left of a cottage: broken walls, a chimney and fallen beams.
  function cottageRuin(floors, mirror) {
    const [width, depth] = [0.56, 0.42];
    const tall = 0.1 + floors * 0.14;
    const stub = (length, height, x, z, turned) => ({
      shape: turned ? box(0.05, height, length) : box(length, height, 0.05), hex: ANY, wall: true, at: [x, height / 2, z],
    });
    return build([
      { shape: box(width + 0.04, 0.08, depth + 0.04), hex: 0x8b8a84 },
      { shape: box(width - 0.06, 0.02, depth - 0.06), hex: 0x4b4036, at: [0, 0.045, 0] },
      stub(0.36, tall, -0.08, -depth / 2, false),
      stub(0.14, tall * 1.6, -0.2, -depth / 2, false),
      stub(0.16, tall * 0.8, -0.2, depth / 2, false),
      stub(0.1, tall * 0.5, 0.22, depth / 2, false),
      stub(0.26, tall * 1.3, -width / 2, -0.06, true),
      stub(0.18, tall * 0.6, width / 2, -0.1, true),
      { shape: box(0.1, 0.34 + floors * 0.12, 0.1), hex: 0x8f6a5a, at: [0.14, 0.17 + floors * 0.06, -0.05] },
      { shape: box(0.5, 0.035, 0.04), hex: 0x4a3a2c, at: [0, 0.13, 0.06], turn: [0, 0.5, 0.35] },
      { shape: box(0.42, 0.035, 0.04), hex: 0x55432f, at: [0.05, 0.1, 0.12], turn: [0, -0.6, -0.2] },
      { shape: box(0.13, 0.07, 0.1), hex: ANY, wall: true, at: [0.33, 0.03, 0.26], turn: [0.3, 0.7, 0.2] },
      { shape: box(0.09, 0.06, 0.08), hex: 0x8b8a84, at: [-0.34, 0.03, 0.22], turn: [0.2, 0.3, 0.5] },
    ], mirror);
  }

  // Broken walls, with empty window holes, around fallen floors.
  function shell(width, depth, height, mirror = false) {
    const [w, d] = [width / 2, depth / 2];
    const wall = (length, tall, x, z, turned) => (
      { shape: turned ? box(0.06, tall, length) : box(length, tall, 0.06), hex: ANY, wall: true, at: [x, tall / 2, z] });
    const hole = (x, y, z, turned) => (
      { shape: turned ? box(0.07, 0.11, 0.08) : box(0.08, 0.11, 0.07), hex: 0x2f2a26, at: [x, y, z] });
    const holes = [];
    for (let y = 0.2; y < height * 0.62; y += 0.25) holes.push(hole(-w * 0.5, y, -d), hole(-w, y, -d * 0.4, true));
    return build([
      footing(width, depth),
      { shape: box(width - 0.08, 0.03, depth - 0.08), hex: 0x4b4036, at: [0, 0.07, 0] },
      wall(width * 0.5, height, -w * 0.5, -d, false),
      wall(width * 0.5, height * 0.55, w * 0.5, -d, false),
      wall(depth * 0.55, height * 0.78, -w, -d * 0.45, true),
      wall(depth * 0.45, height * 0.32, -w, d * 0.55, true),
      wall(depth * 0.4, height * 0.42, w, -d * 0.6, true),
      wall(width * 0.35, height * 0.28, -w * 0.65, d, false),
      wall(width * 0.25, height * 0.18, w * 0.7, d, false),
      ...holes,
      { shape: box(width * 0.8, 0.04, 0.05), hex: 0x4a3a2c, at: [0, height * 0.22, 0], turn: [0, 0.6, 0.4] },
      { shape: box(width * 0.7, 0.04, 0.05), hex: 0x55432f, at: [0.06, 0.13, 0.1], turn: [0, -0.5, -0.15] },
      { shape: box(0.17, 0.12, 0.14), hex: ANY, wall: true, at: [0.2, 0.12, 0.16], turn: [0.3, 0.7, 0.2] },
      { shape: box(0.13, 0.1, 0.11), hex: 0x8b8a84, at: [-0.12, 0.12, 0.2], turn: [0.2, 0.3, 0.5] },
    ], mirror);
  }

  const bench = () => [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const angle = (i * Math.PI) / 3;
    const [x, z] = [Math.sin(angle) * 0.2, Math.cos(angle) * 0.2];
    return [
      { shape: box(0.22, 0.02, 0.075), hex: 0xa9835a, at: [x, 0.1, z], turn: [0, angle, 0] },
      { shape: box(0.02, 0.1, 0.05), hex: WOOD, at: [x, 0.05, z], turn: [0, angle, 0] },
    ];
  });

  const CANVAS = 0xd9b978;
  const makers = {
    tent: () => build([
      { shape: cone(0.34, 0.5, 4), hex: CANVAS, at: [0, 0.25, 0], turn: [0, Math.PI / 4, 0] },
      { shape: cone(0.13, 0.27, 3), hex: 0x4c3b2c, at: [0, 0.13, 0.15], turn: [-0.45, 0, 0], stretch: [1, 1, 0.5], glow: WINDOW },
    ]),
    // A long tent held up by two poles, with ropes to the ground.
    'tent-ridge': () => build([
      { shape: slopes(0.29, 0.23, 0.4), hex: CANVAS, turn: [0, Math.PI / 2, 0] },
      { shape: ends(0.27, 0.23, 0.4), hex: 0xc4a468, turn: [0, Math.PI / 2, 0] },
      { shape: ends(0.275, 0.09, 0.3), hex: 0x4c3b2c, turn: [0, Math.PI / 2, 0], glow: WINDOW },
      ...[-1, 1].flatMap((end) => [
        { shape: post(0.012, 0.012, 0.46, 4), hex: WOOD, at: [0, 0.23, end * 0.285] },
        { shape: post(0.004, 0.004, 0.42, 3), hex: 0xe0d6bc, at: [0, 0.21, end * 0.36], turn: [end * -0.36, 0, 0] },
      ]),
    ]),
    // A round tent with the poles showing at the top.
    'tent-round': () => build([
      { shape: post(0.05, 0.33, 0.52, 8), hex: CANVAS, at: [0, 0.26, 0] },
      { shape: post(0.262, 0.302, 0.07, 8), hex: 0xa8604a, at: [0, 0.12, 0] },
      { shape: cone(0.12, 0.3, 3), hex: 0x4c3b2c, at: [0, 0.14, 0.2], turn: [-0.5, 0, 0], stretch: [1, 1, 0.5], glow: WINDOW },
      ...[0, 1, 2].map((i) => (
        { shape: post(0.01, 0.01, 0.24, 4), hex: WOOD, at: [0, 0.57, 0], turn: [0.35, i * 2.1, 0] })),
    ]),
    hall,
    clocktower: clockTower,
    windmill,
    // A long barn with crossed doors, for the fields.
    barn: () => build([
      footing(0.84, 0.5),
      { shape: box(0.84, 0.36, 0.5), hex: ANY, wall: true, at: [0, 0.18, 0] },
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ shape: box(0.035, 0.36, 0.035), hex: WHITE, at: [sx * 0.42, 0.18, sz * 0.25] }))),
      ...roof('barn', 0.84, 0.5, 0.34, 0.36),
      ...[-1, 1].flatMap((end) => [
        panel(0, 0.15, end * 0.257, 0.3, 0.27, WHITE, end > 0 ? 0 : 2),
        panel(0, 0.15, end * 0.262, 0.26, 0.23, WOOD, end > 0 ? 0 : 2),
        ...[-0.72, 0.72].map((lean) => ({ shape: box(0.33, 0.022, 0.008), hex: WHITE, at: [0, 0.15, end * 0.264], turn: [0, 0, lean] })),
        ...glass(-0.3, 0.2, end * 0.25, 0.08, 0.08), ...glass(0.3, 0.2, end * 0.25, 0.08, 0.08),
      ]),
    ]),
    'barn-ruin': () => shell(0.84, 0.5, 0.42),
    // Plants. The colour of stalks is chosen by the field.
    stalks: () => build([[-0.05, 0.02, 0.2], [0.03, -0.03, 0.23], [0.06, 0.04, 0.18]].map(([x, z, tall]) => (
      { shape: new THREE.ConeGeometry(0.036, tall, 3, 1, true), hex: ANY, at: [x, tall / 2, z], turn: [0, x * 30, 0], sway: 2.5, season: CROP }))),
    blooms: () => build([
      { shape: new THREE.ConeGeometry(0.05, 0.17, 3, 1, true), hex: 0x6f9a3e, at: [0, 0.08, 0], sway: 2.5, season: BLOOM },
      { shape: new THREE.OctahedronGeometry(0.055, 0), hex: 0xf2d53c, at: [0, 0.17, 0], sway: 2.5, season: BLOOM },
      { shape: new THREE.OctahedronGeometry(0.038, 0), hex: 0xe8c62e, at: [0.06, 0.13, 0.03], sway: 2.5, season: BLOOM },
    ]),
    cabbage: () => build([
      { shape: ball(0.055), hex: 0x86b86a, at: [0, 0.04, 0], season: CROP },
      { shape: cone(0.075, 0.05, 5), hex: 0x5f9a55, at: [0, 0.025, 0], turn: [Math.PI, 0, 0], season: CROP },
    ]),
    apple: () => build([
      { shape: post(0.025, 0.04, 0.24, 5), hex: 0x6f4f36, at: [0, 0.12, 0] },
      ...twigs(0.24, 0.3, 1),
      { shape: ball(0.19), hex: 0x629c49, at: [0, 0.36, 0], stretch: [1, 0.85, 1], sway: 0.6, season: LEAF },
      ...[[0.15, 0.36, 0.08], [0.02, 0.33, 0.17], [-0.1, 0.42, 0.13], [0.13, 0.45, -0.03], [0.08, 0.26, 0.12]].map(([x, y, z]) => (
        { shape: new THREE.OctahedronGeometry(0.026, 0), hex: 0xcf3b30, at: [x, y, z], sway: 0.6, season: FRUIT })),
    ]),
    bale: () => build([
      { shape: post(0.115, 0.115, 0.19, 9), hex: 0xd6b962, at: [0, 0.1, 0], turn: [Math.PI / 2, 0, 0] },
      { shape: post(0.065, 0.065, 0.196, 7), hex: 0xbf9f4c, at: [0, 0.1, 0], turn: [Math.PI / 2, 0, 0] },
    ]),
    // Animals look along +x. Their parts move by themselves: see PARTS in models.js.
    cow: () => build([
      { shape: post(0.13, 0.13, 0.006, 8), hex: 0x55803c, at: [0.01, 0.024, 0], stretch: [1, 1, 0.6], glow: SHADE },
      { shape: box(0.2, 0.1, 0.1), hex: 0xf1ece0, at: [0, 0.13, 0] },
      { shape: box(0.08, 0.104, 0.104), hex: 0x4b3a30, at: [-0.03, 0.131, 0] },
      { shape: box(0.03, 0.06, 0.104), hex: 0x4b3a30, at: [0.075, 0.15, 0] },
      { shape: box(0.09, 0.055, 0.05), hex: 0xf1ece0, at: [0.12, 0.168, 0], glow: HEAD },
      { shape: box(0.07, 0.065, 0.065), hex: 0x4b3a30, at: [0.17, 0.185, 0], glow: HEAD },
      { shape: box(0.025, 0.04, 0.05), hex: 0xe2b8a4, at: [0.21, 0.173, 0], glow: HEAD },
      { shape: box(0.02, 0.014, 0.12), hex: 0x4b3a30, at: [0.15, 0.2, 0], glow: HEAD },
      ...[-1, 1].map((side) => ({ shape: cone(0.009, 0.035, 4), hex: 0xe8dfc8, at: [0.16, 0.228, side * 0.024], glow: HEAD })),
      { shape: box(0.012, 0.085, 0.012), hex: 0x4b3a30, at: [-0.105, 0.13, 0], glow: TAIL },
      ...[-0.075, 0.075].flatMap((x) => [-0.035, 0.035].map((z) => (
        { shape: box(0.024, 0.09, 0.024), hex: 0xe4dccb, at: [x, 0.045, z], glow: x * z > 0 ? LEG : OTHER_LEG }))),
    ]),
    sheep: () => build([
      { shape: post(0.1, 0.1, 0.006, 8), hex: 0x55803c, at: [0.01, 0.024, 0], stretch: [1, 1, 0.7], glow: SHADE },
      { shape: ball(0.08), hex: 0xf3efe4, at: [0, 0.11, 0], stretch: [1.2, 0.9, 0.95] },
      { shape: box(0.05, 0.04, 0.036), hex: 0xe4ddcc, at: [0.09, 0.135, 0], glow: HEAD },
      { shape: box(0.055, 0.05, 0.045), hex: 0x40362f, at: [0.125, 0.145, 0], glow: HEAD },
      { shape: box(0.016, 0.012, 0.085), hex: 0x40362f, at: [0.11, 0.16, 0], glow: HEAD },
      { shape: box(0.03, 0.03, 0.03), hex: 0xf3efe4, at: [-0.1, 0.12, 0], glow: TAIL },
      ...[-0.045, 0.045].flatMap((x) => [-0.03, 0.03].map((z) => (
        { shape: box(0.016, 0.07, 0.016), hex: 0x40362f, at: [x, 0.035, z], glow: x * z > 0 ? LEG : OTHER_LEG }))),
    ]),
    // Fence from one post to the next, which brings a post of its own. It is stretched to fit, and
    // follows the slope. The post goes deep, so that it never hangs in the air.
    fence: () => build([
      { shape: box(0.072, 0.25, 0.024), hex: 0xa08a6c, at: [-0.5, 0.045, 0] },
      ...[0.07, 0.135].map((y) => ({ shape: box(1, 0.018, 0.012), hex: 0xb39c7a, at: [0, y, 0] })),
    ]),
    scarecrow: () => build([
      { shape: box(0.018, 0.36, 0.018), hex: WOOD, at: [0, 0.18, 0] },
      { shape: box(0.24, 0.018, 0.018), hex: WOOD, at: [0, 0.26, 0] },
      { shape: box(0.13, 0.13, 0.05), hex: 0x4f6f9a, at: [0, 0.22, 0], sway: 1 },
      { shape: ball(0.045), hex: 0xe0c48c, at: [0, 0.35, 0] },
      { shape: cone(0.075, 0.07, 6), hex: 0x8a6a3c, at: [0, 0.41, 0] },
    ]),
    signpost: () => build([
      { shape: box(0.025, 0.42, 0.025), hex: WOOD, at: [0, 0.21, 0] },
      { shape: box(0.2, 0.05, 0.014), hex: 0xe3d3a8, at: [0.07, 0.38, 0.015] },
      { shape: box(0.18, 0.05, 0.014), hex: 0xd8c594, at: [-0.03, 0.31, 0], turn: [0, 1.2, 0] },
    ]),
    'house-ruin': () => cottageRuin(1, false),
    'house-b-ruin': () => cottageRuin(1, true),
    'tall-ruin': () => cottageRuin(2, false),
    'tall-b-ruin': () => cottageRuin(2, true),
    'row-ruin': () => shell(0.76, 0.66, 0.8),
    'row-b-ruin': () => shell(0.74, 0.66, 0.98, true),
    'block-ruin': () => shell(0.88, 0.82, 1.15),
    'block-b-ruin': () => shell(0.86, 0.8, 1.4, true),
    'hall-ruin': () => shell(0.92, 0.66, 0.72),
    'clocktower-ruin': () => shell(0.46, 0.46, 1.6),
    'windmill-ruin': () => build([
      { shape: post(0.36, 0.38, 0.24, 8), hex: STONE, at: [0, 0.02, 0] },
      { shape: post(0.27, 0.33, 0.45, 8), hex: ANY, wall: true, at: [0, 0.34, 0] },
      { shape: post(0.2, 0.24, 0.04, 8), hex: 0x2f2a26, at: [0, 0.56, 0] },
      { shape: box(0.03, 0.75, 0.03), hex: WOOD, at: [0.2, 0.3, 0.32], turn: [0.35, 0, 0.7] },
      { shape: box(0.03, 0.6, 0.03), hex: WOOD, at: [-0.1, 0.06, 0.45], turn: [0, 0, 1.4] },
    ]),
    well: () => build([
      { shape: post(0.13, 0.14, 0.16, 8), hex: STONE, at: [0, 0.06, 0] },
      { shape: post(0.1, 0.1, 0.02, 8), hex: 0x37596b, at: [0, 0.135, 0] },
      ...[-0.13, 0.13].map((x) => ({ shape: box(0.025, 0.36, 0.025), hex: WOOD, at: [x, 0.2, 0] })),
      { shape: slopes(0.19, 0.13, 0.11), hex: 0x7a4638, at: [0, 0.37, 0] },
      { shape: ends(0.17, 0.13, 0.11), hex: 0x8a5a40, at: [0, 0.37, 0] },
    ]),
    // The tree in the middle of a village, with a bench all the way round.
    green: () => build([
      ...bench(),
      { shape: post(0.05, 0.08, 0.5, 6), hex: 0x6f4f36, at: [0, 0.25, 0] },
      ...twigs(0.5, 0.68, 1),
      { shape: ball(0.34), hex: 0x6aa84f, at: [0, 0.78, 0], sway: 0.6, season: LEAF },
      { shape: ball(0.24), hex: 0x7bb65b, at: [0.2, 0.64, 0.1], turn: [1, 0, 0], sway: 0.6, season: LEAF },
      { shape: ball(0.22), hex: 0x5b9a48, at: [-0.19, 0.68, -0.08], turn: [0, 1, 0], sway: 0.6, season: LEAF },
      { shape: ball(0.2), hex: 0x86c064, at: [0.02, 1.02, 0.02], turn: [0, 0, 1], sway: 0.6, season: LEAF },
    ]),
    'green-dead': () => build([
      ...bench().slice(3),
      { shape: post(0.03, 0.08, 0.6, 6), hex: 0x6a5b4c, at: [0, 0.3, 0] },
      ...[[0.12, 0.7, 0, 0, -0.7], [-0.11, 0.72, 0.03, 0.2, 0.7], [0, 0.74, -0.1, -0.6, 0.1]].map(([x, y, z, a, b]) => (
        { shape: post(0.008, 0.026, 0.4, 4), hex: 0x6a5b4c, at: [x, y, z], turn: [a, 0, b] })),
    ]),
    fountain: () => build([
      { shape: post(0.36, 0.38, 0.13, 10), hex: SAND, at: [0, 0.05, 0] },
      { shape: post(0.31, 0.31, 0.02, 10), hex: 0x5fb3d1, at: [0, 0.112, 0] },
      { shape: post(0.04, 0.06, 0.3, 6), hex: SAND, at: [0, 0.24, 0] },
      { shape: post(0.16, 0.05, 0.07, 8), hex: SAND, at: [0, 0.38, 0] },
      { shape: post(0.13, 0.13, 0.02, 8), hex: 0x5fb3d1, at: [0, 0.41, 0] },
      { shape: cone(0.045, 0.17, 5), hex: 0xd8f1f8, at: [0, 0.49, 0], sway: 0.5 },
    ]),
    stall: () => build([
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        { shape: box(0.02, 0.36, 0.02), hex: WOOD, at: [sx * 0.18, 0.18, sz * 0.11] }))),
      { shape: box(0.38, 0.03, 0.22), hex: 0x9a7350, at: [0, 0.15, 0.02] },
      ...[0, 1, 2, 3, 4].map((i) => (
        { shape: box(0.088, 0.015, 0.32), hex: i % 2 ? WHITE : 0xc9563f, at: [-0.176 + i * 0.088, 0.37, 0], turn: [0.2, 0, 0] })),
      ...[[-0.12, 0xd9822b], [-0.04, 0xb93a32], [0.05, 0x6b9a3a], [0.13, 0xe3bd3f]].map(([x, hex]) => (
        { shape: ball(0.035), hex, at: [x, 0.185, 0.05] })),
    ]),
    lamp: () => build([
      { shape: post(0.012, 0.022, 0.46, 5), hex: 0x2d3338, at: [0, 0.23, 0] },
      { shape: box(0.06, 0.08, 0.06), hex: 0xe9dfb8, at: [0, 0.49, 0], glow: LAMP },
      { shape: cone(0.06, 0.05, 4), hex: 0x2d3338, at: [0, 0.555, 0], turn: [0, Math.PI / 4, 0] },
    ]),
    // A fenced vegetable patch beside a cottage.
    garden: () => build([
      { shape: box(0.3, 0.02, 0.2), hex: 0x6a4d35, at: [0, 0.02, 0] },
      ...[-0.06, 0.02, 0.09].flatMap((z, row) => [-0.1, -0.03, 0.04, 0.11].map((x) => (
        { shape: ball(0.024), hex: [0x7cab4a, 0x4f8a45, 0xc7743a][row], at: [x, 0.04, z] }))),
      ...[-0.16, -0.08, 0, 0.08, 0.16].map((x) => ({ shape: box(0.018, 0.1, 0.014), hex: WHITE, at: [x, 0.05, 0.13] })),
      { shape: box(0.35, 0.014, 0.012), hex: WHITE, at: [0, 0.065, 0.13] },
    ]),
    woodpile: () => build([
      ...[[4, 0.03], [3, 0.08], [2, 0.13]].flatMap(([count, y]) => Array.from({ length: count }, (_, i) => (
        { shape: post(0.028, 0.028, 0.17, 6), hex: [0x9a7350, 0x85603f, 0xb08a60][(i + count) % 3], at: [(i - (count - 1) / 2) * 0.058, y, 0], turn: [Math.PI / 2, 0, 0] }))),
      { shape: post(0.05, 0.055, 0.08, 7), hex: 0x85603f, at: [0.2, 0.04, 0.02] },
      { shape: box(0.012, 0.13, 0.012), hex: 0xb08a60, at: [0.22, 0.13, 0.02], turn: [0, 0, -0.5] },
    ]),
    // Washing on a line, moving in the wind.
    laundry: () => build([
      ...[-0.2, 0.2].map((x) => ({ shape: post(0.01, 0.012, 0.3, 4), hex: WOOD, at: [x, 0.15, 0] })),
      { shape: box(0.4, 0.006, 0.006), hex: 0xe0d6bc, at: [0, 0.28, 0] },
      ...[[-0.13, 0.09, 0.13, WHITE], [-0.03, 0.07, 0.1, 0x8fa6b5], [0.055, 0.06, 0.14, 0xc9563f], [0.135, 0.07, 0.09, WHITE]]
        .map(([x, w, h, hex]) => ({ shape: box(w, h, 0.008), hex, at: [x, 0.28 - h / 2, 0], sway: 2 })),
    ]),
    // Planks reaching out over the water, with a rowing boat.
    jetty: () => build([
      { shape: box(0.17, 0.025, 0.72), hex: 0x9a7350, at: [0, 0.03, 0.3] },
      ...[0.1, 0.38, 0.62].flatMap((z) => [-0.085, 0.085].map((x) => (
        { shape: post(0.014, 0.014, 0.26, 5), hex: WOOD, at: [x, -0.04, z] }))),
      { shape: box(0.12, 0.06, 0.3), hex: 0xb5453a, at: [0.21, -0.1, 0.44] },
      { shape: cone(0.085, 0.12, 4), hex: 0xb5453a, at: [0.21, -0.1, 0.64], turn: [Math.PI / 2, Math.PI / 4, 0], stretch: [1, 1, 0.5] },
      { shape: box(0.09, 0.012, 0.26), hex: WOOD, at: [0.21, -0.066, 0.44] },
      { shape: box(0.12, 0.016, 0.04), hex: 0xd8c39a, at: [0.21, -0.055, 0.42] },
    ]),
  };
  for (const [letter, [look, mirror]] of Object.entries(COTTAGES)) {
    // A balcony needs a second floor; the low house gets a porch instead.
    makers[`house-${letter}`] = () => cottage(1, { ...look, balcony: false, porch: look.porch || look.balcony }, mirror);
    makers[`tall-${letter}`] = () => cottage(2, look, mirror);
  }
  for (const [name, [look, mirror]] of Object.entries(TOWN_HOUSES)) makers[name] = () => townHouse(look, mirror);
  for (const [letter, [look, mirror]] of Object.entries(CITY_BLOCKS)) makers[`block-${letter}`] = () => cityBlock(look, mirror);
  return makers;
}
