// shots.js — frozen ?shot= scenes for the screenshots: real game
// state posed at the moments that show the whole tactics loop (cover
// battle with move + weapon ranges and a forecast, menu, Ember Nova
// targeting on the boss map, map cleared). No edits, no composites.

function place(state, cls, occurrence, x, y, hp) {
  const unit = state.units.filter((u) => u.cls === cls)[occurrence];
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  unit.turnStart = { x, y };
  return unit;
}

function setActive(state, unit, actedBefore = true) {
  state.activeId = unit.id;
  state.orderIndex = state.order.indexOf(unit.id);
  state.actedIds = new Set();
  if (actedBefore) {
    for (let i = 0; i < state.orderIndex; i++) state.actedIds.add(state.order[i]);
  }
  unit.hasMoved = false;
  unit.hasActed = false;
  state.cursor = { x: unit.x, y: unit.y };
}

function common(state, api) {
  state.frozen = true;
  state.t = 12.3;
  state.busy = false;
  state.banner = null;
  state.screen = 'play';
  api.buildOrder();
}

export function applyShot(state, name, api) {
  if (name === 'menu') {
    api.loadMap(0);
    common(state, api);
    state.screen = 'menu';
    state.round = 1;
    state.score = 0;
    return;
  }

  if (name === 'nova') {
    api.loadMap(2);
    // Round 4 at the shrine: Maelis lines up an Ember Nova on the
    // captain and the brute while Ser Brann holds the stones.
    place(state, 'knight', 0, 7, 3, 26);
    place(state, 'runner', 0, 6, 6, 19);
    place(state, 'scout', 0, 4, 2, 24);
    const adept = place(state, 'adept', 0, 6, 4, 17);
    place(state, 'medic', 0, 5, 5, 25);
    place(state, 'captain', 0, 8, 3, 38);
    place(state, 'brute', 0, 9, 4, 29);
    place(state, 'lancer', 0, 7, 5, 21);
    place(state, 'archer', 0, 11, 1, 22);
    place(state, 'archer', 1, 11, 6, 14);
    place(state, 'cultist', 0, 9, 1, 21);
    place(state, 'cultist', 1, 9, 6, 12);
    place(state, 'hound', 0, 6, 3, 0);
    state.round = 4;
    state.score = 980;
    state.stats.kills.player = 1;
    state.stats.damageDealt = 121;
    state.stats.damageTaken = 63;
    common(state, api);
    setActive(state, adept);
    state.mode = 'special';
    state.hover = { x: 8, y: 4 };
    state.message = 'Ember Nova: click a highlighted target';
    state.log = [
      'Thorn Hound bites Tamsin for 7 — slowed!',
      'Wren hits Cinder Cultist for 9 (12 HP left).',
      'Ash Captain hits Ser Brann for 8 (26 HP left).',
      'Odde mends Tamsin for 14 HP.',
      'Maelis unleashes Ember Nova…',
    ];
    api.refreshMoveTiles();
    return;
  }

  if (name === 'victory') {
    api.loadMap(0);
    place(state, 'knight', 0, 8, 3, 24);
    place(state, 'runner', 0, 9, 4, 16);
    place(state, 'scout', 0, 6, 2, 24);
    place(state, 'adept', 0, 7, 5, 15);
    place(state, 'medic', 0, 7, 3, 21);
    for (const enemy of state.units.filter((u) => u.side === 'enemy')) enemy.hp = 0;
    state.round = 5;
    state.score = 1240;
    state.stats.kills.player = 7;
    state.stats.damageDealt = 168;
    state.stats.damageTaken = 74;
    common(state, api);
    const knight = state.units.find((u) => u.cls === 'knight');
    setActive(state, knight, false);
    state.screen = 'victory';
    state.hover = null;
    state.log = [
      'Maelis blasts Husk Brute for 11 — routed!',
      'Victory on Saltmarsh Gate! Bonus +325.',
    ];
    api.refreshMoveTiles();
    return;
  }

  // Cover: round 3 at the river gate. Wren the scout is active in the
  // pinewood — blue move range, red weapon range, forecast on the brute.
  api.loadMap(0);
  place(state, 'knight', 0, 7, 4, 29);
  place(state, 'runner', 0, 6, 5, 20);
  const scout = place(state, 'scout', 0, 6, 2, 24);
  place(state, 'adept', 0, 4, 6, 18);
  place(state, 'medic', 0, 5, 4, 25);
  place(state, 'hound', 0, 9, 4, 13);
  place(state, 'hound', 1, 9, 2, 20);
  place(state, 'lancer', 0, 10, 5, 19);
  place(state, 'brute', 0, 8, 3, 27);
  place(state, 'archer', 0, 11, 1, 22);
  place(state, 'cultist', 0, 10, 6, 21);
  place(state, 'archer', 1, 11, 6, 0);
  state.round = 3;
  state.score = 420;
  state.stats.kills.player = 1;
  state.stats.damageDealt = 64;
  state.stats.damageTaken = 31;
  common(state, api);
  setActive(state, scout);
  state.mode = 'move';
  state.hover = { x: 8, y: 3 };
  state.message = 'Wren: move, then act';
  state.trail = [[4, 5], [5, 5], [6, 5]];
  state.floaters = [
    { x: 28 + 8 * 60 + 30, y: 104 + 3 * 60 - 6, str: '-8', color: '#ff8a75', size: 22, life: 1.2 },
  ];
  state.log = [
    'Thorn Hound bites Ser Brann for 5 (29 HP left).',
    'Tamsin hamstrings Mire Lancer for 6 — slowed!',
    'Maelis hits Mire Archer for 11 — routed!',
    'Mire Archer misses Odde: pinewood cover.',
    'Wren takes aim at the Husk Brute on the bridge…',
  ];
  api.refreshMoveTiles();
}
