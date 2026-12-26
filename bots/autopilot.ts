import { CONFIG } from '../src/config';
import { BOUNDS, CELL, GRID_H, GRID_W, shore } from '../src/sim/coast';
import { PORTS, ZONES } from '../src/sim/places';
import type { Input, Sim } from '../src/sim/sim';

/** Piloto automático: mapa de distancias por agua desde el destino y timón real. */
export type Target = { x: number; z: number };

const cx = (i: number) => BOUNDS.west + i * CELL;
const cz = (j: number) => BOUNDS.north + j * CELL;
const depth = new Float32Array(GRID_W * GRID_H);
for (let j = 0; j < GRID_H; j++) for (let i = 0; i < GRID_W; i++) depth[j * GRID_W + i] = shore(cx(i), cz(j));
const clearance = CONFIG.boat.radius + 0.06;
const cache = new Map<string, Float32Array>();

// Celdas navegables conectadas con el centro de la ría: fuera quedan charcos y rincones sueltos.
const open = new Uint8Array(GRID_W * GRID_H);
{
  const start = Math.round((1 - BOUNDS.north) / CELL) * GRID_W + Math.round((0 - BOUNDS.west) / CELL);
  const queue = [start];
  open[start] = 1;
  for (const c of queue) {
    const i = c % GRID_W, j = (c - i) / GRID_W;
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + u, J = j + v, n = J * GRID_W + I;
      if (I < 0 || J < 0 || I >= GRID_W || J >= GRID_H || open[n] || depth[n] < clearance) continue;
      open[n] = 1;
      queue.push(n);
    }
  }
}

/** ¿Pasa el barco en línea recta de un punto a otro? */
function clear(x: number, z: number, X: number, Z: number, margin: number = CONFIG.boat.radius + 0.01): boolean {
  const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.04);
  for (let k = 1; k <= n; k++) if (shore(x + ((X - x) * k) / n, z + ((Z - z) * k) / n) < margin) return false;
  return true;
}

/** Celda navegable más cercana y a la vista; en los rincones se conforma con menos margen. */
function nearest(x: number, z: number): number {
  for (const margin of [CONFIG.boat.radius + 0.01, 0.03, -Infinity]) {
    const c = nearestSeen(x, z, margin);
    if (c >= 0) return c;
  }
  throw new Error(`sin agua navegable cerca de ${x},${z}`);
}

function nearestSeen(x: number, z: number, margin: number): number {
  const ci = Math.round((x - BOUNDS.west) / CELL), cj = Math.round((z - BOUNDS.north) / CELL);
  let best = -1, m = Infinity;
  for (let j = cj - 8; j <= cj + 8; j++)
    for (let i = ci - 8; i <= ci + 8; i++) {
      if (i < 0 || j < 0 || i >= GRID_W || j >= GRID_H || !open[j * GRID_W + i]) continue;
      const d = Math.hypot(cx(i) - x, cz(j) - z);
      if (d < m && (d < 0.08 || clear(x, z, cx(i), cz(j), margin))) { m = d; best = j * GRID_W + i; }
    }
  return best;
}

/** Distancia por agua hasta el destino (Dijkstra por cubos, 8 vecinos). */
export function waterField(t: Target): Float32Array {
  const key = `${t.x},${t.z}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = new Float32Array(GRID_W * GRID_H).fill(Infinity);
  const start = nearest(t.x, t.z);
  const buckets: number[][] = [[start]];
  f[start] = 0;
  for (let b = 0; b < buckets.length; b++)
    for (const c of buckets[b] ?? []) {
      if (Math.floor(f[c] / CELL) < b) continue;
      const i = c % GRID_W, j = (c - i) / GRID_W;
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          const I = i + u, J = j + v, n = J * GRID_W + I;
          if ((!u && !v) || I < 0 || J < 0 || I >= GRID_W || J >= GRID_H || !open[n]) continue;
          const d = f[c] + CELL * Math.hypot(u, v);
          if (d < f[n] - 1e-6) { f[n] = d; (buckets[Math.floor(d / CELL)] ??= []).push(n); }
        }
    }
  cache.set(key, f);
  return f;
}

export function steer(sim: Sim, target: Target): Input {
  const { x, z, heading } = sim.boat;
  const left = Math.hypot(target.x - x, target.z - z);
  let aim = target;
  if (left > 0.35 || !clear(x, z, target.x, target.z)) {
    const f = waterField(target);
    let c = nearest(x, z);
    // punto de mira unas celdas por delante, sin atajar por tierra
    for (let k = 0; k < 6; k++) {
      const i = c % GRID_W, j = (c - i) / GRID_W;
      let n = c;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const m = (j + v) * GRID_W + i + u;
        if (f[m] < f[n]) n = m;
      }
      if (n === c) break;
      const p = { x: cx(n % GRID_W), z: cz(Math.floor(n / GRID_W)) };
      if (k > 0 && !clear(x, z, p.x, p.z)) break;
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

export const zoneTarget = (i: number): Target => ({ x: ZONES[i].x, z: ZONES[i].z });
export const portTarget = (i: number): Target => ({ x: PORTS[i].x, z: PORTS[i].z });

/** Jugador sencillo para probar la fase 1: va al polígono que más rinde por segundo y vende donde más pagan. */
export function greedyInput(sim: Sim, ropeKgOf: (age: number) => number, priceOf: (age: number) => number): Input {
  const spot = sim.spot(), at = nearest(sim.boat.x, sim.boat.z), hold = CONFIG.boat.hold;
  if (sim.lift) return { throttle: 0, turn: 0, action: sim.lift.t < (sim.lift.lo + sim.lift.hi) / 2 };
  const bestPort = () => sim.ports
    .map((_, i) => ({ i, v: sim.quote(i) / (6 + waterField(portTarget(i))[at]) }))
    .sort((a, b) => b.v - a.v)[0].i;
  const go = (kind: 'port' | 'zone', index: number): Input => {
    if (spot?.kind === kind && spot.index === index) return { throttle: 0, turn: 0, action: Math.floor(sim.time * 20) % 2 === 0 };
    return steer(sim, kind === 'port' ? portTarget(index) : zoneTarget(index));
  };
  const ripe = sim.zones
    .map((z, i) => ({ i, v: z.age < CONFIG.mussel.minSellAge ? 0 : (z.ropes * ropeKgOf(z.age) * priceOf(z.age)) / (12 + waterField(zoneTarget(i))[at]) }))
    .sort((a, b) => b.v - a.v)[0];
  const here = spot?.kind === 'zone' && sim.zones[spot.index].age >= CONFIG.mussel.minSellAge ? spot.index : -1;
  if (sim.cargoKg > hold * 0.75 || (sim.cargo.length && (sim.timeLeft < 35 || !ripe.v))) return go('port', bestPort());
  if (here >= 0) return go('zone', here);
  return ripe.v ? go('zone', ripe.i) : { throttle: 0, turn: 0, action: false };
}
