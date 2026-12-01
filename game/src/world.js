// The garden state and every rule: planting, watering, harvesting, the
// shop, selling, and the end of a day (growth, moisture, seasons, withering).
// Pure logic — nothing here draws anything.
import {
  CROPS, DAYS_PER_SEASON, DRY_MOISTURE, GARDEN, GOAL_COINS, MOISTURE_LOSS_PER_DAY,
  SEASONS, START_COINS, TANK_MAX, TOOLS, WATER_PER_PLOT,
} from './config.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_COIN = 8;
export const EVENT_WITHER = 16;
export const EVENT_WIN = 32;

/** Season name for a 1-based day number (28-day year, 7 days a season). */
export function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}

/** Day inside its season, 1-based. */
export function dayInSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

/** Growth multiplier for a crop on a given day (1.5x in its favourite season). */
export function growthMultiplier(crop, day) {
  return crop.favSeason === seasonOf(day) ? 1.5 : 1;
}

/** Stage index 0..3 from growth progress 0..1. */
export function stageOf(progress) {
  if (progress >= 1) return 3;
  if (progress >= 0.6) return 2;
  if (progress >= 0.25) return 1;
  return 0;
}

export function cropById(id) {
  return CROPS.find((crop) => crop.id === id) ?? CROPS[0];
}

/** Plot rectangle (canvas coordinates) for a plot index 0..19. */
export function plotRect(index) {
  const row = Math.floor(index / GARDEN.cols);
  const col = index % GARDEN.cols;
  return {
    x: GARDEN.x + col * (GARDEN.plotW + GARDEN.gapX),
    y: GARDEN.y + row * (GARDEN.plotH + GARDEN.gapY),
    w: GARDEN.plotW,
    h: GARDEN.plotH,
  };
}

function emptyPlot() {
  return { crop: null, growth: 0, moisture: 55, dryDays: 0, withered: false, justWatered: 0 };
}

export function createWorld(random) {
  const state = {
    day: 1,
    coins: START_COINS,
    totalEarned: 0,
    water: TANK_MAX,
    seeds: { radish: 3, carrot: 2, tomato: 1, sunflower: 1, pumpkin: 0 },
    produce: { radish: 0, carrot: 0, tomato: 0, sunflower: 0, pumpkin: 0 },
    plots: [],
    tool: TOOLS.WATER,
    selectedSeed: 'radish',
    mouse: { x: 640, y: 380, inside: false },
    watering: null, // { plot, t } while droplets are falling
    summary: null, // last end-of-day report { grew, withered, harvested, earned, seasonChanged }
    message: 'Plant seeds, water them, harvest when ready!',
    won: false,
    over: false,
    muted: false,
  };

  function reset() {
    state.day = 1;
    state.coins = START_COINS;
    state.totalEarned = 0;
    state.water = TANK_MAX;
    state.seeds = { radish: 3, carrot: 2, tomato: 1, sunflower: 1, pumpkin: 0 };
    state.produce = { radish: 0, carrot: 0, tomato: 0, sunflower: 0, pumpkin: 0 };
    state.plots = Array.from({ length: GARDEN.rows * GARDEN.cols }, emptyPlot);
    state.tool = TOOLS.WATER;
    state.selectedSeed = 'radish';
    state.watering = null;
    state.summary = null;
    state.message = 'Plant seeds, water them, harvest when ready!';
    state.won = false;
    state.over = false;
  }

  reset();

  function plant(index) {
    const plot = state.plots[index];
    if (!plot || plot.crop) return 0;
    const crop = cropById(state.selectedSeed);
    if ((state.seeds[crop.id] ?? 0) <= 0) {
      state.message = `No ${crop.name} seeds left — buy more in the shop!`;
      return 0;
    }
    state.seeds[crop.id] -= 1;
    plot.crop = crop.id;
    plot.growth = 0;
    plot.dryDays = 0;
    plot.withered = false;
    plot.moisture = Math.max(plot.moisture, 45);
    state.message = `Planted ${crop.name}. Keep it watered!`;
    return EVENT_PLANT;
  }

  function water(index) {
    const plot = state.plots[index];
    if (!plot || !plot.crop || plot.withered) return 0;
    if (state.water < WATER_PER_PLOT) {
      state.message = 'Water tank empty — it refills each morning!';
      return 0;
    }
    state.water -= WATER_PER_PLOT;
    plot.moisture = Math.min(100, plot.moisture + 55);
    plot.justWatered = 1;
    state.watering = { plot: index, t: 0 };
    state.message = `Watered the ${cropById(plot.crop).name}.`;
    return EVENT_WATER;
  }

  function harvest(index) {
    const plot = state.plots[index];
    if (!plot || !plot.crop || plot.withered) return 0;
    const crop = cropById(plot.crop);
    if (plot.growth < crop.days) {
      state.message = `${crop.name} is not ready yet — wait for it to grow!`;
      return 0;
    }
    const bonus = crop.favSeason === seasonOf(state.day) ? 1 : 0;
    state.produce[crop.id] += 1 + bonus;
    plot.crop = null;
    plot.growth = 0;
    plot.dryDays = 0;
    state.message = bonus
      ? `Harvested ${crop.name} — season bonus! +2 produce.`
      : `Harvested ${crop.name}! Sell it in the shop panel.`;
    return EVENT_HARVEST;
  }

  function buySeed(cropId) {
    const crop = cropById(cropId);
    if (state.coins < crop.cost) {
      state.message = `Not enough coins for ${crop.name} seeds (${crop.cost} coins).`;
      return 0;
    }
    state.coins -= crop.cost;
    state.seeds[crop.id] += 1;
    state.message = `Bought 1 ${crop.name} seed for ${crop.cost} coins.`;
    return EVENT_COIN;
  }

  function sellAll() {
    let earned = 0;
    let count = 0;
    for (const crop of CROPS) {
      const n = state.produce[crop.id] ?? 0;
      if (n > 0) {
        earned += n * crop.sell;
        count += n;
        state.produce[crop.id] = 0;
      }
    }
    if (count === 0) {
      state.message = 'Nothing to sell yet — harvest some crops first!';
      return 0;
    }
    state.coins += earned;
    state.totalEarned += earned;
    state.message = `Sold ${count} produce for ${earned} coins!`;
    if (state.totalEarned >= GOAL_COINS) state.won = true;
    return EVENT_COIN | (state.won ? EVENT_WIN : 0);
  }

  /** Apply one plot's click: plant, water or harvest depending on the tool. */
  function actOnPlot(index) {
    if (state.tool === TOOLS.SEED) return plant(index);
    if (state.tool === TOOLS.WATER) return water(index);
    return harvest(index);
  }

  /** End the day: crops grow if watered, soil dries, dry crops wither. */
  function endDay() {
    let grew = 0;
    let withered = 0;
    let ready = 0;
    for (const plot of state.plots) {
      plot.justWatered = 0;
      if (!plot.crop || plot.withered) continue;
      const crop = cropById(plot.crop);
      if (plot.moisture >= DRY_MOISTURE) {
        plot.growth += growthMultiplier(crop, state.day);
        plot.dryDays = 0;
        grew += 1;
      } else {
        plot.dryDays += 1;
        if (plot.dryDays >= 2) {
          plot.withered = true;
          withered += 1;
        }
      }
      plot.moisture = Math.max(0, plot.moisture - MOISTURE_LOSS_PER_DAY - Math.floor(random() * 10));
      if (plot.crop && !plot.withered && plot.growth >= crop.days) ready += 1;
    }
    const oldSeason = seasonOf(state.day);
    state.day += 1;
    const seasonChanged = seasonOf(state.day) !== oldSeason;
    state.water = TANK_MAX; // the well refills overnight
    state.watering = null;
    state.summary = { grew, withered, ready, seasonChanged, day: state.day, season: seasonOf(state.day) };
    state.message = seasonChanged
      ? `A new season begins: ${seasonOf(state.day)}! Crops that love it grow faster.`
      : `Day ${state.day} — ${grew} crops grew, ${withered} withered, ${ready} ready to harvest.`;
    if (state.day > SEASONS.length * DAYS_PER_SEASON) {
      state.over = true;
      state.message = state.won
        ? 'Harvest Festival won! Sungarden is the finest garden in the valley.'
        : 'The year is over. The Harvest Festival judges your coins — play again!';
    }
    return { grew, withered, ready, seasonChanged };
  }

  /** Advance the watering droplet animation (called every frame). */
  function tick(dt) {
    if (state.watering) {
      state.watering.t += dt;
      if (state.watering.t > 0.9) state.watering = null;
    }
  }

  return {
    state,
    reset,
    plant,
    water,
    harvest,
    buySeed,
    sellAll,
    actOnPlot,
    endDay,
    tick,
  };
}
