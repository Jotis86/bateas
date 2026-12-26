import { RAFTS, ZONES, PORTS } from './sim/places';
import { Sim, type SimState } from './sim/sim';
import { RULES, SAVE_FORMAT } from './version';

// Todo lo que se queda en el navegador. Si no deja escribir (modo privado, disco lleno), el juego sigue igual.

export function read<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
    return v === null || typeof v !== typeof fallback || Array.isArray(v) !== Array.isArray(fallback) ? fallback : v;
  } catch { return fallback; }
}
export function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const KEY = 'bateas.partida';
/** Lo que no es simulación pero hace falta para seguir. */
export interface Extra { debugUsed: boolean; /** Frases de Obdulia a medias. */ lines: string[]; reto: string | null; /** Banderas ganadas en la campaña. */ flags: string[] }
export interface Saved { sim: Sim; extra: Extra }
export type Loaded = { kind: 'none' } | { kind: 'ok'; saved: Saved } | { kind: 'old' } | { kind: 'broken' };

/** Suma de control (FNV-1a): detecta un guardado cortado o tocado. */
export function checksum(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function pack(sim: Sim, extra: Extra): string {
  const body = JSON.stringify({ sim: sim.save(), extra });
  return JSON.stringify({ format: SAVE_FORMAT, rules: RULES, sum: checksum(body), body });
}

/** ¿Tiene la forma de una partida de verdad? Cada campo se compara con el de una nueva. */
function looksRight(s: SimState): boolean {
  const like = (a: unknown, b: unknown): boolean => {
    if (typeof b === 'number') return typeof a === 'number' && Number.isFinite(a);
    if (Array.isArray(b)) return Array.isArray(a);
    if (b && typeof b === 'object') return !!a && typeof a === 'object' && Object.entries(b).every(([k, v]) => like((a as Record<string, unknown>)[k], v));
    return b === null || b === undefined || typeof a === typeof b;
  };
  const whole = (v: number, n: number) => Number.isInteger(v) && v >= 0 && v < n;
  return like(s, new Sim(1).save()) && s.rafts.length >= 3 && s.rafts.every((r) => like(r, { size: 0, age: 0, stock: 0, ropes: 0, stage: '' }) && whole(r.spot, RAFTS.length))
    && s.cargo.every((l) => like(l, { size: 0, kg: 0, time: 0 }) && whole(l.zone, ZONES.length)) && s.jobs.every((j) => whole(j.spot, RAFTS.length))
    && s.ports.length === PORTS.length && s.closed.length === ZONES.length && s.random.length === 3 && s.random.every(Number.isFinite) && s.hidden.length === 6;
}

export function unpack(text: string | null): Loaded {
  if (!text) return { kind: 'none' };
  try {
    const box = JSON.parse(text) as { format: number; rules: number; sum: number; body: string };
    if (typeof box?.format !== 'number' || typeof box.body !== 'string') return { kind: 'broken' };
    if (box.format !== SAVE_FORMAT || box.rules !== RULES) return { kind: 'old' };
    if (checksum(box.body) !== box.sum) return { kind: 'broken' };
    const { sim, extra } = JSON.parse(box.body) as { sim: SimState; extra: Extra };
    if (!looksRight(sim)) return { kind: 'broken' };
    const lines = Array.isArray(extra?.lines) ? extra.lines.filter((l) => typeof l === 'string') : [];
    return { kind: 'ok', saved: { sim: Sim.load(sim), extra: { debugUsed: !!extra?.debugUsed, lines, reto: typeof extra?.reto === 'string' ? extra.reto : null, flags: Array.isArray(extra?.flags) ? extra.flags.filter((f) => typeof f === 'string') : [] } } };
  } catch { return { kind: 'broken' }; }
}

export function saveGame(sim: Sim, extra: Extra): boolean {
  try { localStorage.setItem(KEY, pack(sim, extra)); return true; } catch { return false; }
}
export function loadGame(): Loaded {
  try { return unpack(localStorage.getItem(KEY)); } catch { return { kind: 'none' }; }
}
export function dropGame() { try { localStorage.removeItem(KEY); } catch { /* nada que borrar */ } }
