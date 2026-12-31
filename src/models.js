// The shapes of trees, houses and so on, built from simple pieces in code.
import * as THREE from 'three';
import { makeBuildings } from './buildings.js';
import { makeWonders } from './wonders.js';
import { makeWilds } from './wilds.js';
import { makeStacks } from './stacks.js';
import { makeHarbours } from './harbourshapes.js';
import { makeBridges } from './bridges.js';

// What `glow` means on a piece of a model.
const WINDOW = 1; // somebody's window: lit after dark when they are at home
const LAMP = 0.55; // lit all night
const FLAME = 2;  // always lit, and flickers
const AFLOAT = 4; // a hover that rides on the waves of a lake
const SAILS = 5; // the same on the sea, for boats
const WAKE = 6; // foam behind a boat that sails; what is after the point tells when each sliver begins
const SPIN = -1;  // turns with the wind, like the sails of a windmill

// The parts of an animal that move, and the soft shadow it carries along.
const PARTS = { LEG: -2, OTHER_LEG: -3, HEAD: -4, TAIL: -5, SHADE: -6 };

// What the seasons do to a piece: see GROWING in materials.js.
//   LEAF turns and falls, GRASS changes colour, TUFT also shrinks, CROP and BLOOM grow
//   and are harvested, FLOWER hides in winter, SPRING only shows in spring, FRUIT ripens,
//   SUMMER only shows in summer, NEEDLES (cones of firs) stay green
//   and hold snow from the tip down, however steep, LARCH holds snow in the same way, but turns golden
//   and falls
export const SEASONAL = { LEAF: 3, GRASS: 4, TUFT: 5, CROP: 6, BLOOM: 7, FLOWER: 8, SPRING: 9, FRUIT: 10, SUMMER: 11, NEEDLES: 12, LARCH: 14 };
const { LEAF, GRASS, TUFT, FLOWER, SPRING, SUMMER, NEEDLES, LARCH } = SEASONAL;

// Joins coloured pieces into one shape. Each piece may say:
//   at, turn, stretch: where it is, how it is turned and stretched
//   sway: how much it moves in the wind      glow: WINDOW, LAMP, FLAME or SPIN
//   hang: for what hangs from something: the height it hangs at. It sways with that
//     place, and its lower end a little more
//   heart: the point leaves shrink towards, if not their own middle
//   season: one of SEASONAL
//   hover: 1 floats gently up and down, 2 also circles around the middle
//   wall, roof: painted in a colour of its own for every building
// `mirror` swaps left and right.
function build(pieces, mirror = false) {
  const data = { position: [], normal: [], color: [], sway: [], glow: [], paint: [], hover: [], heart: [] };
  const painted = pieces.some(({ wall, roof }) => wall || roof);
  const side = mirror ? -1 : 1;
  let windows = 0;
  const colour = new THREE.Color();
  for (const { shape, hex, at = [0, 0, 0], turn = [0, 0, 0], stretch = [1, 1, 1], sway = 0, glow = 0, hover = 0, season, wall, roof, hang, heart = at } of pieces) {
    // Every window has a number, so that each can be lit by itself.
    const light = glow === WINDOW ? 0.7 + (windows++ % 700) * 0.001 : glow;
    // 0 takes the colour given to the whole prop, 1 keeps its own, 2 is a roof.
    const paint = season ?? (roof ? 2 : painted && !wall ? 1 : 0);
    const piece = shape.index ? shape.toNonIndexed() : shape;
    // Needles count from 12 at the foot of a cone to 13 at its tip, and those of larches from 14 to 15.
    const tips = season === NEEDLES || season === LARCH ? Array.from(piece.attributes.position.array).filter((_, k) => k % 3 === 1).map((y) => (y > 0 ? 1 : 0)) : null;
    piece.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...stretch),
    ));
    piece.computeVertexNormals();
    colour.setHex(hex);
    const { position, normal } = piece.attributes;
    for (let n = 0; n < position.count; n++) {
      const i = mirror ? n - (n % 3) + [0, 2, 1][n % 3] : n; // keeps the outside facing out
      data.position.push(side * position.getX(i), position.getY(i), position.getZ(i));
      data.normal.push(side * normal.getX(i), normal.getY(i), normal.getZ(i));
      data.color.push(colour.r, colour.g, colour.b);
      data.sway.push(hang ? sway * hang ** 1.5 + 0.8 * Math.max(0, hang - position.getY(i)) : sway * Math.max(0, position.getY(i)) ** 1.5);
      data.glow.push(light);
      data.paint.push(tips ? paint + tips[i] : paint);
      data.hover.push(hover);
      data.heart.push(side * heart[0], heart[1], heart[2]); // leaves shrink towards their own middle
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(data)) {
    if (name === 'hover' && !list.some(Boolean)) continue; // nearly everything stays put
    if (name === 'heart' && !pieces.some(({ season }) => season === LEAF || season === LARCH || season === SEASONAL.FRUIT)) continue;
    const each = ['sway', 'glow', 'paint', 'hover'].includes(name) ? 1 : 3;
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, each));
  }
  return geometry;
}

const cone = (radius, height, sides = 6) => new THREE.ConeGeometry(radius, height, sides);
const post = (top, bottom, height, sides = 5) => new THREE.CylinderGeometry(top, bottom, height, sides);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const ball = (radius) => new THREE.IcosahedronGeometry(radius, 0);

const branch = (length, x, y, z, turn) => ({
  shape: post(0.006, 0.02, length, 4), hex: 0x6a5b4c, at: [x, y, z], turn,
});

function tuft() {
  const blades = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const across = [Math.cos(angle) * 0.035, Math.sin(angle) * 0.035];
    const lean = [Math.cos(angle + 1.2) * 0.07, Math.sin(angle + 1.2) * 0.07];
    const left = [lean[0] * 0.4 - across[0], 0, lean[1] * 0.4 - across[1]];
    const right = [lean[0] * 0.4 + across[0], 0, lean[1] * 0.4 + across[1]];
    const tip = [lean[0] * 1.6, 0.2, lean[1] * 1.6];
    // Each blade has a front and a back, so both sides catch the light.
    blades.push(...left, ...right, ...tip, ...right, ...left, ...tip);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  const geometry = build([{ shape, hex: 0xffffff, sway: 4, season: TUFT }]);
  // Pointing every surface up lights the blades like the ground they stand on.
  const { normal } = geometry.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geometry;
}

const flower = (season) => build([
  { shape: cone(0.012, 0.13, 3), hex: 0x7fae55, at: [0, 0.06, 0], sway: 4, season },
  { shape: new THREE.OctahedronGeometry(0.038, 0), hex: 0xffffff, at: [0, 0.14, 0], sway: 4, season },
]);

// The stones and logs of a campfire, with or without a flame.
const fireplace = [
  ...Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 7) * Math.PI * 2;
    return { shape: ball(0.055), hex: 0x85857d, at: [Math.cos(angle) * 0.2, 0.02, Math.sin(angle) * 0.2], turn: [i, i, 0] };
  }),
  ...[0, 1, 2].map((i) => (
    { shape: post(0.028, 0.028, 0.28), hex: 0x5d4130, at: [0, 0.06, 0], turn: [Math.PI / 2 - 0.3, 0, i * 2.1] })),
  { shape: post(0.05, 0.05, 0.42), hex: 0x7a573d, at: [0.4, 0.05, 0.1], turn: [Math.PI / 2, 0, 0.2] },
  { shape: post(0.05, 0.05, 0.42), hex: 0x7a573d, at: [-0.08, 0.05, 0.42], turn: [Math.PI / 2, 0, 1.4] },
];
// `build` moves the shapes it is given, so pieces used twice are copied first.
const fresh = (piece) => ({ ...piece, shape: piece.shape.clone() });

// Bare branches, hidden among the leaves until those have fallen.
const twigs = (length, y, spread) => [[0.3, 0.8], [2.4, 0.7], [4.5, 0.75], [5.6, 0.3]].map(([angle, lean]) => ({
  shape: post(0.006, length * 0.055, length, 4), hex: 0x6a5b4c,
  at: [Math.cos(angle) * lean * spread * length * 0.38, y, Math.sin(angle) * lean * spread * length * 0.38],
  turn: [Math.sin(angle) * lean, 0, -Math.cos(angle) * lean],
}));

const makers = {
  tuft,
  pine: () => build([
    { shape: post(0.035, 0.05, 0.24), hex: 0x6b4a33, at: [0, 0.12, 0] },
    { shape: cone(0.27, 0.42), hex: 0x35693f, at: [0, 0.41, 0], sway: 1, season: NEEDLES },
    { shape: cone(0.21, 0.36), hex: 0x3d7646, at: [0, 0.64, 0], turn: [0, 0.5, 0], sway: 1, season: NEEDLES },
    { shape: cone(0.14, 0.32), hex: 0x46844d, at: [0, 0.86, 0], sway: 1, season: NEEDLES },
  ]),
  round: () => build([
    { shape: post(0.04, 0.06, 0.36), hex: 0x6f4f36, at: [0, 0.18, 0] },
    ...twigs(0.32, 0.48, 1),
    { shape: ball(0.28), hex: 0x5b9a48, at: [0, 0.56, 0], sway: 1, season: LEAF },
    { shape: ball(0.18), hex: 0x69a852, at: [0.16, 0.45, 0.08], turn: [1, 0, 0], sway: 1, season: LEAF },
    { shape: ball(0.16), hex: 0x548f43, at: [-0.14, 0.5, -0.1], turn: [0, 1, 0], sway: 1, season: LEAF },
  ]),
  birch: () => build([
    { shape: post(0.022, 0.035, 0.6), hex: 0xe9e6dc, at: [0, 0.3, 0], sway: 0.6 },
    { shape: ball(0.21), hex: 0x93bd57, at: [0, 0.72, 0], stretch: [0.9, 1.4, 0.9], sway: 1, season: LEAF },
    { shape: ball(0.13), hex: 0xa3c963, at: [0.1, 0.55, 0.05], sway: 1, season: LEAF },
    ...twigs(0.24, 0.66, 0.8),
  ]),
  giant: () => build([
    { shape: post(0.12, 0.2, 1), hex: 0x63452f, at: [0, 0.5, 0] },
    { shape: post(0.04, 0.07, 0.6), hex: 0x63452f, at: [0.22, 0.95, 0], turn: [0, 0, -0.9] },
    ...twigs(0.8, 1.25, 1),
    { shape: ball(0.55), hex: 0x4d8a42, at: [0, 1.4, 0], sway: 0.4, season: LEAF },
    { shape: ball(0.4), hex: 0x5b9a4b, at: [0.42, 1.2, 0.12], turn: [1, 0, 0], sway: 0.4, season: LEAF },
    { shape: ball(0.38), hex: 0x457e3d, at: [-0.4, 1.25, 0.1], turn: [0, 1, 0], sway: 0.4, season: LEAF },
    { shape: ball(0.32), hex: 0x66a653, at: [0.05, 1.8, 0], turn: [0, 0, 1], sway: 0.4, season: LEAF },
  ]),
  rock: () => build([
    { shape: new THREE.DodecahedronGeometry(0.17, 0), hex: 0x8f9089, at: [0, 0.06, 0], stretch: [1.2, 0.8, 1] },
    { shape: new THREE.DodecahedronGeometry(0.09, 0), hex: 0x7f807b, at: [0.2, 0.03, 0.08] },
  ]),
  reeds: () => build([[0, 0, 0.42], [0.07, 0.03, 0.34], [-0.06, 0.05, 0.37], [0.01, -0.07, 0.3]].flatMap(([x, z, tall]) => [
    { shape: cone(0.016, tall, 3), hex: 0x7d9a4d, at: [x, tall / 2, z], sway: 2.5, season: GRASS },
    { shape: post(0.018, 0.018, 0.08, 4), hex: 0x6d4a2f, at: [x, tall * 0.85, z], sway: 2.71 }, // moves exactly like the stem at that height
  ])),
  lily: () => build([
    { shape: post(0.11, 0.11, 0.015, 7), hex: 0x5d9c4f, season: FLOWER, hover: AFLOAT },
    { shape: post(0.07, 0.07, 0.015, 6), hex: 0x6cab59, at: [0.17, 0, 0.06], season: FLOWER, hover: AFLOAT },
    { shape: cone(0.035, 0.05, 5), hex: 0xffe3ee, at: [0.02, 0.03, 0], season: FLOWER, hover: AFLOAT },
  ]),
  flower: () => flower(FLOWER),
  'flower-spring': () => flower(SPRING),
  poppy: () => build([
    { shape: cone(0.01, 0.17, 3), hex: 0x5c8a3a, at: [0, 0.08, 0], sway: 4, season: SUMMER },
    { shape: cone(0.05, 0.055, 5), hex: 0xffffff, at: [0, 0.18, 0], turn: [Math.PI, 0, 0], sway: 4, season: SUMMER },
  ]),
  // Its face looks up towards us and the sun.
  sunflower: () => build([
    { shape: post(0.01, 0.016, 0.42, 4), hex: 0x4f7d34, at: [0, 0.21, 0], sway: 1.5, season: SUMMER },
    { shape: cone(0.06, 0.02, 3), hex: 0x5c8f3c, at: [0.04, 0.2, 0], sway: 1.5, season: SUMMER },
    { shape: post(0.085, 0.085, 0.018, 8), hex: 0xf5bd1f, at: [0, 0.43, 0.02], turn: [0.9, 0, 0], sway: 1.5, season: SUMMER },
    { shape: post(0.042, 0.042, 0.026, 6), hex: 0x5a3a22, at: [0, 0.434, 0.025], turn: [0.9, 0, 0], sway: 1.5, season: SUMMER },
  ]),
  step: () => build([{ shape: post(0.085, 0.095, 0.05, 6), hex: 0xb9b19c, at: [0, 0.01, 0] }]),
  campfire: () => build([
    ...fireplace,
    { shape: cone(0.11, 0.34, 5), hex: 0xff8a2b, at: [0, 0.2, 0], glow: FLAME },
    { shape: cone(0.06, 0.24, 5), hex: 0xffd65c, at: [0.04, 0.17, 0.05], glow: FLAME },
  ].map(fresh)),
  'campfire-out': () => build([
    ...fireplace,
    { shape: post(0.13, 0.15, 0.03, 7), hex: 0x35322f, at: [0, 0.02, 0] },
  ].map(fresh)),
  'pine-dead': () => build([
    { shape: post(0.012, 0.045, 0.85), hex: 0x6a5b4c, at: [0, 0.42, 0], turn: [0, 0, 0.05] },
    ...[0.35, 0.5, 0.62, 0.72].map((y, i) => {
      const angle = i * 2.2;
      return branch(0.24 - i * 0.03, Math.cos(angle) * 0.09, y, Math.sin(angle) * 0.09, [Math.sin(angle) * 1.2, 0, -Math.cos(angle) * 1.2]);
    }),
  ]),
  'round-dead': () => build([
    { shape: post(0.03, 0.06, 0.42), hex: 0x6a5b4c, at: [0, 0.21, 0] },
    branch(0.32, 0.09, 0.5, 0, [0, 0, -0.7]),
    branch(0.3, -0.08, 0.5, 0.03, [0.2, 0, 0.7]),
    branch(0.28, 0, 0.52, -0.07, [-0.6, 0, 0.1]),
  ]),
  'birch-dead': () => build([
    { shape: post(0.014, 0.035, 0.7), hex: 0xb5b0a4, at: [0, 0.35, 0], turn: [0, 0, -0.08] },
    branch(0.22, 0.09, 0.55, 0, [0, 0, -0.9]),
    branch(0.2, -0.04, 0.62, 0.04, [0.6, 0, 0.6]),
  ]),
  'giant-dead': () => build([
    { shape: post(0.1, 0.2, 1.1), hex: 0x5d4f42, at: [0, 0.55, 0] },
    { shape: post(0.02, 0.08, 0.75), hex: 0x5d4f42, at: [0.25, 1.3, 0], turn: [0, 0, -0.7] },
    { shape: post(0.02, 0.07, 0.7), hex: 0x5d4f42, at: [-0.22, 1.3, 0.05], turn: [0.1, 0, 0.7] },
    { shape: post(0.02, 0.06, 0.6), hex: 0x5d4f42, at: [0, 1.35, -0.15], turn: [-0.5, 0, 0] },
  ]),
  'tent-fallen': () => build([
    { shape: cone(0.36, 0.13, 4), hex: 0xb39a6b, at: [0, 0.06, 0], turn: [0, 0.6, 0.12], stretch: [1.15, 1, 0.8] },
    { shape: post(0.012, 0.012, 0.5, 4), hex: 0x5d4130, at: [0.05, 0.12, 0], turn: [0.3, 0, 1.2] },
  ]),
  weed: () => build([
    ...[0, 1, 2, 3, 4].map((i) => {
      const angle = i * 1.3;
      return {
        shape: cone(0.022, 0.2 + (i % 3) * 0.07, 3), hex: i % 2 ? 0x7c7a48 : 0x68703f,
        at: [Math.cos(angle) * 0.055, 0.1 + (i % 3) * 0.035, Math.sin(angle) * 0.055],
        turn: [Math.sin(angle) * 0.45, 0, -Math.cos(angle) * 0.45],
      };
    }),
    { shape: ball(0.03), hex: 0x6b5a3e, at: [0.09, 0.24, 0.02] },
    { shape: ball(0.025), hex: 0x6b5a3e, at: [-0.07, 0.2, 0.06] },
  ]),
  crack: () => {
    // A jagged dark line lying on the ground.
    const line = [[-0.34, 0.05], [-0.18, -0.05], [-0.03, 0.06], [0.13, -0.04], [0.34, 0.06]];
    const wide = [0, 0.028, 0.036, 0.024, 0];
    const corners = [];
    for (let i = 0; i < line.length - 1; i++) {
      const [[ax, az], [bx, bz]] = [line[i], line[i + 1]];
      const [aw, bw] = [wide[i], wide[i + 1]];
      corners.push(ax, 0, az - aw, ax, 0, az + aw, bx, 0, bz + bw, ax, 0, az - aw, bx, 0, bz + bw, bx, 0, bz - bw);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    return build([{ shape, hex: 0x2c241c }]);
  },
};

Object.assign(makers, makeBuildings({ build, box, post, cone, ball, WINDOW, LAMP, SPIN, PARTS, SEASONAL, twigs }));

Object.assign(makers, makeWilds({ build, box, post, cone, ball, LAMP, SEASONAL, twigs }), makeStacks({ build, SEASONAL }), makeHarbours({ build, box, post, cone, ball, WINDOW, LAMP, SAILS, WAKE }));

const makeWonder = makeWonders({ build, box, post, cone, ball });
const makeBridge = makeBridges({ build, box, post, ball, LAMP });

const made = new Map();
export function modelShape(name) {
  if (!made.has(name)) made.set(name, name.includes(':') ? makeWonder(name) : name.startsWith('bridge-') ? makeBridge(name) : makers[name]());
  return made.get(name);
}

// One puff of chimney smoke.
export const smokeShape = new THREE.IcosahedronGeometry(0.075, 0);
// One spark of the circle of life.
export const sparkShape = new THREE.OctahedronGeometry(0.055, 0);
// Light on the ground: warm around fires and houses, plain for lights that bring a colour.
const lightShape = (red, green, blue) => {
  const shape = new THREE.RingGeometry(0, 1, 20, 8).rotateX(-Math.PI / 2);
  const colours = [];
  const { position } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const strength = Math.max(0, 1 - Math.hypot(position.getX(i), position.getZ(i))) ** 3;
    colours.push(strength * red, strength * green, strength * blue);
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return shape;
};
export const glowShape = lightShape(1, 0.42, 0.12);
export const paleGlowShape = lightShape(1, 1, 1);
