// The screenshot scenes behind ?shot=start|play|harvest|end. Each one plays
// the real rules forward from a fresh world with a deterministic seed, so the
// frame is what a real garden looks like and the same seed always gives the
// same frame. The autopilot plants a mix of crops, waters every bed, ends
// days, and harvests — the scenes differ only in how many days it plays and
// which tool it leaves in hand.
import { CROPS, TOOLS } from './config.js';
import { cropById, plotRect } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

/** Plant a spread of crops across the beds, rotating crop by plot. */
function plantSpread(world) {
  const state = world.state;
  for (let i = 0; i < state.plots.length; i += 1) {
    if (state.plots[i].crop) continue;
    const crop = CROPS[i % CROPS.length];
    state.selectedSeed = crop.id;
    state.tool = TOOLS.SEED;
    if ((state.seeds[crop.id] ?? 0) <= 0) {
      // Buy what the garden needs: the autopilot shops like a player would.
      while ((state.seeds[crop.id] ?? 0) <= 0 && state.coins >= crop.cost) world.buySeed(crop.id);
    }
    world.plant(i);
  }
}

/** Water every planted bed that still has water in the tank. */
function waterAll(world) {
  const state = world.state;
  state.tool = TOOLS.WATER;
  for (let i = 0; i < state.plots.length; i += 1) {
    if (state.plots[i].crop && !state.plots[i].withered) world.water(i);
  }
}

/** Harvest every mature crop and sell the produce. */
function harvestAll(world) {
  const state = world.state;
  state.tool = TOOLS.HAND;
  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];
    if (plot.crop && !plot.withered && plot.growth >= cropById(plot.crop).days) world.harvest(i);
  }
  world.sellAll();
}

/** Play `days` full days: plant, water, end the day, repeat. */
function playDays(world, days) {
  for (let d = 0; d < days; d += 1) {
    plantSpread(world);
    waterAll(world);
    world.endDay();
  }
}

/** Harvest two ripe beds and replant them fresh, so a scene also shows the seed stage. */
function replantFresh(world, plots) {
  const state = world.state;
  state.tool = TOOLS.HAND;
  for (const i of plots) {
    const plot = state.plots[i];
    if (plot.crop && !plot.withered && plot.growth >= cropById(plot.crop).days) world.harvest(i);
  }
  state.tool = TOOLS.SEED;
  state.selectedSeed = 'radish';
  for (const i of plots) {
    if ((state.seeds.radish ?? 0) <= 0 && state.coins >= 3) world.buySeed('radish');
    world.plant(i);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. start: a few days in, mixed growth stages, can in
 * hand. play: mid-watering with droplets. harvest: mature crops and a full
 * inventory. end: the last day of Spring turning to Summer, with the day
 * summary on screen.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  // The staged garden is a well-stocked one: the autopilot shops with a
  // full purse so every bed can be planted for the photo.
  state.coins = 400;
  state.mouse.inside = true;

  if (name === 'play') {
    playDays(world, 3);
    plantSpread(world);
    waterAll(world);
    // Leave the can tilted over a middle bed, droplets falling.
    state.tool = TOOLS.WATER;
    const mid = plotRect(7);
    state.mouse.x = mid.x + 40;
    state.mouse.y = mid.y + 10;
    state.watering = { plot: 7, t: 0.35 };
    state.summary = null;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'harvest') {
    playDays(world, 6);
    // Harvest most beds but leave a row of mature crops standing.
    state.tool = TOOLS.HAND;
    for (let i = 0; i < state.plots.length; i += 1) {
      const plot = state.plots[i];
      if (i % 5 === 4) continue; // last column stays ripe for the photo
      if (plot.crop && !plot.withered && plot.growth >= cropById(plot.crop).days) world.harvest(i);
    }
    // Replant the first column fresh so the seed stage shows too.
    replantFresh(world, [0, 5, 10, 15]);
    state.tool = TOOLS.HAND;
    // One harvest in progress: hand over a ripe pumpkin.
    const ripe = state.plots.findIndex((p) => p.crop === 'pumpkin' && p.growth >= 6);
    const target = ripe >= 0 ? ripe : 4;
    const r = plotRect(target);
    state.mouse.x = r.x + r.w / 2;
    state.mouse.y = r.y + r.h / 2;
    state.summary = null;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'end') {
    playDays(world, 6); // day 7: the last day of Spring
    plantSpread(world);
    waterAll(world);
    world.endDay(); // day 8: Summer begins, summary on screen
    state.tool = TOOLS.WATER;
    const mid = plotRect(12);
    state.mouse.x = mid.x + 60;
    state.mouse.y = mid.y + 20;
    const screen = state.won ? SCREEN_WIN : SCREEN_PLAY;
    return { screen, best: 0 };
  }

  // start (the cover): four days in — seeds, sprouts, growing and ready
  // crops side by side, can in hand over a bed.
  playDays(world, 4);
  replantFresh(world, [0, 5]);
  state.tool = TOOLS.WATER;
  const bed = plotRect(6);
  state.mouse.x = bed.x + 50;
  state.mouse.y = bed.y + 8;
  state.watering = { plot: 6, t: 0.2 };
  state.summary = null;
  return { screen: SCREEN_PLAY, best: 0 };
}
