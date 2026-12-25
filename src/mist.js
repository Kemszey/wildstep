// Mist that rests in the rift and drifts along it: a haze that lies over the rock itself and
// thickens with depth, and thin level sheets in front of it, with shapes from chance.
import * as THREE from 'three';
import { LAND, STAGE_LOOK } from './settings.js';
import { deepAt, wallAt } from './cliffs.js';
import { LIFE } from './materials.js';

// How far down each sheet lies, as a share of the depth at that place, and how thick it is. None lies near the
// top: the mist rests in the rift, and its upper ledges stay clear.
const SHEETS = [[0.26, 0.1], [0.36, 0.18], [0.46, 0.28], [0.56, 0.4], [0.68, 0.55], [0.8, 0.75]];
// The haze: at which shares of the depth it begins and is thickest, and how thick that is.
const HAZE = { from: 0.24, to: 0.72, thick: 0.86 };
const HAZE_LANE = 20;
const FORWARD = [0.024, 0.02, 0.024]; // just in front of the rock, towards us

export const CHANCE = `
  float luckAt(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float cloudAt(vec2 p) {
    vec2 cell = floor(p), part = fract(p);
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(luckAt(cell), luckAt(cell + vec2(1.0, 0.0)), part.x), mix(luckAt(cell + vec2(0.0, 1.0)), luckAt(cell + vec2(1.0, 1.0)), part.x), part.y);
  }`;

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uTime: LIFE.time, uNight: LIFE.night, uAurora: LIFE.aurora },
  vertexShader: `
    attribute vec4 lane; // along and across the rift, how thick, and which sheet
    attribute float drab; // how neglected the land is here
    varying vec4 vLane;
    varying float vDrab;
    void main() {
      vDrab = drab;
      vLane = lane;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime, uNight, uAurora;
    varying vec4 vLane;
    varying float vDrab;
    ${CHANCE}
    void main() {
      vec2 p = vLane.xy + vec2(300.0 + vLane.w * 37.0 - uTime * (0.1 + 0.02 * vLane.w), 100.0 + vLane.w * 11.0);
      float n = 0.6 * cloudAt(p * vec2(0.5, 0.8)) + 0.28 * cloudAt(p * vec2(1.2, 1.7) + uTime * 0.05) + 0.12 * cloudAt(p * 3.1);
      // Thin where it touches the rock, so that no hard line shows.
      float alpha = vLane.z * smoothstep(0.15, 1.1, vLane.y) * smoothstep(0.56 - 0.42 * vLane.z, 0.84 - 0.34 * vLane.z, n);
      if (vLane.w > 15.0) {
        // Here y is how far down, and z the same as a share of the depth. Long banks drift by at two speeds.
        vec2 q = vec2(vLane.x * 0.38 + 300.0 - uTime * 0.05, vLane.y * 1.1 + 40.0);
        n = 0.55 * cloudAt(q + 0.4 * cloudAt(q * 2.0 + 7.0)) + 0.3 * cloudAt(q * vec2(2.2, 1.8) - vec2(uTime * 0.05, 0.0)) + 0.15 * cloudAt(q * 4.7);
        alpha = ${HAZE.thick.toFixed(2)} * smoothstep(${HAZE.from.toFixed(2)}, ${HAZE.to.toFixed(2)}, vLane.z + (n - 0.5) * 0.55 + (vLane.w - 20.0) * 0.12);
      }
      vec3 colour = mix(mix(vec3(0.6, 0.67, 0.71), vec3(0.3, 0.28, 0.23), vDrab), mix(vec3(0.075, 0.1, 0.16), vec3(0.05, 0.055, 0.07), vDrab), uNight) + uAurora * mix(vec3(0.03, 0.3, 0.15), vec3(0.16, 0.08, 0.32), n);
      // In a dead land only some dust is left of it.
      gl_FragColor = vec4(colour, alpha * (1.0 - 0.45 * vDrab));
      #include <colorspace_fragment>
    }`,
});

// `isShown` says whether a tile is there yet.
export function drawMist({ rift, wetAt, rimAt, cliffs, tileAt }, isShown) {
  const [positions, lanes, drabs] = [[], [], []];
  const { stations = [] } = rift;
  const drabAt = stations.map(({ rims }) => STAGE_LOOK[tileAt(...rims[-1].map(Math.round))?.stage]?.drab ?? 0);
  // While only a part of the rift has been reached it is shallow (see hiddenBy), with little mist.
  const depths = stations.map((station) => Math.max(0.01, deepAt({ ...station, most: Infinity }, -1)));
  const filled = stations.map((station, n) => Math.min(1, deepAt(station, -1) / depths[n]) ** 1.5);
  // Where water falls in, there is spray.
  const spray = stations.map(({ rims }) => (isShown(...rims[-1].map(Math.round)) && wetAt(...rims[-1]) > 0 ? 1 : 0));
  const thick = stations.map((_, n) => Math.max(0, ...spray.map((wet, i) => wet * (1 - Math.abs(i - n) / 5))));
  SHEETS.forEach(([share, strength], sheet) => {
    // The edges of a sheet lie where the rift is as deep as that.
    const edgesAt = (n) => {
      const station = stations[n];
      const [far, near] = [deepAt(station, -1), deepAt(station, 1)];
      const down = share * far;
      const reach = down <= near ? 1 : (far - down) / Math.max(0.01, far - near);
      if (far < 0.5) return null;
      const [a, b] = [station.rims[-1], station.rims[1]];
      return [a, a.map((value, i) => value + (b[i] - value) * reach), station.width * reach, down];
    };
    for (let n = 0; n < stations.length - 1; n++) {
      const [here, next] = [edgesAt(n), edgesAt(n + 1)];
      if (!here || !next || !isShown(...stations[n].middle.map(Math.round))) continue;
      const corner = ([x, z], m, across, down) => {
        positions.push(x, LAND.waterLevel + 0.1 - down, z);
        lanes.push(stations[m].s, across, (strength + thick[m] * (1 - strength) * 0.2) * filled[m], sheet);
        drabs.push(drabAt[m]);
      };
      const corners = [[here[0], n, 0, here[3]], [here[1], n, here[2], here[3]], [next[1], n + 1, next[2], next[3]], [next[0], n + 1, 0, next[3]]];
      for (const i of [0, 1, 2, 0, 2, 3]) corner(...corners[i]);
    }
  });
  // The haze follows the wall that we look at, ledge by ledge, and the floor below it.
  for (const [key, pieces] of cliffs) {
    if (!isShown(...key.split(',').map(Number))) continue;
    for (const [n, side] of pieces) {
      if (side > 0) continue;
      const [here, next] = [n, n + 1].map((m) => {
        const { y, carved } = rimAt(m, -1);
        const deep = depths[m];
        const line = [...wallAt(rift, m, -1, y + 0.03, carved).flat(), wallAt(rift, m, 1, rimAt(m, 1).y + 0.03).at(-1)[1]];
        // It is thin where the rift is still shallow.
        return line.map(([px, py, pz]) => {
          const down = Math.max(0, LAND.waterLevel + 0.1 - py);
          return [[px + FORWARD[0], py + FORWARD[1], pz + FORWARD[2]], [stations[m].s, down, (down / deep) * Math.min(1, deep / 2.2), HAZE_LANE + thick[m]], drabAt[m]];
        });
      });
      for (let k = 0; k < here.length - 1; k++) {
        for (const [place, lane, drab] of [here[k], next[k], next[k + 1], here[k], next[k + 1], here[k + 1]]) {
          positions.push(...place);
          lanes.push(...lane);
          drabs.push(drab);
        }
      }
    }
  }
  if (!positions.length) return new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 4));
  geometry.setAttribute('drab', new THREE.Float32BufferAttribute(drabs, 1));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  return mesh;
}
