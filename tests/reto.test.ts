import { describe, expect, it } from 'vitest';
import { Player } from '../bots/player';
import { PLAIN_LOOK } from '../src/look';
import { decodeReto, encodeReto, retoInHash } from '../src/reto';
import { Sim } from '../src/sim/sim';
import { funFact } from '../src/ui/card';
import { RULES } from '../src/version';
import { STEP } from './helpers';

const raw = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const good = [RULES, 77, 31000, 18, 'Uxía', 'Malo Será', 'Cangas', 'pirata', '#c62a1c', '#1d5fa8', '#ffb000'];

describe('reto', () => {
  it('va y vuelve, con tildes y emojis', () => {
    const look = { ...PLAIN_LOOK, skipper: 'Uxía 🦪', boat: 'O Último Mexillón', flag: 'arcoiris' as const };
    const code = encodeReto({ seed: 4294967295, result: 31234.7, month: 18, look });
    expect(code).toMatch(/^[\w-]+$/);
    expect(decodeReto(code)).toEqual({ rules: RULES, seed: 4294967295, result: 31235, month: 18, look });
    expect(decodeReto(raw(good))?.look.skipper).toBe('Uxía');
  });
  it('rechaza lo que no sea un reto', () => {
    const swap = (i: number, v: unknown) => raw(good.map((q, k) => (k === i ? v : q)));
    for (const bad of ['', 'x', '%%%', 'a'.repeat(5000), raw({}), raw(null), raw([1]), swap(0, 0), swap(0, '1'), swap(1, -1), swap(1, 1.5), swap(1, 2 ** 40), swap(2, 1e12), swap(2, null), swap(3, 19), swap(3, 'x')]) expect(decodeReto(bad), bad.slice(0, 40)).toBeNull();
  });
  it('limpia nombres y colores raros en vez de fiarse', () => {
    const r = decodeReto(raw([RULES, 1, 1, 18, '<script>alert(1)</script>', 'a\u202e\nb'.repeat(9), 'Marte', '__proto__', 'url(x)', 5, null]))!;
    expect(r.look.skipper).toBe('<script>alert(1)');
    expect(r.look.boat).not.toMatch(/[\u202e\n]/);
    expect(r.look).toMatchObject({ home: 'Vigo', flag: 'galicia', hull: PLAIN_LOOK.hull, cabin: PLAIN_LOOK.cabin, stripe: PLAIN_LOOK.stripe });
  });
  it('otra versión de las reglas se reconoce', () => {
    const old = decodeReto(raw([RULES + 1, ...good.slice(1)]))!;
    expect(decodeReto(encodeReto(old))).toEqual(old);
    expect(decodeReto(raw([RULES + 1, ...good.slice(1)]))?.rules).toBe(RULES + 1); });
  it('lee el código de la dirección', () => {
    expect(retoInHash('#reto=abc')).toBe('abc');
    expect(retoInHash('#otra')).toBeNull();
  });
  it('la misma semilla da los mismos precios, mareas, temporales y ofertas aunque se juegue distinto', () => {
    const story = (strategy: 'cinco' | 'avisos') => {
      const sim = new Sim(77), bot = new Player(strategy), out: unknown[] = [structuredClone(sim.tides), sim.storms];
      for (let n = 0, m = -1; !sim.over; n++) {
        if (sim.month !== m) { m = sim.month; out.push(sim.ports.map((p) => p.factor)); }
        sim.step(STEP, bot.input(sim));
        if (n % 240 === 0) bot.rethink();
      }
      return JSON.stringify(out);
    };
    expect(story('cinco')).toBe(story('avisos'));
  });
  it('los encargos de vecinas son los mismos por dos rutas distintas', () => {
    // una no se mueve del muelle y duerme; la otra cruza la ría, amarra y trabaja
    const offers = (route: 'quieta' | 'viajera', seed: number) => {
      const sim = new Sim(seed), bot = new Player('mixto'), seen = new Map<number, unknown>(), far: number[] = [];
      for (let n = 0; !sim.over; n++) {
        sim.step(STEP, route === 'viajera' ? bot.input(sim) : { throttle: 0, turn: 0, action: false });
        if (n % 240 === 0) bot.rethink();
        for (const j of sim.jobs) if (!seen.has(j.id)) seen.set(j.id, [j.id, j.spot, j.task, j.variant, j.pay, j.opens, j.expires, Math.round((sim.time - j.opens) * 10)]);
        far.push(sim.boat.x);
      }
      return { list: [...seen.values()], range: Math.max(...far) - Math.min(...far) };
    };
    for (const seed of [7, 77, 777]) {
      const a = offers('quieta', seed), b = offers('viajera', seed);
      expect(b.range).toBeGreaterThan(a.range + 5);
      expect(a.list.length).toBeGreaterThan(8);
      expect(b.list).toEqual(a.list);
    }
  }, 30000);
  it('durmiendo en puerto tampoco cambian', () => {
    const sim = new Sim(77), all = sim.chores.map((j) => j.id);
    expect(new Sim(77).chores).toEqual(sim.chores);
    for (const j of sim.chores) expect(j.expires).toBeGreaterThan(j.opens);
    expect(new Set(all).size).toBe(all.length);
  });
  it('siempre hay un dato gracioso', () => {
    const sim = new Sim(5);
    expect(funFact(sim).length).toBeGreaterThan(10);
    Object.assign(sim.stats, { ropesLost: 9, rejected: 1, contracts: 3, soldKg: 40000, sales: 4 });
    expect(funFact(sim).length).toBeGreaterThan(10);
  });
});
