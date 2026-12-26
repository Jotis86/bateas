import { loadFlag } from '../flags';
import type { Look } from '../look';
import { encodeReto, retoLink } from '../reto';
import type { Sim } from '../sim/sim';
import { CONFIG } from '../config';
import { SIZE, cardData, drawCard, toBlob, type Shape } from './card';
import { eur } from './format';

export type Snap = (look: Look, w: number, h: number, shape: Shape) => HTMLCanvasElement;
const isTouch = () => document.body.classList.contains('touch');

/** Copia aunque la página no sea segura (http en la wifi de casa). */
async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* plan B */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;opacity:0;font-size:16px';
  document.body.append(t);
  t.select();
  t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* ni así */ }
  t.remove();
  return ok;
}

/** Enlace y texto con los que se presume o se reta. */
function message(sim: Sim, look: Look, fair: boolean): { link: string; text: string } {
  const data = cardData(sim, look);
  return {
    link: fair ? retoLink(encodeReto({ seed: sim.seed, result: data.money, month: data.over ? CONFIG.time.months : data.month, look })) : location.origin + location.pathname,
    text: data.over ? `${eur(data.money)} y rango de «${data.rank}» con mis bateas en la ría de Vigo.${fair ? ' ¿Lo mejoras con la misma campaña?' : ''}`
      : `Voy por ${eur(data.money)} en el mes ${data.month + 1} con mis bateas en la ría de Vigo.${fair ? ' ¿Te atreves con la misma campaña?' : ''}`,
  };
}

/** Retar sin más pasos: el menú del sistema en el móvil o el enlace copiado. */
export async function dare(sim: Sim, look: Look, toast: (t: string, cls?: string) => void) {
  const { link, text } = message(sim, look, true);
  if (isTouch() && typeof navigator.share === 'function') {
    try { return await navigator.share({ text, url: link }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const ok = await copy(`${text}\n${link}`);
  toast(ok ? 'Reto copiado: pégaselo a quien se atreva' : 'No se ha podido copiar. Prueba en Compartir', ok ? 'good' : 'bad');
}

/** Panel de compartir: tarjeta en los dos formatos y un enlace que reta a jugar la misma campaña. */
export function sharePanel(sim: Sim, look: Look, snap: Snap, fair: boolean, toast: (t: string, cls?: string) => void): HTMLElement {
  const box = document.createElement('div'), data = cardData(sim, look), pic = document.createElement('img'), tabs = document.createElement('div'), acts = document.createElement('div');
  box.className = 'share';
  tabs.className = 'tabs';
  acts.className = 'acts';
  pic.alt = `Tarjeta: ${data.rank}, ${eur(data.money)}, a bordo del ${look.boat}`;
  const { link, text } = message(sim, look, fair);
  let shape: Shape = innerWidth < innerHeight ? 'tall' : 'wide', file: File | null = null, url = '';
  const made = new Map<Shape, Promise<File>>();
  const make = (s: Shape) => {
    if (!made.has(s)) made.set(s, loadFlag(look.flag).then(() => drawCard(data, s, snap(look, ...SIZE[s], s))).then(toBlob).then((b) => new File([b], `bateas-${s === 'tall' ? 'vertical' : 'horizontal'}.jpg`, { type: 'image/jpeg' })));
    return made.get(s)!;
  };
  const show = async (s: Shape) => {
    shape = s;
    file = null;
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shape === s)));
    try {
      const f = await make(s);
      if (shape !== s) return;
      file = f;
      if (url) URL.revokeObjectURL(url);
      pic.src = url = URL.createObjectURL(f);
      pic.className = s;
    } catch { toast('No ha salido la imagen, pero el enlace vale', 'bad'); }
  };
  for (const [s, label] of [['tall', 'Vertical'], ['wide', 'Horizontal']] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.shape = s;
    b.onclick = () => void show(s);
    tabs.append(b);
  }
  const act = (label: string, run: () => unknown, main = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (main) b.className = 'main';
    b.onclick = () => void run();
    acts.append(b);
  };
  const download = () => {
    if (!file) return toast('La imagen aún se está revelando');
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
  };
  // el menú del sistema sólo existe en móvil y en páginas seguras (https)
  if (isTouch() && typeof navigator.share === 'function')
    act('Compartir', async () => {
      const all = { text: `${text}\n${link}`, files: file ? [file] : [] };
      try { await navigator.share(file && navigator.canShare?.(all) ? all : { text, url: link }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('No se ha podido compartir: copia el enlace', 'bad'); }
    }, true);
  act('Descargar imagen', download, !acts.children.length);
  act('Copiar texto y enlace', async () => { const ok = await copy(`${text}\n${link}`); toast(ok ? 'Copiado: pégalo donde quieras' : 'Copia el enlace a mano, está debajo', ok ? 'good' : 'bad'); });
  const out = document.createElement('input');
  Object.assign(out, { readOnly: true, value: link });
  out.setAttribute('aria-label', 'Enlace');
  out.onfocus = () => out.select();
  box.append(tabs, pic, acts, out);
  void show(shape);
  return box;
}
