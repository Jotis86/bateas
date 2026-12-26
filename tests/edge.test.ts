import { describe, expect, it } from 'vitest';
import { portTarget, raftTarget, steer } from '../bots/autopilot';
import { CONFIG as C } from '../src/config';
import { BOUNDS, RINGS, shore } from '../src/sim/coast';
import { Lookout, mist, pull, toEdge } from '../src/sim/edge';
import { PORTS, RAFTS, WATER, open } from '../src/sim/places';
import { makeRng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import { pack, unpack } from '../src/store';
import { IDLE, STEP, park } from './helpers';

const GO = { throttle: 1, turn: 0, action: false };
/** Puntos navegables pegados al borde, repartidos por los tres lados con mar. */
const brink: [number, number][] = [];
for (let k = 0; k < open.length; k++) {
  const x = WATER.west + (k % WATER.w) * WATER.cell, z = WATER.north + Math.floor(k / WATER.w) * WATER.cell;
  if (open[k] && toEdge(x, z) < 0.4 && x > BOUNDS.west + 0.3 && z > BOUNDS.north + 0.3 && z < BOUNDS.south - 0.3) brink.push([x, z]);
}
const pickOne = makeRng(3), some = Array.from({ length: 160 }, () => brink[Math.floor(pickOne() * brink.length)]);
const boat = (x: number, z: number, heading: number, fast = false) => {
  const sim = new Sim(1);
  sim.motor = fast;
  park(sim, { x, z });
  sim.boat.heading = heading;
  return sim;
};
const wallGap = (s: Sim) => Math.min(s.boat.x - BOUNDS.west, BOUNDS.east - s.boat.x, s.boat.z - BOUNDS.north, BOUNDS.south - s.boat.z) - 0.3;

describe('el fin del mapa', () => {
  it('hay mar por el oeste, el norte y el sur', () => {
    expect(some.filter(([x]) => x < BOUNDS.west + 0.42).length).toBeGreaterThan(20);
    expect(some.filter(([, z]) => z < BOUNDS.north + 0.42).length).toBeGreaterThan(20);
    expect(some.filter(([, z]) => z > BOUNDS.south - 0.42).length).toBeGreaterThan(5);
  });

  it('nadie toca el muro: ni a tope, ni con motor nuevo, ni dando timón', () => {
    const rng = makeRng(9);
    let tried = 0;
    for (const [x0, z0] of some) {
      // se sale desde donde empieza la niebla, siempre rumbo fuera
      const w = x0 < BOUNDS.west + 0.42, n = z0 < BOUNDS.north + 0.42, x = w ? x0 + 1.9 : x0, z = w ? z0 : n ? z0 + 1.9 : z0 - 1.9;
      // sin tierra debajo y viniendo de verdad de la ría, no puesto ya contra el tope
      if (shore(x, z) < 0.15 || toEdge(x, z) < 1.8) continue;
      tried++;
      const out = w ? Math.PI : n ? Math.PI / 2 : -Math.PI / 2, sim = boat(x, z, out, true);
      for (let i = 0; i < 20 / STEP; i++) {
        // timón hacia fuera todo el rato: el caso más terco
        const d = Math.atan2(Math.sin(out - sim.boat.heading), Math.cos(out - sim.boat.heading));
        sim.step(STEP, { throttle: 1, turn: Math.max(-1, Math.min(1, d * 4 + (rng() - 0.5) * 0.2)), action: false });
        expect(wallGap(sim), `${x0.toFixed(1)},${z0.toFixed(1)}`).toBeGreaterThan(0.02);
      }
    }
    expect(tried).toBeGreaterThan(80);
  });

  it('desde cualquier punto del borde, sin tocar nada, la corriente devuelve a la ría', () => {
    for (const [x, z] of some) {
      const sim = boat(x, z, Math.PI);
      for (let i = 0; i < 25 / STEP && pull(sim.boat.x, sim.boat.z) > 0.02; i++) sim.step(STEP, IDLE);
      expect(pull(sim.boat.x, sim.boat.z), `atrapado en ${x.toFixed(2)},${z.toFixed(2)}`).toBeLessThanOrEqual(0.02);
    }
  });

  it('acelerando sin timón, el barco acaba virando y saliendo solo', () => {
    for (const [x, z] of some) {
      const sim = boat(x, z, x < BOUNDS.west + 0.42 ? Math.PI : z < 0 ? Math.PI / 2 : -Math.PI / 2);
      let left = false;
      for (let i = 0; i < 30 / STEP && !left; i++) { sim.step(STEP, GO); left = pull(sim.boat.x, sim.boat.z) === 0; }
      expect(left, `sigue dentro desde ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
    }
  });

  it('desde la niebla se puede volver a puerto', () => {
    for (const [x, z] of some.filter((_, i) => i % 8 === 0)) {
      const sim = boat(x, z, 0), to = portTarget(0);
      while (!sim.over && Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.3) sim.step(STEP, steer(sim, to));
      expect(sim.over, `perdido desde ${x.toFixed(2)},${z.toFixed(2)}`).toBe(false);
    }
  });

  it('el reloj no se para', () => {
    const sim = boat(-16.8, 1, Math.PI), t = sim.time;
    for (let i = 0; i < 10 / STEP; i++) sim.step(STEP, GO);
    expect(sim.clockStopped).toBe(false);
    expect(sim.time - t).toBeCloseTo(10, 3);
  });

  it('guardar y continuar en plena niebla sigue exactamente igual', () => {
    const a = boat(-16.2, 1, Math.PI);
    for (let i = 0; i < 90; i++) a.step(STEP, GO);
    expect(mist(a.boat.x, a.boat.z)).toBeGreaterThan(0.9);
    const l = unpack(pack(a, { debugUsed: false, lines: [], reto: null, flags: [] }));
    if (l.kind !== 'ok') throw new Error(l.kind);
    const b = l.saved.sim;
    for (let i = 0; i < 600; i++) { a.step(STEP, GO); b.step(STEP, GO); }
    expect(b.save()).toEqual(a.save());
  });

  it('puertos, bateas, rutas y las Cíes quedan fuera de la niebla', () => {
    for (const p of PORTS) expect(mist(p.x, p.z)).toBe(0);
    for (const r of RAFTS) expect(mist(r.x, r.z)).toBe(0);
    // una vuelta entera a las dos islas, a 0,5 de la orilla
    for (const ring of RINGS.slice(2, 4)) for (const [x, z] of ring) for (let a = 0; a < 6.3; a += 0.4) {
      const px = x + 0.5 * Math.cos(a), pz = z + 0.5 * Math.sin(a);
      expect(mist(px, pz), `${px.toFixed(2)},${pz.toFixed(2)}`).toBe(0);
    }
    const sim = new Sim(1);
    for (const [i, r] of RAFTS.entries()) {
      if (!r.berth || i % 9) continue;
      const to = raftTarget(i);
      park(sim, portTarget(i % 3));
      sim.time = 0;
      while (Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.12) { sim.step(STEP, steer(sim, to)); expect(mist(sim.boat.x, sim.boat.z)).toBe(0); }
    }
  });

  it('la corriente puede con el barco más rápido', () => {
    const sim = boat(-16.7, 1, Math.PI, true), x = sim.boat.x;
    sim.boat.vx = -C.boat.maxSpeed * C.upgrades.motor.speed;
    for (let i = 0; i < 30; i++) sim.step(STEP, { throttle: 1, turn: 0, action: false });
    expect(sim.boat.x).toBeGreaterThan(x);
  });

  it('Obdulia avisa una vez por entrada, y lo de dentro sólo sale si alguien insiste', () => {
    const l = new Lookout(), seen: (string | null)[] = [];
    const at = (x: number, s: number, thr = 1) => { for (let i = 0; i < s * 60; i++) { const e = l.watch(x, 1, thr, 1 / 60); if (e) seen.push(e); } };
    at(-10, 2); at(-15.6, 3); at(-16.4, 3);
    expect(seen).toEqual(['fog']);
    at(-16.4, 20, 0);
    expect(seen).toEqual(['fog']);
    at(-16.4, 30);
    expect(seen).toEqual(['fog', 'deep']);
    at(-10, 1); at(-15.6, 1);
    expect(seen).toEqual(['fog', 'deep', 'fog']);
  });
});
