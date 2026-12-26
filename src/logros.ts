import { FLAGS, flagDef } from './flags';
import { CONFIG as C } from './config';
import type { Sim, SimEvent } from './sim/sim';
import { read, write } from './store';

// Banderas que se ganan jugando. Se quedan de una campaña a otra.

/** Lo que se gana sin que la simulación se entere. */
export type Feat = SimEvent | { type: 'worldEnd' };
const WHEN: Record<string, (e: Feat, sim: Sim) => boolean> = {
  findomundo: (e) => e.type === 'worldEnd',
  gorro: (e) => e.type === 'over',
  gato: (e, s) => e.type === 'over' && s.finalResult >= C.ranks[3].min,
  percebe: (e, s) => e.type === 'over' && s.finalResult >= C.ranks[4].min,
  kraken: (e) => e.type === 'stormOver' && !e.lost && e.saved > 0,
  ovni: (e) => e.type === 'sampled',
  nomarea: (e) => e.type === 'falseAlarm',
  lata: (e, s) => e.type === 'contractDone' && s.stats.contracts >= 3,
  necora: (e) => e.type === 'rope' && e.run >= 5,
  dj: (e) => e.type === 'taskDone' && e.task === 'sow' && !e.job && e.score > 0.995,
  faro: (e, s) => e.type === 'bought' && s.rafts.length >= 5,
};
const KEY = 'bateas.banderas';
const won = new Set<string>(read<unknown[]>(KEY, []).filter((id): id is string => typeof id === 'string' && id in WHEN));

export const hasFlag = (id: string) => !flagDef(id).how || won.has(id);
export const flagsWon = () => FLAGS.filter((f) => hasFlag(f.id) && f.tab === 'frikis').length;

/** Banderas nuevas que trae un suceso. */
export function earn(e: Feat, sim: Sim): string[] {
  const fresh = Object.keys(WHEN).filter((id) => !won.has(id) && WHEN[id](e, sim));
  for (const id of fresh) won.add(id);
  if (fresh.length) write(KEY, [...won]);
  return fresh;
}
export const EARNABLE = Object.keys(WHEN);
