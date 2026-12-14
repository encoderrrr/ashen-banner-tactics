// config.js — Ashen Banner: view geometry, terrain rules, unit classes,
// named heroes and enemies, and the three campaign maps. Pure data.

export const VIEW = {
  width: 1280, height: 720,
  boardX: 28, boardY: 104, tile: 60, cols: 12, rows: 8,
  panelX: 764, panelW: 488,
};

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, evade: 0, note: 'Open ground.' },
  F: { name: 'Pinewood', cost: 2, def: 2, evade: 20, note: '+2 DEF, +20 evade. Costs 2 to enter.' },
  H: { name: 'High ground', cost: 2, def: 1, evade: 10, note: '+1 DEF, +10 evade; attacks from here +2 DMG, +10 hit.' },
  M: { name: 'Saltmarsh', cost: 2, def: 0, evade: 5, note: 'Sucking mud. Costs 2 to enter, +5 evade.' },
  W: { name: 'River', cost: 99, def: 0, evade: 0, note: 'Impassable water.' },
  R: { name: 'Old ruins', cost: 1, def: 2, evade: 15, note: '+2 DEF, +15 evade behind broken stone.' },
  B: { name: 'Causeway bridge', cost: 1, def: 0, evade: 0, note: 'Planks over the river. A chokepoint.' },
  S: { name: 'Ember shrine', cost: 1, def: 2, evade: 10, note: '+2 DEF, +10 evade. The captain guards it.' },
};

export const CLASSES = {
  knight: {
    title: 'Banner Knight', side: 'player', glyph: 'K', color: '#e8b64c', dark: '#7a5514',
    hp: 34, atk: 11, def: 5, move: 4, range: [1, 1], speed: 6, hit: 92, crit: 8,
    weapon: 'Oathblade & banner shield',
    special: { id: 'cleave', name: 'Banner Cleave', cd: 3, desc: 'Hit every adjacent enemy for 80% damage. No counters.' },
    trait: 'Guard aura: adjacent allies +2 DEF.',
  },
  scout: {
    title: 'Longbow Scout', side: 'player', glyph: 'S', color: '#7fd08a', dark: '#2c5f3a',
    hp: 24, atk: 10, def: 2, move: 5, range: [2, 3], speed: 9, hit: 90, crit: 18,
    weapon: 'Yew longbow (range 2-3)',
    special: { id: 'pierce', name: 'Piercing Shot', cd: 3, desc: 'Range 2-4, +3 damage, ignores terrain cover.' },
    trait: 'Deadeye: 18% critical chance.',
  },
  adept: {
    title: 'Ember Adept', side: 'player', glyph: 'A', color: '#ff8a5c', dark: '#8a3a1e',
    hp: 22, atk: 12, def: 1, move: 4, range: [1, 2], speed: 7, hit: 88, crit: 10,
    weapon: 'Cinder staff (range 1-2)',
    special: { id: 'nova', name: 'Ember Nova', cd: 4, desc: 'Blast a tile at range 1-3; enemies on and beside it burn.' },
    trait: 'Ember magic halves enemy DEF.',
  },
  medic: {
    title: 'Field Medic', side: 'player', glyph: 'M', color: '#f2e6c9', dark: '#8a7a4a',
    hp: 25, atk: 6, def: 2, move: 5, range: [1, 2], speed: 8, hit: 85, crit: 5,
    weapon: 'Sling & herb satchel (range 1-2)',
    special: { id: 'mend', name: 'Mend', cd: 2, desc: 'Heal an ally within 2 tiles for 14 HP and clear Slow.' },
    trait: 'Keep her alive: the only healer.',
  },
  runner: {
    title: 'Pike Runner', side: 'player', glyph: 'P', color: '#6fc3df', dark: '#27586e',
    hp: 27, atk: 9, def: 3, move: 6, range: [1, 1], speed: 11, hit: 94, crit: 14,
    weapon: 'Ash pike',
    special: { id: 'hamstring', name: 'Hamstring', cd: 3, desc: 'Melee hit that Slows: -4 initiative, -2 move next round.' },
    trait: 'Fastest on the field: acts first, moves 6.',
  },
  brute: {
    title: 'Husk Brute', side: 'enemy', glyph: 'B', color: '#b0563f', dark: '#5e2a1e',
    hp: 38, atk: 12, def: 4, move: 4, range: [1, 1], speed: 4, hit: 86, crit: 6,
    weapon: 'Root maul',
    special: { id: 'cleave', name: 'Maul Sweep', cd: 3, desc: 'Hits every adjacent foe.' },
    trait: 'Slow, huge, hits like a falling tree.',
  },
  archer: {
    title: 'Mire Archer', side: 'enemy', glyph: 'r', color: '#9a7fd0', dark: '#4a3670',
    hp: 22, atk: 8, def: 1, move: 4, range: [2, 3], speed: 8, hit: 88, crit: 12,
    weapon: 'Reed bow (range 2-3)',
    special: { id: 'pierce', name: 'Thorn Shot', cd: 3, desc: 'A shot that ignores cover.' },
    trait: 'Stays back and picks at your medic.',
  },
  cultist: {
    title: 'Cinder Cultist', side: 'enemy', glyph: 'C', color: '#d95f8e', dark: '#6e2440',
    hp: 21, atk: 10, def: 1, move: 4, range: [1, 2], speed: 7, hit: 86, crit: 10,
    weapon: 'Ash censer (range 1-2)',
    special: { id: 'nova', name: 'Ash Nova', cd: 4, desc: 'Blasts clustered heroes.' },
    trait: 'Punishes heroes who bunch together.',
  },
  hound: {
    title: 'Thorn Hound', side: 'enemy', glyph: 'H', color: '#c9a24d', dark: '#6e5518',
    hp: 20, atk: 8, def: 1, move: 7, range: [1, 1], speed: 12, hit: 90, crit: 12,
    weapon: 'Thorn fangs',
    special: { id: 'hamstring', name: 'Savage Bite', cd: 3, desc: 'A bite that Slows.' },
    trait: 'Moves 7 and acts before almost everyone.',
  },
  lancer: {
    title: 'Mire Lancer', side: 'enemy', glyph: 'L', color: '#5f9e8f', dark: '#274f45',
    hp: 28, atk: 10, def: 3, move: 5, range: [1, 1], speed: 7, hit: 90, crit: 10,
    weapon: 'Bog lance',
    special: { id: 'hamstring', name: 'Leg Sweep', cd: 3, desc: 'A sweep that Slows.' },
    trait: 'Mobile and sturdy; screens the archers.',
  },
  captain: {
    title: 'Ash Captain', side: 'enemy', glyph: '★', color: '#e04a3a', dark: '#6e1a12',
    hp: 50, atk: 14, def: 5, move: 5, range: [1, 1], speed: 8, hit: 92, crit: 12,
    weapon: 'Captain’s emberbrand',
    special: { id: 'cleave', name: 'Emberbrand Sweep', cd: 3, desc: 'Hits every adjacent hero.' },
    trait: 'Boss. Rout the warband to end the campaign.',
  },
};

export const HEROES = [
  { cls: 'knight', name: 'Ser Brann' },
  { cls: 'runner', name: 'Tamsin' },
  { cls: 'scout', name: 'Wren' },
  { cls: 'adept', name: 'Maelis' },
  { cls: 'medic', name: 'Odde' },
];

// Terrain rows are 12 wide, 8 tall. Player deploys left, warband right.
export const MAPS = [
  {
    name: 'Map 1 · Saltmarsh Gate',
    short: 'Saltmarsh Gate',
    objective: 'Rout the warband at the river gate',
    intro: 'Hold the bridge, use the pinewood, and do not let the hounds reach Odde.',
    terrain: [
      '..F...F.W..F',
      '.F..H...W.M.',
      '..M.HH.FW...',
      '....F...B..R',
      '.R....M.W.F.',
      '..F..HH.W...',
      '.M...F..W.H.',
      '...R....W..F',
    ],
    deploy: { knight: [1, 3], runner: [2, 5], scout: [1, 1], adept: [1, 6], medic: [2, 3] },
    enemies: [
      ['hound', 'Thorn Hound', 9, 4], ['hound', 'Thorn Hound', 9, 2],
      ['lancer', 'Mire Lancer', 10, 5], ['brute', 'Husk Brute', 10, 3],
      ['archer', 'Mire Archer', 11, 1], ['cultist', 'Cinder Cultist', 10, 6],
      ['archer', 'Mire Archer', 11, 6],
    ],
  },
  {
    name: 'Map 2 · Ruined Causeway',
    short: 'Ruined Causeway',
    objective: 'Cross the causeway and rout the ambush',
    intro: 'Ruins break the archers’ sightlines. The high ground is worth two turns of blood.',
    terrain: [
      '.F.R....R.F.',
      '....WWWW....',
      '..H.W..W.H..',
      '.R..B..B..R.',
      '....B..B....',
      '..F.W..W.F..',
      '.H..WWWW..H.',
      '..R......R..',
    ],
    deploy: { knight: [1, 3], runner: [2, 4], scout: [0, 2], adept: [1, 5], medic: [0, 4] },
    enemies: [
      ['lancer', 'Mire Lancer', 9, 3], ['lancer', 'Mire Lancer', 9, 4],
      ['brute', 'Husk Brute', 10, 4], ['archer', 'Mire Archer', 11, 2],
      ['archer', 'Mire Archer', 11, 5], ['cultist', 'Cinder Cultist', 10, 6],
      ['hound', 'Thorn Hound', 8, 6], ['cultist', 'Cinder Cultist', 11, 0],
    ],
  },
  {
    name: 'Map 3 · The Ember Shrine',
    short: 'The Ember Shrine',
    objective: 'Defeat the Ash Captain and rout the warband',
    intro: 'The captain holds the shrine stones. Spread out — the cultists are waiting for a cluster.',
    terrain: [
      '..F....F..F.',
      '.H..RR....H.',
      '....R.SS....',
      '.F.....SS.F.',
      '..M..F......',
      '....HH...R..',
      '.F..HH..F...',
      '...M....M...',
    ],
    deploy: { knight: [1, 3], runner: [2, 4], scout: [1, 1], adept: [1, 6], medic: [2, 2] },
    enemies: [
      ['captain', 'Ash Captain', 8, 3], ['brute', 'Husk Brute', 9, 4],
      ['lancer', 'Mire Lancer', 7, 5], ['archer', 'Mire Archer', 11, 1],
      ['archer', 'Mire Archer', 11, 6], ['cultist', 'Cinder Cultist', 9, 1],
      ['cultist', 'Cinder Cultist', 9, 6], ['hound', 'Thorn Hound', 6, 3],
    ],
  },
];
