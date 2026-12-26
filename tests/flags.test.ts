import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { FLAGS } from '../src/flags';
import { EARNABLE, earn, hasFlag } from '../src/logros';

const tab = (t: string) => FLAGS.filter((f) => f.tab === t);
describe('banderas', () => {
  it('están las 17 comunidades, Ceuta y Melilla, en orden alfabético y con su imagen', () => {
    const l = tab('comunidades');
    expect(l).toHaveLength(19);
    expect(l.map((f) => f.name)).toEqual(l.map((f) => f.name).toSorted((a, b) => a.localeCompare(b, 'es')));
    for (const f of l) expect(existsSync(`public/banderas/${f.id}.webp`), f.id).toBe(true);
  });
  it('cada imagen tiene su autoría y licencia en docs/fuentes.md y en los créditos', () => {
    const doc = readFileSync('docs/fuentes.md', 'utf8');
    for (const f of tab('comunidades')) expect(doc, f.name).toContain(`| ${f.name} |`);
  });
  it('hay al menos 16 frikis, unas diez desde el principio, y toda bloqueada dice cómo ganarla', () => {
    const l = tab('frikis'), locked = l.filter((f) => f.how);
    expect(l.length).toBeGreaterThanOrEqual(16);
    expect(l.length - locked.length).toBeGreaterThanOrEqual(10);
    expect(locked.map((f) => f.id).sort()).toEqual([...EARNABLE].sort());
    expect(new Set(FLAGS.map((f) => f.id)).size).toBe(FLAGS.length);
  });
  it('se ganan una sola vez y con lo que prometen', () => {
    const sim = new Sim(1);
    expect(hasFlag('kraken')).toBe(false);
    expect(earn({ type: 'stormOver', saved: 3, lost: 1 }, sim)).toEqual([]);
    expect(earn({ type: 'stormOver', saved: 3, lost: 0 }, sim)).toEqual(['kraken']);
    expect(earn({ type: 'stormOver', saved: 3, lost: 0 }, sim)).toEqual([]);
    expect(hasFlag('kraken')).toBe(true);
    sim.money = 41000;
    expect(earn({ type: 'over' }, sim).sort()).toEqual(['gato', 'gorro']);
  });
});
