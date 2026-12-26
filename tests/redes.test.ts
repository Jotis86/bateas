import { describe, expect, it } from 'vitest';
import { address } from '../src/site';
import { NETS, boast } from '../src/ui/redes';
import { feat } from '../src/ui/summary';

const link = 'https://bateas.example/#reto=WzIs_-9', text = boast({ money: 46000, over: true, month: 18, fair: true });
const open = (id: string) => new URL(NETS.find((n) => n.id === id)!.url(text, link));

describe('compartir', () => {
  it('escribe el mensaje según el momento', () => {
    expect(text).toBe('He sacado 46.000 € con mi batea en la ría de Vigo. ¿Me superas?');
    expect(boast({ money: 3200, over: false, month: 4, fair: true })).toBe('Voy por 3.200 € en el mes 5 con mi batea en la ría de Vigo. ¿Me superas?');
    expect(boast({ money: 0, over: false, month: 4, fair: true, flag: 'Kraken' })).toContain('la bandera «Kraken»');
    expect(boast({ money: 46000, over: true, month: 18, fair: false })).not.toContain('¿');
  });
  it('X y WhatsApp llevan texto y reto enteros; LinkedIn, el enlace', () => {
    expect(open('x').searchParams.get('text')).toBe(text);
    expect(open('x').searchParams.get('url')).toBe(link);
    expect(open('whatsapp').searchParams.get('text')).toBe(`${text}\n${link}`);
    expect(open('linkedin').searchParams.get('url')).toBe(link);
    for (const n of NETS) expect(open(n.id).hash, 'el reto no se escapa fuera del parámetro').toBe('');
  });
  it('la dirección pública sale de un solo sitio', () => {
    expect(address('https://bateas.example')).toBe('https://bateas.example/');
    expect(address('https://bateas.example/')).toBe('https://bateas.example/');
  });
  it('sólo ofrece compartir si hay algo nuevo', () => {
    expect(feat({ result: 100, old: 200, record: false, flags: [] })).toBe('');
    expect(feat({ result: 46000, old: 45000, record: true, flags: [] })).toBe('Récord. ¿Lo compartes?');
    expect(feat({ result: 46000, old: 13000, record: true, flags: ['a'] })).toBe('Récord, rango de «Patrón con criterio» y una bandera. ¿Lo compartes?');
  });
});
