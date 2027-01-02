// Draws the weather: rain, snow, clouds and lightning, and how the land gets
// wet or white. Which weather it is comes from forecast.js.
import * as THREE from 'three';
import { CLOUD_SHADOWS, COLOURS, SEASONS, WEATHER } from './settings.js';
import { goodStart, thresholdOf } from './cloudshadows.js';
import { LIFE } from './materials.js';
import { glowShape } from './models.js';
import { sharesOf } from './seasons.js';

// The way the wind blows, as x and z. It turns slowly: see `set` and `tick`.
const WIND = LIFE.blow.value;
const NO_LAND = -99;
const HALF = Math.SQRT1_2;
// How high the sea goes in this wind: 0 on an ordinary day, 1 in the heaviest storm.
const heaveIn = ({ wind }) => Math.min(1, Math.max(0, (wind - 1) / 1.6));

// How strong each part should be for a kind of weather. `storm` is how hard the wind
// drives whatever falls: 0 is straight down, 1 is a roaring storm or a blizzard.
function partsOf({ kind, strength: s }) {
  const none = { rain: 0, flakes: 0, cover: 0, wet: 0, gloom: 0, wind: 1, storm: 0, thunder: 0, sun: kind === 'clear' ? 1 : 0 };
  return { ...none, ...{
    rain: { rain: 0.12 + 0.88 * s, wet: 0.45 + 0.55 * s, gloom: 0.3 + 0.45 * s, wind: 1 + 0.6 * s, storm: 0.38 * s },
    snow: { flakes: 0.12 + 0.88 * s, cover: 0.45 + 0.55 * s, gloom: 0.08 + 0.37 * s, wind: 1 + 1.8 * s * s, storm: s ** 1.5 },
    thunder: { rain: 0.6 + 0.4 * s, wet: 1, gloom: 0.8 + 0.2 * s, wind: 1.8 + 0.8 * s, storm: 0.4 + 0.6 * s, thunder: 0.3 + 0.7 * s },
  }[kind] };
}

// Everything that falls. Each drop has its own random numbers (`luck`) and finds
// its place by itself on the graphics chip, always near the middle of the view.
// No two drops share a path: each has its own speed, slant and size, gets new random
// numbers (`own`) every time it falls, and meets gusts that differ from place to place.
const FALLING = `
  uniform float uTime, uSize, uPixel;
  uniform float uFall;  // how many times a drop has fallen by now
  uniform float uTop;   // the height it falls from
  uniform float uSpeed; // tiles a second, straight down
  uniform float uStorm;
  uniform vec2 uBlow; // the way the wind blows
  uniform vec2 uMiddle, uWind; // the wind is in tiles sideways for each tile down
  uniform highp sampler2D uLand; // the height of every tile
  attribute vec4 luck;
  varying vec2 vAt;
  varying float vStrength;
  const vec3 TOWARDS_US = vec3(0.6124, 0.5, 0.6124);
  vec4 own;
  float pace; // how fast this drop falls, compared with the others

  vec4 chances(vec4 p) {
    p = fract(p * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    p += dot(p, p.wzxy + 33.33);
    return fract((p.xxyz + p.yzzw) * p.zywx);
  }
  // Where this drop lands (x, height, z), and in w how far it is: 0 to 1.
  vec4 landing(float uneven) {
    pace = 1.0 + uneven * (luck.w - 0.5);
    float turn = uFall * pace + luck.z;
    own = chances(luck * 917.0 + mod(floor(turn), 512.0) * vec4(1.7, 3.1, 5.3, 7.9));
    vec2 spot = own.xy * uSize;
    spot = uMiddle + mod(spot - uMiddle + uSize * 0.5, uSize) - uSize * 0.5;
    ivec2 size = textureSize(uLand, 0);
    ivec2 tile = ivec2(round(spot)) + size / 2;
    bool inside = all(greaterThanEqual(tile, ivec2(0))) && all(lessThan(tile, size));
    return vec4(spot.x, inside ? texelFetch(uLand, tile, 0).r : ${NO_LAND.toFixed(1)}, spot.y, fract(turn));
  }
  // The wind as this drop feels it: a little stronger or weaker than its
  // neighbours do, a little to one side, and changing as gusts pass by.
  vec2 windAt(vec2 spot, float uneven) {
    float gust = sin(dot(spot, uBlow) * 0.45 - uTime * 1.7 + 1.5 * sin(dot(spot, vec2(-uBlow.y, uBlow.x)) * 0.4 + uTime * 0.3));
    float strong = 1.0 + uneven * (own.z - 0.5) + 0.22 * uStorm * gust;
    float aside = uneven * 0.5 * (own.w - 0.5);
    return uWind * strong + vec2(-uWind.y, uWind.x) * aside;
  }
  // In a storm, rain and snow come in sheets that sweep over the land.
  float sheets(vec3 at) {
    float band = sin(dot(at.xz, uBlow) * 0.6 - uTime * 3.6 + 1.2 * sin(dot(at.xz, vec2(-uBlow.y, uBlow.x)) * 0.35));
    return mix(1.0, 0.3 + 0.7 * smoothstep(-0.7, 0.5, band), uStorm);
  }
  void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
`;

const RAIN = `${FALLING}
  void main() {
    vec4 end = landing(0.5);
    vAt = position.xy + 0.5;
    if (end.y < -50.0) { hide(); return; }
    vec2 wind = windAt(end.xz, 0.45);
    vec3 down = normalize(vec3(wind.x, -1.0, wind.y));
    vec3 at = end.xyz + vec3(-wind.x, 1.0, -wind.y) * uTop * (1.0 - end.w);
    vStrength = (0.5 + 0.25 * uStorm) * (0.5 + 0.5 * luck.w) * smoothstep(0.0, 0.25, end.w) * sheets(at);
    at += normalize(cross(down, TOWARDS_US)) * position.x * uPixel * 1.35;
    at -= down * vAt.y * max(0.2, uPixel * 11.0) * (0.55 + 0.9 * luck.w) * (1.0 + 0.6 * uStorm);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;

// Snow, and the veils of blown snow. Flakes flutter in still air and are whirled
// around in a storm, each in circles of its own.
const flying = ({ size, stretch, strength }) => `${FALLING}
  vec3 path(vec4 end, vec2 wind, float later) {
    float above = uTop * (1.0 - end.w) - uSpeed * pace * later;
    float time = uTime + later;
    float near = min(1.0, above * 0.8 + 0.1); // calmer close to the ground
    float wide = (0.1 + 0.16 * own.z + uStorm * (0.1 + 0.4 * own.w)) * near;
    float quick = 0.8 + 1.4 * own.w + uStorm * 1.6 * luck.w;
    float phase = own.z * 40.0;
    vec3 whirl = vec3(sin(time * quick + phase), 0.55 * uStorm * sin(time * quick * 1.37 + phase * 1.9), cos(time * quick * 0.83 + phase * 1.3));
    whirl.xz += 0.4 * vec2(sin(time * quick * 2.3 + phase * 0.7), cos(time * quick * 1.9 + phase * 2.1));
    return end.xyz + vec3(-wind.x, 1.0, -wind.y) * above + whirl * wide;
  }
  void main() {
    vec4 end = landing(0.8);
    vAt = position.xy + 0.5;
    if (end.y < -50.0) { hide(); return; }
    vec2 wind = windAt(end.xz, 0.75);
    vec3 at = path(end, wind, 0.0);
    vec3 way = normalize(path(end, wind, 0.03) - at + vec3(0.0, -0.0001, 0.0));
    vStrength = ${strength} * smoothstep(0.0, 0.2, end.w) * sheets(at);
    vec3 side = normalize(cross(way, TOWARDS_US));
    vec3 along = cross(TOWARDS_US, side);
    at += (side * position.x + along * position.y * ${stretch}) * ${size};
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const FLAKES = flying({
  size: '(max(0.03, uPixel * 2.7) * (0.6 + 0.8 * luck.w * luck.w))',
  stretch: '(1.0 + 0.8 * uStorm * own.w)',
  strength: '(0.55 + 0.4 * own.z)',
});
const VEILS = flying({
  size: '((0.7 + 0.8 * luck.w) * max(1.0, uPixel * 45.0))',
  stretch: '3.5',
  strength: '(0.24 * uStorm * smoothstep(1.0, 0.8, end.w))',
});
// Leaves in autumn and petals in spring, turning over as they fall.
const LEAVES = flying({
  size: '(max(0.05, uPixel * 3.0) * (0.7 + 0.6 * luck.w))',
  stretch: '(0.25 + 1.1 * abs(sin(uTime * (1.5 + 2.0 * own.w) + own.z * 40.0)))',
  strength: '0.95',
});
// Small rings where drops hit the ground.
const SPLASH = `${FALLING}
  void main() {
    vec4 end = landing(0.6);
    vAt = position.xy + 0.5;
    vStrength = 0.38 * (1.0 - end.w);
    if (end.y < -50.0) { hide(); return; }
    float size = 0.03 + (0.08 + 0.08 * luck.w) * end.w;
    vec3 at = end.xyz + vec3(position.x * size, 0.05, position.y * size);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const paint = (shape) => `
  uniform vec3 uColour;
  varying vec2 vAt;
  varying float vStrength;
  void main() {
    float away = distance(vAt, vec2(0.5)) * 2.0;
    float alpha = vStrength * ${shape};
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColour, alpha);
    #include <colorspace_fragment>
  }`;

function falling(most, vertexShader, shape, shared) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  const luck = Float32Array.from({ length: most * 4 }, Math.random);
  geometry.setAttribute('luck', new THREE.InstancedBufferAttribute(luck, 4));
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: paint(shape), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      ...shared, uSize: { value: 16 }, uFall: { value: 0 }, uTop: { value: 8 }, uSpeed: { value: 1 },
      uMiddle: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2() }, uColour: { value: new THREE.Color() },
    },
  });
  const { uSize, uFall, uTop, uSpeed, uMiddle, uWind } = material.uniforms;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {
    mesh,
    show(share, colour, brightness) {
      geometry.instanceCount = Math.round(most * share);
      mesh.visible = geometry.instanceCount > 0;
      material.uniforms.uColour.value.setHex(colour).multiplyScalar(brightness);
    },
    // `speed` is in tiles a second, `slant` in tiles sideways for each tile down.
    // The drops fill a square around the view. It reaches further towards the side
    // they blow to, and grows in steps, so that zooming does not make them slide.
    blow({ seconds, speed, top, slant, middle, size }) {
      uFall.value += (seconds * speed) / top;
      uTop.value = top;
      uSpeed.value = speed;
      uWind.value.copy(WIND).multiplyScalar(slant);
      uMiddle.value.copy(WIND).multiplyScalar(slant * top * 0.5).add(middle);
      uSize.value = 2 ** (Math.ceil(Math.log2(size + slant * top) * 2) / 2);
    },
  };
}

// Clouds float over the land when it is seen from afar, and clear away up close.
function createClouds(scene) {
  const balls = [[0, 0, 0, 1], [0.95, -0.12, 0.25, 0.78], [-1, -0.1, -0.1, 0.8], [0.4, 0.25, -0.55, 0.72], [-0.5, 0.1, 0.6, 0.7], [1.7, -0.25, 0, 0.5], [-1.75, -0.25, 0.2, 0.52]];
  const positions = [];
  for (const [x, y, z, size] of balls) {
    const ball = new THREE.IcosahedronGeometry(size, 1).scale(1, 0.55, 1).translate(x, y, z);
    positions.push(...ball.attributes.position.array);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.computeVertexNormals();
  // Drawn twice: first only the depth, so the insides never shine through.
  const inside = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ colorWrite: false, transparent: true }), WEATHER.cloudsMost);
  const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  const outside = new THREE.InstancedMesh(shape, material, WEATHER.cloudsMost);
  outside.instanceMatrix = inside.instanceMatrix;
  inside.renderOrder = 10;
  outside.renderOrder = 11;
  scene.add(inside, outside);
  for (const mesh of [inside, outside]) {
    mesh.frustumCulled = false;
    mesh.userData.weather = true;
  }
  const lucks = Array.from({ length: WEATHER.cloudsMost }, (_, i) => [(i * 0.618) % 1, Math.random(), Math.random()]);
  const helper = new THREE.Object3D();
  const [pale, dark] = [new THREE.Color(0xffffff), new THREE.Color(0xa9b2be)];

  return function show({ gloom, drift, radius, tilesSeen, flash }) {
    const far = THREE.MathUtils.smoothstep(tilesSeen / (radius * 2), 0.5, 0.95);
    const opacity = 0.72 * far * Math.min(1, gloom * 1.6);
    inside.visible = outside.visible = opacity > 0.01;
    if (!inside.visible) return;
    material.opacity = opacity;
    material.color.lerpColors(pale, dark, gloom * gloom);
    material.emissive.setRGB(0.5, 0.55, 0.7).multiplyScalar(flash);
    const count = Math.min(WEATHER.cloudsMost, Math.round(3 + radius * 0.45));
    inside.count = outside.count = count;
    for (let i = 0; i < count; i++) {
      const [a, b, c] = lucks[i];
      const along = ((a + drift * (0.7 + 0.6 * c)) % 1) * 2 - 1; // from one side to the other
      const across = ((i + b) / count) * 2 - 1;
      const edge = Math.max(0, 1 - Math.hypot(along, across * 0.8) ** 4); // grows and fades at the edges
      helper.position.set((along * WIND.x - across * WIND.y) * radius, WEATHER.cloudHeight + c * 1.5, (along * WIND.y + across * WIND.x) * radius);
      helper.rotation.set(0, b * 6, 0);
      helper.scale.setScalar(Math.max(0.001, edge * (0.8 + c * 0.7) * Math.min(2.1, radius / 11)));
      helper.updateMatrix();
      inside.setMatrixAt(i, helper.matrix);
    }
    inside.instanceMatrix.needsUpdate = true;
  };
}

// One jagged bolt with a few branches, as thin strips that face the view.
function boltShape([x, y, z], width) {
  const corners = [];
  const strip = (from, to, wide) => {
    const side = [HALF * wide, 0, -HALF * wide];
    const [a, b] = [from.map((v, i) => v - side[i]), from.map((v, i) => v + side[i])];
    const [c, d] = [to.map((v, i) => v + side[i] * 0.8), to.map((v, i) => v - side[i] * 0.8)];
    corners.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const jump = (size) => (Math.random() - 0.5) * size;
  const steps = 11;
  let from = [x + jump(3), y + WEATHER.cloudHeight, z + jump(3)];
  const begin = from;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const loose = i === steps ? 0 : 0.9;
    const to = [begin[0] + (x - begin[0]) * t + jump(loose), begin[1] + (y - begin[1]) * t, begin[2] + (z - begin[2]) * t + jump(loose)];
    strip(from, to, width * (1.3 - 0.5 * t));
    if (i > 2 && i < steps - 1 && Math.random() < 0.4) {
      let twig = to;
      const [bx, bz] = [jump(1.6), jump(1.6)];
      for (let n = 0; n < 3; n++) {
        const next = [twig[0] + bx * 0.5 + jump(0.4), twig[1] - 0.55, twig[2] + bz * 0.5 + jump(0.4)];
        strip(twig, next, width * (0.5 - n * 0.13));
        twig = next;
      }
    }
    from = to;
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  return shape;
}

// `setMood` darkens the light, `calm` leaves out everything that moves or flashes.
export function createWeather({ scene, camera, controls, setMood }, { calm, onThunder }) {
  const land = { value: null };
  const shared = { uTime: LIFE.time, uPixel: { value: 0.02 }, uStorm: { value: 0 }, uLand: land, uBlow: LIFE.blow };
  const middle = new THREE.Vector2();
  const rain = falling(WEATHER.dropsMost, RAIN, '(1.0 - 0.85 * vAt.y)', shared);
  const splashes = falling(WEATHER.splashesMost, SPLASH, 'smoothstep(0.55, 0.8, away) * smoothstep(1.0, 0.85, away)', shared);
  const flakes = falling(WEATHER.flakesMost, FLAKES, 'smoothstep(1.0, 0.6, away)', shared);
  const veils = falling(WEATHER.veilsMost, VEILS, '(1.0 - min(1.0, away)) * (1.0 - min(1.0, away))', shared);
  const leaves = COLOURS.leaf.map(() => falling(WEATHER.leavesMost, LEAVES, 'smoothstep(1.0, 0.8, away)', shared));
  const showClouds = createClouds(scene);
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color: 0xe6edff, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  bolt.frustumCulled = false;
  bolt.renderOrder = 12;
  const strike = new THREE.Mesh(glowShape.clone(), new THREE.MeshBasicMaterial({
    vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  const light = strike.geometry.attributes.color;
  for (let i = 0; i < light.count; i++) light.setXYZ(i, light.getX(i) * 0.7, light.getX(i) * 0.8, light.getX(i));
  bolt.visible = strike.visible = false;
  scene.add(rain.mesh, splashes.mesh, flakes.mesh, veils.mesh, ...leaves.map(({ mesh }) => mesh), bolt, strike);
  // A photo of the whole land is framed without these.
  for (const { mesh } of [rain, splashes, flakes, veils, ...leaves]) mesh.userData.weather = true;

  let places = [];   // [x, height, z] of every tile
  let ground = [];   // [x, z] of every tile that is not sea
  let radius = 6;
  let shares = [0, 1, 0, 0]; // of the four seasons
  let lively = 1;
  let goal = partsOf({ kind: 'clear', strength: 0 });
  const now = { ...goal };
  let drift = Math.random();
  let [shadows, shadowsTo, shown] = [null, null, 1]; // of clouds: now, and soon, and how clearly they show
  let placed = false; // whether those of today have found a place to begin; another one each time the app opens
  let clock = 0;
  let hurried = 0; // how far storms have pushed the waves on
  let nextBolt = 2;
  let sinceBolt = Infinity;
  let mood = '';
  let [way, wayTo] = [0, 0]; // where the wind blows to on the screen, in degrees: now, and soon

  // Tells the rain where there is land to fall on.
  function fitTo(landscape) {
    radius = landscape.radius;
    places = [...landscape.tiles.values()].map(({ x, z, kind }) => [x, landscape.rift.inside(x, z) > 0.3 ? -1.4 : ['water', 'river', 'sea'].includes(kind)
      ? landscape.waterLevel : landscape.cornersOf(x, z).reduce((sum, corner) => sum + corner[1], 0) / 4, z]);
    ground = [...landscape.tiles.values()].filter(({ kind }) => kind !== 'sea').map(({ x, z }) => [x, z]);
    const reach = Math.ceil(radius) + 1;
    const size = reach * 2 + 1;
    const heights = new Float32Array(size * size).fill(NO_LAND);
    for (const [x, y, z] of places) heights[(z + reach) * size + x + reach] = y;
    land.value?.dispose();
    land.value = new THREE.DataTexture(heights, size, size, THREE.RedFormat, THREE.FloatType);
    land.value.needsUpdate = true;
  }

  // 0 is to the right on the screen, 90 towards us and 180 to the left. We look at the land from a corner.
  function turnTo(degrees) {
    way = degrees;
    const angle = THREE.MathUtils.degToRad(degrees - 45);
    WIND.set(Math.cos(angle), Math.sin(angle));
  }

  // Changes the weather: slowly, or at once when the app opens.
  function set(weather, season, blows, newShadows, atOnce = false) {
    goal = partsOf(weather);
    shadowsTo = newShadows;
    if (atOnce || !shadows) shadows = newShadows;
    wayTo = blows;
    if (atOnce) turnTo(blows);
    shares = sharesOf(season.year);
    lively = season.lively;
    if (atOnce) Object.assign(now, goal);
    if (atOnce && !calm) LIFE.heave.value = heaveIn(goal);
  }

  function throwBolt(tilesSeen) {
    const { x, z } = controls.target;
    const close = places.filter((p) => Math.hypot(p[0] - x, p[2] - z) < tilesSeen * 0.45);
    const list = close.length ? close : places;
    const place = list[Math.floor(Math.random() * list.length)];
    bolt.geometry.dispose();
    bolt.geometry = boltShape(place, Math.max(0.03, tilesSeen * 0.0028));
    strike.position.set(place[0], place[1] + 0.12, place[2]);
    strike.scale.set(2.6, 1, 2.6);
    sinceBolt = 0;
    onThunder();
  }

  function tick(seconds) {
    for (const part of Object.keys(now)) {
      const [slower, faster] = WEATHER.changeSeconds[part] ?? WEATHER.changeSeconds.other;
      const time = goal[part] > now[part] ? slower : faster;
      const difference = goal[part] - now[part];
      now[part] += Math.sign(difference) * Math.min(Math.abs(difference), seconds / time);
    }
    const width = (camera.right - camera.left) / camera.zoom;
    const height = (camera.top - camera.bottom) / camera.zoom;
    const tilesSeen = Math.min(width, height);

    // Lightning: one bright moment and a softer second one, never a flicker.
    sinceBolt += seconds;
    nextBolt -= seconds * now.thunder;
    if (!calm && now.thunder > 0.1 && nextBolt < 0 && places.length) {
      throwBolt(tilesSeen);
      nextBolt = WEATHER.boltGap[0] + Math.random() * (WEATHER.boltGap[1] - WEATHER.boltGap[0]);
    }
    const flash = Math.exp(-sinceBolt * 5) + (sinceBolt > 0.4 ? 0.45 * Math.exp(-(sinceBolt - 0.4) * 5) : 0);
    bolt.visible = strike.visible = sinceBolt < 0.6;
    bolt.material.opacity = Math.max(0, 1 - sinceBolt / 0.6);
    strike.material.opacity = bolt.material.opacity;

    LIFE.snow.value = Math.max(now.cover, shares[3] * SEASONS.snowLies);
    LIFE.wet.value = now.wet;
    LIFE.rain.value = calm ? 0 : now.rain;
    LIFE.gloom.value = now.gloom;
    // The wind turns gently, and always by way of the side towards us.
    if (Math.abs(wayTo - way) > 0.01) {
      const turn = (wayTo - way) * (1 - Math.exp(-seconds / 5));
      turnTo(way + Math.sign(turn) * Math.min(Math.abs(turn), seconds * WEATHER.windTurns));
    }
    // Gusts: the wind swells and drops, more so in a storm.
    clock += seconds;
    const { storm } = now;
    const gust = 1 + storm * (0.2 * Math.sin(clock * 0.9) + 0.1 * Math.sin(clock * 2.1 + 1));
    LIFE.wind.value = calm ? 1 : now.wind * gust * (1 + (shadows.breeze - 1) * now.sun);
    if (!calm) {
      // The sea needs time to rise, and longer to rest again. It never follows single gusts.
      const high = heaveIn(now);
      LIFE.heave.value += (high - LIFE.heave.value) * (1 - Math.exp(-seconds / (high > LIFE.heave.value ? 3 : 7)));
      hurried = (hurried + seconds * 0.55 * LIFE.heave.value) % 3600;
      LIFE.roll.value = LIFE.time.value + hurried;
      drift += seconds * 0.006 * now.wind; // never back to 0: each cloud has a speed of its own, and would jump
      LIFE.drift.value.addScaledVector(WIND, seconds * shadows.speed * now.wind);
    }
    // Under a grey sky, and at night, no cloud has a shadow of its own. Those of another day only come once the
    // old ones are gone: if they changed their size in sight, they would sweep over the land.
    const isSame = shadows.size === shadowsTo.size;
    shown = Math.min(1, Math.max(0, shown + (isSame ? 1 : -1) * seconds / CLOUD_SHADOWS.changeSeconds));
    if (shown === 0) [shadows, placed] = [shadowsTo, false];
    if (!placed && ground.length) {
      LIFE.drift.value.copy(goodStart(ground, shadows));
      placed = true;
    }
    const byDay = 1 - THREE.MathUtils.smoothstep(LIFE.night.value, 0.35, 0.9);
    LIFE.shade.value.set(shadows.dark * now.sun * shown * byDay, 1 / shadows.size, thresholdOf(shadows.cover));
    const flashing = flash > 0.01 ? flash : 0;
    const newMood = `${now.gloom.toFixed(3)} ${flashing.toFixed(3)}`;
    if (newMood !== mood) setMood(now.gloom, flashing);
    mood = newMood;

    const size = Math.min(radius * 2 + 2, Math.SQRT2 * (width / 2 + height) + 3);
    shared.uPixel.value = height / window.innerHeight;
    shared.uStorm.value = storm;
    middle.set(controls.target.x, controls.target.z);
    const top = WEATHER.cloudHeight;
    const { rainSpeed, rainSlant, snowSpeed, snowSlant } = WEATHER;
    const from = ([calmest, wildest]) => calmest + (wildest - calmest) * storm;
    rain.blow({ seconds, speed: from(rainSpeed), top: top - 2 * storm, slant: from(rainSlant), middle, size });
    splashes.blow({ seconds, speed: 2, top: 1, slant: 0, middle, size });
    const snowing = { seconds, speed: from(snowSpeed), top: top - 3.5 * storm, slant: from(snowSlant), middle, size };
    flakes.blow(snowing);
    veils.blow(snowing);
    const brightness = 1 - 0.45 * LIFE.night.value;
    rain.show(calm ? 0 : now.rain, 0xc4daf0, brightness);
    splashes.show(calm ? 0 : now.rain, 0xdcecf8, brightness);
    flakes.show(calm ? 0 : now.flakes, 0xffffff, brightness);
    const [spring, , autumn] = shares;
    leaves.forEach((each, i) => {
      each.blow({ seconds, speed: 0.7 + 1.6 * storm, top: 3.5, slant: 0.5 + 1.9 * storm, middle, size });
      each.show(calm ? 0 : lively * (i < 2 ? autumn * (0.35 + 0.65 * storm) : spring * 0.5), COLOURS.leaf[i], brightness);
    });
    // Spray in a rainstorm is much thinner than the veils of a blizzard.
    veils.show(calm || storm < 0.15 ? 0 : Math.max(now.flakes, now.rain * 0.3), now.flakes > now.rain ? 0xf4f8ff : 0xa9bccd, brightness);
    showClouds({ gloom: now.gloom, drift, radius, tilesSeen, flash: flashing });
  }

  return { fitTo, set, tick };
}
