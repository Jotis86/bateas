import { CONFIG } from '../config';
import { BOUNDS, shore, shoreNormal } from './coast';
import { current } from './edge';
import { OPEN_SEA, chores, edge, exposure, front, schedule, type Job, type JobKind, type Storm, type Tide, type Variant } from './events';
import { OWN_SPOTS, OWN_ZONES, PORTS, RAFTS, ZONES, pushOut, raftDistance, type PortDef } from './places';
import { between, makeRng, type SavedRng } from './rng';

export type { Job, JobKind, Variant } from './events';
export { OWN_SPOTS } from './places';

// Reglas del juego. Nada de Three.js ni DOM: la usan igual el juego, los tests y los bots.

export interface Input {
  /** -1 atrás, 1 avante. */
  throttle: number;
  /** 1 a babor (izquierda), -1 a estribor. */
  turn: number;
  /** Acción pulsada: amarrar y, dentro de una tarea, lo que toque. */
  action: boolean;
}

export type TaskKind = JobKind | 'sample' | 'reinforce' | 'collect';
export type CrewTask = JobKind | 'reinforce';
export type Buyer = 'depurator' | 'cannery';
export type Upgrade = 'motor' | 'hold' | 'raft' | 'crane';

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
  /** Lo que aguanta el refuerzo para el próximo temporal, 0 a 1. */
  reinforced: number;
  /** Colector colgado: tandas de cría que le quedan y desde cuándo está lista la siguiente. */
  collector?: { rounds: number; ready: number };
  warned: boolean;
  /** Valor de lo que ha dado una batea comprada, y cuándo se compró. */
  bought?: { month: number; cost: number; gave: number };
}
/** Algo que te hizo ganar o perder, con su cuenta aproximada en euros. */
export interface Note { kind: 'contract' | 'late' | 'reinforce' | 'storm' | 'rejected' | 'early' | 'spill' | 'overripe' | 'lateSplit' | 'goodPrice' | 'badPrice' | 'raft'; money: number; month: number; place: string }
export interface Contract { port: number; kg: number; delivered: number; bonus: number; /** Último instante para entregar. */ until: number }
export interface Port { def: PortDef; factor: Record<Buyer, number>; /** Kilos que la depuradora aún tiene de ti. */ served: number }
export interface Lot {
  zone: number;
  size: number;
  kg: number;
  /** Cuándo se cosechó: decide si llegó a coger toxina. */
  time: number;
}
export type Risk = 'low' | 'medium' | 'high';

export interface Lift { t: number; lo: number; hi: number; /** Centro y ancho de la zona buena sin mala mar. */ mid: number; width: number }
interface TaskBase { score: number; job: Job | null; raft: Raft | null; /** Mala mar: las marcas bailan. */ rough: boolean }
export interface SowTask extends TaskBase { kind: 'sow' | 'reinforce' | 'collect'; t: number; beats: number[]; hits: (number | null)[] }
export interface SplitTask extends TaskBase { kind: 'split'; t: number; /** Posición de la cuchilla, 0 a 1. */ at: number; rope: number; cuts: number[]; scores: number[] }
export interface HarvestTask extends TaskBase { kind: 'harvest'; lift: Lift | null; streak: number; /** Clavadas seguidas. */ run: number; left: number; scores: number[] }
export interface SampleTask extends TaskBase { kind: 'sample'; t: number }
export type Task = SowTask | SplitTask | HarvestTask | SampleTask;

/** Dónde estás amarrado. Mientras haya amarre sin tarea, el reloj no corre. */
export type Spot = { kind: 'port'; index: number } | { kind: 'raft'; index: number } | { kind: 'job'; id: number };

export type SimEvent =
  | { type: 'moored'; spot: Spot }
  | { type: 'cast' }
  | { type: 'month'; month: number }
  | { type: 'beat'; quality: number }
  | { type: 'cut'; quality: number }
  | { type: 'rope'; kg: number; lost: number; perfect: boolean; job: boolean; ropes: number; run: number }
  | { type: 'holdFull' }
  | { type: 'taskDone'; task: TaskKind; score: number; job: boolean; raft: number }
  | { type: 'paid'; money: number }
  | { type: 'sold'; buyer: Buyer; kg: number; money: number }
  | { type: 'bought'; upgrade: Upgrade }
  | { type: 'credit'; amount: number }
  | { type: 'splitLate'; raft: number }
  | { type: 'overripe'; raft: number }
  | { type: 'tideWarning'; chance: number }
  | { type: 'tideStart' }
  | { type: 'falseAlarm' }
  | { type: 'closed'; zone: number }
  | { type: 'reopened'; zone: number }
  | { type: 'sampled'; bad: boolean; chance: number; /** Tus polígonos que cerraría si llega. */ zones: number[] }
  | { type: 'rejected'; kg: number; money: number }
  | { type: 'analysisOk' }
  | { type: 'dumped'; kg: number }
  | { type: 'stormWarning' }
  | { type: 'storm' }
  | { type: 'stormOver'; saved: number; lost: number }
  | { type: 'offer' }
  | { type: 'jobOpen'; variant: Variant }
  | { type: 'signed' }
  | { type: 'delivered'; kg: number; money: number }
  | { type: 'contractDone'; bonus: number }
  | { type: 'contractLate' }
  | { type: 'crew'; task: CrewTask }
  | { type: 'thinned'; gain: number }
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

/** Lo que se guarda tal cual. */
const PLAIN = ['seed', 'time', 'month', 'over', 'money', 'debt', 'rafts', 'jobs', 'cargo', 'moored', 'motor', 'bigHold', 'boat', 'stats', 'tides', 'storms', 'offer', 'contract', 'crane', 'crew', 'closed', 'log', 'sampled', 'freeSeed', 'diary'] as const;
export type SimState = Pick<Sim, (typeof PLAIN)[number]> & {
  learned: JobKind[]; passed: boolean; ports: Omit<Port, 'def'>[]; random: number[]; events: SimEvent[];
  hidden: [number, boolean, number, boolean, boolean, number];
};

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
  /** Tareas que ya has hecho en lo tuyo. */
  learned = new Set<JobKind>();
  boat = { x: PORTS[0].x, z: PORTS[0].z, heading: Math.PI / 2, vx: 0, vz: 0 };
  stats = { contracts: 0, contractMoney: 0, ropesLost: 0, jobsOffered: 0, rejected: 0, analysed: 0, dumpedKg: 0, samples: 0, harvests: 0, sales: 0, soldKg: 0, canneryKg: 0, soldMoney: 0, jobs: 0, jobMoney: 0, spent: 0 };
  readonly seed: number;
  /** Avisos y episodios de marea roja de la partida. Lo que no ha pasado aún no se enseña. */
  readonly tides: Tide[];
  readonly storms: Storm[];
  /** Oferta del mes de la conservera y contrato firmado: uno como máximo. */
  offer: Contract | null = null;
  contract: Contract | null = null;
  crane = false;
  crew: CrewTask | null = null;
  closed: boolean[] = ZONES.map(() => false);
  /** Edad y kilos de cada cuerda izada, para medir estrategias. */
  readonly log: { size: number; kg: number }[] = [];
  /** Lo bueno y lo malo de la campaña, para el resumen. No cambia nada del juego. */
  diary: Note[] = [];
  private belief = 0;

  private rng: SavedRng;
  private prices: SavedRng;
  private luck: SavedRng;
  private events: SimEvent[] = [];
  private wasAction = false;
  /** Amarre pedido un poco antes de llegar: lo que le queda, s. */
  private armed = 0;
  private cooldown = 0;
  private warned = false;
  private touching = false;
  /** Encargos de la campaña y por cuál va. */
  readonly chores: Job[];
  private nextJob = 0;

  constructor(seed: number) {
    this.seed = seed;
    // un azar por asunto: dos estrategias con la misma semilla viven los mismos meses
    this.rng = makeRng(seed);
    this.prices = makeRng(seed ^ 0x51f15e);
    this.luck = makeRng(seed ^ 0x7a3d11);
    ({ tides: this.tides, storms: this.storms } = schedule(makeRng(seed ^ 0x1b873593), DURATION));
    this.chores = chores(makeRng(seed ^ 0x2c9277), DURATION, this.tides);
    const raft = (spot: number, size: number): Raft => ({
      spot, age: size, size, stock: size ? 1 : 0, ropes: size ? C.raft.ropes : 0, reinforced: 0, warned: false,
      stage: !size ? 'empty' : size < C.cycle.splitFrom ? 'cria' : 'engorde',
    });
    this.rafts = [raft(OWN_SPOTS[0], C.start.ready), raft(OWN_SPOTS[1], 0), raft(OWN_SPOTS[2], C.start.half)];
    for (const r of this.rafts) r.collector = { rounds: C.collect.rounds, ready: 0 };
    this.ports = PORTS.map((def) => ({ def, factor: { depurator: 1, cannery: 1 }, served: 0 }));
    this.rollPrices();
    // sale del muelle proa a la ría
    const [nx, nz] = shoreNormal(this.boat.x, this.boat.z);
    if (nx || nz) this.boat.heading = Math.atan2(-nz, nx);
  }

  // --- guardar y seguir

  /** Cómo estaba todo justo antes de la tarea en marcha. */
  private before: string | null = null;

  /** Estado completo, azar incluido. A media tarea, el de justo antes de empezarla. */
  save(): SimState { return this.task && this.before ? JSON.parse(this.before) as SimState : this.state(); }

  private state(): SimState {
    const s = {} as Record<string, unknown>;
    for (const k of PLAIN) s[k] = this[k];
    return JSON.parse(JSON.stringify({
      ...s, learned: [...this.learned], passed: this.passed === this.cargo,
      ports: this.ports.map(({ factor, served }) => ({ factor, served })),
      random: [this.rng.state, this.prices.state, this.luck.state],
      hidden: [this.belief, this.wasAction, this.cooldown, this.warned, this.touching, this.nextJob], events: this.events,
    })) as SimState;
  }

  /** Partida que sigue exactamente donde se guardó. */
  static load(saved: SimState): Sim {
    const s = JSON.parse(JSON.stringify(saved)) as SimState, sim = new Sim(s.seed);
    for (const k of PLAIN) (sim as unknown as Record<string, unknown>)[k] = s[k];
    sim.learned = new Set(s.learned);
    sim.passed = s.passed ? sim.cargo : null;
    s.ports.forEach((p, i) => Object.assign(sim.ports[i], p));
    [sim.rng.state, sim.prices.state, sim.luck.state] = s.random;
    [sim.belief, sim.wasAction, sim.cooldown, sim.warned, sim.touching, sim.nextJob] = s.hidden;
    sim.events = s.events;
    return sim;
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
  price(port: number, buyer: Buyer, size: number, extra = 0) { return basePrice(size, buyer) * this.ports[port].factor[buyer] * (buyer === 'depurator' ? this.appetite(port, extra) : 1); }
  /** Cuánto baja ya el precio la depuradora de un puerto, 0 a 1. */
  glut(port: number) { return 1 - this.appetite(port); }
  /** Ganas que le quedan a la depuradora de un puerto, 1 = todas, si además le vendes `extra` kg. */
  appetite(port: number, extra = 0): number {
    if (!this.unlocked('glut')) return 1;
    return Math.max(C.market.glutFloor, 1 - (C.market.glutPerTon * (this.ports[port].served + extra)) / 1000);
  }

  /** Lo que un comprador se llevaría de tu bodega y lo que pagaría. */
  quote(port: number, buyer: Buyer): { kg: number; money: number } {
    let kg = 0, money = 0;
    for (const l of this.cargo) {
      // cada lote se paga con lo ya vendido más su propia mitad
      const p = this.price(port, buyer, l.size, kg + l.kg / 2);
      if (p > 0) { kg += l.kg; money += l.kg * p; }
    }
    return { kg, money };
  }

  unlocked(k: keyof typeof C.unlock) { return this.month >= C.unlock[k]; }

  // --- marea roja: lo que se puede saber

  /** Aviso o episodio en curso: el último, aunque queden polígonos cerrados del anterior. */
  get tide(): Tide | null {
    for (let i = this.tides.length - 1; i >= 0; i--) {
      const t = this.tides[i];
      if (this.time >= t.warnAt) return this.time < Math.max(t.end, t.start) ? t : null;
    }
    return null;
  }
  /** ¿Ya se ha tomado muestra en este aviso? */
  sampled = false;
  get front() { return Math.max(OPEN_SEA, ...this.tides.map((t) => front(t, this.time))); }

  /** Probabilidad conocida de que este aviso acabe cerrando un polígono. */
  zoneRisk(zone: number): number {
    const t = this.tide;
    if (!t) return 0;
    if (this.closed[zone]) return 1;
    if (this.time < t.start) return this.belief * (this.sampled ? (t.reach >= edge(zone) ? 1 : 0) : exposure(zone));
    if (this.receding || !t.real || (t.closes[zone] && this.time >= t.closes[zone]!.from)) return 0;
    return exposure(zone, front(t, this.time));
  }
  /** El frente ya se retira: no cerrará nada más. */
  get receding(): boolean {
    const t = this.tide;
    return !!t && t.real && this.time > t.start + (t.advance * (t.reach + 14)) / 28;
  }
  /** ¿Lleva toxina de verdad? No se enseña: se descubre en puerto. */
  private toxic(l: Lot): boolean {
    return this.tides.some((t) => {
      const c = t.closes[l.zone];
      return t.toxic && !!c && l.time > c.from - C.tide.toxicLead && l.time < c.to;
    });
  }
  /** Riesgo estimado de un lote, 0 a 1, sólo con lo que ya se sabe. */
  lotRisk(l: Lot): number {
    const seen = this.tides.filter((t) => t.toxic && this.time >= t.warnAt);
    let risk = 0;
    for (const t of seen) {
      const c = t.closes[l.zone];
      if (c && this.time >= c.from) risk = Math.max(risk, l.time > c.from - C.tide.toxicLead ? 1 : 0);
      else if (t === this.tide && l.time > t.warnAt - C.tide.toxicLead) risk = Math.max(risk, this.zoneRisk(l.zone) * 0.8);
    }
    return risk;
  }
  riskLevel(v: number): Risk { return v >= C.analysis.high ? 'high' : v >= C.analysis.medium ? 'medium' : 'low'; }
  /** Probabilidad de que rechacen la bodega, con lo que se sabe. */
  rejectRisk(cargo: Lot[] = this.cargo): number {
    const kg = cargo.reduce((q, l) => q + l.kg, 0);
    return kg ? this.rejection(cargo.reduce((q, l) => q + l.kg * this.lotRisk(l), 0) / kg) : 0;
  }
  private rejection(share: number) { return share <= 0 ? 0 : Math.min(C.analysis.max, 1 - (1 - share) ** C.analysis.exponent); }

  /** Tareas que admite ahora una batea tuya. */
  tasksFor(r: Raft): TaskKind[] {
    const list: TaskKind[] = [];
    if (this.tide && this.belief > 0 && this.belief < 1 && !this.sampled && this.unlocked('sample')) list.push('sample');
    if (this.stormComing && r.stage !== 'empty' && !r.reinforced) list.push('reinforce');
    if (r.collector?.rounds && this.time >= r.collector.ready && !this.unlocked('upgrades')) list.push('collect');
    if (r.stage === 'empty') return this.unlocked('sow') ? ['sow', ...list] : list;
    if (r.size >= C.cycle.canneryFrom && !this.closed[RAFTS[r.spot].zone]) list.unshift('harvest');
    if (r.stage === 'cria' && r.age >= C.cycle.splitFrom && r.size < C.cycle.canneryFrom && this.unlocked('split')) list.unshift('split');
    return list;
  }

  /** Cría sacada de los colectores: 1 = una siembra gratis. */
  freeSeed = 0;
  get seedPrice() { return Math.round(C.raft.seedCost * (1 - Math.min(1, this.freeSeed))); }

  // --- temporal
  get storm(): Storm | null { return this.storms.find((q) => this.time >= q.warnAt && this.time < q.end) ?? null; }
  get stormComing() { const q = this.storm; return !!q && this.time < q.start; }
  get stormy() { const q = this.storm; return !!q && this.time >= q.start; }
  /** Cuerdas que perdería una batea con el temporal que viene. */
  stormLoss(r: Raft): number {
    if (r.stage === 'empty') return 0;
    const S = C.storm, x = clamp((RAFTS[r.spot].x + 7) / 18, 0, 1);
    const n = Math.max(1, Math.round(r.ropes * (S.lossMouth + (S.lossInner - S.lossMouth) * x)));
    return Math.min(r.ropes - 1, Math.round(n * (1 - r.reinforced)));
  }

  /** Lo que serviría ahora para el contrato. */
  contractKg(c: Contract | null = this.contract): number {
    if (!c) return 0;
    const kg = this.cargo.reduce((q, l) => q + (this.fits(l.size) ? l.kg : 0), 0);
    return Math.min(kg, c.kg - c.delivered);
  }
  fits(size: number) { return size >= C.contract.sizeFrom && size < C.contract.sizeTo; }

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
    if (u === 'crane') return this.crane ? null : C.upgrades.crane.cost;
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

  // --- diario

  /** Apunta en euros; lo mismo en el mismo sitio y por las mismas fechas se suma. */
  private note(kind: Note['kind'], money: number, place: string) {
    if (!money) return;
    const old = this.diary.findLast((n) => n.kind === kind && n.place === place && this.month - n.month <= 1);
    if (old) old.money += money;
    else this.diary.push({ kind, money, month: this.month, place });
  }
  private place(r: Raft) { return ZONES[RAFTS[r.spot].zone].name; }
  /** Lo que valdrán unas cuerdas cuando estén en su punto, según lo crecidas que van. */
  private ropesWorth(r: Raft, ropes: number) { return ropes * C.raft.ropeKg * r.stock * C.market.depuratorBest * Math.min(1, r.size / C.cycle.bestFrom); }
  /** Mejor y peor decisión de la campaña; null si ninguna pasa de calderilla. */
  highlights(): { best: Note | null; worst: Note | null } {
    const all = [...this.diary, ...this.rafts.flatMap((r): Note[] => (r.bought ? [{ kind: 'raft', money: r.bought.gave + this.waterValue(r) - r.bought.cost, month: r.bought.month, place: this.place(r) }] : []))].sort((a, b) => b.money - a.money);
    const best = all[0], worst = all[all.length - 1];
    return { best: best?.money >= 100 ? best : null, worst: worst?.money <= -100 ? worst : null };
  }

  // --- órdenes (menús)

  /** Lo que esté pulsado al volver de un menú no cuenta hasta que se suelte. */
  ignoreHeld() { this.wasAction = true; this.armed = 0; }

  /** Al dejar una cosecha temprana a medias, lo que queda engorda más. */
  private thin(t: Task | null) {
    if (t?.kind !== 'harvest' || !t.raft || !t.raft.ropes || t.raft.size >= C.cycle.depuratorFrom || !t.scores.length) return;
    const gain = t.scores.length * C.raft.thinGain;
    t.raft.stock = Math.max(t.raft.stock, Math.min(C.raft.thinMax, t.raft.stock + gain));
    this.events.push({ type: 'thinned', gain });
  }

  castOff() {
    this.thin(this.task);
    if (!this.moored) return;
    this.moored = null;
    this.task = null;
    this.passed = null;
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
    this.before = JSON.stringify(this.state());
    if (raft && kind === 'sow') {
      this.pay(this.seedPrice);
      this.freeSeed = Math.max(0, this.freeSeed - 1);
    }
    if (kind === 'sample') this.pay(C.sample.cost);
    if (kind === 'reinforce') this.pay(C.storm.reinforceCost);
    const base: TaskBase = { score: 0, job, raft, rough: this.stormy || job?.variant === 'rough' };
    if (kind === 'sow' || kind === 'reinforce' || kind === 'collect') {
      const n = { sow: C.sow, reinforce: C.storm, collect: C.collect }[kind].beats - this.spared(kind, job);
      const beats = Array.from({ length: n }, (_, i) => C.sow.lead + i * C.sow.interval + (base.rough && i ? between(this.rng, -1, 1) * C.rough.beat : 0));
      this.task = { ...base, kind, t: 0, beats, hits: beats.map(() => null) };
    }
    else if (kind === 'sample') this.task = { ...base, kind, t: 0 };
    else if (kind === 'split') this.task = { ...base, kind, t: -C.split.pause, at: 0, rope: this.spared(kind, job), cuts: [], scores: [] };
    else this.task = { ...base, kind, lift: null, streak: 0, run: 0, left: job ? C.jobs.ropes : raft!.ropes, scores: [] };
    this.cooldown = 0;
    this.wasAction = true;
    return true;
  }

  sellTo(buyer: Buyer): boolean {
    if (this.moored?.kind !== 'port') return false;
    const port = this.moored.index, { kg, money } = this.quote(port, buyer);
    if (kg <= 0 || !this.passAnalysis()) return false;
    const sold = this.cargo.filter((l) => basePrice(l.size, buyer) > 0);
    this.cargo = this.cargo.filter((l) => basePrice(l.size, buyer) <= 0);
    this.passed = this.cargo;
    this.earn(money);
    this.book(buyer, kg, money);
    if (buyer === 'depurator') this.ports[port].served += kg;
    this.events.push({ type: 'sold', buyer, kg, money });
    const usual = sold.reduce((q, l) => q + l.kg * basePrice(l.size, buyer), 0);
    this.note(money > usual ? 'goodPrice' : 'badPrice', money - usual, PORTS[port].name);
    return true;
  }

  /** Análisis de la bodega entera. Sin sospecha no hay análisis; si sale mal, se pierde todo. */
  private passAnalysis(): boolean {
    const suspect = this.cargo.some((l) => this.lotRisk(l) > 0 || this.toxic(l));
    if (!suspect || this.passed === this.cargo) return true;
    this.stats.analysed++;
    const kg = this.cargoKg, bad = this.cargo.reduce((q, l) => q + (this.toxic(l) ? l.kg : 0), 0);
    if (this.luck() < this.rejection(bad / kg)) {
      const money = this.cargo.reduce((q, l) => q + l.kg * Math.max(basePrice(l.size, 'depurator'), basePrice(l.size, 'cannery')), 0);
      this.stats.rejected++;
      if (this.moored?.kind === 'port') this.note('rejected', -money, PORTS[this.moored.index].name);
      this.cargo = [];
      this.events.push({ type: 'rejected', kg, money });
      return false;
    }
    this.events.push({ type: 'analysisOk' });
    return true;
  }
  /** Bodega que ya pasó el análisis en esta visita. */
  private passed: Lot[] | null = null;

  /** Tirar un lote por la borda. En puerto ya es tarde. */
  dump(index: number) {
    if (this.moored?.kind === 'port') return;
    const [l] = this.cargo.splice(index, 1);
    if (!l) return;
    this.stats.dumpedKg += l.kg;
    this.events.push({ type: 'dumped', kg: l.kg });
  }

  buy(u: Upgrade): boolean {
    const cost = this.upgradeCost(u);
    if (this.moored?.kind !== 'port' || !this.unlocked('upgrades') || cost === null || this.money < cost) return false;
    this.money -= cost;
    this.stats.spent += cost;
    if (u === 'motor') this.motor = true;
    else if (u === 'hold') this.bigHold = true;
    else if (u === 'crane') this.crane = true;
    else {
      const spot = OWN_SPOTS[this.rafts.length];
      this.jobs = this.jobs.filter((j) => j.spot !== spot);
      this.rafts.push({ spot, stage: 'empty', age: 0, size: 0, stock: 0, ropes: 0, reinforced: 0, warned: false, bought: { month: this.month, cost, gave: 0 } });
    }
    this.events.push({ type: 'bought', upgrade: u });
    return true;
  }

  hire(task: CrewTask): boolean {
    const cost = this.crew ? 0 : C.upgrades.crew.cost;
    if (this.moored?.kind !== 'port' || !this.unlocked('crew') || this.crew === task || this.money < cost) return false;
    this.money -= cost;
    this.stats.spent += cost;
    this.crew = task;
    this.events.push({ type: 'crew', task });
    return true;
  }
  /** Golpes que se ahorra una tarea tuya porque los da el marinero. */
  private spared(task: 'sow' | 'split' | 'reinforce' | 'collect', job: Job | null) { return !job && task !== 'collect' && this.crew ? C.upgrades.crew[task] : 0; }
  /** Kilos de más que saca la grúa de cada cuerda tuya. */
  get craneGain() { return this.crane ? 1 + C.upgrades.crane.gain : 1; }
  /** Cuerdas que subirá el próximo tirón. */
  pull(t: HarvestTask) { return 1 + (t.run >= C.lift.combo ? 1 : 0) + (t.raft && this.crane ? C.upgrades.crane.ropes - 1 : 0) + (t.raft && this.crew ? C.upgrades.crew.ropes : 0); }
  /** Cuánto ensancha los aciertos el marinero en esta tarea. */
  ease(task: TaskKind, job: Job | null) { return !job && this.crew === task ? C.upgrades.crew.ease : 1; }

  sign(): boolean {
    if (this.moored?.kind !== 'port' || !this.offer || this.contract) return false;
    this.contract = this.offer;
    this.offer = null;
    this.events.push({ type: 'signed' });
    return true;
  }

  /** Entrega para el contrato: se cobra el precio de la conservera y, al completarlo, la prima. */
  deliver(): boolean {
    const c = this.contract;
    if (this.moored?.kind !== 'port' || !c || c.port !== this.moored.index || this.contractKg() <= 0 || !this.passAnalysis()) return false;
    let need = c.kg - c.delivered, money = 0, kg = 0;
    for (const l of this.cargo) {
      if (!this.fits(l.size) || need <= 0) continue;
      const take = Math.min(l.kg, need);
      money += take * this.price(c.port, 'cannery', l.size);
      l.kg -= take;
      kg += take;
      need -= take;
    }
    this.cargo = this.cargo.filter((l) => l.kg > 1);
    this.passed = this.cargo;
    c.delivered += kg;
    this.earn(money);
    this.book('cannery', kg, money);
    this.events.push({ type: 'delivered', kg, money });
    if (need <= 1) {
      this.earn(c.bonus);
      this.stats.soldMoney += c.bonus;
      this.stats.contracts++;
      this.stats.contractMoney += c.bonus + money;
      this.contract = null;
      this.note('contract', c.bonus, PORTS[c.port].name);
      this.events.push({ type: 'contractDone', bonus: c.bonus });
    }
    return true;
  }
  private book(buyer: Buyer, kg: number, money: number) {
    this.stats.sales++;
    this.stats.soldKg += kg;
    this.stats.soldMoney += money;
    if (buyer === 'cannery') this.stats.canneryKg += kg;
  }

  /** En puerto: salta al principio del mes que viene. */
  skipMonth() {
    if (this.moored?.kind !== 'port' || this.over) return;
    const end = Math.min(DURATION, (this.month + 1) * C.time.secondsPerMonth);
    while (this.time < end - 1e-6 && !this.over) {
      const n = this.events.length;
      this.advanceTime(Math.min(0.5, end - this.time));
      // un aviso te despierta: nadie pierde cuerdas por dormir
      if (this.events.slice(n).some((e) => e.type === 'tideWarning' || e.type === 'stormWarning')) return;
    }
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
    else {
      if (pressed) this.armed = C.moor.grace;
      else if (!input.action) this.armed = Math.max(0, this.armed - dt);
      const spot = this.armed > 0 ? this.reachable() : null;
      if (spot) this.moor(spot);
    }
    this.move(dt, input);
  }

  private moor(spot: Spot) {
    this.moored = spot;
    this.armed = 0;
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
    const before = this.time;
    this.time += dt;
    this.rafts.forEach((r, i) => this.grow(r, i, dt / C.time.secondsPerMonth));
    for (const p of this.ports) p.served *= 0.5 ** (dt / C.time.secondsPerMonth / C.market.glutHalfLife);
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
    this.watchTides(before);
    this.watchStorms(before);
    if (this.contract && this.time > this.contract.until) {
      this.note('late', -this.contract.bonus, PORTS[this.contract.port].name);
      this.contract = null;
      this.events.push({ type: 'contractLate' });
    }
    const month = Math.floor(this.time / C.time.secondsPerMonth + 1e-9);
    if (month !== this.month) {
      this.month = month;
      this.rollPrices();
      this.events.push({ type: 'month', month });
      this.rollOffer();
    }
    const busy = this.task?.job?.id;
    this.jobs = this.jobs.filter((j) => j.expires > this.time || j.id === busy);
    for (let j; (j = this.chores[this.nextJob]) && j.opens <= this.time; this.nextJob++) {
      if (j.expires <= this.time) continue;
      this.jobs.push(j);
      this.stats.jobsOffered++;
      this.events.push({ type: 'jobOpen', variant: j.variant });
    }
  }

  private rollOffer() {
    // siempre los mismos números al azar, se firme o no: la oferta del mes no depende de quién juega
    const K = C.contract, port = Math.floor(this.prices() * this.ports.length), kg = Math.round(between(this.prices, K.kg[0], K.kg[1]) / 500) * 500;
    const months = Math.round(between(this.prices, K.months[0], K.months[1])), bonus = Math.round((kg * between(this.prices, K.bonus[0], K.bonus[1])) / 100) * 100;
    this.offer = null;
    if (!this.unlocked('contracts') || this.contract || this.month + months > C.time.months) return;
    this.offer = { port, kg, delivered: 0, bonus, until: (this.month + months) * C.time.secondsPerMonth };
    this.events.push({ type: 'offer' });
  }

  private watchStorms(before: number) {
    const now = (t: number) => t > before && t <= this.time;
    for (const q of this.storms) {
      if (now(q.warnAt)) this.events.push({ type: 'stormWarning' });
      if (now(q.start)) {
        let lost = 0, saved = 0;
        for (const r of this.rafts) {
          const n = this.stormLoss(r), kept = this.stormLoss({ ...r, reinforced: 0 }) - n;
          saved += kept;
          if (kept) this.note('reinforce', this.ropesWorth(r, kept) - C.storm.reinforceCost, this.place(r));
          else this.note('storm', -this.ropesWorth(r, n), this.place(r));
          r.ropes -= n;
          lost += n;
          r.reinforced = 0;
        }
        this.stats.ropesLost += lost;
        this.events.push({ type: 'storm' }, { type: 'stormOver', saved, lost });
      }
    }
  }

  private watchTides(before: number) {
    const now = (t: number) => t > before && t <= this.time;
    for (const t of this.tides) {
      if (now(t.warnAt)) {
        this.belief = t.chance;
        this.sampled = false;
        this.events.push({ type: 'tideWarning', chance: t.chance });
      }
      if (now(t.start)) {
        this.belief = t.real ? 1 : 0;
        this.events.push({ type: t.real ? 'tideStart' : 'falseAlarm' });
      }
      t.closes.forEach((c, zone) => {
        if (!c) return;
        if (now(c.from)) {
          this.closed[zone] = true;
          this.events.push({ type: 'closed', zone });
          // nadie paga por izar en un polígono cerrado
          this.jobs = this.jobs.filter((j) => j.task !== 'harvest' || RAFTS[j.spot].zone !== zone || j === this.task?.job);
          if (this.task?.kind === 'harvest' && this.task.raft && RAFTS[this.task.raft.spot].zone === zone) this.castOff();
        }
        if (now(c.to)) {
          this.closed[zone] = this.tides.some((q) => { const d = q.closes[zone]; return !!d && this.time >= d.from && this.time < d.to; });
          if (!this.closed[zone]) this.events.push({ type: 'reopened', zone });
        }
      });
    }
  }

  private grow(r: Raft, index: number, months: number) {
    if (r.stage === 'empty') return;
    const y = C.cycle, late = r.stage === 'cria' && r.age >= y.splitLate;
    r.age += months;
    r.size += months * (late ? y.lateGrowth : 1);
    const lose = (kind: Note['kind'], rate: number) => { this.note(kind, -this.ropesWorth(r, r.ropes) * (1 - Math.exp(-rate * months)), this.place(r)); r.stock *= Math.exp(-rate * months); };
    if (late) lose('lateSplit', y.lateLossPerMonth);
    if (r.size >= y.bestTo) lose('overripe', y.overripeLossPerMonth);
    if (r.size >= y.depuratorFrom && this.closed[RAFTS[r.spot].zone]) r.stock *= Math.exp(-y.shutLossPerMonth * months);
    if (!r.warned && (late || r.size >= y.bestTo)) {
      r.warned = true;
      this.events.push({ type: r.size >= y.bestTo ? 'overripe' : 'splitLate', raft: index });
    }
  }

  private rollPrices() {
    const roll = () => between(this.prices, C.market.factorMin, C.market.factorMax);
    for (const p of this.ports) p.factor = { depurator: roll(), cannery: roll() };
  }

  // --- tareas

  private work(dt: number, input: Input, pressed: boolean) {
    const t = this.task!;
    if (t.kind === 'harvest') this.harvest(t, dt, input, pressed);
    else if (t.kind === 'split') this.split(t, dt, pressed);
    else if (t.kind === 'sample') this.takeSample(t, dt);
    else this.sow(t, dt, pressed);
  }

  private takeSample(t: SampleTask, dt: number) {
    t.t += dt;
    if (t.t < C.sample.seconds) return;
    const now = this.tide;
    if (now && this.time < now.start) {
      // acierta casi siempre: actualiza la probabilidad como toca (Bayes)
      const a = C.sample.accuracy, bad = now.honest === now.real, p = this.belief;
      this.belief = bad ? (p * a) / (p * a + (1 - p) * (1 - a)) : (p * (1 - a)) / (p * (1 - a) + (1 - p) * a);
      this.sampled = true;
      // con tus análisis en marcha, tus polígonos reabren antes
      for (const z of new Set(this.rafts.map((r) => RAFTS[r.spot].zone))) {
        const c = now.closes[z];
        if (c) c.to = Math.max(c.from + (c.to - c.from) * C.sample.faster, c.clear);
      }
      now.end = Math.max(now.start, ...now.closes.map((c) => c?.to ?? 0));
      this.events.push({ type: 'sampled', bad, chance: this.belief, zones: [...new Set(this.rafts.map((r) => RAFTS[r.spot].zone))].filter((z) => now.reach >= edge(z)) });
    }
    this.stats.samples++;
    t.score = 1;
    this.finishTask(t);
  }
  /** Probabilidad que se maneja ahora de que el aviso sea de verdad. */
  get tideChance() { return this.belief; }

  private sow(t: SowTask, dt: number, pressed: boolean) {
    const S = C.sow, ease = this.ease(t.kind, t.job);
    t.t += dt;
    if (pressed) {
      let i = -1, m: number = S.miss;
      t.beats.forEach((at, k) => { const d = Math.abs(t.t - at); if (t.hits[k] === null && d <= m) { m = d; i = k; } });
      if (i >= 0) {
        t.hits[i] = quality(m, S.perfect * ease, S.miss);
        this.events.push({ type: 'beat', quality: t.hits[i]! });
      }
    }
    t.beats.forEach((at, i) => {
      if (t.hits[i] !== null || t.t <= at + S.miss) return;
      t.hits[i] = 0;
      this.events.push({ type: 'beat', quality: 0 });
    });
    if (t.hits.some((h) => h === null)) return;
    t.score = mean(t.hits as number[]);
    if (t.raft && t.kind === 'collect') {
      t.raft.collector!.rounds--;
      t.raft.collector!.ready = this.time + C.collect.refill;
      this.freeSeed += t.score * C.collect.sowings;
    } else if (t.raft && t.kind === 'reinforce') t.raft.reinforced = C.storm.minHold + (1 - C.storm.minHold) * t.score;
    else if (t.raft)
      Object.assign(t.raft, { stage: 'cria', age: 0, size: 0, ropes: C.raft.ropes, reinforced: 0, warned: false, stock: C.raft.worstSow + (1 - C.raft.worstSow) * t.score });
    this.finishTask(t);
  }

  private split(t: SplitTask, dt: number, pressed: boolean) {
    const S = C.split;
    t.t += dt;
    const u = t.t / S.sweep, x = u <= 0 || u >= 1 || !t.rough ? u : u + C.rough.cut * Math.sin(u * 11 + t.rope * 2) * Math.min(1, 6 * u, 6 * (1 - u)), ease = this.ease('split', t.job);
    t.at = x;
    if (pressed && x > 0 && t.cuts.length < 2) {
      const q = quality(Math.abs(x - (t.cuts.length + 1) / 3), S.perfect * ease, S.miss * (ease > 1 ? 1.2 : 1));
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
        const heavy = t.job?.variant === 'heavy' ? C.jobs.heavyRise : 1;
        t.lift.t += dt / (L.riseSeconds * heavy);
        if (t.rough) {
          const mid = t.lift.mid + C.rough.lift * Math.sin(this.time * 5);
          t.lift.lo = mid - t.lift.width / 2;
          t.lift.hi = mid + t.lift.width / 2;
        }
        if (t.lift.t >= 1) this.finishRope(t, 1);
      } else this.finishRope(t, t.lift.t);
      return;
    }
    // dar avante es soltar amarras; un encargo a medias no se cobra
    if (input.throttle || input.turn) return this.castOff();
    if (!pressed || this.cooldown > 0) return;
    const shrink = !t.job && this.crane ? 1 : L.shrink ** t.streak;
    const width = Math.max(L.minWidth, L.goodWidth * shrink) * this.ease('harvest', t.job) * (t.job?.variant === 'heavy' ? C.jobs.heavyWidth : 1), c = between(this.rng, L.goodCenterMin, L.goodCenterMax);
    t.lift = { t: 0, lo: c - width / 2, hi: c + width / 2, mid: c, width };
  }

  private finishRope(t: HarvestTask, at: number) {
    const { lo, hi } = t.lift!, L = C.lift;
    t.lift = null;
    if (at < L.cancelBelow) return;
    this.cooldown = L.cooldown;
    const error = Math.max(0, lo - at, at - hi), perfect = error === 0;
    const kept = perfect ? 1 : L.keepBest + (L.keepWorst - L.keepBest) * Math.min(1, error / L.worstError);
    const pull = this.pull(t);
    t.streak++;
    t.run = perfect ? t.run + 1 : 0;
    const r = t.raft, before = t.left, full = r ? ropeKg(r.size) * r.stock * this.craneGain : C.raft.ropeKg;
    let total = 0, lost = 0;
    for (let n = pull; n > 0 && t.left > 0 && !(r && this.holdFull); n--) {
      const kg = r ? Math.min(full * kept, this.hold - this.cargoKg) : full * kept;
      t.left--;
      t.scores.push(kept);
      total += kg;
      lost += full - kg;
      if (r) {
        const price = Math.max(basePrice(r.size, 'depurator'), basePrice(r.size, 'cannery'));
        // sólo lo que se escapa por soltar mal, no lo que no cabe
        if (!perfect) this.note('spill', -full * (1 - kept) * price, this.place(r));
        // cosechar pronto sin contrato ni marea que lo pida: lo que habría dado cada mes de cuerda esperando a su punto
        if (r.size < C.cycle.depuratorFrom && !this.contract && !this.tide) this.note('early', Math.min(0, full * price - (r.size / C.cycle.bestFrom) * C.raft.ropeKg * r.stock * C.market.depuratorBest), this.place(r));
        if (r.bought) r.bought.gave += kg * price;
        this.stow(r, kg);
      }
    }
    t.score = mean(t.scores);
    this.events.push({ type: 'rope', kg: total, lost, perfect, job: !r, ropes: before - t.left, run: t.run });
    if (!t.left) {
      if (r) this.stats.harvests++;
      this.finishTask(t);
    } else if (r && this.holdFull) {
      this.events.push({ type: 'holdFull' });
      this.castOff();
    }
  }

  /** Una cuerda de la batea a la bodega. */
  private stow(r: Raft, kg: number) {
    this.learned.add('harvest');
    this.log.push({ size: r.size, kg });
    const zone = RAFTS[r.spot].zone, last = this.cargo[this.cargo.length - 1];
    if (last?.zone === zone && Math.abs(last.size - r.size) < 1 && this.time - last.time < 15) {
      last.size = (last.size * last.kg + r.size * kg) / (last.kg + kg);
      last.kg += kg;
      last.time = this.time;
    } else this.cargo.push({ zone, size: r.size, kg, time: this.time });
    r.ropes--;
    if (!r.ropes) Object.assign(r, { stage: 'empty', age: 0, size: 0, stock: 0, reinforced: 0, warned: false });
  }

  private finishTask(t: Task) {
    this.task = null;
    this.events.push({ type: 'taskDone', task: t.kind, score: t.score, job: !!t.job, raft: t.raft ? this.rafts.indexOf(t.raft) : -1 });
    if (t.job) {
      const money = t.job.pay * (C.jobs.minPay + (1 - C.jobs.minPay) * t.score);
      this.jobs = this.jobs.filter((j) => j !== t.job);
      this.stats.jobs++;
      this.stats.jobMoney += money;
      this.earn(money);
      this.events.push({ type: 'paid', money });
    } else if (t.kind !== 'sample' && t.kind !== 'reinforce' && t.kind !== 'collect') this.learned.add(t.kind);
    // recién vaciada, ofrece sembrar sin tener que volver a amarrar; con la muestra en la mano, decides allí mismo
    if (t.raft && (t.kind === 'harvest' || t.kind === 'sample')) this.moor(this.moored!);
    else this.castOff();
  }

  // --- navegación

  private move(dt: number, input: Input) {
    const b = this.boat, B = C.boat, still = !!this.moored;
    const throttle = still ? 0 : clamp(input.throttle, -1, 1);
    const punta = B.maxSpeed * (this.motor ? C.upgrades.motor.speed : 1);
    const top = punta * (1 - (1 - B.fullLoadFactor) * Math.min(1, this.cargoFill)) * (this.stormy ? C.storm.speedFactor : 1);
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
    // en el fin del mundo la corriente devuelve a casa; los topes de abajo ya sólo son un seguro
    const flow = still ? null : current(b.x, b.z, b.heading);
    if (flow) {
      b.x += flow.x * dt;
      b.z += flow.z * dt;
      b.heading += flow.turn * dt;
    }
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
