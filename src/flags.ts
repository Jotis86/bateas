import { FRIKIS } from './flagart';

// Banderas del barco: comunidades (imágenes con licencia libre, ver docs/fuentes.md) y frikis (dibujadas aquí).

export type Tab = 'comunidades' | 'frikis' | 'otras';
export interface FlagDef {
  id: string; name: string; tab: Tab;
  /** Largo entre ancho. */
  ratio: number;
  /** Cómo se consigue; vacío si está desde el principio. */
  how: string;
}
const region = (id: string, name: string, ratio = 1.5): FlagDef => ({ id, name, tab: 'comunidades', ratio, how: '' });
/** En orden alfabético, con Ceuta y Melilla en su sitio. */
const REGIONS = [
  region('andalucia', 'Andalucía'), region('aragon', 'Aragón'), region('asturias', 'Asturias'), region('canarias', 'Canarias'), region('cantabria', 'Cantabria'),
  region('mancha', 'Castilla-La Mancha', 2), region('leon', 'Castilla y León', 1.3), region('cataluna', 'Cataluña'), region('ceuta', 'Ceuta'), region('valencia', 'Comunitat Valenciana'),
  region('extremadura', 'Extremadura'), region('galicia', 'Galicia'), region('baleares', 'Illes Balears'), region('rioja', 'La Rioja'), region('madrid', 'Madrid', 11 / 7),
  region('melilla', 'Melilla'), region('murcia', 'Murcia'), region('navarra', 'Navarra'), region('euskadi', 'País Vasco', 50 / 28),
].sort((a, b) => a.name.localeCompare(b.name, 'es'));

const OTHERS: FlagDef[] = [['ninguna', 'Sin bandera'], ['espana', 'España'], ['arcoiris', 'Arcoíris']].map(([id, name]) => ({ id, name, tab: 'otras', ratio: 1.5, how: '' }));

export const FLAGS: FlagDef[] = [...REGIONS, ...FRIKIS.map(({ id, name, how }): FlagDef => ({ id, name, tab: 'frikis', ratio: 1.5, how })), ...OTHERS];
const BY_ID = new Map(FLAGS.map((f) => [f.id, f]));
export const flagDef = (id: string) => BY_ID.get(id) ?? BY_ID.get('galicia')!;
export const isFlag = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);

// --- dibujo

const pics = new Map<string, HTMLImageElement>(), loading = new Map<string, Promise<void>>();
/** Trae la imagen si hace falta. Nunca falla: sin ella se pinta un paño liso. */
export function loadFlag(id: string): Promise<void> {
  if (flagDef(id).tab !== 'comunidades') return document.fonts ? document.fonts.load('800 60px Overpass').then(() => {}, () => {}) : Promise.resolve();
  let p = loading.get(id);
  if (!p) {
    const i = new Image();
    i.src = `${import.meta.env.BASE_URL}banderas/${id}.webp`;
    p = i.decode().then(() => { pics.set(id, i); }, () => { loading.delete(id); });
    loading.set(id, p);
  }
  return p;
}

/** Pinta la bandera llenando w × h. Las que son imagen necesitan `loadFlag` antes. */
export function drawFlag(g: CanvasRenderingContext2D, id: string, w: number, h: number) {
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const pic = pics.get(id), art = FRIKIS.find((f) => f.id === id);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  if (pic) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, 0, 0, w, h);
  } else if (art) {
    g.scale(w / 300, h / 200);
    art.draw(g);
  } else {
    const bands: [string, number][] = id === 'espana' ? [['#c60b1e', 0.25], ['#ffc400', 0.5], ['#c60b1e', 0.25]] : id === 'arcoiris' ? ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'].map((c) => [c, 1 / 6]) : [];
    let y = 0;
    for (const [c, part] of bands) { g.fillStyle = c; g.fillRect(0, y * h, w, part * h + 1); y += part; }
  }
  g.restore();
}

/** La bandera en un lienzo suelto; se completa sola cuando llega la imagen. */
export function flagCanvas(id: string, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.height = h;
  c.width = Math.round(h * flagDef(id).ratio);
  const paint = () => drawFlag(c.getContext('2d')!, id, c.width, c.height);
  paint();
  void loadFlag(id).then(paint);
  return c;
}
