import { CONFIG } from '../config';
import { PORTS, RAFTS, ZONES } from './places';
import type { Raft, Sim, TaskKind } from './sim';

/** Siempre hay un objetivo: primero el guion de los meses guiados y luego lo más urgente. */
export interface Objective { text: string; /** Por qué, en pocas palabras. */ why: string; x: number; z: number; guided: boolean }

const zoneOf = (r: Raft) => ZONES[RAFTS[r.spot].zone].name;

export function objective(sim: Sim): Objective {
  const { cycle } = CONFIG, { learned, stats, rafts } = sim;
  const at = (r: Raft, text: string, why: string, guided = false): Objective => ({ text, why, x: RAFTS[r.spot].x, z: RAFTS[r.spot].z, guided });
  const port = (text: string, why: string, guided = false): Objective => {
    const p = PORTS.reduce((a, q) => (Math.hypot(q.x - sim.boat.x, q.z - sim.boat.z) < Math.hypot(a.x - sim.boat.x, a.z - sim.boat.z) ? q : a));
    return { text, why, x: p.x, z: p.z, guided };
  };
  const can = (k: TaskKind) => rafts.find((r) => sim.tasksFor(r).includes(k));
  const job = () => {
    const j = sim.jobs.reduce<(typeof sim.jobs)[0] | null>((a, q) => {
      const d = (o: typeof q) => Math.hypot(RAFTS[o.spot].x - sim.boat.x, RAFTS[o.spot].z - sim.boat.z);
      return !a || d(q) < d(a) ? q : a;
    }, null);
    return j && { text: `Ayuda a la vecina de ${ZONES[RAFTS[j.spot].zone].name}`, why: 'Lo tuyo puede esperar y ella paga hoy', x: RAFTS[j.spot].x, z: RAFTS[j.spot].z, guided: false };
  };

  // guion: cosechar, vender, sembrar, desdoblar
  if (!learned.has('harvest') && !stats.sales) return at(rafts[0], `Cosecha tu batea de ${zoneOf(rafts[0])}`, 'Está en su punto y necesitas cuartos', true);
  if (!stats.sales) return port('Vende el mejillón en puerto', 'Hasta que no lo vendes no es dinero', true);
  if (!learned.has('sow')) {
    const more = !sim.unlocked('sow') && (sim.cargo.length ? null : rafts.find((r) => sim.tasksFor(r).includes('harvest')));
    if (sim.cargo.length) return port('Vende lo que llevas a bordo', 'Con eso pagas la cría', true);
    if (more) return at(more, `Vuelve a ${zoneOf(more)}`, 'Quedan cuerdas por izar', true);
    const c = sim.unlocked('sow') ? null : can('collect');
    if (c) return at(c, `Saca cría del colector de ${zoneOf(c)}`, 'Te ahorra comprarla al sembrar', true);
    if (!sim.unlocked('sow')) return port('Duerme en puerto', 'La cría para sembrar llega el mes que viene', true);
    const r = rafts[1].stage === 'empty' ? rafts[1] : can('sow');
    if (r) return at(r, `Siembra tu batea de ${zoneOf(r)}`, 'Vacía no da nada', true);
  }
  if (!learned.has('split')) {
    const r = can('split');
    const e = can('sow') ?? can('collect');
    if (!r && e) return at(e, e.stage === 'empty' && sim.tasksFor(e).includes('sow') ? `Siembra en ${zoneOf(e)}` : `Saca cría del colector de ${zoneOf(e)}`, e.stage === 'empty' ? 'Vacía no da nada' : 'Te ahorra comprarla al sembrar', true);
    if (r) return at(r, `Desdobla la cría de ${zoneOf(r)}`, 'Va apretada: así ni crece ni aguanta', true);
  }

  // al final sólo cuenta lo vendido, y la mitad de lo que quede en el agua
  if (sim.timeLeft <= CONFIG.time.finalWarning) {
    if (sim.cargo.length) return port('Vende ya en puerto', 'Se acaba: lo que lleves a bordo no cuenta');
    const last = sim.timeLeft > 12 && !sim.holdFull ? rafts.find((r) => r.size >= cycle.bestFrom - 1 && sim.tasksFor(r).includes('harvest')) : null;
    return last ? at(last, `Último viaje: ${zoneOf(last)}`, 'En el agua vale la mitad') : port('Acaba en puerto', 'Ya no da tiempo a más. Buena campaña');
  }

  // imprevistos: tienen hora
  const near = (l: Raft[]) => l.reduce<Raft | null>((a, r) => {
    const d = (q: Raft) => Math.hypot(RAFTS[q.spot].x - sim.boat.x, RAFTS[q.spot].z - sim.boat.z);
    return !a || d(r) < d(a) ? r : a;
  }, null);
  const loose = near(rafts.filter((r) => sim.tasksFor(r).includes('reinforce')));
  if (loose) return at(loose, `Refuerza ${zoneOf(loose)}`, `Viene temporal y perderías ${sim.stormLoss(loose)} cuerdas`);
  // aviso dudoso con mejillón en juego: la muestra dice si correr o no
  const doubt = sim.tide && !sim.sampled && sim.time < sim.tide.start - 6 && Math.abs(sim.tideChance - 0.55) < 0.22 && rafts.some((r) => r.size >= cycle.canneryFrom);
  const test = doubt ? near(rafts.filter((r) => sim.tasksFor(r).includes('sample'))) : null;
  if (test) return at(test, `Toma muestra en ${zoneOf(test)}`, 'El aviso es dudoso: sabrás si correr o no');
  const risky = sim.holdFull ? null : near(rafts.filter((r) => r.size >= cycle.depuratorFrom && sim.tasksFor(r).includes('harvest') && sim.zoneRisk(RAFTS[r.spot].zone) > 0.6));
  if (risky) return at(risky, `Cosecha en ${zoneOf(risky)}`, 'La marea roja puede cerrarlo');
  const c = sim.contract;
  if (c) {
    const need = c.kg - c.delivered - sim.contractKg();
    const fits = need > 1 && !sim.holdFull ? near(rafts.filter((r) => sim.fits(r.size) && sim.tasksFor(r).includes('harvest'))) : null;
    if (fits) return at(fits, `Cosecha en ${zoneOf(fits)}`, `Vale para el contrato: faltan ${(need / 1000).toFixed(1).replace('.', ',')} t`);
    if (sim.contractKg() > 1) return { text: `Entrega el contrato en ${PORTS[c.port].name}`, why: 'Fuera de plazo no hay prima', x: PORTS[c.port].x, z: PORTS[c.port].z, guided: false };
  }

  // libre: lo que más pierdes si no lo haces
  if (sim.cargoFill > 0.7) return port('Vende en puerto', 'Vas con la bodega cargada, y más despacio');
  const late = rafts.find((r) => r.stage !== 'empty' && r.size >= cycle.bestFrom + 1 && sim.tasksFor(r).includes('harvest'));
  if (late) return at(late, `Cosecha en ${zoneOf(late)}`, 'Pasado de meses, se desprende');
  const split = can('split');
  if (split) return at(split, `Desdobla en ${zoneOf(split)}`, 'Va apretada: así ni crece ni aguanta');
  const ripe = rafts.find((r) => r.size >= cycle.bestFrom && sim.tasksFor(r).includes('harvest'));
  if (ripe) return at(ripe, `Cosecha en ${zoneOf(ripe)}`, 'Está en su mejor momento');
  const empty = can('sow');
  if (empty) return at(empty, `Siembra en ${zoneOf(empty)}`, 'Vacía no da nada');
  if (sim.cargo.length) return port('Vende lo que llevas a bordo', 'No hay nada más urgente');
  const collector = can('collect');
  if (collector) return at(collector, `Saca cría del colector de ${zoneOf(collector)}`, 'Te ahorra comprarla al sembrar');
  if (sim.offer) return port('Mira el contrato en puerto', 'La conservera paga prima si llegas a tiempo');
  const cost = !sim.unlocked('upgrades') ? Infinity : Math.min(...(['motor', 'hold', 'raft', 'crane'] as const).map((u) => sim.upgradeCost(u) ?? Infinity));
  if (sim.money >= cost + CONFIG.raft.seedCost && sim.timeLeft > 6 * CONFIG.time.secondsPerMonth) return port('Mira las mejoras en puerto', 'Tienes cuartos y meses para amortizarlas');
  return job() ?? port('Duerme en puerto', 'Nada urgente: que crezca el mejillón');
}
