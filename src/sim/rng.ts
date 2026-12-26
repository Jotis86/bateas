/** Generador pseudoaleatorio con semilla (mulberry32). */
export type Rng = () => number;

/** Azar que se puede guardar a medias y seguir donde estaba. */
export interface SavedRng extends Rng { state: number }

export function makeRng(seed: number): SavedRng {
  const next = (() => {
    next.state = (next.state + 0x6d2b79f5) >>> 0;
    let t = next.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as SavedRng;
  next.state = seed >>> 0;
  return next;
}

export const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();

export function shuffle<T>(rng: Rng, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
