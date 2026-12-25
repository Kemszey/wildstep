// Works out when each patch of land fades as it decays. No drawing happens here.
import { SHOW } from './settings.js';

// Gives the seconds at which each tile of `before` starts to fade, and how
// long it all takes. A patch is one day's growth. The newest one goes first.
export function planFade(before, after) {
  const changing = new Set();
  for (const { x, z, stage, patch } of before.tiles.values()) {
    if (after.tileAt(x, z)?.stage !== stage) changing.add(patch);
  }
  const order = [...changing].sort((a, b) => b - a);
  const gap = Math.min(
    SHOW.patchGapSeconds, (SHOW.fadeSeconds - SHOW.patchFadeSeconds) / Math.max(1, order.length - 1));
  const starts = new Map(order.map((patch, i) => [patch, i * gap]));
  return {
    seconds: Math.max(0, order.length - 1) * gap + SHOW.patchFadeSeconds,
    startOf: ({ patch }) => starts.get(patch) ?? -1000, // unchanged: long since done
  };
}