import { describe, expect, it } from 'vitest';
import { play } from '../bots/player';
import { CONFIG as C } from '../src/config';
import { Sim } from '../src/sim/sim';
import { tellNote } from '../src/ui/summary';
import { PORTS } from '../src/sim/places';
import { MONTH, later, moorAt, run } from './helpers';

const kinds = (s: Sim) => s.diary.map((n) => n.kind);
describe('diario de la campaña', () => {
  it('vender con buen precio cuenta a favor y con malo, en contra, por la diferencia', () => {
    for (const [factor, kind] of [[1.2, 'goodPrice'], [0.8, 'badPrice']] as const) {
      const sim = new Sim(3);
      sim.ports[0].factor.cannery = factor;
      sim.cargo = [{ zone: 0, size: 6, kg: 2000, time: 0 }];
      moorAt(sim, PORTS[0]);
      sim.sellTo('cannery');
      expect(kinds(sim)).toEqual([kind]);
      expect(sim.diary[0].money).toBeCloseTo(2000 * C.market.cannery * (factor - 1), 3);
    }
  });
  it('el mejillón pasado se apunta una vez por batea, no una por paso', () => {
    const sim = new Sim(3);
    sim.rafts[0].size = C.cycle.bestTo + 0.1;
    run(sim, MONTH * 0.9);
    const l = sim.diary.filter((n) => n.kind === 'overripe');
    expect(l).toHaveLength(1);
    expect(l[0].money).toBeLessThan(-1000);
    expect(sim.highlights().worst).toEqual(l[0]);
  });
  it('el contrato que no llega resta su prima', () => {
    const sim = new Sim(3);
    later(sim, 5);
    sim.contract = { port: 1, kg: 3000, delivered: 0, bonus: 1500, until: sim.time + 1 };
    run(sim, 2);
    expect(sim.diary.find((n) => n.kind === 'late')?.money).toBe(-1500);
  });
  it('en campañas enteras hay algo que contar, y se cuenta en una frase', () => {
    for (const s of ['cinco', 'mixto'] as const) for (const seed of [11, 12]) {
      let end: Sim | null = null;
      play(seed, s, 0.05, [], (sim) => { end = sim; });
      const { best, worst } = end!.highlights();
      expect(best ?? worst).not.toBeNull();
      for (const n of [best, worst]) if (n) { expect(Number.isFinite(n.money)).toBe(true); expect(tellNote(n).length).toBeLessThan(80); }
      if (s === 'cinco') expect(end!.diary.some((n) => n.kind === 'early')).toBe(true);
    }
  }, 20000);
});
