import { CONFIG as C } from '../config';
import { flagCanvas, flagDef } from '../flags';
import type { Look } from '../look';
import { rankFor, type Note, type Sim } from '../sim/sim';
import { eur, tons } from './format';

// Resumen del final: cuánto, qué salió bien, qué salió mal y qué te llevas.

/** Cada apunte, contado. El dinero es una estimación del propio juego. */
const TELL: Record<Note['kind'], (n: Note) => string> = {
  contract: (n) => `Firmar y cumplir con la conservera en ${n.place}`,
  late: (n) => `Firmar en ${n.place} un contrato que no llegó a tiempo`,
  reinforce: (n) => `Reforzar ${n.place} antes del temporal`,
  storm: (n) => `Dejar ${n.place} sin atar bien con temporal`,
  rejected: (n) => `Llevar mejillón sospechoso a ${n.place}`,
  early: (n) => `Cosechar demasiado pronto en ${n.place}`,
  spill: (n) => `Izar con prisas en ${n.place}: medio mejillón, al fondo`,
  overripe: (n) => `Dejar pasar de meses lo de ${n.place}`,
  lateSplit: (n) => `No desdoblar a tiempo en ${n.place}`,
  goodPrice: (n) => `Vender en ${n.place} cuando mejor pagaban`,
  badPrice: (n) => `Vender en ${n.place} cuando peor pagaban`,
  raft: (n) => n.money > 0 ? `Comprar la batea de ${n.place}` : `Comprar la batea de ${n.place}: no llegó a pagarse`,
};
export const tellNote = (n: Note) => `${TELL[n.kind](n)} (mes ${n.month + 1})`;

export interface Ending { sim: Sim; look: Look; result: number; old: number; record: boolean; rival: string; flags: string[]; debugUsed: boolean }

/** Lo que merece enseñarse de esta campaña; vacío si no hay nada nuevo. */
export function feat({ result, old, record, flags }: Pick<Ending, 'result' | 'old' | 'record' | 'flags'>): string {
  const list = [record && 'récord', record && rankFor(result) !== rankFor(old) && `rango de «${rankFor(result)}»`, flags.length && (flags.length === 1 ? 'una bandera' : `${flags.length} banderas`)].filter(Boolean) as string[];
  if (!list.length) return '';
  const all = list.length > 1 ? `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}` : list[0];
  return `${all[0].toUpperCase()}${all.slice(1)}. ¿Lo compartes?`;
}

export function summary({ sim, look, result, old, record, rival, flags, debugUsed }: Ending): HTMLElement {
  const box = document.createElement('div'), st = sim.stats;
  box.className = 'ending';
  const add = (tag: string, cls: string, text: string, to: HTMLElement = box) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };
  const top = add('div', 'total', '');
  add('b', '', eur(result), top);
  add('span', record ? 'record' : '', debugUsed ? 'Sin récord: usaste el tiempo acelerado' : record ? (old ? `Récord nuevo: ${eur(result - old)} más` : 'Récord nuevo. Hoy invitas tú') : `Tu récord: ${eur(old)}`, top);
  const next = C.ranks.find((r) => r.min > result);
  add('p', '', next ? `Te faltaron ${eur(next.min - result)} para «${next.name}».` : 'Más arriba ya sólo está Obdulia.');
  if (rival) add('p', 'rival', rival);
  const { best, worst } = sim.highlights();
  const pair = add('div', 'pair', '');
  for (const [title, n, none] of [['Mejor decisión', best, 'Ninguna para enmarcar. La próxima.'], ['Peor decisión', worst, 'Ninguna digna de mención. Qué raro.']] as const) {
    const d = add('div', n === best ? 'up' : 'down', '', pair);
    add('small', '', title, d);
    add('p', '', n ? tellNote(n) : none, d);
    if (n) add('b', '', `${n.money > 0 ? '+' : '−'}${eur(Math.abs(n.money))} aprox.`, d);
  }
  if (flags.length) {
    const won = add('div', 'won', ''), row = document.createElement('div');
    add('small', '', flags.length === 1 ? 'Bandera ganada' : `${flags.length} banderas ganadas`, won);
    for (const id of flags) { const f = document.createElement('figure'), t = document.createElement('figcaption'); t.textContent = flagDef(id).name; f.append(flagCanvas(id, 112), t); row.append(f); }
    won.append(row);
  }
  const more = document.createElement('details');
  add('summary', '', 'Las cuentas', more);
  const water = result - sim.money + sim.debt;
  for (const t of [
    `«${look.boat}», de ${look.home}${look.skipper ? `. Al timón, ${look.skipper}` : ''}.`,
    `Ventas: ${eur(st.soldMoney)} por ${tons(st.soldKg)}. Jornales: ${eur(st.jobMoney)}. Gastos: ${eur(st.spent)}.`,
    `Mejillón que queda en el agua: ${eur(water)}.`,
    `Contratos cumplidos: ${st.contracts}. Cargas rechazadas: ${st.rejected}. Cuerdas perdidas: ${st.ropesLost}.`,
    sim.cargoKg > 1 ? `Se quedaron ${tons(sim.cargoKg)} a bordo sin vender.` : '',
  ]) if (t) add('p', '', t, more);
  box.append(more);
  const show = feat({ result, old, record, flags });
  if (show) add('p', 'feat', show);
  return box;
}
