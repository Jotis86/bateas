import { BOUNDS } from './coast';
import { WATER, cellAt, open } from './places';

// Donde se acaba el mapa. No son reglas de la campaña (por eso no están en CONFIG ni cambian RULES):
// ninguna ruta, batea ni puerto cae aquí dentro, y las Cíes tampoco.

/** La corriente empieza a esta distancia del borde y llega a su tope a esta otra, en u. */
const START = 2, FULL = 0.5;
/** Corriente máxima, u/s: más que la punta del barco con motor nuevo y en vacío. */
const FLOW = 2.6;
/** Cuánto gira la proa hacia casa, rad/s. Menos que el timón: quien insiste, puede. */
const SWING = 1.1;
/** La niebla se ve venir un poco antes de que empuje la corriente. */
const SIGHT = 3, THICK = 0.9;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v)), ease = (v: number) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
/** Distancia al borde navegable más cercano. El este es todo tierra, y al sur sólo hay mar por fuera de Baiona. */
export function toEdge(x: number, z: number): number {
  return Math.min(x - BOUNDS.west, z - BOUNDS.north + 9 * ease((x - 3) / 2), BOUNDS.south - z + 9 * ease((x + 10.5) / 2));
}
/** Niebla, de 0 a 1. */
export const mist = (x: number, z: number) => ease((SIGHT - toEdge(x, z)) / (SIGHT - THICK));
/** Fuerza de la corriente, de 0 a 1. */
export const pull = (x: number, z: number) => clamp01((START - toEdge(x, z)) / (START - FULL)) ** 2;

/**
 * Distancia por agua hasta salir de la corriente, en las celdas que la tienen. Su cuesta abajo es el camino
 * a casa: rodea la costa en vez de empujar contra ella, así que no hay rincón donde quedarse.
 */
const way = (() => {
  const { w, h, cell, west, north } = WATER, u = new Float32Array(w * h).fill(1e6), wet: number[] = [];
  for (let k = 0; k < u.length; k++) {
    if (!open[k]) continue;
    const x = west + (k % w) * cell, z = north + Math.floor(k / w) * cell;
    if (toEdge(x, z) >= START) u[k] = 0;
    else wet.push(k);
  }
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? 1e6 : u[j * w + i]);
  const relax = (k: number) => {
    const i = k % w, j = (k - i) / w, a = Math.min(at(i - 1, j), at(i + 1, j)), b = Math.min(at(i, j - 1), at(i, j + 1));
    const v = Math.abs(a - b) >= cell ? Math.min(a, b) + cell : (a + b + Math.sqrt(2 * cell * cell - (a - b) ** 2)) / 2;
    if (v < u[k] - 1e-6) { u[k] = v; return true; }
    return false;
  };
  // barridos en las cuatro diagonales hasta que nada mejora
  const cols = [...wet].sort((a, b) => (a % w) - (b % w) || a - b);
  for (let n = 0, busy = true; busy && n < 40; n++) {
    busy = false;
    for (const list of [wet, cols]) {
      for (let q = 0; q < list.length; q++) if (relax(list[q])) busy = true;
      for (let q = list.length - 1; q >= 0; q--) if (relax(list[q])) busy = true;
    }
  }
  return u;
})();

/** Rumbo de la corriente en un punto (unitario): por dónde se vuelve a la ría. */
export function homeward(x: number, z: number): [number, number] {
  const { w, h } = WATER, k = cellAt(x, z), i = k % w, j = (k - i) / w;
  let gx = 0, gz = 0;
  // media de los vecinos navegables: en la orilla la propia celda puede no serlo
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
    const p = i + a, q = j + b;
    if (p < 1 || q < 1 || p >= w - 1 || q >= h - 1) continue;
    const c = way[q * w + p];
    if (c > 1e5) continue;
    for (const [s, t] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = way[(q + t) * w + p + s];
      if (n < c) { gx += s * (c - n); gz += t * (c - n); }
    }
  }
  const l = Math.hypot(gx, gz);
  return l > 1e-6 ? [gx / l, gz / l] : [(BOUNDS.west + BOUNDS.east) / 2 - x > 0 ? 1 : -1, 0];
}

/** Lo que la corriente le hace al barco: cuánto lo arrastra (u/s) y cuánto le gira la proa (rad/s). */
export function current(x: number, z: number, heading: number): { x: number; z: number; turn: number } | null {
  const k = pull(x, z);
  if (!k) return null;
  const [hx, hz] = homeward(x, z), off = Math.atan2(-hz, hx) - heading, d = Math.atan2(Math.sin(off), Math.cos(off));
  // proa justo a mar abierto también tiene que virar: por babor, por ejemplo
  return { x: hx * FLOW * k, z: hz * FLOW * k, turn: SWING * Math.sqrt(k) * (Math.abs(d) > 0.6 ? (d < 0 ? -1 : 1) : d / 0.6) };
}

/** Quien vigila la niebla: avisa al entrar y cuando alguien se empeña en seguir. No se guarda: al continuar, vuelve a avisar. */
export class Lookout {
  private inside = false;
  private stubborn = 0;
  /** Segundos empeñado en lo más espeso para que salga lo que vive allí. */
  static readonly PATIENCE = 5;

  watch(x: number, z: number, throttle: number, dt: number): 'fog' | 'deep' | null {
    const m = mist(x, z);
    if (m < 0.05) { this.inside = false; this.stubborn = 0; return null; }
    if (!this.inside && m > 0.3) { this.inside = true; return 'fog'; }
    if (m > 0.75 && throttle) {
      const before = this.stubborn;
      this.stubborn += dt;
      if (before < Lookout.PATIENCE && this.stubborn >= Lookout.PATIENCE) return 'deep';
    }
    return null;
  }
}
