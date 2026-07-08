// Seedable RNG so operation resolution stays deterministic and testable.
// Only dice rolls and tactic draws consume randomness; everything after
// the roll resolves deterministically from visible state (design §7, §19).

export type Rng = () => number;

/** mulberry32 — small, fast, seedable PRNG returning [0, 1). */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff);
}
