import { describe, expect, it } from 'vitest';
import { Player, play } from '../bots/player';
import { CONFIG } from '../src/config';
import { makeRng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import { checksum, pack, unpack } from '../src/store';
import { RULES } from '../src/version';
import { HOLD, STEP, doTask, moorRaft, run } from './helpers';

const extra = { debugUsed: false, lines: [], reto: null, flags: [] };
/** Pasa por texto, como en el navegador. */
const reload = (sim: Sim): Sim => {
  const l = unpack(pack(sim, extra));
  if (l.kind !== 'ok') throw new Error(l.kind);
  return l.saved.sim;
};
/** Juega con un bot recién llegado hasta `until`. */
function go(sim: Sim, until: number): string[] {
  const bot = new Player('mixto'), seen: string[] = [];
  for (let n = 0; !sim.over && (sim.time < until || sim.task); n++) {
    sim.step(STEP, bot.input(sim));
    if (n % 240 === 0) bot.rethink();
    seen.push(...sim.drainEvents().map((e) => JSON.stringify(e)));
  }
  return seen;
}

describe('guardar y seguir', () => {
  it('continuar da exactamente lo mismo que no haber parado', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = makeRng(seed * 77), a = new Sim(seed);
      // cuatro paradas por campaña, en momentos cualesquiera
      for (const at of [0.1 + rng() * 0.2, 0.35 + rng() * 0.2, 0.6 + rng() * 0.15, 0.8 + rng() * 0.1]) {
        go(a, at * 720);
        const b = reload(a), c = Sim.load(a.save());
        expect(b.save()).toEqual(a.save());
        expect(go(b, 720)).toEqual(go(c, 720));
        expect(b.save()).toEqual(c.save());
      }
      // y la original, sin parar nunca, acaba igual que la guardada en su último punto
      const last = reload(a);
      expect(go(last, 720)).toEqual(go(a, 720));
      expect(last.save()).toEqual(a.save());
      expect(last.over).toBe(true);
    }
  }, 60000);

  it('a media tarea se vuelve a justo antes de empezarla, sin haber pagado', () => {
    const sim = new Sim(3);
    moorRaft(sim, 0);
    sim.drainEvents();
    const before = sim.save();
    sim.startTask('harvest');
    for (let i = 0; i < 40; i++) sim.step(STEP, HOLD);
    run(sim, 0.5);
    expect(sim.task).not.toBeNull();
    const back = reload(sim);
    expect(back.save()).toEqual(before);
    expect(back.task).toBeNull();
    expect(back.moored).toEqual({ kind: 'raft', index: 0 });
    expect(back.rafts[0].ropes).toBe(8);
    // y se puede volver a empezar
    expect(back.startTask('harvest')).toBe(true);
    doTask(back);
    expect(back.cargoKg).toBeGreaterThan(1000);
  });

  it('recuerda que la bodega ya pasó el análisis en esta visita', () => {
    type Inside = { cargo: Sim['cargo']; passed: unknown };
    const sim = new Sim(1), inside = sim as unknown as Inside;
    sim.cargo = [{ zone: 0, size: 8, kg: 100, time: 0 }];
    inside.passed = sim.cargo;
    const b = reload(sim) as unknown as Inside;
    expect(b.passed).toBe(b.cargo);
  });

  it('un guardado viejo o dañado no rompe nada', () => {
    const good = pack(new Sim(1), extra), box = JSON.parse(good);
    expect(unpack(null).kind).toBe('none');
    expect(unpack(good).kind).toBe('ok');
    expect(unpack(JSON.stringify({ ...box, format: 99 })).kind).toBe('old');
    expect(unpack(JSON.stringify({ ...box, rules: RULES + 1 })).kind).toBe('old');
    for (const bad of ['', '{', 'null', '7', '[]', '{}', good.slice(0, -40), good.replace('money', 'monei')]) expect(['broken', 'none']).toContain(unpack(bad).kind);
    // con la suma bien puesta, pero contenido imposible
    const forge = (f: (s: any) => void) => {
      const body = JSON.parse(box.body);
      f(body.sim);
      const text = JSON.stringify(body);
      return unpack(JSON.stringify({ ...box, body: text, sum: checksum(text) })).kind;
    };
    expect(forge(() => {})).toBe('ok');
    expect(forge((s) => { delete s.rafts; })).toBe('broken');
    expect(forge((s) => { s.money = null; })).toBe('broken');
    expect(forge((s) => { s.rafts[0].spot = 9999; })).toBe('broken');
    expect(forge((s) => { s.boat = {}; })).toBe('broken');
  });
});

// Si esto falla, las reglas han cambiado: sube RULES en src/version.ts y apunta aquí los valores nuevos.
it('la versión de las reglas corresponde a las reglas', () => {
  const r = play(4242, 'mixto');
  expect({ rules: RULES, config: checksum(JSON.stringify({ ...CONFIG, debug: 0 })), game: r.result.toFixed(2) }).toMatchInlineSnapshot(`
    {
      "config": 4202963760,
      "game": "65601.60",
      "rules": 3,
    }
  `);
});
