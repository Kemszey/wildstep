// Camera, light, and moving around the map.
import * as THREE from 'three';
import { MapControls } from '../lib/MapControls.js';
import { AURORA, COLOURS, PACE, PHOTO, SEASONS, SHOW, VIEW } from './settings.js';
import { LIFE } from './materials.js';
import { daylight, sunAt } from './sun.js';
import { homeLife } from './habits.js';
import { sharesOf } from './seasons.js';

// Looking down from a corner: the classic isometric angle.
const CAMERA_OFFSET = new THREE.Vector3(1, Math.sqrt(2 / 3), 1).multiplyScalar(40);

const SKY_LIGHT = { day: new THREE.Color(0xdcecff), night: new THREE.Color(0x7d97d6) };
const GROUND_LIGHT = { day: new THREE.Color(0x8a7a5c), night: new THREE.Color(0x2e3450) };
const SUN_HIGH = new THREE.Color(0xfff0d2);
const SUN_LOW = new THREE.Color(0xffb270);
const MOON = new THREE.Color(0x9db8ff);
const CLOUDY = new THREE.Color(0x9fb0c4);
const FLASH = new THREE.Color(0xdfe8ff);

export const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // only redrawn when something changes

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOURS.frame);

  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  scene.add(sky, sun);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.copy(CAMERA_OFFSET);

  const controls = new MapControls(camera, canvas);
  controls.enableRotate = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomToCursor = true;
  controls.maxZoom = VIEW.maxZoom;
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
  // Only for fingers: a mouse holds on to the land by itself. We look down at a slant, so the
  // ground has to move further to go as far up or down the screen as it does sideways.
  controls.panSpeed = VIEW.fingerSpeed;
  const slant = CAMERA_OFFSET.y / CAMERA_OFFSET.length();
  const panUp = controls._panUp.bind(controls);
  controls._panUp = (distance, matrix) => panUp(distance / slant, matrix);

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const scale = VIEW.size / Math.min(width, height) / 2;
    camera.left = -width * scale;
    camera.right = width * scale;
    camera.top = height * scale;
    camera.bottom = -height * scale;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  window.addEventListener('resize', resize);
  resize();

  const redrawShadows = () => { renderer.shadowMap.needsUpdate = true; };

  // Fits the limits, the shadows and the recentre button to the size of the land.
  let homeZoom = 1;
  let wholeLand = 1;
  let landRadius = 6;
  function fitTo(radius) {
    landRadius = radius;
    wholeLand = Math.min(1, 6.5 / radius);
    homeZoom = Math.max(VIEW.furthestHome, wholeLand);
    controls.minZoom = wholeLand * VIEW.minZoom;
    controls.maxTargetRadius = radius + VIEW.panMargin;
    const edge = radius + 1;
    Object.assign(sun.shadow.camera, { left: -edge, right: edge, top: edge, bottom: -edge, near: 1, far: 140 });
    sun.shadow.camera.updateProjectionMatrix();
    // The shadows are drawn in squares, which get larger with the land. Without enough margin the
    // ground casts tiny shadows on itself: rows of fine lines. With too much, shadows come loose.
    const square = (2 * edge) / sun.shadow.mapSize.width;
    sun.shadow.normalBias = Math.max(0.03, square * 1.6);
    redrawShadows();
  }

  // Clouds dim the sun and grey the sky; lightning lights everything for a moment.
  const plain = { sky: new THREE.Color(), skyLight: 1, sunLight: 1, day: 1, windows: 0 };
  const mood = { gloom: 0, flash: 0 };
  function applyMood() {
    const { gloom, flash } = mood;
    sky.color.copy(plain.sky).lerp(CLOUDY, gloom * 0.5 * plain.day).lerp(FLASH, flash * 0.7);
    const hush = 1 - AURORA.hush * LIFE.aurora.value;
    sky.intensity = plain.skyLight * (1 - 0.14 * gloom) * hush + flash * 1.6;
    sun.intensity = plain.sunLight * (1 - 0.68 * gloom) * hush;
    // Dark weather makes people light their lamps, also by day.
    const dark = Math.max(1 - plain.day, gloom > 0.4 ? (gloom - 0.4) * 1.1 : 0);
    LIFE.night.value = dark;
    LIFE.glow.setScalar(dark * 0.6);
    LIFE.homeGlow.setScalar(dark * 0.6 * Math.min(1, plain.windows * 2));
  }
  function setMood(gloom, flash) {
    Object.assign(mood, { gloom, flash });
    applyMood();
  }

  // `year` is the season: see seasons.js. Day and night follow the real clock.
  function setTime(date, year) {
    const shares = sharesOf(year);
    LIFE.year.value = year % 4;
    const { height, turn } = sunAt(date);
    const day = daylight(height);
    plain.day = day;
    plain.sky.lerpColors(SKY_LIGHT.night, SKY_LIGHT.day, day);
    sky.groundColor.lerpColors(GROUND_LIGHT.night, GROUND_LIGHT.day, day);
    plain.skyLight = 1.55 + day * 0.25;

    // The one light is the sun by day and the moon by night. It is faint
    // when it changes over, so the jump is not seen.
    const strength = Math.abs(day - 0.5) * 2;
    if (day > 0.5) {
      // Kept above 38 degrees, so winter shadows do not cover everything.
      const up = Math.max(38, height) * (Math.PI / 180);
      sun.position.set(-Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)).multiplyScalar(70);
      sun.color.lerpColors(SUN_LOW, SUN_HIGH, THREE.MathUtils.smoothstep(height, 2, 20));
      const tint = [0, 1, 2].map((part) => shares.reduce((sum, share, i) => sum + share * SEASONS.light[i][part], 0));
      sun.color.multiply(new THREE.Color(...tint));
      plain.sunLight = 2.5 * strength;
    } else {
      sun.position.set(-26, 58, 30);
      sun.color.copy(MOON);
      plain.sunLight = 1.6 * strength;
    }
    const { windows, fires } = homeLife(date, shares[3] + 0.5 * (shares[0] + shares[2]));
    LIFE.windows.value = windows;
    LIFE.fires.value = fires;
    plain.windows = windows;
    applyMood();
    redrawShadows();
  }

  // The view can glide by itself; touching the map takes over at once.
  let glide = null;
  let touched = -Infinity; // when the map was last moved by hand
  const stopGlide = () => { glide = null; touched = performance.now(); };
  canvas.addEventListener('pointerdown', stopGlide);
  canvas.addEventListener('wheel', stopGlide, { passive: true });

  // After a swipe the map coasts a little. This stops it exactly where it is.
  function stopCoasting() {
    const target = controls.target.clone();
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    controls.target.copy(target);
    camera.position.copy(target).add(CAMERA_OFFSET);
  }

  function glideTo(x, z, zoom, seconds) {
    stopCoasting();
    glide = {
      start: performance.now(),
      duration: prefersCalm() ? 1 : seconds * 1000,
      from: controls.target.clone(),
      to: new THREE.Vector3(x, 0, z),
      fromZoom: camera.zoom,
      toZoom: zoom,
    };
  }

  const recentre = () => glideTo(0, 0, homeZoom, VIEW.glideSeconds);
  // Goes to new growth. When the whole land recovers too, it stays further out
  // and nearer the middle, so there is more to see.
  const lookAt = ({ x, z, recovering }) => (recovering
    ? glideTo(x * 0.4, z * 0.4, Math.min(1, homeZoom * 1.1), SHOW.glideSeconds)
    : glideTo(x, z, Math.max(SHOW.zoom, camera.zoom), SHOW.glideSeconds));
  // Keeps the whole land in view while it grows, unless the map is moved by hand.
  function showWhole() {
    if (performance.now() - touched < 4000) return;
    const inPlace = controls.target.length() < 0.01 && Math.abs(camera.zoom / wholeLand - 1) < 0.1;
    if (glide) glide.toZoom = wholeLand;
    else if (!inPlace) glideTo(0, 0, wholeLand, VIEW.glideSeconds);
    else {
      camera.zoom = wholeLand;
      camera.updateProjectionMatrix();
    }
  }
  function startAtHome() {
    camera.zoom = homeZoom;
    camera.updateProjectionMatrix();
  }

  function updateGlide(now) {
    if (!glide) return;
    const progress = THREE.MathUtils.clamp((now - glide.start) / glide.duration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    controls.target.lerpVectors(glide.from, glide.to, eased);
    camera.position.copy(controls.target).add(CAMERA_OFFSET);
    camera.zoom = THREE.MathUtils.lerp(glide.fromZoom, glide.toZoom, eased);
    camera.updateProjectionMatrix();
    if (progress === 1) glide = null;
  }

  const isNight = () => plain.day < 0.35;

  // Drawing the whole land is hard work, so it is only done often while that can be seen.
  let used = performance.now(); // when somebody last did something
  let busy = false; // whether the land itself is changing
  for (const name of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown']) {
    window.addEventListener(name, (event) => {
      if (name !== 'pointermove' || event.buttons) used = performance.now(); // not for a mouse passing by
    }, { passive: true, capture: true });
  }
  function paceAt(now) {
    const idle = (now - used) / 1000;
    if (busy || glide || idle < PACE.livelySeconds) return PACE.lively;
    return idle < PACE.restsAfter ? PACE.calm : PACE.resting;
  }

  // `tick` runs before every picture and says whether the land is changing, so that shadows need redrawing.
  function start(tick) {
    const calm = prefersCalm();
    let last = -Infinity;
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      // Screens keep a rhythm of their own, so a picture may come a little early.
      if (now - last < 1000 / paceAt(now) - 5) return;
      last = now;
      if (!calm) LIFE.time.value = (now / 1000) % 3600;
      busy = tick(now);
      if (busy) redrawShadows();
      updateGlide(now);
      controls.update();
      renderer.render(scene, camera);
    });
  }

  // Where there is something to see, as shares of the picture: everything that is not the dark frame.
  function edgesOfLand(size) {
    const paper = document.createElement('canvas');
    paper.width = paper.height = size;
    const pen = paper.getContext('2d', { willReadFrequently: true });
    pen.drawImage(canvas, 0, 0, size, size);
    const { data } = pen.getImageData(0, 0, size, size);
    const [columns, rows] = [new Uint16Array(size), new Uint16Array(size)];
    const frame = [16, 8, 0].map((shift) => (COLOURS.frame >> shift) & 255);
    for (let i = 0; i < size * size; i++) {
      if (frame.reduce((sum, part, n) => sum + Math.abs(data[i * 4 + n] - part), 0) < 24) continue;
      columns[i % size] += 1;
      rows[Math.floor(i / size)] += 1;
    }
    // One or two dots are only a leaf or a drop.
    const ends = (counts) => [counts.findIndex((n) => n > 2), counts.findLastIndex((n) => n > 2) + 1].map((at) => at / size);
    return { across: ends(columns), down: ends(rows) };
  }

  // Draws one large picture and puts everything back at once, so nothing of it is seen on the
  // screen. `refresh` fits rain and spray to the view. Gives the picture as a file.
  function takePicture(whole, refresh) {
    const { left, right, top, bottom, zoom } = camera;
    const [position, target] = [camera.position.clone(), controls.target.clone()];
    const ratio = renderer.getPixelRatio();
    const paper = document.createElement('canvas');
    const draw = (width, height, sharpness, bare = false) => {
      camera.updateProjectionMatrix();
      renderer.setDrawingBufferSize(width, height, sharpness);
      refresh(); // this also shows the weather again
      if (bare) for (const thing of scene.children) if (thing.userData.weather) thing.visible = false;
      renderer.render(scene, camera);
    };
    try {
      let [width, height] = [window.innerWidth, window.innerHeight];
      if (whole) {
        // First a small one from far away, to see how far the land, its mountains and its sea reach.
        controls.target.set(0, 0, 0);
        camera.position.copy(CAMERA_OFFSET);
        const far = landRadius * 1.15 + 9;
        Object.assign(camera, { left: -far, right: far, top: far, bottom: -far, zoom: 1 });
        draw(400, 400, 1, true);
        const { across, down } = edgesOfLand(400);
        const edge = PHOTO.margin * far * 2 * Math.max(across[1] - across[0], down[1] - down[0]);
        Object.assign(camera, {
          left: -far + across[0] * 2 * far - edge, right: -far + across[1] * 2 * far + edge,
          top: far - down[0] * 2 * far + edge, bottom: far - down[1] * 2 * far - edge,
        });
        [width, height] = [camera.right - camera.left, camera.top - camera.bottom].map((side) => side * 20);
      }
      const larger = PHOTO.longest / Math.max(width, height);
      [width, height] = [width, height].map((side) => Math.round(side * larger));
      draw(width / 2, height / 2, 2);
      paper.width = canvas.width;
      paper.height = canvas.height;
      paper.getContext('2d').drawImage(canvas, 0, 0);
    } finally {
      Object.assign(camera, { left, right, top, bottom, zoom });
      camera.position.copy(position);
      controls.target.copy(target);
      draw(window.innerWidth, window.innerHeight, ratio);
    }
    // Not `toBlob`: it waits for quiet moments, and while the land moves that took seconds.
    const [kind, code] = paper.toDataURL('image/jpeg', PHOTO.quality).split(',');
    if (!kind.includes('image/jpeg') || !code) throw new Error('No picture came out.');
    return new Blob([Uint8Array.from(atob(code), (letter) => letter.charCodeAt(0))], { type: 'image/jpeg' });
  }

  return { takePicture, scene, camera, controls, renderer, recentre, lookAt, showWhole, startAtHome, fitTo, setTime, setMood, refreshMood: applyMood, isNight, start };
}
