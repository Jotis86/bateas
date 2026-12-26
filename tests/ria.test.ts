import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { ROUTES, SAILS } from '../src/render/routes';
import { NAMES, calendar, makeYear, moment, remark, surprise } from '../src/render/year';
import { BOUNDS } from '../src/sim/coast';
import { WATER, cellAt, open, room } from '../src/sim/places';
import { Sim, DURATION } from '../src/sim/sim';
import { IDLE, STEP } from './helpers';

const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 1), M = CONFIG.time.secondsPerMonth;

describe('la ría viva', () => {
  it('el calendario va de marzo a agosto del año siguiente', () => {
    expect(NAMES[calendar(0)]).toBe('marzo');
    expect(NAMES[calendar(9)]).toBe('diciembre');
    expect(NAMES[calendar(CONFIG.time.months - 1)]).toBe('agosto');
  });

  it('mirar el cielo no toca la partida: ni guardado, ni azar', () => {
    const a = new Sim(77), b = new Sim(77);
    for (let i = 0; i < 60 / STEP; i++) {
      a.step(STEP, IDLE);
      b.step(STEP, IDLE);
      const y = i % 600 ? null : makeYear(b.seed);
      if (y) { moment(y, b.time); surprise(y, b.time); remark(y, b.time); }
    }
    expect(b.save()).toEqual(a.save());
  });

  it('la misma semilla da el mismo año', () => {
    for (const s of seeds) expect(makeYear(s)).toEqual(makeYear(s));
    expect(new Set(seeds.map((s) => JSON.stringify(makeYear(s)))).size).toBeGreaterThan(55);
  });

  it('sorpresas: nunca dos a la vez, con aire entre medias y pocas', () => {
    for (const s of seeds) {
      const l = makeYear(s).surprises;
      expect(l.length).toBeLessThanOrEqual(CONFIG.time.months + 5);
      for (let i = 1; i < l.length; i++) expect(l[i].from - l[i - 1].to, `semilla ${s}`).toBeGreaterThan(1.5);
      for (const q of l) expect(q.to).toBeLessThanOrEqual(DURATION);
      for (const k of ['hogueras', 'fuegos', 'ardora'] as const) expect(l.some((q) => q.kind === k), `${k} en ${s}`).toBe(true);
    }
  });

  it('cada cosa en su época', () => {
    for (const s of seeds) {
      const y = makeYear(s), cal = (t: number) => calendar(Math.floor(t / M));
      for (const q of y.surprises) {
        const months = { hogueras: [5], fuegos: [6, 7], ardora: [6, 7], arroaces: null, peces: null }[q.kind];
        if (months) { expect(months).toContain(cal(q.from)); expect(moment(y, (q.from + q.to) / 2).night, q.kind).toBeGreaterThan(0.5); }
        else expect(moment(y, q.from).night).toBe(0);
      }
      expect(y.rain.length).toBeGreaterThan(0);
      for (const r of y.rain) expect([9, 10, 0, 1]).toContain(cal(r.from));
    }
    expect(moment(makeYear(1), 9.5 * M).xmas).toBe(1);
    expect(moment(makeYear(1), 8.5 * M).xmas).toBe(0);
  });

  it('el día pasa suave, sin saltos ni al cambiar de mes', () => {
    const y = makeYear(5);
    let a = moment(y, 0);
    for (let t = 0.05; t < DURATION; t += 0.05) {
      const b = moment(y, t);
      for (const k of ['night', 'glow', 'rain', 'cloud', 'sun', 'leaves', 'beach'] as const) expect(Math.abs(b[k] - a[k]), `${k} en ${t.toFixed(2)}`).toBeLessThan(0.06);
      for (const k of [0, 1, 2]) { expect(Math.abs(b.hills[k] - a.hills[k])).toBeLessThan(0.02); expect(Math.abs(b.sea[k] - a.sea[k])).toBeLessThan(0.02); }
      a = b;
    }
    // se empieza a la luz del día, y cada mes tiene su noche
    expect(moment(y, 0).night).toBe(0);
    for (let m = 0; m < CONFIG.time.months; m++) expect(moment(y, (m + 0.82) * M).part).toBe('noche');
  });

  it('el tráfico va por agua navegable y sin tocar bateas', () => {
    for (const [name, r] of Object.entries(ROUTES)) for (let s = 0; s <= r.length; s += 0.04) {
      const p = r.pose(s);
      if (p.x < BOUNDS.west) continue;
      expect(open[cellAt(p.x, p.z)], `${name} en ${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(1);
      expect(room[cellAt(p.x, p.z)], `${name} en ${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBeGreaterThan(name === 'grande' ? 0.8 : 0.13);
    }
    for (const [x, z, r] of SAILS) for (let a = 0; a < 6.3; a += 0.1) expect(room[cellAt(x + r * Math.cos(a), z + 0.7 * r * Math.sin(a))], `${x},${z}`).toBeGreaterThan(0.2);
    expect(WATER.cell).toBeGreaterThan(0);
  });

  it('va y viene sin dar saltos', () => {
    for (const r of Object.values(ROUTES)) {
      let a = r.shuttle(0, 0.5, 6);
      for (let t = 0.05; t < 200; t += 0.05) {
        const b = r.shuttle(t, 0.5, 6);
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.06);
        expect(Math.abs(Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)))).toBeLessThan(0.6);
        a = b;
      }
    }
  });
});
