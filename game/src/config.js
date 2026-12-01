// Sungarden tuning: every crop, season and number in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** Rows and columns of garden beds. */
export const GARDEN = { rows: 4, cols: 5, x: 24, y: 108, plotW: 152, plotH: 124, gapX: 10, gapY: 10 };

/** Right-hand panel (inventory, tools, shop) and bottom bar geometry. */
export const PANEL = { x: 844, y: 108, w: 412, h: 532 };
export const HUD = { height: 54 };
export const CALENDAR = { x: 24, y: 60, w: 1232, h: 40 };

/** One season lasts this many days; the year has four seasons. */
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_COLORS = ['#7ec850', '#f2b705', '#e07b39', '#7fb3d5'];

/** Coins to earn to win the Harvest Festival. */
export const GOAL_COINS = 500;
export const START_COINS = 40;
export const TANK_MAX = 100;
export const WATER_PER_PLOT = 5;

/** Moisture below this stalls growth; two dry days in a row wither a crop. */
export const DRY_MOISTURE = 25;
export const MOISTURE_LOSS_PER_DAY = 35;

/**
 * The five crops. days: days of watered growth to mature. water: extra
 * moisture a watering adds beyond the base. favSeason: the season that
 * grows it 1.5x and pays a +25% harvest bonus. sell: coins per harvest.
 */
export const CROPS = [
  { id: 'radish', name: 'Radish', short: 'Rad', cost: 3, days: 2, sell: 8, favSeason: 'Spring', leaf: '#3f9e4d', fruit: '#e23b3b', seed: '#f6d8d8' },
  { id: 'carrot', name: 'Carrot', short: 'Car', cost: 5, days: 3, sell: 14, favSeason: 'Spring', leaf: '#2f8f3a', fruit: '#f58220', seed: '#ffd9a0' },
  { id: 'tomato', name: 'Tomato', short: 'Tom', cost: 8, days: 4, sell: 22, favSeason: 'Summer', leaf: '#2e7d32', fruit: '#d92626', seed: '#ffc9c9' },
  { id: 'sunflower', name: 'Sunflower', short: 'Sun', cost: 10, days: 5, sell: 30, favSeason: 'Summer', leaf: '#3d8b40', fruit: '#f7c948', seed: '#8a6d3b' },
  { id: 'pumpkin', name: 'Pumpkin', short: 'Pum', cost: 14, days: 6, sell: 45, favSeason: 'Autumn', leaf: '#2f7d33', fruit: '#ef7d1a', seed: '#f2c14e' },
];

/** Growth stage names shown under each plot. */
export const STAGES = ['Seed', 'Sprout', 'Growing', 'Ready!'];

/** Tools the gardener can hold. */
export const TOOLS = { SEED: 'seed', WATER: 'water', HAND: 'hand' };

export const PALETTE = {
  skyTop: '#aee3f5',
  skyBottom: '#e8f7d9',
  grass: '#69b455',
  grassDark: '#4f9a3e',
  soil: '#7a4a2b',
  soilDark: '#5d3620',
  soilWet: '#4a2c17',
  bedEdge: '#a9713f',
  panel: '#fff8e7',
  panelEdge: '#c9a86a',
  ink: '#2e2a1e',
  muted: '#7a6a52',
  gold: '#f2b705',
  water: '#3aa7e0',
  red: '#d92626',
  green: '#2f8f3a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best festival score is kept between visits (this browser only). */
export const BEST_KEY = 'sungarden.best';
