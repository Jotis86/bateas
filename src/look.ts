import { read, write } from './store';

// Cómo es tu barco. Sólo estético: la simulación no sabe nada de esto.

export const HOMES = ['Vigo', 'Cangas', 'Moaña', 'Vilaboa', 'Redondela', 'Baiona'] as const;
export const FLAGS = { galicia: 'Galicia', espana: 'España', arcoiris: 'Arcoíris', pirata: 'Pirata', mejillon: 'Mejillón', ninguna: 'Sin bandera' } as const;
export type Flag = keyof typeof FLAGS;
export const PAINT: [string, string][] = [['#1f9a63', 'Verde'], ['#c62a1c', 'Rojo'], ['#1d5fa8', 'Azul'], ['#f8f6ee', 'Blanco'], ['#ffb000', 'Amarillo'], ['#d8662f', 'Naranja'], ['#7a4fa3', 'Morado'], ['#0b2b33', 'Negro mar']];

export interface Look { skipper: string; boat: string; home: string; flag: Flag; hull: string; cabin: string; stripe: string }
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
    flag: typeof o.flag === 'string' && Object.hasOwn(FLAGS, o.flag) ? (o.flag as Flag) : P.flag,
    hull: paint('hull'), cabin: paint('cabin'), stripe: paint('stripe'),
  };
}

const KEY = 'bateas.barco';
export const loadLook = () => cleanLook(read<object>(KEY, {}));
export const saveLook = (l: Look) => write(KEY, l);

const SKIPPERS = ['Carmiña', 'Moncho', 'Sabela', 'Suso', 'Uxía', 'Maruxa', 'Brais', 'Antón', 'Iria', 'Fuco', 'Lola', 'Xurxo'];
const BOATS = ['Malo Será', 'O Percebe', 'Mar de Fondo', 'A Centola', 'Nova Carmiña', 'Vai Indo', 'Dona Obdulia', 'Sempre Tarde', 'Boa Sorte', 'O Último Mexillón', 'Sen Freos', 'A Gaivota Coxa'];
export function surprise(old: Look): Look {
  const pick = <T,>(l: readonly T[], not?: T): T => { const q = l.filter((x) => x !== not); return q[Math.floor(Math.random() * q.length)]; };
  const paints = PAINT.map(([c]) => c), hull = pick(paints, old.hull);
  return { skipper: pick(SKIPPERS, old.skipper), boat: pick(BOATS, old.boat), home: pick(HOMES), flag: pick(['galicia', 'arcoiris', 'pirata', 'mejillon'] as Flag[], old.flag), hull, cabin: pick(paints, hull), stripe: pick(paints, hull) };
}

/** Claridad de un color, 0 a 1. */
export const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};

/** Dibuja la bandera en un lienzo de w × h. */
export function drawFlag(g: CanvasRenderingContext2D, flag: Flag, w: number, h: number) {
  const band = (list: [string, number][]) => {
    let y = 0;
    for (const [c, part] of list) { g.fillStyle = c; g.fillRect(0, y * h, w, part * h + 1); y += part; }
  };
  g.save();
  if (flag === 'espana') band([['#c60b1e', 0.25], ['#ffc400', 0.5], ['#c60b1e', 0.25]]);
  else if (flag === 'arcoiris') band(['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'].map((c) => [c, 1 / 6]));
  else {
    g.fillStyle = flag === 'pirata' ? '#14181a' : flag === 'mejillon' ? '#ffb000' : '#fff';
    g.fillRect(0, 0, w, h);
  }
  if (flag === 'galicia') {
    g.strokeStyle = '#4b9fda';
    g.lineWidth = h * 0.24;
    g.beginPath(); g.moveTo(-w * 0.1, -h * 0.1); g.lineTo(w * 1.1, h * 1.1); g.stroke();
  }
  if (flag === 'pirata') {
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = h * 0.09;
    g.beginPath(); g.moveTo(w * 0.27, h * 0.85); g.lineTo(w * 0.73, h * 0.55); g.moveTo(w * 0.73, h * 0.85); g.lineTo(w * 0.27, h * 0.55); g.stroke();
    g.beginPath(); g.arc(w / 2, h * 0.36, h * 0.24, 0, 7); g.fill();
    g.fillRect(w / 2 - h * 0.13, h * 0.5, h * 0.26, h * 0.17);
    g.fillStyle = '#14181a';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * h * 0.1, h * 0.36, h * 0.065, 0, 7); g.fill(); }
  }
  if (flag === 'mejillon') {
    g.translate(w / 2, h / 2); g.rotate(-0.5);
    g.fillStyle = '#1f2b47';
    g.beginPath(); g.moveTo(-h * 0.42, 0); g.bezierCurveTo(-h * 0.1, -h * 0.42, h * 0.5, -h * 0.32, h * 0.44, h * 0.02); g.bezierCurveTo(h * 0.4, h * 0.34, -h * 0.1, h * 0.26, -h * 0.42, 0); g.fill();
    g.strokeStyle = '#8fa6d8'; g.lineWidth = h * 0.035;
    g.beginPath(); g.moveTo(-h * 0.3, -h * 0.02); g.quadraticCurveTo(h * 0.1, -h * 0.22, h * 0.32, -h * 0.02); g.stroke();
  }
  g.restore();
}
