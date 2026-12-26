import { FLAGS, flagCanvas, flagDef, type Tab } from '../flags';
import { HOMES, MAX, PAINT, cleanName, type Look } from '../look';
import { flagsWon, hasFlag } from '../logros';

/** Su dibujo cuenta el secreto: hasta ganarla sólo se ve un paño liso y la pista. */
const SECRET = 'findomundo';
const blank = () => {
  const c = Object.assign(document.createElement('canvas'), { width: 120, height: 80 }), g = c.getContext('2d')!;
  g.fillStyle = '#6b8a92';
  g.fillRect(0, 0, 120, 80);
  return c;
};

/** Formulario del barco: avisa de cada cambio para verlo en 3D al momento. */
export function boatForm(look: Look, change: (l: Look) => void): HTMLElement {
  const box = document.createElement('div'), now = { ...look };
  box.className = 'boatform';
  const set = <K extends keyof Look>(k: K, v: Look[K]) => { now[k] = v; change({ ...now }); };
  const row = (text: string, el: HTMLElement) => {
    const l = document.createElement('label'), s = document.createElement('span');
    s.textContent = text;
    l.append(s, el);
    return l;
  };
  const name = (k: 'skipper' | 'boat', text: string, hint: string) => {
    const i = document.createElement('input');
    Object.assign(i, { type: 'text', maxLength: MAX[k], value: now[k], placeholder: hint, autocomplete: 'off', spellcheck: false });
    i.setAttribute('autocapitalize', 'words');
    i.setAttribute('enterkeyhint', 'done');
    i.oninput = () => set(k, cleanName(i.value, MAX[k]));
    return row(text, i);
  };
  const home = document.createElement('select');
  for (const h of HOMES) home.add(new Option(h, h, false, h === now.home));
  home.onchange = () => set('home', home.value);

  const swatches = (text: string, list: { id: string; label: string; paint: (b: HTMLElement) => void }[], k: 'hull' | 'cabin' | 'stripe') => {
    const f = document.createElement('div'), t = document.createElement('span'), r = document.createElement('div');
    f.className = 'swatches';
    f.setAttribute('role', 'radiogroup');
    f.setAttribute('aria-label', text);
    t.textContent = text;
    for (const o of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = o.label;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', o.label);
      b.setAttribute('aria-checked', String(now[k] === o.id));
      o.paint(b);
      b.onclick = () => {
        r.querySelectorAll('button').forEach((q) => q.setAttribute('aria-checked', String(q === b)));
        set(k, o.id as never);
      };
      r.append(b);
    }
    f.append(t, r);
    return f;
  };
  const paints = PAINT.map(([id, label]) => ({ id, label, paint: (b: HTMLElement) => { b.style.background = id; } }));
  box.append(name('skipper', 'Patrón o patrona', 'Tu nombre'), name('boat', 'Barco', 'Malo Será'), row('Puerto', home),
    flagPicker(now.flag, (id) => set('flag', id)), swatches('Casco', paints, 'hull'), swatches('Cabina', paints, 'cabin'), swatches('Franja', paints, 'stripe'));
  return box;
}

/** Pestañas y tira de banderas. Las que faltan se ven, con lo que hay que hacer para ganarlas. */
function flagPicker(chosen: string, pick: (id: string) => void): HTMLElement {
  const box = document.createElement('div'), tabs = document.createElement('div'), strip = document.createElement('div'), note = document.createElement('small');
  box.className = 'flags';
  tabs.className = 'tabs';
  strip.className = 'strip';
  strip.setAttribute('role', 'radiogroup');
  strip.setAttribute('aria-label', 'Bandera');
  note.setAttribute('aria-live', 'polite');
  const frikis = FLAGS.filter((f) => f.tab === 'frikis').length;
  const tell = (id: string) => { const f = flagDef(id); note.textContent = hasFlag(id) ? f.name : `${f.name}. ${f.how}`; note.classList.toggle('lock', !hasFlag(id)); };
  const show = (tab: Tab) => {
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    strip.replaceChildren(...FLAGS.filter((f) => f.tab === tab).map((f) => {
      const b = document.createElement('button'), free = hasFlag(f.id);
      b.type = 'button';
      b.title = b.ariaLabel = free ? f.name : `${f.name}, sin conseguir. ${f.how}`;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(f.id === chosen));
      if (!free) b.className = 'locked';
      b.append(f.id === 'ninguna' ? '✕' : free || f.id !== SECRET ? flagCanvas(f.id, 80) : blank());
      b.onclick = () => {
        tell(f.id);
        if (!free) return;
        chosen = f.id;
        strip.querySelectorAll('button').forEach((q) => q.setAttribute('aria-checked', String(q === b)));
        pick(f.id);
      };
      return b;
    }));
    tell(chosen);
    strip.scrollTo(0, 0);
    strip.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  for (const [tab, label] of [['comunidades', 'Comunidades'], ['frikis', `Frikis ${flagsWon()}/${frikis}`], ['otras', 'Otras']] as [Tab, string][]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tab = tab;
    b.textContent = label;
    b.onclick = () => show(tab);
    tabs.append(b);
  }
  box.append(tabs, strip, note);
  show(flagDef(chosen).tab);
  requestAnimationFrame(() => strip.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  return box;
}
