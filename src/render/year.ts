import { CONFIG } from '../config';
import { between, makeRng } from '../sim/rng';
import { smooth } from './kit';

// El año y el día, vistos desde el reloj de la campaña. Todo sale del tiempo y de la semilla, con un azar propio:
// la simulación ni se entera, no hay nada que guardar y dos personas en un reto ven el mismo cielo.

const MONTH = CONFIG.time.secondsPerMonth, MONTHS = CONFIG.time.months;
/** La campaña empieza en marzo: caben dos veranos, una Navidad y se acaba en agosto. */
const FIRST = 2;
export const NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Mes del calendario, 0 a 11, de un mes de campaña. */
export const calendar = (month: number) => (FIRST + month) % 12;
const JUNE = 5, JULY = 6, AUGUST = 7, SEPTEMBER = 8, NOVEMBER = 10, DECEMBER = 11;

type RGB = readonly [number, number, number];
interface Season { hills: RGB; sea: RGB; /** Nubes, 0 a 1. */ cloud: number; /** Fuerza del sol. */ sun: number; /** Otoño en las hojas. */ leaves: number; /** Playa, 0 a 1. */ beach: number }
const S = (hills: RGB, sea: RGB, cloud: number, sun: number, leaves: number, beach: number): Season => ({ hills, sea, cloud, sun, leaves, beach });
/** De enero a diciembre. Los tonos multiplican los de la maqueta. */
const SEASONS: Season[] = [
  S([0.80, 0.88, 0.88], [0.80, 0.86, 0.93], 0.85, 0.66, 0.15, 0), S([0.85, 0.94, 0.86], [0.83, 0.89, 0.95], 0.75, 0.72, 0, 0),
  S([0.94, 1.04, 0.86], [0.92, 0.97, 0.99], 0.45, 0.88, 0, 0), S([0.98, 1.09, 0.84], [0.96, 1.00, 1.00], 0.40, 0.95, 0, 0),
  S([1.02, 1.09, 0.82], [1.00, 1.03, 1.02], 0.25, 1.00, 0, 0.35), S([1.07, 1.06, 0.80], [1.02, 1.06, 1.04], 0.12, 1.05, 0, 0.85),
  S([1.14, 1.03, 0.78], [1.04, 1.08, 1.06], 0.05, 1.10, 0, 1), S([1.20, 1.01, 0.76], [1.04, 1.08, 1.06], 0.08, 1.10, 0, 1),
  S([1.17, 0.97, 0.74], [1.00, 1.03, 1.03], 0.25, 1.00, 0.3, 0.5), S([1.10, 0.90, 0.72], [0.93, 0.96, 0.98], 0.50, 0.86, 0.8, 0),
  S([0.97, 0.86, 0.76], [0.85, 0.90, 0.95], 0.80, 0.72, 1, 0), S([0.85, 0.87, 0.84], [0.81, 0.87, 0.94], 0.60, 0.68, 0.55, 0),
];

export type Surprise = 'arroaces' | 'peces' | 'hogueras' | 'fuegos' | 'ardora';
export interface Slot { kind: Surprise; from: number; to: number }
export interface Year { rain: { from: number; to: number }[]; surprises: Slot[] }

/** Cuándo empieza a anochecer dentro del mes, 0 a 1. */
const duskAt = (cal: number) => 0.65 - 0.06 * Math.cos((cal / 12) * 2 * Math.PI);

/** Reparto de lluvias y sorpresas de una campaña. */
export function makeYear(seed: number): Year {
  const rnd = makeRng((seed ^ 0x5eaf00d) >>> 0), rain: Year['rain'] = [], surprises: Slot[] = [];
  // una de las dos noches grandes del verano es la fiesta y la otra, ardora
  const flip = rnd() < 0.5;
  for (let m = 0; m < MONTHS; m++) {
    const cal = calendar(m), dry = rnd(), a = between(rnd, 0.1, 0.18), b = between(rnd, 0.5, 0.72), at = (p: number) => (m + p) * MONTH;
    if (cal === NOVEMBER || ([0, 1, 9].includes(cal) && dry < 0.6)) rain.push({ from: at(a), to: at(b) });
    const night: Surprise | null = cal === JUNE ? 'hogueras' : cal === JULY ? (flip ? 'fuegos' : 'ardora') : cal === AUGUST ? (flip ? 'ardora' : 'fuegos') : null;
    if (night) surprises.push({ kind: night, from: at(duskAt(cal) + (night === 'hogueras' ? 0.02 : 0.08)), to: at(0.96) });
    const what = rnd(), start = between(rnd, 0.12, 0.3);
    // el primer mes ya hay bastante que mirar
    if (m && what < 0.7) surprises.push({ kind: what < 0.42 ? 'arroaces' : 'peces', from: at(start), to: at(start) + (what < 0.42 ? 11 : 6) });
  }
  return { rain, surprises: surprises.sort((p, q) => p.from - q.from) };
}
/** La sorpresa de este momento: como mucho una, y por dónde va de 0 a 1. */
export function surprise(year: Year, time: number): { kind: Surprise; p: number } | null {
  const s = year.surprises.find((q) => time >= q.from && time < q.to);
  return s ? { kind: s.kind, p: (time - s.from) / (s.to - s.from) } : null;
}

export interface Moment extends Season {
  cal: number;
  /** Noche, 0 a 1. */
  night: number;
  /** Luz dorada de amanecer y atardecer, 0 a 1. */
  glow: number;
  rain: number;
  /** Humo en las chimeneas, 0 a 1. */
  hearth: number;
  xmas: number;
  part: 'amanecer' | 'día' | 'atardecer' | 'noche';
}
export function moment(year: Year, time: number): Moment {
  const m = Math.min(MONTHS - 1, Math.floor(time / MONTH + 1e-9)), cal = calendar(m), p = Math.min(1, time / MONTH - m), d = duskAt(cal);
  const night = smooth(d + 0.02, d + 0.13, p) * (1 - smooth(0.87, 0.98, p)), glow = Math.max(smooth(d - 0.08, d + 0.03, p) * (1 - smooth(d + 0.05, d + 0.14, p)), smooth(0.88, 0.96, p), 1 - smooth(0, 0.09, p));
  // de un mes a otro se pasa poco a poco, de mitad a mitad
  const u = p - 0.5, k = Math.abs(u), A = SEASONS[cal], B = SEASONS[(cal + (u < 0 ? 11 : 1)) % 12], mix = (a: number, b: number) => a + (b - a) * k, rgb = (a: RGB, b: RGB): RGB => [mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])];
  const wet = year.rain.reduce((r, q) => Math.max(r, smooth(q.from, q.from + 3, time) * (1 - smooth(q.to - 3, q.to, time))), 0);
  return {
    cal, night, glow, rain: wet, hills: rgb(A.hills, B.hills), sea: rgb(A.sea, B.sea), cloud: Math.max(mix(A.cloud, B.cloud), wet), sun: mix(A.sun, B.sun) * (1 - 0.72 * wet), leaves: mix(A.leaves, B.leaves),
    beach: mix(A.beach, B.beach), hearth: smooth(0.6, 0.8, 1.5 - mix(A.sun, B.sun)), xmas: cal === DECEMBER ? smooth(0, 0.06, p) * (1 - smooth(0.96, 1, p)) : 0,
    part: night > 0.55 ? 'noche' : p > d - 0.06 && p < 0.8 ? 'atardecer' : p < 0.07 || p > 0.85 ? 'amanecer' : 'día',
  };
}
/** Portada y tarjeta: mediodía de primavera, como en la maqueta. */
export const NOON: Moment = { cal: 3, night: 0, glow: 0, rain: 0, hills: [1, 1, 1], sea: [1, 1, 1], cloud: 0.3, sun: 1, leaves: 0, beach: 0, hearth: 0, xmas: 0, part: 'día' };

/** Lo que Obdulia tiene que decir del calendario, y en qué momento. */
export type Topic = 'verano' | 'sanxoan' | 'fiesta' | 'ardora' | 'orballo' | 'navidad';
export function remark(year: Year, time: number): Topic | null {
  const s = surprise(year, time), q = moment(year, time);
  if (s?.kind === 'hogueras') return 'sanxoan';
  if (s?.kind === 'fuegos') return 'fiesta';
  if (s?.kind === 'ardora') return 'ardora';
  if (q.xmas > 0.9) return 'navidad';
  if (q.rain > 0.9) return 'orballo';
  return (q.cal === JULY || q.cal === AUGUST || q.cal === SEPTEMBER) && q.beach > 0.7 && q.part === 'día' ? 'verano' : null;
}
