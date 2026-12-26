import { describe, expect, it } from 'vitest';
import { greedyInput, portTarget, steer, zoneTarget, type Target } from '../bots/autopilot';
import { CONFIG as C } from '../src/config';
import { shore } from '../src/sim/coast';
import { PORTS, ZONES } from '../src/sim/places';
import { makeRng } from '../src/sim/rng';
import { Sim, basePrice, ropeKg } from '../src/sim/sim';
import { STEP, park } from './helpers';

function sail(from: Target, to: Target, loaded: boolean): number {
  const sim = new Sim(1);
  park(sim, from);
  if (loaded) sim.cargo = [{ zone: 0, age: 12, kg: C.boat.hold, time: 0 }];
  while (!sim.over && Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.2) {
    sim.step(STEP, steer(sim, to));
    if (shore(sim.boat.x, sim.boat.z) < 0) throw new Error('barco en tierra');
  }
  return sim.time;
}

describe('navegación', () => {
  for (const [i, p] of PORTS.entries())
    it(`de ${p.name} a los 12 polígonos y vuelta cargado`, () => {
      for (const [j, z] of ZONES.entries()) {
        expect(sail(portTarget(i), zoneTarget(j), false), `ida a ${z.name}`).toBeLessThan(35);
        expect(sail(zoneTarget(j), portTarget(i), true), `vuelta de ${z.name}`).toBeLessThan(50);
      }
    });

  it('embistiendo la costa en cualquier sitio, siempre se puede salir', () => {
    const rng = makeRng(42);
    for (let k = 0; k < 150; k++) {
      const sim = new Sim(k);
      let x = 0, z = 0;
      if (k < 30) { x = -1.8; z = -1.2; } // rincón tras el espigón de Cangas
      else do { x = -12 + 25 * rng(); z = -11 + 16 * rng(); } while (shore(x, z) < 0.1);
      park(sim, { x, z });
      sim.boat.heading = rng() * 6.283;
      for (let i = 0; i < 12 / STEP; i++) sim.step(STEP, { throttle: 1, turn: 0, action: false });
      expect(shore(sim.boat.x, sim.boat.z)).toBeGreaterThan(0);
      const to = portTarget(0);
      while (!sim.over && Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.3) sim.step(STEP, steer(sim, to));
      expect(sim.over, `atascado saliendo de ${x.toFixed(2)},${z.toFixed(2)}`).toBe(false);
    }
  });

  it('un jugador sencillo gana dinero y acaba la campaña', () => {
    const rows = [1, 2, 3, 4, 5].map((s) => {
      const sim = new Sim(s);
      while (!sim.over) sim.step(STEP, greedyInput(sim, ropeKg, basePrice));
      return { dinero: Math.round(sim.money), toneladas: +(sim.soldKg / 1000).toFixed(1), ventas: sim.sales };
    });
    console.table(rows);
    for (const r of rows) expect(r.dinero).toBeGreaterThan(20000);
  });
});
