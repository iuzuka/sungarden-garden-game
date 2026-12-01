// Keyboard and pointer input. One-shot presses (end day, pause, mute,
// tool and seed selection) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost or counted twice.
// Pointer moves track the mouse for the watering can in hand; clicks are
// reported with their canvas coordinates for the loop to resolve.
import { TOOLS } from './config.js';

export const ACTION_END_DAY = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_CONFIRM = 8;

const SEED_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 };

export function createInput(canvas) {
  let actions = 0;
  let seedIndex = -1;
  let toolKey = null;
  const clicks = [];
  const mouse = { x: 640, y: 380, inside: false };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_END_DAY | ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyW') toolKey = TOOLS.WATER;
    else if (event.code === 'KeyH') toolKey = TOOLS.HAND;
    else if (event.code === 'KeyS') toolKey = TOOLS.SEED;
    else if (SEED_KEYS[event.code] !== undefined) seedIndex = SEED_KEYS[event.code];
    else return;
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; });
  canvas.addEventListener('pointerdown', (event) => {
    clicks.push(toCanvas(event));
    event.preventDefault();
  });
  window.addEventListener('blur', () => { mouse.inside = false; });

  return {
    mouse,
    /** One-shot action flags since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Seed index (0..4) pressed since the last call, or -1. */
    takeSeedIndex() {
      const taken = seedIndex;
      seedIndex = -1;
      return taken;
    },
    /** Tool key pressed since the last call, or null. */
    takeToolKey() {
      const taken = toolKey;
      toolKey = null;
      return taken;
    },
    /** Click positions since the last call. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
