import { CONFIG } from '../config';
import { OWN_SPOTS, PORTS, RAFTS, ZONES } from './places';
import { between, type Rng } from './rng';

// Calendario de imprevistos. Se sortea al empezar, con su propio azar: no depende de lo que haga quien juega.

export interface Tide {
  warnAt: number;
  /** Lo que se anuncia. De todos los avisos del 60 %, seis de cada diez son de verdad. */
  chance: number;
  real: boolean;
  start: number;
  advance: number;
  reach: number;
  /** Cierre por polígono; null si el frente no llega. */
  /** ¿Puede dejar toxina a bordo? Las primeras se cierran a tiempo: así el análisis se aprende aparte. */
  toxic: boolean;
  /** ¿Dirá la verdad la muestra? Se sortea aquí para que sea la misma para quien la tome. */
  honest: boolean;
  closes: ({ from: number; to: number; /** Antes de esto no puede reabrir: aún hay agua roja. */ clear: number } | null)[];
  /** Cuándo se acaba del todo, con la ría reabierta. */
  end: number;
}

const T = CONFIG.tide, WEST = -14, EAST = 14, SPAN = EAST - WEST;
/** El agua roja alcanza un polígono un poco antes de cubrir su centro. */
export const edge = (zone: number) => ZONES[zone].x - 0.5;
export const OPEN_SEA = -99;

export function front(t: Tide, time: number): number {
  if (!t.real || time < t.start) return OPEN_SEA;
  const top = t.start + (t.advance * (t.reach - WEST)) / SPAN;
  if (time <= top) return WEST + (SPAN * (time - t.start)) / t.advance;
  const back = time - top - T.hold;
  const x = back <= 0 ? t.reach : t.reach - (SPAN * back) / T.retreat;
  return x < WEST ? OPEN_SEA : x;
}

/** Probabilidad de que un episodio de verdad alcance un polígono, sabiendo que ya ha llegado a `seen`. */
export function exposure(zone: number, seen = OPEN_SEA): number {
  const [a, b] = T.reach, from = Math.max(a, seen);
  if (edge(zone) <= from) return 1;
  return Math.max(0, (b - edge(zone)) / (b - from));
}

const pick = (rng: Rng, [a, b]: readonly [number, number]) => between(rng, a, b);
const pickInt = (rng: Rng, [a, b]: readonly [number, number]) => a + Math.floor(rng() * (b - a + 1));

export function makeTide(rng: Rng, warnAt: number, real: boolean): Tide {
  // el porcentaje anunciado es honrado: los altos salen más en los de verdad y los bajos en los falsos
  let chance = 0;
  do chance = pick(rng, T.chance); while (rng() > (real ? chance : 1 - chance));
  const start = warnAt + pick(rng, T.warning), advance = pick(rng, T.advance), reach = pick(rng, T.reach);
  const top = start + (advance * (reach - WEST)) / SPAN;
  const closes = ZONES.map((_, i) => {
    const length = pick(rng, T.closure);
    if (!real || reach < edge(i)) return null;
    const from = start + (advance * (edge(i) - WEST)) / SPAN;
    const gone = top + T.hold + (T.retreat * (reach - edge(i))) / SPAN;
    const clear = gone + T.reopenAfter;
    return { from, to: Math.max(from + length, clear), clear };
  });
  const end = Math.max(start, ...closes.map((c) => c?.to ?? 0));
  const toxic = warnAt >= CONFIG.unlock.analysis * CONFIG.time.secondsPerMonth;
  return { warnAt, toxic, honest: rng() < CONFIG.sample.accuracy, chance, real, start, advance, reach, closes, end };
}

export interface Storm { warnAt: number; start: number; end: number }

export function schedule(rng: Rng, duration: number): { tides: Tide[]; storms: Storm[] } {
  const kinds = [...Array(pickInt(rng, T.real)).fill(true), ...Array(pickInt(rng, T.falseAlarms)).fill(false)] as boolean[];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const list: Tide[] = [];
  let t = CONFIG.unlock.tide * CONFIG.time.secondsPerMonth + between(rng, 2, 10);
  for (const real of kinds) {
    // un aviso que no da tiempo a vivir no se anuncia; los de verdad caben siempre porque van antes
    if (t > duration - 45) break;
    list.push(makeTide(rng, t, real));
    t += pick(rng, real ? T.gapReal : T.gapFalse);
  }
  const S = CONFIG.storm, storm = (warnAt: number): Storm => ({ warnAt, start: warnAt + S.warning, end: warnAt + S.warning + S.duration });
  const storms = [storm(CONFIG.unlock.storm * CONFIG.time.secondsPerMonth + between(rng, 2, 8))];
  // los demás llegan con una marea en marcha, pero nunca sobre un aviso ni con la primera
  const real = list.filter((q) => q.real && q !== list[0]);
  for (const q of real) if (q.start + 5 + S.warning + S.duration < duration - 20 && (storms.length < 2 || rng() < 0.5)) storms.push(storm(q.start + 5));
  return { tides: list, storms };
}

export type JobKind = 'sow' | 'split' | 'harvest';
export type Variant = 'normal' | 'rush' | 'heavy' | 'rough';
export interface Job { id: number; spot: number; task: JobKind; variant: Variant; pay: number; opens: number; expires: number }

/** Encargos de vecinas de toda la campaña: qué, dónde y cuándo. Dependen de la semilla y de la marea, nunca de quien juega. */
export function chores(rng: Rng, duration: number, tides: Tide[]): Job[] {
  const J = CONFIG.jobs, kinds: JobKind[] = ['sow', 'split', 'harvest'], variants: Variant[] = ['normal', 'rush', 'heavy', 'rough'], list: Job[] = [];
  for (let t = CONFIG.unlock.jobs * CONFIG.time.secondsPerMonth; t < duration - 30; ) {
    const task = kinds[Math.floor(rng() * 3)];
    let variant = variants[Math.floor(rng() * 4)];
    if (variant === 'heavy' && task !== 'harvest') variant = 'rough';
    const u = rng(), wait = pick(rng, J.every), opens = t, shut = (zone: number) => tides.some((q) => { const c = q.closes[zone]; return !!c && opens >= c.from && opens < c.to; });
    t += wait;
    const free = RAFTS.map((_, i) => i).filter((i) => RAFTS[i].berth && !OWN_SPOTS.includes(i) && !(task === 'harvest' && shut(RAFTS[i].zone))
      && (variant !== 'rush' || Math.hypot(RAFTS[i].x - PORTS[0].x, RAFTS[i].z - PORTS[0].z) < J.rushRange));
    if (!free.length) continue;
    list.push({ id: list.length + 1, spot: free[Math.floor(u * free.length)], task, variant, pay: Math.round((J.pay[task] * J.extra[variant]) / 50) * 50, opens, expires: opens + (variant === 'rush' ? J.rushLife : J.life) });
  }
  return list;
}
