import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CARDS, SOURCES, discover } from '../src/ui/notebook';

it('cada ficha separa lo real de lo simplificado y su fuente está en docs/fuentes.md', () => {
  const doc = readFileSync('docs/fuentes.md', 'utf8');
  expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
  for (const c of CARDS) {
    expect(c.real.length).toBeGreaterThan(20);
    expect(c.game.length).toBeGreaterThan(20);
    expect(c.sources.length).toBeGreaterThan(0);
  }
  for (const s of Object.values(SOURCES)) expect(doc).toContain(s.url);
});
it('una ficha se gana una sola vez', () => {
  const e = { type: 'taskDone', task: 'collect', score: 1, job: false, raft: 0 } as const;
  expect(discover(e)?.id).toBe('colector');
  expect(discover(e)).toBeNull();
});
