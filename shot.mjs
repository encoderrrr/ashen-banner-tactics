// shot.mjs — headless-Chromium driver for Ashen Banner.
//   node shot.mjs shots   capture the four frozen ?shot= scenes, 1280x720
//   node shot.mjs play    scripted playtest: menu, start, enemy hounds
//                         act, heroes move and strike, rounds advance
// Node standard library only; talks CDP to the local Chromium build.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1252/chrome-linux/chrome';
const PORT = 9367;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function serveGame() {
  const root = new URL('./game/', import.meta.url).pathname;
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function launch() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--disable-dev-shm-usage', '--user-data-dir=/tmp/ashen-banner-chrome-profile',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,760',
    '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return chrome;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chromium did not start');
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
    if (data.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + JSON.stringify(data.params.exceptionDetails).slice(0, 300));
    }
    if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      errors.push('console: ' + JSON.stringify(data.params.args).slice(0, 300));
    }
    if (data.method === 'Network.loadingFailed') {
      errors.push('network: ' + JSON.stringify(data.params).slice(0, 200));
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.result && res.result.exceptionDetails) {
      throw new Error('evaluate failed: ' + JSON.stringify(res.result.exceptionDetails).slice(0, 400));
    }
    return res.result.result.value;
  };
  const goto = async (url) => { await send('Page.navigate', { url }); await sleep(1300); };
  const key = async (keyName, code) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code });
    await sleep(60);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code });
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const screenshot = async () => {
    const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 87 });
    return Buffer.from(res.result.data, 'base64');
  };
  return { send, evaluate, goto, key, click, screenshot, errors, close: () => ws.close() };
}

async function takeShots(base) {
  const page = await connect();
  mkdirSync(new URL('./screenshots/', import.meta.url).pathname, { recursive: true });
  const scenes = [
    ['cover', '1-cover.jpg'],
    ['menu', '2-menu.jpg'],
    ['nova', '3-ember-nova.jpg'],
    ['victory', '4-map-cleared.jpg'],
  ];
  for (const [scene, file] of scenes) {
    await page.goto(`${base}/?shot=${scene}`);
    const state = await page.evaluate(
      'window.__banner.state.screen + " round " + window.__banner.state.round'
      + ' + " active " + (window.__banner.api.activeUnit() || {}).name'
      + ' + " enemies " + window.__banner.state.units.filter(u=>u.side==="enemy"&&u.hp>0).length');
    const bytes = await page.screenshot();
    writeFileSync(new URL(`./screenshots/${file}`, import.meta.url).pathname, bytes);
    console.log(file, bytes.length, 'bytes, state', state);
  }
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

async function waitFor(page, expression, label, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await page.evaluate(expression)) return true;
    await sleep(250);
  }
  console.log('TIMEOUT waiting for', label,
    await page.evaluate('JSON.stringify({screen:window.__banner.state.screen,busy:window.__banner.state.busy,active:(window.__banner.api.activeUnit()||{}).name,round:window.__banner.state.round})'));
  return false;
}

const PLAYER_READY = 'window.__banner.state.screen==="play" && !window.__banner.state.busy'
  + ' && window.__banner.api.activeUnit() && window.__banner.api.activeUnit().side==="player"';

async function playtest(base) {
  const page = await connect();
  const ev = page.evaluate;
  await page.goto(`${base}/`);
  console.log('menu screen:', await ev('window.__banner.state.screen'),
    'units:', await ev('window.__banner.state.units.length'),
    'order:', await ev('window.__banner.state.order.map(id=>window.__banner.state.units.find(u=>u.id===id).name).join(" > ")'));
  await page.click(640, 609); // START CAMPAIGN
  await sleep(400);
  console.log('after start:', await ev('window.__banner.state.screen'),
    'active:', await ev('(window.__banner.api.activeUnit()||{}).name'),
    'busy (enemy hounds first):', await ev('window.__banner.state.busy'));

  let activations = 0;
  let strikes = 0;
  for (let turn = 0; turn < 16; turn++) {
    const ready = await waitFor(page, PLAYER_READY, 'player activation');
    if (!ready) break;
    const info = await ev(`(() => {
      const s = window.__banner.state;
      const a = window.__banner.api.activeUnit();
      return { name: a.name, cls: a.cls, round: s.round, moveTiles: s.moveTiles ? s.moveTiles.size : 0,
        hp: a.hp, enemies: s.units.filter(u=>u.side==='enemy'&&u.hp>0).length };
    })()`);
    console.log(`activation ${turn + 1}:`, JSON.stringify(info));
    if (info.round >= 3 || info.enemies === 0) break;
    activations += 1;

    // Move to the reachable tile closest to an enemy, preferring one
    // from which a strike is possible.
    const dest = await ev(`(() => {
      const s = window.__banner.state;
      const a = window.__banner.api.activeUnit();
      const foes = s.units.filter(u=>u.side==='enemy'&&u.hp>0);
      let best = null;
      for (const node of s.moveTiles.values()) {
        const d = Math.min(...foes.map(f=>Math.abs(f.x-node.x)+Math.abs(f.y-node.y)));
        const canHit = foes.some(f=>{ const dd=Math.abs(f.x-node.x)+Math.abs(f.y-node.y);
          return dd>=a.range[0]&&dd<=a.range[1]; });
        const score = (canHit?100:0) - d*4 - node.cost;
        if (!best || score > best.score) best = { x: node.x, y: node.y, score, canHit };
      }
      return best;
    })()`);
    if (dest && (dest.x !== await ev('window.__banner.api.activeUnit().x')
      || dest.y !== await ev('window.__banner.api.activeUnit().y'))) {
      await ev(`window.__banner.api.clickTile(${dest.x}, ${dest.y})`);
      await waitFor(page, PLAYER_READY + ' && window.__banner.api.activeUnit().hasMoved', 'move done', 8000);
      console.log('  moved to', dest.x, dest.y, 'canHit', dest.canHit);
    }
    // Strike the weakest enemy in range, else Wait.
    const target = await ev(`(() => {
      const s = window.__banner.state;
      const a = window.__banner.api.activeUnit();
      const foes = s.units.filter(u=>u.side==='enemy'&&u.hp>0)
        .filter(f=>{ const d=Math.abs(f.x-a.x)+Math.abs(f.y-a.y);
          return d>=a.range[0]&&d<=a.range[1]; })
        .sort((p,q)=>p.hp-q.hp);
      return foes.length ? { x: foes[0].x, y: foes[0].y, name: foes[0].name, hp: foes[0].hp } : null;
    })()`);
    if (target) {
      await ev(`window.__banner.api.hoverTile(${target.x}, ${target.y})`);
      await sleep(150);
      await ev(`window.__banner.api.clickTile(${target.x}, ${target.y})`);
      strikes += 1;
      console.log('  struck', target.name, 'hp was', target.hp);
      // Attack-then-move is allowed: if this hero struck without moving,
      // the activation is still open — close it with Wait.
      await waitFor(page, `!window.__banner.state.busy
        || !window.__banner.api.activeUnit()
        || window.__banner.api.activeUnit().name!==${JSON.stringify(info.name)}`,
        'strike resolved', 8000);
      const stillActive = await ev(`window.__banner.state.screen==='play' && !window.__banner.state.busy
        && window.__banner.api.activeUnit() && window.__banner.api.activeUnit().name===${JSON.stringify(info.name)}
        && window.__banner.api.activeUnit().hasActed && !window.__banner.api.activeUnit().hasMoved`);
      if (stillActive) {
        const waitBtn = await ev(`(() => { const b = window.__banner.state.buttons.find(b=>b.id==='wait');
          return b ? { x: b.x + b.w/2, y: b.y + b.h/2 } : null; })()`);
        if (waitBtn) await page.click(waitBtn.x, waitBtn.y);
        console.log('  then Wait (struck before moving)');
      }
    } else {
      const waitBtn = await ev(`(() => { const b = window.__banner.state.buttons.find(b=>b.id==='wait');
        return b ? { x: b.x + b.w/2, y: b.y + b.h/2 } : null; })()`);
      if (waitBtn) await page.click(waitBtn.x, waitBtn.y);
      console.log('  waited (no target in range)');
    }
    await sleep(300);
  }

  await waitFor(page, PLAYER_READY, 'final player activation', 20000);
  console.log('final:', await ev(`JSON.stringify({
    screen: window.__banner.state.screen, round: window.__banner.state.round,
    score: window.__banner.state.score,
    heroes: window.__banner.state.units.filter(u=>u.side==='player').map(u=>u.name+' '+u.hp+'/'+u.maxHp),
    enemiesLeft: window.__banner.state.units.filter(u=>u.side==='enemy'&&u.hp>0).length,
    damageDealt: window.__banner.state.stats.damageDealt,
    damageTaken: window.__banner.state.stats.damageTaken,
  })`));
  console.log('log tail:', await ev('window.__banner.state.log.slice(-6).join(" | ")'));
  console.log('player activations driven:', activations, 'strikes:', strikes);

  await page.key('t', 'KeyT');
  await sleep(250);
  console.log('threat on:', await ev('window.__banner.state.showThreat'),
    'threat tiles:', await ev('window.__banner.state.threatSet ? window.__banner.state.threatSet.size : 0'));
  await page.key('h', 'KeyH');
  await sleep(250);
  console.log('help screen:', await ev('window.__banner.state.screen'));
  await page.key('Escape', 'Escape');
  await sleep(250);
  console.log('back to:', await ev('window.__banner.state.screen'));
  await page.key('m', 'KeyM');
  await sleep(150);
  console.log('muted:', await ev('window.__banner.state.muted'));
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

const server = await serveGame();
const base = `http://127.0.0.1:${server.address().port}`;
const chrome = await launch();
try {
  if (process.argv[2] === 'play') await playtest(base);
  else await takeShots(base);
} finally {
  chrome.kill();
  server.close();
}
