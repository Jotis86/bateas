import { expect, it } from 'vitest';
import { Player } from '../bots/player';
import { CONFIG } from '../src/config';
import { Sim } from '../src/sim/sim';

// El bucle del navegador lee las teclas una vez por fotograma y da varios pasos. Con fotogramas de 0,1 s
// justos (reloj a x6, o un equipo a menos de 10 fps) el piloto se quedaba en la primera cosecha sin izar.
it.each([[1 / 60], [1 / 30], [0.05], [5.3 / 60], [0.1]])('el piloto no se queda parado en una tarea con fotogramas de %f s', (dt) => {
  const STEP = CONFIG.time.step;
  for (const seed of [1, 2, 3]) {
    const sim = new Sim(seed), bot = new Player('mixto', 0);
    let pending = 0, since = 0, last: unknown = null, worst = 0;
    for (let k = 0; !sim.over; k++) {
      if (k % 40 === 0 && !sim.task) bot.rethink();
      pending += dt;
      const input = pending >= STEP ? bot.input(sim) : null;
      while (input && pending >= STEP) {
        sim.step(STEP, input);
        pending -= STEP;
        if (sim.clockStopped || sim.over) pending = 0;
      }
      sim.drainEvents();
      if (sim.task !== last || !sim.task) { last = sim.task; since = sim.time; }
      worst = Math.max(worst, sim.time - since);
    }
    expect(worst, `semilla ${seed}`).toBeLessThan(40);
  }
});
