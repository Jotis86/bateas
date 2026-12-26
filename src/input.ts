import type { Input } from './sim/sim';

const MOVE: Record<string, [number, number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0],
  KeyS: [-1, 0], ArrowDown: [-1, 0],
  KeyA: [0, 1], ArrowLeft: [0, 1],
  KeyD: [0, -1], ArrowRight: [0, -1],
};

export class Keyboard {
  private down = new Set<string>();

  constructor(onKey: (code: string) => void) {
    // al escribir un nombre o mover un control, las teclas son suyas
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    addEventListener('keydown', (e) => {
      if (typing(e)) {
        if (e.code === 'Enter' || e.code === 'Escape') (e.target as HTMLElement).blur();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code in MOVE || e.code === 'Space') e.preventDefault();
      if (!e.repeat) onKey(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (typing(e)) return;
      // sin esto, soltar espacio pulsaría el botón que tenga el foco
      if (e.code === 'Space') e.preventDefault();
      this.down.delete(e.code);
    });
    addEventListener('blur', () => this.down.clear());
  }

  read(): Input {
    let throttle = 0, turn = 0;
    for (const k of this.down) {
      const m = MOVE[k];
      if (m) { throttle += m[0]; turn += m[1]; }
    }
    const one = (v: number) => Math.max(-1, Math.min(1, v));
    return { throttle: one(throttle), turn: one(turn), action: this.down.has('Space') };
  }
}
