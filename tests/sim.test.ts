import { describe, expect, it } from 'vitest';
import { CONFIG as C } from '../src/config';
import { ZONES } from '../src/sim/places';
import { DURATION, Sim, basePrice, rankFor, ropeKg } from '../src/sim/sim';
import { HOLD, IDLE, liftRope, park, run } from './helpers';

const at = (age: number, seed = 1) => {
  const sim = new Sim(seed);
  sim.zones[4].age = age;
  park(sim, sim.zones[4].def);
  return sim;
};

describe('crecimiento', () => {
  it('empieza con edades variadas y dentro de rango', () => {
    const ages = new Sim(3).zones.map((z) => z.age);
    expect(new Set(ages).size).toBe(ages.length);
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ages)).toBeLessThanOrEqual(C.mussel.maxAge);
  });
  it('engorda un mes por mes y se planta en la edad máxima', () => {
    const sim = new Sim(1);
    sim.zones[0].age = 5;
    sim.zones[1].age = 16.5;
    run(sim, C.time.secondsPerMonth);
    expect(sim.zones[0].age).toBeCloseTo(6, 3);
    expect(sim.zones[1].age).toBe(C.mussel.maxAge);
  });
  it('kilos y precio suben con la talla; por debajo de la mínima no vale nada', () => {
    expect(ropeKg(17)).toBeGreaterThan(ropeKg(10));
    expect(basePrice(17)).toBeGreaterThan(basePrice(10));
    expect(basePrice(7.9)).toBe(0);
    expect(basePrice(8)).toBeCloseTo(C.mussel.priceMin);
  });
});

describe('cosecha', () => {
  it('soltar en la zona buena sube la cuerda entera', () => {
    const sim = at(12), e = liftRope(sim);
    expect(e).toContainEqual(expect.objectContaining({ type: 'rope', perfect: true, lost: 0 }));
    expect(sim.cargoKg).toBeCloseTo(ropeKg(sim.zones[4].age), -1);
    expect(sim.zones[4].ropes).toBe(C.mussel.ropesPerZone - 1);
  });
  it('fallar pierde parte, y pasarse también', () => {
    const early = at(12);
    liftRope(early, 0.3);
    const late = at(12);
    liftRope(late, 2);
    for (const s of [early, late]) {
      expect(s.cargoKg).toBeGreaterThan(0);
      expect(s.cargoKg).toBeLessThan(ropeKg(12) * 0.95);
    }
  });
  it('un toque accidental no gasta cuerda', () => {
    const sim = at(12);
    liftRope(sim, 0.02);
    expect(sim.zones[4].ropes).toBe(C.mussel.ropesPerZone);
    expect(sim.cargoKg).toBe(0);
  });
  it('mantener pulsado no encadena cuerdas', () => {
    const sim = at(12);
    run(sim, 6, HOLD);
    expect(sim.zones[4].ropes).toBe(C.mussel.ropesPerZone - 1);
  });
  it('por debajo de la talla mínima no se iza', () => {
    const sim = at(5), e = liftRope(sim);
    expect(e).toContainEqual({ type: 'tooYoung', zone: 4 });
    expect(sim.cargoKg).toBe(0);
  });
  it('a medio cosechar conserva la edad; con la última cuerda vuelve a 0', () => {
    const sim = at(9);
    for (let i = 0; i < C.mussel.ropesPerZone - 1; i++) liftRope(sim);
    expect(sim.zones[4].age).toBeGreaterThan(9);
    liftRope(sim);
    expect(sim.zones[4].age).toBeLessThan(0.1);
    expect(sim.zones[4].ropes).toBe(C.mussel.ropesPerZone);
  });
  it('la bodega nunca pasa de su límite', () => {
    const sim = at(17);
    for (let i = 0; i < 12; i++) { sim.zones[4].age = 17; liftRope(sim); }
    expect(sim.cargoKg).toBeCloseTo(C.boat.hold, 3);
    expect(liftRope(sim)).toContainEqual({ type: 'holdFull' });
  });
  it('si dos polígonos se solapan, manda el que se puede cosechar', () => {
    const sim = new Sim(1), a = ZONES.findIndex((z) => z.name === 'Redondela A'), v = ZONES.findIndex((z) => z.name === 'Vigo A');
    park(sim, { x: 4.82, z: -1.62 });
    for (const [ripe, green] of [[a, v], [v, a]]) {
      sim.zones[ripe].age = 12;
      sim.zones[green].age = 3;
      expect(sim.spot()).toEqual({ kind: 'zone', index: ripe });
    }
  });
  it('lejos de todo, la acción no hace nada', () => {
    const sim = new Sim(1);
    park(sim, { x: -13, z: 5 });
    run(sim, 1, HOLD);
    expect(sim.lift).toBeNull();
  });
});

describe('venta', () => {
  it('paga kilos × precio × factor del puerto y vacía la bodega', () => {
    const sim = new Sim(1);
    sim.cargo = [{ zone: 0, age: 12, kg: 1000, time: 0 }];
    sim.ports[1].factor = 1.2;
    park(sim, sim.ports[1].def);
    const e = run(sim, 0.1, HOLD);
    const money = 1000 * basePrice(12) * 1.2;
    expect(sim.money).toBeCloseTo(money, 5);
    expect(sim.soldKg).toBe(1000);
    expect(sim.cargo).toEqual([]);
    expect(e).toContainEqual({ type: 'sold', port: 1, kg: 1000, money });
  });
  it('cada puerto paga distinto y cambia cada mes', () => {
    const sim = new Sim(5), before = sim.ports.map((p) => p.factor);
    expect(new Set(before).size).toBe(3);
    run(sim, C.time.secondsPerMonth + 0.1);
    sim.ports.forEach((p, i) => {
      expect(p.factor).not.toBe(before[i]);
      expect(p.factor).toBeGreaterThanOrEqual(C.port.factorMin);
      expect(p.factor).toBeLessThanOrEqual(C.port.factorMax);
    });
  });
  it('sin carga no se cobra', () => {
    const sim = new Sim(1);
    expect(run(sim, 0.1, HOLD)).toContainEqual({ type: 'nothingToSell' });
    expect(sim.money).toBe(0);
  });
});

describe('fin de partida', () => {
  it('dura la campaña justa, avisa una vez y lo de a bordo no cuenta', () => {
    const sim = new Sim(1);
    sim.cargo = [{ zone: 0, age: 12, kg: 500, time: 0 }];
    const before = run(sim, DURATION - C.time.finalWarning - 0.5);
    expect(before.some((e) => e.type === 'finalWarning')).toBe(false);
    const after = run(sim, C.time.finalWarning + 5);
    expect(after.filter((e) => e.type === 'finalWarning')).toHaveLength(1);
    expect(after).toContainEqual({ type: 'over', unsoldKg: 500 });
    expect(sim.over).toBe(true);
    expect(sim.time).toBeCloseTo(DURATION);
    expect(sim.money).toBe(0);
  });
  it('acabada la partida, nada se mueve', () => {
    const sim = new Sim(1);
    run(sim, DURATION + 1);
    const x = sim.boat.x;
    run(sim, 2, { ...IDLE, throttle: 1 });
    expect(sim.boat.x).toBe(x);
  });
  it('el rango sube con el dinero', () => {
    expect(rankFor(0)).toBe(C.ranks[0].name);
    expect(rankFor(1e9)).toBe(C.ranks[C.ranks.length - 1].name);
  });
  it('misma semilla, misma partida', () => {
    const play = (s: number) => { const sim = new Sim(s); run(sim, 100, { throttle: 1, turn: 0.2, action: false }); return JSON.stringify([sim.boat, sim.zones.map((z) => z.age), sim.ports]); };
    expect(play(9)).toBe(play(9));
    expect(play(9)).not.toBe(play(10));
  });
});
