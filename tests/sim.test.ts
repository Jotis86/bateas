import { describe, expect, it } from 'vitest';
import { CONFIG as C } from '../src/config';
import { objective } from '../src/sim/guide';
import { PORTS, RAFTS } from '../src/sim/places';
import { DURATION, Sim, basePrice, rankFor, ropeKg } from '../src/sim/sim';
import { HOLD, IDLE, MONTH, doTask, moorAt, moorRaft, park, run } from './helpers';

const Y = C.cycle;

describe('arranque', () => {
  it('tres bateas escalonadas en polígonos distintos y con amarre libre', () => {
    const { rafts } = new Sim(1);
    expect(rafts.map((r) => r.stage)).toEqual(['engorde', 'empty', 'cria']);
    expect(new Set(rafts.map((r) => RAFTS[r.spot].zone)).size).toBe(3);
    for (const r of rafts) expect(RAFTS[r.spot].berth).not.toBeNull();
  });
});

describe('crecimiento', () => {
  it('desdoblada, engorda un mes por mes', () => {
    const sim = new Sim(1);
    sim.rafts[0].size = 5;
    run(sim, MONTH);
    expect(sim.rafts[0].size).toBeCloseTo(6, 2);
    expect(sim.rafts[0].stock).toBe(1);
  });
  it('sin desdoblar a tiempo, crece peor, se desprende y avisa', () => {
    const sim = new Sim(1), r = sim.rafts[2];
    r.age = r.size = Y.splitLate;
    const e = run(sim, MONTH);
    expect(r.size).toBeCloseTo(Y.splitLate + Y.lateGrowth, 2);
    expect(r.stock).toBeLessThan(0.95);
    expect(e.filter((q) => q.type === 'splitLate')).toHaveLength(1);
  });
  it('pasado de meses, se desprende', () => {
    const sim = new Sim(1), r = sim.rafts[0];
    r.size = Y.bestTo;
    const e = run(sim, MONTH);
    expect(r.stock).toBeCloseTo(Math.exp(-Y.overripeLossPerMonth), 2);
    expect(e).toContainEqual({ type: 'overripe', raft: 0 });
  });
  it('vacía no crece', () => {
    const sim = new Sim(1);
    run(sim, MONTH);
    expect(sim.rafts[1].size).toBe(0);
  });
});

describe('sembrar', () => {
  it('a ritmo sale entera; sin pulsar, sale floja; cuesta dinero', () => {
    const good = new Sim(1), bad = new Sim(1);
    for (const s of [good, bad]) { moorRaft(s, 1); expect(s.startTask('sow')).toBe(true); }
    expect(good.money).toBe(0);
    expect(good.debt).toBe(C.raft.seedCost - C.start.money);
    doTask(good);
    run(bad, 12);
    expect(good.rafts[1].stage).toBe('cria');
    expect(good.rafts[1].stock).toBeCloseTo(1, 1);
    expect(bad.rafts[1].stock).toBeCloseTo(C.raft.worstSow);
  });
  it('machacar la tecla no vale', () => {
    const sim = new Sim(1);
    moorRaft(sim, 1);
    sim.startTask('sow');
    for (let i = 0; sim.task; i++) sim.step(1 / 60, { ...IDLE, action: i % 6 < 3 });
    expect(sim.rafts[1].stock).toBeLessThan(0.8);
  });
});

describe('desdoblar', () => {
  it('sólo a media cría', () => {
    const sim = new Sim(1);
    moorRaft(sim, 2);
    expect(sim.startTask('split')).toBe(false);
    sim.rafts[2].age = sim.rafts[2].size = Y.splitFrom;
    expect(sim.startTask('split')).toBe(true);
  });
  it('los cortes iguales salvan todo; los malos, no', () => {
    const stock = (error: number) => {
      const sim = new Sim(1);
      sim.rafts[2].age = sim.rafts[2].size = 2.5;
      moorRaft(sim, 2);
      sim.startTask('split');
      doTask(sim, error);
      expect(sim.rafts[2].stage).toBe('engorde');
      return sim.rafts[2].stock;
    };
    expect(stock(0)).toBeCloseTo(1, 1);
    expect(stock(0.35)).toBeCloseTo(C.raft.worstSplit, 1);
  });
});

describe('cosechar', () => {
  it('la bodega inicial pide dos viajes por batea y luego toca sembrar', () => {
    const sim = new Sim(1);
    moorRaft(sim, 0);
    sim.startTask('harvest');
    expect(doTask(sim)).toContainEqual({ type: 'holdFull' });
    expect(sim.cargoKg).toBeLessThanOrEqual(sim.hold + 1e-6);
    expect(sim.rafts[0].ropes).toBeGreaterThan(0);
    sim.cargo = [];
    moorRaft(sim, 0);
    sim.startTask('harvest');
    const e = doTask(sim);
    // con 8 cuerdas y bodega de 4, puede quedar un pico
    if (sim.rafts[0].ropes) { sim.cargo = []; moorRaft(sim, 0); sim.startTask('harvest'); doTask(sim); }
    else expect(e.some((q) => q.type === 'taskDone')).toBe(true);
    expect(sim.rafts[0].stage).toBe('empty');
    expect(sim.moored?.kind).toBe('raft');
    expect(sim.tasksFor(sim.rafts[0])).toEqual(['sow']);
  });
  it('la zona buena encoge con cada cuerda seguida', () => {
    const sim = new Sim(1), widths: number[] = [];
    sim.bigHold = true;
    moorRaft(sim, 0);
    sim.startTask('harvest');
    for (let i = 0; i < 4; i++) {
      run(sim, 0.4);
      while (sim.task?.kind === 'harvest' && !sim.task.lift) sim.step(1 / 60, HOLD);
      const t = sim.task!;
      if (t.kind !== 'harvest') throw new Error();
      widths.push(t.lift!.hi - t.lift!.lo);
      run(sim, 0.8, HOLD);
    }
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeLessThan(widths[i - 1]);
  });
  it('fallar pierde parte de la cuerda', () => {
    const sim = new Sim(1);
    moorRaft(sim, 0);
    sim.startTask('harvest');
    const rope = doTask(sim, 0.5).find((e) => e.type === 'rope');
    expect(rope).toMatchObject({ perfect: false });
    expect(rope?.type === 'rope' && rope.lost).toBeGreaterThan(100);
  });
  it('por debajo de la talla de la conservera no se cosecha', () => {
    const sim = new Sim(1);
    sim.rafts[0].size = Y.canneryFrom - 0.5;
    moorRaft(sim, 0);
    expect(sim.startTask('harvest')).toBe(false);
  });
});

describe('puerto', () => {
  const docked = (sizes: number[]) => {
    const sim = new Sim(1);
    sim.cargo = sizes.map((size) => ({ zone: 0, size, kg: 1000 }));
    moorAt(sim, PORTS[1]);
    return sim;
  };
  it('la depuradora exige talla; la conservera acepta más pequeño y paga menos', () => {
    expect(basePrice(6, 'depurator')).toBe(0);
    expect(basePrice(6, 'cannery')).toBeGreaterThan(0);
    expect(basePrice(8, 'depurator')).toBeGreaterThan(basePrice(8, 'cannery'));
    expect(ropeKg(8)).toBeGreaterThan(ropeKg(5));
    const sim = docked([6, 9]);
    const q = sim.quote(1, 'depurator');
    expect(q.kg).toBe(1000);
    sim.sellTo('depurator');
    expect(sim.money).toBeCloseTo(C.start.money + q.money);
    expect(sim.cargo.map((l) => l.size)).toEqual([6]);
    sim.sellTo('cannery');
    expect(sim.cargo).toEqual([]);
  });
  it('los precios cambian cada mes, dentro de su margen', () => {
    const sim = new Sim(5), before = JSON.stringify(sim.ports.map((p) => p.factor));
    run(sim, MONTH + 0.1);
    expect(JSON.stringify(sim.ports.map((p) => p.factor))).not.toBe(before);
    for (const p of sim.ports) for (const f of Object.values(p.factor)) {
      expect(f).toBeGreaterThanOrEqual(C.market.factorMin);
      expect(f).toBeLessThanOrEqual(C.market.factorMax);
    }
  });
  it('mejoras: cobran, hacen efecto y no se repiten', () => {
    const sim = docked([]);
    expect(sim.buy('motor')).toBe(false);
    sim.money = 50000;
    expect(sim.buy('motor') && sim.buy('hold') && sim.buy('raft')).toBe(true);
    expect(sim.buy('motor') || sim.buy('hold')).toBe(false);
    expect(sim.hold).toBe(C.upgrades.hold.hold);
    expect(sim.rafts).toHaveLength(4);
    sim.buy('raft'); sim.buy('raft');
    expect(sim.buy('raft')).toBe(false);
    expect(sim.rafts).toHaveLength(6);
  });
  it('la cría fiada se descuenta de la siguiente venta', () => {
    const sim = docked([9]);
    sim.money = 0;
    sim.debt = 300;
    const { money } = sim.quote(1, 'depurator');
    sim.sellTo('depurator');
    expect(sim.debt).toBe(0);
    expect(sim.money).toBeCloseTo(money - 300);
  });
  it('en puerto no corre el reloj, y se puede saltar al mes siguiente', () => {
    const sim = docked([]), t = sim.time;
    run(sim, 30);
    expect(sim.time).toBe(t);
    sim.skipMonth();
    expect(sim.time).toBeCloseTo(MONTH);
    expect(sim.month).toBe(1);
  });
});

describe('encargos', () => {
  it('salen tras la primera venta, sólo de tareas aprendidas y siempre con amarre', () => {
    const sim = new Sim(1);
    run(sim, 20);
    expect(sim.jobs).toHaveLength(0);
    sim.learned.add('sow');
    sim.cargo = [{ zone: 0, size: 9, kg: 100 }];
    moorAt(sim, PORTS[0]);
    sim.sellTo('depurator');
    expect(sim.jobs).toHaveLength(C.jobs.open);
    for (const j of sim.jobs) {
      expect(j.task).toBe('sow');
      expect(RAFTS[j.spot].berth).not.toBeNull();
      expect(sim.rafts.some((r) => r.spot === j.spot)).toBe(false);
    }
    const before = sim.money, job = sim.jobs[0];
    moorAt(sim, RAFTS[job.spot].berth!);
    expect(sim.startTask('sow')).toBe(true);
    doTask(sim);
    expect(sim.money - before).toBeCloseTo(job.pay, -1);
    expect(sim.stats.jobs).toBe(1);
    run(sim, C.jobs.respawnSeconds + 1);
    expect(sim.jobs).toHaveLength(C.jobs.open);
  });
});

describe('objetivo', () => {
  it('siempre hay uno, y empieza por cosechar, vender y sembrar', () => {
    const sim = new Sim(1);
    expect(objective(sim).text).toMatch(/^Cosecha/);
    sim.learned.add('harvest');
    expect(objective(sim).text).toMatch(/puerto/);
    sim.stats.sales = 1;
    expect(objective(sim).text).toMatch(/^Siembra/);
    sim.learned.add('sow');
    sim.rafts[2].age = 2;
    expect(objective(sim).text).toMatch(/^Desdobla/);
  });
});

describe('fin de partida', () => {
  it('avisa una vez; lo del agua cuenta en parte y lo de a bordo, nada', () => {
    const sim = new Sim(1);
    sim.cargo = [{ zone: 0, size: 9, kg: 500 }];
    const before = run(sim, DURATION - C.time.finalWarning - 0.5);
    expect(before.some((e) => e.type === 'finalWarning')).toBe(false);
    const after = run(sim, C.time.finalWarning + 5);
    expect(after.filter((e) => e.type === 'finalWarning')).toHaveLength(1);
    expect(after).toContainEqual({ type: 'over' });
    expect(sim.time).toBeCloseTo(DURATION);
    expect(sim.finalResult).toBeCloseTo(sim.money + sim.rafts.reduce((s, r) => s + sim.waterValue(r), 0));
  });
  it('en el agua vale más cuanto más crecido, y siempre menos que cosechado', () => {
    const sim = new Sim(1), r = sim.rafts[0], v = (size: number) => sim.waterValue({ ...r, size });
    expect(v(4)).toBeGreaterThan(v(2));
    expect(v(8)).toBeGreaterThan(v(4));
    for (const s of [5, 6, 7, 8, 10]) expect(v(s)).toBeLessThan(sim.raftValue(r, s));
    // sembrar con dos meses por delante aún compensa
    expect(v(2)).toBeGreaterThan(C.raft.seedCost);
  });
  it('acabada la partida, nada se mueve', () => {
    const sim = new Sim(1);
    run(sim, DURATION + 1);
    const x = sim.boat.x;
    run(sim, 2, { ...IDLE, throttle: 1 });
    expect(sim.boat.x).toBe(x);
  });
  it('rangos ordenados y misma semilla, misma partida', () => {
    expect(rankFor(-500)).toBe(C.ranks[0].name);
    expect(rankFor(1e9)).toBe(C.ranks[C.ranks.length - 1].name);
    const go = (s: number) => { const sim = new Sim(s); park(sim, { x: 0, z: 1.5 }); run(sim, 100, { throttle: 1, turn: 0.2, action: false }); return JSON.stringify([sim.boat, sim.rafts, sim.ports]); };
    expect(go(9)).toBe(go(9));
    expect(go(9)).not.toBe(go(10));
  });
});
