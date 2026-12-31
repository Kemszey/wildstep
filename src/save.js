// Keeps progress in this browser. Nothing is sent anywhere.
import { newSave, upgrade } from './rules.js';

export const REAL_SAVE = 'wildstep-save';
export const TEST_SAVE = 'wildstep-test-save';

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export const NEWEST = 6; // the version of the saves this app writes

export function looksRight(save) {
  return save !== null && typeof save === 'object' && Number.isInteger(save.version) && save.version >= 1 && save.version <= NEWEST
    && Number.isInteger(save.seed) && Number.isInteger(save.missed)
    && Array.isArray(save.entries) && Array.isArray(save.land)
    && (save.closedThrough === null || /^\d{4}-\d\d-\d\d$/.test(save.closedThrough));
}

// Asks the browser never to clear the land by itself, for instance when a device runs out of space.
// The browser decides, and may say no, so a backup stays important. Nothing here may ever get in the
// way of saving. Gives whether the land is protected.
export async function protect(manager = globalThis.navigator?.storage) {
  try {
    return Boolean(await manager?.persisted?.() || await manager?.persist?.());
  } catch {
    return false;
  }
}

export function createStore(name, storage = localStorage) {
  const write = (save) => storage.setItem(name, JSON.stringify(save));
  return {
    write,
    // Reads the save, or starts a new one. If a save exists but cannot be
    // read, this stops with an error and leaves it untouched.
    read() {
      const text = storage.getItem(name);
      if (text === null) {
        const save = newSave(randomSeed());
        write(save);
        return save;
      }
      const save = JSON.parse(text);
      if (!looksRight(save)) throw new Error('This save is damaged or from a newer version.');
      if (save.version < NEWEST) {
        const newer = upgrade(save);
        write(newer);
        return newer;
      }
      return save;
    },
    clear: () => storage.removeItem(name),
  };
}
