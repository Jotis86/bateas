import { LAND } from './land';

// Proyección y geometría de costa de la maqueta.
export const X = (lon: number) => (lon + 8.76) * 82.4;
export const Y = (lat: number) => -(lat - 42.25) * 111.3;

/** Anillos de tierra ya proyectados: [x, z]. */
export const RINGS = LAND.map((p) => p.map(([a, b]) => [X(a), Y(b)] as [number, number]));
export const BOUNDS = { west: X(-8.97), east: X(-8.56), north: Y(42.38), south: Y(42.1) };

const { west, east, north, south } = BOUNDS;
const segments: [number, number, number, number][] = [];
{
  const e = 0.02;
  const onEdge = (a: number, b: number, edge: number) => Math.abs(a - edge) < e && Math.abs(b - edge) < e;
  for (const p of RINGS)
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i];
      // los cortes del mapa no son costa
      if (onEdge(a[0], b[0], east) || onEdge(a[1], b[1], north) || onEdge(a[1], b[1], south)) continue;
      segments.push([a[0], a[1], b[0], b[1]]);
    }
}

export function inland(x: number, y: number): boolean {
  let c = false;
  for (const p of RINGS)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[i], [q, r] = p[j];
      if (b > y !== r > y && x < ((q - a) * (y - b)) / (r - b) + a) c = !c;
    }
  return c;
}

export function dist(x: number, y: number): number {
  let m = 1e9;
  for (const [a, b, c, d] of segments) {
    const u = c - a, v = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
    const e = a + t * u - x, f = b + t * v - y;
    m = Math.min(m, e * e + f * f);
  }
  return Math.sqrt(m);
}

// Rejilla con la distancia a la costa: positiva en el agua, negativa en tierra.
// inland() y dist() sólo se llaman aquí, una vez al cargar.
export const CELL = 0.1;
export const GRID_W = Math.floor((east - west) / CELL) + 1;
export const GRID_H = Math.floor((south - north) / CELL) + 1;
const field = new Float32Array(GRID_W * GRID_H);
for (let j = 0; j < GRID_H; j++)
  for (let i = 0; i < GRID_W; i++) {
    const x = west + i * CELL, z = north + j * CELL;
    field[j * GRID_W + i] = inland(x, z) ? -dist(x, z) : dist(x, z);
  }

/** Distancia a la costa interpolada: > 0 es agua, < 0 es tierra. */
export function shore(x: number, z: number): number {
  const u = Math.max(0, Math.min(GRID_W - 1.001, (x - west) / CELL));
  const v = Math.max(0, Math.min(GRID_H - 1.001, (z - north) / CELL));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * GRID_W + i;
  return (
    (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) +
    (field[k + GRID_W] * (1 - a) + field[k + GRID_W + 1] * a) * b
  );
}

/** Dirección hacia aguas abiertas (unitaria). */
export function shoreNormal(x: number, z: number): [number, number] {
  const h = CELL / 2;
  const a = shore(x + h, z) - shore(x - h, z), b = shore(x, z + h) - shore(x, z - h);
  const l = Math.hypot(a, b);
  return l < 1e-6 ? [0, 0] : [a / l, b / l];
}
