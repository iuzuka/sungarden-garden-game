// Boot and the one loop: clicks and keys are resolved every frame, the
// world advances its animations, and the renderer paints what is there.
// The game moves between five screens: title, play, paused, win and over.
//
// ?seed=N fixes the garden's randomness. ?shot=start|play|harvest|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, CROPS, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COIN, EVENT_HARVEST, EVENT_PLANT, EVENT_WATER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_END_DAY, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, hitZones, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSounds } from './sounds.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSounds();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  // Keep painting every frame (not just twice): a window resize clears the
  // canvas, and the screenshot helper may resize the viewport after load,
  // so the frame must be repainted to survive it.
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted === 2) window.__shotReady = true;
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    sounds.unlock();
    announce('Playing Sungarden. Plant seeds, water them, harvest when ready.');
  }

  function finishYear() {
    screen = world.state.won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.totalEarned > best) {
      best = world.state.totalEarned;
      saveBest(best);
    }
    if (world.state.won) sounds.win();
    announce(world.state.message);
  }

  function playEventSound(events) {
    if (events & EVENT_PLANT) sounds.plant();
    else if (events & EVENT_WATER) sounds.water();
    else if (events & EVENT_HARVEST) sounds.harvest();
    else if (events & EVENT_COIN) sounds.coin();
    else if (events & EVENT_WIN) sounds.win();
  }

  /** Resolve one click: tools, seed rows, shop, sell, end day, or a bed. */
  function handleClick(x, y) {
    const state = world.state;
    const zones = hitZones(state);
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      return;
    }
    state.summary = null;
    for (const zone of zones.tools) {
      if (x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h) {
        state.tool = zone.tool;
        announce(`${zone.tool} selected.`);
        return;
      }
    }
    for (const zone of zones.seeds) {
      if (x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h) {
        const crop = CROPS.find((c) => c.id === zone.crop);
        // Clicking the Buy corner buys a seed; the rest of the row selects it.
        if (x >= zone.x + zone.w - 52) {
          playEventSound(world.buySeed(zone.crop));
        } else {
          state.selectedSeed = zone.crop;
          state.tool = TOOLS.SEED;
          announce(`${crop.name} seeds selected.`);
        }
        return;
      }
    }
    const sell = zones.sell;
    if (x >= sell.x && x <= sell.x + sell.w && y >= sell.y && y <= sell.y + sell.h) {
      playEventSound(world.sellAll());
      if (state.won) finishYear();
      return;
    }
    const end = zones.endDay;
    if (x >= end.x && x <= end.x + end.w && y >= end.y && y <= end.y + end.h) {
      world.endDay();
      sounds.coin();
      announce(state.message);
      if (state.over) finishYear();
      return;
    }
    for (let i = 0; i < zones.plots.length; i += 1) {
      const r = zones.plots[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const events = world.actOnPlot(i);
        if (events) playEventSound(events);
        else sounds.error();
        announce(state.message);
        return;
      }
    }
  }

  function handleActions() {
    const state = world.state;
    const actions = input.takeActions();
    const seedIndex = input.takeSeedIndex();
    const toolKey = input.takeToolKey();
    if (seedIndex >= 0 && seedIndex < CROPS.length) {
      state.selectedSeed = CROPS[seedIndex].id;
      state.tool = TOOLS.SEED;
      announce(`${CROPS[seedIndex].name} seeds selected.`);
    }
    if (toolKey) state.tool = toolKey;
    if (actions & ACTION_MUTE) {
      state.muted = !state.muted;
      sounds.setMuted(state.muted);
      announce(state.muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // Space both confirms and ends the day: a press that starts the game
    // must not also end day one, so the day only ends when play was already
    // running before this press.
    const wasPlaying = screen === SCREEN_PLAY && !(actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN));
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    }
    if (actions & ACTION_END_DAY && wasPlaying && screen === SCREEN_PLAY) {
      world.endDay();
      sounds.coin();
      announce(state.message);
      if (state.over) finishYear();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const state = world.state;
    state.mouse.x = input.mouse.x;
    state.mouse.y = input.mouse.y;
    state.mouse.inside = input.mouse.inside;
    for (const click of input.takeClicks()) {
      sounds.unlock();
      handleClick(click.x, click.y);
    }
    handleActions();
    world.tick(1 / 60);
    renderer.draw(state, screen, best);
    void now;
  }

  // Leaving the tab pauses a running game rather than letting a day pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sungarden. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
