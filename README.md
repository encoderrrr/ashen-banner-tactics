# ashen-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/encoderrrr/ashen-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/encoderrrr/ashen-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Entry for the [make.fun "Make the best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

## The game

**Ashen Banner.** Five heroes — Ser Brann the Banner Knight, Tamsin the
Pike Runner, Wren the Longbow Scout, Maelis the Ember Adept and Odde
the Field Medic — against a mire warband across three maps: the
Saltmarsh Gate river crossing, the Ruined Causeway ambush, and the
Ember Shrine, where the Ash Captain waits. Rout every enemy to clear a
map; clear all three to win the campaign.

Units act one at a time in **initiative order** (fastest first, shown
in the turn-order strip): move over terrain that costs what it should
— pinewood, hills and marsh cost 2, rivers block, the bridge is a
chokepoint — then strike, or strike first and move after. **Blue tiles
are the move range, red dashes the weapon range**, and hovering any
enemy shows the exact **forecast**: damage, hit chance, terrain cover,
the knight's guard aura, crit odds and the counterattack coming back.
A miss always explains itself ("MISS — pinewood cover"). Each hero has
a special on a cooldown — Banner Cleave, Piercing Shot, Ember Nova,
Mend, Hamstring — and the warband's AI scores every tile it can reach
for expected damage, kills, target value, counter risk and cover, so
archers keep their distance, cultists blast clusters, and hounds go
for your medic. Press **T** to paint every tile the enemy can strike
next, **U** to undo a move. Score, battle log, rounds and casualties
carry across the campaign; victory and defeat screens close every map.

## Playing

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network requests, no build step, no external
assets: all art is canvas-drawn and all sound is synthesized WebAudio
(bow twangs, steel, ember crackle, healing chimes, war drums).

- **Mouse** hover for forecast · **click** blue tile to move, ⚔ enemy to strike
- **Arrows / WASD** cursor · **Enter** confirm · **Esc** cancel
- **1** attack · **2** special · **3 / E** wait · **U** undo move
- **T** enemy threat tiles · **H** help · **M** mute

## Layout

- `game/index.html`, `game/style.css` — the page shell
- `game/src/config.js` — terrain rules, unit classes, heroes, three maps
- `game/src/board.js` — Dijkstra movement ranges, weapon ranges, threat tiles
- `game/src/combat.js` — damage forecasts, cover, guard aura, specials
- `game/src/ai.js` — enemy planning: tile/target scoring for every activation
- `game/src/main.js` — initiative turn flow, animated strikes, campaign
- `game/src/render.js` — painted terrain, unit silhouettes, overlays, HUD,
  forecast panel, turn-order strip, menu / help / victory screens
- `game/src/audio.js` — synthesized WebAudio effects and music
- `game/src/input.js` — keyboard and mouse
- `game/src/random.js` — seeded random generator
- `game/src/shots.js` — frozen `?shot=` scenes for the screenshots
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output and writes `dossier.json` via `vendor/makefun-game.ts`
- `shot.mjs` — headless-Chromium screenshot and playtest driver
  (`node shot.mjs shots` / `node shot.mjs play`)

MIT licensed; see `LICENSE`.
