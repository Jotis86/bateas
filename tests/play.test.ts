import { expect, it } from 'vitest';
import { play } from '../bots/player';

// Muestra corta; la comparación completa es `npm run bots`.
it('el bot mixto acaba campañas enteras sin esperar más de 45 s por algo que hacer', () => {
  for (let s = 1; s <= 12; s++) {
    const r = play(s, 'mixto');
    expect(r.idle, `semilla ${s}`).toBeLessThanOrEqual(45);
    expect(r.harvests).toBeGreaterThanOrEqual(5);
  }
}, 60000);
