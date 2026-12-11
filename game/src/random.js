// A small seeded random number generator (mulberry32): the same seed gives the
// same mountain, the same quest and the same clues, which is what makes the
// game fair, the screenshot scenes repeatable and every run checkable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export function randInt(random, n) {
  return Math.floor(random() * n);
}

/** Pick one element of an array, consuming one draw. */
export function randPick(random, list) {
  return list[randInt(random, list.length)];
}

/** Fisher-Yates shuffle of a copy, consuming draws in a fixed order. */
export function randShuffle(random, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randInt(random, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
