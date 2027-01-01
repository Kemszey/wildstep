// A short message in the middle of the screen. It stays until a tap anywhere: everyone reads at a
// pace of their own. A question has two buttons instead. The words are in popups.js.
import { POPUP } from './settings.js';
import { write } from './words.js';

// `onClose` is called once the last one is gone: a second message waits for the first.
export function setUpPopup({ onClose }) {
  const dialog = document.getElementById('popup');
  const [title, fact, name, about, voice] = ['title', 'fact', 'name', 'about', 'voice'].map((part) => document.getElementById(`popup-${part}`));
  const buttons = dialog.querySelector('.actions');
  const waiting = [];
  let answer = null; // hands over the answer while a question is open
  let isYes = false;
  let opened = 0;

  function open({ look = '', title: heading, fact: facts, name: place = [], about: text = [], voice: words = '', onAnswer = null }) {
    [title.className, title.textContent] = [look, heading];
    write(fact, ...facts);
    write(name, ...place);
    write(about, ...text);
    write(voice, words);
    [name.hidden, about.hidden, voice.hidden] = [!place.length, !text.length, !words];
    [answer, isYes] = [onAnswer, false];
    buttons.hidden = !answer;
    dialog.classList.toggle('asking-this', Boolean(answer));
    opened = performance.now();
    dialog.showModal();
  }

  function leave() {
    if (!dialog.open || dialog.classList.contains('leaving')) return;
    dialog.classList.add('leaving');
    setTimeout(() => dialog.close(), POPUP.fadeSeconds * 1000);
  }

  // The second tap of a double tap should not close what the first one opened.
  const isNew = () => performance.now() - opened <= 400;

  dialog.addEventListener('click', () => { if (!answer && !isNew()) leave(); });
  dialog.addEventListener('keydown', (event) => { if (!answer && !event.repeat && !isNew()) leave(); });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); leave(); }); // Escape: a question is answered with no
  for (const [button, yes] of [['yes', true], ['no', false]]) {
    buttons.querySelector(`.${button}`).addEventListener('click', () => {
      if (isNew() || dialog.classList.contains('leaving')) return;
      isYes = yes;
      leave();
    });
  }
  dialog.addEventListener('close', () => {
    dialog.classList.remove('leaving');
    const tell = answer;
    answer = null;
    if (waiting.length) open(waiting.shift());
    else onClose();
    tell?.(isYes);
  });

  function show(message) {
    if (dialog.open) waiting.push(message);
    else open(message);
  }

  return {
    isOpen: () => dialog.open || waiting.length > 0,
    isAsking: () => Boolean(answer),
    show,
    // Gives true for yes.
    ask: (message) => new Promise((resolve) => { show({ ...message, onAnswer: resolve }); }),
  };
}
