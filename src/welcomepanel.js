// The welcome before the first steps, and after it the recommendation to install Wildstep.
// The words for each device are in install.js.
import { lookAt, recommendationFor } from './install.js';
import { POPUP } from './settings.js';
import { write } from './words.js';

// `needsInstalling` tells whether the recommendation is of any use here.
export function setUpWelcome({ needsInstalling }) {
  const [welcome, install] = [document.getElementById('welcome'), document.getElementById('install')];
  let asApp = null; // test mode can show the welcome as the installed app does
  let opened = 0;

  write(install.querySelector('p'), ...recommendationFor(lookAt(navigator.userAgent, navigator.maxTouchPoints)));

  // The buttons of the main screen stay away until all of it has been read.
  function open(dialog) {
    document.body.classList.add('welcoming');
    opened = performance.now();
    dialog.showModal();
  }

  function leave(dialog) {
    if (!dialog.open || dialog.classList.contains('leaving')) return;
    dialog.classList.add('leaving');
    setTimeout(() => dialog.close(), POPUP.fadeSeconds * 1000);
  }

  for (const dialog of [welcome, install]) {
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); leave(dialog); });
    dialog.addEventListener('close', () => {
      dialog.classList.remove('leaving');
      if (dialog === welcome && !(asApp ?? !needsInstalling())) open(install);
      else document.body.classList.remove('welcoming');
    });
  }
  welcome.querySelector('.big').addEventListener('click', () => leave(welcome));
  // A tap anywhere, or any key. The second tap of a double tap should not close what the first one opened.
  install.addEventListener('click', () => { if (performance.now() - opened > 400) leave(install); });
  install.addEventListener('keydown', (event) => { if (!event.repeat && performance.now() - opened > 400) leave(install); });

  return {
    greet(pretended = null) {
      if (welcome.open || install.open) return;
      asApp = pretended;
      open(welcome);
    },
  };
}
