import { expect, it } from 'vitest';
import { Quality } from '../src/render/quality';

const run = (q: Quality, fps: number, seconds: number) => { let n = 0; for (let t = 0; t < seconds; t += 1 / fps) if (q.feed(1 / fps)) n++; return n; };

it('baja la calidad sólo si no llega a 30 fps, por pasos y con tope', () => {
  const q = new Quality(3);
  expect(run(q, 60, 20)).toBe(0);
  // el modo de ahorro de algunos móviles va clavado a 30
  expect(run(q, 30, 20)).toBe(0);
  for (let i = 0; i < 5; i++) q.feed(3);
  expect(q.level).toBe(0);
  expect(run(q, 20, 4)).toBe(1);
  expect(run(q, 20, 60)).toBe(2);
  expect(q.level).toBe(3);
});
