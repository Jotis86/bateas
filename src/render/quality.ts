/** Baja la calidad sola si el equipo no llega a 30 fps. Nunca la vuelve a subir: evita que vaya y venga. */
export class Quality {
  level = 0;
  private time = 0;
  private frames = 0;
  /** Al empezar y tras cada bajada se deja asentar. */
  private wait = 1.5;

  constructor(private top: number, private seconds = 2, private fps = 28) {}

  /** Un fotograma de `dt` segundos. Devuelve si acaba de bajar. */
  feed(dt: number): boolean {
    // un parón suelto (cambiar de pestaña, cargar) no dice nada del equipo
    if (dt > 0.4 || this.level >= this.top) return false;
    if (this.wait > 0) { this.wait -= dt; return false; }
    this.time += dt;
    this.frames++;
    if (this.time < this.seconds) return false;
    const slow = this.frames / this.time < this.fps;
    this.time = this.frames = 0;
    if (!slow) return false;
    this.level++;
    this.wait = 1;
    return true;
  }
}
