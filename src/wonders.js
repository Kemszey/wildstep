// The shapes of anomalies. Each one is made from its own number, so no two are alike.
// A name looks like "island:falls:1234": what it is, which look, and its number.
import * as THREE from 'three';
import { COLOURS } from './settings.js';
import { randomAt } from './world.js';

const RUNE = 3;      // 3 to 3.9: a carving that pulses, and when its turn comes
const WATERFALL = 4;
const TAU = Math.PI * 2;

const pick = (list, amount) => list[Math.floor(amount * list.length)];
const alienOf = (number) => pick(COLOURS.alien, randomAt(number, 0, 0, 256));
export const islandGlow = (number) => alienOf(number)[4];
export const runeColour = (number) => pick(COLOURS.rune, randomAt(number, 0, 0, 250));

function fromCorners(corners) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  return shape;
}

export function makeWonders({ build, box, post, cone, ball }) {
  // A straight piece from one place to another, thicker or thinner at its end.
  const bar = (from, to, r1, r2, hex, more = {}) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const lean = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
    return { shape: post(r2, r1, way.length(), 5), hex, at: a.add(b).multiplyScalar(0.5).toArray(), turn: [lean.x, lean.y, lean.z], ...more };
  };
  const shard = (size) => new THREE.OctahedronGeometry(size, 0);

  // Floating islands come from another world. Nothing on them may look like it grew here:
  // strange colours, light from within, and shapes the land does not have. The names of the
  // looks are older than that, and are kept because lands have saved them.
  function island(look, number, dead) {
    const luck = (i, salt) => randomAt(number, i, 0, salt);
    const [light, deep, dark, pale, shine] = alienOf(number);
    const glowing = (phase) => ({ glow: RUNE + (((phase % 1) + 1) % 1) * 0.9 });
    const COUNT = 12;
    // The outline: long, lobed or almost round. Then rings of corners, from the rim down.
    const [lobes, strength, turned] = [2 + Math.floor(luck(0, 251) * 3), 0.05 + luck(1, 251) * 0.2, luck(2, 251) * TAU];
    const reachAt = (angle) => 1.05 * (1 + strength * Math.cos(angle * lobes + turned));
    const wide = Array.from({ length: COUNT }, (_, i) => reachAt((i / COUNT) * TAU) * (0.93 + luck(i, 253) * 0.14));
    const ring = (y, share, rough) => wide.map((r, i) => {
      const angle = (i / COUNT) * TAU;
      const reach = r * share * (1 + (luck(i, Math.round(300 - y * 20)) - 0.5) * rough);
      return [Math.cos(angle) * reach, y - luck(i, Math.round(340 - y * 20)) * rough * 0.35, Math.sin(angle) * reach];
    });
    const under = dead ? 'veins' : pick(['spikes', 'discs', 'roots', 'veins'], luck(0, 254));
    const rings = {
      veins: [ring(0, 1, 0), ring(-0.1, 1.02, 0), ring(-0.5, 0.7, 0.3), ring(-0.95, 0.4, 0.45)],
      spikes: [ring(0, 1, 0), ring(-0.1, 1.02, 0), ring(-0.3, 0.8, 0.2), ring(-0.45, 0.45, 0.2)],
      discs: [ring(0, 1, 0), ring(-0.08, 1.03, 0), ring(-0.2, 0.9, 0.1), ring(-0.3, 0.6, 0.1)],
      roots: [ring(0, 1, 0), ring(-0.12, 1.02, 0), ring(-0.42, 0.85, 0.2), ring(-0.65, 0.5, 0.3)],
    }[under];
    // A fallen island has broken its tip and lies tilted, sunk a little into the ground.
    // `down` moves a place on the ground into the island's own space, before it is tilted.
    // It leans to one side as we see it, so that both the slope and the torn rock show.
    const way = (luck(0, 282) < 0.5 ? -1 : 1) * (1.15 + luck(0, 283) * 0.7);
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(way), 0, -Math.sin(way)), 0.5 + luck(0, 284) * 0.16);
    const lowest = Math.min(...rings.flat().map((corner) => new THREE.Vector3(...corner).applyQuaternion(tilt).y));
    const lift = -lowest - 0.36;
    const down = (x, y, z) => new THREE.Vector3(x, y - lift, z).applyQuaternion(tilt.clone().invert()).toArray();
    const tip = dead ? [0, -0.9, 0] : [(luck(0, 255) - 0.5) * 0.3, { veins: -1.5, spikes: -0.6, discs: -0.36, roots: -0.8 }[under] - luck(1, 255) * 0.3, (luck(2, 255) - 0.5) * 0.3];
    const faces = new Map(); // colour -> corners
    const add = (hex, ...corners) => faces.set(hex, [...(faces.get(hex) ?? []), ...corners]);
    for (let i = 0; i < COUNT; i++) {
      const next = (i + 1) % COUNT;
      add(i % 3 ? light : deep, [0, 0.03, 0], rings[0][next], rings[0][i]);
      const wall = (upper, lower, hex) => add(hex, upper[i], upper[next], lower[i], upper[next], lower[next], lower[i]);
      wall(rings[0], rings[1], deep);
      wall(rings[1], rings[2], luck(i, 257) < 0.5 ? dark : pale);
      wall(rings[2], rings[3], luck(i, 258) < 0.6 ? dark : pale);
      add(luck(i, 259) < 0.7 ? dark : pale, rings[3][i], rings[3][next], tip);
    }

    // What hangs below: long crystals, turning discs with light between them, roots with
    // shining ends, or veins of light in the rock.
    const below = dead ? [] : {
      spikes: () => Array.from({ length: 9 }, (_, i) => {
        const [angle, away] = [i * 2.4, i ? 0.2 + (i / 9) * 0.45 : 0];
        const long = (i ? 0.45 + luck(i, 260) * 0.6 : 1.35) * (1.1 - away * 0.4);
        return { shape: cone(0.09 + long * 0.07, long, 5), hex: i % 3 ? pale : shine, at: [Math.cos(angle) * away, -0.42 - long / 2, Math.sin(angle) * away], turn: [Math.PI, angle, 0], ...(i % 3 ? {} : glowing(i / 9)) };
      }),
      discs: () => [0.66, 0.46, 0.27, 0.12].flatMap((wideness, i) => [
        { shape: post(wideness, wideness * 0.82, 0.13, 8), hex: i % 2 ? dark : pale, at: [0, -0.62 - i * 0.3, 0], turn: [0, i, 0], hover: 3 },
        { shape: post(wideness * 0.6, wideness * 0.6, 0.03, 8), hex: shine, at: [0, -0.5 - i * 0.3, 0], hover: 3, ...glowing(i / 4) },
      ]),
      roots: () => Array.from({ length: 8 }, (_, i) => {
        let from = [Math.cos(i * 2.4) * (0.12 + i * 0.07), -0.5, Math.sin(i * 2.4) * (0.12 + i * 0.07)];
        const pieces = [0, 1, 2].map((n) => {
          const to = [from[0] * (1.12 - n * 0.1) + (luck(i * 3 + n, 261) - 0.5) * 0.24, from[1] - 0.3 - luck(i, 262) * 0.22, from[2] * (1.12 - n * 0.1) + (luck(i * 3 + n, 263) - 0.5) * 0.24];
          const piece = bar(from, to, 0.055 - n * 0.015, 0.04 - n * 0.012, n % 2 ? pale : dark);
          from = to;
          return piece;
        });
        return [...pieces, { shape: shard(0.055), hex: shine, at: from, stretch: [1, 1.6, 1], ...glowing(i / 8) }];
      }).flat(),
      veins: () => [0, 3, 5, 8, 10].flatMap((i, n) => [
        bar(rings[1][i], rings[2][i], 0.022, 0.03, shine, glowing(n / 5)), bar(rings[2][i], rings[3][i], 0.03, 0.026, shine, glowing(n / 5 + 0.12)),
        bar(rings[3][i], tip, 0.026, 0.012, shine, glowing(n / 5 + 0.24)),
      ]),
    }[under]();

    const PALE = 0xe9def2;
    const on = {
      // A crown of enormous crystals.
      cottage: () => Array.from({ length: 9 }, (_, i) => {
        const [angle, away] = [i * 2.4 + luck(0, 264), i ? 0.18 + (i / 9) * 0.5 : 0];
        const tall = (i ? 0.95 - away * 0.9 + luck(i, 265) * 0.35 : 1.35) * (dead ? 0.3 + luck(i, 266) * 0.25 : 1);
        const [x, z, lean, r] = [Math.cos(angle) * away, Math.sin(angle) * away, away * 0.55, 0.07 + tall * 0.07];
        const top = [x + Math.cos(angle) * lean * tall, tall, z + Math.sin(angle) * lean * tall];
        const hex = i % 3 === 1 ? pale : i % 3 ? light : shine;
        const more = i % 3 ? {} : glowing(i / 9);
        return [bar([x, -0.03, z], top, r * 0.75, r, hex, more),
          ...(dead ? [] : [bar(top, [top[0] + Math.cos(angle) * lean * r * 2.4, tall + r * 2.4, top[2] + Math.sin(angle) * lean * r * 2.4], r, 0.002, hex, more)])];
      }).flat(),
      // Tall fungi with light under their caps.
      grove: () => Array.from({ length: 8 }, (_, i) => {
        const [angle, away] = [i * 2.4 + luck(0, 264), i ? 0.3 + (i / 8) * 0.42 : 0];
        const tall = i ? 0.28 + luck(i, 265) * 0.55 : 1.05;
        const [x, z, bend] = [Math.cos(angle) * away, Math.sin(angle) * away, (luck(i, 266) - 0.5) * 0.3 * (dead ? 2.4 : 1)];
        const [middle, top] = [[x + bend, tall * 0.55, z], [x + bend * 0.7, tall, z + bend * 0.5]];
        const capped = tall * 0.3 + 0.08;
        const stem = [bar([x, 0, z], middle, 0.03 + tall * 0.03, 0.022 + tall * 0.02, PALE), bar(middle, top, 0.022 + tall * 0.02, 0.018 + tall * 0.02, PALE)];
        if (dead) return i % 2 ? [stem[0]] : [...stem, { shape: cone(capped * 0.7, capped, 7), hex: deep, at: [top[0], tall - capped * 0.3, top[2]] }];
        return [...stem,
          { shape: ball(capped), hex: i % 2 ? light : deep, at: [top[0], tall + capped * 0.12, top[2]], stretch: [1, 0.5, 1] },
          { shape: post(capped * 0.8, capped * 0.3, capped * 0.22, 8), hex: shine, at: [top[0], tall - capped * 0.16, top[2]], ...glowing(i / 8) },
          ...[0, 1, 2, 3].map((n) => ({ shape: ball(capped * 0.13), hex: shine, at: [top[0] + Math.cos(n * 1.7 + i) * capped * 0.55, tall + capped * 0.5, top[2] + Math.sin(n * 1.7 + i) * capped * 0.55], ...glowing(i / 8 + 0.1) })),
        ];
      }).flat(),
      // A ball of water hangs in the air over a pool, which spills over the rim.
      falls: () => {
        const water = [0x5fe0e8, 0x7fb8ff, 0x8af0c0][Math.floor(luck(0, 264) * 3)];
        const streams = Array.from({ length: 1 + Math.floor(luck(0, 265) * 3) }, (_, i) => 1.57 - i * 2.1);
        return [
          { shape: post(0.5, 0.5, 0.02, 10), hex: dead ? COLOURS.dryMud[0] : water, at: [0, 0.035, 0] },
          ...Array.from({ length: 7 }, (_, i) => { // bent stones around the pool
            const angle = 0.55 + i * 0.9;
            const [x, z, tall] = [Math.cos(angle), Math.sin(angle), dead ? 0.16 : 0.3 + luck(i, 266) * 0.4];
            return [bar([x * 0.6, 0, z * 0.6], [x * 0.66, tall * 0.6, z * 0.66], 0.07, 0.05, dark), ...(dead ? [] : [bar([x * 0.66, tall * 0.6, z * 0.66], [x * 0.5, tall * 1.25, z * 0.5], 0.05, 0.004, pale)])];
          }).flat(),
          ...(dead ? [] : [
            { shape: new THREE.IcosahedronGeometry(0.27, 1), hex: water, at: [0, 0.85, 0], glow: WATERFALL },
            ...[0.52, 0.4, 0.28, 0.17].map((y, i) => ({ shape: ball(0.045 - i * 0.007), hex: water, at: [(i % 2 ? 0.05 : -0.04), y, 0.03 * i], stretch: [0.8, 1.4, 0.8], glow: WATERFALL })),
            ...streams.flatMap((angle) => {
              const [x, z, reach] = [Math.cos(angle), Math.sin(angle), reachAt(angle)];
              return [
                { shape: box(reach - 0.3, 0.025, 0.24), hex: water, at: [x * (reach + 0.35) / 2, 0.035, z * (reach + 0.35) / 2], turn: [0, -angle, 0] },
                { shape: post(0.14, 0.02, 2.1, 4), hex: 0xc4f4f6, at: [x * (reach + 0.03), -1.01, z * (reach + 0.03)], turn: [0, -angle, 0], stretch: [0.5, 1, 1], glow: WATERFALL },
              ];
            }),
          ]),
        ];
      },
      // A beacon: a twisted spire, a light that swells and fades, and rings that carry it outwards.
      lighthouse: () => [
        ...[0.24, 0.2, 0.16, 0.125, 0.095].slice(0, dead ? 2 : 5).flatMap((r, i) => [
          { shape: post(r * 0.78, r, 0.24, 5), hex: i % 2 ? pale : dark, at: [0, 0.12 + i * 0.26, 0], turn: [0, i * 0.5, 0] },
          { shape: post(r * 0.7, r * 0.7, 0.04, 5), hex: shine, at: [0, 0.25 + i * 0.26, 0], turn: [0, i * 0.5, 0], ...glowing(0.6 - i * 0.14) },
        ]),
        ...[0, 1, 2, 3].map((i) => { // claws around its foot
          const [x, z] = [Math.cos(i * 1.57 + 0.6), Math.sin(i * 1.57 + 0.6)];
          return bar([x * 0.62, 0, z * 0.62], [x * (dead ? 0.7 : 0.46), dead ? 0.2 : 0.5, z * (dead ? 0.7 : 0.46)], 0.07, 0.004, dark);
        }),
        ...(dead ? [{ shape: shard(0.17), hex: pale, at: [0.45, 0.08, 0.2], turn: [0.4, 0, 0.9] }] : [
          { shape: new THREE.IcosahedronGeometry(0.17, 1), hex: shine, at: [0, 1.56, 0], ...glowing(0) },
          ...[[0.32, 1.56, 0.012], [0.5, 1.4, 0.016], [0.72, 1.2, 0.02]].map(([r, y, thick], i) => (
            { shape: new THREE.TorusGeometry(r, thick, 4, 20).rotateX(Math.PI / 2), hex: shine, at: [0, y, 0], hover: 3, ...glowing(0.12 + i * 0.13) })),
        ]),
      ],
      // A pale tree that grows in a spiral, with lanterns for fruit.
      blossom: () => {
        const at = (n) => [Math.cos(n * 0.9) * 0.16 * (1 - n / 9), n * 0.17, Math.sin(n * 0.9) * 0.16 * (1 - n / 9)];
        const pieces = Array.from({ length: dead ? 4 : 8 }, (_, n) => bar(at(n), at(n + 1), 0.09 - n * 0.009, 0.081 - n * 0.009, PALE));
        for (let i = 0; i < 9; i++) {
          const [angle, begin] = [i * 2.4, at(3 + (i % 5))];
          if (dead && (i % 5 || i > 5)) continue;
          const [x, z, far] = [Math.cos(angle), Math.sin(angle), 0.36 + luck(i, 265) * 0.3];
          const high = [begin[0] + x * far * 0.6, begin[1] + 0.26, begin[2] + z * far * 0.6];
          const end = [begin[0] + x * far, begin[1] + 0.12, begin[2] + z * far];
          pieces.push(bar(begin, high, 0.03, 0.02, PALE));
          if (dead) continue;
          const low = [end[0], end[1] - 0.16 - luck(i, 266) * 0.2, end[2]];
          pieces.push(bar(high, end, 0.02, 0.014, PALE), bar(end, low, 0.007, 0.007, PALE),
            { shape: shard(0.085), hex: shine, at: [low[0], low[1] - 0.08, low[2]], stretch: [1, 1.5, 1], ...glowing(i / 9) },
            { shape: post(0.2, 0.05, 0.05, 6), hex: i % 2 ? light : deep, at: [high[0], high[1] + 0.03, high[2]], turn: [z * 0.25, i, -x * 0.25] });
        }
        return pieces;
      },
    }[look]();
    // Small strange growth on the rest of the ground.
    const growth = Array.from({ length: 14 }, (_, i) => {
      const [angle, away] = [luck(i, 270) * TAU, 0.5 + luck(i, 271) * 0.42];
      const tall = (0.07 + luck(i, 272) * 0.13) * (dead ? 0.5 : 1);
      const reach = away * reachAt(angle) * 0.95;
      return { shape: cone(0.028, tall, 4), hex: i % 4 ? deep : shine, at: [Math.cos(angle) * reach, tall / 2, Math.sin(angle) * reach], turn: [(luck(i, 273) - 0.5) * 0.6, 0, (luck(i, 274) - 0.5) * 0.6], ...(i % 4 ? {} : glowing(luck(i, 275))) };
    });

    // The top splits when it lands: jagged cracks from the rim towards the middle.
    const cracks = !dead ? [] : [0, 1, 2, 3].flatMap((n) => {
      const angle = n * 1.6 + luck(n, 285);
      const line = [0, 1, 2, 3, 4].map((i) => {
        const [reach, bend] = [(1.0 - i * (0.13 + luck(n, 286) * 0.06)) * reachAt(angle), angle + (i % 2 ? 0.09 : -0.07) + luck(n * 5 + i, 287) * 0.12];
        return [Math.cos(bend) * reach, Math.sin(bend) * reach];
      });
      return line.slice(1).map(([bx, bz], i) => {
        const [ax, az] = line[i];
        return {
          shape: box(Math.hypot(bx - ax, bz - az) * 1.1, 0.05, 0.065 - i * 0.013), hex: 0x1a1620,
          at: [(ax + bx) / 2, 0.012, (az + bz) / 2], turn: [0, -Math.atan2(bz - az, bx - ax), 0],
        };
      });
    });

    // Loose pieces circle slowly underneath. In ruins they lie around the island, with
    // what broke off when it hit the ground.
    const rocks = dead ? Array.from({ length: 15 }, (_, i) => {
      const [angle, away, size] = [(i / 15) * TAU + luck(i, 266), 1 + luck(i, 267) * 0.55, 0.06 + luck(i, 268) ** 2 * 0.2];
      return {
        shape: i % 3 ? new THREE.DodecahedronGeometry(size, 0) : shard(size * 1.2), hex: i % 3 ? pick([dark, pale], luck(i, 269)) : light,
        at: down(Math.cos(angle) * away, size * 0.35, Math.sin(angle) * away), turn: [i, i, 0], hover: 1,
      };
    }) : Array.from({ length: 9 }, (_, i) => {
      const angle = (i / 9) * TAU + luck(i, 266);
      const away = 0.8 + luck(i, 267) * 0.6;
      return {
        shape: shard(0.05 + luck(i, 268) * 0.09), hex: i % 3 ? pick([dark, pale], luck(i, 269)) : shine, stretch: [0.8, 1.7, 0.8],
        at: [Math.cos(angle) * away, 0.3 - luck(i, 270) * 1.6, Math.sin(angle) * away], turn: [i * 0.3, i, 0.2], hover: 2, ...(i % 3 ? {} : glowing(i / 9)),
      };
    });
    const shape = build([
      ...[...faces].map(([hex, corners]) => ({ shape: fromCorners(corners), hex })), ...below, ...on, ...growth, ...cracks,
    ].map((piece) => ({ hover: 1, ...piece })).concat(rocks));
    if (dead) shape.applyQuaternion(tilt).translate(0, lift, 0);
    return shape;
  }

  // One standing stone: narrower at the top, leaning a little, with carvings on
  // both faces. `turn` is the way it faces; `phase` is when it lights up.
  // `state` is '', 'worn' (cracked) or 'dead': then it cracks, snaps, falls or crumbles.
  function stone({ x, z, height, turn, phase, luck, state, hex }) {
    const [w, d] = [height * (0.26 + luck(1) * 0.12), height * 0.17 + 0.03];
    const colour = pick(COLOURS.standingStone, luck(0));
    const euler = (a, b, c) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c));
    // Puts pieces in a stone that stands or lies somewhere: `right` and `up` are its own.
    const frame = (origin, tilt) => (shape, colour, right = 0, up = 0, more = {}, spin = 0) => {
      const at = new THREE.Vector3(right, up, 0).applyQuaternion(tilt);
      const lean = new THREE.Euler().setFromQuaternion(tilt.clone().multiply(euler(0, 0, spin)));
      return { shape, hex: colour, at: [origin[0] + at.x, origin[1] + at.y, origin[2] + at.z], turn: [lean.x, lean.y, lean.z], ...more };
    };
    const glow = { glow: RUNE + phase * 0.9 };
    const line = height * 0.034;

    // The part of the stone between two heights, from 0 to 1. Where it broke, the edge
    // is jagged, and both halves have the same edge.
    const cut = 0.36 + luck(12) * 0.2;
    const jag = [0, 1, 2, 3, 4].map((i) => (i % 2 ? 0.05 : -0.05) + (luck(13 + i) - 0.5) * 0.1);
    function part(from, to) {
      const across = (level) => (w / 2) * (1 - 0.28 * level);
      const edge = (level) => (level === 0 || level === 1
        ? [[-across(level), level], [across(level), level === 1 ? 1 - luck(2) * 0.16 : level]]
        : jag.map((off, i) => [across(level) * (i / 2 - 1), level + off * Math.min(1, level * 3)]));
      const middle = (from + to) / 2;
      const outline = [...edge(from), ...edge(to).reverse()].map(([px, py]) => new THREE.Vector2(px, (py - middle) * height));
      const shape = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
      const { position } = shape.attributes;
      for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) * (1 - 0.2 * (position.getY(i) / height + middle)));
      return shape;
    }
    // What is left of the long carving on a part.
    const carving = (put, from, to) => {
      const [low, high] = [Math.max(from + (from ? 0.12 : 0), 0.29), Math.min(to - (to < 1 ? 0.12 : 0), 0.75)];
      if (high - low < 0.05) return [];
      return [put(box(line, height * (high - low), d * 0.99), hex, 0, height * ((low + high) / 2 - (from + to) / 2), glow)];
    };
    const rubble = (count, reach, size) => Array.from({ length: count }, (_, i) => {
      const [angle, away, big] = [luck(20 + i) * TAU, (0.35 + luck(30 + i) * 0.65) * reach, size * (0.5 + luck(40 + i) * 0.8)];
      return {
        shape: new THREE.DodecahedronGeometry(big, 0), hex: pick(COLOURS.standingStone, luck(50 + i)),
        at: [x + Math.cos(angle) * away, big * 0.3, z + Math.sin(angle) * away], turn: [i * 1.3, angle, 0], stretch: [1.2, 0.7, 1],
      };
    });

    const upright = (loose) => euler(0, turn, 0).multiply(euler((luck(3) - 0.5) * loose, 0, (luck(4) - 0.5) * loose * 0.8));
    // A stone falls towards the middle of the place.
    const inward = Math.sin(turn) * x + Math.cos(turn) * z > 0 ? -1 : 1;
    const lying = (away, twist = 0) => {
      const way = turn + twist;
      return frame([x + Math.sin(turn) * away * inward, d * 0.36, z + Math.cos(turn) * away * inward], euler(0, way, 0).multiply(euler(inward * 1.5, 0, (luck(18) - 0.5) * 0.1)));
    };

    const fate = state === 'dead' ? luck(11) : 1;
    if (fate < 0.32) { // snapped: a stump, and the rest beside it
      const stump = frame([x, (cut * height) / 2 - 0.09, z], upright(0.25));
      const top = lying((1 - cut) * height * 0.5 + d * 0.9, (luck(19) - 0.5) * 0.7);
      return [stump(part(0, cut), colour), ...carving(stump, 0, cut), top(part(cut, 1), colour), ...carving(top, cut, 1), ...rubble(4, w * 1.1, height * 0.05)];
    }
    if (fate < 0.62) { // fallen, and broken in two
      const low = lying(0);
      const high = lying(height * 0.5 + height * 0.07, (luck(19) - 0.5) * 0.6);
      return [low(part(0, cut), colour), ...carving(low, 0, cut), high(part(cut, 1), colour), ...carving(high, cut, 1), ...rubble(4, w, height * 0.05)];
    }
    if (fate < 0.82) { // crumbled to a low stump in a heap of stones
      const stump = frame([x, 0.1 * height - 0.05, z], upright(0.3));
      return [stump(part(0, 0.2), colour), ...rubble(9, w * 1.25, height * 0.1)];
    }

    // Standing, whole or cracked.
    const put = frame([x, height / 2 - 0.09, z], upright(state === 'dead' ? 0.6 : state ? 0.36 : 0.22));
    // A stroke down the middle, and a few short ones that differ on every stone. Each
    // goes to one side only, so that no carving ever looks like a cross.
    const strokes = [put(box(line, height * 0.46, d * 0.99), hex, 0, height * 0.02, glow)];
    for (let i = 0; i < 3; i++) {
      if (luck(5 + i) < 0.3) continue;
      const side = luck(8 + i) < 0.5 ? -1 : 1;
      strokes.push(put(box(w * 0.26, line, d * 0.98), hex, side * w * 0.13, height * (0.2 - i * 0.16), glow));
    }
    if (!state) return [put(part(0, 1), colour), ...strokes];

    // Cracks run down from the top and up from the foot, all the way through.
    const crack = (from, to, start, thick) => {
      const corners = [0, 1, 2, 3, 4].map((i) => [
        w * (start + (i % 2 ? 0.09 : -0.09) + (luck(60 + i + from * 10) - 0.5) * 0.12), height * (from + ((to - from) * i) / 4 - 0.5)]);
      return corners.slice(1).map(([bx, by], i) => {
        const [ax, ay] = corners[i];
        const deep = d * (1 - 0.2 * ((ay + by) / 2 / height + 0.5)) * 1.03;
        return put(box(thick * (1 - i * 0.18), Math.hypot(bx - ax, by - ay) * 1.12, deep), 0x2b2825, (ax + bx) / 2, (ay + by) / 2, {}, Math.atan2(ax - bx, by - ay));
      });
    };
    return [
      put(part(0, 1), colour), ...strokes,
      ...crack(0.85, 0.38, 0.17, height * 0.026), ...(luck(17) < 0.6 || state === 'dead' ? crack(0.08, 0.5, -0.2, height * 0.022) : []),
      ...rubble(state === 'dead' ? 4 : 2, w, height * 0.045),
    ];
  }
  function stones(look, number, state) {
    const luck = (i, salt) => randomAt(number, i, 1, salt);
    const hex = runeColour(number);
    const list = [];
    const around = (angle, away, height, phase, face = angle) => list.push({
      x: Math.cos(angle) * away, z: Math.sin(angle) * away, height, turn: Math.PI / 2 - face, phase,
    });
    ({
      ring() {
        const count = 7 + Math.floor(luck(0, 271) * 4);
        for (let i = 0; i < count; i++) around((i / count) * TAU, 1.08, 0.7 + luck(i, 272) * 0.35, i / count);
        if (luck(0, 273) < 0.6) around(0.8, 0.05, 1.05, 0.5);
      },
      // The light climbs from the smallest stone in the middle to the tallest outside.
      spiral() {
        const COUNT = 11;
        const begin = luck(0, 274) * TAU;
        for (let i = 0; i < COUNT; i++) around(begin + i * 0.78, 0.22 + i * 0.088, 0.3 + i * 0.085, i / COUNT);
      },
      avenue() {
        for (let i = 0; i < 5; i++) {
          for (const side of [-1, 1]) {
            list.push({ x: side * 0.42, z: -1.1 + i * 0.55, height: 0.6 + (4 - i) * 0.1 + luck(i * 2 + side, 275) * 0.15, turn: Math.PI / 2, phase: i / 5 });
          }
        }
      },
      giants() {
        for (let i = 0; i < 3; i++) around((i / 3) * TAU + luck(0, 276), 0.5, 1.45 + luck(i, 277) * 0.45, i / 3);
        for (let i = 0; i < 5; i++) around((i / 5) * TAU + luck(1, 276), 1.15, 0.25 + luck(i, 278) * 0.2, i / 5);
      },
    })[look]();
    return build(list.flatMap((each, i) => stone({
      ...each, hex, state, luck: (salt) => randomAt(number, i, 2, 280 + salt),
    })));
  }

  const makers = { island, stones };
  return function makeWonder(name) {
    const [family, look, number] = name.split(':');
    const [kind, state = ''] = family.split('-');
    return makers[kind](look, Number(number), kind === 'island' ? state === 'dead' : state);
  };
}
