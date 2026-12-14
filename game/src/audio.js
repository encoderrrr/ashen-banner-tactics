// audio.js — every sound synthesized with WebAudio: bow twangs,
// steel, ember crackle, healing chimes, war drums for enemy turns
// and a quiet plucked-string loop under the menu. No audio files.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.12); },
  move() { noise(0.12, 0.06, 500); tone(180, 0.1, 'sine', 0.05, 120); },
  sword() { noise(0.16, 0.22, 2600); tone(1400, 0.12, 'square', 0.05, 500); },
  bow() { tone(900, 0.14, 'triangle', 0.14, 240); noise(0.1, 0.08, 1800); },
  ember() { noise(0.4, 0.2, 900); tone(220, 0.35, 'sawtooth', 0.07, 70); },
  heal() { tone(523, 0.25, 'sine', 0.14); tone(784, 0.35, 'sine', 0.12, null, 0.1); },
  hit() { noise(0.14, 0.24, 700); tone(110, 0.16, 'sine', 0.22, 55); },
  crit() { noise(0.22, 0.3, 1000); tone(1560, 0.2, 'square', 0.08, 700); tone(90, 0.25, 'sine', 0.28, 45); },
  miss() { noise(0.18, 0.1, 3200); },
  death() { tone(320, 0.5, 'triangle', 0.18, 60); noise(0.3, 0.12, 400); },
  drum() { tone(75, 0.3, 'sine', 0.3, 45); tone(75, 0.3, 'sine', 0.24, 45, 0.28); },
  horn() { tone(392, 0.4, 'sawtooth', 0.07); tone(523, 0.55, 'sawtooth', 0.07, null, 0.16); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.15, null, i * 0.22)); },
  ui() { tone(520, 0.06, 'triangle', 0.1); },
  deny() { tone(160, 0.14, 'square', 0.08, 120); },
};

// Sparse plucked notes in D minor; starts after first user gesture.
export function startMusic() {
  if (!ctx || musicTimer) return;
  const notes = [293.7, 349.2, 440, 587.3, 523.3, 440, 349.2, 293.7, 261.6, 349.2, 440, 392];
  let i = 0;
  const pluck = () => {
    if (!muted) {
      tone(notes[i % notes.length], 1.1, 'triangle', 0.045);
      if (i % 4 === 0) tone(notes[i % notes.length] / 2, 1.6, 'sine', 0.05);
    }
    i += 1;
    musicTimer = setTimeout(pluck, 1150);
  };
  pluck();
}
