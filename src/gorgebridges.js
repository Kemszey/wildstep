// The great bridges over the rift. Names work as in bridges.js: bridge-rope-6-worn.
// They stand on the edges only, because nothing can stand in the rift.
export const GORGE_STYLES = {
  country: ['rope', 'rope', 'span'],
  village: ['rope', 'grand', 'span'],
  town: ['grand', 'span', 'towers'],
  city: ['towers', 'towers', 'grand'],
};
export const isGorge = (style) => ['rope', 'grand', 'span', 'towers'].includes(style);

export function makeGorgeBridges({ build, box, post, slab, LAMP }) {
  const WOOD = [0x8a6a4a, 0x7f6043, 0x967552];
  const DARK = 0x5d4532;
  const ROPE = 0xc9b48a;
  const STONE = [0xa9a497, 0x9b968a, 0xb5b0a3];
  const IRON = 0x4a5058;

  return function makeGorge(style, tiles, state, span) {
    const ruined = state === 'ruin';
    const old = ruined || state === 'worn';
    const luck = (i) => Math.abs(Math.sin(i * 12.9 + tiles * 4.7) * 437.5) % 1;
    const zOf = (t) => (t - 0.5) * span;
    const bowl = (t) => 1 - (2 * t - 1) ** 2; // 0 at the ends, 1 in the middle
    const gone = (t, i = 0) => ruined && Math.abs(t - 0.5) < 0.24 + (luck(i) - 0.5) * 0.14;
    const missing = (i) => old && luck(i * 3 + 100) < 0.28;
    const pieces = [];
    const add = (shape, hex, more = {}) => pieces.push({ shape, hex, ...more });
    // A thin beam between two places on one side of the bridge, given as [z, y].
    const line = (x, [z0, y0], [z1, y1], thick, hex, more = {}) => add(box(thick, thick, Math.hypot(z1 - z0, y1 - y0)), hex, {
      at: [x, (y0 + y1) / 2, (z0 + z1) / 2], turn: [-Math.atan2(y1 - y0, z1 - z0), 0, 0], ...more,
    });
    const both = (make) => { make(-1); make(1); };

    if (style === 'rope') {
      const wide = 0.24;
      const deck = (t) => 0.05 - 0.05 * tiles * bowl(t);
      const hand = (t) => deck(t) + 0.2 + 0.34 * (2 * t - 1) ** 4;
      const planks = Math.round(span / 0.11);
      // In ruins it has snapped, and both halves hang down along the rock.
      const place = (t, above = 0) => {
        if (!ruined) return [zOf(t), deck(t) + above];
        const side = t < 0.5 ? -1 : 1;
        const from = Math.min(t, 1 - t) * span;
        const flat = Math.min(from, 0.75);
        return [side * (span / 2 - flat - (from - flat) * 0.12 - above * (from > 0.75 ? 0.8 : 0)), 0.05 - Math.max(0, from - 0.75) * 0.95 + (from > 0.75 ? 0 : above)];
      };
      for (let i = 0; i < planks; i++) {
        const t = (i + 0.5) / planks;
        if (missing(i) || (ruined && Math.abs(t - 0.5) < 0.05)) continue;
        const [[z0, y0], [z1, y1]] = [place(t - 0.004), place(t + 0.004)];
        add(box(wide * 2, 0.024, 0.085), WOOD[Math.floor(luck(i + 5) * 3)], { at: [(luck(i + 30) - 0.5) * 0.03, (y0 + y1) / 2, (z0 + z1) / 2], turn: [-Math.atan2(y1 - y0, z1 - z0), (luck(i + 60) - 0.5) * (old ? 0.3 : 0.06), 0] });
      }
      const steps = tiles * 4;
      for (let i = 0; i < steps; i++) {
        const [a, b] = [i / steps, (i + 1) / steps];
        if (ruined && a < 0.5 && b > 0.5 - 1e-6) continue;
        both((side) => {
          const x = side * wide;
          line(x, place(a), place(b), 0.022, DARK);
          if (ruined && Math.min(a, 1 - b) * span > 0.75) return;
          line(x, place(a, hand(a) - deck(a)), place(b, hand(b) - deck(b)), 0.02, ROPE);
          if (i && !missing(i + side * 40)) line(x, place(a), place(a, hand(a) - deck(a)), 0.012, ROPE);
        });
      }
      for (const end of [-1, 1]) {
        const z = end * (span / 2 - 0.06);
        both((side) => {
          add(post(0.035, 0.045, 0.85, 6), DARK, { at: [side * (wide + 0.03), 0.3, z], turn: [end * (ruined ? 0.2 : 0.06), 0, 0] });
          line(side * (wide + 0.03), [z, 0.6], [z + end * 0.42, 0.0], 0.018, ROPE);
        });
        add(box(wide * 2 + 0.22, 0.05, 0.05), DARK, { at: [0, 0.62, z] });
      }
      return build(pieces);
    }

    const wide = 0.34;
    const rise = { grand: 0.16, span: 0.07, towers: 0.12 }[style];
    const deck = (t) => 0.04 + rise * bowl(t);

    if (style === 'grand') {
      // One enormous arch of stone, that springs from deep down in both walls.
      const BED = -1.15 - tiles * 0.09;
      const low = (t) => BED + (deck(t) - 0.12 - BED) * Math.sqrt(Math.max(0, 1 - (Math.abs(t - 0.5) / 0.44) ** 2));
      const parts = tiles * 5;
      for (let i = 0; i < parts; i++) {
        const [a, b] = [i / parts, (i + 1) / parts];
        if (gone((a + b) / 2, i)) continue;
        const [d0, d1] = [deck(a), deck(b)];
        add(slab(zOf(a), zOf(b), d0, d1, Math.min(low(a), d0 - 0.1), Math.min(low(b), d1 - 0.1), -wide, wide), STONE[Math.floor(luck(i) * 3)]);
        // The ring of the arch stands out a little, block by block.
        add(slab(zOf(a), zOf(b), Math.min(low(a), d0 - 0.1) + 0.1, Math.min(low(b), d1 - 0.1) + 0.1, Math.min(low(a), d0 - 0.1) - 0.015, Math.min(low(b), d1 - 0.1) - 0.015, -wide - 0.025, wide + 0.025), STONE[(i % 2) * 2]);
        add(slab(zOf(a), zOf(b), d0 + 0.012, d1 + 0.012, d0 - 0.01, d1 - 0.01, -wide + 0.07, wide - 0.07), 0xc0ad86);
        both((side) => {
          if (missing(i + side * 40)) return;
          const [left, right] = side < 0 ? [-wide - 0.015, -wide + 0.06] : [wide - 0.06, wide + 0.015];
          add(slab(zOf(a), zOf(b), d0 + 0.12, d1 + 0.12, d0 - 0.03, d1 - 0.03, left, right), STONE[(i + (side > 0 ? 1 : 0)) % 3]);
        });
      }
      for (const t of [0.03, 0.27, 0.73, 0.97]) both((side) => {
        if (gone(t)) return;
        const x = side * wide;
        add(box(0.13, 0.3, 0.13), STONE[1], { at: [x, deck(t) + 0.06, zOf(t)] });
        add(post(0.012, 0.016, 0.2), 0x2f3338, { at: [x, deck(t) + 0.3, zOf(t)] });
        add(box(0.06, 0.08, 0.06), 0xffe9b8, { at: [x, deck(t) + 0.43, zOf(t)], glow: LAMP });
        add(post(0.005, 0.055, 0.045, 4), 0x2f3338, { at: [x, deck(t) + 0.49, zOf(t)] });
      });
      return build(pieces);
    }

    // The other two have a deck of planks between beams of iron.
    const planks = Math.round(span / 0.11);
    for (let i = 0; i < planks; i++) {
      const t = (i + 0.5) / planks;
      if (gone(t, i) || (old && luck(i) < 0.12)) continue;
      add(box(wide * 2, 0.03, 0.1), [0x8d9196, 0x83878c][i % 2], { at: [0, deck(t), zOf(t)], turn: [0, (luck(i + 60) - 0.5) * (old ? 0.2 : 0), 0] });
    }
    const steps = tiles * 3;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [i / steps, (i + 1) / steps];
      if (gone((a + b) / 2, i + 80)) continue;
      both((side) => {
        line(side * (wide - 0.02), [zOf(a), deck(a) - 0.05], [zOf(b), deck(b) - 0.05], 0.05, IRON);
        if (missing(i + side * 40)) return;
        line(side * wide, [zOf(a), deck(a) + 0.17], [zOf(b), deck(b) + 0.17], 0.02, 0xffffff, { wall: true });
        line(side * wide, [zOf(a), deck(a)], [zOf(a), deck(a) + 0.17], 0.016, 0xffffff, { wall: true });
      });
    }

    if (style === 'span') {
      // Two arches of iron below the deck, full of crossed struts.
      const BED = -0.95 - tiles * 0.1;
      const from = 0.08;
      const bow = (t) => BED + (deck(0.5) - 0.12 - BED) * bowl(Math.min(1, Math.max(0, (t - from) / (1 - 2 * from))));
      const parts = tiles * 2;
      const at = (i) => from + (1 - 2 * from) * (i / parts);
      for (let i = 0; i < parts; i++) {
        const [a, b] = [at(i), at(i + 1)];
        if (gone((a + b) / 2, i + 80)) continue;
        both((side) => {
          const x = side * (wide - 0.05);
          line(x, [zOf(a), bow(a)], [zOf(b), bow(b)], 0.065, 0xffffff, { wall: true });
          if (deck(a) - bow(a) > 0.2) line(x, [zOf(a), bow(a)], [zOf(a), deck(a) - 0.06], 0.03, 0xf0f0f0, { wall: true });
          if (missing(i + side * 60)) return;
          const outer = a < 0.5;
          if (deck(outer ? a : b) - bow(outer ? a : b) > 0.3) line(x, outer ? [zOf(b), bow(b)] : [zOf(a), bow(a)], outer ? [zOf(a), deck(a) - 0.06] : [zOf(b), deck(b) - 0.06], 0.02, 0xe4e4e4, { wall: true });
        });
        add(box(wide * 2 - 0.1, 0.03, 0.03), 0xf0f0f0, { at: [0, bow(a), zOf(a)], wall: true });
      }
    } else {
      // Two high towers, with the deck hanging from long, bent cables.
      const tall = 1.15 + tiles * 0.09;
      const stand = 0.09;
      const cable = (t) => deck(0.5) + 0.12 + (tall - deck(0.5) - 0.12) * ((t - 0.5) / (0.5 - stand)) ** 2;
      for (const tower of [stand, 1 - stand]) {
        const high = ruined && tower > 0.5 ? tall * 0.55 : tall; // the top of one has come down
        both((side) => {
          add(box(0.085, high + 0.35, 0.11), 0xffffff, { at: [side * (wide + 0.05), (high - 0.35) / 2, zOf(tower)], wall: true });
          if (high === tall) add(box(0.06, 0.05, 0.06), 0xffe9b8, { at: [side * (wide + 0.05), tall + 0.03, zOf(tower)], glow: LAMP });
        });
        for (const y of [0.55, 0.8, 0.97]) if (tall * y < high) add(box(wide * 2 + 0.1, 0.05, 0.06), 0xf4f4f4, { at: [0, tall * y, zOf(tower)], wall: true });
        if (high === tall) both((side) => line(side * (wide + 0.05), [zOf(tower), tall], [Math.sign(tower - 0.5) * (span / 2 + 0.35), 0.02], 0.022, 0xe4e6e8));
      }
      const parts = tiles * 4;
      for (let i = 0; i < parts; i++) {
        const [a, b] = [stand + (1 - 2 * stand) * (i / parts), stand + (1 - 2 * stand) * ((i + 1) / parts)];
        if (gone((a + b) / 2, i + 80) || (ruined && b > 0.5)) continue;
        both((side) => {
          const x = side * (wide + 0.05);
          line(x, [zOf(a), cable(a)], [zOf(b), cable(b)], 0.026, 0xe4e6e8);
          if (i && !missing(i + side * 60)) line(x, [zOf(a), deck(a)], [zOf(a), cable(a)], 0.01, 0xe4e6e8);
        });
      }
    }
    return build(pieces);
  };
}
