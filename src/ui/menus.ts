import { CONFIG as C } from '../config';
import { PORTS, RAFTS, ZONES } from '../sim/places';
import { basePrice, ropeKg, type Buyer, type Raft, type Sim, type TaskKind } from '../sim/sim';
import { eur, eurKg, months, plain, tons } from './format';

// Contenido de los menús de amarre y de puerto. Sin DOM: sólo texto y acciones.

export interface Option { label: string; detail: string; run?: () => void; /** Cierra el menú al elegirla. */ closes?: boolean }
export interface Menu { title: string; text: string; options: Option[] }

export const zoneName = (spot: number) => ZONES[RAFTS[spot].zone].name;
export const TASK: Record<TaskKind, string> = { sow: 'Sembrar', split: 'Desdoblar', harvest: 'Cosechar' };

export function raftState(r: Raft): string {
  if (r.stage === 'empty') return 'vacía';
  const m = months(r.size);
  if (r.stage === 'cria') return r.age < C.cycle.splitFrom ? `cría de ${m}` : r.age < C.cycle.splitLate ? `${m}, toca desdoblar` : `${m}, sin desdoblar`;
  if (r.size >= C.cycle.bestTo) return `${m}, se desprende`;
  if (r.size >= C.cycle.bestFrom) return `${m}, en su punto`;
  if (r.size >= C.cycle.depuratorFrom) return `${m}, vale para la depuradora`;
  if (r.size >= C.cycle.canneryFrom) return `${m}, vale para la conservera`;
  return `${m}, creciendo`;
}

const bestPrice = (size: number) => Math.max(basePrice(size, 'depurator'), basePrice(size, 'cannery'));
/** Una batea entera, bien llevada, en su mejor momento. */
const fullValue = () => C.raft.ropes * ropeKg(C.cycle.bestFrom) * bestPrice(C.cycle.bestFrom);

export function raftMenu(sim: Sim, r: Raft): Menu {
  const options: Option[] = [];
  for (const k of sim.tasksFor(r)) {
    let detail = '';
    if (k === 'sow') detail = `Cuesta ${eur(C.raft.seedCost)}. En ${C.cycle.bestFrom} meses, unos ${eur(fullValue())}`;
    if (k === 'split') detail = `Protege unos ${eur(fullValue() * r.stock)} de cosecha`;
    if (k === 'harvest') {
      const kg = Math.min(sim.hold - sim.cargoKg, r.ropes * ropeKg(r.size) * r.stock);
      detail = sim.holdFull ? 'Bodega llena: vende antes' : `Caben ${tons(kg)}, unos ${eur(kg * bestPrice(r.size))}`;
      if (r.size < C.cycle.bestFrom) detail += `. Si esperas a los ${C.cycle.bestFrom} meses, valdrá más`;
    }
    options.push({ label: TASK[k], detail, closes: true, run: k === 'harvest' && sim.holdFull ? undefined : () => sim.startTask(k) });
  }
  let text = `Tu batea: ${raftState(r)}.`;
  if (r.stage !== 'empty') text += ` Quedan ${r.ropes} cuerdas, al ${Math.round(r.stock * 100)} %.`;
  if (!options.length) text += r.stage === 'cria' ? ` Se podrá desdoblar a los ${C.cycle.splitFrom} meses.` : ` La conservera lo acepta desde los ${C.cycle.canneryFrom} meses.`;
  options.push({ label: 'Soltar amarras', detail: '', closes: true, run: () => sim.castOff() });
  return { title: zoneName(r.spot), text, options };
}

export function jobMenu(sim: Sim, id: number): Menu {
  const j = sim.jobs.find((q) => q.id === id)!;
  const verb = { sow: 'sembrar', split: 'desdoblar', harvest: `izar ${C.jobs.ropes} cuerdas` }[j.task];
  return {
    title: `Vecina de ${zoneName(j.spot)}`,
    text: `Te pide ayuda para ${verb}.`,
    options: [
      { label: TASK[j.task], detail: `Hasta ${eur(j.pay)} si lo haces bien`, closes: true, run: () => sim.startTask(j.task) },
      { label: 'Otro día', detail: '', closes: true, run: () => sim.castOff() },
    ],
  };
}

export function portMenu(sim: Sim, port: number): Menu {
  const options: Option[] = [], cargo = sim.cargoKg;
  const buyer = (b: Buyer, name: string, from: number) => {
    const q = sim.quote(port, b);
    const elsewhere = sim.ports.map((_, i) => ({ i, money: sim.quote(i, b).money })).sort((x, y) => y.money - x.money)[0];
    const tip = q.kg && elsewhere.i !== port && elsewhere.money > q.money * 1.05 ? `. En ${PORTS[elsewhere.i].name} dan ${eur(elsewhere.money)}` : '';
    options.push(q.kg > 0
      ? { label: `Vender a la ${name}: ${eur(q.money)}`, detail: `Se lleva ${tons(q.kg)}${tip}`, run: () => sim.sellTo(b) }
      : { label: `Vender a la ${name}`, detail: cargo > 1 ? `Lo quiere de ${from} meses o más` : `Paga ${eurKg(sim.price(port, b, C.cycle.bestFrom))}. No llevas nada` });
  };
  buyer('depurator', 'depuradora', C.cycle.depuratorFrom);
  buyer('cannery', 'conservera', C.cycle.canneryFrom);
  const upgrade = (u: 'motor' | 'hold' | 'raft', label: string, detail: string) => {
    const cost = sim.upgradeCost(u);
    if (cost === null) return;
    const ok = sim.money >= cost;
    options.push({ label: `${label}: ${eur(cost)}`, detail: ok ? detail : `${detail}. Te faltan ${eur(cost - sim.money)}`, run: ok ? () => sim.buy(u) : undefined });
  };
  upgrade('motor', 'Motor nuevo', `Un ${Math.round((C.upgrades.motor.speed - 1) * 100)} % más de velocidad`);
  upgrade('hold', 'Bodega grande', `De ${plain(C.boat.hold / 1000)} a ${C.upgrades.hold.hold / 1000} t: una batea entera en un viaje`);
  upgrade('raft', `Otra batea en ${sim.nextRaftZone}`, 'Viene vacía: tendrás que sembrarla');
  options.push({ label: 'Dormir hasta el mes que viene', detail: 'El mejillón crece y cambian los precios', closes: true, run: () => { sim.skipMonth(); sim.castOff(); } });
  options.push({ label: 'Zarpar', detail: '', closes: true, run: () => sim.castOff() });
  return { title: `Puerto de ${PORTS[port].name}`, text: `Tienes ${eur(sim.money)}${sim.debt ? ` y debes ${eur(sim.debt)}` : ''}. Aquí el reloj no corre.`, options };
}
