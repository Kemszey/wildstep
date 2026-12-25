// What cows and sheep do all day: graze, look up, stroll through their pasture, and
// lie down at night. No drawing happens here, and nothing is saved.
import { ANIMALS } from './settings.js';

const between = ([low, high], luck) => low + (high - low) * luck;
const near = (value, goal, share) => value + (goal - value) * share;
const isIn = (pen, x, z) => pen.some(([px, pz]) => px === Math.round(x) && pz === Math.round(z));

// `random` can be replaced, so that tests always see the same day.
export function createHerd(random = Math.random) {
  const animals = new Map(); // one for every cow or sheep, by kind and home tile

  // Gives every animal on the land its living state, as `live` on the prop.
  // An animal that was already there carries on where it was.
  function settle({ props, groundAt }) {
    const seen = new Set();
    for (const prop of props) {
      if (!prop.pen) continue;
      const id = `${prop.model}:${prop.home}`;
      seen.add(id);
      let animal = animals.get(id);
      if (!animal || !isIn(prop.pen, animal.x, animal.z)) {
        const { x, z, turn } = prop;
        animal = {
          kind: prop.model, x, z, turn, doing: 'graze', left: 3 + random() * 6, goal: null,
          stride: 0, phase: random() * 6, head: 1, down: 0,
        };
        animals.set(id, animal);
      }
      animal.pen = prop.pen;
      animal.groundAt = groundAt;
      animal.y = groundAt(animal.x, animal.z);
      prop.live = animal;
    }
    for (const id of animals.keys()) if (!seen.has(id)) animals.delete(id);
  }

  // A free place in the same tile or one beside it, so the way there is never
  // through a fence.
  function findGoal(animal) {
    const [hx, hz] = [Math.round(animal.x), Math.round(animal.z)];
    const tiles = animal.pen.filter(([x, z]) => Math.abs(x - hx) + Math.abs(z - hz) <= 1);
    const [tx, tz] = tiles[Math.floor(random() * tiles.length)];
    const goal = [tx + (random() - 0.5) * 0.4, tz + (random() - 0.5) * 0.4];
    if (Math.hypot(goal[0] - animal.x, goal[1] - animal.z) < 0.15) return null;
    for (const other of animals.values()) {
      if (other === animal) continue;
      const [ox, oz] = other.goal ?? [other.x, other.z];
      if (Math.hypot(ox - goal[0], oz - goal[1]) < 0.35 || Math.hypot(other.x - goal[0], other.z - goal[1]) < 0.35) return null;
    }
    return goal;
  }

  function begin(animal, doing) {
    animal.doing = doing;
    animal.goal = doing === 'walk' ? findGoal(animal) : null;
    if (doing === 'walk' && !animal.goal) animal.doing = 'graze';
    animal.left = between(ANIMALS.seconds[animal.doing], random());
  }

  function decide(animal, night) {
    if (night) return begin(animal, 'lie');
    if (animal.doing === 'lie') return begin(animal, 'look');
    const luck = random();
    return begin(animal, luck < 0.6 ? 'walk' : luck < 0.82 ? 'graze' : luck < 0.97 ? 'look' : 'lie');
  }

  function step(seconds, night) {
    for (const animal of animals.values()) {
      animal.left -= seconds;
      // At dusk they lie down one after another, and at dawn they get up again.
      if (night !== (animal.doing === 'lie') && animal.doing !== 'walk') animal.left = Math.min(animal.left, 12);
      const gently = 1 - Math.exp(-seconds * 4);
      let walking = false;
      if (animal.goal) {
        const [dx, dz] = [animal.goal[0] - animal.x, animal.goal[1] - animal.z];
        const away = Math.hypot(dx, dz);
        const off = Math.atan2(-dz, dx) - animal.turn;
        const turn = Math.atan2(Math.sin(off), Math.cos(off)); // the short way round
        animal.turn += Math.sign(turn) * Math.min(Math.abs(turn), seconds * 2.2);
        if (Math.abs(turn) < 0.4 && animal.down < 0.1) {
          walking = true;
          const pace = Math.min(away, seconds * ANIMALS.speed[animal.kind]);
          animal.x += (dx / away) * pace;
          animal.z += (dz / away) * pace;
          animal.y = animal.groundAt(animal.x, animal.z);
          animal.phase += pace * 50;
        }
        if (away < 0.02) begin(animal, 'graze');
      } else if (animal.left < 0) decide(animal, night);
      animal.stride = near(animal.stride, walking ? 1 : 0, gently);
      animal.head = near(animal.head, animal.doing === 'graze' ? 1 : 0, gently * 0.6);
      animal.down = near(animal.down, animal.doing === 'lie' ? 1 : 0, gently * 0.6);
    }
  }

  // Thunder makes every animal look up.
  function startle() {
    for (const animal of animals.values()) if (animal.doing === 'graze') begin(animal, 'look');
  }

  return { settle, step, startle };
}
