import { FLAGS, HOMES, MAX, PAINT, cleanName, drawFlag, type Flag, type Look } from '../look';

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

  const swatches = (text: string, list: { id: string; label: string; paint: (b: HTMLElement) => void }[], k: 'flag' | 'hull' | 'cabin' | 'stripe') => {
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
  const flags = (Object.keys(FLAGS) as Flag[]).map((id) => ({
    id, label: FLAGS[id], paint: (b: HTMLElement) => {
      b.className = 'flag';
      if (id === 'ninguna') { b.textContent = '✕'; return; }
      const c = document.createElement('canvas');
      c.width = 90; c.height = 60;
      drawFlag(c.getContext('2d')!, id, 90, 60);
      b.append(c);
    },
  }));
  box.append(name('skipper', 'Patrón o patrona', 'Tu nombre'), name('boat', 'Barco', 'Malo Será'), row('Puerto', home),
    swatches('Bandera', flags, 'flag'), swatches('Casco', paints, 'hull'), swatches('Cabina', paints, 'cabin'), swatches('Franja', paints, 'stripe'));
  return box;
}
