import { CONFIG } from '../config';
import { PORTS, RAFTS, ZONES } from './places';
import type { Raft, Sim, TaskKind } from './sim';

/** Siempre hay un objetivo: primero el guion de los meses guiados y luego lo más urgente. */
export interface Objective { text: string; x: number; z: number; guided: boolean }

const zoneOf = (r: Raft) => ZONES[RAFTS[r.spot].zone].name;

export function objective(sim: Sim): Objective {
  const { cycle } = CONFIG, { learned, stats, rafts } = sim;
  const at = (r: Raft, text: string, guided = false): Objective => ({ text, x: RAFTS[r.spot].x, z: RAFTS[r.spot].z, guided });
  const port = (text: string, guided = false): Objective => {
    const p = PORTS.reduce((a, q) => (Math.hypot(q.x - sim.boat.x, q.z - sim.boat.z) < Math.hypot(a.x - sim.boat.x, a.z - sim.boat.z) ? q : a));
    return { text, x: p.x, z: p.z, guided };
  };
  const can = (k: TaskKind) => rafts.find((r) => sim.tasksFor(r).includes(k));
  const job = () => {
    const j = sim.jobs.reduce<(typeof sim.jobs)[0] | null>((a, q) => {
      const d = (o: typeof q) => Math.hypot(RAFTS[o.spot].x - sim.boat.x, RAFTS[o.spot].z - sim.boat.z);
      return !a || d(q) < d(a) ? q : a;
    }, null);
    return j && { text: `Gánate un jornal con la vecina de ${ZONES[RAFTS[j.spot].zone].name}`, x: RAFTS[j.spot].x, z: RAFTS[j.spot].z, guided: false };
  };

  // guion: cosechar, vender, sembrar, desdoblar
  if (!learned.has('harvest') && !stats.sales) return at(rafts[0], `Cosecha tu batea de ${zoneOf(rafts[0])}: ya está lista`, true);
  if (!stats.sales) return port('Lleva el mejillón a puerto y véndelo', true);
  if (!learned.has('sow')) {
    const more = !sim.unlocked('sow') && (sim.cargo.length ? null : rafts.find((r) => sim.tasksFor(r).includes('harvest')));
    if (sim.cargo.length) return port('Vende lo que llevas a bordo', true);
    if (more) return at(more, `Vuelve a ${zoneOf(more)}: quedan cuerdas por izar`, true);
    const c = sim.unlocked('sow') ? null : can('collect');
    if (c) return at(c, `Saca cría del colector de ${zoneOf(c)}`, true);
    if (!sim.unlocked('sow')) return port('La cría llega el mes que viene: duerme en puerto', true);
    const r = rafts[1].stage === 'empty' ? rafts[1] : can('sow');
    if (r) return at(r, `Siembra tu batea vacía de ${zoneOf(r)}`, true);
  }
  if (!learned.has('split')) {
    const r = can('split');
    const e = can('sow') ?? can('collect');
    if (!r && e) return at(e, e.stage === 'empty' && sim.tasksFor(e).includes('sow') ? `Siembra en ${zoneOf(e)}` : `Saca cría del colector de ${zoneOf(e)}`, true);
    if (r) return at(r, `Desdobla la cría de ${zoneOf(r)}: ya va apretada`, true);
  }

  // imprevistos: tienen hora
  const near = (l: Raft[]) => l.reduce<Raft | null>((a, r) => {
    const d = (q: Raft) => Math.hypot(RAFTS[q.spot].x - sim.boat.x, RAFTS[q.spot].z - sim.boat.z);
    return !a || d(r) < d(a) ? r : a;
  }, null);
  const loose = near(rafts.filter((r) => sim.tasksFor(r).includes('reinforce')));
  if (loose) return at(loose, `Refuerza ${zoneOf(loose)} antes del temporal`);
  // aviso dudoso con mejillón en juego: la muestra dice si correr o no
  const doubt = sim.tide && !sim.sampled && sim.time < sim.tide.start - 6 && Math.abs(sim.tideChance - 0.55) < 0.22 && rafts.some((r) => r.size >= cycle.canneryFrom);
  const test = doubt ? near(rafts.filter((r) => sim.tasksFor(r).includes('sample'))) : null;
  if (test) return at(test, `Aviso dudoso: toma muestra en ${zoneOf(test)}`);
  const risky = sim.holdFull ? null : near(rafts.filter((r) => r.size >= cycle.depuratorFrom && sim.tasksFor(r).includes('harvest') && sim.zoneRisk(RAFTS[r.spot].zone) > 0.6));
  if (risky) return at(risky, `Cosecha en ${zoneOf(risky)} antes de que lo cierren`);
  const c = sim.contract;
  if (c) {
    const need = c.kg - c.delivered - sim.contractKg();
    const fits = need > 1 && !sim.holdFull ? near(rafts.filter((r) => sim.fits(r.size) && sim.tasksFor(r).includes('harvest'))) : null;
    if (fits) return at(fits, `Cosecha en ${zoneOf(fits)} para el contrato`);
    if (sim.contractKg() > 1) return { text: `Entrega el contrato en ${PORTS[c.port].name}`, x: PORTS[c.port].x, z: PORTS[c.port].z, guided: false };
  }

  // libre: lo que más pierdes si no lo haces
  if (sim.cargoFill > 0.7) return port('Bodega cargada: a vender');
  const late = rafts.find((r) => r.stage !== 'empty' && r.size >= cycle.bestFrom + 1 && sim.tasksFor(r).includes('harvest'));
  if (late) return at(late, `Cosecha en ${zoneOf(late)} antes de que se desprenda`);
  const split = can('split');
  if (split) return at(split, `Desdobla en ${zoneOf(split)}`);
  const ripe = rafts.find((r) => r.size >= cycle.bestFrom && sim.tasksFor(r).includes('harvest'));
  if (ripe) return at(ripe, `Cosecha en ${zoneOf(ripe)}: está en su mejor momento`);
  const empty = can('sow');
  if (empty) return at(empty, `Siembra en ${zoneOf(empty)}: vacía no da nada`);
  if (sim.cargo.length) return port('Vende lo que llevas a bordo');
  const collector = can('collect');
  if (collector) return at(collector, `Saca cría del colector de ${zoneOf(collector)}`);
  if (sim.offer) return port(`La conservera ofrece contrato: míralo en puerto`);
  const cost = !sim.unlocked('upgrades') ? Infinity : Math.min(...(['motor', 'hold', 'raft', 'crane'] as const).map((u) => sim.upgradeCost(u) ?? Infinity));
  if (sim.money >= cost + CONFIG.raft.seedCost && sim.timeLeft > 6 * CONFIG.time.secondsPerMonth) return port('Tienes cuartos: mira las mejoras en puerto');
  return job() ?? port('Nada urgente: puedes dormir en puerto');
}
