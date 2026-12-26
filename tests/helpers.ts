import { CONFIG } from '../src/config';
import { RAFTS } from '../src/sim/places';
import { Sim, type Input, type SimEvent } from '../src/sim/sim';

export const STEP = CONFIG.time.step;
export const MONTH = CONFIG.time.secondsPerMonth;
export const IDLE: Input = { throttle: 0, turn: 0, action: false };
export const HOLD: Input = { ...IDLE, action: true };

export function run(sim: Sim, seconds: number, input: Input = IDLE): SimEvent[] {
  for (let i = 0; i < Math.round(seconds / STEP); i++) sim.step(STEP, input);
  return sim.drainEvents();
}

export function park(sim: Sim, p: { x: number; z: number }) {
  Object.assign(sim.boat, { x: p.x, z: p.z, vx: 0, vz: 0 });
}

/** Lleva el barco a un amarre y pulsa la acción. */
export function moorAt(sim: Sim, p: { x: number; z: number }) {
  sim.castOff();
  park(sim, p);
  sim.step(STEP, IDLE);
  sim.step(STEP, HOLD);
  sim.step(STEP, IDLE);
}
/** Salta a un mes sin vivirlo. */
export function later(sim: Sim, month: number) {
  sim.time = month * MONTH;
  sim.month = month;
}
export const moorRaft = (sim: Sim, i: number) => moorAt(sim, RAFTS[sim.rafts[i].spot].berth!);

/** Hace la tarea en marcha; `error` en segundos sobre el momento perfecto. */
export function doTask(sim: Sim, error = 0): SimEvent[] {
  const C = CONFIG, events: SimEvent[] = [], start = sim.task;
  for (let k = 0; sim.task && sim.task === start && k < 6000; k++) {
    const t = sim.task;
    let action = false;
    if (t.kind === 'sow' || t.kind === 'reinforce' || t.kind === 'collect') {
      const at = t.beats[t.hits.indexOf(null)] + error;
      action = t.t >= at - STEP && t.t < at + 0.05;
    } else if (t.kind === 'split') {
      const at = (C.split.sweep * (t.cuts.length + 1)) / 3 + error;
      action = t.cuts.length < 2 && t.t >= at - STEP && t.t < at + 0.05;
    } else if (t.kind === 'harvest') action = t.lift ? t.lift.t < (t.lift.lo + t.lift.hi) / 2 + error / C.lift.riseSeconds : k % 6 < 3;
    sim.step(STEP, { ...IDLE, action });
    events.push(...sim.drainEvents());
  }
  return events;
}
