import { CONFIG as C } from '../config';
import { PORTS, RAFTS, ZONES } from '../sim/places';
import { basePrice, ropeKg, type Buyer, type Contract, type CrewTask, type Raft, type Risk, type Sim, type TaskKind, type Upgrade, type Variant } from '../sim/sim';
import { eur, eurKg, months, plain, tons } from './format';

// Contenido de los menús de amarre y de puerto. Sin DOM: sólo texto y acciones.

export interface Option { label: string; detail: string; run?: () => void; /** Cierra el menú al elegirla. */ closes?: boolean; /** La que se espera que elijas: va en dorado. */ main?: boolean }
export interface Menu {
  title: string; text: string; options: Option[];
  /** Letra pequeña al pie. */
  foot?: string;
  /** Contenido propio entre el texto y las opciones. */
  extra?: HTMLElement;
  /** Clase del panel. */
  cls?: string;
  /** Opción de Escape: la última, o ninguna con -1. */
  esc?: number;
  /** Franja de peligro bajo el texto. */ alert?: string; /** Opción marcada al abrir; si falta, la primera. */ start?: number;
}

export const zoneName = (spot: number) => ZONES[RAFTS[spot].zone].name;
export const TASK: Record<TaskKind, string> = { sow: 'Sembrar', split: 'Desdoblar', harvest: 'Cosechar', sample: 'Tomar muestra', reinforce: 'Reforzar', collect: 'Sacar cría' };
export const RISK: Record<Risk, string> = { low: 'riesgo bajo', medium: 'riesgo medio', high: 'riesgo alto' };
export const VARIANT: Record<Variant, string> = { normal: '', rush: 'con prisa', heavy: 'muy cargadas', rough: 'mala mar' };
export const percent = (v: number) => `${Math.round(v * 100)}\u00a0%`;
/** Lo que se pide, para quién y hasta cuándo. */
export const contractText = (c: Contract, sim: Sim) => {
  const m = Math.max(1, Math.ceil((c.until - sim.time) / C.time.secondsPerMonth));
  return `${tons(c.kg)} de ${C.contract.sizeFrom} a ${C.contract.sizeTo} meses en ${PORTS[c.port].name}, en ${m} ${m === 1 ? 'mes' : 'meses'}. Prima de ${eur(c.bonus)}`;
};
export type Page = 'main' | 'upgrades' | 'crew';

export function raftState(r: Raft): string {
  if (r.stage === 'empty') return 'vacía';
  const m = months(r.size);
  if (r.size < 1) return 'recién sembrada';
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
    if (k === 'sow') detail = `${sim.seedPrice ? `Cuesta ${eur(sim.seedPrice)}` : 'Gratis, con la cría que sacaste'}. En ${C.cycle.bestFrom} meses, unos ${eur(fullValue())}`;
    if (k === 'split') detail = `Protege unos ${eur(fullValue() * r.stock)} de cosecha`;
    if (k === 'harvest') {
      const kg = Math.min(sim.hold - sim.cargoKg, r.ropes * ropeKg(r.size) * r.stock * sim.craneGain);
      detail = sim.holdFull ? 'Bodega llena: vende antes' : `Caben ${tons(kg)}, unos ${eur(kg * bestPrice(r.size))}`;
      if (sim.contract && sim.fits(r.size)) detail += '. Vale para el contrato';
      // lo que cuesta la impaciencia, en euros y a la vista
      if (r.size < C.cycle.bestFrom) detail += `. La batea vale ahora ${eur(sim.raftValue(r))}; a los ${C.cycle.bestFrom} meses, ${eur(sim.raftValue(r, C.cycle.bestFrom))}`;
    }
    if (k === 'collect') detail = `Ahorra hasta ${eur(C.raft.seedCost * C.collect.sowings)} al sembrar`;
    if (k === 'sample') detail = `${eur(C.sample.cost)}. Ahora dan un ${percent(sim.tideChance)}: sabrás si va en serio y hasta dónde llega. Si cierran, los tuyos reabren antes`;
    if (k === 'reinforce') detail = `Cuesta ${eur(C.storm.reinforceCost)}. Sin reforzar perderás ${sim.stormLoss(r)} de ${r.ropes} cuerdas`;
    options.push({ label: TASK[k], detail, closes: true, run: k === 'harvest' && sim.holdFull ? undefined : () => sim.startTask(k) });
  }
  const zone = RAFTS[r.spot].zone, risk = sim.zoneRisk(zone);
  if (sim.closed[zone] && r.size >= C.cycle.canneryFrom) options.push({ label: TASK.harvest, detail: 'Polígono cerrado. Reabrirá cuando los análisis salgan limpios' });
  let text = `Tu batea: ${raftState(r)}.`;
  if (r.stage !== 'empty') text += ` Quedan ${r.ropes} cuerdas, al ${Math.round(r.stock * 100)} %.`;
  if (sim.closed[zone]) text += ' Polígono cerrado por marea roja.';
  else if (risk > 0) text += ` Riesgo de cierre: ${percent(risk)}.`;
  if (r.reinforced) text += ' Cuerdas reforzadas.';
  if (!options.length) text += r.stage === 'empty' ? ' La cría llega el mes que viene.' : r.stage === 'cria' ? ` Se podrá desdoblar a los ${C.cycle.splitFrom} meses.` : ` La conservera lo acepta desde los ${C.cycle.canneryFrom} meses.`;
  options.push({ label: 'Soltar amarras', detail: '', closes: true, run: () => sim.castOff() });
  return { title: zoneName(r.spot), text, options };
}

export function jobMenu(sim: Sim, id: number): Menu {
  const j = sim.jobs.find((q) => q.id === id)!;
  const verb = { sow: 'sembrar', split: 'desdoblar', harvest: `izar ${C.jobs.ropes} cuerdas` }[j.task];
  return {
    title: `Vecina de ${zoneName(j.spot)}`,
    text: `Te pide ayuda para ${verb}.${{ normal: '', rush: ' Tiene prisa y lo paga.', heavy: ' Van muy cargadas: suben rápido y hay menos margen.', rough: ' Ahí hay mala mar: las marcas no se están quietas.' }[j.variant]}`,
    options: [
      { label: TASK[j.task], detail: `Hasta ${eur(j.pay)} si lo haces bien`, closes: true, run: () => sim.startTask(j.task) },
      { label: 'Otro día', detail: '', closes: true, run: () => sim.castOff() },
    ],
  };
}

/** Lotes a bordo con su polígono y su riesgo. */
export const lotText = (sim: Sim) => sim.cargo.map((l) => `${ZONES[l.zone].name}: ${tons(l.kg)} de ${months(l.size)}, ${RISK[sim.riskLevel(sim.lotRisk(l))]}`);

/** Bodega, en el mar: ver los lotes y tirar alguno. */
export function holdMenu(sim: Sim, close: () => void): Menu {
  const risk = sim.rejectRisk(), lines = lotText(sim);
  return {
    title: 'Bodega',
    text: sim.cargo.length ? `Si el análisis sale mal, se pierde todo. Ahora mismo, ${RISK[sim.riskLevel(risk)]} (${percent(risk)}).` : 'Vacía. Ni un berberecho.',
    options: [
      ...sim.cargo.map((_, i) => ({ label: `Tirar por la borda: ${tons(sim.cargo[i].kg)}`, detail: lines[i], run: () => sim.dump(i) })),
      { label: 'Volver', detail: '', closes: true, run: close },
    ],
  };
}

export function portMenu(sim: Sim, port: number, page: Page, go: (p: Page) => void, share?: () => void): Menu {
  const options: Option[] = [], cargo = sim.cargoKg, title = `Puerto de ${PORTS[port].name}`;
  const back = { label: 'Volver', detail: '', run: () => go('main') };
  if (page === 'crew') {
    const list: [CrewTask, string][] = [['harvest', 'Además, zona verde más ancha al izar'], ['split', 'Además, más margen en cada corte'], ['sow', 'Además, más margen en cada nudo'], ['reinforce', 'Además, más margen al reforzar']];
    const can = !!sim.crew || sim.money >= C.upgrades.crew.cost;
    for (const [k, detail] of list) options.push({ label: TASK[k], detail: sim.crew === k ? 'Ya está en ello' : detail, run: can && sim.crew !== k ? () => { sim.hire(k); go('main'); } : undefined });
    return { title: 'Marinero', text: sim.crew ? 'Te hace parte de cada tarea. Cambiarle la especialidad es gratis.' : `Acorta todas tus tareas: iza una cuerda más por tirón y da parte de los nudos y cortes. Elige en qué se esmera. Cuesta ${eur(C.upgrades.crew.cost)}, una sola vez.${can ? '' : ` Te faltan ${eur(C.upgrades.crew.cost - sim.money)}.`}`, options: [...options, back] };
  }
  if (page === 'upgrades') {
    const upgrade = (u: Upgrade, label: string, detail: string) => {
      const cost = sim.upgradeCost(u);
      if (cost === null) return;
      const ok = sim.money >= cost;
      options.push({ label: `${label}: ${eur(cost)}`, detail: ok ? detail : `${detail}. Te faltan ${eur(cost - sim.money)}`, run: ok ? () => sim.buy(u) : undefined });
    };
    upgrade('motor', 'Motor nuevo', `Un ${Math.round((C.upgrades.motor.speed - 1) * 100)} % más de velocidad`);
    upgrade('hold', 'Bodega grande', `De ${plain(C.boat.hold / 1000)} a ${C.upgrades.hold.hold / 1000} t: una batea entera en un viaje`);
    upgrade('crane', 'Grúa', `Una cuerda más por tirón y ${percent(C.upgrades.crane.gain)} más de kilos`);
    upgrade('raft', `Otra batea en ${sim.nextRaftZone}`, 'Viene vacía: tendrás que sembrarla');
    return { title: 'Mejoras', text: `Tienes ${eur(sim.money)}.`, options: [...options, back] };
  }
  const c = sim.contract, o = sim.offer;
  if (c?.port === port && sim.contractKg() > 1) {
    const kg = sim.contractKg(), left = c.kg - c.delivered - kg;
    options.push({ label: `Entregar al contrato: ${tons(kg)}`, detail: left > 1 ? `Se paga a precio de conservera. Faltarán ${tons(left)} para la prima` : `Lo completas: prima de ${eur(c.bonus)}`, run: () => sim.deliver() });
  }
  const buyer = (b: Buyer, name: string, from: number) => {
    const q = sim.quote(port, b);
    const elsewhere = sim.ports.map((_, i) => ({ i, money: sim.quote(i, b).money })).sort((x, y) => y.money - x.money)[0];
    const tip = q.kg && elsewhere.i !== port && elsewhere.money > q.money * 1.05 ? `. En ${PORTS[elsewhere.i].name} dan ${eur(elsewhere.money)}` : '';
    const off = b === 'depurator' ? 1 - sim.appetite(port, q.kg / 2) : 0, served = off > 0.03 ? `. Con tu carga, un ${percent(off)} menos` : '';
    options.push(q.kg > 0
      ? { label: `Vender a la ${name}: ${eur(q.money)}`, detail: `Se lleva ${tons(q.kg)}${served}${tip}`, run: () => sim.sellTo(b) }
      : { label: `Vender a la ${name}`, detail: cargo > 1 ? `Lo quiere de ${from} meses o más` : `Paga ${eurKg(sim.price(port, b, C.cycle.bestFrom))}. No llevas nada` });
  };
  buyer('depurator', 'depuradora', C.cycle.depuratorFrom);
  buyer('cannery', 'conservera', C.cycle.canneryFrom);
  if (o) options.push({ label: 'Firmar contrato con la conservera', detail: contractText(o, sim), run: () => sim.sign() });
  if (sim.unlocked('upgrades')) options.push({ label: 'Mejoras', detail: 'Motor, bodega, grúa y bateas', run: () => go('upgrades') });
  if (sim.unlocked('crew')) options.push({ label: 'Marinero', detail: sim.crew ? `A bordo, y se esmera al ${TASK[sim.crew].toLowerCase()}` : `Acorta todas tus tareas: ${eur(C.upgrades.crew.cost)}`, run: () => go('crew') });
  options.push({ label: 'Dormir hasta el mes que viene', detail: 'El mejillón crece. Si hay aviso, te despiertan', closes: true, run: () => { sim.skipMonth(); sim.castOff(); } });
  if (share) options.push({ label: 'Compartir', detail: 'Tu barco y cómo vas, con un reto', run: share });
  options.push({ label: 'Zarpar', detail: '', closes: true, run: () => sim.castOff() });
  let text = `Tienes ${eur(sim.money)}${sim.debt ? ` y debes ${eur(sim.debt)}` : ''}. Aquí el reloj no corre.`;
  const risk = sim.rejectRisk(), level = sim.riskLevel(risk);
  let alert: string | undefined, start: number | undefined;
  if (risk > 0) text += `\n${lotText(sim).join('\n')}`;
  if (risk > 0) {
    const money = Math.max(sim.quote(port, 'depurator').money, sim.quote(port, 'cannery').money);
    alert = `Análisis: ${RISK[level]} (${percent(risk)}). Si sale mal pierdes la bodega entera: ${tons(cargo)}, unos ${eur(money)}.`;
    // con riesgo de verdad, vender se elige a propósito
    if (level !== 'low') start = options.length - 1;
  }
  if (sim.glut(port) > 0.03) text += `\nDepuradora saturada: ya paga un ${percent(sim.glut(port))} menos. Se recupera con los meses.`;
  if (c) text += `\nContrato: ${contractText(c, sim)}. Entregado: ${tons(c.delivered)}.`;
  return { title, text, options, alert, start };
}
