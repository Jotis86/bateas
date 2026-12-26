import { drawFlag, flagDef, loadFlag } from '../flags';
import type { Look } from '../look';
import { rankFor, type Sim } from '../sim/sim';
import { CONFIG } from '../config';
import { eur, tons } from './format';

// Tarjeta para compartir: el barco en la ría, quién, cuánto y una tontería cierta.

export type Shape = 'tall' | 'wide';
export const SIZE: Record<Shape, [number, number]> = { tall: [1080, 1350], wide: [1200, 630] };

/** Un dato de la campaña, contado con sorna. Todos los números salen de la partida. */
export function funFact(sim: Sim): string {
  const s = sim.stats, n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`, list: string[] = [];
  if (s.ropesLost >= 5) list.push(`El temporal le debe ${n(s.ropesLost, 'cuerda', 'cuerdas')}.`);
  if (s.rejected) list.push(`${n(s.rejected, 'carga', 'cargas')} a la basura. Medio Vigo lo agradece.`);
  if (s.dumpedKg > 500) list.push(`${tons(s.dumpedKg)} por la borda. Los pulpos, encantados.`);
  if (s.contracts >= 2) list.push(`${n(s.contracts, 'contrato cumplido', 'contratos cumplidos')}. La conservera ya le guarda sitio.`);
  if (s.jobs >= 5) list.push(`${n(s.jobs, 'favor', 'favores')} a las vecinas, todos cobrados.`);
  if (sim.debt > 1) list.push(`Aún debe ${eur(sim.debt)} de cría. Que no se entere Obdulia.`);
  if (sim.cargoKg > 1000 && sim.over) list.push(`Se dejó ${tons(sim.cargoKg)} a bordo. Huele desde Rande.`);
  if (s.canneryKg > s.soldKg * 0.6 && s.soldKg) list.push('Casi todo, para lata. Con escabeche todo entra.');
  if (s.soldKg > 1000) list.push(`${tons(s.soldKg)} vendidas y ni un mejillón le dio las gracias.`);
  if (!list.length) list.push('De momento, mucho mirar la ría.');
  // siempre el mismo para la misma partida
  return list[(sim.seed + s.sales) % Math.min(3, list.length)];
}

export interface CardData { look: Look; money: number; rank: string; fact: string; month: number; over: boolean }
export const cardData = (sim: Sim, look: Look): CardData => {
  const money = sim.over ? sim.finalResult : sim.money - sim.debt;
  return { look, money, rank: sim.over ? rankFor(money) : `Mes ${sim.month + 1} de ${CONFIG.time.months}`, fact: funFact(sim), month: sim.month, over: sim.over };
};

/** `photo` es el barco en 3D, ya al tamaño de la tarjeta. */
export async function drawCard(d: CardData, shape: Shape, photo: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  await loadFlag(d.look.flag);
  await Promise.all(['800', '600'].map((w) => document.fonts.load(`${w} 40px Overpass`))).catch(() => {});
  const [w, h] = SIZE[shape], c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')!, tall = shape === 'tall';
  g.drawImage(photo, 0, 0, w, h);
  const font = (weight: number, size: number) => { g.font = `${weight} ${size}px Overpass, sans-serif`; };
  /** Una línea que encoge si no cabe. */
  const line = (text: string, x: number, y: number, weight: number, size: number, max: number, color: string) => {
    font(weight, size);
    const real = g.measureText(text).width;
    if (real > max) font(weight, Math.floor((size * max) / real));
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  const wrap = (text: string, x: number, y: number, size: number, max: number, color: string) => {
    font(600, size);
    g.fillStyle = color;
    let row = '';
    for (const word of text.split(' ')) {
      if (row && g.measureText(`${row} ${word}`).width > max) { g.fillText(row, x, y); y += size * 1.28; row = word; } else row = row ? `${row} ${word}` : word;
    }
    g.fillText(row, x, y);
  };
  const panel = (x: number, y: number, pw: number, ph: number) => {
    g.save();
    g.shadowColor = '#0b2b3355'; g.shadowBlur = 40; g.shadowOffsetY = 12;
    g.fillStyle = '#fff';
    g.beginPath(); g.roundRect(x, y, pw, ph, 36); g.fill();
    g.restore();
  };
  const ink = '#0b2b33', soft = '#3c5960', red = '#b94f1e', name = d.look.skipper || `«${d.look.boat}»`, sub = d.look.skipper ? `«${d.look.boat}», de ${d.look.home}` : `De ${d.look.home}`;
  const [x, y, pw, ph] = tall ? [50, h - 640, w - 100, 590] : [40, 40, 560, h - 80], m = tall ? 56 : 44, max = pw - 2 * m;
  panel(x, y, pw, ph);
  const k = tall ? 1 : 0.86;
  // la bandera, lisa y entera, en la esquina del panel
  let room = max;
  if (d.look.flag !== 'ninguna') {
    const fh = tall ? 92 : 66, fw = fh * flagDef(d.look.flag).ratio, fx = x + pw - m - fw, fy = y + (tall ? 262 : 226) * 1;
    const flat = Object.assign(document.createElement('canvas'), { width: Math.round(fw * 2), height: fh * 2 });
    drawFlag(flat.getContext('2d')!, d.look.flag, flat.width, flat.height);
    g.drawImage(flat, fx, fy, fw, fh);
    g.strokeStyle = '#0b2b3355'; g.lineWidth = 2; g.strokeRect(fx, fy, fw, fh);
    room = max - fw - 20;
  }
  line(d.rank, x + m, y + 92 * k, 800, 54 * k, max, red);
  line(eur(d.money), x + m, y + 222 * k, 800, 132 * k, max, ink);
  line(name, x + m, y + 302 * k, 800, 50 * k, room, ink);
  line(sub, x + m, y + 352 * k, 600, 34 * k, room, soft);
  wrap(d.fact, x + m, y + 424 * k, 36 * k, max, ink);
  line('Bateas • una campaña en la ría de Vigo', x + m, y + ph - 40, 600, 26 * k, max, soft);
  return c;
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('sin imagen'))), 'image/jpeg', 0.9));
