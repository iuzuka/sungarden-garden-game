// All canvas drawing: sky and grass, the HUD, the season calendar, the
// garden beds with crops at every growth stage, the seed and harvest
// inventory, the tool belt with the watering can, the shop, and the
// title / pause / day-summary / festival overlays.
import {
  CALENDAR, CROPS, DAYS_PER_SEASON, FIELD, FONT, GARDEN, GOAL_COINS, HUD,
  PALETTE, PANEL, SEASON_COLORS, SEASONS, STAGES, TANK_MAX, TOOLS,
} from './config.js';
import { cropById, dayInSeason, plotRect, seasonOf, stageOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const DARK = PALETTE.ink;

/** Rounded-rectangle path helper. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = '600', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** A crop's little icon (leaf + fruit dot) used in lists and seed packets. */
export function drawCropIcon(ctx, crop, x, y, r) {
  ctx.fillStyle = crop.leaf;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.45, y - r * 0.5, r * 0.55, r * 0.35, -0.6, 0, Math.PI * 2);
  ctx.ellipse(x + r * 0.45, y - r * 0.5, r * 0.55, r * 0.35, 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = crop.fruit;
  ctx.beginPath();
  ctx.arc(x, y + r * 0.25, r * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

/** The watering can, drawn at (x, y) as its top-left, tilted when pouring. */
export function drawWateringCan(ctx, x, y, scale, tilt, pouring) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(tilt);
  // Body
  ctx.fillStyle = '#3f7fb5';
  ctx.beginPath();
  ctx.moveTo(6, 14);
  ctx.lineTo(46, 14);
  ctx.lineTo(42, 52);
  ctx.lineTo(10, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f6390';
  ctx.fillRect(6, 14, 40, 7);
  // Handle
  ctx.strokeStyle = '#2f6390';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(26, 12, 13, Math.PI, 0);
  ctx.stroke();
  // Spout (points left-down) with rose head
  ctx.strokeStyle = '#3f7fb5';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(8, 26);
  ctx.lineTo(-16, 36);
  ctx.stroke();
  ctx.fillStyle = '#2f6390';
  ctx.beginPath();
  ctx.arc(-18, 37, 6, 0, Math.PI * 2);
  ctx.fill();
  // Droplets
  if (pouring) {
    ctx.fillStyle = PALETTE.water;
    for (let i = 0; i < 6; i += 1) {
      const dx = -18 + (i % 3) * 7 - 4;
      const dy = 46 + Math.floor(i / 3) * 12;
      ctx.beginPath();
      ctx.ellipse(dx, dy, 2.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** One crop plant at its growth stage, centred at (cx, baseY). */
function drawCropPlant(ctx, crop, stage, cx, baseY, size) {
  const s = size / 64;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  if (stage === 0) {
    // Seeds: three dots pressed into the soil.
    ctx.fillStyle = crop.seed;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.arc(dx, -4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stage === 1) {
    // Sprout: a short stem with two leaves.
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -16);
    ctx.stroke();
    ctx.fillStyle = crop.leaf;
    ctx.beginPath();
    ctx.ellipse(-9, -14, 10, 5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(9, -14, 10, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (stage === 2) {
    // Growing: a bushy plant with small fruit buds.
    ctx.fillStyle = crop.leaf;
    for (const [dx, dy, r] of [[-14, -10, 11], [0, -18, 13], [14, -10, 11], [-7, -24, 10], [7, -24, 10]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = crop.fruit;
    for (const [dx, dy] of [[-8, -12], [8, -14]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Mature: the full plant with big fruit, ringed with a golden glow.
    ctx.strokeStyle = 'rgba(242,183,5,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -18, 30, 0, Math.PI * 2);
    ctx.stroke();
    if (crop.id === 'pumpkin') {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.ellipse(0, -8, 26, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c85f0e';
      ctx.lineWidth = 2;
      for (const dx of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.ellipse(dx, -8, 7, 18, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = crop.leaf;
      ctx.beginPath();
      ctx.ellipse(-16, -26, 12, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (crop.id === 'sunflower') {
      ctx.strokeStyle = crop.leaf;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.fillStyle = crop.fruit;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 20, -44 + Math.sin(a) * 20, 9, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#6b4423';
      ctx.beginPath();
      ctx.arc(0, -44, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (crop.id === 'tomato') {
      ctx.fillStyle = crop.leaf;
      for (const [dx, dy, r] of [[-13, -16, 11], [0, -24, 12], [13, -16, 11]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = crop.fruit;
      for (const [dx, dy] of [[-10, -10], [10, -12], [0, -20]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (crop.id === 'carrot') {
      ctx.fillStyle = crop.leaf;
      for (const a of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.ellipse(Math.sin(a) * 14, -22 - Math.cos(a) * 6, 5, 13, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.moveTo(-11, -8);
      ctx.lineTo(11, -8);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();
    } else {
      // Radish: a red root half-buried with a green top.
      ctx.fillStyle = crop.leaf;
      ctx.beginPath();
      ctx.ellipse(-8, -20, 10, 5, -0.5, 0, Math.PI * 2);
      ctx.ellipse(8, -20, 10, 5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(0, -6, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-4, 2);
      ctx.lineTo(4, 2);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** One garden bed: soil, moisture bar, crop, stage label. */
function drawPlot(ctx, state, index) {
  const plot = state.plots[index];
  const r = plotRect(index);
  const wet = plot.moisture >= 25;
  ctx.fillStyle = PALETTE.bedEdge;
  roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
  ctx.fill();
  ctx.fillStyle = plot.withered ? '#8a7a5a' : wet ? PALETTE.soilWet : PALETTE.soil;
  roundRect(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fill();
  // Soil furrows
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(r.x + 8, r.y + (r.h / 4) * i);
    ctx.lineTo(r.x + r.w - 8, r.y + (r.h / 4) * i);
    ctx.stroke();
  }
  if (plot.crop) {
    const crop = cropById(plot.crop);
    if (plot.withered) {
      ctx.strokeStyle = '#5a4a30';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(r.x + r.w / 2 - 12, r.y + r.h - 34);
      ctx.lineTo(r.x + r.w / 2, r.y + r.h - 58);
      ctx.lineTo(r.x + r.w / 2 + 12, r.y + r.h - 34);
      ctx.stroke();
      text(ctx, 'Withered', r.x + r.w / 2, r.y + r.h - 16, 13, '#f5e6c8', '700', 'center');
    } else {
      const progress = Math.min(1, plot.growth / crop.days);
      drawCropPlant(ctx, crop, stageOf(progress), r.x + r.w / 2, r.y + r.h - 30, 62);
      const stage = STAGES[stageOf(progress)];
      const labelColor = stage === 'Ready!' ? '#ffe066' : '#f5e6c8';
      text(ctx, `${crop.name} · ${stage}`, r.x + r.w / 2, r.y + r.h - 14, 13, labelColor, '700', 'center');
      if (stage === 'Ready!') {
        ctx.strokeStyle = 'rgba(255,224,102,0.9)';
        ctx.lineWidth = 2;
        roundRect(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 8);
        ctx.stroke();
      }
    }
  } else {
    text(ctx, 'Empty bed', r.x + r.w / 2, r.y + r.h / 2 - 8, 13, 'rgba(245,230,200,0.55)', '600', 'center');
    text(ctx, 'click to plant', r.x + r.w / 2, r.y + r.h / 2 + 12, 12, 'rgba(245,230,200,0.45)', '500', 'center');
  }
  // Moisture bar
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, r.x + 8, r.y + 6, r.w - 16, 7, 3);
  ctx.fill();
  ctx.fillStyle = plot.moisture >= 25 ? PALETTE.water : '#e07b39';
  roundRect(ctx, r.x + 8, r.y + 6, (r.w - 16) * (plot.moisture / 100), 7, 3);
  ctx.fill();
}

function drawSkyAndGrass(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyBottom);
  sky.addColorStop(0.55, PALETTE.grass);
  sky.addColorStop(1, PALETTE.grassDark);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Sun
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1180, 34, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,217,77,0.35)';
  ctx.beginPath();
  ctx.arc(1180, 34, 32, 0, Math.PI * 2);
  ctx.fill();
  // Clouds
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[180, 30, 1], [520, 22, 0.8], [860, 34, 0.9]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22 * s, cy + 3, 24 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, state, best) {
  ctx.fillStyle = '#2e4a22';
  ctx.fillRect(0, 0, FIELD.width, HUD.height);
  text(ctx, '🌻 SUNGARDEN', 24, 28, 26, '#ffe066', '800');
  text(ctx, `Day ${state.day} · ${seasonOf(state.day)}`, 300, 28, 19, '#eef7df', '700');
  // Coins
  ctx.fillStyle = '#fff8e7';
  roundRect(ctx, 520, 10, 150, 34, 17);
  ctx.fill();
  text(ctx, `🪙 ${state.coins} coins`, 595, 28, 18, '#8a5a00', '800', 'center');
  // Goal progress
  const goalW = 220;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, 690, 16, goalW, 22, 11);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, 690, 16, goalW * Math.min(1, state.totalEarned / GOAL_COINS), 22, 11);
  ctx.fill();
  text(ctx, `Festival goal ${state.totalEarned}/${GOAL_COINS}`, 800, 28, 14, '#fff', '700', 'center');
  // Water tank
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, 930, 16, 130, 22, 11);
  ctx.fill();
  ctx.fillStyle = PALETTE.water;
  roundRect(ctx, 930, 16, 130 * (state.water / TANK_MAX), 22, 11);
  ctx.fill();
  text(ctx, `💧 ${state.water}/${TANK_MAX}`, 995, 28, 14, '#fff', '700', 'center');
  text(ctx, state.muted ? '🔇 M to unmute' : '🔊 M to mute', 1090, 28, 14, '#cfe8c0', '600');
  if (best > 0) text(ctx, `Best ${best}`, 1220, 28, 14, '#cfe8c0', '600', 'right');
}

function drawCalendar(ctx, state) {
  ctx.fillStyle = 'rgba(255,248,231,0.95)';
  roundRect(ctx, CALENDAR.x, CALENDAR.y, CALENDAR.w, CALENDAR.h, 8);
  ctx.fill();
  text(ctx, 'SEASON CALENDAR', CALENDAR.x + 10, CALENDAR.y + 20, 13, PALETTE.muted, '800');
  const labelW = 150;
  const cellW = (CALENDAR.w - labelW - 10) / (SEASONS.length * DAYS_PER_SEASON);
  const cellH = 20;
  const cellY = CALENDAR.y + 16;
  for (let s = 0; s < SEASONS.length; s += 1) {
    const seasonX = CALENDAR.x + labelW + s * DAYS_PER_SEASON * cellW;
    text(ctx, SEASONS[s].toUpperCase(), seasonX + (DAYS_PER_SEASON * cellW) / 2, CALENDAR.y + 9, 10, SEASON_COLORS[s] === '#f2b705' ? '#a67c00' : DARK, '800', 'center');
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      const dayNum = s * DAYS_PER_SEASON + d + 1;
      const x = seasonX + d * cellW;
      const isCurrent = dayNum === state.day;
      const isPast = dayNum < state.day;
      ctx.fillStyle = isCurrent ? PALETTE.gold : isPast ? SEASON_COLORS[s] : '#e8ddc0';
      roundRect(ctx, x + 1, cellY, cellW - 2, cellH, 4);
      ctx.fill();
      if (isCurrent) {
        ctx.strokeStyle = '#8a5a00';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 1, cellY, cellW - 2, cellH, 4);
        ctx.stroke();
      }
      text(ctx, String(dayNum), x + cellW / 2, cellY + cellH / 2 + 1, 12, isCurrent ? '#5a3d00' : '#4a3f2a', '700', 'center');
    }
  }
}

/** Rects the loop uses for clicks: tools, seed rows, shop, sell, end day. */
export function hitZones(state) {
  const zones = { plots: [], tools: [], seeds: [], sell: null, endDay: null };
  for (let i = 0; i < state.plots.length; i += 1) zones.plots.push(plotRect(i));
  // Tool belt row inside the panel (y 150..196)
  const toolW = 124;
  const toolNames = [TOOLS.WATER, TOOLS.SEED, TOOLS.HAND];
  toolNames.forEach((tool, i) => {
    zones.tools.push({ tool, x: PANEL.x + 12 + i * (toolW + 8), y: 150, w: toolW, h: 46 });
  });
  // Seed rows (y 250..470, one per crop)
  CROPS.forEach((crop, i) => {
    zones.seeds.push({ crop: crop.id, x: PANEL.x + 12, y: 250 + i * 44, w: PANEL.w - 24, h: 40 });
  });
  zones.sell = { x: PANEL.x + 12, y: 592, w: PANEL.w - 24, h: 36 };
  zones.endDay = { x: 24, y: 652, w: 200, h: 52 };
  return zones;
}

function drawPanel(ctx, state) {
  const zones = hitZones(state);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.stroke();
  text(ctx, 'GARDENER\'S TOOLS', PANEL.x + 16, PANEL.y + 18, 14, PALETTE.muted, '800');
  const toolLabels = { [TOOLS.WATER]: '💧 Watering Can (W)', [TOOLS.SEED]: '🌱 Seed Packet (S)', [TOOLS.HAND]: '✋ Harvest Hand (H)' };
  zones.tools.forEach((zone) => {
    const selected = state.tool === zone.tool;
    ctx.fillStyle = selected ? '#ffe9a8' : '#f0e4c8';
    roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 8);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#c98a12';
      ctx.lineWidth = 2;
      roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 8);
      ctx.stroke();
    }
    text(ctx, toolLabels[zone.tool], zone.x + zone.w / 2, zone.y + 23, 12, DARK, selected ? '800' : '600', 'center');
  });
  text(ctx, state.tool === TOOLS.WATER ? 'Watering can in hand — click a bed to water it' : state.tool === TOOLS.SEED ? 'Seed packet in hand — click a bed to plant' : 'Harvest hand ready — click a ripe crop to pick it', PANEL.x + 16, PANEL.y + 112, 13, '#8a5a00', '700');

  // Seed + harvest inventory
  text(ctx, 'SEED & HARVEST INVENTORY', PANEL.x + 16, PANEL.y + 132, 14, PALETTE.muted, '800');
  CROPS.forEach((crop, i) => {
    const zone = zones.seeds[i];
    const selected = state.tool === TOOLS.SEED && state.selectedSeed === crop.id;
    ctx.fillStyle = selected ? '#e3f2d9' : i % 2 ? '#fbf3dd' : '#fff8e7';
    roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 6);
    ctx.fill();
    drawCropIcon(ctx, crop, zone.x + 18, zone.y + 20, 11);
    const favMark = crop.favSeason === seasonOf(state.day) ? ' ★ loves this season' : '';
    text(ctx, crop.name + favMark, zone.x + 36, zone.y + 13, 14, DARK, '700');
    text(ctx, `${crop.days}d to grow · ${crop.cost}c a seed · sells ${crop.sell}c`, zone.x + 36, zone.y + 30, 11, PALETTE.muted, '600');
    text(ctx, `Seeds ${state.seeds[crop.id] ?? 0}`, zone.x + zone.w - 108, zone.y + 13, 13, DARK, '700', 'center');
    text(ctx, `Harvest ${state.produce[crop.id] ?? 0}`, zone.x + zone.w - 108, zone.y + 30, 11, '#2f7d33', '700', 'center');
    // Buy button
    ctx.fillStyle = state.coins >= crop.cost ? '#2f8f3a' : '#b0a58c';
    roundRect(ctx, zone.x + zone.w - 52, zone.y + 8, 44, 24, 6);
    ctx.fill();
    text(ctx, `Buy ${crop.cost}c`, zone.x + zone.w - 30, zone.y + 21, 11, '#fff', '800', 'center');
  });
  // Sell all
  const sell = zones.sell;
  const harvestTotal = CROPS.reduce((sum, c) => sum + (state.produce[c.id] ?? 0) * c.sell, 0);
  ctx.fillStyle = harvestTotal > 0 ? '#c98a12' : '#b0a58c';
  roundRect(ctx, sell.x, sell.y, sell.w, sell.h, 8);
  ctx.fill();
  text(ctx, harvestTotal > 0 ? `SELL ALL HARVEST — ${harvestTotal} coins` : 'SELL ALL HARVEST — nothing picked yet', sell.x + sell.w / 2, sell.y + 19, 14, '#fff', '800', 'center');
}

function drawBottomBar(ctx, state) {
  // End Day button
  const zones = hitZones(state);
  const b = zones.endDay;
  ctx.fillStyle = '#2f6390';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  text(ctx, '🌙 END DAY', b.x + b.w / 2, b.y + 20, 17, '#fff', '800', 'center');
  text(ctx, '(Space)', b.x + b.w / 2, b.y + 40, 12, '#cfe3f5', '600', 'center');
  text(ctx, state.message, 240, 678, 15, '#fff', '600');
  text(ctx, 'Keys: 1-5 seeds · W water · S seeds · H harvest · Space end day · P pause · M mute', 240, 700, 12, 'rgba(255,255,255,0.75)', '500');
}

function drawCanInHand(ctx, state) {
  if (!state.mouse.inside) return;
  const pouring = state.watering !== null;
  const tilt = state.tool === TOOLS.WATER ? (pouring ? 0.5 : 0.15) : 0;
  if (state.tool === TOOLS.WATER) {
    drawWateringCan(ctx, state.mouse.x - 8, state.mouse.y - 18, 1.15, tilt, pouring);
  } else if (state.tool === TOOLS.SEED) {
    const crop = cropById(state.selectedSeed);
    ctx.fillStyle = '#fff8e7';
    roundRect(ctx, state.mouse.x - 22, state.mouse.y - 26, 44, 52, 6);
    ctx.fill();
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    roundRect(ctx, state.mouse.x - 22, state.mouse.y - 26, 44, 52, 6);
    ctx.stroke();
    drawCropIcon(ctx, crop, state.mouse.x, state.mouse.y - 4, 13);
    text(ctx, crop.short, state.mouse.x, state.mouse.y + 16, 11, DARK, '800', 'center');
  } else {
    // Open hand
    ctx.fillStyle = 'rgba(255,248,231,0.9)';
    ctx.beginPath();
    ctx.arc(state.mouse.x, state.mouse.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.mouse.x, state.mouse.y, 16, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, '✋', state.mouse.x, state.mouse.y + 1, 16, DARK, '700', 'center');
  }
  // Droplets from the can onto the plot below while watering
  if (pouring && state.watering) {
    const r = plotRect(state.watering.plot);
    ctx.fillStyle = 'rgba(58,167,224,0.85)';
    for (let i = 0; i < 8; i += 1) {
      const dx = r.x + 20 + ((i * 37) % (r.w - 40));
      const dy = r.y + 30 + ((state.watering.t * 220 + i * 23) % 60);
      ctx.beginPath();
      ctx.ellipse(dx, dy, 2.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDaySummary(ctx, state) {
  const s = state.summary;
  if (!s || s.day !== state.day) return;
  const x = 180;
  const y = 240;
  const w = 560;
  const h = 150;
  ctx.fillStyle = 'rgba(46,42,30,0.92)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  text(ctx, s.seasonChanged ? `🌸 A new season: ${s.season}!` : `☀️ Day ${s.day} — ${s.season}`, x + w / 2, y + 30, 22, '#ffe066', '800', 'center');
  text(ctx, `${s.grew} crops grew · ${s.withered} withered · ${s.ready} ready to harvest`, x + w / 2, y + 66, 16, '#fff', '600', 'center');
  text(ctx, s.seasonChanged ? 'Crops that love this season grow 1.5x faster!' : 'Water the dry beds before they wither.', x + w / 2, y + 96, 14, '#cfe8c0', '600', 'center');
  text(ctx, 'Click anywhere to keep gardening', x + w / 2, y + 124, 13, 'rgba(255,255,255,0.7)', '500', 'center');
}

function drawOverlay(ctx, title, lines, button) {
  ctx.fillStyle = 'rgba(20,30,16,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const w = 640;
  const h = 300;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  ctx.fillStyle = '#fff8e7';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();
  text(ctx, title, x + w / 2, y + 52, 34, '#2e4a22', '800', 'center');
  lines.forEach((line, i) => text(ctx, line, x + w / 2, y + 104 + i * 30, 16, DARK, '600', 'center'));
  text(ctx, button, x + w / 2, y + h - 40, 16, '#8a5a00', '800', 'center');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = { x: 1, y: 1 };
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale.x = canvas.clientWidth / FIELD.width || 1;
    scale.y = canvas.clientHeight / FIELD.height || 1;
  }
  resize();
  window.addEventListener('resize', resize);

  return {
    /** Paint the whole game for a screen: title, play, paused, over, win. */
    draw(state, screen, best) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      drawSkyAndGrass(ctx);
      drawHud(ctx, state, best);
      drawCalendar(ctx, state);
      for (let i = 0; i < state.plots.length; i += 1) drawPlot(ctx, state, i);
      drawPanel(ctx, state);
      drawBottomBar(ctx, state);
      drawDaySummary(ctx, state);
      if (screen === SCREEN_PLAY) drawCanInHand(ctx, state);
      if (screen === SCREEN_TITLE) {
        drawOverlay(ctx, '🌻 SUNGARDEN', [
          'Grow a garden through four seasons!',
          'Plant seeds · water the beds · harvest when ready',
          'Sell your harvest and reach 500 coins for the festival.',
          `Day ${dayInSeason(state.day)} of ${seasonOf(state.day)} — Radish loves Spring!`,
        ], 'Click or press Space to start gardening');
      } else if (screen === SCREEN_PAUSED) {
        drawOverlay(ctx, 'Paused', ['The garden waits for you.', 'Press P or Space to keep gardening.'], 'Paused — press P to resume');
      } else if (screen === SCREEN_WIN) {
        drawOverlay(ctx, '🏆 Harvest Festival!', [
          `You earned ${state.totalEarned} coins — the finest garden in the valley!`,
          'Every season rewarded a different crop. Well grown!',
        ], 'Click or press Space to garden again');
      } else if (screen === SCREEN_OVER) {
        drawOverlay(ctx, 'The Year Is Over', [
          `You earned ${state.totalEarned} coins of the ${GOAL_COINS}-coin festival goal.`,
          'Plant faster, water every day, and mind the seasons!',
        ], 'Click or press Space to start a new year');
      }
    },
  };
}
