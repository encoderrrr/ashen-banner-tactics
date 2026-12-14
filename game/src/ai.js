// ai.js — the warband's brain. Every enemy activation scores every
// reachable tile against every hero it could strike from there:
// expected damage, kills, target value, counter risk, terrain cover
// and spacing. Specials fire when they clearly beat a normal attack.

import { CLASSES } from './config.js';
import { manhattan, movementRange, terrainAt } from './board.js';
import { forecastAttack, specialReady } from './combat.js';

const TARGET_VALUE = { medic: 26, adept: 20, scout: 18, runner: 12, knight: 8 };

function scoreAttack(state, enemy, hero, fromX, fromY, opts = {}) {
  const f = forecastAttack(state, enemy, hero, { ...opts, fromX, fromY });
  let score = f.expected * 3;
  if (f.kills && f.hit >= 70) score += 90;
  else if (f.kills) score += 45;
  score += (TARGET_VALUE[hero.cls] ?? 10) * (1 - hero.hp / hero.maxHp * 0.5);
  if (hero.hp <= f.damage) score += 18; // finish the wounded
  if (f.counter) score -= f.counter.damage * f.counter.hit / 100 * 1.6;
  const cover = terrainAt(state.map, fromX, fromY);
  score += cover.def * 3 + cover.evade * 0.12;
  if (cover.name === 'High ground') score += 6;
  // Archers and cultists hate standing next to a blade.
  if (enemy.range[0] >= 2 && manhattan(fromX, fromY, hero.x, hero.y) === 1) score -= 25;
  return { score, forecast: f };
}

// Returns { path, action } where action is one of:
// {type:'attack', targetId} {type:'special', tx, ty, targetId} {type:'wait'}
export function planEnemyTurn(state, enemy) {
  const heroes = state.units.filter((u) => u.hp > 0 && u.side === 'player');
  if (!heroes.length) return { path: [[enemy.x, enemy.y]], action: { type: 'wait' } };
  const reach = movementRange(state, enemy);
  const specialId = CLASSES[enemy.cls].special.id;
  let best = null;

  const consider = (candidate) => {
    if (!best || candidate.score > best.score) best = candidate;
  };

  for (const node of reach.values()) {
    const { x, y, path } = node;
    // Normal attacks from this tile.
    for (const hero of heroes) {
      const d = manhattan(x, y, hero.x, hero.y);
      if (d < enemy.range[0] || d > enemy.range[1]) continue;
      const { score } = scoreAttack(state, enemy, hero, x, y);
      consider({ score, path, action: { type: 'attack', targetId: hero.id } });
    }
    if (!specialReady(enemy)) continue;
    if (specialId === 'cleave') {
      const adjacent = heroes.filter((h) => manhattan(x, y, h.x, h.y) === 1);
      if (adjacent.length >= 2) {
        let score = 14;
        for (const hero of adjacent) {
          score += scoreAttack(state, enemy, hero, x, y, { damageScale: 0.8, noCounter: true }).score;
        }
        consider({ score, path, action: { type: 'special', tx: x, ty: y } });
      }
    } else if (specialId === 'nova') {
      for (let ty = 0; ty < 8; ty++) {
        for (let tx = 0; tx < 12; tx++) {
          const d = manhattan(x, y, tx, ty);
          if (d < 1 || d > 3) continue;
          const caught = heroes.filter((h) => manhattan(tx, ty, h.x, h.y) <= 1);
          if (caught.length < 2) continue;
          let score = 10;
          for (const hero of caught) {
            score += scoreAttack(state, enemy, hero, x, y,
              { damageScale: 0.75, magic: true, noCounter: true }).score;
          }
          consider({ score, path, action: { type: 'special', tx, ty } });
        }
      }
    } else if (specialId === 'pierce') {
      for (const hero of heroes) {
        const d = manhattan(x, y, hero.x, hero.y);
        if (d < 2 || d > 4) continue;
        const cover = terrainAt(state.map, hero.x, hero.y);
        if (cover.evade < 10 && d <= enemy.range[1]) continue; // save it
        const { score } = scoreAttack(state, enemy, hero, x, y,
          { pierce: true, bonusDamage: 3 });
        consider({ score: score + 4, path, action: { type: 'special', tx: hero.x, ty: hero.y, targetId: hero.id } });
      }
    } else if (specialId === 'hamstring') {
      for (const hero of heroes) {
        if (manhattan(x, y, hero.x, hero.y) !== 1 || hero.slow) continue;
        if (hero.cls !== 'runner' && hero.cls !== 'medic' && hero.cls !== 'scout') continue;
        const { score } = scoreAttack(state, enemy, hero, x, y, { damageScale: 0.7 });
        consider({ score: score + 16, path, action: { type: 'special', tx: hero.x, ty: hero.y, targetId: hero.id } });
      }
    }
  }

  if (best && best.score > 8) return best;

  // No good strike: advance toward the nearest hero, preferring cover
  // and stopping at a sensible distance for ranged units.
  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => manhattan(node.x, node.y, h.x, h.y)));
    const cover = terrainAt(state.map, node.x, node.y);
    let score = -nearest * 6 + cover.def * 3 + cover.evade * 0.15;
    if (enemy.range[0] >= 2 && nearest < 2) score -= 30;
    if (enemy.range[0] >= 2 && nearest >= 2 && nearest <= 3) score += 10;
    // Do not abandon the shrine lightly.
    if (enemy.cls === 'captain' && cover.name === 'Ember shrine') score += 22;
    if (!advance || score > advance.score) {
      advance = { score, path: node.path, action: { type: 'wait' } };
    }
  }
  return advance || { path: [[enemy.x, enemy.y]], action: { type: 'wait' } };
}
