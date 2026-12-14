// render.js — all canvas art for Ashen Banner: painted terrain,
// distinct unit silhouettes, movement/attack overlays that never hide
// the board, the forecast panel, turn-order strip, log and screens.

import { CLASSES, MAPS, TERRAIN, VIEW } from './config.js';
import { key, manhattan, rangeTiles, terrainAt, tileCentre, unitAt } from './board.js';
import { forecastAttack, specialRange, specialTargets } from './combat.js';
import { tileHash } from './random.js';

const GOLD = '#e8b64c';
const PARCH = '#f2e6c9';
const INK = '#141a22';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,32,44,0.94)') {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = PARCH, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 4) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color);
  return cy;
}

export function registerButton(state, ctx, id, x, y, w, h, label, opts = {}) {
  const hovered = state.mouse.x >= x && state.mouse.x <= x + w
    && state.mouse.y >= y && state.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = disabled ? 'rgba(60,68,80,0.85)'
    : opts.primary ? (hovered ? '#f0c35e' : GOLD)
    : hovered ? 'rgba(84,102,128,0.95)' : 'rgba(44,56,74,0.95)';
  ctx.fill();
  ctx.strokeStyle = opts.active ? '#7fd08a' : 'rgba(232,182,76,0.7)';
  ctx.lineWidth = opts.active ? 2.5 : 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 15,
    disabled ? '#8b95a5' : opts.primary ? INK : PARCH, 'center', '700');
  state.buttons.push({ id, x, y, w, h, disabled });
}

// ---------- terrain ----------

function drawTerrainTile(ctx, state, x, y) {
  const px = VIEW.boardX + x * VIEW.tile;
  const py = VIEW.boardY + y * VIEW.tile;
  const t = VIEW.tile;
  const ch = state.map.terrain[y][x];
  const h1 = tileHash(x, y, 1);
  const h2 = tileHash(x, y, 2);
  const checker = (x + y) % 2 === 0;

  let base = checker ? '#5d7d43' : '#55753e';
  if (ch === 'F') base = checker ? '#3f6038' : '#3a5a34';
  if (ch === 'H') base = checker ? '#8a7a4d' : '#827146';
  if (ch === 'M') base = checker ? '#5e6e4a' : '#576847';
  if (ch === 'W') base = checker ? '#2e5f7a' : '#2a5872';
  if (ch === 'R' || ch === 'S') base = checker ? '#7d7466' : '#756c5e';
  if (ch === 'B') base = '#8a6a44';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, t, t);

  // painterly patches
  ctx.fillStyle = 'rgba(255,255,220,0.05)';
  ctx.beginPath();
  ctx.ellipse(px + 12 + h1 * 36, py + 12 + h2 * 36, 16, 8, h1 * 3, 0, Math.PI * 2);
  ctx.fill();

  if (ch === '.' || ch === 'M') {
    ctx.strokeStyle = ch === 'M' ? '#7d8f57' : '#6f9a4e';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + tileHash(x, y, 10 + i) * 44;
      const gy = py + 14 + tileHash(x, y, 20 + i) * 38;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 7);
      ctx.stroke();
    }
  }
  if (ch === 'M') {
    ctx.fillStyle = 'rgba(70,110,120,0.55)';
    ctx.beginPath();
    ctx.ellipse(px + 20 + h1 * 20, py + 34, 15, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(px + 40, py + 16 + h2 * 10, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#93a86a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rx = px + 12 + i * 16 + h1 * 6;
      ctx.beginPath();
      ctx.moveTo(rx, py + 52);
      ctx.quadraticCurveTo(rx + 3, py + 34, rx - 2, py + 20);
      ctx.stroke();
      ctx.fillStyle = '#b8a86a';
      ctx.fillRect(rx - 4, py + 16, 4, 9);
    }
  }
  if (ch === 'F') {
    const trees = [[18, 38, 1], [40, 30, 0.85], [29, 48, 0.7]];
    for (const [tx, ty, s] of trees) {
      const cx = px + tx + (h1 - 0.5) * 6;
      const cy = py + ty;
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(cx - 2, cy - 4, 4, 9);
      for (let layer = 0; layer < 3; layer++) {
        const w = (22 - layer * 5) * s;
        const top = cy - 8 - layer * 10 * s;
        ctx.fillStyle = ['#2c4f2e', '#35603a', '#40734a'][layer];
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, top + 12 * s);
        ctx.lineTo(cx, top - 8 * s);
        ctx.lineTo(cx + w / 2, top + 12 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  if (ch === 'H') {
    ctx.strokeStyle = 'rgba(70,56,30,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 30, py + 46, 24 - i * 7, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#9c8a5e';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 48); ctx.lineTo(px + 24, py + 34); ctx.lineTo(px + 34, py + 48);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b3a075';
    ctx.beginPath();
    ctx.moveTo(px + 36, py + 50); ctx.lineTo(px + 44, py + 40); ctx.lineTo(px + 52, py + 50);
    ctx.closePath(); ctx.fill();
    text(ctx, '▲', px + 50, py + 12, 11, 'rgba(242,230,201,0.8)', 'center', '700');
  }
  if (ch === 'W') {
    ctx.strokeStyle = 'rgba(190,225,240,0.5)';
    ctx.lineWidth = 2;
    const phase = state.frozen ? 0 : Math.sin(state.t * 1.6 + x + y) * 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 16;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 18, wy - 4 + phase, px + 30, wy);
      ctx.quadraticCurveTo(px + 42, wy + 4 - phase, px + 54, wy);
      ctx.stroke();
    }
  }
  if (ch === 'B') {
    ctx.fillStyle = '#2e5f7a';
    ctx.fillRect(px, py, t, 7);
    ctx.fillRect(px, py + t - 7, t, 7);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#96754e' : '#84643f';
      ctx.fillRect(px + 3 + i * 11, py + 8, 9, t - 16);
    }
    ctx.strokeStyle = '#5e452a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 8, t - 4, t - 16);
  }
  if (ch === 'R' || ch === 'S') {
    ctx.strokeStyle = 'rgba(50,44,36,0.4)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 6, py + 6, t - 12, t - 12);
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 30); ctx.lineTo(px + 54, py + 30);
    ctx.moveTo(px + 30, py + 6); ctx.lineTo(px + 30, py + 54);
    ctx.stroke();
    // broken pillars
    for (const [cx, hgt] of [[16, 26], [45, 18]]) {
      ctx.fillStyle = '#a89c88';
      ctx.fillRect(px + cx - 5, py + 48 - hgt, 10, hgt);
      ctx.fillStyle = '#bfb39c';
      ctx.fillRect(px + cx - 7, py + 44 - hgt, 14, 5);
      ctx.fillRect(px + cx - 7, py + 46, 14, 5);
    }
    if (ch === 'S') {
      const flicker = state.frozen ? 1 : 1 + Math.sin(state.t * 7 + x) * 0.12;
      ctx.fillStyle = '#ff8a3c';
      ctx.beginPath();
      ctx.ellipse(px + 30, py + 26, 7 * flicker, 13 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.ellipse(px + 30, py + 30, 3.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5e5346';
      ctx.fillRect(px + 20, py + 38, 20, 8);
    }
  }
  ctx.strokeStyle = 'rgba(16,24,18,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

// ---------- unit figures ----------

export function drawUnitFigure(ctx, cls, cx, cy, scale = 1, opts = {}) {
  const c = CLASSES[cls];
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (opts.dim) ctx.globalAlpha = 0.55;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 20, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (cls === 'hound') {
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.ellipse(-2, 6, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.ellipse(-3, 3, 17, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    // thorn spikes
    ctx.fillStyle = '#5e4a1e';
    for (let i = 0; i < 5; i++) {
      const sx = -16 + i * 7;
      ctx.beginPath();
      ctx.moveTo(sx, -3); ctx.lineTo(sx + 3, -13 - (i % 2) * 3); ctx.lineTo(sx + 6, -3);
      ctx.closePath(); ctx.fill();
    }
    // head, snout, ears, legs, tail
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(16, -2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, -2); ctx.lineTo(30, 2); ctx.lineTo(20, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(11, -8); ctx.lineTo(14, -17); ctx.lineTo(18, -8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(24, 3); ctx.lineTo(26, 8); ctx.lineTo(28, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a1208';
    ctx.beginPath(); ctx.arc(18, -4, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 4;
    for (const lx of [-13, -6, 8, 14]) {
      ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx - 1, 20); ctx.stroke();
    }
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-19, 2); ctx.quadraticCurveTo(-27, -4, -25, -13); ctx.stroke();
    ctx.restore();
    return;
  }

  const bulky = cls === 'brute' || cls === 'captain' || cls === 'knight';
  const bodyW = bulky ? 17 : 13;
  // cape / cloak
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(-bodyW, 20);
  ctx.quadraticCurveTo(-bodyW - 3, -2, -8, -12);
  ctx.lineTo(8, -12);
  ctx.quadraticCurveTo(bodyW + 3, -2, bodyW, 20);
  ctx.closePath();
  ctx.fill();
  // torso armour / robe
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(-bodyW + 3, 19);
  ctx.quadraticCurveTo(-bodyW + 1, -4, -7, -11);
  ctx.lineTo(7, -11);
  ctx.quadraticCurveTo(bodyW - 1, -4, bodyW - 3, 19);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-bodyW + 3, 8, (bodyW - 3) * 2, 4);
  // head
  ctx.fillStyle = cls === 'cultist' ? '#e8dcc8' : '#e8c39a';
  ctx.beginPath(); ctx.arc(0, -18, 8.5, 0, Math.PI * 2); ctx.fill();

  if (cls === 'knight') {
    ctx.fillStyle = '#c8ccd4'; // helm
    ctx.beginPath(); ctx.arc(0, -20, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9, -20, 18, 4);
    ctx.fillStyle = GOLD; // plume
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(10, -26, 8, -18); ctx.lineTo(1, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a4a6e'; // shield
    ctx.beginPath();
    ctx.moveTo(-19, -6); ctx.lineTo(-8, -9); ctx.lineTo(-8, 6);
    ctx.quadraticCurveTo(-13, 14, -19, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '✦', -13.5, 0, 11, GOLD, 'center', '700');
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.4; // sword
    ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(23, -14); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(15, 6); ctx.stroke();
  } else if (cls === 'scout') {
    ctx.fillStyle = c.dark; // hood
    ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, -19); ctx.lineTo(0, -31); ctx.lineTo(10, -19); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5228'; ctx.lineWidth = 3; // longbow
    ctx.beginPath(); ctx.arc(13, -2, 17, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(24.5, -15.5); ctx.lineTo(24.5, 11.5); ctx.stroke();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(26, -2); ctx.stroke();
  } else if (cls === 'adept') {
    ctx.fillStyle = c.dark; // tall hat
    ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(3, -40); ctx.lineTo(11, -22); ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, -24, 24, 4);
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3.4; // staff
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(17, -20); ctx.stroke();
    const flicker = opts.frozen ? 1 : 1 + Math.sin((opts.t || 0) * 8) * 0.15;
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath(); ctx.ellipse(17, -26, 6 * flicker, 10 * flicker, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.ellipse(17, -23, 3, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'medic') {
    ctx.fillStyle = '#f6f0dd'; // cap
    ctx.beginPath(); ctx.arc(0, -20, 9.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10, -21, 20, 4);
    ctx.fillStyle = '#c94a4a';
    ctx.fillRect(-2, -28, 4, 9); ctx.fillRect(-4.5, -25.5, 9, 4);
    ctx.fillStyle = '#8a6a3a'; // satchel
    rr(ctx, -19, 2, 13, 12, 3); ctx.fill();
    ctx.fillStyle = '#f6f0dd';
    ctx.fillRect(-14.5, 4.5, 4, 7); ctx.fillRect(-16, 6, 7, 4);
    ctx.strokeStyle = '#7a5228'; ctx.lineWidth = 2.4; // sling
    ctx.beginPath(); ctx.arc(15, -4, 8, -0.6, 2.4); ctx.stroke();
  } else if (cls === 'runner') {
    ctx.fillStyle = c.dark; // headband + tail
    ctx.fillRect(-9, -24, 18, 5);
    ctx.beginPath(); ctx.moveTo(-9, -22); ctx.lineTo(-18, -14); ctx.lineTo(-9, -16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 3.2; // pike
    ctx.beginPath(); ctx.moveTo(10, 20); ctx.lineTo(20, -26); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(20, -34); ctx.lineTo(16.5, -24); ctx.lineTo(23.5, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e04a3a'; // pennant
    ctx.beginPath(); ctx.moveTo(19, -24); ctx.lineTo(29, -20); ctx.lineTo(19, -16); ctx.closePath(); ctx.fill();
  } else if (cls === 'brute') {
    ctx.fillStyle = '#d8cbb2'; // horns
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 7, -24);
      ctx.quadraticCurveTo(dir * 17, -28, dir * 16, -17);
      ctx.quadraticCurveTo(dir * 11, -20, dir * 7, -19);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3a2a20'; // jaw mask
    ctx.fillRect(-7, -15, 14, 6);
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 4.4; // maul
    ctx.beginPath(); ctx.moveTo(13, 12); ctx.lineTo(22, -12); ctx.stroke();
    ctx.fillStyle = '#5e4a38';
    rr(ctx, 14, -24, 17, 14, 4); ctx.fill();
    ctx.strokeStyle = '#3a2c20'; ctx.lineWidth = 2; ctx.stroke();
  } else if (cls === 'archer') {
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(0, -32); ctx.lineTo(10, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c2138'; // mask
    ctx.fillRect(-7, -17, 14, 7);
    ctx.strokeStyle = '#4a3670'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(13, -2, 16, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(23.5, -14.5); ctx.lineTo(23.5, 10.5); ctx.stroke();
  } else if (cls === 'cultist') {
    ctx.fillStyle = c.dark; // pointed cowl
    ctx.beginPath(); ctx.moveTo(-10, -16); ctx.lineTo(0, -38); ctx.lineTo(10, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f0e6d2'; // mask
    ctx.beginPath(); ctx.ellipse(0, -17, 6.5, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1208';
    ctx.beginPath(); ctx.arc(-2.6, -19, 1.5, 0, Math.PI * 2); ctx.arc(2.6, -19, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a7a4a'; ctx.lineWidth = 2; // censer chain
    ctx.beginPath(); ctx.moveTo(11, -4); ctx.lineTo(19, 8); ctx.stroke();
    ctx.fillStyle = '#c9a24d';
    ctx.beginPath(); ctx.arc(20, 12, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath(); ctx.arc(20, 12, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'lancer') {
    ctx.fillStyle = '#9aa4ae'; // helm crest
    ctx.beginPath(); ctx.arc(0, -20, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c.color;
    ctx.fillRect(-2, -33, 4, 9);
    ctx.strokeStyle = '#6e5a38'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(11, 20); ctx.lineTo(19, -24); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(19, -32); ctx.lineTo(15.5, -22); ctx.lineTo(22.5, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.dark; // round shield
    ctx.beginPath(); ctx.arc(-14, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.color; ctx.lineWidth = 2.4; ctx.stroke();
  } else if (cls === 'captain') {
    ctx.fillStyle = '#2c2c34'; // horned helm
    ctx.beginPath(); ctx.arc(0, -20, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10, -20, 20, 5);
    ctx.fillStyle = '#d8cbb2';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 9, -24);
      ctx.quadraticCurveTo(dir * 20, -30, dir * 19, -16);
      ctx.quadraticCurveTo(dir * 13, -20, dir * 9, -18);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ff5a3c'; // ember eyes slit
    ctx.fillRect(-6, -17, 12, 2.4);
    ctx.strokeStyle = '#ffb03c'; ctx.lineWidth = 3.6; // emberbrand
    ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(25, -18); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,60,0.55)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(19, -6); ctx.lineTo(25, -18); ctx.stroke();
    ctx.fillStyle = '#3a3a44'; // tower shield
    rr(ctx, -21, -8, 13, 26, 4); ctx.fill();
    ctx.strokeStyle = '#e04a3a'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '★', -14.5, 4, 12, '#e04a3a', 'center', '700');
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, state, unit) {
  const c = tileCentre(unit.x, unit.y);
  const bob = state.frozen || unit.hp <= 0 ? 0 : Math.sin(state.t * 2.2 + unit.id * 1.7) * 1.4;
  const cx = c.x + (unit.ox || 0);
  const cy = c.y + 4 + bob + (unit.oy || 0);
  const isActive = state.activeId === unit.id && state.screen === 'play';
  const acted = state.actedIds.has(unit.id);

  if (unit.hp <= 0) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.translate(c.x, c.y + 12);
    ctx.rotate(unit.side === 'player' ? -0.5 : 0.5);
    drawUnitFigure(ctx, unit.cls, 0, 0, 0.92, { dim: true, frozen: state.frozen, t: state.t });
    ctx.restore();
    text(ctx, '✕', c.x, c.y - 16, 18, '#e04a3a', 'center', '700');
    return;
  }

  // side ring
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20, 21, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? 'rgba(64,140,255,0.30)' : 'rgba(224,74,58,0.30)';
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#6fb1ff' : '#ff7a66';
  ctx.lineWidth = isActive ? 3 : 1.6;
  ctx.stroke();

  if (isActive) {
    const pulse = state.frozen ? 0.6 : 0.5 + Math.sin(state.t * 5) * 0.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 26 + pulse * 4, 10 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,210,60,${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '▼', cx, cy - 46 - pulse * 3, 16, '#ffd23c', 'center', '700');
  }

  drawUnitFigure(ctx, unit.cls, cx, cy, 1, { dim: acted && !isActive, frozen: state.frozen, t: state.t });

  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,80,60,${Math.min(0.55, unit.flash)})`;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
  }
  if (unit.healGlow > 0) {
    ctx.fillStyle = `rgba(120,255,150,${Math.min(0.4, unit.healGlow)})`;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
  }

  // class badge
  ctx.beginPath(); ctx.arc(cx - 21, cy - 26, 9, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? '#2456a8' : '#8e2f22';
  ctx.fill();
  ctx.strokeStyle = PARCH; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, CLASSES[unit.cls].glyph, cx - 21, cy - 25, 11, '#fff', 'center', '700');

  if (unit.slow) text(ctx, 'SLOW', cx + 18, cy - 26, 9, '#9ad7ff', 'center', '700');
  if (acted && !isActive) text(ctx, '✓', cx + 21, cy - 26, 15, '#b9c4d4', 'center', '700');

  // HP bar with numbers
  const bw = 46;
  const bx = cx - bw / 2;
  const by = cy + 27;
  ctx.fillStyle = 'rgba(10,14,20,0.85)';
  rr(ctx, bx - 1, by - 1, bw + 2, 11, 3); ctx.fill();
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#58c96a' : frac > 0.25 ? '#e8b64c' : '#e04a3a';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 9, 3); ctx.fill(); }
  text(ctx, `${unit.hp}/${unit.maxHp}`, cx, by + 4.5, 9.5, '#fff', 'center', '700');
}

// ---------- board + overlays ----------

function tileRect(x, y) {
  return [VIEW.boardX + x * VIEW.tile, VIEW.boardY + y * VIEW.tile, VIEW.tile, VIEW.tile];
}

function drawBoard(ctx, state) {
  // frame
  rr(ctx, VIEW.boardX - 6, VIEW.boardY - 6, VIEW.cols * VIEW.tile + 12, VIEW.rows * VIEW.tile + 12, 12);
  ctx.fillStyle = '#202b3a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < VIEW.rows; y++) {
    for (let x = 0; x < VIEW.cols; x++) drawTerrainTile(ctx, state, x, y);
  }

  const active = state.units.find((u) => u.id === state.activeId);
  const playerTurn = state.screen === 'play' && active && active.side === 'player' && !state.busy;

  if (state.showThreat && state.threatSet) {
    for (const k of state.threatSet) {
      const [x, y] = k.split(',').map(Number);
      const [px, py, t] = tileRect(x, y);
      ctx.fillStyle = 'rgba(224,60,90,0.20)';
      ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
      text(ctx, '·', px + t / 2, py + t / 2, 20, 'rgba(255,120,140,0.8)', 'center', '700');
    }
  }

  if (playerTurn && active.hp > 0) {
    // movement range (blue fill)
    if (state.mode === 'move' && !active.hasMoved && state.moveTiles) {
      for (const node of state.moveTiles.values()) {
        if (node.x === active.x && node.y === active.y) continue;
        const [px, py, t] = tileRect(node.x, node.y);
        ctx.fillStyle = 'rgba(70,150,255,0.38)';
        ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
        ctx.strokeStyle = 'rgba(150,200,255,0.75)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(px + 2.5, py + 2.5, t - 5, t - 5);
      }
    }
    // weapon range from current tile (red outline, or fill when acting)
    const targeting = state.mode === 'attack' || state.mode === 'special';
    const [lo, hi] = state.mode === 'special' ? specialRange(active) : active.range;
    if (targeting || state.mode === 'move') {
      for (const tile of rangeTiles(active.x, active.y, lo, hi)) {
        const [px, py, t] = tileRect(tile.x, tile.y);
        if (targeting) {
          ctx.fillStyle = state.mode === 'special' ? 'rgba(255,140,60,0.34)' : 'rgba(235,70,55,0.34)';
          ctx.fillRect(px + 3, py + 3, t - 6, t - 6);
        }
        ctx.strokeStyle = state.mode === 'special' ? 'rgba(255,170,90,0.95)' : 'rgba(255,110,90,0.9)';
        ctx.lineWidth = targeting ? 2 : 1.6;
        ctx.setLineDash(targeting ? [] : [6, 4]);
        ctx.strokeRect(px + 4.5, py + 4.5, t - 9, t - 9);
        ctx.setLineDash([]);
      }
    }
    // special blast preview on hover
    if (state.mode === 'special' && state.hover
      && CLASSES[active.cls].special.id === 'nova') {
      for (const tile of rangeTiles(state.hover.x, state.hover.y, 0, 1)) {
        const [px, py, t] = tileRect(tile.x, tile.y);
        ctx.fillStyle = 'rgba(255,190,60,0.45)';
        ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
        ctx.strokeStyle = '#ffd23c';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(px + 1.5, py + 1.5, t - 3, t - 3);
      }
    }
    // hover path preview
    if (state.mode === 'move' && state.hover && state.moveTiles) {
      const node = state.moveTiles.get(key(state.hover.x, state.hover.y));
      if (node && node.path.length > 1) {
        ctx.strokeStyle = '#ffe9a8';
        ctx.lineWidth = 4;
        ctx.setLineDash([2, 7]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        node.path.forEach(([x, y], i) => {
          const c = tileCentre(x, y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        const end = tileCentre(state.hover.x, state.hover.y);
        ctx.beginPath(); ctx.arc(end.x, end.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,233,168,0.9)'; ctx.fill();
        text(ctx, String(node.cost), end.x, end.y + 0.5, 12, INK, 'center', '700');
      }
    }
  }

  // last-move trail (also poses the cover shot)
  if (state.trail && state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,233,168,0.75)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.trail.forEach(([x, y], i) => {
      const c = tileCentre(x, y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // units, back row first
  const sorted = [...state.units].sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnitOnBoard(ctx, state, unit);

  // attackable markers
  if (playerTurn && active.hp > 0 && !active.hasActed) {
    for (const unit of state.units) {
      if (unit.hp <= 0 || unit.side === active.side) continue;
      const d = manhattan(active.x, active.y, unit.x, unit.y);
      const inRange = state.mode === 'special'
        ? d >= specialRange(active)[0] && d <= specialRange(active)[1]
        : d >= active.range[0] && d <= active.range[1];
      if (!inRange) continue;
      const c = tileCentre(unit.x, unit.y);
      ctx.strokeStyle = '#ff5040';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(c.x, c.y, 27, 0, Math.PI * 2); ctx.stroke();
      text(ctx, '⚔', c.x + 24, c.y - 24, 15, '#ff6a55', 'center', '700');
    }
  }

  // cursor brackets
  const cursor = state.hover || state.cursor;
  if (cursor && state.screen === 'play') {
    const [px, py, t] = tileRect(cursor.x, cursor.y);
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    const L = 14;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + t, py, -1, 1], [px, py + t, 1, -1], [px + t, py + t, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * L);
      ctx.stroke();
    }
  }

  // projectiles
  for (const p of state.projectiles) {
    const x = p.x0 + (p.x1 - p.x0) * p.t;
    const y = p.y0 + (p.y1 - p.y0) * p.t - Math.sin(p.t * Math.PI) * 26;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(9, -3.4); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = p.kind === 'heal' ? '#8affa8' : '#ff9a3c';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // floating combat text
  for (const f of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `700 ${f.size || 20}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,12,16,0.85)';
    ctx.strokeText(f.str, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.str, f.x, f.y);
    ctx.restore();
  }
}

// ---------- HUD ----------

function drawTopBar(ctx, state) {
  panel(ctx, 16, 12, 1248, 80);
  text(ctx, 'ASHEN BANNER', 36, 38, 30, GOLD, 'left', '700');
  text(ctx, 'turn-based tactics', 38, 68, 13.5, '#aeb9c9', 'left', '600');
  const enemiesLeft = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  const enemiesTotal = state.units.filter((u) => u.side === 'enemy').length;
  const heroesLeft = state.units.filter((u) => u.side === 'player' && u.hp > 0).length;
  text(ctx, state.map.name, 330, 36, 21, PARCH, 'left', '700');
  text(ctx, `Objective: ${state.map.objective}`, 330, 64, 14.5, '#cdd6e4');
  const chips = [
    [`ROUND ${state.round}`, '#ffd23c'],
    [`ENEMIES ${enemiesLeft}/${enemiesTotal}`, '#ff8a75'],
    [`HEROES ${heroesLeft}/5`, '#8ac6ff'],
    [`SCORE ${state.score}`, PARCH],
  ];
  ctx.font = '700 13px Georgia, serif';
  const chipWidths = chips.map(([label]) => ctx.measureText(label).width + 18);
  let cx = 1252 - chipWidths.reduce((a, b) => a + b, 0) - (chips.length - 1) * 6;
  chips.forEach(([label, color], i) => {
    const w = chipWidths[i];
    rr(ctx, cx, 24, w, 30, 7);
    ctx.fillStyle = 'rgba(10,16,24,0.65)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.45)';
    ctx.stroke();
    text(ctx, label, cx + w / 2, 40, 13, color, 'center', '700');
    cx += w + 6;
  });
  registerButton(state, ctx, 'threat', 880, 58, 118, 26,
    state.showThreat ? 'Threat: ON (T)' : 'Threat (T)', { size: 13, active: state.showThreat });
  registerButton(state, ctx, 'help', 1006, 58, 84, 26, 'Help (H)', { size: 13 });
  registerButton(state, ctx, 'mute', 1098, 58, 96, 26,
    state.muted ? 'Sound: OFF' : 'Sound (M)', { size: 13 });
}

function statLine(ctx, label, value, x, y, w) {
  text(ctx, label, x, y, 12.5, '#93a3ba', 'left', '700');
  text(ctx, value, x + w, y, 14.5, PARCH, 'right', '700');
}

function drawForecast(ctx, state, active, x, y, w) {
  const hoverUnit = state.hover ? unitAt(state, state.hover.x, state.hover.y) : null;
  let title = 'INSPECT';
  let lines = [];
  let accent = GOLD;

  if (active && hoverUnit && hoverUnit.side !== active.side && hoverUnit.hp > 0
    && state.mode !== 'special') {
    const f = forecastAttack(state, active, hoverUnit);
    const d = manhattan(active.x, active.y, hoverUnit.x, hoverUnit.y);
    const inRange = d >= active.range[0] && d <= active.range[1];
    title = `FORECAST — ${active.name} ⚔ ${hoverUnit.name}`;
    accent = '#ff8a75';
    lines = [
      [`Damage  ${f.damage}${f.crit ? `  (crit ${f.critDamage}, ${f.crit}%)` : ''}`, f.kills ? 'LETHAL' : `HP ${hoverUnit.hp} → ${Math.max(0, hoverUnit.hp - f.damage)}`],
      [`Hit chance  ${f.hit}%`, f.coverEvade ? `${f.coverName} −${f.coverEvade}` : 'no cover'],
      [`Cover  ${f.coverName} +${f.coverDef} DEF${f.guard ? '  · guard aura +2' : ''}`, f.onHill ? 'high ground +2' : ''],
      [f.counter ? `Counter  ${f.counter.damage} dmg at ${f.counter.hit}%` : 'Counter  none', inRange ? 'click to strike!' : 'out of range'],
    ];
  } else if (active && state.mode === 'special' && state.hover) {
    const sp = CLASSES[active.cls].special;
    const targets = specialTargets(state, active, state.hover.x, state.hover.y);
    title = `SPECIAL — ${sp.name.toUpperCase()}`;
    accent = '#ffb03c';
    lines = [[sp.desc, '']];
    if (targets.length) {
      lines.push([`Targets: ${targets.map((t) => t.name).join(', ')}`, 'click to unleash!']);
      for (const t of targets.slice(0, 3)) {
        if (sp.id === 'mend') lines.push([`${t.name}: heal 14 HP`, `${t.hp} → ${Math.min(t.maxHp, t.hp + 14)}`]);
        else {
          const opts = sp.id === 'cleave' ? { damageScale: 0.8, noCounter: true }
            : sp.id === 'nova' ? { damageScale: 0.75, magic: true, noCounter: true }
            : sp.id === 'pierce' ? { pierce: true, bonusDamage: 3 }
            : { damageScale: 0.7 };
          const f = forecastAttack(state, active, t, opts);
          lines.push([`${t.name}: ${f.damage} dmg at ${f.hit}%`, f.kills ? 'LETHAL' : `HP ${t.hp} → ${Math.max(0, t.hp - f.damage)}`]);
        }
      }
    } else {
      lines.push(['Hover a highlighted target tile.', '']);
    }
  } else if (hoverUnit) {
    const c = CLASSES[hoverUnit.cls];
    title = `${hoverUnit.name.toUpperCase()} — ${c.title.toUpperCase()}`;
    accent = hoverUnit.side === 'player' ? '#8ac6ff' : '#ff8a75';
    lines = [
      [`HP ${hoverUnit.hp}/${hoverUnit.maxHp} · ATK ${hoverUnit.atk} · DEF ${hoverUnit.def}`, `MOV ${hoverUnit.move} · RNG ${hoverUnit.range[0]}-${hoverUnit.range[1]}`],
      [c.weapon, `SPD ${hoverUnit.speed}`],
      [c.trait, hoverUnit.cooldown > 0 ? `${c.special.name} in ${hoverUnit.cooldown}` : `${c.special.name} ready`],
    ];
  } else if (state.hover) {
    const t = terrainAt(state.map, state.hover.x, state.hover.y);
    title = `TERRAIN — ${t.name.toUpperCase()}`;
    lines = [[t.note, `move cost ${t.cost >= 99 ? '—' : t.cost}`]];
    if (state.mode === 'move' && active && state.moveTiles) {
      const node = state.moveTiles.get(key(state.hover.x, state.hover.y));
      lines.push([node ? `Path cost ${node.cost} of ${active.move} move` : 'Cannot reach this tile', node ? 'click to move' : '']);
    }
  } else {
    lines = [['Hover a unit or tile. Blue = move range,', ''], ['red dashes = weapon range from here.', '']];
  }

  panel(ctx, x, y, w, 118, 'rgba(16,22,32,0.95)');
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, 5, 118);
  text(ctx, title, x + 16, y + 18, 15, accent, 'left', '700');
  lines.slice(0, 4).forEach(([left, right], i) => {
    const ly = y + 42 + i * 19;
    if (left.length > 52) wrapText(ctx, left, x + 16, ly, w - 32, 13.5, PARCH, 16);
    else text(ctx, left, x + 16, ly, 13.5, PARCH);
    if (right) text(ctx, right, x + w - 14, ly, 13, '#ffd23c', 'right', '700');
  });
}

function drawSidePanel(ctx, state) {
  const x = VIEW.panelX;
  const w = VIEW.panelW;
  panel(ctx, x, VIEW.boardY - 6, w, VIEW.rows * VIEW.tile + 12);
  const active = state.units.find((u) => u.id === state.activeId);
  const innerX = x + 18;
  const innerW = w - 36;

  if (!active) return;
  const c = CLASSES[active.cls];
  const enemyTurn = active.side === 'enemy';
  text(ctx, enemyTurn ? 'ENEMY TURN' : 'YOUR MOVE', innerX, VIEW.boardY + 16, 14,
    enemyTurn ? '#ff8a75' : '#8ac6ff', 'left', '700');
  text(ctx, state.message || '', x + w - 18, VIEW.boardY + 16, 13, '#ffd23c', 'right', '600');

  // active unit card
  panel(ctx, innerX, VIEW.boardY + 30, innerW, 108, 'rgba(12,18,28,0.9)');
  ctx.save();
  rr(ctx, innerX + 8, VIEW.boardY + 38, 86, 92, 8);
  ctx.clip();
  const grad = ctx.createLinearGradient(0, VIEW.boardY + 38, 0, VIEW.boardY + 130);
  grad.addColorStop(0, enemyTurn ? '#4a2a2e' : '#2a3d5e');
  grad.addColorStop(1, '#141c28');
  ctx.fillStyle = grad;
  ctx.fillRect(innerX + 8, VIEW.boardY + 38, 86, 92);
  drawUnitFigure(ctx, active.cls, innerX + 51, VIEW.boardY + 92, 1.25,
    { frozen: state.frozen, t: state.t });
  ctx.restore();
  text(ctx, active.name, innerX + 108, VIEW.boardY + 50, 24, PARCH, 'left', '700');
  text(ctx, `${c.title} · ${c.weapon}`, innerX + 108, VIEW.boardY + 74, 13.5, '#aeb9c9');
  // hp bar
  const bw = innerW - 122;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  rr(ctx, innerX + 108, VIEW.boardY + 86, bw, 16, 4); ctx.fill();
  const frac = Math.max(0, active.hp / active.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58c96a' : frac > 0.25 ? '#e8b64c' : '#e04a3a';
  if (frac > 0) { rr(ctx, innerX + 108, VIEW.boardY + 86, bw * frac, 16, 4); ctx.fill(); }
  text(ctx, `HP ${active.hp} / ${active.maxHp}`, innerX + 108 + bw / 2, VIEW.boardY + 94, 12.5, '#fff', 'center', '700');
  const stats = [
    ['ATK', active.atk], ['DEF', active.def], ['MOV', active.move],
    ['RNG', `${active.range[0]}-${active.range[1]}`], ['SPD', active.speed],
    ['HIT', active.hit + '%'],
  ];
  stats.forEach(([label, value], i) => {
    statLine(ctx, label, String(value), innerX + 108 + (i % 3) * 112,
      VIEW.boardY + 114 + Math.floor(i / 3) * 17, 96);
  });

  // action buttons
  const by = VIEW.boardY + 150;
  const sp = c.special;
  const canAct = !enemyTurn && !state.busy && active.hp > 0 && state.screen === 'play';
  registerButton(state, ctx, 'attack', innerX, by, 140, 44,
    active.hasActed ? '⚔ Attacked ✓' : '⚔ Attack (1)',
    { disabled: !canAct || active.hasActed, active: state.mode === 'attack', size: 15 });
  registerButton(state, ctx, 'special', innerX + 150, by, 196, 44,
    active.cooldown > 0 ? `✦ ${sp.name} (${active.cooldown})` : `✦ ${sp.name} (2)`,
    { disabled: !canAct || active.hasActed || active.cooldown > 0, active: state.mode === 'special', size: 14.5 });
  registerButton(state, ctx, 'wait', innerX + 356, by, 96, 44, 'Wait (3)',
    { disabled: !canAct, size: 15 });
  registerButton(state, ctx, 'undo', innerX, by + 52, 140, 32, '↩ Undo move (U)',
    { disabled: !canAct || !active.hasMoved || active.hasActed, size: 13 });
  text(ctx, active.hasMoved ? 'Moved ✓' : `Move ${active.move} (blue)`,
    innerX + 150, by + 68, 13.5, active.hasMoved ? '#8ac6ff' : '#cdd6e4', 'left', '700');
  text(ctx, active.hasActed ? 'Acted ✓' : `Range ${active.range[0]}-${active.range[1]} (red)`,
    innerX + 290, by + 68, 13.5, active.hasActed ? '#ff8a75' : '#cdd6e4', 'left', '700');
  wrapText(ctx, `${sp.name}: ${sp.desc}  ·  ${c.trait}`, innerX, by + 94, innerW, 13, '#aeb9c9', 16);

  drawForecast(ctx, state, enemyTurn ? null : active, innerX, by + 128, innerW);

  // battle log
  const logY = by + 260;
  text(ctx, 'BATTLE LOG', innerX, logY, 13, GOLD, 'left', '700');
  const recentLog = state.log.slice(-4);
  recentLog.forEach((entry, i) => {
    text(ctx, entry, innerX, logY + 19 + i * 17, 13, i === recentLog.length - 1 ? PARCH : '#93a3ba');
  });
}

function drawTurnOrder(ctx, state) {
  const y = 600;
  panel(ctx, 16, y, 1248, 104);
  text(ctx, 'TURN ORDER', 36, y + 22, 15, GOLD, 'left', '700');
  text(ctx, `round ${state.round} · fastest acts first`, 36, y + 44, 12.5, '#93a3ba');
  text(ctx, 'Click blue tile to move ·', 36, y + 70, 12.5, '#aeb9c9');
  text(ctx, 'click ⚔ enemy to strike', 36, y + 88, 12.5, '#aeb9c9');
  const order = state.order
    .map((id) => state.units.find((u) => u.id === id))
    .filter(Boolean);
  const chipW = Math.min(92, (1248 - 250) / Math.max(1, order.length) - 6);
  let cx = 236;
  order.forEach((unit, i) => {
    const isActive = unit.id === state.activeId;
    const done = state.actedIds.has(unit.id);
    const dead = unit.hp <= 0;
    rr(ctx, cx, y + 14, chipW, 76, 9);
    ctx.fillStyle = isActive ? 'rgba(92,72,20,0.95)'
      : unit.side === 'player' ? 'rgba(32,52,84,0.9)' : 'rgba(74,36,32,0.9)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd23c' : 'rgba(232,182,76,0.4)';
    ctx.lineWidth = isActive ? 3 : 1.2;
    ctx.stroke();
    ctx.save();
    if (done || dead) ctx.globalAlpha = 0.45;
    drawUnitFigure(ctx, unit.cls, cx + chipW / 2, y + 44, 0.62,
      { frozen: state.frozen, t: state.t });
    ctx.restore();
    text(ctx, unit.name.split(' ').pop(), cx + chipW / 2, y + 72, 11.5,
      isActive ? '#ffd23c' : PARCH, 'center', '700');
    text(ctx, String(i + 1), cx + 11, y + 24, 11, '#aeb9c9', 'center', '700');
    text(ctx, `SPD ${unit.speed}`, cx + chipW - 4, y + 24, 9.5, '#aeb9c9', 'right', '600');
    // mini hp
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx + 6, y + 80, chipW - 12, 5);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? '#58c96a' : '#e04a3a';
    ctx.fillRect(cx + 6, y + 80, (chipW - 12) * Math.max(0, unit.hp / unit.maxHp), 5);
    if (dead) text(ctx, '✕', cx + chipW / 2, y + 42, 26, '#e04a3a', 'center', '700');
    else if (done && !isActive) text(ctx, '✓', cx + chipW - 12, y + 42, 15, '#b9c4d4', 'center', '700');
    if (i < order.length - 1) text(ctx, '›', cx + chipW + 3, y + 52, 16, '#93a3ba', 'center', '700');
    cx += chipW + 6;
  });
}

function drawBanner(ctx, state) {
  if (!state.banner || state.t > state.banner.until) return;
  const remain = state.banner.until - state.t;
  const alpha = Math.min(1, remain / 0.4, (state.banner.dur - remain) / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.fillRect(0, 300, 1280, 104);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 300, 1280, 3);
  ctx.fillRect(0, 401, 1280, 3);
  text(ctx, state.banner.title, 640, 342, 44, PARCH, 'center', '700');
  if (state.banner.sub) text(ctx, state.banner.sub, 640, 380, 17, '#cdd6e4', 'center', '600');
  ctx.restore();
}

// ---------- screens ----------

function drawMenu(ctx, state) {
  // dim the live board behind
  ctx.fillStyle = 'rgba(10,14,22,0.92)';
  ctx.fillRect(0, 0, 1280, 720);
  text(ctx, 'ASHEN BANNER', 640, 84, 72, GOLD, 'center', '700');
  text(ctx, 'A turn-based tactics campaign in three maps', 640, 132, 21, PARCH, 'center', '600');
  text(ctx, 'Five heroes. One warband. Every move previewed, every miss explained.',
    640, 160, 16, '#aeb9c9', 'center', '600');

  // hero cards
  const heroes = ['knight', 'runner', 'scout', 'adept', 'medic'];
  const names = { knight: 'Ser Brann', runner: 'Tamsin', scout: 'Wren', adept: 'Maelis', medic: 'Odde' };
  heroes.forEach((cls, i) => {
    const c = CLASSES[cls];
    const x = 70 + i * 232;
    panel(ctx, x, 190, 216, 238, 'rgba(20,28,40,0.96)');
    const grad = ctx.createLinearGradient(0, 190, 0, 300);
    grad.addColorStop(0, '#2a3d5e'); grad.addColorStop(1, '#141c28');
    ctx.fillStyle = grad;
    rr(ctx, x + 8, 198, 200, 104, 8); ctx.fill();
    drawUnitFigure(ctx, cls, x + 108, 262, 1.5, { frozen: state.frozen, t: state.t });
    text(ctx, names[cls], x + 108, 322, 20, PARCH, 'center', '700');
    text(ctx, c.title, x + 108, 346, 14, GOLD, 'center', '700');
    text(ctx, `HP ${c.hp} · ATK ${c.atk} · DEF ${c.def}`, x + 108, 370, 13.5, '#cdd6e4', 'center');
    text(ctx, `MOV ${c.move} · RNG ${c.range[0]}-${c.range[1]} · SPD ${c.speed}`, x + 108, 390, 13.5, '#cdd6e4', 'center');
    text(ctx, `✦ ${c.special.name}`, x + 108, 412, 13.5, '#ffb03c', 'center', '700');
  });

  // map cards
  MAPS.forEach((map, i) => {
    const x = 150 + i * 340;
    panel(ctx, x, 452, 320, 104, 'rgba(20,28,40,0.96)');
    text(ctx, map.name, x + 160, 478, 18, PARCH, 'center', '700');
    wrapText(ctx, map.intro, x + 18, 504, 284, 13, '#aeb9c9', 16);
    text(ctx, `${map.enemies.length} enemies · rout them all`, x + 160, 540, 13, '#ff8a75', 'center', '700');
  });

  registerButton(state, ctx, 'start', 490, 580, 300, 58, '▶  START CAMPAIGN',
    { primary: true, size: 21 });
  registerButton(state, ctx, 'help', 810, 580, 170, 58, 'How to play', { size: 17 });
  text(ctx, 'Mouse + keyboard · Enter starts · H help · M mute · plays fully offline',
    640, 672, 14, '#93a3ba', 'center');
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(8,11,17,0.82)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 70, 700, 580, 'rgba(20,28,40,0.98)');
  text(ctx, 'HOW TO PLAY', 640, 112, 36, GOLD, 'center', '700');
  const rows = [
    ['Turn order', 'Units act one at a time, fastest first (bottom strip). Each activation: move, then act — or act, then move.'],
    ['Move', 'Click a blue tile. Forest, hills and marsh cost 2; rivers block; the bridge is a chokepoint. U undoes a move.'],
    ['Attack', 'Red dashes show weapon range. Hover an enemy for the exact forecast — damage, hit %, cover, counter — then click to strike.'],
    ['Terrain', 'Pinewood +2 DEF/+20 evade · ruins +2/+15 · high ground +2 damage and +10 hit when attacking from it.'],
    ['Specials', 'Each hero has one (button 2): Cleave, Piercing Shot, Ember Nova, Mend, Hamstring. Mind the cooldown.'],
    ['Threat', 'Press T to paint every tile the warband can strike next. Keep Odde the medic out of the pink.'],
    ['Win / lose', 'Rout every enemy to clear the map; clear all three to win the campaign. Lose all five heroes and the banner falls.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · 1 attack · 2 special · 3 wait · T threat · U undo · Esc cancel · M mute.'],
  ];
  rows.forEach(([head, body], i) => {
    const y = 152 + i * 56;
    text(ctx, head, 330, y, 16, GOLD, 'left', '700');
    wrapText(ctx, body, 470, y, 480, 14.5, PARCH, 18);
  });
  registerButton(state, ctx, 'closeHelp', 540, 588, 200, 44, 'Back to battle',
    { primary: true, size: 17 });
}

function drawEndOverlay(ctx, state) {
  const victory = state.screen === 'victory';
  const campaign = state.screen === 'campaign';
  ctx.fillStyle = 'rgba(8,11,17,0.68)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 150, 600, 420, 'rgba(20,28,40,0.98)');
  const title = campaign ? 'THE BANNER STANDS' : victory ? 'MAP CLEARED!' : 'THE BANNER FALLS';
  text(ctx, title, 640, 208, 44, victory || campaign ? GOLD : '#ff8a75', 'center', '700');
  const sub = campaign
    ? 'The Ash Captain is routed and the shrine burns clean again.'
    : victory
      ? `${state.map.short} is yours. The warband breaks and runs.`
      : 'Your heroes are down. The marsh keeps what it catches.';
  wrapText(ctx, sub, 420, 248, 440, 16, PARCH, 20);
  const survivors = state.units.filter((u) => u.side === 'player' && u.hp > 0);
  const rows = [
    ['Rounds fought', String(state.round)],
    ['Enemies routed', String(state.stats.kills.player)],
    ['Heroes standing', `${survivors.length} / 5`],
    ['Damage dealt', String(state.stats.damageDealt)],
    ['Damage taken', String(state.stats.damageTaken)],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 302 + i * 34;
    text(ctx, label, 460, y, 16, '#aeb9c9');
    text(ctx, value, 820, y, 17, PARCH, 'right', '700');
  });
  if (victory && state.mapIndex < MAPS.length - 1) {
    registerButton(state, ctx, 'next', 470, 512, 340, 52,
      `Next: ${MAPS[state.mapIndex + 1].short} ▶`, { primary: true, size: 18 });
  } else if (!victory && !campaign) {
    registerButton(state, ctx, 'retry', 470, 512, 340, 52, '↻ Retry this map',
      { primary: true, size: 18 });
  } else {
    registerButton(state, ctx, 'again', 470, 512, 340, 52, '↻ Play the campaign again',
      { primary: true, size: 18 });
  }
}

export function draw(ctx, state) {
  state.buttons = [];
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, '#18222f');
  bg.addColorStop(1, '#10161f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);

  drawTopBar(ctx, state);
  drawBoard(ctx, state);
  drawSidePanel(ctx, state);
  drawTurnOrder(ctx, state);
  drawBanner(ctx, state);

  if (state.screen === 'menu') drawMenu(ctx, state);
  if (state.screen === 'help') drawHelp(ctx, state);
  if (['victory', 'defeat', 'campaign'].includes(state.screen)) drawEndOverlay(ctx, state);
}
