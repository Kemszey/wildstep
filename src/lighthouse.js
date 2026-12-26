// The beam of the lighthouse: a soft wedge of light that goes slowly round after dark. Like a real one it
// shows in the air only, and leaves the ground dark. It goes out with neglect.
import * as THREE from 'three';
import { LIGHTHOUSE, STAGE_LOOK } from './settings.js';
import { LIFE } from './materials.js';
import { modelShape } from './models.js';

const [LONG, WIDE] = [14, 6]; // pieces
const smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: LIFE.time, uBeam: LIFE.beam, uRain: LIFE.rain, uLamp: { value: new THREE.Vector2(2, 0) } }, // how high the lamp is, and the ground below it
  vertexShader: `
    uniform vec4 uBeam;
    uniform vec2 uLamp;
    varying vec2 vAt;
    void main() {
      vAt = position.xy; // how far along, and from side to side; the second sheet stands upright, so that the beam looks round
      float along = position.x * ${LIGHTHOUSE.long.toFixed(1)};
      float side = position.y * (0.07 + along * 0.075);
      vec2 way = vec2(cos(uBeam.z), sin(uBeam.z));
      vec2 at = uBeam.xy + way * along + vec2(-way.y, way.x) * side * (1.0 - position.z);
      float high = mix(uLamp.x, uLamp.y + 0.7, position.x) + side * position.z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x, high, at.y, 1.0);
    }`,
  fragmentShader: `
    uniform vec4 uBeam;
    uniform float uRain;
    varying vec2 vAt;
    void main() {
      float side = 1.0 - vAt.y * vAt.y;
      float light = side * side * pow(1.0 - vAt.x, 1.6) * (1.0 + 0.6 * uRain); // rain catches the light
      gl_FragColor = vec4(vec3(1.0, 0.88, 0.62) * light * uBeam.w * 0.7 * ${LIGHTHOUSE.bright.toFixed(2)}, 1.0);
    }`,
});

export function createBeam(scene) {
  const beam = new THREE.Group();
  for (const upright of [0, 1]) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, LONG, WIDE).translate(0.5, 0, upright), material);
    sheet.frustumCulled = false;
    sheet.renderOrder = 7;
    beam.add(sheet);
  }
  beam.visible = false;
  scene.add(beam);
  let [health, goal, there] = [null, 0, false];
  let relit = Infinity; // seconds since the lamp was lit again

  function fitTo({ props }) {
    const tower = props.find(({ model }) => model.startsWith('lighthouse-'));
    const was = goal;
    goal = tower ? STAGE_LOOK[tower.stage].light : 0;
    // In ruins the lamp has fallen. Its light still fades from where it was.
    const light = tower && modelShape(tower.model).userData.light;
    if (light) {
      LIFE.beam.value.x = tower.x;
      LIFE.beam.value.y = tower.z;
      material.uniforms.uLamp.value.set(tower.y + light * tower.scale, -0.13);
    }
    if (health !== null && was < 0.05 && goal > 0.05) relit = -LIGHTHOUSE.wait; // the circle of recovery has to get there first
    there = Boolean(light) || (there && Boolean(tower));
    health ??= goal;
  }

  function tick(seconds) {
    if (health === null) return;
    relit += seconds;
    if (relit > 0 || goal < health) health += Math.sign(goal - health) * Math.min(Math.abs(goal - health), seconds / 4);
    // The lamp comes back after a long dark time: it glows, sinks, and then shines out brightly, also by day.
    const t = relit;
    const shines = t > 0 && t < LIGHTHOUSE.relit ? 0.4 * Math.exp(-(((t - 0.9) / 0.4) ** 2)) + smooth(1.8, 3.4, t) * smooth(LIGHTHOUSE.relit, LIGHTHOUSE.relit - 5, t) : 0;
    const dark = Math.min(1, Math.max(0, (LIFE.night.value - 0.3) / 0.4));
    LIFE.beam.value.z = LIFE.time.value * Math.PI * 2 / LIGHTHOUSE.turn;
    LIFE.beam.value.w = there ? Math.max(health * dark, shines * (2.6 - 1.4 * dark)) : 0;
    beam.visible = LIFE.beam.value.w > 0.003;
  }
  return { fitTo, tick };
}
