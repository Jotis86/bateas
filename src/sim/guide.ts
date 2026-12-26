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
    const r = rafts[1].stage === 'empty' ? rafts[1] : can('sow');
    if (r) return at(r, `Siembra tu batea vacía de ${zoneOf(r)}`, true);
  }
  if (!learned.has('split')) {
    const r = can('split');
    if (r) return at(r, `Desdobla la cría de ${zoneOf(r)}: ya va apretada`, true);
  }

  // libre: lo que más pierdes si no lo haces
  if (sim.cargoFill > 0.7) return port('Bodega cargada: a vender');
  const late = rafts.find((r) => r.stage !== 'empty' && r.size >= cycle.bestFrom + 1);
  if (late) return at(late, `Cosecha en ${zoneOf(late)} antes de que se desprenda`);
  const split = can('split');
  if (split) return at(split, `Desdobla en ${zoneOf(split)}`);
  const ripe = rafts.find((r) => r.stage !== 'empty' && r.size >= cycle.bestFrom);
  if (ripe) return at(ripe, `Cosecha en ${zoneOf(ripe)}: está en su mejor momento`);
  const empty = can('sow');
  if (empty) return at(empty, `Siembra en ${zoneOf(empty)}: vacía no da nada`);
  if (sim.cargo.length) return port('Vende lo que llevas a bordo');
  const cost = Math.min(...(['motor', 'hold', 'raft'] as const).map((u) => sim.upgradeCost(u) ?? Infinity));
  if (sim.money >= cost + CONFIG.raft.seedCost && sim.timeLeft > 6 * CONFIG.time.secondsPerMonth) return port('Tienes cuartos: mira las mejoras en puerto');
  return job() ?? port('Pasa por puerto a ver los precios');
}
