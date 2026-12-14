// random.js — small seeded RNG so battles are reproducible in tests
// and the screenshot scenes pose exactly the same way every time.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return {
    next() {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    },
    int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); },
    chance(pct) { return this.next() * 100 < pct; },
    pick(list) { return list[Math.floor(this.next() * list.length)]; },
  };
}

// Deterministic per-tile hash for terrain decoration (grass tufts,
// tree shapes, wave phase) that never flickers between frames.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
