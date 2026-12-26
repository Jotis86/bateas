import { FLAG_CREDITS } from '../flagcredits';
import { flagDef } from '../flags';
import type { SimEvent } from '../sim/sim';
import { read, write } from '../store';

// Caderno: fichas que se ganan jugando. Lo de "real" sale sólo de documentos abiertos y leídos
// (docs/fuentes.md). Si algo no se ha podido comprobar, no está o se dice.

export const SOURCES = {
  pliego: { name: 'Consello Regulador: pliego de condiciones de la DOP (2006V2020)', url: 'https://mexillondegalicia.org/wp-content/uploads/2024/12/PLIEGO-DE-CONDICIONES-2006V2020.pdf' },
  about: { name: 'Consello Regulador: About Galicia Mussel', url: 'https://mexillondegalicia.org/en/about-galicia-mussel/' },
  decreto: { name: 'Xunta: Decreto 174/2002, artículo 35 (sin comprobar cambios posteriores)', url: 'https://www.xunta.gal/dog/Publicados/2002/20020522/Anuncio8072_es.html' },
  reapertura: { name: 'Xunta: reapertura de polígonos en la ría de Vigo', url: 'https://www.xunta.gal/es/notas-de-prensa/-/nova/019269/mar-autoriza-reapertura-los-primeros-poligonos-bateeros-mejillon-ria-vigo' },
  analisis: { name: 'Xunta: 10.000 análisis anuales de biotoxinas', url: 'https://www.xunta.gal/es/hemeroteca/-/nova/130476/galicia-realiza-10-000-analisis-anuales-biotoxinas-que-garantizan-venta-consumo' },
  orden: { name: 'Xunta: Orden de 14 de noviembre de 1995 (sin comprobar si sigue vigente)', url: 'https://www.xunta.gal/dog/Publicados/1995/19951117/AnuncioAB56_es.html' },
  issga: { name: 'ISSGA: Folla de prevención 6 (2009)', url: 'https://issga.xunta.gal/sites/default/files/biblioteca/documentos/folla-de-prevencion-6.pdf' },
} as const;

export interface Card { id: string; title: string; /** Cómo se consigue. */ hint: string; real: string; game: string; sources: (keyof typeof SOURCES)[]; when: (e: SimEvent) => boolean }
const done = (task: string) => (e: SimEvent) => e.type === 'taskDone' && e.task === task;

export const CARDS: Card[] = [
  { id: 'batea', title: 'La batea', hint: 'Amarra en una de tus bateas', when: (e) => e.type === 'moored' && e.spot.kind === 'raft', sources: ['pliego', 'about', 'decreto'],
    real: 'Un emparrillado de madera de eucalipto sobre flotadores, del que cuelgan las cuerdas. Como mucho, 500 cuerdas de engorde de hasta 12 metros.',
    game: 'Aquí cada batea lleva ocho cuerdas, y pesan lo que nos convino.' },
  { id: 'filtrar', title: 'Comer filtrando', hint: 'Iza tu primera cuerda', when: (e) => e.type === 'rope' && !e.job, sources: ['about'],
    real: 'Al mejillón no se le echa pienso. Se alimenta del fitoplancton y puede filtrar hasta ocho litros de agua por hora.',
    game: 'En el juego engorda igual en todos los polígonos.' },
  { id: 'colector', title: 'Cría de colector', hint: 'Saca cría de un colector', when: done('collect'), sources: ['pliego', 'issga'],
    real: 'La cría se recoge de las rocas o de colectores: restos de redes o cuerdas que se cuelgan de la batea entre marzo y mayo.',
    game: 'Los tuyos dan cría en los primeros meses, sea cual sea la época. Lo que ahorran es inventado.' },
  { id: 'siembra', title: 'Encordar', hint: 'Siembra una batea', when: (e) => e.type === 'taskDone' && e.task === 'sow' && !e.job, sources: ['about', 'pliego'],
    real: 'La cría, de uno o dos centímetros, se sujeta a la cuerda con una red fina biodegradable hasta que se agarra sola con el biso. Se coloca sobre todo de noviembre a marzo.',
    game: 'Aquí siembras cuando quieres, y una batea entera se ata con ocho nudos.' },
  { id: 'desdoble', title: 'El desdoble', hint: 'Desdobla una batea', when: (e) => e.type === 'taskDone' && e.task === 'split' && !e.job, sources: ['pliego', 'about'],
    real: 'Muy apretados crecen despacio y pueden desprenderse. A los 4-6 meses se reparten: de cada cuerda salen entre dos y cuatro, tres de media. Suele hacerse de junio a octubre.',
    game: 'En el juego toca a los dos o tres meses y siempre salen tres.' },
  { id: 'ciclo', title: 'Diecisiete meses', hint: 'Vacía una batea en su punto', when: done('harvest'), sources: ['pliego'],
    real: 'De cría a plato pasan unos 17 meses de media: cinco de semilla y doce de desdoble, con mucha variación. Una cuerda da entre 100 y 200 kilos.',
    game: 'Lo hemos dejado en ocho o nueve meses, y cada cuerda del juego vale por muchas.' },
  { id: 'depuradora', title: 'La depuradora', hint: 'Vende a la depuradora', when: (e) => e.type === 'sold' && e.buyer === 'depurator', sources: ['pliego'],
    real: 'El mejillón con denominación que se vende fresco se depura con agua de mar de las rías y pasa por un centro de depuración o expedición.',
    game: 'Los precios, las tallas que pide cada comprador y que la depuradora se sature son inventados.' },
  { id: 'barco', title: 'El barco', hint: 'Compra una mejora', when: (e) => e.type === 'bought', sources: ['issga'],
    real: 'La grúa del barco coloca e iza las cuerdas. En las fotos de la hoja de prevención se ven cascos verdes y rojos, neumáticos de defensa y trajes de aguas naranjas.',
    game: 'Medidas, velocidades y precios de las mejoras son inventados. La bandera pirata, también.' },
  { id: 'marea', title: 'Marea roja', hint: 'Vive un aviso de microalgas', when: (e) => e.type === 'tideWarning', sources: ['reapertura', 'analisis'],
    real: 'El Intecmar vigila las biotoxinas por zonas. Con esos controles se cierran y se reabren los polígonos.',
    game: 'Tiempos, porcentajes y cierres son inventados, y el agua roja es un recurso para que la veas. Este juego no sirve para saber si una zona está abierta.' },
  { id: 'boca', title: 'La boca cierra más', hint: 'Que te cierren un polígono', when: (e) => e.type === 'closed', sources: ['analisis'],
    real: 'Entre 1998 y 2020, los polígonos más exteriores de cada ría tuvieron más días de cierre que los de dentro.',
    game: 'Por eso el agua roja entra por la boca y no siempre llega al fondo.' },
  { id: 'alarma', title: 'Un aviso no es un cierre', hint: 'Aclara un aviso: con una muestra o esperando', when: (e) => e.type === 'falseAlarm' || e.type === 'sampled', sources: ['orden'],
    real: 'La norma distingue el caso de que haya especies tóxicas en el agua sin que el mejillón tenga toxicidad.',
    game: 'Aquí la muestra la tomas tú y tus polígonos reabren antes. De verdad la toma el sistema oficial de control.' },
  { id: 'poligonos', title: 'La ría en polígonos', hint: 'Llega al mes seis', when: (e) => e.type === 'month' && e.month === 5, sources: ['about'],
    real: 'La ría de Vigo-Baiona tiene 13 polígonos y 498 bateas.',
    game: 'El mapa usa doce, con posiciones orientativas, y algunos se han corrido para que pase el barco.' },
];

const KEY = 'bateas.caderno';
const have = new Set(read<string[]>(KEY, []).filter((id) => CARDS.some((c) => c.id === id)));
export const cardsWon = () => have.size;

/** Mira si un suceso descubre una ficha. */
export function discover(e: SimEvent): Card | null {
  const card = CARDS.find((c) => !have.has(c.id) && c.when(e));
  if (!card) return null;
  have.add(card.id);
  write(KEY, [...have]);
  return card;
}

const node = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const link = (text: string, url: string) => Object.assign(node('a', text), { href: url, target: '_blank', rel: 'noopener noreferrer' });

export function notebook(): HTMLElement {
  const box = node('div', '', 'notebook');
  for (const c of CARDS) {
    if (!have.has(c.id)) {
      const p = node('p', '', 'locked');
      p.append(node('b', 'Por descubrir'), node('small', c.hint));
      box.append(p);
      continue;
    }
    const d = node('details'), s = node('summary', c.title), real = node('p', c.real), game = node('p', c.game), src = node('p', '', 'src');
    real.prepend(node('b', 'Real', 'tag real'));
    game.prepend(node('b', 'En el juego', 'tag game'));
    src.append('Fuente: ', ...c.sources.flatMap((k, i) => [i ? '; ' : '', link(SOURCES[k].name, SOURCES[k].url)]));
    d.append(s, real, game, src);
    box.append(d);
  }
  return box;
}

export function credits(): HTMLElement {
  const box = node('div', '', 'credits');
  const p = (title: string, ...rest: (string | Node)[]) => { const q = node('p'); q.append(node('b', `${title}. `), ...rest); box.append(q); };
  p('Costa y lugares', 'Datos de © los colaboradores de ', link('OpenStreetMap', 'https://www.openstreetmap.org/copyright'), ', con licencia ODbL. Simplificada para el juego.');
  p('Polígonos y bateas', 'Posiciones orientativas. No valen para navegar.');
  p('Inventado', 'Mareas rojas, cierres, precios, contratos, temporales, vecinas y Obdulia. No sirve para saber si una zona está abierta ni si un mejillón se puede comer.');
  p('Relieve y villas', 'Generados; no son la topografía real.');
  p('Datos reales', 'Los del Caderno, cada uno con su fuente. Este juego no tiene relación con el Consello Regulador, la Xunta ni el Intecmar.');
  p('Banderas autonómicas', 'Imágenes de Wikimedia Commons, reducidas; en Aragón se ha centrado el escudo y Castilla-La Mancha se ha llevado a sus proporciones. ',
    ...FLAG_CREDITS.flatMap((c, i) => [i ? '; ' : '', link(flagDef(c.id).name, c.page), ` (${c.author}, `, c.url ? link(c.license, c.url) : c.license.toLowerCase(), ')']), '. Las adaptaciones de las CC BY-SA mantienen su licencia.');
  p('Banderas frikis', 'Diseños originales de este juego.');
  p('Hecho con', link('Three.js', 'https://threejs.org'), ' (MIT) y la letra ', link('Overpass', 'https://overpassfont.org'), ' (OFL). ', link('Licencias completas', '/licencias.txt'), '. El sonido se genera en tu aparato.');
  return box;
}
