import { smooth } from './kit';

// Por dónde va el tráfico. Derrotas calculadas sobre el agua navegable: tests/ria.test.ts comprueba que no pisan costa ni bateas.

type P = [number, number];
export class Route {
  readonly length: number;
  private at: number[] = [0];
  constructor(readonly pts: P[]) {
    for (let i = 1; i < pts.length; i++) this.at.push(this.at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.length = this.at[pts.length - 1];
  }
  private raw(s: number): P {
    const v = Math.min(this.length, Math.max(0, s));
    let i = 1;
    while (i < this.at.length - 1 && this.at[i] < v) i++;
    const f = (v - this.at[i - 1]) / (this.at[i] - this.at[i - 1]), a = this.pts[i - 1], b = this.pts[i];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  /** Punto y rumbo a `s` del principio, con las esquinas redondeadas. */
  pose(s: number): { x: number; z: number; h: number } {
    const e = 0.12, a = this.raw(s - e), b = this.raw(s), c = this.raw(s + e);
    return { x: (a[0] + b[0] + c[0]) / 3, z: (a[1] + b[1] + c[1]) / 3, h: Math.atan2(-(c[1] - a[1]), c[0] - a[0]) };
  }
  /** Va y viene sin parar: navega, espera, da la vuelta y vuelve. */
  shuttle(t: number, speed: number, rest: number): { x: number; z: number; h: number; v: number; trip: number; leaving: boolean } {
    const go = this.length / speed, all = 2 * (go + rest), trip = Math.floor(t / all), q = t - trip * all, back = q >= go + rest, u = back ? q - go - rest : q;
    // sale y llega despacio
    const ease = (w: number) => { const a = 0.12; return w < a ? (w * w) / (2 * a * (1 - a)) : w > 1 - a ? 1 - ((1 - w) * (1 - w)) / (2 * a * (1 - a)) : (w - a / 2) / (1 - a); };
    const w = Math.min(1, u / go), s = ease(w) * this.length, p = this.pose(back ? this.length - s : s), turn = u > go ? smooth(0.15, 0.85, (u - go) / rest) * Math.PI : 0;
    return { ...p, h: p.h + (back ? Math.PI : 0) + turn, v: u > go ? 0 : Math.min(1, w / 0.12, (1 - w) / 0.12), trip, leaving: !back };
  }
}

export const ROUTES = {
  /** Vigo – Cangas, por el canal entre los dos polígonos. */
  pasaje: new Route([[2.35, 0.73], [0.05, 0.4], [-0.15, 0.1], [-0.19, -0.5], [-0.4, -0.72], [-0.95, -0.82], [-1.9, -0.82]]),
  /** Vigo – Cíes, sólo con playa. */
  illas: new Route([[2.2, 0.85], [0.15, 1.13], [-2.7, 2.78], [-7.2, 2.78], [-10.2, 3.18]]),
  /** Pesqueros: a la boca y vuelta, y ría adentro. */
  mar: new Route([[0.2, 1.63], [-1.25, 2.03], [-5.65, 6.38], [-10.15, 7.38], [-13.4, 9.18]]),
  rande: new Route([[1.7, -1.17], [4.3, -1.47], [5.0, -1.77], [7.15, -3.12], [7.35, -3.5], [8.1, -4.17], [9.3, -4.72]]),
  /** Barco grande: viene de fuera del mapa y se queda al resguardo de las Cíes. */
  grande: new Route([[-26, 15], [-14.6, 10.48], [-9.8, 8.7]]),
};
/** Veleros: centro y radio de la vuelta. */
export const SAILS: [number, number, number][] = [[-3.5, 3.6, 0.6], [-6, 3.9, 0.9], [-7.4, 5.2, 0.9], [-8.7, 3.9, 0.7], [-8.8, 10.6, 1.0], [-6.6, 8.6, 0.9]];
