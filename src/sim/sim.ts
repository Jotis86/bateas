import { CONFIG } from '../config';
import { BOUNDS, shore, shoreNormal } from './coast';
import { PORTS, RAFTS, ZONES, pushOut, raftDistance, type PortDef } from './places';
import { between, makeRng, type Rng } from './rng';

// Reglas del juego. Nada de Three.js ni DOM: la usan igual el juego, los tests y los bots.

export interface Input {
  /** -1 atrás, 1 avante. */
  throttle: number;
  /** 1 a babor (izquierda), -1 a estribor. */
  turn: number;
  /** Acción pulsada: amarrar y, dentro de una tarea, lo que toque. */
  action: boolean;
}

export type TaskKind = 'sow' | 'split' | 'harvest';
export type Buyer = 'depurator' | 'cannery';
export type Upgrade = 'motor' | 'hold' | 'raft';

export interface Raft {
  spot: number;
  /** 'cria' es sembrada sin desdoblar; 'engorde', ya desdoblada. */
  stage: 'empty' | 'cria' | 'engorde';
  /** Meses desde la siembra. */
  age: number;
  /** Talla, en meses de buen crecimiento: es lo que miran los compradores. */
  size: number;
  /** Parte del mejillón que sigue en las cuerdas, 0 a 1. */
  stock: number;
  ropes: number;
  warned: boolean;
}
export interface Job { id: number; spot: number; task: TaskKind; pay: number; expires: number }
export interface Port { def: PortDef; factor: Record<Buyer, number> }
export interface Lot { zone: number; size: number; kg: number }

export interface Lift { t: number; lo: number; hi: number }
interface TaskBase { score: number; job: Job | null; raft: Raft | null }
export interface SowTask extends TaskBase { kind: 'sow'; t: number; hits: (number | null)[] }
export interface SplitTask extends TaskBase { kind: 'split'; t: number; rope: number; cuts: number[]; scores: number[] }
export interface HarvestTask extends TaskBase { kind: 'harvest'; lift: Lift | null; streak: number; left: number; scores: number[] }
export type Task = SowTask | SplitTask | HarvestTask;

/** Dónde estás amarrado. Mientras haya amarre sin tarea, el reloj no corre. */
export type Spot = { kind: 'port'; index: number } | { kind: 'raft'; index: number } | { kind: 'job'; id: number };

export type SimEvent =
  | { type: 'moored'; spot: Spot }
  | { type: 'cast' }
  | { type: 'month'; month: number }
  | { type: 'beat'; quality: number }
  | { type: 'cut'; quality: number }
  | { type: 'rope'; kg: number; lost: number; perfect: boolean; job: boolean }
  | { type: 'holdFull' }
  | { type: 'taskDone'; task: TaskKind; score: number; job: boolean; raft: number }
  | { type: 'paid'; money: number }
  | { type: 'sold'; buyer: Buyer; kg: number; money: number }
  | { type: 'bought'; upgrade: Upgrade }
  | { type: 'credit'; amount: number }
  | { type: 'splitLate'; raft: number }
  | { type: 'overripe'; raft: number }
  | { type: 'bump' }
  | { type: 'finalWarning' }
  | { type: 'over' };

const C = CONFIG;
export const DURATION = C.time.months * C.time.secondsPerMonth;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
/** 1 si aciertas, 0 si te vas de `miss`, y lineal entre medias. */
const quality = (error: number, perfect: number, miss: number) => clamp(1 - (error - perfect) / (miss - perfect), 0, 1);

export function ropeKg(size: number): number {
  const k = C.raft.kgCurve;
  for (let i = 1; i < k.length; i++)
    if (size <= k[i][0]) {
      const [a, u] = k[i - 1], [b, v] = k[i];
      return C.raft.ropeKg * (u + ((v - u) * (size - a)) / (b - a));
    }
  return C.raft.ropeKg * k[k.length - 1][1];
}

/** €/kg antes del factor del mes; 0 si el comprador no lo quiere. */
export function basePrice(size: number, buyer: Buyer): number {
  const { depuratorFrom, bestFrom, canneryFrom } = C.cycle, m = C.market;
  if (buyer === 'cannery') return size >= canneryFrom ? m.cannery : 0;
  if (size < depuratorFrom) return 0;
  return m.depuratorMin + (m.depuratorBest - m.depuratorMin) * Math.min(1, (size - depuratorFrom) / (bestFrom - depuratorFrom));
}

export function rankFor(money: number): string {
  let name: string = C.ranks[0].name;
  for (const r of C.ranks) if (money >= r.min) name = r.name;
  return name;
}

const zoneNamed = (n: string) => ZONES.findIndex((z) => z.name === n);
/** Tus bateas, por orden: lista, vacía, a media cría y las tres que se pueden comprar. */
const OWN_ZONES = ['Cangas D', 'Redondela A', 'Cangas H', 'Cangas E', 'Cangas G', 'Redondela B'].map(zoneNamed);

/** Batea con amarre más cercana a un punto, para que las tuyas queden a mano desde Vigo. */
function handySpot(zone: number): number {
  let best = -1, m = Infinity;
  RAFTS.forEach((r, i) => {
    const d = Math.hypot(r.x - PORTS[0].x, r.z - PORTS[0].z);
    if (r.zone === zone && r.berth && d < m) { m = d; best = i; }
  });
  return best;
}
export const OWN_SPOTS = OWN_ZONES.map(handySpot);

export class Sim {
  time = 0;
  month = 0;
  over = false;
  money: number = C.start.money;
  debt = 0;
  rafts: Raft[];
  jobs: Job[] = [];
  ports: Port[];
  cargo: Lot[] = [];
  task: Task | null = null;
  moored: Spot | null = null;
  motor = false;
  bigHold = false;
  /** Tareas que ya has hecho en lo tuyo: las vecinas sólo te piden de ésas. */
  learned = new Set<TaskKind>();
  boat = { x: PORTS[0].x, z: PORTS[0].z, heading: Math.PI / 2, vx: 0, vz: 0 };
  stats = { harvests: 0, sales: 0, soldKg: 0, canneryKg: 0, soldMoney: 0, jobs: 0, jobMoney: 0, spent: 0 };
  readonly seed: number;

  private rng: Rng;
  private events: SimEvent[] = [];
  private wasAction = false;
  private cooldown = 0;
  private warned = false;
  private touching = false;
  private nextJob = 0;
  private jobId = 1;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = makeRng(seed);
    const raft = (spot: number, size: number): Raft => ({
      spot, age: size, size, stock: size ? 1 : 0, ropes: size ? C.raft.ropes : 0, warned: false,
      stage: !size ? 'empty' : size < C.cycle.splitFrom ? 'cria' : 'engorde',
    });
    this.rafts = [raft(OWN_SPOTS[0], C.start.ready), raft(OWN_SPOTS[1], 0), raft(OWN_SPOTS[2], C.start.half)];
    this.ports = PORTS.map((def) => ({ def, factor: { depurator: 1, cannery: 1 } }));
    this.rollPrices();
    // sale del muelle proa a la ría
    const [nx, nz] = shoreNormal(this.boat.x, this.boat.z);
    if (nx || nz) this.boat.heading = Math.atan2(-nz, nx);
  }

  // --- consultas

  get timeLeft() { return Math.max(0, DURATION - this.time); }
  get hold() { return this.bigHold ? C.upgrades.hold.hold : C.boat.hold; }
  get cargoKg() { return this.cargo.reduce((s, l) => s + l.kg, 0); }
  get cargoFill() { return this.cargoKg / this.hold; }
  get holdFull() { return this.hold - this.cargoKg < 1; }
  get speed() { return Math.hypot(this.boat.vx, this.boat.vz); }
  /** Con amarre y sin tarea no corre el tiempo. */
  get clockStopped() { return !!this.moored && !this.task; }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** €/kg de hoy para una talla. */
  price(port: number, buyer: Buyer, size: number) { return basePrice(size, buyer) * this.ports[port].factor[buyer]; }

  /** Lo que un comprador se llevaría de tu bodega y lo que pagaría. */
  quote(port: number, buyer: Buyer): { kg: number; money: number } {
    let kg = 0, money = 0;
    for (const l of this.cargo) {
      const p = this.price(port, buyer, l.size);
      if (p > 0) { kg += l.kg; money += l.kg * p; }
    }
    return { kg, money };
  }

  /** Tareas que admite ahora una batea tuya. */
  tasksFor(r: Raft): TaskKind[] {
    if (r.stage === 'empty') return ['sow'];
    const list: TaskKind[] = [];
    if (r.stage === 'cria' && r.age >= C.cycle.splitFrom && r.size < C.cycle.canneryFrom) list.push('split');
    if (r.size >= C.cycle.canneryFrom) list.push('harvest');
    return list;
  }

  /** Valor de lo que queda en una batea a precio medio del mejor comprador que lo quiera. */
  raftValue(r: Raft, size = r.size): number {
    const p = Math.max(basePrice(size, 'depurator'), basePrice(size, 'cannery'));
    return r.ropes * ropeKg(size) * r.stock * p;
  }

  /** Lo que se reconoce al final por el mejillón que siga en el agua. */
  waterValue(r: Raft): number {
    if (r.stage === 'empty') return 0;
    const grown = Math.min(1, r.size / C.cycle.bestFrom);
    return r.ropes * C.raft.ropeKg * r.stock * C.market.depuratorBest * C.market.finalWaterFactor * grown;
  }

  get finalResult() { return this.money - this.debt + this.rafts.reduce((s, r) => s + this.waterValue(r), 0); }

  upgradeCost(u: Upgrade): number | null {
    if (u === 'motor') return this.motor ? null : C.upgrades.motor.cost;
    if (u === 'hold') return this.bigHold ? null : C.upgrades.hold.cost;
    return C.upgrades.raft.costs[this.rafts.length - 3] ?? null;
  }
  get nextRaftZone() { return ZONES[OWN_ZONES[this.rafts.length]]?.name; }

  /** Muelle o batea con algo que hacer al alcance; manda lo más cercano. */
  reachable(): Spot | null {
    const { x, z } = this.boat;
    let best: Spot | null = null, m = Infinity;
    const raft = (spot: number, s: Spot) => {
      const d = raftDistance(RAFTS[spot], x, z);
      if (d <= C.moor.raftReach && d < m) { m = d; best = s; }
    };
    this.rafts.forEach((r, index) => raft(r.spot, { kind: 'raft', index }));
    for (const j of this.jobs) raft(j.spot, { kind: 'job', id: j.id });
    PORTS.forEach((p, index) => {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= C.moor.portReach && d < m) { m = d; best = { kind: 'port', index }; }
    });
    return best;
  }

  // --- órdenes (menús)

  /** Lo que esté pulsado al volver de un menú no cuenta hasta que se suelte. */
  ignoreHeld() { this.wasAction = true; }

  castOff() {
    if (!this.moored) return;
    this.moored = null;
    this.task = null;
    this.events.push({ type: 'cast' });
  }

  startTask(kind: TaskKind): boolean {
    const at = this.moored;
    if (!at || this.task || at.kind === 'port') return false;
    const job = at.kind === 'job' ? this.jobs.find((j) => j.id === at.id) ?? null : null;
    const raft = at.kind === 'raft' ? this.rafts[at.index] : null;
    if (job ? job.task !== kind : !raft || !this.tasksFor(raft).includes(kind)) return false;
    if (raft && kind === 'harvest' && this.holdFull) {
      this.events.push({ type: 'holdFull' });
      return false;
    }
    if (raft && kind === 'sow') this.pay(C.raft.seedCost);
    const base: TaskBase = { score: 0, job, raft };
    if (kind === 'sow') this.task = { ...base, kind, t: 0, hits: Array(C.sow.beats).fill(null) };
    else if (kind === 'split') this.task = { ...base, kind, t: -C.split.pause, rope: 0, cuts: [], scores: [] };
    else this.task = { ...base, kind, lift: null, streak: 0, left: job ? C.jobs.ropes : raft!.ropes, scores: [] };
    this.cooldown = 0;
    this.wasAction = true;
    return true;
  }

  sellTo(buyer: Buyer): boolean {
    if (this.moored?.kind !== 'port') return false;
    const port = this.moored.index, { kg, money } = this.quote(port, buyer);
    if (kg <= 0) return false;
    this.cargo = this.cargo.filter((l) => basePrice(l.size, buyer) <= 0);
    this.earn(money);
    this.stats.sales++;
    this.stats.soldKg += kg;
    if (buyer === 'cannery') this.stats.canneryKg += kg;
    this.stats.soldMoney += money;
    this.events.push({ type: 'sold', buyer, kg, money });
    this.openJobs();
    return true;
  }

  buy(u: Upgrade): boolean {
    const cost = this.upgradeCost(u);
    if (this.moored?.kind !== 'port' || cost === null || this.money < cost) return false;
    this.money -= cost;
    this.stats.spent += cost;
    if (u === 'motor') this.motor = true;
    else if (u === 'hold') this.bigHold = true;
    else {
      const spot = OWN_SPOTS[this.rafts.length];
      this.jobs = this.jobs.filter((j) => j.spot !== spot);
      this.rafts.push({ spot, stage: 'empty', age: 0, size: 0, stock: 0, ropes: 0, warned: false });
    }
    this.events.push({ type: 'bought', upgrade: u });
    return true;
  }

  /** En puerto: salta al principio del mes que viene. */
  skipMonth() {
    if (this.moored?.kind !== 'port' || this.over) return;
    const end = Math.min(DURATION, (this.month + 1) * C.time.secondsPerMonth);
    while (this.time < end - 1e-6 && !this.over) this.advanceTime(Math.min(0.5, end - this.time));
  }

  // --- paso de tiempo

  step(dt: number, input: Input) {
    if (this.over) return;
    if (this.clockStopped) {
      this.wasAction = input.action;
      return;
    }
    this.advanceTime(dt);
    if (this.over) return;
    const pressed = input.action && !this.wasAction;
    this.wasAction = input.action;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.task) this.work(dt, input, pressed);
    else if (pressed) {
      const spot = this.reachable();
      if (spot) this.moor(spot);
    }
    this.move(dt, input);
  }

  private moor(spot: Spot) {
    this.moored = spot;
    this.events.push({ type: 'moored', spot });
  }

  private pay(cost: number) {
    const cash = Math.min(cost, Math.max(0, this.money));
    this.money -= cash;
    this.stats.spent += cost;
    if (cost > cash) {
      this.debt += cost - cash;
      this.events.push({ type: 'credit', amount: cost - cash });
    }
  }

  private earn(money: number) {
    const back = Math.min(this.debt, money);
    this.debt -= back;
    this.money += money - back;
  }

  private advanceTime(dt: number) {
    dt = Math.min(dt, DURATION - this.time);
    this.time += dt;
    this.rafts.forEach((r, i) => this.grow(r, i, dt / C.time.secondsPerMonth));
    if (!this.warned && this.timeLeft <= C.time.finalWarning) {
      this.warned = true;
      this.events.push({ type: 'finalWarning' });
    }
    if (this.timeLeft <= 1e-6) {
      this.over = true;
      this.task = null;
      this.moored = null;
      this.events.push({ type: 'over' });
      return;
    }
    const month = Math.floor(this.time / C.time.secondsPerMonth + 1e-9);
    if (month !== this.month) {
      this.month = month;
      this.rollPrices();
      this.events.push({ type: 'month', month });
    }
    const busy = this.task?.job?.id;
    this.jobs = this.jobs.filter((j) => j.expires > this.time || j.id === busy);
    if (this.stats.sales && this.jobs.length < C.jobs.open && this.time >= this.nextJob) {
      this.addJob();
      this.nextJob = this.time + C.jobs.respawnSeconds;
    }
  }

  private grow(r: Raft, index: number, months: number) {
    if (r.stage === 'empty') return;
    const y = C.cycle, late = r.stage === 'cria' && r.age >= y.splitLate;
    r.age += months;
    r.size += months * (late ? y.lateGrowth : 1);
    if (late) r.stock *= Math.exp(-y.lateLossPerMonth * months);
    if (r.size >= y.bestTo) r.stock *= Math.exp(-y.overripeLossPerMonth * months);
    if (!r.warned && (late || r.size >= y.bestTo)) {
      r.warned = true;
      this.events.push({ type: r.size >= y.bestTo ? 'overripe' : 'splitLate', raft: index });
    }
  }

  private rollPrices() {
    const roll = () => between(this.rng, C.market.factorMin, C.market.factorMax);
    for (const p of this.ports) p.factor = { depurator: roll(), cannery: roll() };
  }

  // --- encargos de vecinas

  private openJobs() {
    for (let i = this.jobs.length; i < C.jobs.open; i++) this.addJob();
  }

  private addJob() {
    const kinds = [...this.learned];
    if (!kinds.length) return;
    const taken = new Set([...this.jobs.map((j) => RAFTS[j.spot].zone)]);
    const free = RAFTS.map((_, i) => i).filter((i) => RAFTS[i].berth && !OWN_SPOTS.includes(i) && !taken.has(RAFTS[i].zone));
    const spot = free[Math.floor(this.rng() * free.length)], task = kinds[Math.floor(this.rng() * kinds.length)];
    this.jobs.push({ id: this.jobId++, spot, task, pay: C.jobs.pay[task], expires: this.time + C.jobs.lifeMonths * C.time.secondsPerMonth });
  }

  // --- tareas

  private work(dt: number, input: Input, pressed: boolean) {
    const t = this.task!;
    if (t.kind === 'sow') this.sow(t, dt, pressed);
    else if (t.kind === 'split') this.split(t, dt, pressed);
    else this.harvest(t, dt, input, pressed);
  }

  private sow(t: SowTask, dt: number, pressed: boolean) {
    const S = C.sow, beatAt = (i: number) => S.lead + i * S.interval;
    t.t += dt;
    if (pressed) {
      const i = Math.round((t.t - S.lead) / S.interval);
      if (i >= 0 && i < S.beats && t.hits[i] === null && Math.abs(t.t - beatAt(i)) <= S.miss) {
        t.hits[i] = quality(Math.abs(t.t - beatAt(i)), S.perfect, S.miss);
        this.events.push({ type: 'beat', quality: t.hits[i]! });
      }
    }
    for (let i = 0; i < S.beats; i++)
      if (t.hits[i] === null && t.t > beatAt(i) + S.miss) {
        t.hits[i] = 0;
        this.events.push({ type: 'beat', quality: 0 });
      }
    if (t.hits.some((h) => h === null)) return;
    t.score = mean(t.hits as number[]);
    if (t.raft)
      Object.assign(t.raft, { stage: 'cria', age: 0, size: 0, ropes: C.raft.ropes, warned: false, stock: C.raft.worstSow + (1 - C.raft.worstSow) * t.score });
    this.finishTask(t);
  }

  private split(t: SplitTask, dt: number, pressed: boolean) {
    const S = C.split;
    t.t += dt;
    const x = t.t / S.sweep;
    if (pressed && x > 0 && t.cuts.length < 2) {
      const q = quality(Math.abs(x - (t.cuts.length + 1) / 3), S.perfect, S.miss);
      t.cuts.push(x);
      t.scores.push(q);
      this.events.push({ type: 'cut', quality: q });
    }
    if (x < 1) return;
    while (t.cuts.length < 2) {
      t.cuts.push(1);
      t.scores.push(0);
      this.events.push({ type: 'cut', quality: 0 });
    }
    if (++t.rope < S.ropes) {
      t.cuts = [];
      t.t = -S.pause;
      return;
    }
    t.score = mean(t.scores);
    if (t.raft) {
      t.raft.stage = 'engorde';
      t.raft.warned = false;
      t.raft.stock *= C.raft.worstSplit + (1 - C.raft.worstSplit) * t.score;
    }
    this.finishTask(t);
  }

  private harvest(t: HarvestTask, dt: number, input: Input, pressed: boolean) {
    const L = C.lift;
    if (t.lift) {
      if (input.action) {
        t.lift.t += dt / L.riseSeconds;
        if (t.lift.t >= 1) this.finishRope(t, 1);
      } else this.finishRope(t, t.lift.t);
      return;
    }
    // dar avante es soltar amarras; un encargo a medias no se cobra
    if (input.throttle || input.turn) return this.castOff();
    if (!pressed || this.cooldown > 0) return;
    const width = Math.max(L.minWidth, L.goodWidth * L.shrink ** t.streak), c = between(this.rng, L.goodCenterMin, L.goodCenterMax);
    t.lift = { t: 0, lo: c - width / 2, hi: c + width / 2 };
  }

  private finishRope(t: HarvestTask, at: number) {
    const { lo, hi } = t.lift!, L = C.lift;
    t.lift = null;
    if (at < L.cancelBelow) return;
    this.cooldown = L.cooldown;
    const error = Math.max(0, lo - at, at - hi), perfect = error === 0;
    const kept = perfect ? 1 : L.keepBest + (L.keepWorst - L.keepBest) * Math.min(1, error / L.worstError);
    t.streak++;
    t.left--;
    t.scores.push(kept);
    t.score = mean(t.scores);
    const r = t.raft, full = r ? ropeKg(r.size) * r.stock : C.raft.ropeKg;
    const kg = r ? Math.min(full * kept, this.hold - this.cargoKg) : full * kept;
    this.events.push({ type: 'rope', kg, lost: full - kg, perfect, job: !r });
    if (r) {
      this.learned.add('harvest');
      const zone = RAFTS[r.spot].zone, last = this.cargo[this.cargo.length - 1];
      if (last?.zone === zone && Math.abs(last.size - r.size) < 1) {
        last.size = (last.size * last.kg + r.size * kg) / (last.kg + kg);
        last.kg += kg;
      } else this.cargo.push({ zone, size: r.size, kg });
      r.ropes--;
      if (!r.ropes) Object.assign(r, { stage: 'empty', age: 0, size: 0, stock: 0, warned: false });
    }
    if (!t.left) {
      if (r) this.stats.harvests++;
      this.finishTask(t);
    } else if (r && this.holdFull) {
      this.events.push({ type: 'holdFull' });
      this.castOff();
    }
  }

  private finishTask(t: Task) {
    this.task = null;
    this.events.push({ type: 'taskDone', task: t.kind, score: t.score, job: !!t.job, raft: t.raft ? this.rafts.indexOf(t.raft) : -1 });
    if (t.job) {
      const money = t.job.pay * (C.jobs.minPay + (1 - C.jobs.minPay) * t.score);
      this.jobs = this.jobs.filter((j) => j !== t.job);
      this.nextJob = this.time + C.jobs.respawnSeconds;
      this.stats.jobs++;
      this.stats.jobMoney += money;
      this.earn(money);
      this.events.push({ type: 'paid', money });
    } else this.learned.add(t.kind);
    // recién vaciada, ofrece sembrar sin tener que volver a amarrar
    if (t.raft && t.kind === 'harvest') this.moor(this.moored!);
    else this.castOff();
  }

  // --- navegación

  private move(dt: number, input: Input) {
    const b = this.boat, B = C.boat, still = !!this.moored;
    const throttle = still ? 0 : clamp(input.throttle, -1, 1);
    const punta = B.maxSpeed * (this.motor ? C.upgrades.motor.speed : 1);
    const top = punta * (1 - (1 - B.fullLoadFactor) * Math.min(1, this.cargoFill));
    const target = throttle * top * (throttle < 0 ? B.reverseFactor : 1);

    const fx = Math.cos(b.heading), fz = -Math.sin(b.heading);
    let along = b.vx * fx + b.vz * fz, side = -b.vx * fz + b.vz * fx;
    if (!still) {
      const grip = Math.max(B.minTurnFactor, Math.min(1, Math.abs(along) / (B.maxSpeed * 0.5)));
      b.heading += clamp(input.turn, -1, 1) * B.turnRate * grip * (along < -0.05 ? -1 : 1) * dt;
    }
    along += (target - along) * (1 - Math.exp(-(still ? B.brakeWhenMoored : B.accel) * dt));
    side *= Math.exp(-(still ? B.brakeWhenMoored : B.lateralGrip) * dt);
    b.vx = along * fx - side * fz;
    b.vz = along * fz + side * fx;
    b.x = clamp(b.x + b.vx * dt, BOUNDS.west + 0.3, BOUNDS.east - 0.3);
    b.z = clamp(b.z + b.vz * dt, BOUNDS.north + 0.3, BOUNDS.south - 0.3);

    // Costa y bateas empujan hacia fuera y sólo frenan lo que va contra ellas: se resbala, no se engancha.
    let hit = false;
    const stop = (nx: number, nz: number, rock: boolean) => {
      const into = b.vx * nx + b.vz * nz;
      if (into >= 0) return;
      if (rock && into < -0.35) hit = true;
      b.vx -= into * nx;
      b.vz -= into * nz;
    };
    for (let i = 0; i < 4; i++) {
      const n = pushOut(b, B.radius);
      if (n) stop(n[0], n[1], false);
      const d = shore(b.x, b.z);
      if (d < B.radius) {
        const [nx, nz] = shoreNormal(b.x, b.z);
        b.x += nx * (B.radius - d);
        b.z += nz * (B.radius - d);
        stop(nx, nz, true);
      } else if (!n) break;
    }
    if (hit && !this.touching) this.events.push({ type: 'bump' });
    this.touching = hit;
  }
}
