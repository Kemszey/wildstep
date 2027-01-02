// Starts the app and connects the parts.
import { createLand } from './land.js';
import { createScene, prefersCalm } from './scene.js';
import { clearedToday, landToday } from './rules.js';
import { createClock } from './clock.js';
import { createStore, REAL_SAVE, TEST_SAVE } from './save.js';
import { auroraAt, blowsAt, shadowsOn, weatherAt } from './forecast.js';
import { createAurora } from './aurora.js';
import { createBeam } from './lighthouse.js';
import { createSpray } from './spray.js';
import { createWeather } from './weather.js';
import { seasonName, yearAt } from './seasons.js';
import { setUpCountdown } from './countdown.js';
import { setUpEntry } from './entry.js';
import { setUpPopup } from './popup.js';
import { PRETEND_DAY, setUpTestPanel } from './testpanel.js';
import { setUpBackup } from './backuppanel.js';
import { setUpMenu } from './menu.js';
import { setUpStatistics } from './statisticspanel.js';
import { setUpLandmarks } from './landmarkspanel.js';
import { setUpGuide } from './guidepanel.js';
import { setUpPhoto } from './photopanel.js';
import { setUpWelcome } from './welcomepanel.js';

function stopWith(text, error) {
  console.error(error);
  const message = document.getElementById('message');
  message.textContent = text;
  message.hidden = false;
}

// Adding ?test to the address uses a separate save and a pretend date.
const testing = new URLSearchParams(location.search).has('test');
const clock = createClock();

let store;
let save;
try {
  store = createStore(testing ? TEST_SAVE : REAL_SAVE);
  save = store.read();
} catch (error) {
  stopWith('Wildstep could not read your saved progress. It has not been changed or deleted.', error);
}

// Draws the land and keeps it up to date. Returns functions to show a save and to take a picture.
function setUpMap(panel) {
  const view = createScene(document.getElementById('map'));
  const land = createLand(view.scene, save.seed, save.nature);
  const weather = createWeather(view, { calm: prefersCalm(), onThunder: land.startle });
  const aurora = createAurora(view.scene, view.refreshMood);
  const beam = createBeam(view.scene);
  const spray = createSpray(view.scene, { calm: prefersCalm() });
  let shown = null;
  let latestSave = save;
  let lively = 1; // the share of the land that is not overgrown

  // Time, season and weather. The buttons of the test panel come first, or else it
  // is what the seed, the steps and chance bring.
  function setSky(quick = false) {
    const now = clock.now();
    const year = panel?.season() ?? yearAt(latestSave, clock.today(), now.getHours());
    view.setTime(now, year);
    const own = quick ? { kind: 'clear', strength: 0 } : weatherAt(latestSave, clock.today(), now.getHours(), seasonName(year));
    weather.set(panel?.weather() ?? own, { year, lively }, panel?.wind() ?? blowsAt(latestSave, clock.today(), now.getHours()), shadowsOn(latestSave, clock.today()), shown === null);
    aurora.set(!quick && (panel?.aurora() ?? auroraAt(latestSave, clock.today(), now.getHours())), shown === null);
  }

  // `quick` is for time-lapses: no growth animation, and the whole land in view.
  function show(latest, quick = false) {
    latestSave = latest;
    const things = landToday(latest, clock.today());
    lively = things.filter(({ stage }) => stage === 'healthy' || stage === 'dim').length / Math.max(1, things.length);
    setSky(quick);
    const cleared = clearedToday(latest, clock.today());
    const summary = JSON.stringify([cleared, things.map(({ date, spots, tiles, size, stage, anomaly }) => [date, spots, tiles, size, stage, anomaly])]);
    if (summary === shown) return;
    const first = shown === null;
    shown = summary;
    const newGrowth = land.update(things, cleared, !first && !quick && !prefersCalm());
    weather.fitTo(land.landscape());
    aurora.fitTo(land.landscape());
    beam.fitTo(land.landscape());
    spray.fitTo(land.landscape());
    view.fitTo(land.radius());
    if (first) view.startAtHome();
    if (quick) view.showWhole();
    else if (newGrowth) view.lookAt(newGrowth);
  }

  show(save);
  document.getElementById('recentre').addEventListener('click', view.recentre);
  setInterval(() => {
    setSky(panel?.isPlaying());
  }, 30000);
  let before = performance.now();
  view.start((now) => {
    const seconds = Math.min(0.1, (now - before) / 1000); // no leaps after a pause
    before = now;
    weather.tick(seconds);
    aurora.tick(seconds);
    beam.tick(seconds);
    spray.tick(view.camera);
    if (!prefersCalm()) land.live(seconds, view.isNight());
    return land.tick(now);
  });
  const takePicture = (whole) => view.takePicture(whole, () => { weather.tick(0); spray.tick(view.camera); });
  return { show, takePicture };
}

// The panel sets the pretend date, so it comes before the first drawing.
const panel = save && testing ? setUpTestPanel({ store, clock }) : null;
// Also if the land cannot be read: that is when a backup is needed most.
const isBusy = () => Boolean(panel?.isPlaying());
const name = testing ? TEST_SAVE : REAL_SAVE;
const menu = setUpMenu({ isBusy });
const backup = setUpBackup({ name, dayName: testing ? PRETEND_DAY : null, clock, test: testing, isBusy, menu });
const guide = setUpGuide();
const welcome = setUpWelcome({ needsInstalling: guide.needsInstalling });
// Without a land that can be read there is nothing to count.
let landmarks = null;
if (save) {
  setUpStatistics({ store, clock, name });
  landmarks = setUpLandmarks({ store, clock, menu, name });
} else for (const panel of ['statistics', 'landmarks']) document.querySelector(`[data-opens=${panel}]`).hidden = true;
if (save) {
  let map = null;
  try {
    map = setUpMap(panel);
    setUpPhoto({ clock, takePicture: map.takePicture });
    document.querySelector('[data-opens=photo]').hidden = false;
  } catch (error) {
    stopWith('Wildstep could not draw the land in this browser. Try updating it, or use another one.', error);
  }

  // What has grown waits until the pop-up is gone, so that it can be seen.
  let waiting = null;
  const showLand = (latest) => {
    if (popup.isOpen()) waiting = latest;
    else map?.show(latest, panel?.isPlaying());
  };
  const popup = setUpPopup({
    onClose() {
      const latest = waiting;
      waiting = null;
      if (latest) showLand(latest);
    },
  });

  setUpCountdown({ clock });
  const entry = setUpEntry({ store, clock, popup, newLandmark: landmarks.newOne, onChange(latest) {
    // Another window has opened a backup: this one has to start again with that land.
    if (latest.seed !== save.seed) { location.reload(); return; }
    showLand(latest);
    panel?.show(latest);
    backup.remind(latest);
    landmarks.remind(latest);
  } });
  panel?.connect(entry.refresh);
  // Until the first steps. In test mode there are buttons for it instead.
  if (!testing && !store.read().entries.length) welcome.greet();
  panel?.onWelcome((asApp) => { guide.remindAgain(); welcome.greet(asApp); });
}
