import { BOUNDS, X, Y, shore } from '../sim/coast';
import { smooth } from './kit';

const noise = (x: number, y: number) => 0.5 + 0.22 * Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.5)) + 0.2 * Math.sin(y * 1.1 + 1.7 * Math.sin(x * 0.45)) + 0.1 * Math.sin(x * 2.3 + y * 1.9);
/** Montes que se reconocen desde el agua y que la fórmula no levanta: x, z, radio, altura. */
export const KNOLLS = [
  { name: 'Monte do Castro', x: X(-8.7264), z: Y(42.2321), r: 0.5, h: 0.3 },
  { name: 'A Guía', x: X(-8.7018), z: Y(42.2555), r: 0.36, h: 0.15 },
];

/** Altura del monte, con la fórmula de la maqueta. En el agua, 0. */
export function ground(x: number, z: number): number {
  const d = -shore(x, z);
  if (d <= 0) return 0;
  // las Cíes son estrechas y con la fórmula de la maqueta salían planas
  const isles = x < -10 && z < 6 ? smooth(0.05, 0.6, d) * (0.45 + 0.35 * Math.sin(z * 2.2)) : 0;
  let y = 0.1 + smooth(0.25, 3.6, d) * (0.25 + 1.7 * noise(x, z)) + smooth(0.1, 1, d) * 0.1 + isles;
  for (const k of KNOLLS) {
    const q = Math.hypot(x - k.x, z - k.z);
    if (q < k.r) y += k.h * smooth(k.r, 0, q) * smooth(0, 0.12, d);
  }
  return y;
}

/** Malla del terreno: la misma para dibujarlo y para apoyar las casas en él. */
export const MESH = (() => {
  const { west, east, north, south } = BOUNDS, out = 16, w = east - west + 2 * out, h = south - north + 2 * out;
  const nx = Math.round(w / 0.21), nz = Math.round(h / 0.21);
  return { x: west - out, z: north - out, w, h, nx, nz, dx: w / nx, dz: h / nz };
})();
/** Altura de un vértice de la malla; bajo el mar si cae en el agua. */
export const vertex = (x: number, z: number) => {
  const y = ground(x, z);
  return y ? y - 0.02 : -0.5;
};
/** Canto de la costa: la tierra llana llega hasta aquí. */
export const SHELF = 0.11;

/** Altura de lo que se ve en un punto de tierra: el triángulo dibujado o, junto al agua, el canto. */
export function surface(x: number, z: number): number {
  const u = (x - MESH.x) / MESH.dx, v = (z - MESH.z) / MESH.dz, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const at = (p: number, q: number) => vertex(MESH.x + p * MESH.dx, MESH.z + q * MESH.dz);
  const n = at(i, j + 1), e = at(i + 1, j);
  const y = a + b <= 1 ? at(i, j) * (1 - a - b) + e * a + n * b : at(i + 1, j + 1) * (a + b - 1) + n * (1 - a) + e * (1 - b);
  return Math.max(SHELF, y);
}
