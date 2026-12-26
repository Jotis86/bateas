import { expect, it } from 'vitest';
import { play, type Report } from '../bots/player';

const N = 40, seeds = Array.from({ length: N }, (_, i) => i + 1);
const col = (l: Report[], k: keyof Report) => l.map((r) => r[k]);
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

it('el piloto juega campañas enteras sin ratos muertos', () => {
  const all = seeds.map((s) => play(s)), keys = Object.keys(all[0]) as (keyof Report)[];
  console.table(Object.fromEntries(keys.map((k) => [k, { media: +mean(col(all, k)).toFixed(1), min: +Math.min(...col(all, k)).toFixed(1), max: +Math.max(...col(all, k)).toFixed(1) }])));
  // límite pedido: nunca más de 20 s sin una tarea útil disponible
  expect(Math.max(...col(all, 'worstIdle'))).toBeLessThanOrEqual(20);
  expect(Math.min(...col(all, 'harvests'))).toBeGreaterThanOrEqual(5);
}, 60000);
