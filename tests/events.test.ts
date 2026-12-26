import { describe, expect, it } from 'vitest';
import { CONFIG as C } from '../src/config';
import { front } from '../src/sim/events';
import { PORTS, RAFTS, ZONES } from '../src/sim/places';
import { portMenu } from '../src/ui/menus';
import { DURATION, Sim } from '../src/sim/sim';
import { MONTH, doTask, later, moorAt, moorRaft, run } from './helpers';

const seeds = Array.from({ length: 400 }, (_, i) => i + 1);
const games = seeds.map((s) => new Sim(s));
const tides = games.flatMap((g) => g.tides);
/** Una partida parada justo antes de un episodio de verdad que cierra el polígono de tu primera batea. */
function beforeTide(from = 0) {
  for (const s of seeds) {
    const sim = new Sim(s), zone = RAFTS[sim.rafts[0].spot].zone, t = sim.tides.find((q) => q.closes[zone] && q.warnAt >= from * MONTH);
    if (!t) continue;
    sim.time = t.warnAt - 0.01;
    sim.month = Math.floor(sim.time / MONTH);
    return { sim, zone, t, c: t.closes[zone]! };
  }
  throw new Error('sin partidas');
}

describe('calendario', () => {
  it('nunca dos novedades el mismo mes', () => {
    const months = Object.values(C.unlock);
    expect(new Set(months).size).toBe(months.length);
    for (const g of games) {
      expect(g.tides[0].warnAt).toBeGreaterThanOrEqual(C.unlock.tide * MONTH);
      expect(g.storms[0].warnAt / MONTH).toBeGreaterThanOrEqual(C.unlock.storm);
      expect(g.storms[0].warnAt / MONTH).toBeLessThan(C.unlock.storm + 1);
    }
  });
  it('2 o 3 episodios de verdad por partida, con tiempos dentro de lo acordado', () => {
    for (const g of games) {
      const real = g.tides.filter((t) => t.real).length;
      expect(real).toBeGreaterThanOrEqual(2);
      expect(real).toBeLessThanOrEqual(3);
    }
    for (const t of tides) {
      expect(t.start - t.warnAt).toBeGreaterThanOrEqual(20);
      expect(t.start - t.warnAt).toBeLessThanOrEqual(30);
      for (const [i, c] of t.closes.entries()) if (c) {
        expect(c.to - c.from).toBeGreaterThanOrEqual(45);
        expect(c.to - c.from).toBeLessThanOrEqual(75);
        // reabre más tarde de lo que se retira el agua roja
        expect(front(t, c.to)).toBeLessThan(ZONES[i].x - 0.5);
      }
    }
  });
  it('la intensidad varía y la boca cierra más que el fondo', () => {
    const real = tides.filter((t) => t.real), rate = (n: string) => real.filter((t) => t.closes[ZONES.findIndex((z) => z.name === n)]).length / real.length;
    expect(rate('Cangas F')).toBeGreaterThan(0.95);
    expect(rate('Redondela E')).toBeGreaterThan(0.05);
    expect(rate('Redondela E')).toBeLessThan(0.4);
  });
  it('el porcentaje del aviso es ambiguo pero honrado', () => {
    for (const [a, b] of [[0.3, 0.5], [0.65, 0.85]]) {
      const l = tides.filter((t) => t.chance >= a && t.chance < b), hits = l.filter((t) => t.real).length / l.length;
      expect(Math.abs(hits - (a + b) / 2)).toBeLessThan(0.15);
    }
    expect(Math.max(...tides.map((t) => t.chance))).toBeLessThan(1);
  });
});

describe('marea roja', () => {
  it('avisa, cierra, no deja cosechar y reabre', () => {
    const { sim, zone, c } = beforeTide();
    sim.rafts[0].size = 8;
    const before = run(sim, 1);
    expect(before.some((e) => e.type === 'tideWarning')).toBe(true);
    expect(sim.zoneRisk(zone)).toBeGreaterThan(0);
    expect(sim.zoneRisk(zone)).toBeLessThan(1);
    expect(sim.tasksFor(sim.rafts[0])).toContain('harvest');
    const e = run(sim, c.from - sim.time + 0.1);
    expect(e).toContainEqual({ type: 'closed', zone });
    expect(sim.tasksFor(sim.rafts[0])).not.toContain('harvest');
    const later = run(sim, c.to - sim.time + 0.1);
    expect(later).toContainEqual({ type: 'reopened', zone });
    expect(sim.tasksFor(sim.rafts[0])).toContain('harvest');
  });
  it('la muestra cuesta y mueve la probabilidad', () => {
    const { sim } = beforeTide(C.unlock.sample);
    run(sim, 1);
    const money = (sim.money = 5000), p = sim.tideChance;
    moorRaft(sim, 0);
    expect(sim.startTask('sample')).toBe(true);
    const e = run(sim, C.sample.seconds + 0.2), got = e.find((q) => q.type === 'sampled');
    expect(sim.money).toBe(money - C.sample.cost);
    if (got?.type !== 'sampled') throw new Error('sin resultado');
    expect(got.bad ? got.chance > p : got.chance < p).toBe(true);
    expect(sim.tasksFor(sim.rafts[0])).not.toContain('sample');
  });
});

describe('avisos solapados', () => {
  it('un aviso nuevo manda aunque queden polígonos cerrados del anterior', () => {
    const sim = games.find((g) => g.tides.some((t, i) => i > 0 && g.tides[i - 1].end > t.warnAt))!;
    const i = sim.tides.findIndex((t, k) => k > 0 && sim.tides[k - 1].end > t.warnAt);
    const s = new Sim(sim.seed);
    s.time = s.tides[i].warnAt + 0.5;
    expect(s.tide).toBe(s.tides[i]);
  });
});

describe('análisis en puerto', () => {
  const sell = (bad: number, good: number, tries = 120) => {
    const { t, zone, c } = beforeTide(C.unlock.analysis), safe = t.closes.findIndex((q) => !q);
    let rejected = 0;
    for (let i = 0; i < tries; i++) {
      const sim = new Sim(1000 + i);
      sim.tides.splice(0, sim.tides.length, t);
      sim.time = c.from + 1;
      sim.month = Math.floor(sim.time / MONTH);
      sim.cargo = [];
      if (bad) sim.cargo.push({ zone, size: 9, kg: bad, time: c.from - 5 });
      if (good) sim.cargo.push({ zone: safe < 0 ? zone : safe, size: 9, kg: good, time: 0 });
      moorAt(sim, PORTS[0]);
      const ok = sim.sellTo('depurator');
      if (!ok) { rejected++; expect(sim.cargo).toEqual([]); expect(sim.money).toBe(C.start.money); }
    }
    return rejected / tries;
  };
  it('el rechazo depende de la parte contaminada, y se lleva la bodega entera', () => {
    const all = sell(1000, 0), half = sell(1000, 1000), little = sell(200, 1800), none = sell(0, 1000);
    expect(none).toBe(0);
    expect(all).toBeGreaterThan(0.85);
    expect(half).toBeGreaterThan(little);
    expect(half).toBeLessThan(all);
  });
  it('el riesgo se ve venir y se puede tirar un lote', () => {
    const { sim, zone, t, c } = beforeTide(C.unlock.analysis);
    sim.cargo = [{ zone, size: 9, kg: 1000, time: c.from - 5 }, { zone, size: 9, kg: 1000, time: 0 }];
    sim.time = Math.max(t.start, c.from) + 0.5;
    expect(sim.riskLevel(sim.lotRisk(sim.cargo[0]))).toBe('high');
    expect(sim.riskLevel(sim.lotRisk(sim.cargo[1]))).toBe('low');
    expect(sim.rejectRisk()).toBeGreaterThan(0.5);
    sim.dump(0);
    expect(sim.cargo).toHaveLength(1);
    expect(sim.rejectRisk()).toBe(0);
  });
});

describe('temporal', () => {
  const storm = (reinforce: boolean) => {
    const sim = new Sim(1);
    sim.time = sim.storms[0].warnAt - 0.01;
    sim.month = Math.floor(sim.time / MONTH);
    expect(run(sim, 0.1).some((e) => e.type === 'stormWarning')).toBe(true);
    if (reinforce) { moorRaft(sim, 0); expect(sim.startTask('reinforce')).toBe(true); doTask(sim); }
    const e = run(sim, sim.storms[0].end - sim.time + 0.1);
    expect(e.some((q) => q.type === 'storm')).toBe(true);
    return sim.rafts[0].ropes;
  };
  it('dormir en puerto no se salta un aviso', () => {
    const sim = new Sim(1);
    later(sim, C.unlock.storm);
    moorAt(sim, PORTS[0]);
    sim.skipMonth();
    expect(sim.time).toBeLessThan((C.unlock.storm + 1) * MONTH - 1);
    expect(sim.stormComing).toBe(true);
  });
  it('suelta cuerdas si no refuerzas; si refuerzas, no', () => {
    expect(storm(false)).toBeLessThan(C.raft.ropes);
    expect(storm(true)).toBe(C.raft.ropes);
  });
});

describe('depuradora servida', () => {
  it('desde su mes, vender seguido en un puerto baja el precio allí, y se recupera', () => {
    const sell = (month: number) => {
      const sim = new Sim(1);
      later(sim, month);
      sim.cargo = [{ zone: 0, size: 9, kg: 4000, time: 0 }];
      moorAt(sim, PORTS[0]);
      const other = sim.appetite(1);
      sim.sellTo('depurator');
      expect(sim.appetite(1)).toBe(other);
      return sim;
    };
    expect(sell(C.unlock.glut - 1).appetite(0)).toBe(1);
    const sim = sell(C.unlock.glut), low = sim.appetite(0);
    expect(low).toBeCloseTo(1 - 4 * C.market.glutPerTon);
    sim.castOff();
    run(sim, 2 * MONTH);
    expect(sim.appetite(0)).toBeGreaterThan(0.94);
  });
});

describe('contratos', () => {
  const signed = () => {
    const sim = new Sim(1);
    later(sim, 5);
    sim.offer = { port: 0, kg: 2000, delivered: 0, bonus: 1500, until: 7 * MONTH };
    moorAt(sim, PORTS[0]);
    expect(sim.sign()).toBe(true);
    return sim;
  };
  it('uno como máximo; se entrega por partes y la prima llega al completarlo', () => {
    const sim = signed();
    sim.offer = { ...sim.contract! };
    expect(sim.sign()).toBe(false);
    sim.cargo = [{ zone: 0, size: 6, kg: 1500, time: 0 }, { zone: 0, size: 9, kg: 800, time: 0 }];
    const money = sim.money;
    expect(sim.deliver()).toBe(true);
    expect(sim.money - money).toBeCloseTo(1500 * sim.price(0, 'cannery', 6));
    expect(sim.cargo.map((l) => l.size)).toEqual([9]); // el grande no le sirve
    sim.cargo.push({ zone: 0, size: 6, kg: 900, time: 0 });
    sim.deliver();
    expect(sim.contract).toBeNull();
    expect(sim.stats.contracts).toBe(1);
    expect(sim.cargo.find((l) => l.size === 6)?.kg).toBeCloseTo(400);
  });
  it('fuera de plazo se pierde la prima', () => {
    const sim = signed();
    sim.castOff();
    expect(run(sim, 2 * MONTH + 1).some((e) => e.type === 'contractLate')).toBe(true);
    expect(sim.contract).toBeNull();
  });
});

describe('vecinas y ayudas', () => {
  it('entre 8 y 12 encargos por partida, de uno en uno', () => {
    for (const s of [1, 2, 3]) {
      const sim = new Sim(s);
      let most = 0;
      while (!sim.over) { run(sim, 5); most = Math.max(most, sim.jobs.length); }
      expect(most).toBe(1);
      expect(sim.stats.jobsOffered).toBeGreaterThanOrEqual(8);
      expect(sim.stats.jobsOffered).toBeLessThanOrEqual(12);
    }
  });
  it('el marinero perdona más fallos en su tarea', () => {
    const stock = (crew: boolean) => {
      const sim = new Sim(1);
      later(sim, C.unlock.crew);
      sim.money = 9000;
      sim.tides.length = sim.storms.length = 0;
      if (crew) { moorAt(sim, PORTS[0]); expect(sim.hire('sow')).toBe(true); }
      moorRaft(sim, 1);
      sim.startTask('sow');
      doTask(sim, 0.14);
      return sim.rafts[1].stock;
    };
    expect(stock(true)).toBeGreaterThan(stock(false));
  });
  it('la grúa iza dos cuerdas de cada tirón', () => {
    const sim = new Sim(1);
    sim.crane = true;
    moorRaft(sim, 0);
    sim.startTask('harvest');
    run(sim, 0.4);
    while (sim.rafts[0].ropes === C.raft.ropes) {
      const t = sim.task;
      sim.step(1 / 60, { throttle: 0, turn: 0, action: t?.kind === 'harvest' && t.lift ? t.lift.t < t.lift.lo + 0.02 : Math.floor(sim.time * 20) % 2 === 0 });
    }
    expect(sim.rafts[0].ropes).toBe(C.raft.ropes - 2);
  });
  it('entresaca: dejar una cosecha temprana a medias hace engordar el resto', () => {
    const left = (size: number) => {
      const sim = new Sim(1);
      sim.rafts[0].size = size;
      sim.rafts[0].stock = 1;
      moorRaft(sim, 0);
      sim.startTask('harvest');
      sim.step(1 / 60, { throttle: 0, turn: 0, action: false });
      while (sim.rafts[0].ropes > 5) {
        const t = sim.task;
        sim.step(1 / 60, { throttle: 0, turn: 0, action: t?.kind === 'harvest' && t.lift ? t.lift.t < t.lift.lo + 0.02 : Math.floor(sim.time * 20) % 2 === 0 });
      }
      sim.castOff();
      return sim.rafts[0].stock;
    };
    // tres tirones clavados suben cuatro cuerdas: el tercero va en racha
    expect(left(5.5)).toBeCloseTo(1 + 4 * C.raft.thinGain);
    expect(left(8.5)).toBe(1);
  });
  it('la partida dura lo mismo pase lo que pase', () => {
    const sim = new Sim(4);
    run(sim, DURATION + 1);
    expect(sim.over).toBe(true);
  });
});

describe('primeros meses', () => {
  it('la cría del colector abarata la siembra; dos tandas por batea, separadas', () => {
    const sim = new Sim(1);
    for (const i of [1, 2]) {
      moorRaft(sim, i);
      expect(sim.startTask('collect')).toBe(true);
      doTask(sim);
      expect(sim.tasksFor(sim.rafts[i])).not.toContain('collect');
    }
    expect(sim.seedPrice).toBeLessThan(C.raft.seedCost * 0.1);
    later(sim, 1);
    const money = sim.money;
    moorRaft(sim, 1);
    sim.startTask('sow');
    expect(money - sim.money).toBeLessThan(C.raft.seedCost * 0.1);
    expect(sim.seedPrice).toBeGreaterThan(C.raft.seedCost * 0.9);
    doTask(sim);
    later(sim, 2);
    expect(sim.tasksFor(sim.rafts[1])).toContain('collect');
    later(sim, C.unlock.upgrades);
    expect(sim.tasksFor(sim.rafts[1])).not.toContain('collect');
  });
});

describe('menú de puerto', () => {
  const menu = (toxic: boolean) => {
    const { sim, zone, c } = beforeTide(C.unlock.analysis);
    sim.time = c.from + 1;
    sim.cargo = [{ zone, size: 9, kg: 2000, time: toxic ? c.from - 5 : 0 }];
    moorAt(sim, PORTS[0]);
    return portMenu(sim, 0, 'main', () => {});
  };
  it('con riesgo, la opción marcada no es vender y se dice lo que se pierde', () => {
    const m = menu(true);
    expect(m.options[m.start!].label).toBe('Zarpar');
    expect(m.alert).toMatch(/riesgo alto.*2,0\st, unos .*€/);
    const ok = menu(false);
    expect(ok.start).toBeUndefined();
    expect(ok.alert).toBeUndefined();
  });
});

describe('ayudas que compensan', () => {
  it('con muestra tomada, tus polígonos reabren antes, pero nunca con agua roja', () => {
    let shorter = 0;
    for (let seed = 1; seed < 60; seed++) {
      const sim = new Sim(seed), t = sim.tides.find((q) => q.real && q.warnAt > C.unlock.sample * MONTH);
      if (!t) continue;
      const old = structuredClone(t.closes);
      later(sim, Math.floor(t.warnAt / MONTH));
      sim.time = t.warnAt - 0.01;
      run(sim, 0.1);
      moorRaft(sim, 0);
      if (!sim.startTask('sample')) continue;
      run(sim, C.sample.seconds + 0.2);
      t.closes.forEach((c, z) => {
        const mine = sim.rafts.some((r) => RAFTS[r.spot].zone === z);
        if (!c) return expect(old[z]).toBeNull();
        expect(c.to).toBeGreaterThanOrEqual(c.clear);
        if (!mine) expect(c.to).toBe(old[z]!.to);
        else if (c.to < old[z]!.to) shorter++;
      });
    }
    expect(shorter).toBeGreaterThan(10);
  });
  it('el marinero acorta todas tus tareas y no las de las vecinas', () => {
    const sim = new Sim(3);
    later(sim, 8);
    const beats = () => { moorRaft(sim, 1); sim.startTask('sow'); const n = sim.task?.kind === 'sow' ? sim.task.beats.length : 0; sim.castOff(); return n; };
    const alone = beats();
    sim.crew = 'harvest';
    expect(beats()).toBe(alone - C.upgrades.crew.sow);
    moorRaft(sim, 0);
    sim.startTask('harvest');
    if (sim.task?.kind !== 'harvest') throw new Error('sin cosecha');
    expect(sim.pull(sim.task)).toBe(2);
    expect(sim.pull({ ...sim.task, raft: null })).toBe(1);
    expect(sim.pull({ ...sim.task, run: C.lift.combo })).toBe(3);
  });
  it('lo gordo se desprende con el polígono cerrado; la cría aguanta', () => {
    const sim = new Sim(3);
    sim.closed = sim.closed.map(() => true);
    sim.rafts[0].size = 8;
    sim.rafts[2].size = 3;
    sim.rafts[2].stage = 'engorde';
    run(sim, MONTH / 2);
    expect(sim.rafts[0].stock).toBeCloseTo(Math.exp(-C.cycle.shutLossPerMonth / 2), 2);
    expect(sim.rafts[2].stock).toBe(1);
  });
});
