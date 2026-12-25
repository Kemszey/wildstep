// Fireflies on summer nights: tiny lights that wander and blink over meadows, along
// the edge of the woods and by the water. They stay away from streets, rain and neglect.
import * as THREE from 'three';
import { FIREFLIES, SEASONS } from './settings.js';
import { LIFE } from './materials.js';
import { randomAt, SIDES } from './world.js';

const number = (value) => value.toFixed(3);

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: LIFE.time, uNight: LIFE.night, uYear: LIFE.year, uRain: LIFE.rain, uWind: LIFE.wind,
    uScale: { value: 1 }, // screen pixels in the width of one tile
    uSharp: { value: 1 }, // screen pixels in one ordinary pixel
  },
  vertexShader: `
    attribute vec4 luck;
    uniform float uTime, uNight, uYear, uRain, uWind, uScale, uSharp;
    varying float vLight;
    void main() {
      // Each one comes with the summer on a night of its own, and leaves the same way.
      float year = mod(uYear - luck.x * ${number(SEASONS.arrival)}, 4.0);
      float summer = smoothstep(1.0, 1.1, year) * (1.0 - smoothstep(2.0, 2.1, year));
      float out_ = summer * smoothstep(0.55, 0.9, uNight) * (1.0 - smoothstep(0.0, 0.25, uRain)) * (1.0 - smoothstep(1.4, 2.2, uWind));
      // A slow swell of light, then a longer dark pause.
      float beat = fract(uTime / (3.5 + 4.0 * luck.y) + luck.z);
      vLight = out_ * smoothstep(0.0, 0.12, beat) * (1.0 - smoothstep(0.25, 0.6, beat));
      float own = luck.w * 60.0;
      float pace = uTime * (0.25 + 0.3 * luck.y);
      vec3 at = position + vec3(
        0.24 * sin(pace + own) + 0.09 * sin(pace * 2.7 + own * 3.0),
        0.09 * sin(pace * 1.6 + own * 2.0),
        0.24 * cos(pace * 0.8 + own * 1.7) + 0.09 * sin(pace * 2.3 + own));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      if (vLight < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // off the screen
      gl_PointSize = clamp(${number(FIREFLIES.size)} * uScale, ${number(FIREFLIES.leastPixels)} * uSharp, ${number(FIREFLIES.mostPixels)} * uSharp);
    }`,
  // A small bright middle in a faint halo.
  fragmentShader: `
    varying float vLight;
    void main() {
      float away = length(gl_PointCoord - 0.5) * 2.0;
      float halo = max(0.0, 1.0 - away);
      vec3 colour = vec3(0.72, 0.95, 0.25) * halo * halo * 0.8 + vec3(1.0, 1.0, 0.65) * smoothstep(0.45, 0.2, away);
      gl_FragColor = vec4(colour * vLight, 1.0);
    }`,
});

// Where they live, as a list of { x, y, z, luck }. It follows from the land alone.
export function placeFireflies({ seed, tiles, tileAt, groundAt }) {
  const random = (x, z, salt) => randomAt(seed, x, z, salt);
  const list = [];
  for (const { x, z, kind, stage, paved, road, strange } of tiles.values()) {
    if (stage === 'weeds' || stage === 'ruins' || paved || road || !['grass', 'trees', 'oldwood', 'marsh', 'meadow'].includes(kind)) continue;
    const beside = SIDES.map(([dx, dz]) => tileAt(x + dx, z + dz)?.kind);
    if (beside.includes('settlement')) continue;
    const cosy = strange || kind === 'oldwood' || kind === 'marsh' || beside.includes('water') || beside.includes('river') || (kind === 'grass') === beside.includes('trees');
    const count = Math.floor((cosy ? FIREFLIES.cosyTile : FIREFLIES.openTile) + random(x, z, 310));
    for (let i = 0; i < count; i++) {
      const luck = [0, 1, 2, 3].map((n) => random(x, z, 311 + i * 8 + n));
      const [px, pz] = [x + (random(x, z, 315 + i * 8) - 0.5) * 0.8, z + (random(x, z, 316 + i * 8) - 0.5) * 0.8];
      list.push({ x: px, y: groundAt(px, pz) + 0.2 + random(x, z, 317 + i * 8) * 0.45, z: pz, luck });
    }
  }
  return list;
}

const size = new THREE.Vector2();
export function drawFireflies(landscape) {
  const list = placeFireflies(landscape);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(({ x, y, z }) => [x, y, z]), 3));
  geometry.setAttribute('luck', new THREE.Float32BufferAttribute(list.flatMap(({ luck }) => luck), 4));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer, scene, camera) => {
    renderer.getDrawingBufferSize(size);
    material.uniforms.uScale.value = (camera.projectionMatrix.elements[5] * size.y) / 2;
    material.uniforms.uSharp.value = renderer.getPixelRatio();
    material.uniformsNeedUpdate = true;
  };
  return points;
}
