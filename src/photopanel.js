// The photo: this view or the whole land, without any buttons. The picture is made in scene.js.
import { canShare, handOver } from './sharing.js';

export function setUpPhoto({ clock, takePicture }) {
  const dialog = document.getElementById('photo');
  const find = (selector) => dialog.querySelector(selector);
  const [picture, send, status] = [find('img'), find('.send'), find('.status')];
  const choices = [...dialog.querySelectorAll('[data-whole]')];
  let file = null;

  function forget() {
    file = null;
    send.disabled = true;
    if (picture.src) URL.revokeObjectURL(picture.src);
    picture.removeAttribute('src');
  }

  // The file is ready before "Share" is tapped, because phones only share straight from a tap.
  function take(whole) {
    forget();
    for (const choice of choices) choice.setAttribute('aria-pressed', String((choice.dataset.whole === 'true') === whole));
    status.textContent = '';
    try {
      const blob = takePicture(whole);
      file = new File([blob], `Wildstep ${clock.today()}.jpg`, { type: 'image/jpeg' });
      picture.src = URL.createObjectURL(blob);
      picture.alt = whole ? 'Photo of your whole land' : 'Photo of this view of your land';
      send.textContent = canShare(file) ? 'Share or save' : 'Save the photo';
      send.disabled = false;
    } catch (error) {
      console.error(error);
      status.textContent = 'The photo could not be made. Your land has not changed.';
    }
  }

  dialog.addEventListener('opening', () => take(false));
  // This message comes a moment late, when the panel may be open again.
  dialog.addEventListener('close', () => { if (!dialog.open) forget(); });
  for (const choice of choices) choice.addEventListener('click', () => take(choice.dataset.whole === 'true'));
  send.addEventListener('click', async () => {
    const { name } = file;
    const how = await handOver(file);
    status.textContent = { shared: 'Done.', cancelled: '', downloaded: `Saved as "${name}". You will find it where your browser keeps downloads.` }[how];
  });
}
