import { CONFIG as C } from '../src/config';
import { makeRng } from '../src/sim/rng';
import { Sim, basePrice, type Buyer, type Input, type TaskKind } from '../src/sim/sim';
import { portTarget, raftTarget, steer, waterDistance, type Target } from './autopilot';

/** Jugador automático: en cada momento va a lo que más rinde por segundo. */
type Goal = { target: Target; value: number; seconds: number; is: (sim: Sim) => boolean };

export class Player {
  private goal: Goal | null = null;
  private rng = makeRng(12345);
  private aim = 0;
  private key = '';

  /** `sloppy`: error de pulso, en segundos (0 = perfecto). */
  constructor(private sloppy = 0.05, private useJobs = true, private harvestAt: number = C.cycle.bestFrom) {}

  get idle() { return !this.goal; }

  input(sim: Sim): Input {
    const out: Input = { throttle: 0, turn: 0, action: false };
    if (sim.task) {
      this.goal = null;
      return { ...out, action: this.press(sim) };
    }
    if (sim.moored) this.menu(sim);
    if (sim.task) return out;
    this.goal ??= this.choose(sim);
    if (!this.goal) return out;
    if (this.goal.is(sim)) return { ...out, action: Math.floor(sim.time * 20) % 2 === 0 };
    return steer(sim, this.goal.target);
  }

  /** Vuelve a pensar: lo llama el corredor de vez en cuando. */
  rethink() { this.goal = null; }

  private jitter(key: string): number {
    if (key !== this.key) {
      this.key = key;
      this.aim = (this.rng() + this.rng() - 1) * 2 * this.sloppy;
    }
    return this.aim;
  }

  private press(sim: Sim): boolean {
    const t = sim.task!;
    if (t.kind === 'sow') {
      const i = t.hits.indexOf(null), at = C.sow.lead + i * C.sow.interval + this.jitter(`s${sim.time - t.t}${i}`);
      return t.t >= at && t.t < at + 0.1;
    }
    if (t.kind === 'split') {
      if (t.cuts.length > 1) return false;
      const at = (C.split.sweep * (t.cuts.length + 1)) / 3 + this.jitter(`c${t.rope}${t.cuts.length}`);
      return t.t >= at && t.t < at + 0.1;
    }
    if (!t.lift) return Math.floor(sim.time * 20) % 2 === 0;
    return t.lift.t * C.lift.riseSeconds < ((t.lift.lo + t.lift.hi) / 2) * C.lift.riseSeconds + this.jitter(`h${t.lift.lo}`);
  }

  private menu(sim: Sim) {
    const at = sim.moored!;
    if (at.kind === 'port') {
      const buyers: Buyer[] = ['depurator', 'cannery'];
      buyers.sort((a, b) => sim.quote(at.index, b).money - sim.quote(at.index, a).money);
      for (const b of buyers) sim.sellTo(b);
      const left = sim.timeLeft / C.time.secondsPerMonth;
      for (const [u, min] of [['raft', 9], ['hold', 7], ['motor', 7]] as const) {
        const cost = sim.upgradeCost(u);
        if (cost !== null && left > min && sim.money >= cost + C.raft.seedCost) sim.buy(u);
      }
    } else if (at.kind === 'job') {
      const j = sim.jobs.find((q) => q.id === at.id);
      if (j && this.useJobs) sim.startTask(j.task);
    } else {
      const k = sim.tasksFor(sim.rafts[at.index]).find((q) => this.worth(sim, at.index, q) > 0);
      if (k) sim.startTask(k);
    }
    if (!sim.task) sim.castOff();
    this.goal = null;
  }

  private worth(sim: Sim, index: number, k: TaskKind): number {
    const r = sim.rafts[index], left = sim.timeLeft / C.time.secondsPerMonth;
    if (k === 'sow') return 9000 * C.market.finalWaterFactor * Math.min(1, left / C.cycle.bestFrom) - C.raft.seedCost;
    if (k === 'split') return 4000 * r.stock;
    const free = sim.hold - sim.cargoKg;
    if (free < 500) return 0;
    const ripe = r.size >= this.harvestAt || (left < 1.5 && r.size >= C.cycle.canneryFrom);
    if (!ripe) return 0;
    const all = sim.raftValue(r);
    return all * Math.min(1, (free * basePrice(r.size, 'depurator') || free * C.market.cannery) / all);
  }

  private choose(sim: Sim): Goal | null {
    const goals: Goal[] = [];
    const seconds: Record<TaskKind, number> = { sow: 7, split: 8, harvest: 10 };
    sim.rafts.forEach((r, index) => {
      for (const k of sim.tasksFor(r)) {
        const value = this.worth(sim, index, k);
        if (value > 0) goals.push({ target: raftTarget(r.spot), value, seconds: seconds[k], is: (s) => { const q = s.reachable(); return q?.kind === 'raft' && q.index === index; } });
      }
    });
    if (this.useJobs) for (const j of sim.jobs)
      goals.push({ target: raftTarget(j.spot), value: j.pay * 0.9, seconds: seconds[j.task], is: (s) => { const q = s.reachable(); return q?.kind === 'job' && q.id === j.id; } });
    sim.ports.forEach((_, index) => {
      const value = Math.max(sim.quote(index, 'depurator').money, sim.quote(index, 'cannery').money);
      if (value > 0) goals.push({ target: portTarget(index), value, seconds: 1, is: (s) => { const q = s.reachable(); return q?.kind === 'port' && q.index === index; } });
    });
    let best: Goal | null = null, m = 0;
    for (const g of goals) {
      const eta = waterDistance(sim, g.target) / 1.1 + g.seconds;
      if (eta > sim.timeLeft) continue;
      const v = g.value / (eta + 2);
      if (v > m) { m = v; best = g; }
    }
    return best;
  }
}

export interface Report {
  result: number; sold: number; jobMoney: number; water: number;
  harvests: number; sales: number; jobs: number; tons: number; cannery: number; rafts: number;
  /** Rato más largo sin ninguna tarea útil en toda la ría. */
  worstIdle: number; totalIdle: number;
  /** Lo mismo sin contar los encargos: sólo lo tuyo. */
  worstOwnIdle: number;
  /** Rato más largo entre dos tareas, contando la navegación. */
  worstGap: number; meanGap: number;
}

export function play(seed: number, sloppy = 0.05, useJobs = true, harvestAt: number = C.cycle.bestFrom): Report {
  const sim = new Sim(seed), bot = new Player(sloppy, useJobs, harvestAt), dt = C.time.step;
  let idle = 0, ownIdle = 0, gap = 0, n = 0;
  const out = { worstIdle: 0, totalIdle: 0, worstOwnIdle: 0, worstGap: 0 }, gaps: number[] = [];
  while (!sim.over) {
    const before = sim.time;
    sim.step(dt, bot.input(sim));
    const passed = sim.time - before;
    // tarea útil: cosechar con talla de depuradora, desdoblar, sembrar o vender
    const own = !!sim.task || sim.cargo.length > 0 || sim.rafts.some((r) => sim.tasksFor(r).some((k) => k !== 'harvest' || r.size >= C.cycle.depuratorFrom));
    const any = own || sim.jobs.length > 0;
    idle = any ? 0 : idle + passed;
    ownIdle = own ? 0 : ownIdle + passed;
    if (!any) out.totalIdle += passed;
    out.worstIdle = Math.max(out.worstIdle, idle);
    out.worstOwnIdle = Math.max(out.worstOwnIdle, ownIdle);
    if (sim.task || sim.moored) { if (gap > 0.5) gaps.push(gap); gap = 0; } else gap += passed;
    out.worstGap = Math.max(out.worstGap, gap);
    if (++n % 240 === 0) bot.rethink();
  }
  const water = sim.finalResult - sim.money + sim.debt;
  return {
    ...out, result: sim.finalResult, sold: sim.stats.soldMoney, jobMoney: sim.stats.jobMoney, water,
    harvests: sim.stats.harvests, sales: sim.stats.sales, jobs: sim.stats.jobs, tons: sim.stats.soldKg / 1000, cannery: sim.stats.canneryKg / 1000, rafts: sim.rafts.length,
    meanGap: gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1),
  };
}
