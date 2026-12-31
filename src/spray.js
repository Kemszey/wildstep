// Spray in a storm: waves that burst against rocks, cliffs and the heads of piers. Every burst is a little
// different, and every drop flies a path of its own. In quiet weather nothing is drawn at all.
import * as THREE from 'three';
import { SPRAY } from './settings.js';
import { LIFE } from './materials.js';

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uRoll: LIFE.roll, uHeave: LIFE.heave, uBlow: LIFE.blow, uNight: LIFE.night, uPixel: { value: 0.02 } },
  vertexShader: `
    uniform float uRoll, uHeave, uPixel;
    uniform vec2 uBlow;
    attribute vec4 spot; // where the wave hits: x, z, the way out to sea, and how high it bursts
    attribute vec4 luck;
    varying vec2 vAt;
    varying float vStrength;
    const vec3 ACROSS = vec3(0.7071, 0.0, -0.7071), UP = vec3(-0.3536, 0.866, -0.3536);
    float chance(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
    void main() {
      vAt = position.xy * 2.0;
      float own = chance(spot.xy), pace = 0.13 + 0.08 * own;
      float turn = uRoll * pace + own * 9.0;
      float burst = chance(vec2(floor(turn), own * 50.0)); // how hard this wave hits
      float age = fract(turn) / pace - 0.35 * luck.y; // in seconds; not every drop leaves at once
      float mist = step(0.72, luck.w);
      float lasts = 1.5 + 0.9 * luck.z;
      float strong = uHeave * smoothstep(0.1, 0.65, burst);
      if (age < 0.0 || age > lasts || strong < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 out_ = vec2(cos(spot.z), sin(spot.z)), along = vec2(-out_.y, out_.x);
      float rise = spot.w * strong * (1.1 + 2.2 * luck.x) * (1.0 - 0.35 * mist);
      vec2 flies = along * (luck.y - 0.5) * (0.5 + 0.7 * spot.w) + out_ * (0.5 * luck.z - 0.12);
      vec3 at = vec3(spot.x, ${SPRAY.level.toFixed(2)}, spot.y);
      at.xz += along * (luck.z - 0.5) * 0.35 * spot.w + flies * age + uBlow * 0.16 * uHeave * age * age; // the wind takes it along
      at.y += max(0.0, rise * age - mix(1.15, 0.6, mist) * age * age);
      float left = 1.0 - pow(age / lasts, 1.6);
      vStrength = left * smoothstep(0.0, 0.1, age) * strong * mix(1.0, 0.42, mist);
      float size = mix(max(0.065, uPixel * 3.2) * (0.6 + 0.9 * luck.y), (0.26 + 0.42 * age) * (0.7 + 0.6 * luck.y), mist);
      at += (ACROSS * position.x + UP * position.y) * size;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    }`,
  fragmentShader: `
    uniform float uNight;
    varying vec2 vAt;
    varying float vStrength;
    void main() {
      float alpha = vStrength * smoothstep(1.0, 0.25, length(vAt));
      if (alpha < 0.015) discard;
      gl_FragColor = vec4(vec3(0.82, 0.9, 0.93) * (1.0 - 0.6 * uNight), alpha);
      #include <colorspace_fragment>
    }`,
});

// Where the waves hit, as [x, z, the way out, how high]: never two close together.
export function findBreaks({ sea, coast, crags, props }) {
  if (!sea.exists) return [];
  const breaks = [];
  const add = (x, z, [ox, oz], high, apart) => {
    if (breaks.length < SPRAY.places && breaks.every(([bx, bz]) => Math.hypot(bx - x, bz - z) > apart)) breaks.push([x, z, Math.atan2(oz, ox), high]);
  };
  for (const { model, x, z, scale, turn, wake } of props) {
    if (model.startsWith('pier-')) {
      const long = Number(model.split('-')[1]) / 2 + 0.25;
      const out = [Math.sin(turn), Math.cos(turn)];
      add(x + out[0] * long, z + out[1] * long, out, 0.7, 0.8);
    } else if (wake?.rock) {
      const [rx, rz] = wake.at ?? [x, z];
      add(rx + sea.out[0] * wake.size, rz + sea.out[1] * wake.size, sea.out, Math.min(1.4, 0.85 + scale * 0.45), 0.9);
    }
  }
  for (const n of [...crags.values()].flat()) {
    const { x, z, out } = coast.stations[n];
    if (sea.mainland(x, z) - sea.open(x, z) > 1) continue; // the water of a fjord is calm
    add(x + out[0] * 0.15, z + out[1] * 0.15, out, 1.6, 1.7);
  }
  return breaks;
}

export function createSpray(scene, { calm }) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  scene.add(mesh);
  let count = 0;

  function fitTo(landscape) {
    const breaks = findBreaks(landscape);
    count = breaks.length * SPRAY.drops;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.InstancedBufferGeometry();
    mesh.geometry.index = plane.index;
    mesh.geometry.setAttribute('position', plane.attributes.position);
    const spots = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) spots.set(breaks[Math.floor(i / SPRAY.drops)], i * 4);
    mesh.geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    mesh.geometry.setAttribute('luck', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
    mesh.geometry.instanceCount = count;
  }
  function tick(camera) {
    mesh.visible = !calm && count > 0 && LIFE.heave.value > 0.15;
    material.uniforms.uPixel.value = (camera.top - camera.bottom) / camera.zoom / window.innerHeight;
  }
  return { fitTo, tick };
}
