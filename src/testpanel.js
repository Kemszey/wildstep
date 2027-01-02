// Test mode only: a pretend date and time, pretend walkers, and what the rules say in words.
import { ANOMALIES, NATURE, PLAY, SEA, SEASONS, PLACES } from './settings.js';
import { describe, natureOf } from './nature.js';
import { addAnomaly, addDays, advanceTo, enterSteps, landToday, newSave, repairToday, usualSteps, wasLongAway } from './rules.js';
import { realDay } from './clock.js';
import { shadowsOn } from './forecast.js';
import { prefersCalm } from './scene.js';
import { NAMES, seasonName, yearAt } from './seasons.js';
import { WALKERS, liveOneDay } from './walkers.js';

export const PRETEND_DAY = 'wildstep-test-day';
const PRETEND_TIME = 'wildstep-test-time';
const WALKER = 'wildstep-test-walker';
const WEATHER = 'wildstep-test-weather';
const SEASON = 'wildstep-test-season';
const LIGHTS = 'wildstep-test-aurora';
const WIND = 'wildstep-test-wind';
const WINDS = { left: 180, us: 90, right: 0 }; // where it blows to on the screen, in degrees

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const pretty = (n) => Math.round(n).toLocaleString('en-GB');

export function setUpTestPanel({ store, clock }) {
  const panel = document.createElement('section');
  panel.id = 'testpanel';
  panel.innerHTML = `
    <details class="all">
      <summary>Test mode</summary>
      <fieldset>
        <legend>Skip days without walking</legend>
        <div class="buttons">
          <button type="button" data-skip="1">1 day</button>
          <button type="button" data-skip="10">10 days</button>
          <button type="button" data-skip="30">30 days</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Be active, every day</legend>
        <select class="effort" aria-label="How many steps">
          <option value="0.3">Few steps: 30% of the average</option>
          <option value="1" selected>An average day</option>
          <option value="2">Twice the average</option>
          <option value="3">Three times the average</option>
        </select>
        <div class="buttons">
          <button type="button" data-active="1">1 day</button>
          <button type="button" data-active="10">10 days</button>
          <button type="button" data-active="30">30 days</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Let someone walk</legend>
        <select aria-label="Sample walker">
          ${Object.entries(WALKERS).map(([key, { name }]) => `<option value="${key}">${name}</option>`).join('')}
        </select>
        <p class="about"></p>
        <div class="buttons">
          <button type="button" data-walk="month">1 month</button>
          <button type="button" data-walk="year">1 year</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Date and time</legend>
        <label>Date <input type="date" required></label>
        <label>Time <output></output><input type="range" min="0" max="1439" step="10"></label>
        <button type="button" data-do="now">Use the real time</button>
      </fieldset>
      <fieldset>
        <legend>Season</legend>
        <div class="buttons weather">
          ${NAMES.map((name) => `<button type="button" data-season="${name}">${name[0].toUpperCase()}${name.slice(1)}</button>`).join('')}
          <button type="button" data-season="auto">Automatic</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Weather</legend>
        <div class="buttons weather">
          <button type="button" data-weather="auto">Automatic</button>
          <button type="button" data-weather="clear">Clear</button>
          <button type="button" data-weather="rain">Rain</button>
          <button type="button" data-weather="snow">Snow</button>
          <button type="button" data-weather="thunder">Thunder</button>
        </div>
        <label class="strength">Light to heavy <input type="range" min="0" max="1" step="0.05"></label>
      </fieldset>
      <fieldset>
        <legend>Wind, blowing to</legend>
        <div class="buttons weather">
          <button type="button" data-wind="auto">Automatic</button>
          <button type="button" data-wind="left">The left</button>
          <button type="button" data-wind="us">Towards us</button>
          <button type="button" data-wind="right">The right</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Aurora, on lands with a rift</legend>
        <div class="buttons">
          <button type="button" data-aurora="auto">Automatic</button>
          <button type="button" data-aurora="on">Tonight</button>
        </div>
        <p class="lights" role="status"></p>
      </fieldset>
      <fieldset${Object.values(ANOMALIES.kinds).every(({ retired }) => retired) ? ' hidden' : ''}>
        <legend>Add something strange</legend>
        <div class="buttons">
          <button type="button" data-anomaly="island">Island</button>
          <button type="button" data-anomaly="stones">Stones</button>
        </div>
        <p class="strange" role="status"></p>
      </fieldset>
      <fieldset>
        <legend>Show the welcome</legend>
        <div class="buttons">
          <button type="button" data-welcome="browser">Browser</button>
          <button type="button" data-welcome="app">Installed app</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Start over</legend>
        <select class="lean" aria-label="Kind of new land">
          <option value="">A new land of any kind</option>
          <option value="beach">A new land by the sea, with a beach</option>
          <option value="cliffs">A new land by the sea, with cliffs</option>
          <option value="fjord">A new land by the sea, with a fjord</option>
          <option value="islands">A new land by the sea, with islands</option>
          <option value="rift">A new land with a rift</option>
          ${Object.entries(NATURE.leans).map(([key, { name }]) => `<option value="${key}">A new land with mostly ${name.toLowerCase()}</option>`).join('')}
          ${Object.entries(PLACES).map(([key, { name }]) => `<option value="${key}">A new land with ${name}</option>`).join('')}
        </select>
        <div class="buttons">
          <button type="button" data-do="same">Same land</button>
          <button type="button" data-do="new">New land</button>
        </div>
      </fieldset>
      <pre class="facts"></pre>
      <details><summary>Latest growth</summary><pre class="latest"></pre></details>
      <p class="screen"></p>
    </details>
    <div class="playing" hidden>
      <span></span>
      <div class="buttons">
        <button type="button" data-do="stop">Stop</button>
        <button type="button" data-do="end">Jump to the end</button>
      </div>
    </div>`;
  document.body.append(panel);
  const find = (selector) => panel.querySelector(selector);
  const all = find('.all');
  const date = find('input[type="date"]');
  const time = find('input[step="10"]');
  const strength = find('.strength input');
  const walker = find('[aria-label="Sample walker"]');
  const onClick = (selector, run) => find(selector).addEventListener('click', run);
  all.open = window.innerWidth >= 700; // on a phone it would cover the land

  // What the phone says about its screen: how much of its height we get, what it keeps free at the
  // top and bottom, and the status bar setting of this version.
  const ruler = document.createElement('i');
  ruler.style.cssText = 'position: fixed; visibility: hidden; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
  panel.append(ruler);
  const measure = () => {
    const { paddingTop, paddingBottom } = getComputedStyle(ruler);
    const bar = document.querySelector('[name=apple-mobile-web-app-status-bar-style]').content;
    find('.screen').textContent = `Screen: ${window.innerHeight} of ${window.screen.height} high, top ${parseInt(paddingTop, 10)}, bottom ${parseInt(paddingBottom, 10)}, bar ${bar}, ${navigator.standalone ? 'app' : 'browser'}`;
  };
  window.addEventListener('resize', measure);
  all.addEventListener('toggle', measure);
  measure();

  let refresh = () => {};
  let play = null; // the time-lapse being shown

  function setDay(day) {
    clock.pretendToBe(day);
    date.value = day;
    localStorage.setItem(PRETEND_DAY, day);
    refresh();
  }

  // `minutes` after midnight, or null for the real time.
  function setTime(minutes) {
    clock.pretendTime(minutes);
    if (minutes === null) localStorage.removeItem(PRETEND_TIME);
    else localStorage.setItem(PRETEND_TIME, minutes);
    const now = clock.now();
    time.value = now.getHours() * 60 + now.getMinutes();
    find('output').textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    refresh();
  }

  // `kind` is one of the buttons. Automatic means the steps and chance decide.
  let sky = { kind: 'auto', strength: 0.7 };
  function chooseWeather(change) {
    sky = { ...sky, ...change };
    localStorage.setItem(WEATHER, JSON.stringify(sky));
    for (const button of panel.querySelectorAll('[data-weather]')) {
      button.setAttribute('aria-pressed', button.dataset.weather === sky.kind);
    }
    strength.value = sky.strength;
    find('.strength').hidden = ['auto', 'clear'].includes(sky.kind);
    refresh();
  }

  let season = 'auto';
  function chooseSeason(name) {
    season = NAMES.includes(name) ? name : 'auto';
    localStorage.setItem(SEASON, season);
    for (const button of panel.querySelectorAll('[data-season]')) button.setAttribute('aria-pressed', button.dataset.season === season);
    refresh();
  }

  let wind = 'auto';
  function chooseWind(name) {
    wind = name in WINDS ? name : 'auto';
    localStorage.setItem(WIND, wind);
    for (const button of panel.querySelectorAll('[data-wind]')) button.setAttribute('aria-pressed', button.dataset.wind === wind);
    refresh();
  }

  let lights = 'auto';
  function chooseAurora(choice) {
    lights = choice === 'on' ? 'on' : 'auto';
    localStorage.setItem(LIGHTS, lights);
    for (const button of panel.querySelectorAll('[data-aurora]')) button.setAttribute('aria-pressed', button.dataset.aurora === lights);
    find('.lights').textContent = lights !== 'on' ? '' : store.read().nature?.rift ? 'It shows after dark, in clear weather, on healthy land.' : 'This land has no rift, so there is no aurora.';
    refresh();
  }

  function chooseWalker(key) {
    walker.value = key in WALKERS ? key : 'steady';
    find('.about').textContent = WALKERS[walker.value].about;
    localStorage.setItem(WALKER, walker.value);
  }

  // Plays many days as a time-lapse. Slow devices show fewer pictures, not fewer days.
  // `liveDay` gives the save after one more day.
  async function walk({ days, seconds }, name = WALKERS[walker.value].name, liveDay = null) {
    if (play) return;
    // Without a chosen time it might be night all the way through.
    if (localStorage.getItem(PRETEND_TIME) === null) setTime(12 * 60);
    play = { hurry: prefersCalm(), stop: false };
    const wasOpen = all.open;
    all.open = false; // so the land and the Stop button can be seen
    all.inert = true;
    find('.playing').hidden = false;
    const key = walker.value;
    const began = performance.now();
    let done = 0;
    // Starts today, or tomorrow if today already has steps.
    const walkedToday = store.read().entries.some((e) => e.date === clock.today());
    const first = addDays(clock.today(), walkedToday ? 1 : 0);
    try {
      while (done < days && !play.stop) {
        const due = play.hurry ? days : Math.min(days, Math.ceil(((performance.now() - began) / 1000 / seconds) * days));
        if (due > done) {
          let save = store.read();
          const turn = performance.now();
          while (done < due && performance.now() - turn < 80) {
            save = liveDay ? liveDay(save, addDays(first, done)) : liveOneDay(save, addDays(first, done), key);
            done++;
          }
          store.write(save);
          const today = addDays(first, done - 1);
          clock.pretendToBe(today);
          find('.playing span').textContent = `${name}: day ${done} of ${days}`;
          if (!play.hurry || done === days) setDay(today);
        }
        await wait(16);
      }
      setDay(clock.today());
    } finally {
      play = null;
      all.inert = false;
      all.open = wasOpen;
      find('.playing').hidden = true;
      refresh();
    }
  }

  // Coming back after an absence: active days with so many times the average. On repair days that is
  // the average from before the absence.
  function beActive(days) {
    const effort = Number(find('.effort').value);
    // Strong days raise the average, so there is a limit, or it would double again and again.
    const liveDay = (save, day) => enterSteps(save, day, Math.min(40000, Math.ceil((repairToday(save, day).repair?.usual ?? usualSteps(save, day)) * effort)));
    if (days > 1) { walk({ days, seconds: days / 2.5 }, 'Active', liveDay); return; }
    const save = store.read();
    const isDone = save.entries.some((e) => e.date === clock.today() && e.growth);
    const day = addDays(clock.today(), isDone ? 1 : 0);
    if (isDone) setDay(day);
    store.write(liveDay(save, day));
    refresh();
  }

  function startOver(seed) {
    if (seed === undefined) store.clear();
    else store.write(newSave(seed));
    localStorage.removeItem(PRETEND_DAY);
    location.reload();
  }

  for (const button of panel.querySelectorAll('[data-skip]')) {
    button.addEventListener('click', () => setDay(addDays(clock.today(), Number(button.dataset.skip))));
  }
  for (const button of panel.querySelectorAll('[data-active]')) button.addEventListener('click', () => beActive(Number(button.dataset.active)));
  onClick('[data-walk="month"]', () => walk(PLAY.month));
  onClick('[data-walk="year"]', () => walk(PLAY.year));
  onClick('[data-do="stop"]', () => { if (play) play.stop = true; });
  onClick('[data-do="end"]', () => { if (play) play.hurry = true; });
  onClick('[data-do="now"]', () => setTime(null));
  onClick('[data-do="same"]', () => startOver(store.read().seed));
  onClick('[data-do="new"]', () => {
    // Tries seeds until one gives the kind of land that was asked for.
    const lean = find('.lean').value;
    let seed;
    do [seed] = crypto.getRandomValues(new Uint32Array(1)); while (lean && !(lean === 'rift' ? natureOf(seed).rift : lean in PLACES ? natureOf(seed).places === lean : lean in SEA.coasts ? natureOf(seed).sea?.coast === lean : natureOf(seed).main === lean));
    startOver(seed);
  });
  time.addEventListener('input', () => setTime(Number(time.value)));
  for (const button of panel.querySelectorAll('[data-weather]')) {
    button.addEventListener('click', () => chooseWeather({ kind: button.dataset.weather }));
  }
  for (const button of panel.querySelectorAll('[data-season]')) button.addEventListener('click', () => chooseSeason(button.dataset.season));
  for (const button of panel.querySelectorAll('[data-wind]')) button.addEventListener('click', () => chooseWind(button.dataset.wind));
  for (const button of panel.querySelectorAll('[data-aurora]')) button.addEventListener('click', () => chooseAurora(button.dataset.aurora));
  for (const button of panel.querySelectorAll('[data-anomaly]')) {
    button.addEventListener('click', () => {
      const save = addAnomaly(store.read(), clock.today(), button.dataset.anomaly);
      find('.strange').textContent = save ? '' : 'No room for it yet. Let the land grow first.';
      if (!save) return;
      store.write(save);
      refresh();
    });
  }
  strength.addEventListener('input', () => chooseWeather({ strength: Number(strength.value) }));
  walker.addEventListener('change', () => chooseWalker(walker.value));
  date.addEventListener('change', () => {
    // While a year is being typed, the field briefly holds dates like 0002-01-28.
    if (date.value >= '2020') setDay(date.value);
  });

  const savedTime = localStorage.getItem(PRETEND_TIME);
  setDay(localStorage.getItem(PRETEND_DAY) ?? realDay());
  setTime(savedTime === null ? null : Number(savedTime));
  chooseWalker(localStorage.getItem(WALKER));
  chooseSeason(localStorage.getItem(SEASON));
  chooseAurora(localStorage.getItem(LIGHTS));
  chooseWind(localStorage.getItem(WIND) ?? 'auto');
  chooseWeather(JSON.parse(localStorage.getItem(WEATHER) ?? '{}'));

  return {
    connect(refreshApp) { refresh = refreshApp; },
    onWelcome(greet) {
      for (const button of panel.querySelectorAll('[data-welcome]')) button.addEventListener('click', () => greet(button.dataset.welcome === 'app'));
    },
    isPlaying: () => play !== null,
    aurora: () => (lights === 'on' ? true : null),
    season: () => (season === 'auto' ? null : NAMES.indexOf(season) + 0.6),
    wind: () => WINDS[wind] ?? null,
    weather: () => (sky.kind === 'auto' ? null : sky),
    show(save) {
      const today = clock.today();
      const things = landToday(save, today);
      const stages = ['healthy', 'dim', 'weeds', 'ruins']
        .map((stage) => [things.filter((t) => t.stage === stage).length, stage])
        .filter(([count]) => count > 0).map(([count, stage]) => `${count} ${stage}`);
      const { repair, scars, neglect, missed } = repairToday(save, today);
      const waiting = things.filter(({ hurt }) => hurt).length;
      const year = yearAt(save, today);
      const clouds = shadowsOn(save, today);
      find('.facts').textContent = [
        `Land: ${describe(save.nature)}${save.nature?.since ? `\n  for what grows from ${save.nature.since}` : ''}`,
        `Season: ${seasonName(year)}, day ${Math.floor((year % 1) * SEASONS.days) + 1} of ${SEASONS.days}${season === 'auto' ? '' : ` (showing ${season})`}`,
        `Shadows of clouds, if clear: ${Math.round(clouds.size)} tiles, ${clouds.speed.toFixed(1)} a second, ${Math.round(clouds.cover * 100)}% in shade`,
        `Days walked: ${save.entries.filter((e) => e.growth).length}`,
        `Usual: ${pretty(usualSteps(save, today))} steps`,
        `Things on the land: ${things.length}`,
        `Strange things: ${things.filter((t) => t.anomaly).length}`,
        ...(stages.length ? [stages.join(', ')] : []),
        ...(missed ? [`Missed days in a row: ${missed}`] : []),
        ...(repair ? [`Repair days: ${repair.left} of ${repair.days} left\n  ${repair.total - waiting} of ${repair.total} broken things are back`] : neglect > missed ? [`Days until all is healed: ${neglect - missed}`] : []),
        ...(scars ? [`Scars for good: ${scars} of ${things.length} things`] : []),
        ...(wasLongAway(advanceTo(save, today)) && !save.entries.some((e) => e.date === today && e.growth) ? ['Away for so long that the next steps always count'] : []),
      ].join('\n');
      find('.latest').textContent = things.slice(-8).reverse()
        .map((t) => `${t.date} ${t.kind}, size ${t.size}, ${t.stage}`).join('\n') || 'Nothing yet';
    },
  };
}
