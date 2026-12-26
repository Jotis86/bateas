import { describe, expect, it } from 'vitest';
import { X, Y, shore } from '../src/sim/coast';
import { PORTS, open, cellAt } from '../src/sim/places';
import { BLOCK, SITES, TOWNS, ceiling, makePlan, reach } from '../src/render/plan';
import { LIGHTHOUSE } from '../src/render/landmarks';
import { surface } from '../src/render/relief';

const { houses, trees } = makePlan(), solid = houses.filter((h) => !h.extra);
/** Esquinas y puntos intermedios de una planta. */
const foot = (h: { x: number; z: number; w: number; d: number; rot: number }) => {
  const c = Math.cos(h.rot), s = Math.sin(h.rot), out: [number, number][] = [];
  for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) out.push([h.x + a * h.w * c + b * h.d * s, h.z - a * h.w * s + b * h.d * c]);
  return out;
};

describe('villas', () => {
  it('ninguna casa ni árbol pisa el agua', () => {
    for (const h of solid) for (const [x, z] of foot(h)) expect(shore(x, z)).toBeLessThan(0);
    for (const t of trees) expect(shore(t.x, t.z)).toBeLessThan(0);
  });
  it('ninguna flota ni queda enterrada en la cuesta', () => {
    for (const h of solid) for (const [x, z] of foot(h)) {
      expect(h.y).toBeLessThan(surface(x, z) + 1e-6);
      expect(h.top).toBeGreaterThan(surface(x, z) + 0.015);
    }
  });
  it('los áticos se apoyan en una azotea', () => {
    for (const h of houses.filter((q) => q.extra)) expect(solid.some((b) => Math.hypot(b.x - h.x, b.z - h.z) < 0.06 && Math.abs(b.top - 0.01 - h.y) < 1e-6)).toBe(true);
  });
  it('delante de los muelles no se edifica y en la orilla se edifica bajo', () => {
    for (const p of PORTS) expect(solid.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 0.5)).toBe(false);
    for (const h of solid) expect(h.top - surface(h.x, h.z)).toBeLessThan(ceiling(h.x, h.z) + 0.13);
  });
  it('Vigo es la ciudad: más casas y más altas que cualquier villa, y más en el centro que fuera', () => {
    const of = (n: string) => { const t = TOWNS.find((q) => q.name === n)!; return solid.filter((h) => reach(t, h.x, h.z) < 1).map((h) => ({ e: reach(t, h.x, h.z), h: h.top - h.y })); };
    const mean = (a: { h: number }[]) => a.reduce((s, q) => s + q.h, 0) / a.length, vigo = of('Vigo');
    for (const n of ['Cangas', 'Moaña', 'Redondela', 'Baiona']) {
      expect(of(n).length).toBeGreaterThan(40);
      expect(vigo.length).toBeGreaterThan(2 * of(n).length);
      expect(mean(vigo)).toBeGreaterThan(2 * mean(of(n)));
    }
    expect(mean(vigo.filter((q) => q.e < 0.5))).toBeGreaterThan(1.4 * mean(vigo.filter((q) => q.e > 0.85)));
  });
  it('los sitios con nombre están en tierra y cerca de su posición real', () => {
    for (const s of Object.values(SITES)) expect(shore(s.x, s.z)).toBeLessThan(-0.1);
    expect(shore(...LIGHTHOUSE)).toBeLessThan(-0.05);
    expect(Math.hypot(LIGHTHOUSE[0] - X(-8.9149), LIGHTHOUSE[1] - Y(42.2141))).toBeLessThan(0.5);
    // San Simón sólo es dibujo: su sitio sigue siendo agua navegable
    expect(open[cellAt(X(-8.6286), Y(42.3075))]).toBe(1);
  });
  it('el plano no cambia de una partida a otra', () => {
    expect(makePlan()).toEqual({ houses, trees });
    expect(Object.keys(BLOCK).length).toBe(4);
  });
});
