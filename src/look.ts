import { FLAGS, isFlag } from './flags';
import { read, write } from './store';

// Cómo es tu barco. Sólo estético: la simulación no sabe nada de esto.

export const HOMES = ['Vigo', 'Cangas', 'Moaña', 'Vilaboa', 'Redondela', 'Baiona'] as const;
export const PAINT: [string, string][] = [['#1f9a63', 'Verde'], ['#c62a1c', 'Rojo'], ['#1d5fa8', 'Azul'], ['#f8f6ee', 'Blanco'], ['#ffb000', 'Amarillo'], ['#d8662f', 'Naranja'], ['#7a4fa3', 'Morado'], ['#0b2b33', 'Negro mar']];

export interface Look { skipper: string; boat: string; home: string; flag: string; hull: string; cabin: string; stripe: string }
export const MAX = { skipper: 16, boat: 18 };
export const PLAIN_LOOK: Look = { skipper: '', boat: 'Malo Será', home: 'Vigo', flag: 'galicia', hull: '#1f9a63', cabin: '#f8f6ee', stripe: '#f8f6ee' };

/** Nombre escribible en cualquier sitio: una línea, sin controles ni marcas de dirección, y corto. */
export function cleanName(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  const plain = v.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return [...plain].slice(0, max).join('').trim();
}
/** Cualquier cosa que llegue de fuera acaba siendo un barco válido. */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, P = PLAIN_LOOK;
  const paint = (k: 'hull' | 'cabin' | 'stripe') => (PAINT.some(([c]) => c === o[k]) ? (o[k] as string) : P[k]);
  return {
    skipper: cleanName(o.skipper, MAX.skipper), boat: cleanName(o.boat, MAX.boat) || P.boat,
    home: (HOMES as readonly unknown[]).includes(o.home) ? (o.home as string) : P.home,
    flag: isFlag(o.flag) ? o.flag : P.flag,
    hull: paint('hull'), cabin: paint('cabin'), stripe: paint('stripe'),
  };
}

const KEY = 'bateas.barco';
export const loadLook = () => cleanLook(read<object>(KEY, {}));
export const saveLook = (l: Look) => write(KEY, l);

const SKIPPERS = ['Carmiña', 'Moncho', 'Sabela', 'Suso', 'Uxía', 'Maruxa', 'Brais', 'Antón', 'Iria', 'Fuco', 'Lola', 'Xurxo'];
const BOATS = ['Malo Será', 'O Percebe', 'Mar de Fondo', 'A Centola', 'Nova Carmiña', 'Vai Indo', 'Dona Obdulia', 'Sempre Tarde', 'Boa Sorte', 'O Último Mexillón', 'Sen Freos', 'A Gaivota Coxa'];
/** `usable` deja fuera las banderas que aún no se han ganado. */
export function surprise(old: Look, usable: (id: string) => boolean): Look {
  const pick = <T,>(l: readonly T[], not?: T): T => { const q = l.filter((x) => x !== not); return q[Math.floor(Math.random() * q.length)]; };
  const paints = PAINT.map(([c]) => c), hull = pick(paints, old.hull);
  return { skipper: pick(SKIPPERS, old.skipper), boat: pick(BOATS, old.boat), home: pick(HOMES), flag: pick(FLAGS.filter((f) => f.tab === 'frikis' && usable(f.id)).map((f) => f.id), old.flag), hull, cabin: pick(paints, hull), stripe: pick(paints, hull) };
}

/** Claridad de un color, 0 a 1. */
export const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
