import { read, write } from './store';

// Todo el sonido se sintetiza aquí: ni un archivo que descargar ni licencia que atender.

const KEY = 'bateas.sonido';
export interface Mix { /** Ventas, avisos, aciertos. */ effects: number; /** Motor, mar y viento. No hay música. */ ambient: number; /** La ría alrededor: puertos, campanas, lluvia, grillos. */ world: number; muted: boolean }
/** Lo que suena de fondo según la partida. */
/** Lo que hay cerca del barco, de 0 a 1. */
export interface Around { port: number; bells: number; rain: number; crickets: number; fire: number; rockets: number; ferry: number; horn: boolean; gulls: number }
export interface Scene { around: Around | null; playing: boolean; speed: number; storm: number; under: boolean; /** Izado, 0 a 1; null si no se iza. */ lift: number | null }

export class Sound {
  readonly mix: Mix;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: { effects: GainNode; ambient: GainNode; world: GainNode };
  private noise!: AudioBuffer;
  private engine!: { gain: GainNode; low: OscillatorNode; high: OscillatorNode; beat: OscillatorNode; filter: BiquadFilterNode };
  private sea!: { gain: GainNode; filter: BiquadFilterNode };
  private wind!: { gain: GainNode; filter: BiquadFilterNode };
  private winch!: { gain: GainNode; tone: OscillatorNode; click: OscillatorNode };
  private gull = 4;
  private bell = 9;
  private pop = 1;
  private clank = 5;
  private drizzle!: { gain: GainNode };
  private quay!: { gain: GainNode };
  private crickets!: { gain: GainNode };
  private fire!: { gain: GainNode };

  constructor() {
    const m = read<Partial<Mix> & { volume?: number }>(KEY, {});
    const level = (v: unknown, other: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : other), old = level(m.volume, 0.7);
    this.mix = { effects: level(m.effects, old), ambient: level(m.ambient, old), world: level(m.world, level(m.ambient, old)), muted: m.muted === true };
    // los navegadores sólo dejan sonar tras un toque o una tecla
    const wake = () => this.start();
    for (const e of ['pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(e, wake, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend();
      else if (this.ctx) void this.ctx.resume().catch(() => { /* esperará al próximo toque */ });
    });
  }

  get running() { return this.ctx?.state === 'running'; }

  set(mix: Partial<Mix>) {
    Object.assign(this.mix, mix);
    write(KEY, this.mix);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.mix.muted ? 0 : 1, t, 0.03);
    for (const k of ['effects', 'ambient', 'world'] as const) this.bus[k].gain.setTargetAtTime(this.mix[k] ** 1.6, t, 0.03);
  }
  get silent() { return this.mix.muted || (!this.mix.effects && !this.mix.ambient && !this.mix.world); }

  private start() {
    try {
      if (!this.ctx) this.build();
      if (this.ctx!.state !== 'running' && !document.hidden) void this.ctx!.resume().catch(() => {});
    } catch { /* sin audio también se navega */ }
  }

  private build() {
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const squash = c.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.ratio.value = 6;
    this.master = c.createGain();
    this.master.gain.value = this.mix.muted ? 0 : 1;
    this.master.connect(squash).connect(c.destination);
    const bus = (v: number) => { const g = c.createGain(); g.gain.value = v ** 1.6; g.connect(this.master); return g; };
    this.bus = { effects: bus(this.mix.effects), ambient: bus(this.mix.ambient), world: bus(this.mix.world) };
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const osc = (type: OscillatorType, f: number) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const gain = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; };
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const hiss = () => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random() * 3); return s; };
    const out = (g: GainNode) => { g.connect(this.bus.ambient); return g; };

    // motor diésel: dos tonos graves cortados por el golpe de los cilindros
    const e = { gain: out(gain(0)), low: osc('sawtooth', 42), high: osc('square', 84), beat: osc('sine', 11), filter: filter('lowpass', 260) };
    const chop = gain(0.6), depth = gain(0.4), soft = gain(0.35);
    e.beat.connect(depth).connect(chop.gain);
    e.low.connect(e.filter);
    e.high.connect(soft).connect(e.filter);
    e.filter.connect(chop).connect(e.gain);
    this.engine = e;
    // agua contra el casco, con vaivén
    const sea = { gain: out(gain(0)), filter: filter('lowpass', 500) }, swell = gain(0.7), slow = osc('sine', 0.17), sway = gain(0.3);
    slow.connect(sway).connect(swell.gain);
    hiss().connect(sea.filter).connect(swell).connect(sea.gain);
    this.sea = sea;
    const wind = { gain: out(gain(0)), filter: filter('bandpass', 420, 2.2) }, gust = osc('sine', 0.23), range = gain(170);
    gust.connect(range).connect(wind.filter.frequency);
    hiss().connect(wind.filter).connect(wind.gain);
    this.wind = wind;
    const far = (v: AudioNode) => { const g = gain(0); v.connect(g).connect(this.bus.world); return { gain: g }; };
    // orballo: siseo fino, sin golpes
    const mist = filter('bandpass', 5200, 0.5);
    hiss().connect(mist);
    this.drizzle = far(mist);
    // puerto: rumor grave de motores y voces
    const hum = filter('bandpass', 240, 0.8), murmur = gain(0.7), slowly = osc('sine', 0.31), depth2 = gain(0.3);
    slowly.connect(depth2).connect(murmur.gain);
    hiss().connect(hum).connect(murmur);
    this.quay = far(murmur);
    // grillos: un tono agudo troceado en trinos
    const sing = gain(0), trill = osc('square', 27), a = gain(0.5), verse = osc('square', 1.7), b = gain(0.5), gate = gain(0.5);
    trill.connect(a).connect(sing.gain);
    osc('sine', 4350).connect(sing);
    verse.connect(b).connect(gate.gain);
    sing.connect(gate);
    this.crickets = far(gate);
    const crackle = filter('bandpass', 900, 0.6), lick = gain(0.6), flick = osc('sawtooth', 7.3), c2 = gain(0.35);
    flick.connect(c2).connect(lick.gain);
    hiss().connect(crackle).connect(lick);
    this.fire = far(lick);
    // cabrestante: zumbido y trinquete que se aceleran al subir la cuerda
    const w = { gain: gain(0), tone: osc('triangle', 120), click: osc('square', 14) }, teeth = gain(0.5), bite = gain(0.5);
    w.click.connect(bite).connect(teeth.gain);
    w.tone.connect(teeth).connect(w.gain);
    w.gain.connect(this.bus.effects);
    this.winch = w;
  }

  /** Cada fotograma: ajusta los sonidos continuos. */
  update(s: Scene, dt: number) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime, go = (p: AudioParam, v: number, k = 0.12) => p.setTargetAtTime(v, t, k);
    const run = Math.min(1, s.speed / 1.35), mute = s.under ? 0.25 : 1;
    go(this.engine.gain.gain, s.playing ? (0.05 + 0.13 * run) * mute : 0);
    go(this.engine.low.frequency, 38 + 30 * run);
    go(this.engine.high.frequency, 76 + 61 * run);
    go(this.engine.beat.frequency, 8 + 13 * run);
    go(this.engine.filter.frequency, s.under ? 120 : 320 + 420 * run);
    go(this.sea.gain.gain, 0.1 + 0.12 * run + 0.16 * s.storm, 0.4);
    go(this.sea.filter.frequency, s.under ? 180 : 420 + 700 * run + 500 * s.storm, 0.3);
    go(this.wind.gain.gain, 0.55 * s.storm * mute, 0.8);
    go(this.winch.gain.gain, s.lift === null ? 0 : 0.14, 0.03);
    if (s.lift !== null) {
      go(this.winch.tone.frequency, 110 + 130 * s.lift, 0.03);
      go(this.winch.click.frequency, 13 + 15 * s.lift, 0.03);
    }
    this.surround(s, dt, go);
  }

  /** Lo que rodea al barco. Todo bajito y espaciado. */
  private surround(s: Scene, dt: number, go: (p: AudioParam, v: number, k?: number) => void) {
    const A = s.under ? null : s.around, on = A ? 1 - 0.8 * s.storm : 0;
    go(this.drizzle.gain.gain, A ? 0.05 * A.rain : 0, 0.8);
    go(this.quay.gain.gain, A ? 0.16 * A.port * on : 0, 0.8);
    go(this.crickets.gain.gain, A ? 0.03 * A.crickets * on : 0, 0.8);
    go(this.fire.gain.gain, A ? 0.09 * A.fire * on : 0, 0.6);
    // en portada y menús, sólo las gaviotas
    this.gull -= dt * (0.55 + (A?.port ?? 0));
    if (this.gull < 0) {
      this.gull = 6 + Math.random() * 9;
      if (!s.under && s.storm < 0.5 && Math.random() < (A?.gulls ?? 1)) this.cry();
    }
    if (!A || !on) return;
    this.bell -= dt;
    if (this.bell < 0) {
      this.bell = 38 + Math.random() * 30;
      if (A.bells > 0.15) for (let i = 0; i < 3; i++) for (const [r, v, l] of [[0.5, 0.5, 3.2], [1, 1, 2.6], [1.19, 0.5, 2], [2.02, 0.35, 1.2], [2.99, 0.18, 0.7]]) this.tone('sine', 392 * r, i * 1.25, l, 0.042 * v * A.bells * on, 392 * r, 0.006, 'world');
    }
    this.clank -= dt;
    if (this.clank < 0) {
      this.clank = 5 + Math.random() * 11;
      if (A.port > 0.3) for (const [r, v] of [[1, 1], [2.7, 0.5], [4.3, 0.3]]) this.tone('triangle', (520 + Math.random() * 60) * r, 0, 0.35, 0.02 * v * A.port, 500 * r, 0.003, 'world');
    }
    // bocina del barco de pasaje al zarpar
    if (A.horn && A.ferry > 0.05) for (const f of [174, 220]) this.tone('sawtooth', f, 0, 1.5, 0.035 * A.ferry * on, f * 0.985, 0.12, 'world');
    this.pop -= dt;
    if (A.rockets > 0.4 && this.pop < 0) {
      this.pop = 0.5 + Math.random() * 1.1;
      this.burst(420, 0, 0.5, 0.22 * A.rockets, 70, 0.008, 'world');
    }
  }

  // --- sonidos sueltos

  private tone(type: OscillatorType, f: number, at: number, length: number, volume: number, to = f, attack = 0.005, bus: keyof Sound['bus'] = 'effects') {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.bus[bus]);
    o.start(t);
    o.stop(t + length + 0.05);
  }
  private burst(f: number, at: number, length: number, volume: number, to = f, attack = 0.01, bus: keyof Sound['bus'] = 'effects') {
    const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = this.noise;
    b.type = 'lowpass';
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(b).connect(g).connect(this.bus[bus]);
    s.start(t, Math.random(), length + 0.1);
  }
  private cry() {
    const n = 2 + Math.floor(Math.random() * 3), f = 1150 + Math.random() * 350, v = 0.018 + Math.random() * 0.03;
    for (let i = 0; i < n; i++) {
      this.tone('sawtooth', f * 1.25, i * 0.34, 0.27, v, f * 0.72, 0.05, 'world');
      this.tone('sine', f * 1.27, i * 0.34, 0.27, v * 1.6, f * 0.74, 0.05, 'world');
    }
  }

  /** `level` sube el tono: racha de aciertos. */
  play(what: 'bell' | 'tide' | 'storm' | 'hit' | 'miss' | 'splash' | 'done' | 'bump' | 'end' | 'buy' | 'reject' | 'flag' | 'beast', level = 0) {
    if (!this.running) return;
    if (what === 'bell') for (const k of [0, 0.32]) for (const [r, v, l] of [[1, 0.2, 1.8], [2.01, 0.11, 1.2], [2.74, 0.08, 0.8], [4.1, 0.05, 0.4]]) this.tone('sine', 880 * r, k, l, v);
    // bocina de niebla, dos veces
    if (what === 'tide') for (const k of [0, 0.95]) { this.tone('sawtooth', 147, k, 0.8, 0.13, 139, 0.08); this.tone('triangle', 220, k, 0.8, 0.13, 208, 0.08); }
    if (what === 'storm') { this.burst(1400, 0, 0.4, 0.9, 250); this.burst(520, 0.12, 2.8, 2, 80, 0.12); this.burst(300, 0.9, 2.4, 1.6, 60, 0.3); }
    if (what === 'hit') { const k = 2 ** (Math.min(5, level) / 6); this.tone('triangle', 660 * k, 0, 0.12, 0.16); this.tone('triangle', 990 * k, 0.05, 0.14, 0.12); }
    // caja registradora: palanca, cajón y campanilla
    if (what === 'buy') { this.burst(2600, 0, 0.07, 0.5, 900, 0.003); this.burst(900, 0.11, 0.12, 0.6, 200, 0.004); this.tone('sine', 1320, 0.2, 0.7, 0.14); this.tone('sine', 2640, 0.2, 0.4, 0.07); }
    // tampón y dos notas que bajan
    if (what === 'reject') { this.burst(420, 0, 0.2, 1.1, 90, 0.004); this.tone('sawtooth', 196, 0.12, 0.28, 0.1, 185); this.tone('sawtooth', 147, 0.42, 0.55, 0.11, 131); }
    if (what === 'flag') [659, 784, 988, 1319].forEach((f, i) => this.tone('triangle', f, i * 0.08, i === 3 ? 0.7 : 0.2, 0.12));
    // algo muy grande, muy abajo
    if (what === 'beast') { this.tone('sawtooth', 62, 0, 2.6, 0.16, 41, 0.5); this.tone('sine', 93, 0.2, 2.8, 0.22, 55, 0.6); this.burst(500, 0.5, 2.6, 1, 90, 0.5); this.tone('sawtooth', 55, 3, 2.2, 0.12, 37, 0.5); }
    if (what === 'miss') this.tone('triangle', 190, 0, 0.2, 0.2, 110);
    if (what === 'splash') this.burst(1900, 0, 0.7, 0.5, 300, 0.03);
    if (what === 'done') [523, 659, 784].forEach((f, i) => this.tone('triangle', f, i * 0.09, 0.3, 0.13));
    if (what === 'bump') { this.burst(260, 0, 0.3, 0.6, 70); this.tone('sine', 85, 0, 0.25, 0.35, 45); }
    if (what === 'end') [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, i * 0.17, i === 3 ? 1.2 : 0.4, 0.15));
  }

  /** Silencio y un volumen para cada cosa. */
  control(): HTMLElement {
    const box = document.createElement('div'), b = document.createElement('button'), rows = document.createElement('div');
    box.className = 'volume';
    b.type = 'button';
    const list = ([['effects', 'Efectos'], ['ambient', 'Mar y motor'], ['world', 'La ría']] as const).map(([k, name]) => {
      const l = document.createElement('label'), t = document.createElement('span'), r = document.createElement('input');
      t.textContent = name;
      Object.assign(r, { type: 'range', min: '0', max: '100', step: '5' });
      r.oninput = () => { this.set({ [k]: Number(r.value) / 100, muted: false }); show(); };
      r.onchange = () => { if (k === 'effects') this.play('hit'); };
      l.append(t, r);
      rows.append(l);
      return [k, r] as const;
    });
    const show = () => {
      const off = this.silent;
      b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.500h4l5-4v13l-5-4H4z"/><path d="${off ? 'M16.500 9.500l5 5M21.500 9.500l-5 5' : 'M16.500 9q2.500 3 0 6M19 6.500q4.500 5.500 0 11'}"/></svg>`;
      b.setAttribute('aria-label', off ? 'Activar el sonido' : 'Silenciar');
      b.setAttribute('aria-pressed', String(off));
      for (const [k, r] of list) r.value = String(this.mix.muted ? 0 : Math.round(this.mix[k] * 100));
    };
    b.onclick = () => {
      const off = this.silent, none = !this.mix.effects && !this.mix.ambient && !this.mix.world;
      this.set({ muted: !off, ...(none ? { effects: 0.7, ambient: 0.7, world: 0.7 } : {}) });
      show();
      if (off) this.play('hit');
    };
    show();
    box.append(b, rows);
    return box;
  }
}
