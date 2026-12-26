// Hands a file to the person: a backup or a photo.

// Phones and tablets have a menu to send a file to another app or to the cloud. On a computer a
// download is simpler. This asks what the device can do, not which brand it is.
export const canShare = (file) => matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [file] }));

function download(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// Gives 'shared', 'cancelled' or 'downloaded'. Call it straight from a tap, with the file ready:
// if anything is awaited first, the phone refuses.
export async function handOver(file) {
  if (canShare(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      console.error(error);
    }
  }
  download(file);
  return 'downloaded';
}
