// The aurora: slow curtains of light that rise out of the rift on some clear nights. When it
// comes is decided in forecast.js. It fades as the land is neglected, and returns with recovery.
import * as THREE from 'three';
import { AURORA, STAGE_LOOK } from './settings.js';
import { LIFE } from './materials.js';
import { CHANCE } from './mist.js';
import { deepAt } from './cliffs.js';

const ROWS = 7;
const FINE = 4; // pieces between two stations of the rift
const CURTAINS = [-0.25, 0.05, 0.3]; // where they stand, as a share of its width

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: LIFE.time, uAurora: LIFE.aurora, uAcross: { value: new THREE.Vector2(0.7, 0.7) } },
  vertexShader: `
    attribute vec4 lane; // how far along, how high (0 to 1, below 0 in the depths), which curtain, and how healthy the land is
    uniform float uTime;
    uniform vec2 uAcross;
    varying vec4 vLane;
    varying float vHeight, vFoot;
    ${CHANCE}
    void main() {
      vLane = lane;
      vFoot = position.y; // near the bottom of the rift
      float s = lane.x + 200.0 + lane.z * 61.0;
      // It folds slowly, and more the higher it gets.
      float fold = (cloudAt(vec2(s * 0.33 + uTime * 0.07, uTime * 0.04)) - 0.5) * 2.6 + (cloudAt(vec2(s * 0.95 - uTime * 0.13, 9.0 + uTime * 0.06)) - 0.5) * 0.9;
      float high = 0.45 + 0.85 * cloudAt(vec2(s * 0.28 - uTime * 0.05, 30.0 + uTime * 0.035));
      vec3 at = position;
      at.xz += uAcross * fold * (0.25 + 0.75 * max(0.0, lane.y));
      at.y = lane.y < 0.0 ? vFoot : max(vFoot, -1.3 + lane.y * high * ${(AURORA.height + 1.3).toFixed(2)});
      vHeight = at.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime, uAurora;
    varying vec4 vLane;
    varying float vHeight, vFoot;
    ${CHANCE}
    void main() {
      float s = vLane.x + 200.0 + vLane.z * 61.0, up = max(0.0, vLane.y);
      // Fine rays that stand side by side and brighten in turn.
      float rays = 0.55 * cloudAt(vec2(s * 2.6 + uTime * 0.16, uTime * 0.12)) + 0.45 * cloudAt(vec2(s * 7.5 - uTime * 0.2, up * 0.7 + uTime * 0.09));
      rays = 0.22 + 1.15 * smoothstep(0.25, 0.85, rays);
      float here = smoothstep(0.25, 0.75, cloudAt(vec2(s * 0.22 + uTime * 0.06, 70.0 + uTime * 0.03)));
      // Already bright where it passes the edge, so that it clearly comes up from below.
      float shape = smoothstep(vFoot, vFoot * 0.3, vHeight) * pow(1.0 - up, 1.25) * mix(0.7, 1.25, smoothstep(0.0, 0.32, up));
      vec3 green = vec3(0.1, 0.95, 0.45), violet = vec3(0.95, 0.3, 1.35);
      vec3 colour = mix(green, violet, smoothstep(0.24, 0.55, up + 0.25 * (cloudAt(vec2(s * 0.5, uTime * 0.05)) - 0.5)));
      gl_FragColor = vec4(colour * shape * rays * (0.12 + 0.88 * here) * vLane.w * uAurora * ${AURORA.bright.toFixed(2)}, 1.0);
    }`,
});

// `onChange` is called while its strength changes.
export function createAurora(scene, onChange) {
  const curtains = new THREE.Mesh(new THREE.BufferGeometry(), material);
  curtains.frustumCulled = false;
  curtains.renderOrder = 6;
  curtains.visible = false;
  scene.add(curtains);
  let wanted = false;
  let [shown, health, goal] = [0, null, 0];

  // Hangs the curtains over the part of the rift that the land has reached.
  function fitTo({ rift, tileAt }) {
    const { stations = [] } = rift;
    const tiles = stations.map(({ middle }) => tileAt(...middle.map(Math.round)));
    const lights = tiles.map((tile) => (tile ? STAGE_LOOK[tile.stage].light : 0));
    const there = tiles.filter(Boolean);
    goal = there.length ? lights.reduce((sum, light) => sum + light, 0) / there.length : 0;
    health ??= goal;
    if (!there.length) return;
    // Neglect lowers the whole of it slowly (see tick), so here only the ends are thinned out.
    const [first, last] = [tiles.findIndex(Boolean), tiles.findLastIndex(Boolean)];
    const endAt = (n) => Math.min(1, Math.max(0, Math.min(n - first, last - n) / 7));
    const [positions, lanes] = [[], []];
    const mix = (a, b, t) => a + (b - a) * t;
    CURTAINS.forEach((beside, curtain) => {
      const corner = (at, row) => {
        const [n, t] = [Math.min(last - 1, Math.floor(at)), at - Math.min(last - 1, Math.floor(at))];
        const [a, b] = [stations[n], stations[n + 1]];
        const place = [0, 1].map((i) => mix(a.middle[i], b.middle[i], t) + rift.across[i] * beside * mix(a.width, b.width, t));
        positions.push(place[0], -Math.max(0.3, 0.9 * mix(deepAt(a, -1), deepAt(b, -1), t)), place[1]);
        lanes.push(mix(a.s, b.s, t), row / ROWS, curtain, endAt(at));
      };
      for (let i = first * FINE; i < last * FINE; i++) {
        const [here, next] = [i / FINE, (i + 1) / FINE];
        if (!tiles[Math.floor(here)] || !tiles[Math.floor(here) + 1]) continue;
        for (let row = -1; row < ROWS; row++) for (const [at, up] of [[here, row], [next, row], [next, row + 1], [here, row], [next, row + 1], [here, row + 1]]) corner(at, up);
      }
    });
    curtains.geometry.dispose();
    curtains.geometry = new THREE.BufferGeometry();
    curtains.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    curtains.geometry.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 4));
    material.uniforms.uAcross.value.set(...rift.across);
    // The light on the land follows a straight line through what can be seen of the rift.
    const [a, b] = [stations[first].middle, stations[last].middle];
    LIFE.rift.value.set(...a, ...b);
  }

  // `atOnce` is for when the app opens.
  function set(comes, atOnce = false) {
    wanted = comes;
    if (atOnce) shown = wanted ? 1 : 0;
  }

  function tick(seconds) {
    const towards = (value, end) => value + Math.sign(end - value) * Math.min(Math.abs(end - value), seconds / AURORA.comes);
    shown = towards(shown, wanted ? 1 : 0);
    if (health !== null) health = towards(health, goal);
    const dark = Math.min(1, Math.max(0, (LIFE.night.value - 0.55) / 0.35)) * Math.max(0, 1 - LIFE.gloom.value * 6);
    const before = LIFE.aurora.value;
    LIFE.aurora.value = shown * (health ?? 0) * dark;
    if (before !== LIFE.aurora.value) onChange();
    curtains.visible = LIFE.aurora.value > 0.003 && Boolean(curtains.geometry.attributes.position);
  }

  return { fitTo, set, tick };
}
