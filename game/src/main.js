// main.js — Ashen Banner game state and turn flow: initiative order,
// move-then-act activations, animated strikes with counters, enemy
// activations driven by ai.js, campaign progression and win/lose.

import { CLASSES, HEROES, MAPS, VIEW } from './config.js';
import { key, manhattan, movementRange, pixelToTile, threatTiles, tileCentre, unitAt } from './board.js';
import { applyDamage, rollStrike, specialRange, specialTargets } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { initAudio, isMuted, setMuted, sfx, startMusic } from './audio.js';
import { makeRng } from './random.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  screen: 'menu',
  mapIndex: 0,
  map: MAPS[0],
  units: [],
  order: [],
  orderIndex: 0,
  activeId: null,
  actedIds: new Set(),
  round: 1,
  score: 0,
  scoreAtMapStart: 0,
  stats: freshStats(),
  statsAtMapStart: freshStats(),
  mode: 'move',
  hover: null,
  cursor: { x: 1, y: 3 },
  mouse: { x: -10, y: -10 },
  buttons: [],
  moveTiles: null,
  showThreat: false,
  threatSet: null,
  log: [],
  floaters: [],
  projectiles: [],
  tweens: [],
  trail: null,
  banner: null,
  message: '',
  busy: false,
  frozen: false,
  muted: false,
  t: 0,
  rng: makeRng(20261214),
};

function freshStats() {
  return { kills: { player: 0, enemy: 0 }, damageDealt: 0, damageTaken: 0 };
}

let nextId = 1;
function makeUnit(cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side: c.side, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, speed: c.speed, hit: c.hit, crit: c.crit,
    cooldown: 0, slow: false, hasMoved: false, hasActed: false,
    ox: 0, oy: 0, flash: 0, healGlow: 0, turnStart: { x, y },
  };
}

function loadMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.units = [];
  for (const hero of HEROES) {
    const [x, y] = state.map.deploy[hero.cls];
    state.units.push(makeUnit(hero.cls, hero.name, x, y));
  }
  for (const [cls, name, x, y] of state.map.enemies) {
    state.units.push(makeUnit(cls, name, x, y));
  }
  state.round = 1;
  state.actedIds = new Set();
  state.log = [`${state.map.name} — ${state.map.objective}.`];
  state.floaters = [];
  state.projectiles = [];
  state.trail = null;
  state.mode = 'move';
  state.message = '';
  buildOrder();
  state.orderIndex = 0;
  state.activeId = state.order[0];
  refreshMoveTiles();
  refreshThreat();
}

function effectiveSpeed(unit) {
  return unit.speed - (unit.slow ? 4 : 0);
}

function buildOrder() {
  state.order = state.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => effectiveSpeed(b) - effectiveSpeed(a)
      || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
}

function activeUnit() {
  return state.units.find((u) => u.id === state.activeId) || null;
}

function refreshMoveTiles() {
  const active = activeUnit();
  state.moveTiles = active && active.side === 'player' && !active.hasMoved
    ? movementRange(state, active)
    : null;
}

function refreshThreat() {
  state.threatSet = state.showThreat ? threatTiles(state) : null;
}

function addLog(entry) {
  state.log.push(entry);
  if (state.log.length > 30) state.log.shift();
}

function showBanner(title, sub = '', dur = 1.6) {
  state.banner = { title, sub, dur, until: state.t + dur };
}

function floater(x, y, str, color, size = 20) {
  state.floaters.push({ x, y, str, color, size, life: 1.25 });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, state.frozen ? 0 : ms));
}

function tween(dur, update) {
  return new Promise((resolve) => {
    if (state.frozen || dur <= 0) { update(1); resolve(); return; }
    state.tweens.push({ dur, t: 0, update, resolve });
  });
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  state.trail = path;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const [fx, fy] = path[i - 1];
    const [tx, ty] = path[i];
    await tween(0.16, (k) => {
      unit.ox = (fx + (tx - fx) * k - unit.x) * VIEW.tile;
      unit.oy = (fy + (ty - fy) * k - unit.y) * VIEW.tile;
    });
    unit.x = tx;
    unit.y = ty;
    unit.ox = 0;
    unit.oy = 0;
  }
}

function weaponSound(unit) {
  if (unit.cls === 'scout' || unit.cls === 'archer' || unit.cls === 'medic') sfx.bow();
  else if (unit.cls === 'adept' || unit.cls === 'cultist') sfx.ember();
  else sfx.sword();
}

async function animateStrike(attacker, defender) {
  const a = tileCentre(attacker.x, attacker.y);
  const d = tileCentre(defender.x, defender.y);
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  weaponSound(attacker);
  if (dist > 1) {
    const kind = attacker.cls === 'adept' || attacker.cls === 'cultist' ? 'ember' : 'arrow';
    const proj = { x0: a.x, y0: a.y - 14, x1: d.x, y1: d.y - 10, t: 0, kind };
    state.projectiles.push(proj);
    await tween(0.34, (k) => { proj.t = k; });
    state.projectiles = state.projectiles.filter((p) => p !== proj);
  } else {
    const dx = Math.sign(defender.x - attacker.x) * 16;
    const dy = Math.sign(defender.y - attacker.y) * 12;
    await tween(0.13, (k) => { attacker.ox = dx * k; attacker.oy = dy * k; });
    await tween(0.16, (k) => { attacker.ox = dx * (1 - k); attacker.oy = dy * (1 - k); });
    attacker.ox = 0;
    attacker.oy = 0;
  }
}

// One strike plus its counter. Returns true if the map ended.
async function resolveStrike(attacker, defender, opts = {}, label = '') {
  await animateStrike(attacker, defender);
  const result = rollStrike(state, attacker, defender, opts);
  const d = tileCentre(defender.x, defender.y);
  if (!result.hit) {
    sfx.miss();
    floater(d.x, d.y - 42, result.reason, '#cdd6e4', 16);
    addLog(`${attacker.name} ${label || 'attacks'} ${defender.name}: ${result.reason.toLowerCase()}.`);
    await delay(420);
    return checkMapEnd();
  }
  const died = applyDamage(state, defender, result.damage);
  if (attacker.side === 'player') state.stats.damageDealt += result.damage;
  else state.stats.damageTaken += result.damage;
  if (result.crit) sfx.crit(); else sfx.hit();
  floater(d.x, d.y - 46, `${result.crit ? 'CRIT ' : ''}-${result.damage}`,
    result.crit ? '#ffd23c' : '#ff8a75', result.crit ? 26 : 22);
  addLog(`${attacker.name} ${label || 'hits'} ${defender.name} for ${result.damage}`
    + `${result.crit ? ' (critical)' : ''}${died ? ' — routed!' : ` (${defender.hp} HP left)`}.`);
  if (died) {
    sfx.death();
    floater(d.x, d.y - 74, 'ROUTED', '#e04a3a', 20);
  }
  await delay(480);
  if (checkMapEnd()) return true;

  // Counterattack at 70% if the defender survived and can reach back.
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (!opts.noCounter && defender.hp > 0
    && dist >= defender.range[0] && dist <= defender.range[1]) {
    addLog(`${defender.name} counters!`);
    await animateStrike(defender, attacker);
    const counter = rollStrike(state, defender, attacker, { damageScale: 0.7, noCounter: true });
    const a = tileCentre(attacker.x, attacker.y);
    if (!counter.hit) {
      sfx.miss();
      floater(a.x, a.y - 42, counter.reason, '#cdd6e4', 15);
      addLog(`Counter: ${counter.reason.toLowerCase()}.`);
    } else {
      const attackerDied = applyDamage(state, attacker, counter.damage);
      if (defender.side === 'player') state.stats.damageDealt += counter.damage;
      else state.stats.damageTaken += counter.damage;
      sfx.hit();
      floater(a.x, a.y - 46, `-${counter.damage}`, '#ffb03c', 20);
      addLog(`Counter hits ${attacker.name} for ${counter.damage}${attackerDied ? ' — routed!' : ''}.`);
      if (attackerDied) sfx.death();
    }
    await delay(420);
  }
  return checkMapEnd();
}

async function resolveSpecial(unit, tx, ty) {
  const sp = CLASSES[unit.cls].special;
  const targets = specialTargets(state, unit, tx, ty);
  unit.cooldown = sp.cd;
  unit.hasActed = true;
  const c = tileCentre(unit.x, unit.y);
  floater(c.x, c.y - 62, sp.name.toUpperCase() + '!', '#ffb03c', 19);
  addLog(`${unit.name} unleashes ${sp.name}.`);

  if (sp.id === 'mend') {
    const ally = targets[0];
    if (!ally) return false;
    const a = tileCentre(unit.x, unit.y);
    const d = tileCentre(ally.x, ally.y);
    const proj = { x0: a.x, y0: a.y - 14, x1: d.x, y1: d.y - 10, t: 0, kind: 'heal' };
    state.projectiles.push(proj);
    sfx.heal();
    await tween(0.36, (k) => { proj.t = k; });
    state.projectiles = state.projectiles.filter((p) => p !== proj);
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed;
    ally.slow = false;
    ally.healGlow = 0.6;
    floater(d.x, d.y - 46, `+${healed} HP`, '#8affa8', 22);
    addLog(`${ally.name} mended for ${healed} HP.`);
    await delay(450);
    return checkMapEnd();
  }
  if (sp.id === 'nova') {
    const t = tileCentre(tx, ty);
    const proj = { x0: c.x, y0: c.y - 20, x1: t.x, y1: t.y - 6, t: 0, kind: 'ember' };
    state.projectiles.push(proj);
    sfx.ember();
    await tween(0.38, (k) => { proj.t = k; });
    state.projectiles = state.projectiles.filter((p) => p !== proj);
    floater(t.x, t.y - 30, '✹ EMBER NOVA ✹', '#ff9a3c', 22);
    await delay(260);
    for (const target of targets) {
      if (target.hp <= 0) continue;
      const ended = await resolveStrike(unit, target,
        { damageScale: 0.75, magic: true, noCounter: true }, 'blasts');
      if (ended) return true;
    }
    return checkMapEnd();
  }
  const opts = sp.id === 'cleave' ? { damageScale: 0.8, noCounter: true }
    : sp.id === 'pierce' ? { pierce: true, bonusDamage: 3 }
    : { damageScale: 0.7 };
  for (const target of targets) {
    if (target.hp <= 0) continue;
    const ended = await resolveStrike(unit, target, opts,
      sp.id === 'hamstring' ? 'hamstrings' : 'strikes');
    if (ended) return true;
    if (sp.id === 'hamstring' && target.hp > 0) {
      target.slow = true;
      const d = tileCentre(target.x, target.y);
      floater(d.x, d.y - 70, 'SLOWED', '#9ad7ff', 16);
      addLog(`${target.name} is slowed (-4 initiative, -2 move).`);
    }
  }
  return checkMapEnd();
}

function checkMapEnd() {
  if (state.screen !== 'play') return true;
  const enemiesLeft = state.units.some((u) => u.side === 'enemy' && u.hp > 0);
  const heroesLeft = state.units.some((u) => u.side === 'player' && u.hp > 0);
  if (!enemiesLeft) {
    const survivors = state.units.filter((u) => u.side === 'player' && u.hp > 0).length;
    const bonus = survivors * 50 + Math.max(0, 300 - state.round * 25);
    state.score += bonus;
    state.screen = state.mapIndex === MAPS.length - 1 ? 'campaign' : 'victory';
    state.busy = false;
    addLog(`Victory on ${state.map.short}! Bonus +${bonus}.`);
    sfx.victory();
    return true;
  }
  if (!heroesLeft) {
    state.screen = 'defeat';
    state.busy = false;
    addLog('All heroes have fallen.');
    sfx.defeat();
    return true;
  }
  return false;
}

async function finishActivation(unit) {
  state.actedIds.add(unit.id);
  unit.slow = false; // slow served its round
  state.trail = null;
  if (checkMapEnd()) return;
  // Advance to the next living unit in this round's order.
  for (let i = state.orderIndex + 1; i < state.order.length; i++) {
    const next = state.units.find((u) => u.id === state.order[i]);
    if (next && next.hp > 0 && !state.actedIds.has(next.id)) {
      state.orderIndex = i;
      state.activeId = next.id;
      await beginActivation(next);
      return;
    }
  }
  // New round.
  state.round += 1;
  state.actedIds = new Set();
  for (const u of state.units) if (u.cooldown > 0) u.cooldown -= 1;
  buildOrder();
  state.orderIndex = 0;
  state.activeId = state.order[0];
  showBanner(`ROUND ${state.round}`, state.map.objective, 1.3);
  addLog(`— Round ${state.round} —`);
  sfx.horn();
  await delay(650);
  const first = activeUnit();
  if (first) await beginActivation(first);
}

async function beginActivation(unit) {
  unit.hasMoved = false;
  unit.hasActed = false;
  unit.turnStart = { x: unit.x, y: unit.y };
  state.cursor = { x: unit.x, y: unit.y };
  state.mode = 'move';
  refreshMoveTiles();
  refreshThreat();
  if (unit.side === 'player') {
    state.busy = false;
    state.message = `${unit.name}: move, then act`;
    sfx.select();
    return;
  }
  state.busy = true;
  state.message = `${unit.name} advances…`;
  sfx.drum();
  await delay(520);
  const plan = planEnemyTurn(state, unit);
  if (plan.path.length > 1) {
    await animateMove(unit, plan.path);
    unit.hasMoved = true;
  }
  await delay(240);
  let ended = false;
  if (plan.action.type === 'attack') {
    const target = state.units.find((u) => u.id === plan.action.targetId);
    if (target && target.hp > 0) {
      unit.hasActed = true;
      ended = await resolveStrike(unit, target);
    }
  } else if (plan.action.type === 'special') {
    ended = await resolveSpecial(unit, plan.action.tx, plan.action.ty);
  } else {
    addLog(`${unit.name} holds position.`);
    await delay(300);
  }
  state.busy = false;
  if (!ended && state.screen === 'play') await finishActivation(unit);
}

async function afterPlayerAction(unit) {
  state.busy = false;
  if (state.screen !== 'play') return;
  if (unit.hp <= 0 || (unit.hasMoved && unit.hasActed)) {
    await finishActivation(unit);
    return;
  }
  state.mode = unit.hasActed ? 'move' : 'attack';
  state.message = unit.hasActed
    ? `${unit.name}: now move (blue) or Wait`
    : `${unit.name}: strike (red), special, or Wait`;
  refreshMoveTiles();
  refreshThreat();
}

async function playerMove(unit, node) {
  state.busy = true;
  await animateMove(unit, node.path);
  unit.hasMoved = true;
  addLog(`${unit.name} moves to ${'ABCDEFGHIJKL'[unit.x]}${unit.y + 1}.`);
  await afterPlayerAction(unit);
}

async function playerAttack(unit, defender) {
  state.busy = true;
  unit.hasActed = true;
  const ended = await resolveStrike(unit, defender);
  if (!ended) await afterPlayerAction(unit);
  else state.busy = false;
}

async function playerSpecial(unit, tx, ty) {
  state.busy = true;
  const ended = await resolveSpecial(unit, tx, ty);
  if (!ended) await afterPlayerAction(unit);
  else state.busy = false;
}

function startCampaign() {
  state.score = 0;
  state.stats = freshStats();
  state.rng = makeRng(20261214);
  loadMap(0);
  state.scoreAtMapStart = 0;
  state.statsAtMapStart = freshStats();
  state.screen = 'play';
  showBanner(state.map.name.toUpperCase(), state.map.intro, 2.0);
  sfx.horn();
  beginActivation(activeUnit());
}

function nextMap() {
  state.scoreAtMapStart = state.score;
  state.statsAtMapStart = JSON.parse(JSON.stringify(state.stats));
  loadMap(state.mapIndex + 1);
  state.screen = 'play';
  showBanner(state.map.name.toUpperCase(), state.map.intro, 2.0);
  sfx.horn();
  beginActivation(activeUnit());
}

function retryMap() {
  state.score = state.scoreAtMapStart;
  state.stats = JSON.parse(JSON.stringify(state.statsAtMapStart));
  loadMap(state.mapIndex);
  state.screen = 'play';
  showBanner(state.map.name.toUpperCase(), state.map.intro, 1.8);
  beginActivation(activeUnit());
}

function pressButton(id) {
  initAudio();
  startMusic();
  const active = activeUnit();
  const playerActive = state.screen === 'play' && active && active.side === 'player' && !state.busy;
  switch (id) {
    case 'start': case 'again': sfx.ui(); startCampaign(); return;
    case 'next': sfx.ui(); nextMap(); return;
    case 'retry': sfx.ui(); retryMap(); return;
    case 'help': state.returnScreen = state.screen; state.screen = 'help'; sfx.ui(); return;
    case 'closeHelp': state.screen = state.returnScreen === 'help' ? 'menu' : (state.returnScreen || 'menu'); sfx.ui(); return;
    case 'mute':
      state.muted = !state.muted;
      setMuted(state.muted);
      return;
    case 'threat':
      state.showThreat = !state.showThreat;
      refreshThreat();
      sfx.ui();
      return;
    case 'attack':
      if (playerActive && !active.hasActed) { state.mode = 'attack'; sfx.select(); }
      return;
    case 'special': {
      if (!playerActive || active.hasActed || active.cooldown > 0) return;
      const sp = CLASSES[active.cls].special;
      if (sp.id === 'cleave' && state.mode === 'special') {
        const targets = specialTargets(state, active, active.x, active.y);
        if (targets.length) { playerSpecial(active, active.x, active.y); return; }
        sfx.deny();
        state.message = 'No enemy beside you to cleave';
        return;
      }
      state.mode = 'special';
      state.message = sp.id === 'cleave'
        ? 'Press special again to cleave all adjacent enemies'
        : `${sp.name}: click a highlighted target`;
      sfx.select();
      return;
    }
    case 'wait':
      if (playerActive) {
        addLog(`${active.name} waits.`);
        state.busy = true;
        finishActivation(active);
      }
      return;
    case 'undo':
      if (playerActive && active.hasMoved && !active.hasActed) {
        active.x = active.turnStart.x;
        active.y = active.turnStart.y;
        active.hasMoved = false;
        state.trail = null;
        state.mode = 'move';
        state.message = `${active.name}: move, then act`;
        refreshMoveTiles();
        sfx.ui();
      }
      return;
    default:
  }
}

function onClick(px, py) {
  initAudio();
  startMusic();
  for (const button of [...state.buttons].reverse()) {
    if (px >= button.x && px <= button.x + button.w
      && py >= button.y && py <= button.y + button.h) {
      if (!button.disabled) pressButton(button.id);
      else sfx.deny();
      return;
    }
  }
  if (state.screen !== 'play' || state.busy) return;
  const active = activeUnit();
  if (!active || active.side !== 'player' || active.hp <= 0) return;
  const tile = pixelToTile(px, py);
  if (!tile) return;
  state.cursor = tile;
  const occupant = unitAt(state, tile.x, tile.y);

  if (state.mode === 'special' && !active.hasActed) {
    const [lo, hi] = specialRange(active);
    const d = manhattan(active.x, active.y, tile.x, tile.y);
    const targets = specialTargets(state, active, tile.x, tile.y);
    if (d >= lo && d <= hi && targets.length) {
      playerSpecial(active, tile.x, tile.y);
      return;
    }
    sfx.deny();
    state.message = 'That is not a valid special target';
    return;
  }

  // Clicking a foe in weapon range strikes, from any mode.
  if (occupant && occupant.side === 'enemy' && !active.hasActed) {
    const d = manhattan(active.x, active.y, tile.x, tile.y);
    if (d >= active.range[0] && d <= active.range[1]) {
      playerAttack(active, occupant);
      return;
    }
    state.message = `${occupant.name} is out of range (${active.range[0]}-${active.range[1]}) — move closer`;
    sfx.deny();
    return;
  }

  if (!active.hasMoved && state.moveTiles) {
    const node = state.moveTiles.get(key(tile.x, tile.y));
    if (node && (tile.x !== active.x || tile.y !== active.y)) {
      playerMove(active, node);
      return;
    }
  }
  if (occupant && occupant.side === 'player' && occupant !== active) {
    state.message = `${occupant.name} acts at position ${state.order.indexOf(occupant.id) + 1} in the order`;
  }
}

function onHover(px, py) {
  const tile = pixelToTile(px, py);
  state.hover = tile;
  if (tile) state.cursor = tile;
}

function onCancel() {
  if (state.screen === 'help') { pressButton('closeHelp'); return; }
  const active = activeUnit();
  if (state.screen === 'play' && active && active.side === 'player' && !state.busy) {
    state.mode = active.hasMoved ? 'attack' : 'move';
    state.message = `${active.name}: move, then act`;
  }
}

function onKey(k) {
  initAudio();
  startMusic();
  if (k === 'm') { pressButton('mute'); return; }
  if (k === 'h') { pressButton(state.screen === 'help' ? 'closeHelp' : 'help'); return; }
  if (k === 'escape') { onCancel(); return; }
  if (state.screen === 'menu' && (k === 'enter' || k === ' ')) { pressButton('start'); return; }
  if (state.screen === 'victory' && k === 'enter') { pressButton('next'); return; }
  if (state.screen === 'defeat' && k === 'enter') { pressButton('retry'); return; }
  if (state.screen === 'campaign' && k === 'enter') { pressButton('again'); return; }
  if (state.screen !== 'play') return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (k === 't') { pressButton('threat'); return; }
  if (moves[k]) {
    const [dx, dy] = moves[k];
    state.cursor = {
      x: Math.max(0, Math.min(VIEW.cols - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(VIEW.rows - 1, state.cursor.y + dy)),
    };
    state.hover = { ...state.cursor };
    const c = tileCentre(state.cursor.x, state.cursor.y);
    state.mouse = { x: c.x, y: c.y };
    return;
  }
  if (k === 'enter' || k === ' ') {
    const c = tileCentre(state.cursor.x, state.cursor.y);
    onClick(c.x, c.y);
    return;
  }
  if (k === '1') pressButton('attack');
  if (k === '2') pressButton('special');
  if (k === '3' || k === 'e') pressButton('wait');
  if (k === 'u') pressButton('undo');
}

loadMap(0);
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  applyShot(state, shotName, {
    loadMap, buildOrder, refreshMoveTiles, refreshThreat, addLog, showBanner,
  });
}

attachInput(canvas, state, { onClick, onHover, onCancel, onKey });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    state.t += dt;
    for (const tw of [...state.tweens]) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.update(k);
      if (k >= 1) {
        state.tweens = state.tweens.filter((x) => x !== tw);
        tw.resolve();
      }
    }
    for (const f of state.floaters) { f.y -= dt * 34; f.life -= dt * 0.85; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const u of state.units) {
      if (u.flash > 0) u.flash -= dt;
      if (u.healGlow > 0) u.healGlow -= dt;
    }
  }
  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest / screenshot driver handle.
window.__banner = {
  state,
  api: {
    startCampaign, nextMap, retryMap, pressButton, onClick, onKey,
    activeUnit, loadMap,
    clickTile(x, y) { const c = tileCentre(x, y); onClick(c.x, c.y); },
    hoverTile(x, y) { state.hover = { x, y }; state.cursor = { x, y }; },
  },
};
