import { CONFIG } from '../src/config';
import { PORTS, RAFTS, WATER, cellAt, open, room } from '../src/sim/places';
import type { Input, Sim } from '../src/sim/sim';

/** Piloto automático: mapa de distancias por agua desde el destino y timón real. */
export type Target = { x: number; z: number };

const { w: W, h: H, cell: CELL } = WATER;
const cx = (i: number) => WATER.west + i * CELL;
const cz = (j: number) => WATER.north + j * CELL;

/** ¿Pasa el barco en línea recta de un punto a otro? */
function clear(x: number, z: number, X: number, Z: number, margin: number): boolean {
  const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.05);
  for (let k = 1; k <= n; k++) if (room[cellAt(x + ((X - x) * k) / n, z + ((Z - z) * k) / n)] < margin) return false;
  return true;
}
const CLEAR = CONFIG.boat.radius + 0.005;

/** Celda navegable más cercana y a la vista; en los rincones se conforma con menos margen. */
function nearest(x: number, z: number): number {
  const here = cellAt(x, z);
  if (open[here]) return here;
  for (const [margin, far] of [[CLEAR, 20], [0.03, 20], [CLEAR, 60], [-Infinity, 60]]) {
    const ci = here % W, cj = (here - ci) / W;
    let best = -1, m = Infinity;
    for (let j = Math.max(0, cj - far); j <= Math.min(H - 1, cj + far); j++)
      for (let i = Math.max(0, ci - far); i <= Math.min(W - 1, ci + far); i++) {
        if (!open[j * W + i]) continue;
        const d = Math.hypot(cx(i) - x, cz(j) - z);
        if (d < m && clear(x, z, cx(i), cz(j), margin)) { m = d; best = j * W + i; }
      }
    if (best >= 0) return best;
  }
  throw new Error(`sin agua navegable cerca de ${x},${z}`);
}

const cache = new Map<string, Float32Array>();
/** Distancia por agua hasta el destino (Dijkstra por cubos, 8 vecinos). */
function waterField(t: Target): Float32Array {
  const key = `${t.x},${t.z}`, hit = cache.get(key);
  if (hit) return hit;
  const f = new Float32Array(W * H).fill(Infinity), start = nearest(t.x, t.z), buckets: number[][] = [[start]];
  f[start] = 0;
  for (let b = 0; b < buckets.length; b++)
    for (const c of buckets[b] ?? []) {
      if (Math.floor(f[c] / CELL) < b) continue;
      const i = c % W, j = (c - i) / W;
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          const I = i + u, J = j + v, n = J * W + I;
          if ((!u && !v) || I < 0 || J < 0 || I >= W || J >= H || !open[n]) continue;
          const d = f[c] + CELL * Math.hypot(u, v);
          if (d < f[n] - 1e-6) { f[n] = d; (buckets[Math.floor(d / CELL)] ??= []).push(n); }
        }
    }
  cache.set(key, f);
  return f;
}

export function steer(sim: Sim, target: Target): Input {
  const { x, z, heading } = sim.boat, left = Math.hypot(target.x - x, target.z - z);
  let aim = target;
  if (left > 0.3 || !clear(x, z, target.x, target.z, CLEAR)) {
    const f = waterField(target);
    let c = nearest(x, z);
    aim = { x: cx(c % W), z: cz(Math.floor(c / W)) };
    // punto de mira unas celdas por delante, sin atajar por tierra
    for (let k = 0; k < 12; k++) {
      const i = c % W, j = (c - i) / W;
      let n = c;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const m = (j + v) * W + i + u;
        if (f[m] < f[n]) n = m;
      }
      if (n === c) break;
      const p = { x: cx(n % W), z: cz(Math.floor(n / W)) };
      if (k > 0 && !clear(x, z, p.x, p.z, CLEAR)) break;
      aim = p;
      c = n;
    }
  }
  const want = Math.atan2(-(aim.z - z), aim.x - x);
  const err = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
  return {
    throttle: Math.abs(err) > 1.2 ? 0.05 : left < 0.6 ? 0.4 : 1,
    turn: Math.max(-1, Math.min(1, err * 3)),
    action: false,
  };
}

/** Distancia por agua (en u) desde el barco hasta un destino. */
export const waterDistance = (sim: Sim, t: Target) => waterField(t)[nearest(sim.boat.x, sim.boat.z)];
export const raftTarget = (spot: number): Target => RAFTS[spot].berth!;
export const portTarget = (i: number): Target => ({ x: PORTS[i].x, z: PORTS[i].z });
