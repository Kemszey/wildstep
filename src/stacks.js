// What the sea has left of the cliffs: pillars and arches of chalk that stand in the water. Each
// has a `-ruin`, where it has broken. Where they stand is decided in coast.js.
import * as THREE from 'three';

const TONES = [0xf3f2ee, 0xfefefb, 0xf8f7f2, 0xffffff];
const ALGAE = 0x8d977c;
const TURF = 0x7fa650;

// Always the same small unevenness for the same numbers.
const uneven = (a, b, salt) => { const n = Math.sin(a * 12.9898 + b * 78.233 + salt * 37.719) * 43758.5453; return n - Math.floor(n) - 0.5; };

function shapeOf(quads) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat()), 3));
  shape.computeVertexNormals();
  return shape;
}

export function makeStacks({ build, SEASONAL }) {
  const { GRASS } = SEASONAL;
  const stone = (size, at, turn = [0.9, 0.2, 0.5]) => ({ shape: new THREE.DodecahedronGeometry(size, 0), hex: 0xe8e4d8, at, turn });

  // A pillar: `rings` are [height, radius], from the bottom up. `lean` moves its top sideways.
  function pillar(rings, { at: [x, z] = [0, 0], salt = 1, lean = [0, 0], grass = true, rough = 0.36 } = {}) {
    const SIDES = 8;
    const tall = rings.at(-1)[0];
    const folds = Array.from({ length: SIDES }, (_, i) => 1 + uneven(i, 0, salt) * rough); // they run from top to bottom
    const ringAt = ([y, radius], k, wider = 1) => Array.from({ length: SIDES }, (_, i) => {
      const angle = ((i + uneven(i, 1, salt) * 0.4) / SIDES) * Math.PI * 2;
      const away = radius * wider * (folds[i] + uneven(i, k + 2, salt) * 0.1);
      const over = Math.max(0, y / tall) ** 1.5;
      return [x + Math.cos(angle) * away + lean[0] * over, y, z + Math.sin(angle) * away + lean[1] * over];
    });
    const around = (low, high) => low.map((_, i) => { const j = (i + 1) % SIDES; return [low[j], low[i], high[i], high[j]]; });
    const lid = (ring) => { const middle = [0, 1, 2].map((n) => ring.reduce((sum, p) => sum + p[n], 0) / SIDES); return ring.map((p, i) => [middle, ring[(i + 1) % SIDES], p, middle]); };
    const all = rings.map((ring, k) => ringAt(ring, k));
    const pieces = all.slice(1).map((ring, k) => ({ shape: shapeOf([...around(all[k], ring), ...(k === all.length - 2 ? lid(ring) : [])]), hex: k ? TONES[(k + salt) % TONES.length] : ALGAE, at: [0, 0, 0] }));
    if (grass) {
      const [low, high] = [ringAt(rings.at(-1), rings.length - 1, 1.07), ringAt([tall, rings.at(-1)[1]], rings.length - 1, 0.92)];
      low.forEach((p) => { p[1] -= 0.035; });
      high.forEach((p, i) => { p[1] += 0.045 + uneven(i, 9, salt) * 0.03; });
      pieces.push({ shape: shapeOf([...around(low, high), ...lid(high)]), hex: TURF, at: [0, 0, 0], season: GRASS });
    }
    return pieces;
  }

  // A wall of chalk that may have openings: `columns` are [x, bottom, top, half its thickness].
  function wall(columns, { salt = 1, grass = [1, columns.length - 2] } = {}) {
    const SHARES = [0, 0.3, 0.62, 1];
    const cornerAt = (i, k, side) => {
      const [x, low, high, thick] = columns[i];
      const y = low + (high - low) * SHARES[k];
      const foot = low < 0 ? (1 - SHARES[k]) * 0.07 : 0;
      return [x + uneven(i, k, salt + 3) * 0.04, y, side * (thick + foot + uneven(i, side, salt) * 0.13 + uneven(i, k * side, salt + 5) * 0.04)];
    };
    const pieces = SHARES.slice(1).map((_, k) => {
      const quads = [];
      for (let i = 0; i < columns.length - 1; i++) {
        const [a, b, c, d] = [cornerAt(i, k, 1), cornerAt(i + 1, k, 1), cornerAt(i + 1, k + 1, 1), cornerAt(i, k + 1, 1)];
        const [e, f, g, h] = [cornerAt(i, k, -1), cornerAt(i + 1, k, -1), cornerAt(i + 1, k + 1, -1), cornerAt(i, k + 1, -1)];
        quads.push([a, b, c, d], [f, e, h, g]);
        if (k === 0) quads.push([b, a, e, f]);
        if (k === SHARES.length - 2) quads.push([d, c, g, h]);
        if (i === 0) quads.push([e, a, d, h]);
        if (i === columns.length - 2) quads.push([b, f, g, c]);
      }
      return { shape: shapeOf(quads), hex: TONES[(k + salt) % TONES.length], at: [0, 0, 0] };
    });
    if (grass) {
      const [from, to] = grass;
      const quads = [];
      const edge = (i, side, up) => { const [x, y, z] = cornerAt(i, SHARES.length - 1, side); return [x, y + (up ? 0.05 : -0.03), z * (up ? 0.94 : 1.06)]; };
      for (let i = from; i < to; i++) {
        const [a, b, c, d] = [edge(i, 1, 0), edge(i + 1, 1, 0), edge(i + 1, 1, 1), edge(i, 1, 1)];
        const [e, f, g, h] = [edge(i, -1, 0), edge(i + 1, -1, 0), edge(i + 1, -1, 1), edge(i, -1, 1)];
        quads.push([a, b, c, d], [f, e, h, g], [d, c, g, h]);
        if (i === from) quads.push([e, a, d, h]);
        if (i === to - 1) quads.push([b, f, g, c]);
      }
      pieces.push({ shape: shapeOf(quads), hex: TURF, at: [0, 0, 0], season: GRASS });
    }
    return pieces;
  }
  // The green foot of a leg, where the waves reach.
  const foot = (x, wide, deep, salt) => pillar([[-0.25, 1.42], [0.09, 1.3]], { salt, grass: false, rough: 0.12 }).map((piece) => ({ ...piece, at: [x, 0, 0], stretch: [wide, 1, deep] }));
  const broken = (rings, more) => pillar(rings, { ...more, grass: false });

  return {
    // Thin and pointed, too steep for grass.
    'sea-needle': () => build(pillar([[-0.25, 0.36], [0.1, 0.31], [0.5, 0.27], [0.62, 0.21], [1.08, 0.17], [1.38, 0.13], [1.58, 0.05]], { salt: 2, lean: [0.13, 0.04], grass: false })),
    'sea-needle-ruin': () => build([...broken([[-0.25, 0.36], [0.1, 0.31], [0.5, 0.25], [0.68, 0.13]], { salt: 2, lean: [0.06, 0] }), stone(0.2, [0.45, 0.02, 0.2]), stone(0.13, [0.3, 0.02, -0.36])]),
    // Worn thin at the waist, with a heavy head.
    'sea-worn': () => build(pillar([[-0.25, 0.4], [0.1, 0.31], [0.36, 0.25], [0.74, 0.34], [1.08, 0.4], [1.32, 0.36]], { salt: 3, lean: [-0.08, 0.05] })),
    'sea-worn-ruin': () => build([...broken([[-0.25, 0.4], [0.1, 0.31], [0.36, 0.23], [0.5, 0.12]], { salt: 3 }), stone(0.34, [0.5, 0.05, 0.16], [0.4, 0.9, 0.2]), stone(0.18, [-0.42, 0.02, 0.2])]),
    // A tall and a short one on one foot.
    'sea-twins': () => build([
      ...pillar([[-0.25, 0.4], [0.1, 0.35], [0.6, 0.29], [1.1, 0.26], [1.5, 0.23]], { at: [-0.24, 0], salt: 4, lean: [-0.09, 0] }),
      ...pillar([[-0.25, 0.36], [0.1, 0.31], [0.45, 0.26], [0.86, 0.22]], { at: [0.34, 0.1], salt: 5, lean: [0.08, 0.04] }),
    ]),
    'sea-twins-ruin': () => build([
      ...broken([[-0.25, 0.4], [0.1, 0.35], [0.6, 0.27], [0.85, 0.14]], { at: [-0.24, 0], salt: 4, lean: [-0.08, 0] }),
      ...broken([[-0.25, 0.36], [0.1, 0.3], [0.28, 0.16]], { at: [0.34, 0.1], salt: 5 }), stone(0.2, [0.1, 0.03, 0.42]),
    ]),
    // All that is left of one that has nearly gone.
    'sea-stump': () => build(pillar([[-0.25, 0.46], [0.08, 0.41], [0.3, 0.37], [0.46, 0.33]], { salt: 6 })),
    'sea-stump-ruin': () => build(broken([[-0.25, 0.46], [0.08, 0.4], [0.24, 0.25]], { salt: 6 })),
    // A broad piece of the old cliff, flat on top, with a cleft in it.
    'sea-block': () => build([
      ...wall([[-0.86, -0.25, 0.82, 0.2], [-0.7, -0.25, 1.24, 0.36], [-0.36, -0.25, 1.32, 0.44], [-0.04, -0.25, 1.27, 0.4], [0.05, -0.25, 0.82, 0.3], [0.14, -0.25, 1.1, 0.38], [0.5, -0.25, 1.06, 0.38], [0.7, -0.25, 0.94, 0.3], [0.84, -0.25, 0.56, 0.16]], { salt: 7 }),
      ...foot(-0.35, 0.56, 0.52, 7), ...foot(0.4, 0.52, 0.46, 8),
    ]),
    'sea-block-ruin': () => build([
      ...wall([[-0.86, -0.25, 0.5, 0.2], [-0.7, -0.25, 0.95, 0.36], [-0.36, -0.25, 0.78, 0.44], [-0.04, -0.25, 0.4, 0.36], [0.14, -0.25, 0.2, 0.36], [0.5, -0.25, 0.62, 0.36], [0.7, -0.25, 0.4, 0.28], [0.84, -0.25, 0.2, 0.16]], { salt: 7, grass: null }),
      ...foot(-0.35, 0.56, 0.52, 7), ...foot(0.4, 0.52, 0.46, 8), stone(0.24, [0.05, 0.04, 0.55]), stone(0.16, [0.6, 0.02, 0.6]),
    ]),
    // A high, heavy rock with a small gate at the water.
    'sea-window': () => build([
      ...wall([[-0.9, -0.25, 0.8, 0.18], [-0.76, -0.25, 1.42, 0.34], [-0.36, -0.25, 1.66, 0.42], [-0.27, 0.3, 1.67, 0.41], [-0.14, 0.56, 1.66, 0.4], [0.06, 0.64, 1.6, 0.4], [0.22, 0.44, 1.56, 0.39], [0.29, -0.25, 1.53, 0.38], [0.64, -0.25, 1.36, 0.34], [0.82, -0.25, 0.72, 0.18]], { salt: 9 }),
      ...foot(-0.6, 0.34, 0.46, 9), ...foot(0.55, 0.33, 0.44, 10),
    ]),
    // Two gates side by side, one high and one low.
    'sea-gates': () => build([
      ...wall([[-1.34, -0.25, 0.86, 0.18], [-1.2, -0.25, 1.36, 0.33], [-0.84, -0.25, 1.47, 0.37], [-0.76, 0.46, 1.46, 0.34], [-0.6, 0.8, 1.42, 0.31], [-0.38, 0.88, 1.36, 0.3], [-0.2, 0.62, 1.32, 0.3], [-0.13, -0.25, 1.3, 0.31], [0.16, -0.25, 1.24, 0.3], [0.23, 0.34, 1.21, 0.28], [0.4, 0.58, 1.14, 0.26], [0.58, 0.54, 1.07, 0.25], [0.7, 0.3, 1.02, 0.25], [0.76, -0.25, 0.99, 0.25], [1.02, -0.25, 0.84, 0.23], [1.14, -0.25, 0.42, 0.13]], { salt: 11 }),
      ...foot(-1.05, 0.34, 0.42, 11), ...foot(0.02, 0.22, 0.38, 12), ...foot(0.92, 0.25, 0.32, 13),
    ]),
    // Grows out of the cliff, at -x, and steps down into the sea with one leg.
    'sea-buttress': () => build([
      ...wall([[-2, -0.2, 1.94, 0.4], [-1.4, 0.25, 1.9, 0.36], [-0.95, 0.66, 1.84, 0.34], [-0.55, 0.96, 1.72, 0.31], [-0.2, 1, 1.6, 0.29], [0.08, 0.84, 1.5, 0.28], [0.24, 0.5, 1.45, 0.29], [0.31, -0.25, 1.42, 0.31], [0.66, -0.25, 1.24, 0.31], [0.82, -0.25, 0.66, 0.18]], { salt: 14, grass: [0, 7] }),
      ...foot(0.55, 0.34, 0.4, 14),
    ]),
    // In ruins the roofs of the gates have come down.
    'sea-window-ruin': () => build([
      ...broken([[-0.25, 0.44], [0.1, 0.38], [0.6, 0.32], [1.1, 0.24], [1.28, 0.1]], { at: [-0.58, 0], salt: 9, lean: [-0.1, 0] }),
      ...broken([[-0.25, 0.4], [0.1, 0.34], [0.55, 0.26], [0.74, 0.12]], { at: [0.55, 0], salt: 10 }), stone(0.3, [0, 0.03, 0.06]), stone(0.2, [0.15, 0.02, 0.45]),
    ]),
    'sea-gates-ruin': () => build([
      ...broken([[-0.25, 0.42], [0.1, 0.36], [0.6, 0.3], [1.05, 0.2], [1.2, 0.08]], { at: [-1.02, 0], salt: 11, lean: [-0.08, 0] }),
      ...broken([[-0.25, 0.32], [0.1, 0.27], [0.5, 0.2], [0.72, 0.08]], { at: [0.02, 0], salt: 12, lean: [0.08, 0] }),
      ...broken([[-0.25, 0.3], [0.1, 0.25], [0.34, 0.12]], { at: [0.92, 0], salt: 13 }), stone(0.27, [-0.48, 0.03, 0.05]), stone(0.18, [0.45, 0.02, 0.2]),
    ]),
    'sea-buttress-ruin': () => build([
      ...broken([[-0.25, 0.4], [0.1, 0.34], [0.55, 0.27], [0.9, 0.18], [1.02, 0.07]], { at: [0.52, 0], salt: 14, lean: [0.1, 0] }),
      stone(0.3, [-0.1, 0.03, 0.08]), stone(0.2, [-0.35, 0.05, -0.3]), stone(0.16, [0.1, 0.02, 0.5]),
    ]),
  };
}
