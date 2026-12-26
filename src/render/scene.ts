import * as T from 'three';
import { X, Y, shore } from '../sim/coast';
import { PORTS, RAFTS, ZONES } from '../sim/places';
import type { Sim } from '../sim/sim';
import type { Look } from '../look';
import { Boat, Wake } from './boat';
import { box, fuse, painted, smooth, tint, tube } from './kit';
import { makeLand, raftGeometry } from './land';
import { ground } from './relief';
import { mist } from '../sim/edge';
import { Abyss } from './abyss';
import { Feasts } from './feasts';
import { Folk } from './folk';
import { Glows, lit, pixels } from './ghost';
import { Traffic, tone } from './traffic';
import { NOON, makeYear, moment, surprise, type Moment, type Surprise, type Year } from './year';
import { FOG, THICK, air, makeRain, makeSea, makeSky } from './sea';
import { Underwater, isUnder } from './underwater';

// La maqueta usa three r128, sin gestión de color: así los tonos salen iguales.
T.ColorManagement.enabled = false;

const CLEAR = new T.Color('#cdeaf0'), DARK = new T.Color('#83989f'), MURK = new T.Color('#c3d0d2'), PLAIN = new T.Color('#ffffff');
const GREY = new T.Color('#bccbd2'), GOLD = new T.Color('#f2c39b'), NIGHT = new T.Color('#2c3f5c'), SUN = new T.Color('#fff1d6'), LOW = new T.Color('#ffb06e'), MOON = new T.Color('#a9c0f5'), SKYLIGHT = new T.Color('#ffffff'), MOONLIGHT = new T.Color('#9fb6ea');

export interface Pose { x: number; z: number; heading: number }

/** Topónimos de la maqueta: x, altura, z. */
export const PLACES = ([['Vigo', -8.722, 42.228, 0.95], ['Cangas', -8.788, 42.27, 0.55], ['Moaña', -8.739, 42.289, 0.75], ['Redondela', -8.598, 42.288, 0.9], ['Illas Cíes', -8.905, 42.226, 0.8], ['Ponte de Rande', -8.6605, 42.2885, 1.1], ['Baiona', -8.85, 42.115, 0.5], ['O Morrazo', -8.75, 42.315, 2]] as const)
  .map(([name, a, b, y]) => ({ name, x: X(a), y, z: Y(b) }));
const ALL = new Set(RAFTS.map((_, i) => i));

export class View {
  readonly camera = new T.PerspectiveCamera(48, 1, 0.05, 140);
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private boat = new Boat();
  private wake = new Wake();
  private rain = makeRain();
  private lite = matchMedia('(pointer:coarse)').matches;
  private land = makeLand(this.lite);
  private traffic = new Traffic(this.lite);
  private folk = new Folk(this.land.places, this.lite);
  private feasts = new Feasts(this.land.places, this.lite);
  /** Luces que se mueven: barcos, coches, tren. */
  private glows = new Glows(260);
  /** Año de la campaña en marcha: sale de su semilla. */
  private year: Year = makeYear(0);
  private yearOf = -1;
  /** Cuánto se ve cada sorpresa, 0 a 1. */
  private shows: Record<Surprise, number> = { arroaces: 0, peces: 0, hogueras: 0, fuegos: 0, ardora: 0 };
  /** Lo que se oye desde donde está el barco. */
  readonly around = { port: 0, bells: 0, rain: 0, crickets: 0, fire: 0, rockets: 0, ferry: 0, horn: false, gulls: 1 };
  private level = 0;
  private abyss = new Abyss();
  /** Lo que asoma en el fin del mapa: por dónde va, de 0 a 1; null si no hay nadie. */
  omen: number | null = null;
  private lair: { x: number; z: number; face: number } | null = null;
  private light = new T.HemisphereLight('#ffffff', '#7fa58c', 0.62 * Math.PI);
  private sun = new T.DirectionalLight('#fff1d6', 0.75 * Math.PI);
  private rafts = new T.InstancedMesh(raftGeometry(), lit(painted(), 0.22), RAFTS.length);
  private marker!: T.Mesh;
  private fills: { fill: T.Mesh; edge: T.LineSegments }[] = [];
  private openFill = new T.MeshBasicMaterial({ color: '#43e6a0', transparent: true, opacity: 0.17, depthWrite: false });
  private shutFill = new T.MeshBasicMaterial({ color: '#ff4a36', transparent: true, opacity: 0.42, depthWrite: false });
  private openEdge = new T.LineBasicMaterial({ color: '#43e6a0' });
  private shutEdge = new T.LineBasicMaterial({ color: '#ff4a36' });
  private poles = new Map<number, { mesh: T.Group; color: string }>();
  // las banderas de las bateas van y vienen toda la campaña: comparten piezas para no llenar la memoria
  private pennant = new T.PlaneGeometry(0.1, 0.06).translate(0.05, 0, 0);
  private staff = fuse([tube(0.0045, 0.25, '#f5f1e6', 0, 0.155, 0), tint(new T.SphereGeometry(0.009, 8, 6), '#ffb000', 0, 0.283, 0)]);
  private staffPaint = painted();
  private jobCloth = new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide });
  private ownCloth = new T.MeshBasicMaterial({ color: '#d8662f', side: T.DoubleSide });
  private under = new Underwater();
  private look = new T.Vector3();
  private tmp = new T.Object3D();
  private camHeading = 0;
  private camLift = 0;
  private fresh = true;
  private last = { x: 0, z: 0 };
  private speed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.setQuality(0);
    // sombras de la maqueta: se calculan una vez, la tierra no se mueve
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    const S = this.scene;
    S.fog = new T.Fog(CLEAR.getHex(), FOG.near, FOG.far);
    // las luces de three moderno necesitan ×π para igualar r128
    this.sun.position.set(-16, 20, 14);
    this.sun.castShadow = true;
    // en móvil, la mitad de sombra: la memoria de vídeo es otra
    const side = matchMedia('(pointer:coarse)').matches ? 2048 : 4096;
    this.sun.shadow.mapSize.set(side, side);
    this.sun.shadow.bias = -0.001;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 70 });
    S.add(makeSky(), makeSea(), this.land.group, this.light, this.sun, this.boat.group, this.wake.mesh, this.rain, this.abyss.group, this.traffic.group, this.folk.group, this.feasts.group, this.glows.points);
    this.addZones();

    const size = () => {
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.under.resize(innerWidth / innerHeight);
      this.measure(innerHeight * this.renderer.getPixelRatio());
    };
    addEventListener('resize', size);
    size();
    this.size = size;
    // al volver de segundo plano, algunos móviles tiran el contexto: las sombras hay que rehacerlas
    canvas.addEventListener('webglcontextrestored', () => { this.renderer.shadowMap.needsUpdate = true; });
  }

  private measure(px: number) { pixels.value = px; this.folk.setHeight(px); this.feasts.setHeight(px); }

  private addZones() {
    const buoys: T.BufferGeometry[] = [];
    for (const z of ZONES) {
      const g = new T.PlaneGeometry(z.hw * 2 + 0.12, z.hh * 2 + 0.12);
      const fill = new T.Mesh(g, this.openFill), edge = new T.LineSegments(new T.EdgesGeometry(g), this.openEdge);
      for (const [m, y] of [[fill, 0.01], [edge, 0.012]] as const) {
        m.rotation.set(-Math.PI / 2, 0, z.rot);
        m.position.set(z.x, y, z.z);
        this.scene.add(m);
      }
      this.fills.push({ fill, edge });
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        const a = u * (z.hw + 0.06), b = v * (z.hh + 0.06), c = Math.cos(z.rot), s = Math.sin(z.rot), x = z.x + a * c + b * s, w = z.z - a * s + b * c;
        buoys.push(tint(new T.SphereGeometry(0.022, 8, 6), '#ffb000', x, 0.012, w), tube(0.004, 0.06, '#0b2b33', x, 0.05, w), box(0.018, 0.018, 0.004, '#ffb000', x, 0.085, w, 0, 0, 0.785));
      }
    }
    this.scene.add(new T.Mesh(fuse(buoys), painted()));
    RAFTS.forEach((_, i) => this.rafts.setColorAt(i, PLAIN));
    this.rafts.frustumCulled = false;
    this.scene.add(this.rafts);
    this.marker = new T.Mesh(new T.ConeGeometry(0.06, 0.13, 4), new T.MeshLambertMaterial({ color: '#ffb000', emissive: '#7a5200', flatShading: true }));
    this.marker.rotation.x = Math.PI;
    this.scene.add(this.marker);
  }

  private bob(t: number, k: number) {
    const o = this.tmp;
    RAFTS.forEach((r, i) => {
      o.position.set(r.x, 0.026 + 0.004 * k * Math.sin(t * 1.3 + r.x * 4 + r.z * 3), r.z);
      o.rotation.set(0.03 * k * Math.sin(t + r.x * 3), r.rot, 0.03 * k * Math.cos(t * 0.9 + r.z * 4));
      o.updateMatrix();
      this.rafts.setMatrixAt(i, o.matrix);
    });
    this.rafts.instanceMatrix.needsUpdate = true;
  }

  /** Banderas sobre tus bateas y las de los encargos. */
  private flags(sim: Sim, t: number, calm: boolean) {
    const want = new Map<number, string>();
    for (const j of sim.jobs) want.set(j.spot, '#ffffff');
    for (const r of sim.rafts) want.set(r.spot, '#d8662f');
    for (const [spot, f] of this.poles) if (want.get(spot) !== f.color) {
      this.scene.remove(f.mesh);
      this.poles.delete(spot);
      this.rafts.setColorAt(spot, PLAIN);
      this.rafts.instanceColor!.needsUpdate = true;
    }
    for (const [spot, color] of want) {
      if (this.poles.has(spot)) continue;
      const mesh = new T.Group(), r = RAFTS[spot];
      const cloth = new T.Mesh(this.pennant, color === '#ffffff' ? this.jobCloth : this.ownCloth);
      cloth.position.y = 0.245;
      mesh.add(new T.Mesh(this.staff, this.staffPaint), cloth);
      mesh.position.set(r.x, 0, r.z);
      this.scene.add(mesh);
      this.poles.set(spot, { mesh, color });
      this.rafts.setColorAt(spot, new T.Color().setRGB(...(color === '#ffffff' ? [1.35, 1.3, 1.15] : [1.75, 1.02, 0.7]) as [number, number, number]));
      this.rafts.instanceColor!.needsUpdate = true;
    }
    if (!calm) for (const [spot, f] of this.poles) f.mesh.children[1].rotation.y = 0.5 + 0.28 * Math.sin(t * 3 + spot);
  }

  /** Cielo, mar y luz según el parte: nubes desde el oeste antes del temporal y manchas antes de la marea. */
  private weather(sim: Sim, dt: number, x: number, z: number) {
    const go = (u: { value: number }, to: number, rate: number) => { u.value += (to - u.value) * (this.fresh ? 1 : 1 - Math.exp(-rate * dt)); };
    const q = sim.storm, near = q ? Math.min(1, (sim.time - q.warnAt) / (q.start - q.warnAt)) : 0;
    go(air.bank, q ? 0.25 + 0.75 * near : 0, 0.9);
    go(air.gloom, sim.stormy ? 1 : q ? 0.1 + 0.35 * near : 0, 1.2);
    const w = sim.tide && sim.time < sim.tide.start ? sim.tideChance : 0;
    go(air.hint, w, 0.8);
    air.front.value = sim.front;
    go(air.mist, mist(x, z), 2.5);
    // con un aviso en marcha la noche se aclara y se acaban las sorpresas: manda el parte
    const alert = !!q || (!!sim.tide && (sim.time < sim.tide.start + 8));
    go(this.watch, alert ? 1 : 0, 0.9);
    if (this.yearOf !== sim.seed) { this.yearOf = sim.seed; this.year = makeYear(sim.seed); }
    const M = moment(this.year, sim.time), s = surprise(this.year, sim.time);
    // la ardora no sale mientras haya marea roja: nadie debe confundirlas
    for (const k of Object.keys(this.shows) as Surprise[]) {
      const on = s?.kind === k && !alert && !(k === 'ardora' && sim.tide) ? smooth(0, 0.12, s.p) * smooth(1, 0.9, s.p) : 0;
      this.shows[k] += (on - this.shows[k]) * (this.fresh ? 1 : 1 - Math.exp(-(on ? 3 : 1.6) * dt));
    }
    this.sky(M, 1 - 0.4 * this.watch.value);
    air.ardora.value = this.shows.ardora;
    this.now = M;
  }
  private watch = { value: 0 };
  private now: Moment = NOON;

  /** Reparte la hora y el mes por cielo, mar, monte y luces. `deep`: lo cerrada que puede ser la noche. */
  private sky(M: Moment, deep: number) {
    const g = air.gloom.value, n = M.night * deep, d = M.glow * (1 - 0.7 * M.cloud) * (1 - g), m = air.mist.value;
    air.night.value = n;
    air.dusk.value = d;
    air.cloud.value = M.cloud;
    air.rain.value = M.rain * (1 - g);
    air.lamps.value = Math.max(smooth(0.15, 0.7, M.night), smooth(0.3, 0.85, g));
    const wet = M.rain * (1 - g);
    air.tone.value.set(...M.sea).multiplyScalar(1 - 0.16 * wet);
    air.tone.value.x *= 1 + 0.35 * wet;
    air.hills.value.set(...M.hills);
    air.leaves.value = M.leaves;
    air.haze.value.copy(CLEAR).lerp(GREY, 0.75 * M.cloud).lerp(GOLD, 0.62 * d).lerp(NIGHT, n).lerp(DARK, g * (1 - 0.6 * n)).lerp(MURK, 0.75 * m * (1 - 0.6 * g) * (1 - 0.7 * n));
    this.fogTo(m, 1 - 0.5 * M.rain);
    this.scene.fog!.color.copy(air.haze.value);
    this.light.color.copy(SKYLIGHT).lerp(LOW, 0.42 * d).lerp(MOONLIGHT, n);
    this.light.intensity = (0.62 - 0.16 * g) * (1 - 0.40 * n) * (0.86 + 0.14 * M.sun) * (1 - 0.12 * d) * Math.PI;
    this.sun.color.copy(SUN).lerp(LOW, d).lerp(MOON, n);
    this.sun.intensity = (0.75 - 0.55 * g) * M.sun * (1 - 0.62 * n) * (1 - 0.12 * d) * Math.PI;
  }

  /** Cierra la niebla: `m` va de 0 (bruma de siempre) a 1. */
  private fogTo(m: number, clear = 1) {
    const near = clear * FOG.near * (THICK.near / FOG.near) ** m, far = clear * FOG.far * (THICK.far / FOG.far) ** m;
    Object.assign(this.scene.fog as T.Fog, { near, far });
    air.sight.value.set(near, far);
  }
  /** Sitio para que asome: delante de la cámara, a un lado del barco y en agua. */
  private findLair(x: number, z: number) {
    const h = this.camHeading, fx = Math.cos(h), fz = -Math.sin(h);
    for (const [f, s] of [[1.75, 0.2], [1.75, -0.5], [1.3, 0.7], [1.3, -0.7], [0.9, 0]]) {
      const p = { x: x + fx * f - fz * s, z: z + fz * f + fx * s, face: h - Math.PI / 2 };
      if (shore(p.x, p.z) > 0.35) return p;
    }
    return null;
  }

  /** Escena submarina del arranque: `t` va de 0 a 1. */
  renderUnder(t: number, calm: boolean) {
    if (!calm) air.t.value = t * 24;
    this.under.render(this.renderer, t, calm);
  }

  /** Nueva partida: la cámara salta al barco en vez de volar hasta él. */
  reset() {
    this.fresh = true;
    this.wake.clear();
  }

  /** Escalones de calidad por debajo del normal. */
  static readonly LEVELS = 3;
  private size = () => {};
  /** 0 es la normal. Baja resolución, luego detalle bajo el agua y por último sombras. */
  setQuality(level: number) {
    this.level = level;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [1.75, 1.25, 1, 0.75][level]));
    this.under.detail = [1, 0.8, 0.55, 0.4][level];
    if (level === 3) this.sun.castShadow = false;
    this.size();
  }

  setLook(look: Look) { this.boat.setLook(look); }

  /** Giro del barco de la portada; se puede arrastrar. */
  spin = 2.5;
  private static readonly STAGE = { x: -1.55, z: 1.55 };
  /** Portada: el barco dando vueltas en medio de la ría, con hueco para el panel. */
  renderShow(sim: Sim, dt: number, calm: boolean) {
    if (!calm) { air.t.value += dt; this.spin += dt * 0.3; }
    const t = air.t.value, { x, z } = View.STAGE, w = innerWidth, h = innerHeight, tall = w < h;
    for (const u of [air.bank, air.gloom, air.hint, air.mist]) u.value = 0;
    this.fogTo(0);
    this.abyss.group.visible = false;
    air.front.value = -99;
    this.stage(View.STAGE, calm);
    this.rain.visible = this.marker.visible = false;
    this.calmWater();
    this.wake.clear();
    this.wake.mesh.visible = false;
    this.pose3d(x, z, 0.3, t, calm);
    this.boat.update(sim, 0, t, calm);
    if (!calm || this.fresh) this.bob(t, calm ? 0 : 1);
    const r = tall ? 0.78 : 0.5;
    this.camera.position.set(x + Math.cos(this.spin) * r, tall ? 0.3 : 0.2, z + Math.sin(this.spin) * r);
    this.camera.setViewOffset(w, h, tall ? 0 : -w * 0.17, tall ? h * 0.3 : 0, w, h);
    this.camera.lookAt(x, 0.05, z);
    // los banderines de tus bateas quedan a un palmo de esta cámara: taparían el barco
    this.showPoles(false);
    this.land.update(this.camera.position, View.STAGE, calm, this.level);
    this.renderer.render(this.scene, this.camera);
    this.showPoles(true);
    this.camera.clearViewOffset();
    this.wake.mesh.visible = true;
  }
  /** Portada y tarjeta: mediodía claro, con vida pero sin fiestas ni otros bateeiros pegados al panel. */
  private stage(boat: { x: number; z: number }, calm: boolean) {
    this.sky(NOON, 1);
    air.ardora.value = 0;
    air.boat.value.set(boat.x, boat.z);
    this.life({ ...boat, heading: 0, speed: 0 }, NOON, { arroaces: 0, peces: 0, hogueras: 0, fuegos: 0, ardora: 0 }, null, ALL, 0.1, calm);
  }
  /** Mueve todo lo que vive alrededor. */
  private life(boat: { x: number; z: number; heading: number; speed: number }, M: Moment, shows: Record<Surprise, number>, docked: number | null, busy: Set<number>, dt: number, calm: boolean) {
    const t = air.t.value, G = this.glows, still = calm ? { arroaces: 0, peces: 0 } : shows;
    G.clear();
    this.traffic.update(t, M, boat, still, busy, air.gloom.value, G, this.level);
    this.folk.update(t, dt, M, docked, boat, G, calm, this.level);
    this.feasts.update(t, M, shows, M.night, calm);
    // el tuyo: tope, farol de cubierta y luces de banda
    const k = air.lamps.value, c = Math.cos(boat.heading), n = -Math.sin(boat.heading);
    if (k > 0.05) {
      G.put(boat.x - c * 0.105, 0.155, boat.z - n * 0.105, tone('#fff1c8', 0.8 * k), 0.05);
      G.put(boat.x - c * 0.05, 0.1, boat.z - n * 0.05, tone('#ffc46a', 0.35 * k), 0.15);
      G.put(boat.x + c * 0.1 - n * 0.045, 0.062, boat.z + n * 0.1 + c * 0.045, tone('#38e07a', k), 0.035);
      G.put(boat.x + c * 0.1 + n * 0.045, 0.062, boat.z + n * 0.1 - c * 0.045, tone('#ff4a36', k), 0.035);
    }
    G.flush();
  }
  private showPoles(on: boolean) { for (const f of this.poles.values()) f.mesh.visible = on; }
  /** Polígonos abiertos: ni portada ni tarjeta enseñan los cierres de la partida. */
  private calmWater() {
    for (const f of this.fills) { f.fill.material = this.openFill; f.edge.material = this.openEdge; }
  }

  /** Foto del barco para la tarjeta, al tamaño pedido. */
  photo(sim: Sim, look: Look, w: number, h: number, tall: boolean): HTMLCanvasElement {
    const out = Object.assign(document.createElement('canvas'), { width: w, height: h }), ratio = this.renderer.getPixelRatio(), { x, z } = View.STAGE;
    const cam = new T.PerspectiveCamera(tall ? 40 : 34, w / h, 0.05, 140), { bank, gloom, hint, front, haze } = air, old = [bank.value, gloom.value, hint.value, front.value], thick = air.mist.value, fog = haze.value.clone();
    const hidden = [this.rain, this.marker, this.wake.mesh, this.abyss.group].map((o) => [o, o.visible] as const);
    bank.value = gloom.value = hint.value = air.mist.value = 0;
    this.fogTo(0);
    front.value = -99;
    this.stage(View.STAGE, true);
    for (const [o] of hidden) o.visible = false;
    this.calmWater();
    this.boat.setLook(look);
    this.pose3d(x, z, 0.3, 0, true);
    this.boat.update(sim, 0, 0, true);
    // tres cuartos de popa: se ven el nombre, la bandera y el puente de Rande
    const a = tall ? -3.02 : -2.85, r = tall ? 0.78 : 0.58;
    cam.position.set(x + Math.cos(a) * r, 0.24, z + Math.sin(a) * r);
    cam.setViewOffset(w, h, tall ? 0 : -w * 0.25, tall ? h * 0.2 : 0, w, h);
    cam.lookAt(x, 0.06, z);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.showPoles(false);
    this.land.update(cam.position, View.STAGE, true, this.level);
    this.renderer.render(this.scene, cam);
    this.showPoles(true);
    out.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0);
    this.renderer.setPixelRatio(ratio);
    this.size();
    [bank.value, gloom.value, hint.value, front.value] = old;
    air.mist.value = thick;
    this.fogTo(thick);
    haze.value.copy(fog);
    for (const [o, v] of hidden) o.visible = v;
    return out;
  }
  private pose3d(x: number, z: number, heading: number, t: number, calm: boolean) {
    const B = this.boat.group;
    B.position.set(x, calm ? 0 : 0.003 * Math.sin(t * 2.1), z);
    B.rotation.set(calm ? 0 : 0.02 * Math.sin(t * 1.9), heading, calm ? 0 : 0.012 * Math.sin(t * 2.4), 'YXZ');
  }

  /** Saltito del barco al cobrar o estrenar mejora. */
  cheer() { this.joy = 1; }
  private joy = 0;
  /** Lo cerca que está el sitio al que vas, 0 a 1. */
  private near = 0;
  private aimAt = new T.Vector2();

  /** Devuelve si se está viendo bajo el agua. */
  render(sim: Sim, pose: Pose, goal: { x: number; z: number }, dt: number, calm: boolean): boolean {
    if (!calm) air.t.value += dt;
    const t = air.t.value, { x, z, heading } = pose;
    this.weather(sim, dt, x, z);
    if (isUnder(sim.task)) {
      this.under.renderTask(this.renderer, sim, sim.task, dt, calm);
      return true;
    }
    const g = air.gloom.value;
    if (dt > 0) {
      const v = Math.hypot(x - this.last.x, z - this.last.z) / dt;
      this.speed += ((v > 4 ? 0 : v) - this.speed) * (1 - Math.exp(-8 * dt));
    }
    this.last = { x, z };
    const B = this.boat.group;
    B.position.set(x, calm ? 0 : (0.003 + 0.009 * g) * Math.sin(t * 2.1), z);
    B.rotation.set(calm ? 0 : (0.02 + 0.13 * g) * Math.sin(t * 1.9), heading, calm ? 0 : 0.03 * this.speed + (0.012 + 0.07 * g) * Math.sin(t * 2.4), 'YXZ');
    this.joy = Math.max(0, this.joy - dt * 1.8);
    B.scale.setScalar(calm ? 1 : 1 + 0.16 * this.joy * Math.sin((1 - this.joy) * Math.PI * 3));
    this.boat.update(sim, this.speed, t, calm);
    this.wake.update(x, z, heading, this.speed, performance.now() / 1000);
    this.rain.visible = !calm && (g > 0.5 || air.rain.value > 0.03);
    air.boat.value.set(x, z);
    this.life({ x, z, heading, speed: this.speed }, this.now, this.shows, sim.moored?.kind === 'port' ? sim.moored.index : null, this.taken(sim), dt, calm);
    this.listen(x, z);
    if (!calm || this.fresh) this.bob(t, calm ? 0 : 1 + 2 * g);
    this.fills.forEach((f, i) => {
      f.fill.material = sim.closed[i] ? this.shutFill : this.openFill;
      f.edge.material = sim.closed[i] ? this.shutEdge : this.openEdge;
    });

    this.flags(sim, t, calm);
    this.marker.visible = Math.hypot(goal.x - x, goal.z - z) > 0.3;
    this.marker.scale.setScalar(Math.min(1.5, Math.max(0.5, Math.hypot(goal.x - x, goal.z - z) * 0.3)));
    this.marker.position.set(goal.x, 0.46 + (calm ? 0 : 0.03 * Math.sin(t * 4)), goal.z);
    if (!calm) this.marker.rotation.y = t * 1.5;

    const turn = Math.atan2(Math.sin(heading - this.camHeading), Math.cos(heading - this.camHeading));
    this.camHeading += this.fresh ? turn : turn * (1 - Math.exp(-1.8 * dt));
    const fx = Math.cos(this.camHeading), fz = -Math.sin(this.camHeading), far = Math.hypot(goal.x - x, goal.z - z);
    // al llegar se acerca y mira al sitio: se ve dónde amarrar
    this.near += ((sim.moored || far < 1.3 ? Math.min(1, Math.max(0.35, (1.5 - far) / 0.9)) : 0) - this.near) * (this.fresh ? 1 : 1 - Math.exp(-1.6 * dt));
    const back = (this.camera.aspect < 0.8 ? 2.3 : 1.75) * (1 - 0.28 * this.near), aim = far < 1.6 ? 0.4 * this.near : 0;
    // si hay monte en medio, la cámara sube
    let lift = 0;
    for (const k of [1, 0.75, 0.5, 0.25]) lift = Math.max(lift, (ground(x - fx * back * k, z - fz * back * k) + 0.22) / k - 0.62 * back);
    this.camLift += (lift - this.camLift) * (this.fresh ? 1 : 1 - Math.exp(-3 * dt));
    const ahead = 1.15 * (1 - 0.35 * this.near);
    this.aimAt.x += ((goal.x - x) * aim - this.aimAt.x) * (this.fresh ? 1 : 1 - Math.exp(-2.5 * dt));
    this.aimAt.y += ((goal.z - z) * aim - this.aimAt.y) * (this.fresh ? 1 : 1 - Math.exp(-2.5 * dt));
    this.look.set(x + fx * ahead + this.aimAt.x, 0, z + fz * ahead + this.aimAt.y);
    this.camera.position.set(x - fx * back, 0.62 * back + Math.max(0, this.camLift), z - fz * back);
    this.camera.lookAt(this.look);
    if (this.omen === null) this.lair = null;
    else {
      // sigue despacio a la cámara, para que un golpe de timón no lo saque de cuadro
      const to = this.findLair(x, z);
      if (!this.lair) this.lair = to;
      else if (to) { const k = 1 - Math.exp(-0.9 * dt); this.lair.x += (to.x - this.lair.x) * k; this.lair.z += (to.z - this.lair.z) * k; this.lair.face += Math.atan2(Math.sin(to.face - this.lair.face), Math.cos(to.face - this.lair.face)) * k; }
    }
    this.abyss.update(air.mist.value, air.haze.value, { x, z }, this.camera, t, this.lair && this.omen !== null ? { ...this.lair, p: this.omen } : null, calm);
    this.fresh = false;
    this.land.update(this.camera.position, pose, calm, this.level);
    this.renderer.render(this.scene, this.camera);
    return false;
  }

  /** Bateas donde no pinta nada otro bateeiro: las que tienen encargo tuyo y las de polígonos cerrados. */
  private taken(sim: Sim) {
    const s = new Set(sim.jobs.map((j) => j.spot));
    RAFTS.forEach((r, i) => { if (sim.closed[r.zone]) s.add(i); });
    return s;
  }
  /** Qué se oye aquí: lo usa el sonido. */
  private listen(x: number, z: number) {
    const A = this.around, M = this.now, near = (r: number, d: number) => smooth(r, r * 0.25, d), port = Math.min(...PORTS.map((p) => Math.hypot(p.x - x, p.z - z)));
    A.port = near(2.2, port) * (1 - 0.75 * M.night);
    A.bells = near(3, port);
    A.rain = air.rain.value;
    // grillos: noche cálida y tierra cerca
    A.crickets = M.night * smooth(0.55, 0.9, M.beach) * smooth(1.1, 0.2, shore(x, z)) * (1 - air.gloom.value);
    A.fire = this.shows.hogueras * near(3.2, Math.hypot(x + 1.45, z - 4.3));
    A.rockets = this.shows.fuegos;
    A.ferry = near(4, this.traffic.ambience.ferry);
    A.horn = this.traffic.ambience.horn;
    A.gulls = 1 - 0.95 * M.night;
  }

  get info() { return this.renderer.info.render; }
}
