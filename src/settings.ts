import { read, write } from './store';

// Opciones de quien juega: se quedan en el navegador.

const KEY = 'bateas.opciones';
export const SIZES = [['Normal', 1], ['Grande', 1.18], ['Enorme', 1.36]] as const;
const system = matchMedia('(prefers-reduced-motion: reduce)');
const saved = read<{ text?: unknown; calm?: unknown }>(KEY, {});
const now = { text: saved.text === 1 || saved.text === 2 ? saved.text : 0, calm: saved.calm === true };

/** Menos movimiento: lo pide el sistema o la opción del juego. */
export const calm = { get matches() { return system.matches || now.calm; } };

function apply() {
  document.documentElement.style.setProperty('--z', String(SIZES[now.text][1]));
  document.body.classList.toggle('calm', calm.matches);
}
function set(change: Partial<typeof now>) {
  Object.assign(now, change);
  write(KEY, now);
  apply();
}
system.addEventListener('change', apply);
apply();

/** Tamaño de texto y movimiento; el sonido lo pone `sound`. */
export function settingsPanel(sound: HTMLElement): HTMLElement {
  const box = document.createElement('div'), sizes = document.createElement('div'), title = document.createElement('b'), move = document.createElement('label'), check = document.createElement('input'), text = document.createElement('span');
  box.className = 'settings';
  title.textContent = 'Tamaño del texto';
  sizes.className = 'tabs';
  sizes.setAttribute('role', 'group');
  sizes.setAttribute('aria-label', 'Tamaño del texto');
  SIZES.forEach(([name], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.setAttribute('aria-pressed', String(i === now.text));
    b.onclick = () => {
      set({ text: i as 0 | 1 | 2 });
      sizes.querySelectorAll('button').forEach((q, k) => q.setAttribute('aria-pressed', String(k === i)));
    };
    sizes.append(b);
  });
  check.type = 'checkbox';
  check.checked = calm.matches;
  check.disabled = system.matches;
  check.onchange = () => set({ calm: check.checked });
  text.textContent = system.matches ? 'Menos movimiento (lo pide tu sistema)' : 'Menos movimiento';
  move.className = 'check';
  move.append(check, text);
  box.append(sound, title, sizes, move);
  return box;
}
