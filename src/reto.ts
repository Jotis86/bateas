import { cleanLook, type Look } from './look';
import { address } from './site';
import { RULES } from './version';

// Reto: todo lo que hace falta para jugar la misma campaña cabe en el enlace. Sin servidor, así que
// nadie certifica el resultado: es entre amigos. Lo que llega de fuera se valida campo a campo.

export interface Reto {
  rules: number; seed: number; result: number;
  /** Meses jugados al compartir; 18 es campaña acabada. */
  month: number;
  look: Look;
}
const LONGEST = 900, MONTHS = 18, TOP = 1e7;

const pack64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack64 = (s: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function encodeReto(r: Omit<Reto, 'rules'> & { rules?: number }): string {
  const l = r.look;
  return pack64(JSON.stringify([r.rules ?? RULES, r.seed, Math.round(r.result), r.month, l.skipper, l.boat, l.home, l.flag, l.hull, l.cabin, l.stripe]));
}

/** null si el enlace no es un reto de verdad. */
export function decodeReto(code: string): Reto | null {
  if (!code || code.length > LONGEST || !/^[\w-]+$/.test(code)) return null;
  try {
    const v = JSON.parse(unpack64(code)) as unknown[];
    if (!Array.isArray(v) || v.length !== 11) return null;
    const [rules, seed, result, month, skipper, boat, home, flag, hull, cabin, stripe] = v;
    const whole = (n: unknown, a: number, b: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= a && n <= b;
    if (!whole(rules, 1, 9999) || !whole(seed, 0, 2 ** 32 - 1) || !whole(result, -TOP, TOP) || !whole(month, 0, MONTHS)) return null;
    return { rules, seed, result, month, look: cleanLook({ skipper, boat, home, flag, hull, cabin, stripe }) };
  } catch { return null; }
}

export const retoLink = (code: string) => `${address()}#reto=${code}`;
/** Código del reto en la dirección; '' si trae uno vacío y null si no hay. */
export const retoInHash = (hash: string) => (/^#reto=/.test(hash) ? hash.slice(6) : null);
export const who = (l: Look) => l.skipper || `«${l.boat}»`;
export const sameRules = (r: Reto) => r.rules === RULES;
