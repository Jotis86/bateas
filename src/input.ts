import type { Input } from './sim/sim';

const MOVE: Record<string, [number, number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0],
  KeyS: [-1, 0], ArrowDown: [-1, 0],
  KeyA: [0, 1], ArrowLeft: [0, 1],
  KeyD: [0, -1], ArrowRight: [0, -1],
};
const one = (v: number) => Math.max(-1, Math.min(1, v));
/** Recorrido del joystick, px, y parte central que no cuenta. */
const REACH = 52, DEAD = 0.2;

/** Teclado y pantalla táctil. Los dos valen a la vez. */
export class Controls {
  private down = new Set<string>();
  private stick = { x: 0, y: 0 };
  /** Dedos que mantienen la acción. */
  private fingers = new Set<number>();
  /** Toque más corto que un fotograma: cuenta igual. */
  private tapped = false;
  private leaving = 0;

  constructor(onKey: (code: string) => void) {
    // al escribir un nombre o mover un control, las teclas son suyas
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    // lo que tenga el foco dentro de un menú (fichas, colores, enlaces) responde solo a Espacio e Intro
    const native = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'Enter') && !!(e.target as Element).closest?.('#modal :is(button, summary, a)');
    addEventListener('keydown', (e) => {
      if (typing(e)) {
        if (e.code === 'Enter' || e.code === 'Escape') (e.target as HTMLElement).blur();
        return;
      }
      if (native(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code in MOVE || e.code === 'Space') e.preventDefault();
      document.body.classList.remove('touch');
      if (!e.repeat) onKey(e.code);
      if (!e.repeat && e.code === 'Space') this.tapped = true;
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (typing(e) || native(e)) return;
      // sin esto, soltar espacio pulsaría el botón que tenga el foco
      if (e.code === 'Space') e.preventDefault();
      this.down.delete(e.code);
    });
    addEventListener('blur', () => this.release());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);
    if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
    // nada de menú contextual ni zoom al dejar el dedo puesto
    addEventListener('contextmenu', (e) => { if (document.body.classList.contains('touch')) e.preventDefault(); });
    addEventListener('gesturestart', (e) => e.preventDefault());
  }

  /** Joystick: aparece donde apoyas el dedo dentro de `zone`. */
  joystick(zone: HTMLElement, base: HTMLElement) {
    const knob = base.firstElementChild as HTMLElement;
    let id = -1, x0 = 0, y0 = 0;
    const end = (e?: PointerEvent) => {
      if (e && e.pointerId !== id) return;
      id = -1;
      this.stick = { x: 0, y: 0 };
      base.style.transform = knob.style.transform = '';
      base.classList.remove('on');
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      e.preventDefault();
      id = e.pointerId;
      try { zone.setPointerCapture(id); } catch { /* dedo ya levantado */ }
      const r = base.getBoundingClientRect();
      x0 = e.clientX; y0 = e.clientY;
      base.style.transform = `translate(${x0 - r.left - r.width / 2}px,${y0 - r.top - r.height / 2}px)`;
      base.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0, l = Math.hypot(dx, dy), k = Math.min(1, REACH / (l || 1));
      knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      const v = (d: number) => { const u = (d * k) / REACH; return Math.abs(u) < DEAD ? 0 : one(1.45 * (u - Math.sign(u) * DEAD)); };
      this.stick = { x: v(dx), y: v(dy) };
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(t, end);
    addEventListener('blur', () => end());
    this.dropStick = () => end();
  }
  private dropStick = () => {};

  /** Superficie que hace de botón de acción mientras `on` lo permita. */
  button(el: HTMLElement, on: () => boolean) {
    el.addEventListener('pointerdown', (e) => {
      if (!on()) return;
      e.preventDefault();
      this.fingers.add(e.pointerId);
      this.tapped = true;
    });
    const up = (e: PointerEvent) => this.fingers.delete(e.pointerId);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }

  /** Dejar la tarea desde un botón: como dar avante un momento. */
  leave() { this.leaving = 6; }
  release() {
    this.down.clear();
    this.fingers.clear();
    this.tapped = false;
    this.dropStick();
  }

  /** Se llama una vez por fotograma con pasos de simulación. */
  read(): Input {
    let throttle = -this.stick.y, turn = -this.stick.x;
    for (const k of this.down) {
      const m = MOVE[k];
      if (m) { throttle += m[0]; turn += m[1]; }
    }
    if (this.leaving > 0) { this.leaving--; throttle = 1; }
    const action = this.down.has('Space') || this.fingers.size > 0 || this.tapped;
    this.tapped = false;
    return { throttle: one(throttle), turn: one(turn), action };
  }
}
