// combat.js — damage forecasts the player can trust: terrain cover,
// high ground, the knight's guard aura, crits and counters, plus the
// special-ability rules each class brings to the field.

import { CLASSES } from './config.js';
import { manhattan, terrainAt, unitAt } from './board.js';

export function guardBonus(state, defender) {
  if (defender.side !== 'player' || defender.cls === 'knight') return 0;
  const knight = state.units.find((u) => u.hp > 0 && u.cls === 'knight');
  if (!knight) return 0;
  return manhattan(knight.x, knight.y, defender.x, defender.y) === 1 ? 2 : 0;
}

export function coverOf(state, unit) {
  const t = terrainAt(state.map, unit.x, unit.y);
  return { name: t.name, def: t.def, evade: t.evade };
}

// The exact numbers shown in the forecast panel before a strike lands.
// opts: { pierce, damageScale, magic, fromX, fromY }
export function forecastAttack(state, attacker, defender, opts = {}) {
  const cover = opts.pierce ? { name: 'pierced cover', def: 0, evade: 0 } : coverOf(state, defender);
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const onHill = terrainAt(state.map, fromX, fromY).name === 'High ground';
  const guard = opts.pierce ? 0 : guardBonus(state, defender);
  const defTotal = opts.magic
    ? Math.floor((defender.def + cover.def + guard) / 2)
    : defender.def + cover.def + guard;
  const scale = opts.damageScale ?? 1;
  const raw = attacker.atk + (opts.bonusDamage ?? 0) + (onHill ? 2 : 0);
  const damage = Math.max(1, Math.round(raw * scale) - defTotal);
  const hit = Math.max(5, Math.min(100,
    attacker.hit + (onHill ? 10 : 0) + (opts.bonusHit ?? 0) - cover.evade));
  const critDamage = Math.max(damage + 1, Math.floor(damage * 1.5));
  const d = manhattan(defender.x, defender.y, fromX, fromY);
  const canCounter = !opts.noCounter && defender.hp > damage
    && d >= defender.range[0] && d <= defender.range[1];
  let counter = null;
  if (canCounter) {
    const back = forecastAttack(state, defender, attacker, {
      damageScale: 0.7, noCounter: true, fromX: defender.x, fromY: defender.y,
    });
    counter = { damage: back.damage, hit: back.hit };
  }
  return {
    damage, hit, crit: attacker.crit, critDamage,
    kills: damage >= defender.hp,
    coverName: cover.name, coverDef: cover.def, coverEvade: cover.evade,
    guard, onHill, counter,
    expected: Math.round(damage * hit / 100 * 10) / 10,
  };
}

// Roll one strike. Returns {hit, crit, damage, reason} — the reason is
// shown to the player so a miss always explains itself.
export function rollStrike(state, attacker, defender, opts = {}) {
  const f = forecastAttack(state, attacker, defender, opts);
  if (!state.rng.chance(f.hit)) {
    const why = f.coverEvade >= 15
      ? `MISS — ${f.coverName.toLowerCase()} cover (${f.coverEvade} evade)`
      : f.coverEvade > 0
        ? `MISS — slipped behind ${f.coverName.toLowerCase()}`
        : 'MISS — the blow went wide';
    return { hit: false, crit: false, damage: 0, forecast: f, reason: why };
  }
  const crit = state.rng.chance(f.crit);
  const variance = state.rng.int(-1, 2);
  const damage = Math.max(1, (crit ? f.critDamage : f.damage) + variance);
  return { hit: true, crit, damage, forecast: f, reason: crit ? 'CRITICAL!' : '' };
}

export function applyDamage(state, unit, damage) {
  unit.hp = Math.max(0, unit.hp - damage);
  unit.flash = 0.35;
  if (unit.hp === 0) {
    unit.deadAt = state.t;
    state.stats.kills[unit.side === 'enemy' ? 'player' : 'enemy'] += 1;
    if (unit.side === 'enemy') state.score += unit.cls === 'captain' ? 500 : 100;
  }
  return unit.hp === 0;
}

// Who a special ability would affect from a chosen target tile/unit.
export function specialTargets(state, unit, tx, ty) {
  const id = CLASSES[unit.cls].special.id;
  const foes = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  if (id === 'cleave') return foes.filter((u) => manhattan(unit.x, unit.y, u.x, u.y) === 1);
  if (id === 'nova') return foes.filter((u) => manhattan(tx, ty, u.x, u.y) <= 1);
  if (id === 'mend') {
    const ally = unitAt(state, tx, ty);
    return ally && ally.side === unit.side ? [ally] : [];
  }
  const target = unitAt(state, tx, ty);
  return target && target.side !== unit.side ? [target] : [];
}

export function specialRange(unit) {
  const id = CLASSES[unit.cls].special.id;
  if (id === 'cleave' || id === 'hamstring') return [1, 1];
  if (id === 'pierce') return [2, 4];
  if (id === 'nova') return [1, 3];
  if (id === 'mend') return [0, 2];
  return unit.range;
}

export function specialReady(unit) {
  return unit.cooldown <= 0;
}
