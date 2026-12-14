// board.js — grid geometry, terrain lookup, Dijkstra movement ranges
// with terrain costs, weapon-range diamonds and enemy threat tiles.

import { TERRAIN, VIEW } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < VIEW.cols && y < VIEW.rows;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainChar(map, x, y) {
  if (!inBounds(x, y)) return 'W';
  return map.terrain[y][x];
}

export function terrainAt(map, x, y) {
  return TERRAIN[terrainChar(map, x, y)];
}

export function livingUnits(state) {
  return state.units.filter((u) => u.hp > 0);
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Enemies block passage; allies may be
// passed through but not stopped on. Returns Map key -> {x,y,cost,path}.
export function movementRange(state, unit) {
  const budget = Math.max(1, unit.move - (unit.slow ? 2 : 0));
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state.map, nx, ny).cost;
      if (step >= 99) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// All tiles a weapon with range [lo,hi] can strike from (x,y).
export function rangeTiles(x, y, lo, hi) {
  const tiles = [];
  for (let ty = 0; ty < VIEW.rows; ty++) {
    for (let tx = 0; tx < VIEW.cols; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

export function inWeaponRange(unit, tx, ty, lo = unit.range[0], hi = unit.range[1]) {
  const d = manhattan(unit.x, unit.y, tx, ty);
  return d >= lo && d <= hi;
}

// Tiles any living enemy could strike next activation (move + weapon),
// shown with the D key so positioning decisions are informed.
export function threatTiles(state) {
  const threatened = new Set();
  for (const enemy of livingUnits(state)) {
    if (enemy.side !== 'enemy') continue;
    const reach = movementRange(state, enemy);
    for (const node of reach.values()) {
      for (const t of rangeTiles(node.x, node.y, enemy.range[0], enemy.range[1])) {
        threatened.add(key(t.x, t.y));
      }
    }
  }
  return threatened;
}

// Screen-space centre of a tile, for rendering and animation.
export function tileCentre(x, y) {
  return {
    x: VIEW.boardX + x * VIEW.tile + VIEW.tile / 2,
    y: VIEW.boardY + y * VIEW.tile + VIEW.tile / 2,
  };
}

export function pixelToTile(px, py) {
  const x = Math.floor((px - VIEW.boardX) / VIEW.tile);
  const y = Math.floor((py - VIEW.boardY) / VIEW.tile);
  return inBounds(x, y) ? { x, y } : null;
}
