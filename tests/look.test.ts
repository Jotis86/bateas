import { describe, expect, it } from 'vitest';
import { MAX, PLAIN_LOOK, cleanLook, cleanName, surprise } from '../src/look';

describe('tu barco', () => {
  it('de cualquier cosa sale un barco válido', () => {
    for (const v of [null, 7, 'x', [], {}, { hull: 'red;}', flag: 'toString', home: 'Marte', boat: 5, skipper: {} }]) expect(cleanLook(v)).toEqual(PLAIN_LOOK);
    const mine = { ...PLAIN_LOOK, skipper: 'Uxía', flag: 'pirata' as const, hull: '#c62a1c' };
    expect(cleanLook(mine)).toEqual(mine);
  });
  it('los nombres son una línea corta sin caracteres invisibles', () => {
    expect(cleanName('  A\n\u202eB\u0000  C ', 10)).toBe('A B C');
    expect(cleanName('👩‍🚀'.repeat(30), 5).length).toBeLessThan(20);
    expect(cleanName('<img src=x onerror=alert(1)>', 16)).toBe('<img src=x onerr');
  });
  it('Sorpréndeme siempre da un barco válido y distinto', () => {
    let l = PLAIN_LOOK;
    for (let i = 0; i < 200; i++) {
      const n = surprise(l, () => true);
      expect(cleanLook(n)).toEqual(n);
      expect(n.boat).not.toBe(l.boat);
      expect(n.boat.length).toBeLessThanOrEqual(MAX.boat);
      l = n;
    }
  });
});
