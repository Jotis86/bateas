import { CONFIG } from '../config';
import { BOUNDS, shore, shoreNormal } from './coast';
import { PORTS, ZONES, zoneDistance, type PortDef, type ZoneDef } from './places';
import { between, makeRng, shuffle, type Rng } from './rng';

// Reglas del juego. Nada de Three.js ni DOM: la usan igual el juego, los tests y los bots.

export interface Input {
  /** -1 atrás, 1 avante. */
  throttle: number;
  /** 1 a babor (izquierda), -1 a estribor. */
  turn: number;
  /** Acción pulsada: izar o vender. */
  action: boolean;
}

export interface Zone { def: ZoneDef; age: number; ropes: number }
export interface Port { def: PortDef; factor: number }
/** Lo sacado de un polígono en la misma visita y con la misma talla. */
export interface Lot { zone: number; age: number; kg: number; time: number }
export interface Lift { zone: number; t: number; lo: number; hi: number }

export type Spot = { kind: 'port'; index: number } | { kind: 'zone'; index: number } | null;

export type SimEvent =
  | { type: 'month'; month: number }
  | { type: 'rope'; zone: number; kg: number; lost: number; perfect: boolean }
  | { type: 'overflow'; kg: number }
  | { type: 'emptied'; zone: number }
  | { type: 'tooYoung'; zone: number }
  | { type: 'holdFull' }
  | { type: 'nothingToSell' }
  | { type: 'sold'; port: number; kg: number; money: number }
  | { type: 'bump' }
  | { type: 'finalWarning' }
  | { type: 'over'; unsoldKg: number };

const C = CONFIG;
export const DURATION = C.time.months * C.time.secondsPerMonth;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const ropeKg = (age: number) =>
  C.mussel.ropeKgMax * Math.pow(clamp(age, 0, C.mussel.maxAge) / C.mussel.maxAge, C.mussel.kgExponent);

/** €/kg antes de aplicar el factor del puerto. 0 si no da la talla. */
export function basePrice(age: number): number {
  const { minSellAge, maxAge, priceMin, priceMax } = C.mussel;
  if (age < minSellAge) return 0;
  return priceMin + ((priceMax - priceMin) * (Math.min(age, maxAge) - minSellAge)) / (maxAge - minSellAge);
}

export function rankFor(money: number): string {
  let name: string = C.ranks[0].name;
  for (const r of C.ranks) if (money >= r.min) name = r.name;
  return name;
}

export class Sim {
  time = 0;
  month = 0;
  over = false;
  money = 0;
  soldKg = 0;
  sales = 0;
  zones: Zone[];
  ports: Port[];
  cargo: Lot[] = [];
  lift: Lift | null = null;
  boat = { x: PORTS[0].x, z: PORTS[0].z, heading: Math.PI / 2, vx: 0, vz: 0 };
  readonly seed: number;

  private rng: Rng;
  private events: SimEvent[] = [];
  private wasAction = false;
  private cooldown = 0;
  private warned = false;
  private touching = false;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = makeRng(seed);
    const { startAgeMin, startAgeMax, ropesPerZone } = C.mussel;
    const ages = shuffle(this.rng, ZONES.map((_, i) => startAgeMin + ((startAgeMax - startAgeMin) * i) / (ZONES.length - 1)));
    this.zones = ZONES.map((def, i) => ({ def, age: ages[i], ropes: ropesPerZone }));
    this.ports = PORTS.map((def) => ({ def, factor: 1 }));
    this.rollPrices();
    // sale del muelle proa a la ría
    const [nx, nz] = shoreNormal(this.boat.x, this.boat.z);
    if (nx || nz) this.boat.heading = Math.atan2(-nz, nx);
  }

  get timeLeft() { return Math.max(0, DURATION - this.time); }
  get cargoKg() { return this.cargo.reduce((s, l) => s + l.kg, 0); }
  get cargoFill() { return this.cargoKg / C.boat.hold; }
  get speed() { return Math.hypot(this.boat.vx, this.boat.vz); }

  sellable(z: Zone) { return z.age >= C.mussel.minSellAge; }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Lo que pagaría un puerto ahora mismo por toda la bodega. */
  quote(port: number): number {
    return this.cargo.reduce((s, l) => s + l.kg * basePrice(l.age), 0) * this.ports[port].factor;
  }

  /** Puerto o polígono al alcance. Manda el más cercano, y lo que aún es cría va detrás de todo. */
  spot(): Spot {
    const { x, z } = this.boat;
    let best: Spot = null, m = Infinity;
    ZONES.forEach((d, index) => {
      const near = zoneDistance(d, x, z), q = this.sellable(this.zones[index]) ? near : near + 10;
      if (near <= C.lift.reach && q < m) { m = q; best = { kind: 'zone', index }; }
    });
    PORTS.forEach((p, index) => {
      const q = Math.hypot(p.x - x, p.z - z);
      if (q <= C.port.reach && q < m) { m = q; best = { kind: 'port', index }; }
    });
    return best;
  }

  step(dt: number, input: Input) {
    if (this.over) return;
    this.advanceTime(dt);
    if (this.over) return;
    this.act(dt, input.action);
    this.move(dt, input);
  }

  private advanceTime(dt: number) {
    dt = Math.min(dt, DURATION - this.time);
    this.time += dt;
    for (const z of this.zones) z.age = Math.min(C.mussel.maxAge, z.age + dt / C.time.secondsPerMonth);
    if (!this.warned && this.timeLeft <= C.time.finalWarning) {
      this.warned = true;
      this.events.push({ type: 'finalWarning' });
    }
    if (this.timeLeft <= 1e-6) {
      this.over = true;
      this.lift = null;
      this.events.push({ type: 'over', unsoldKg: this.cargoKg });
      return;
    }
    const month = Math.floor(this.time / C.time.secondsPerMonth);
    if (month !== this.month) {
      this.month = month;
      this.rollPrices();
      this.events.push({ type: 'month', month });
    }
  }

  private rollPrices() {
    for (const p of this.ports) p.factor = between(this.rng, C.port.factorMin, C.port.factorMax);
  }

  private act(dt: number, action: boolean) {
    const pressed = action && !this.wasAction;
    this.wasAction = action;
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.lift) {
      if (action) {
        this.lift.t += dt / C.lift.riseSeconds;
        if (this.lift.t >= 1) this.finishLift(1);
      } else this.finishLift(this.lift.t);
      return;
    }
    if (!pressed || this.cooldown > 0) return;

    const spot = this.spot();
    if (spot?.kind === 'port') this.sell(spot.index);
    else if (spot?.kind === 'zone') this.startLift(spot.index);
  }

  private startLift(index: number) {
    if (!this.sellable(this.zones[index])) this.events.push({ type: 'tooYoung', zone: index });
    else if (this.cargoKg >= C.boat.hold - 1) this.events.push({ type: 'holdFull' });
    else {
      const c = between(this.rng, C.lift.goodCenterMin, C.lift.goodCenterMax);
      this.lift = { zone: index, t: 0, lo: c - C.lift.goodWidth / 2, hi: c + C.lift.goodWidth / 2 };
    }
  }

  private finishLift(t: number) {
    const { zone: index, lo, hi } = this.lift!;
    this.lift = null;
    if (t < C.lift.cancelBelow) return;
    this.cooldown = C.lift.cooldown;
    const zone = this.zones[index], full = ropeKg(zone.age);
    const error = Math.max(0, lo - t, t - hi), perfect = error === 0;
    const { keepBest, keepWorst, worstError } = C.lift;
    const kept = perfect ? full : full * (keepBest + (keepWorst - keepBest) * Math.min(1, error / worstError));
    const kg = Math.min(kept, C.boat.hold - this.cargoKg);

    const last = this.cargo[this.cargo.length - 1];
    if (last && last.zone === index && this.time - last.time < C.time.secondsPerMonth) {
      last.age = (last.age * last.kg + zone.age * kg) / (last.kg + kg);
      last.kg += kg;
      last.time = this.time;
    } else this.cargo.push({ zone: index, age: zone.age, kg, time: this.time });
    this.events.push({ type: 'rope', zone: index, kg, lost: full - kept, perfect });
    if (kept - kg > 1) this.events.push({ type: 'overflow', kg: kept - kg });

    if (--zone.ropes === 0) {
      zone.ropes = C.mussel.ropesPerZone;
      zone.age = 0;
      this.events.push({ type: 'emptied', zone: index });
    }
  }

  private sell(port: number) {
    if (!this.cargo.length) {
      this.events.push({ type: 'nothingToSell' });
      return;
    }
    const money = this.quote(port), kg = this.cargoKg;
    this.money += money;
    this.soldKg += kg;
    this.sales++;
    this.cargo = [];
    this.events.push({ type: 'sold', port, kg, money });
  }

  private move(dt: number, input: Input) {
    const b = this.boat, B = C.boat;
    const throttle = this.lift ? 0 : clamp(input.throttle, -1, 1);
    let top = B.maxSpeed * (1 - (1 - B.fullLoadFactor) * Math.min(1, this.cargoKg / B.hold));
    if (ZONES.some((d) => zoneDistance(d, b.x, b.z) === 0)) top *= B.insideZoneFactor;
    const target = throttle * top * (throttle < 0 ? B.reverseFactor : 1);

    let fx = Math.cos(b.heading), fz = -Math.sin(b.heading);
    let along = b.vx * fx + b.vz * fz, side = -b.vx * fz + b.vz * fx;
    if (!this.lift) {
      const grip = Math.max(B.minTurnFactor, Math.min(1, Math.abs(along) / (B.maxSpeed * 0.5)));
      b.heading += clamp(input.turn, -1, 1) * B.turnRate * grip * (along < -0.05 ? -1 : 1) * dt;
    }
    along += (target - along) * (1 - Math.exp(-(this.lift ? B.brakeWhenLifting : B.accel) * dt));
    side *= Math.exp(-B.lateralGrip * dt);
    b.vx = along * fx - side * fz;
    b.vz = along * fz + side * fx;

    b.x = clamp(b.x + b.vx * dt, BOUNDS.west + 0.3, BOUNDS.east - 0.3);
    b.z = clamp(b.z + b.vz * dt, BOUNDS.north + 0.3, BOUNDS.south - 0.3);

    // La costa empuja hacia fuera y sólo frena lo que va contra ella: se resbala, no se engancha.
    let hit = false;
    for (let i = 0; i < 3; i++) {
      const d = shore(b.x, b.z);
      if (d >= B.radius) break;
      const [nx, nz] = shoreNormal(b.x, b.z);
      b.x += nx * (B.radius - d);
      b.z += nz * (B.radius - d);
      const into = b.vx * nx + b.vz * nz;
      if (into < 0) {
        if (into < -0.35) hit = true;
        b.vx -= into * nx;
        b.vz -= into * nz;
      }
    }
    if (hit && !this.touching) this.events.push({ type: 'bump' });
    this.touching = hit;
  }
}
