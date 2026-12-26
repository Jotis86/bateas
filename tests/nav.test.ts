import { describe, expect, it } from 'vitest';
import { portTarget, raftTarget, steer, type Target } from '../bots/autopilot';
import { CONFIG as C } from '../src/config';
import { shore } from '../src/sim/coast';
import { PORTS, RAFTS, ZONES, cellAt, open, solidDistance } from '../src/sim/places';
import { makeRng } from '../src/sim/rng';
import { OWN_SPOTS, Sim } from '../src/sim/sim';
import { STEP, park } from './helpers';

function sail(from: Target, to: Target, loaded: boolean): number {
  const sim = new Sim(1);
  park(sim, from);
  if (loaded) sim.cargo = [{ zone: 0, size: 9, kg: C.boat.hold, time: 0 }];
  while (!sim.over && Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.12) {
    sim.step(STEP, steer(sim, to));
    if (shore(sim.boat.x, sim.boat.z) < 0) throw new Error('barco en tierra');
  }
  return sim.time;
}

describe('navegación', () => {
  it('cada polígono y cada puerto tienen acceso desde agua abierta', () => {
    for (const [i, z] of ZONES.entries()) expect(RAFTS.filter((r) => r.zone === i && r.berth).length, z.name).toBeGreaterThan(0);
    for (const p of PORTS) expect(open[cellAt(p.x, p.z)], p.name).toBe(1);
    expect(open[cellAt(3.3, -3.2)], 'ensenada de Moaña').toBe(1);
    for (const s of OWN_SPOTS) expect(RAFTS[s]?.berth).toBeTruthy();
  });

  for (const [i, p] of PORTS.entries())
    it.concurrent(`de ${p.name} a todos los amarres y vuelta cargado`, () => {
      RAFTS.forEach((r, j) => {
        // ida y vuelta a un amarre de cada dos por puerto: entre los tres se cubren todos
        if (!r.berth || j % 3 !== i) return;
        const name = `${ZONES[r.zone].name} (${j})`;
        expect(sail(portTarget(i), raftTarget(j), false), `ida a ${name}`).toBeLessThan(35);
        expect(sail(raftTarget(j), portTarget(i), true), `vuelta de ${name}`).toBeLessThan(50);
      });
    });

  it('embistiendo costa y bateas, siempre se puede salir y nunca se atraviesan', () => {
    const rng = makeRng(42);
    for (let k = 0; k < 150; k++) {
      const sim = new Sim(k);
      let x = 0, z = 0;
      if (k < 20) { x = -1.8; z = -1.2; } // rincón tras el espigón de Cangas
      else do { x = -12 + 25 * rng(); z = -11 + 16 * rng(); } while (!open[cellAt(x, z)]);
      park(sim, { x, z });
      sim.boat.heading = rng() * 6.283;
      for (let i = 0; i < 12 / STEP; i++) sim.step(STEP, { throttle: 1, turn: 0, action: false });
      expect(shore(sim.boat.x, sim.boat.z)).toBeGreaterThan(0);
      expect(solidDistance(sim.boat.x, sim.boat.z)).toBeGreaterThan(0.02);
      const to = portTarget(0);
      while (!sim.over && Math.hypot(sim.boat.x - to.x, sim.boat.z - to.z) > 0.3) sim.step(STEP, steer(sim, to));
      expect(sim.over, `atascado saliendo de ${x.toFixed(2)},${z.toFixed(2)}`).toBe(false);
    }
  });
});
