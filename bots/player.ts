import { CONFIG as C } from '../src/config';
import { exposure } from '../src/sim/events';
import { RAFTS } from '../src/sim/places';
import { makeRng } from '../src/sim/rng';
import { Sim, basePrice, ropeKg, type Contract, type Input, type Raft, type TaskKind } from '../src/sim/sim';
import { portTarget, raftTarget, steer, waterDistance, type Target } from './autopilot';

/**
 * Estrategias. Todas navegan, siembran, desdoblan, compran y aceptan jornales igual;
 * sólo cambia cuándo cosechan, a quién venden y si hacen caso a los avisos.
 */
export const STRATEGIES = {
  cinco: { name: 'Siempre a los 5', harvestAt: 5, contracts: false, reacts: false },
  ocho: { name: 'Siempre a los 8', harvestAt: 8, contracts: false, reacts: false },
  contratos: { name: 'Solo contratos', harvestAt: 9.7, contracts: true, reacts: false },
  avisos: { name: 'A los 8 con avisos', harvestAt: 8, contracts: false, reacts: true },
  mixto: { name: 'Mixto', harvestAt: 8, contracts: true, reacts: true },
} as const;
export type Strategy = keyof typeof STRATEGIES;

interface Goal { port?: number; target: Target; value: number; seconds: number; is: (sim: Sim) => boolean }
const SECONDS: Record<TaskKind, number> = { sow: 7, split: 8, harvest: 10, sample: 3.5, reinforce: 4.5, collect: 4.5 };
/** Criterio de los bots: prima por kilo que les convence, lo que temen perder por batea en un cierre, riesgo con el que cosechan antes de tiempo y desde qué talla. */
export const TUNE = { bonus: 0.8, shut: 700, risk: 0.6, early: 7 };
const MONTH = C.time.secondsPerMonth;

export class Player {
  private goal: Goal | null = null;
  private rng = makeRng(12345);
  private aim = 0;
  private key = '';
  private held: Input | null = null;
  private tick = 0;
  private s: (typeof STRATEGIES)[Strategy];

  /** `sloppy`: error de pulso, en segundos (0 = perfecto). */
  constructor(strategy: Strategy = 'mixto', private sloppy = 0.05, /** Lo que no usa, para medir cuánto vale: 'crew', 'sample', 'crane'. */ private without: string[] = []) { this.s = STRATEGIES[strategy]; }

  get idle() { return !this.goal; }
  /** Vuelve a pensar: lo llama el corredor de vez en cuando y al cambiar algo. */
  rethink() { this.goal = null; }

  input(sim: Sim): Input {
    const out: Input = { throttle: 0, turn: 0, action: false };
    if (sim.task) {
      this.goal = null;
      if (this.enough(sim)) return { ...out, throttle: 1 };
      return { ...out, action: this.press(sim) };
    }
    if (sim.moored) this.menu(sim);
    if (sim.task) return out;
    this.goal ??= this.choose(sim);
    if (!this.goal) return out;
    if (this.goal.is(sim) && this.s.reacts && this.goal.port !== undefined) this.throwRisky(sim, this.goal.port);
    if (this.goal.is(sim)) return { ...out, action: this.pulse(sim) };
    // corregir el rumbo 20 veces por segundo basta
    if (this.tick++ % 3 === 0 || !this.held) this.held = steer(sim, this.goal.target);
    return this.held;
  }

  /** Cosecha temprana para un contrato: con lo que falta basta, el resto sigue engordando. */
  private enough(sim: Sim): boolean {
    const t = sim.task!, c = this.s.contracts ? sim.contract : null;
    if (t.kind !== 'harvest' || !t.raft || t.lift || !c || t.raft.size >= C.cycle.depuratorFrom || sim.timeLeft < 2 * MONTH) return false;
    return sim.contractKg() >= c.kg - c.delivered;
  }

  private jitter(key: string): number {
    if (key !== this.key) {
      this.key = key;
      this.aim = (this.rng() + this.rng() - 1) * 2 * this.sloppy;
    }
    return this.aim;
  }

  /**
   * Pulsar y soltar, unas diez veces por segundo. Mirar sólo el reloj no basta: con fotogramas de 0,1 s
   * justos caía siempre en la misma mitad y el piloto se quedaba con la tecla pisada para siempre.
   */
  private pulse(sim: Sim): boolean {
    if (sim.time === this.beat.time) return this.beat.on;
    let on = Math.floor(sim.time * 20) % 2 === 0;
    if (sim.time - this.beat.time > 0.15) this.beat.since = sim.time;
    else if (on !== this.beat.on) this.beat.since = sim.time;
    else if (sim.time - this.beat.since > 0.09) { on = !on; this.beat.since = sim.time; }
    this.beat.time = sim.time;
    return (this.beat.on = on);
  }
  private beat = { time: -1, since: 0, on: false };

  private press(sim: Sim): boolean {
    const t = sim.task!;
    if (t.kind === 'sample') return false;
    if (t.kind !== 'split' && t.kind !== 'harvest') {
      const i = t.hits.indexOf(null), at = t.beats[i] + this.jitter(`s${t.beats[1]}${i}`);
      return t.t >= at && t.t < at + 0.1;
    }
    if (t.kind === 'split') {
      if (t.cuts.length > 1) return false;
      const at = (t.cuts.length + 1) / 3 + this.jitter(`c${t.rope}${t.cuts.length}`) / C.split.sweep;
      return t.at >= at && t.at < at + 0.06;
    }
    if (!t.lift) return this.pulse(sim);
    return t.lift.t < (t.lift.lo + t.lift.hi) / 2 + this.jitter(`h${t.lift.mid}`) / C.lift.riseSeconds;
  }

  // --- decisiones en puerto y batea

  private menu(sim: Sim) {
    const at = sim.moored!;
    if (at.kind === 'port') this.port(sim, at.index);
    else if (at.kind === 'job') {
      const j = sim.jobs.find((q) => q.id === at.id);
      if (j) sim.startTask(j.task);
    } else {
      const list = sim.tasksFor(sim.rafts[at.index]).map((k) => ({ k, v: this.worth(sim, sim.rafts[at.index], k) })).sort((a, b) => b.v - a.v);
      if (list[0]?.v > 0) sim.startTask(list[0].k);
    }
    if (!sim.task) sim.castOff();
    this.goal = null;
  }

  private port(sim: Sim, port: number) {
    if (this.s.contracts) {
      if (sim.offer && !sim.contract && this.likes(sim, sim.offer)) sim.sign();
      sim.deliver();
    }
    // lo que sirva para el contrato y sea de otro puerto, se guarda
    if (!(this.s.contracts && sim.contract && sim.contractKg() > 500 && sim.contract.port !== port)) {
      const a = sim.quote(port, 'depurator').money, b = sim.quote(port, 'cannery').money;
      for (const q of a >= b ? (['depurator', 'cannery'] as const) : (['cannery', 'depurator'] as const)) sim.sellTo(q);
    }
    const left = sim.timeLeft / MONTH;
    for (const [u, min] of [['raft', 8.5], ['hold', 6], ['motor', 6], ['crane', 6]] as const) {
      const cost = sim.upgradeCost(u);
      if (cost !== null && !this.without.includes(u) && left > min && (u !== 'crane' || sim.rafts.length > 4 || left < 8.5) && sim.money >= cost + C.raft.seedCost) sim.buy(u);
    }
    if (!this.without.includes('crew') && left > 4 && !sim.crew && sim.money > C.upgrades.crew.cost + C.raft.seedCost) sim.hire('harvest');
  }

  /** Tira un lote si vender el resto vale más que jugárselo todo. */
  private throwRisky(sim: Sim, port: number) {
    const value = (skip: number) => {
      const l = sim.cargo.filter((_, i) => i !== skip);
      const money = l.reduce((q, x) => q + x.kg * Math.max(sim.price(port, 'depurator', x.size), sim.price(port, 'cannery', x.size)), 0);
      return money * (1 - sim.rejectRisk(l));
    };
    for (let i = sim.cargo.length - 1; i >= 0; i--) if (sim.cargo.length > 1 && value(i) > value(-1)) sim.dump(i);
  }

  /** ¿Compensa el contrato? Sólo si la prima es buena y habrá mejillón pequeño a tiempo. */
  private likes(sim: Sim, c: Contract): boolean {
    const months = (c.until - sim.time) / MONTH;
    const kg = sim.rafts.reduce((q, r) => {
      if (r.stage === 'empty') return q;
      const size = Math.min(C.contract.sizeTo - 0.2, r.size + months - 0.7);
      return size >= C.contract.sizeFrom && r.size < C.contract.sizeTo - 0.3 ? q + r.ropes * r.stock * ropeKg(size) : q;
    }, 0);
    if (kg < c.kg * 1.05) return false;
    return !this.s.reacts || c.bonus / c.kg >= TUNE.bonus;
  }

  private worth(sim: Sim, r: Raft, k: TaskKind): number {
    const left = sim.timeLeft / MONTH, zone = RAFTS[r.spot].zone;
    if (k === 'sow') return 9000 * C.market.finalWaterFactor * Math.min(1, left / C.cycle.bestFrom) - C.raft.seedCost;
    if (k === 'collect') return C.raft.seedCost * C.collect.sowings * 0.9;
    if (k === 'split') return 4000 * r.stock;
    if (k === 'sample') {
      // seguro contra el cierre: vale según lo probable que sea y lo que tengas en el agua
      const v = this.s.reacts && !this.without.includes('sample') ? sim.tideChance * sim.rafts.reduce((q, w) => q + exposure(RAFTS[w.spot].zone) * Math.min(1, w.size / C.cycle.bestFrom) * TUNE.shut, 0) : 0;
      return v > C.sample.cost * 2 ? v : 0;
    }
    if (k === 'reinforce') {
      if (!this.s.reacts || !sim.storm) return 0;
      // el temporal no espera: pesa cuatro veces más que algo que puede hacerse luego
      return sim.stormLoss(r) * C.raft.ropeKg * r.stock * Math.min(1, (r.size + 2) / C.cycle.bestFrom) * 0.9 * 4 - C.storm.reinforceCost;
    }
    const free = sim.hold - sim.cargoKg;
    if (free < 500) return 0;
    const kg = Math.min(free, r.ropes * ropeKg(r.size) * r.stock);
    const c = this.s.contracts ? sim.contract : null;
    if (c && sim.fits(r.size)) {
      const need = c.kg - c.delivered - sim.contractKg();
      // si aún crece y sobra plazo, espera a que dé más kilos
      const spare = (c.until - sim.time) / MONTH;
      const enough = r.ropes * ropeKg(r.size) * r.stock >= need || spare < 1.3 || r.size > C.contract.sizeTo - 0.8;
      // el contrato no compensa si la carga puede acabar tumbando la bodega
      const safe = this.s.reacts && sim.tide?.toxic ? 1 - 0.8 * sim.zoneRisk(zone) : 1;
      if (need > 100 && enough) return safe * Math.min(need, kg) * (C.market.cannery + c.bonus / c.kg) + safe * Math.max(0, kg - need) * C.market.cannery;
    }
    let from: number = this.s.harvestAt;
    if (left < 1.5) from = Math.min(from, C.cycle.canneryFrom);
    // con aviso serio, mejor un mes antes que encerrado mes y medio
    if (this.s.reacts && sim.tide && sim.zoneRisk(zone) > TUNE.risk) from = Math.min(from, TUNE.early);
    if (r.size < from) return 0;
    const price = Math.max(basePrice(r.size, 'depurator'), basePrice(r.size, 'cannery'));
    const hurry = this.s.reacts ? 1 + sim.zoneRisk(zone) : 1;
    return kg * price * hurry;
  }

  private choose(sim: Sim): Goal | null {
    const goals: Goal[] = [];
    sim.rafts.forEach((r, index) => {
      for (const k of sim.tasksFor(r)) {
        const value = this.worth(sim, r, k), target = raftTarget(r.spot);
        if (value <= 0) continue;
        if (k === 'reinforce' && waterDistance(sim, target) / 1.1 + 4 > sim.storm!.start - sim.time) continue;
        goals.push({ target, value, seconds: SECONDS[k], is: (s) => { const q = s.reachable(); return q?.kind === 'raft' && q.index === index; } });
      }
    });
    for (const j of sim.jobs) {
      const target = raftTarget(j.spot);
      if (waterDistance(sim, target) / 1.15 + 1 > j.expires - sim.time) continue;
      goals.push({ target, value: j.pay * 0.9, seconds: SECONDS[j.task], is: (s) => { const q = s.reachable(); return q?.kind === 'job' && q.id === j.id; } });
    }
    sim.ports.forEach((_, index) => {
      let value = 0;
      const c = this.s.contracts ? sim.contract : null, mine = c ? sim.contractKg() : 0;
      if (c && mine > 0 && c.port === index) value = mine * (C.market.cannery + c.bonus / c.kg);
      else if (!(c && mine > 500)) value = Math.max(sim.quote(index, 'depurator').money, sim.quote(index, 'cannery').money);
      if (this.s.contracts && sim.offer && !sim.contract && this.likes(sim, sim.offer)) value += sim.offer.bonus * 0.5;
      if (value > 0) goals.push({ port: index, target: portTarget(index), value, seconds: 1, is: (s) => { const q = s.reachable(); return q?.kind === 'port' && q.index === index; } });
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
  result: number; harvests: number; sales: number; tons: number;
  /** Media, desviación y diferencia entre la cosecha más joven y la más vieja, en meses. */
  age: number; ageSd: number; ageRange: number;
  canneryShare: number; jobShare: number;
  contracts: number; jobs: number; jobsOffered: number; rejected: number; analysed: number; samples: number; dumpedTons: number; ropesLost: number; rafts: number;
  /** Rachas más largas, s: sin tarea útil; sin tarea propia; y entre dos tareas con la navegación. */
  idle: number; ownIdle: number; gap: number; meanGap: number;
}

export function play(seed: number, strategy: Strategy, sloppy = 0.05, without: string[] = [], onEnd?: (sim: Sim) => void): Report {
  const sim = new Sim(seed), bot = new Player(strategy, sloppy, without), dt = C.time.step;
  let idle = 0, ownIdle = 0, gap = 0, n = 0;
  const top = { idle: 0, ownIdle: 0, gap: 0 }, gaps: number[] = [];
  while (!sim.over) {
    const before = sim.time;
    sim.step(dt, bot.input(sim));
    if (n++ % 240 === 0) bot.rethink();
    if (sim.drainEvents().some((e) => ['tideWarning', 'tideStart', 'stormWarning', 'closed', 'sampled', 'jobOpen'].includes(e.type))) bot.rethink();
    const passed = sim.time - before, c = sim.contract;
    // tarea propia: vender, sembrar, desdoblar, muestra, refuerzo, contrato, mejora o cosecha que ya vale
    const own = !!sim.task || sim.cargo.length > 0 || (!!sim.offer && !c)
      || sim.rafts.some((r) => sim.tasksFor(r).some((k) => k !== 'harvest' || r.size >= C.cycle.depuratorFrom || (!!c && sim.fits(r.size))))
      || (sim.unlocked('upgrades') && (['motor', 'hold', 'raft', 'crane'] as const).some((u) => sim.money >= (sim.upgradeCost(u) ?? Infinity)));
    ownIdle = own ? 0 : ownIdle + passed;
    idle = own || sim.jobs.length ? 0 : idle + passed;
    top.idle = Math.max(top.idle, idle);
    top.ownIdle = Math.max(top.ownIdle, ownIdle);
    if (sim.task || sim.moored) { if (gap > 0.5) gaps.push(gap); gap = 0; } else gap += passed;
    top.gap = Math.max(top.gap, gap);
  }
  onEnd?.(sim);
  const kg = sim.log.reduce((a, l) => a + l.kg, 0) || 1, age = sim.log.reduce((a, l) => a + l.size * l.kg, 0) / kg;
  const sizes = sim.log.map((l) => l.size), st = sim.stats;
  return {
    result: sim.finalResult, harvests: st.harvests, sales: st.sales, tons: st.soldKg / 1000,
    age, ageSd: Math.sqrt(sim.log.reduce((a, l) => a + l.kg * (l.size - age) ** 2, 0) / kg), ageRange: Math.max(...sizes) - Math.min(...sizes),
    canneryShare: st.canneryKg / (st.soldKg || 1), jobShare: st.jobMoney / (st.jobMoney + st.soldMoney || 1),
    contracts: st.contracts, jobs: st.jobs, jobsOffered: st.jobsOffered, rejected: st.rejected, analysed: st.analysed, samples: st.samples, dumpedTons: st.dumpedKg / 1000, ropesLost: st.ropesLost, rafts: sim.rafts.length,
    ...top, meanGap: gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1),
  };
}
