import { RINGS, X, Y, shore, shoreNormal } from '../sim/coast';
import { PORTS } from '../sim/places';
import { makeRng } from '../sim/rng';
import { HAMLETS } from './hamlets';
import { smooth } from './kit';
import { KNOLLS, surface } from './relief';

/** Un volumen: casa, bloque o nave. `y` es el pie (ya enterrado) y `top` el alero. */
export interface House { x: number; z: number; w: number; d: number; rot: number; y: number; top: number; roof: 'flat' | 'gable' | 'hip'; wall: string; tile: string; windows: boolean; /** Adorno que sobra de lejos y en móvil. */ extra?: boolean }
export interface Spot { x: number; z: number; s: number }
export interface Town {
  name: string; x: number; z: number; rx: number; rz: number; rot: number;
  /** Altura en el centro y en las afueras. */
  high: number; low: number;
  style: 'city' | 'old' | 'sea' | 'village';
  /** Proporción de solares ocupados. */
  fill: number;
}
const town = (name: string, lon: number, lat: number, rx: number, rz: number, rot: number, high: number, low: number, style: Town['style'], fill: number): Town => ({ name, x: X(lon), z: Y(lat), rx, rz, rot, high, low, style, fill });

// El centro de cada mancha es el del lugar en OpenStreetMap; su tamaño y su altura son a ojo.
export const TOWNS: Town[] = [
  town('O Berbés', -8.7275, 42.2372, 0.42, 0.36, 0.4, 0.09, 0.07, 'old', 0.97),
  town('Vigo', -8.7165, 42.2325, 1.25, 1.0, 0.42, 0.52, 0.17, 'city', 0.95),
  town('As Travesas', -8.733, 42.2207, 1.05, 0.95, 0.2, 0.36, 0.13, 'city', 0.88),
  town('Bouzas', -8.7543, 42.224, 0.42, 0.36, 0.1, 0.075, 0.055, 'sea', 0.92),
  town('Coia', -8.745, 42.2208, 0.8, 0.8, -0.1, 0.3, 0.13, 'city', 0.86),
  town('O Calvario', -8.7018, 42.2312, 1.15, 1.0, 0.6, 0.27, 0.1, 'city', 0.86),
  town('Teis', -8.69, 42.25, 0.8, 0.7, 0.5, 0.17, 0.08, 'city', 0.72),
  town('Lavadores', -8.705, 42.2187, 1.2, 0.8, 0.3, 0.09, 0.05, 'village', 0.6),
  town('Cangas', -8.7815, 42.266, 0.85, 0.6, -0.15, 0.078, 0.052, 'sea', 0.9),
  town('Moaña', -8.7365, 42.2835, 0.5, 0.75, 0.25, 0.078, 0.052, 'sea', 0.9),
  town('O Con', -8.7415, 42.2735, 0.4, 0.45, 0.5, 0.078, 0.052, 'sea', 0.85),
  town('Tirán', -8.7485, 42.271, 0.55, 0.36, 0.1, 0.078, 0.052, 'sea', 0.85),
  town('Redondela', -8.6086, 42.2842, 0.65, 0.6, 0.45, 0.078, 0.052, 'sea', 0.88),
  town('Baiona', -8.8502, 42.1185, 0.75, 0.38, 0.1, 0.078, 0.052, 'sea', 0.9),
];

const WALLS = {
  city: ['#ffffff', '#fbf3e2', '#f6e3c3', '#f1cfae', '#ffffff', '#e9b795', '#f7f4ee', '#d5e4e8', '#f3dc9c', '#fbf3e2'],
  old: ['#d8ccb6', '#c9bda6', '#efe6d4', '#e2d5bd', '#ffffff'],
  sea: ['#ffffff', '#f3d98b', '#9cc7d8', '#e8a48c', '#a9cfa4', '#f6ead9', '#d9806b', '#ffffff', '#7fb0bd'],
  village: ['#ffffff', '#f6ead9', '#f2d3bd', '#ffffff', '#e2d5bd'],
};
const TILES = ['#c97a52', '#bd6a45', '#d48a60', '#b8623f'];

/** Lo más alto que se puede edificar sin comerse la ría: bajo en la orilla y a más, ladera arriba. */
export const ceiling = (x: number, z: number) => Math.max(0.15, 0.08 + 0.62 * Math.max(0, -shore(x, z) - 0.12));

/** Apoya una planta rectangular en el terreno. `null` si toca agua o la cuesta es demasiada. */
export function settle(x: number, z: number, w: number, d: number, rot: number, margin = 0.05, steep = 0.13): { low: number; high: number } | null {
  const c = Math.cos(rot), s = Math.sin(rot);
  let low = Infinity, high = -Infinity;
  for (const [a, b] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const u = a * w, v = b * d, px = x + u * c + v * s, pz = z - u * s + v * c;
    if (shore(px, pz) > -margin) return null;
    const y = surface(px, pz);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return high - low > steep ? null : { low, high };
}

/** Lleva un punto tierra adentro hasta quedar a `d` de la orilla. */
export function ashore(x: number, z: number, d: number): [number, number] {
  for (let i = 0; i < 80 && shore(x, z) > -d; i++) {
    const [a, b] = shoreNormal(x, z);
    x -= a * 0.015;
    z -= b * 0.015;
  }
  return [x, z];
}

/** Sitios con nombre: posición de OpenStreetMap, corrida a tierra si la costa simplificada la deja en el agua. `r` queda sin edificar. */
const site = (lon: number, lat: number, d: number, r: number) => {
  const [x, z] = ashore(X(lon), Y(lat), d);
  return { x, z, r };
};
export const SITES = {
  castro: { x: KNOLLS[0].x, z: KNOLLS[0].z, r: 0.3 },
  guia: { x: KNOLLS[1].x, z: KNOLLS[1].z, r: 0.24 },
  concatedral: site(-8.726, 42.2393, 0.2, 0.1),
  santiago: site(-8.718, 42.2368, 0.2, 0.1),
  lonja: site(-8.7315, 42.2372, 0.13, 0.2),
  contenedores: site(-8.7088, 42.2473, 0.16, 0.3),
  barreras: site(-8.7435, 42.2255, 0.17, 0.27),
  vulcano: site(-8.7044, 42.2506, 0.17, 0.24),
  coches: site(-8.7521, 42.2304, 0.13, 0.2),
  bouzas: site(-8.7534, 42.2265, 0.13, 0.1),
  colexiata: site(-8.7848, 42.2644, 0.19, 0.12),
  carme: site(-8.735, 42.2854, 0.22, 0.11),
  tiran: site(-8.7478, 42.2693, 0.16, 0.11),
  baiona: site(-8.8505, 42.118, 0.24, 0.1),
  monterreal: site(-8.8501, 42.1245, 0.12, 0.42),
};

const rot2 = (t: Town, x: number, z: number): [number, number] => {
  const c = Math.cos(t.rot), s = Math.sin(t.rot), a = x - t.x, b = z - t.z;
  return [a * c - b * s, a * s + b * c];
};
/** 0 en el centro de la villa, 1 en su borde. */
export const reach = (t: Town, x: number, z: number) => {
  const [u, v] = rot2(t, x, z);
  return Math.hypot(u / t.rx, v / t.rz);
};
export const reserved = (x: number, z: number, pad = 0) => Object.values(SITES).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + pad);
/** Delante de cada muelle se deja sitio a la nave y a la grúa. */
const quayside = (x: number, z: number) => PORTS.some((p) => Math.hypot(p.x - x, p.z - z) < 0.52);

/** Plazas del paseo de Vigo que en Navidad se llenan: ahí no hay casas. */
export const PLAZAS = { noria: { x: 3.7, z: 1.0, r: 0.13 }, arbol: { x: 3.02, z: 1.32, r: 0.1 } };

export const STREET = 0.032;
/** Manzana según el tipo de villa: ancho, fondo y solares por lado. */
export const BLOCK = { city: [0.29, 0.165, 3], old: [0.25, 0.125, 4], sea: [0.27, 0.135, 4], village: [0.27, 0.18, 3] } as const;

export interface Plan { houses: House[]; trees: Spot[] }

/** Todas las casas de la ría. Sin azar de verdad: siempre sale el mismo plano. */
export function makePlan(): Plan {
  const rnd = makeRng(4207), houses: House[] = [], trees: Spot[] = [];
  const pick = <V>(a: readonly V[]) => a[Math.floor(rnd() * a.length)];
  // rejilla de ocupación, para que dos barrios no se pisen
  const taken = new Map<string, { x: number; z: number; r: number; by: number }[]>(), K = 0.4;
  const free = (x: number, z: number, r: number, by: number) => {
    const i = Math.floor(x / K), j = Math.floor(z / K);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const o of taken.get(`${i + a},${j + b}`) ?? []) if (o.by !== by && Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
    return true;
  };
  const take = (x: number, z: number, r: number, by: number) => {
    const k = `${Math.floor(x / K)},${Math.floor(z / K)}`;
    if (!taken.has(k)) taken.set(k, []);
    taken.get(k)!.push({ x, z, r, by });
  };
  const build = (x: number, z: number, w: number, d: number, rot: number, H: number, style: Town['style'], by: number): boolean => {
    const r = 0.42 * Math.hypot(w, d), base = settle(x, z, w, d, rot, 0.05, by >= 100 ? 0.045 : style === 'city' ? 0.13 : style === 'village' ? 0.09 : 0.065);
    if (!base || reserved(x, z, r * 0.8) || !free(x, z, r, by)) return false;
    const h = Math.min(H, ceiling(x, z)), tall = h > 0.145, y = base.low - 0.02, top = base.high + h;
    const roof = tall ? 'flat' : style === 'city' && rnd() < 0.35 ? 'flat' : rnd() < 0.62 ? 'gable' : 'hip';
    const wall = pick(WALLS[tall ? 'city' : style]);
    houses.push({ x, z, w, d, rot, y, top, roof, wall, tile: pick(TILES), windows: true });
    // casetón o ático: rompe la azotea plana
    if (roof === 'flat' && tall && rnd() < 0.7) {
      const attic = rnd() < 0.4, k = attic ? 0.72 : 0.34, off = attic ? 0 : (rnd() - 0.5) * 0.4 * w, c = Math.cos(rot), s = Math.sin(rot);
      houses.push({ x: x + off * c, z: z - off * s, w: w * k, d: d * k, rot, y: top - 0.01, top: top + (attic ? 0.034 : 0.022), roof: 'flat', wall: attic ? wall : '#c8c4ba', tile: TILES[0], windows: attic, extra: true });
    }
    take(x, z, r, by);
    return true;
  };

  TOWNS.forEach((t, by) => {
    const [bw, bd, lots] = BLOCK[t.style], pu = bw + STREET, pv = bd + STREET, c = Math.cos(t.rot), s = Math.sin(t.rot);
    const nu = Math.ceil(t.rx / pu), nv = Math.ceil(t.rz / pv), lw = bw / lots, ld = bd / 2;
    let square = false;
    for (let i = -nu; i <= nu; i++) for (let j = -nv; j <= nv; j++) for (let k = 0; k < lots; k++) for (const side of [-1, 1]) {
      if (t.style === 'city' && k === 0 && side < 0) square = rnd() < 0.06;
      const u = i * pu + (k - (lots - 1) / 2) * lw, v = j * pv + side * ld * 0.5, x = t.x + u * c + v * s, z = t.z - u * s + v * c, e = reach(t, x, z);
      const a = rnd(), b = rnd(), q = rnd();
      if (e > 1 || quayside(x, z) || shore(x, z) > -0.17) continue;
      // de vez en cuando, una plaza con árboles en vez de manzana
      if (square) { if (!reserved(x, z)) trees.push({ x, z, s: 0.055 + 0.03 * b }); continue; }
      const garden = () => { if (q < 0.55 && !reserved(x, z)) trees.push({ x, z, s: 0.05 + 0.03 * b }); };
      if (a > t.fill * (1 - 0.75 * smooth(0.6, 1, e))) { garden(); continue; }
      const H = (t.high + (t.low - t.high) * smooth(0, 1, e)) * (0.62 + 0.6 * b) * (t.style === 'city' && e < 0.7 && q > 0.93 ? 1.5 : 1);
      const w = lw * (0.86 + 0.13 * q), d = ld * (0.78 + 0.18 * b);
      if (!build(x, z, w, d, t.rot, H, t.style, by)) garden();
    }
  });

  HAMLETS.forEach(([lon, lat], n) => {
    const x = X(lon), z = Y(lat), by = 100 + n, rot = rnd() * 3.14, count = 4 + Math.floor(rnd() * 5);
    // en Cíes nadie vive todo el año, y las casas taparían el faro
    if (TOWNS.some((t) => reach(t, x, z) < 1.05) || (x < -10 && z < 6)) return;
    for (let i = 0, placed = 0; i < 16 && placed < count; i++) {
      const u = rnd() * 6.283, q = 0.05 + 0.17 * Math.sqrt(rnd()), px = x + q * Math.cos(u), pz = z + q * Math.sin(u), w = 0.07 + rnd() * 0.035, d = 0.06 + rnd() * 0.02;
      if (houses.slice(-count * 2).some((h) => Math.hypot(h.x - px, h.z - pz) < 0.095) || quayside(px, pz)) continue;
      if (build(px, pz, w, d, rot + Math.round(rnd() * 2) * 0.35, 0.032 + rnd() * 0.022, 'village', by)) placed++;
      if (rnd() < 0.5) trees.push({ x: x + q * 1.35 * Math.cos(u + 1), z: z + q * 1.35 * Math.sin(u + 1), s: 0.05 + rnd() * 0.035 });
    }
  });
  // se quitan al final, para que el resto del plano no se mueva
  const kept = houses.filter((h) => !Object.values(PLAZAS).some((p) => Math.hypot(p.x - h.x, p.z - h.z) < p.r + 0.35 * Math.hypot(h.w, h.d)));
  return { houses: kept, trees: trees.filter((p) => !Object.values(PLAZAS).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r)).filter((p) => shore(p.x, p.z) < -0.06 && !houses.some((h) => Math.abs(h.x - p.x) < 0.09 && Math.hypot(h.x - p.x, h.z - p.z) < 0.5 * Math.max(h.w, h.d) + 0.025)) };
}

/** Tramos de orilla dentro de un círculo: puntos cada `step` y su normal hacia el agua. */
export function coastline(x: number, z: number, r: number, step = 0.05): { x: number; z: number; nx: number; nz: number }[][] {
  const out: { x: number; z: number; nx: number; nz: number }[][] = [];
  for (const ring of RINGS) {
    let run: (typeof out)[0] = [];
    const cut = () => { if (run.length > 3) out.push(run); run = []; };
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1], [c, d] = ring[i], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / step));
      for (let k = 0; k < n; k++) {
        const px = a + ((c - a) * k) / n, pz = b + ((d - b) * k) / n;
        if (Math.hypot(px - x, pz - z) > r) { cut(); continue; }
        const [nx, nz] = shoreNormal(px, pz);
        if (nx || nz) run.push({ x: px, z: pz, nx, nz });
      }
    }
    cut();
  }
  return out;
}
