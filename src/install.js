// How to install Wildstep on each kind of device, in words. No drawing here: see welcomepanel.js.
// Browsers do not tell a page which steps their own menus need, so here we do have to look at names.
//
// In a step, **words** are what to look for on the screen, and {dots}, {more}, {share} and {add} are
// small pictures of buttons. `apart` means that the app cannot see a land that was begun in the browser.
export const GUIDES = {
  iphone: {
    name: 'iPhone or iPad', browser: 'Safari', apart: true, steps: [
      'Tap {dots} beside the address, and then {share} **Share**. If there are no dots, {share} is at the edge of the screen.',
      'Scroll down and tap {add} **Add to Home Screen**. You may have to tap **View More** first.',
      'Leave **Open as Web App** on, and tap **Add**.',
      'Close this page, and open Wildstep from your home screen.',
    ],
  },
  android: {
    name: 'Android', browser: 'Chrome', apart: false, steps: [
      'Tap {more} at the top right.',
      'Tap {add} **Add to Home screen**, and then **Install**.',
      'Close this page, and open Wildstep from your home screen.',
    ],
  },
  edge: {
    name: 'Windows', browser: 'Edge', apart: false, steps: [
      'Click {dots} at the top right.',
      'Choose **More tools**, then **Apps**, then **Install this site as an app**. In some versions, Apps is in the first list.',
      'Click **Install**. From then on, Wildstep is in your Start menu.',
    ],
  },
  chrome: {
    name: 'Windows', browser: 'Chrome', apart: false, steps: [
      'Click {more} at the top right.',
      'Choose **Cast, save and share**, and then **Install page as app**.',
      'Click **Install**. From then on, Wildstep is among your other apps.',
    ],
  },
  mac: {
    name: 'Mac', browser: 'Safari', apart: true, steps: [
      'Click **File** in the bar at the top of the screen.',
      'Choose **Add to Dock**, and then click **Add**.',
      'Close this page, and open Wildstep from the Dock.',
    ],
  },
};

// The devices to choose from, each with the guide for the browser that comes with it.
export const DEVICES = { iphone: 'iphone', android: 'android', windows: 'edge', mac: 'mac' };

// Which device and guide fit this browser. `fits` is false in a browser that needs to be left first.
// An iPad calls itself a Mac, but a Mac has no touch screen.
export function lookAt(agent, touches = 0) {
  const chrome = /Chrome\//.test(agent) && !/Edg|OPR\/|SamsungBrowser|; wv\)|FBAN|FBAV|Instagram/.test(agent);
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) {
    const safari = /Version\/.*Safari/.test(agent) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo|FBAN|FBAV|Instagram/.test(agent);
    return { device: 'iphone', guide: 'iphone', fits: safari };
  }
  if (/Android/.test(agent)) return { device: 'android', guide: 'android', fits: chrome };
  if (/Macintosh/.test(agent)) {
    if (chrome) return { device: 'mac', guide: 'chrome', fits: true };
    return { device: 'mac', guide: 'mac', fits: /Version\/.*Safari/.test(agent) };
  }
  if (chrome) return { device: 'windows', guide: 'chrome', fits: true };
  return { device: 'windows', guide: 'edge', fits: /Edg\//.test(agent) };
}

// What to know before the first step. `here` is what lookAt found, `address` is that of this page.
export function adviceFor({ device, here, hasLand, address }) {
  if (device !== here.device) return `On that device, first open ${address} in ${GUIDES[DEVICES[device]].browser}.`;
  const { browser, apart } = GUIDES[here.guide];
  const first = here.fits ? '' : `First open ${address} in ${browser}. `;
  if (!apart && here.fits) return hasLand ? 'Your land comes along by itself.' : 'Once installed, Wildstep opens like any other app, and your land gets the whole screen.';
  return first + (hasLand
    ? 'The app begins with a new land. To take this one with you, save a backup here first, and open it in the app.'
    : 'Do this before you type in your first steps, because the app begins with a land of its own.');
}