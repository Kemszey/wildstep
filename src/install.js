// What the app says about installing it, for each kind of device. No drawing here: see
// welcomepanel.js and guidepanel.js. Texts are lists of pieces, as in words.js.

// Whether this window is the installed app. Browsers give it one of several names: an app that was
// installed from a page without a manifest, such as the test page, is `minimal-ui`.
export const APP_WINDOW = matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
export const runsAsApp = () => navigator.standalone === true || APP_WINDOW.matches;

// Which device this is. `apart` means that an installed app cannot see a land that was begun in the
// browser: so on every iPhone and iPad, and on a Mac unless the browser is Chrome or Edge.
// An iPad calls itself a Mac, but a Mac has no touch screen.
export function lookAt(agent, touches = 0) {
  const isMac = /Macintosh/.test(agent);
  if (/iPhone|iPad|iPod/.test(agent) || (isMac && touches > 1)) return { device: 'iphone', apart: true };
  if (/Android/.test(agent)) return { device: 'android', apart: false };
  if (isMac) return { device: 'mac', apart: !/Chrome\//.test(agent) };
  return { device: 'windows', apart: false };
}

const PLACES = { iphone: 'Home Screen', android: 'Home Screen', windows: 'Taskbar', mac: 'Dock' };

// The recommendation after the welcome, in the user's words. In Safari it is the Share button that
// installs an app; other browsers have it in their menu.
export function recommendationFor({ device, apart }) {
  const onPhone = device === 'iphone' || device === 'android';
  return ['Add Wildstep to your ', ['place', PLACES[device]], ` with your browser's ${apart ? 'Share button' : 'menu'}. ${onPhone
    ? 'It opens like any other app with a land of its own, ripe for growth.'
    : 'It opens in a window of its own, with a land ripe for growth.'}`];
}
// The reminder in the guide.
export function reminderFor({ device }) {
  const place = ['place', PLACES[device]];
  return device === 'iphone' || device === 'android'
    ? ['Add the app to your ', place, ' via your browser\'s menu or Share button for the best experience.']
    : ['Install the app on your desktop by adding it to your ', place, ' for the best experience.'];
}
