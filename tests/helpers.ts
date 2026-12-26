import { CONFIG } from '../src/config';
import { Sim, type Input, type SimEvent } from '../src/sim/sim';

export const STEP = CONFIG.time.step;
export const IDLE: Input = { throttle: 0, turn: 0, action: false };
export const HOLD: Input = { ...IDLE, action: true };

export function run(sim: Sim, seconds: number, input: Input = IDLE): SimEvent[] {
  for (let i = 0; i < Math.round(seconds / STEP); i++) sim.step(STEP, input);
  return sim.drainEvents();
}

export function park(sim: Sim, p: { x: number; z: number }) {
  Object.assign(sim.boat, { x: p.x, z: p.z, vx: 0, vz: 0 });
}

/** Iza una cuerda soltando cuando el marcador llega a `at` (o en el centro de la zona buena). */
export function liftRope(sim: Sim, at?: number): SimEvent[] {
  run(sim, CONFIG.lift.cooldown + 0.05);
  sim.step(STEP, HOLD);
  while (sim.lift && sim.lift.t < (at ?? (sim.lift.lo + sim.lift.hi) / 2)) sim.step(STEP, HOLD);
  sim.step(STEP, IDLE);
  return sim.drainEvents();
}
