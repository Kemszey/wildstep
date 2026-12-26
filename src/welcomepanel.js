// The welcome before the first steps, and the panel that shows how to install Wildstep.
// The words for each device are in install.js.
import { adviceFor, DEVICES, GUIDES, lookAt } from './install.js';

const drawing = (inside) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inside}</svg>`;
const dots = (places, name) => `<span role="img" aria-label="${name}">${drawing(places.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="currentColor"/>`).join(''))}</span>`;
const PICTURES = {
  dots: dots([[6, 12], [12, 12], [18, 12]], 'the button with three dots'),
  more: dots([[12, 6], [12, 12], [12, 18]], 'the button with three dots'),
  share: `<span role="img" aria-label="the square with an arrow">${drawing('<path d="M8.5 9H6v11.5h12V9h-2.5M12 14.5V3M8.5 6.5 12 3l3.5 3.5"/>')}</span>`,
  add: `<span aria-hidden="true">${drawing('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>')}</span>`,
};
const inPictures = (step) => step.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\{(\w+)\}/g, (_, name) => PICTURES[name]);

const opensAsApp = matchMedia('(display-mode: standalone)');

export function setUpWelcome({ hasLand }) {
  const [welcome, install] = [document.getElementById('welcome'), document.getElementById('install')];
  const find = (selector) => install.querySelector(selector);
  const [chosen, button, status, close] = [find('select'), find('.now'), find('.status'), find('.close')];
  const menuButton = document.querySelector('[data-opens="install"]');
  const here = lookAt(navigator.userAgent, navigator.maxTouchPoints);
  let installed = navigator.standalone === true || opensAsApp.matches;
  let pretended = null; // test mode can show the welcome as the installed app does

  // Some browsers can install by themselves when we ask. `offer` is caught early, in index.html.
  const offer = () => window.installOffer ?? null;

  function show(text = '', isBusy = false) {
    const own = chosen.value === here.device;
    const { steps } = GUIDES[own ? here.guide : DEVICES[chosen.value]];
    const direct = own && offer() !== null && !installed;
    find('.advice').textContent = adviceFor({ device: chosen.value, here, hasLand: hasLand(), address: location.host + location.pathname.replace(/\/(index\.html)?$/, '') });
    find('.steps').innerHTML = steps.map((step) => `<li><div>${inPictures(step)}</div></li>`).join('');
    find('.steps').hidden = direct || isBusy || (own && installed);
    button.hidden = !direct;
    status.textContent = text;
    menuButton.hidden = installed;
  }

  function open(fromWelcome) {
    chosen.value = here.device;
    close.textContent = fromWelcome ? 'Not now, begin here' : 'Close';
    show();
    install.showModal();
    install.scrollTop = 0;
  }

  function greet(asApp = null) {
    pretended = asApp;
    welcome.querySelector('.next').textContent = (pretended ?? installed) ? 'Begin' : 'Next';
    welcome.showModal();
    welcome.scrollTop = 0;
  }

  // From the menu the panel is opened by menu.js, which tells us just before.
  install.addEventListener('opening', () => { chosen.value = here.device; close.textContent = 'Close'; show(); });
  chosen.addEventListener('change', () => show());

  welcome.querySelector('.next').addEventListener('click', () => {
    welcome.close();
    if (!(pretended ?? installed)) open(true);
  });
  welcome.querySelector('.have').addEventListener('click', () => {
    welcome.close();
    document.querySelector('[data-opens="backup"]').click();
  });

  button.addEventListener('click', async () => {
    const asking = offer();
    window.installOffer = null; // it can be used only once
    button.disabled = true;
    try {
      await asking.prompt();
      const { outcome } = await asking.userChoice;
      const agreed = outcome === 'accepted';
      if (!installed) show(agreed ? 'Installing…' : 'Not installed. You can also do it by hand, like this:', agreed);
    } catch (error) {
      console.error(error);
      show('That did not work. You can also do it by hand, like this:');
    } finally {
      button.disabled = false;
    }
  });

  window.addEventListener('installoffer', () => { if (install.open) show(); });
  window.addEventListener('appinstalled', () => {
    installed = true;
    show('Installed. You can now open Wildstep like any other app.');
    close.textContent = 'Close';
  });
  // On a computer, the page itself may move into the new app.
  opensAsApp.addEventListener('change', () => {
    if (opensAsApp.matches) installed = true;
    menuButton.hidden = installed;
    if (installed) welcome.querySelector('.next').textContent = 'Begin';
  });

  menuButton.hidden = installed;
  return { greet };
}