// The photo: this view or the whole land, without any buttons. The picture is made in scene.js.
import { handOver } from './sharing.js';
import { tick } from './words.js';

export function setUpPhoto({ clock, takePicture }) {
  const panel = document.getElementById('photo');
  const find = (selector) => panel.querySelector(selector);
  const [picture, save, status] = [find('img'), find('.save'), find('.status')];
  const choices = [...panel.querySelectorAll('[data-whole]')];
  let file = null;

  function forget() {
    file = null;
    save.disabled = true;
    if (picture.src) URL.revokeObjectURL(picture.src);
    picture.removeAttribute('src');
  }

  // The file is ready before "save" is tapped, because phones only share straight from a tap.
  function take(whole) {
    forget();
    for (const choice of choices) choice.setAttribute('aria-pressed', String((choice.dataset.whole === 'true') === whole));
    status.textContent = '';
    try {
      const blob = takePicture(whole);
      file = new File([blob], `Wildstep ${clock.today()}.jpg`, { type: 'image/jpeg' });
      picture.src = URL.createObjectURL(blob);
      picture.alt = whole ? 'Photo of your whole land' : 'Photo of this view of your land';
      save.disabled = false;
    } catch (error) {
      console.error(error);
      status.textContent = 'The photo could not be made. Your land has not changed.';
    }
  }

  panel.addEventListener('opening', () => take(false));
  panel.addEventListener('closing', forget);
  for (const choice of choices) choice.addEventListener('click', () => take(choice.dataset.whole === 'true'));
  save.addEventListener('click', async () => {
    try {
      if (await handOver(file) !== 'cancelled') tick(save);
    } catch (error) {
      console.error(error);
      status.textContent = 'The photo could not be saved. Please try again.';
    }
  });
}
