import * as T from 'three';
import { CONFIG } from '../config';
import { RAFTS } from '../sim/places';
import { makeRng } from '../sim/rng';
import type { Sim, Task } from '../sim/sim';
import { SHELLS, box, fuse, painted, shellGeometry, tube } from './kit';
import { air } from './sea';

/** De cerca se notan más los tonos: azul, violeta y pardo. */
const HERO_SHELLS = ['#26344f', '#2c4163', '#1a2338', '#383450', '#4b3f3d'].map((c) => new T.Color(c));
const LEN = 11, PER = 150, HERO = 300, TOP = -0.9;
/** Meses de verdad (0 a 17, como en la maqueta) para una talla del juego. */
export const realMonths = (size: number) => Math.min(19, (size / CONFIG.cycle.bestFrom) * 17);
/** Medida del mejillón y radio de la cuerda según los meses, con la fórmula de la maqueta. */
const measure = (months: number) => ({ s: 0.05 + 0.25 * (months / 17) ** 0.8, r: 0.02 + (0.19 * months) / 17 });
export type UnderTask = Extract<Task, { kind: 'sow' | 'reinforce' | 'collect' | 'split' | 'harvest' }>;
/** Tareas que se ven por debajo de la batea. */
export const isUnder = (t: Task | null): t is UnderTask => !!t && (t.kind === 'sow' || t.kind === 'split' || t.kind === 'harvest');

type Seed = [x: number, y: number, z: number, a: number, b: number, k: number];

/** Bajo la batea, en metros: la escena de la maqueta, con una cuerda protagonista que hace lo que haces tú. */
export class Underwater {
  /** Parte de las cuerdas de fondo que se dibuja, para equipos justos. */
  detail = 1;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(52, 1, 0.1, 200);
  private mussels: T.InstancedMesh;
  private seeds: Seed[] = [];
  private ropeCount = 0;
  private grown = -1;
  private top: T.Mesh;
  private lid = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshBasicMaterial({ color: '#1b8f99' }));
  private fish: T.InstancedMesh;
  private shoal: number[][] = [];
  private dust: T.Points;
  private beams = new T.Group();

  private heroes = [new T.Group(), new T.Group()];
  private hero: T.InstancedMesh;
  private heroSeeds: Seed[] = [];
  private luck: number[] = [];
  private rings: T.Mesh[] = [];
  private blade: T.Mesh;
  private net: T.Mesh;
  private drops: T.InstancedMesh;
  private falling: { x: number; y: number; z: number; v: number; r: number; s: number }[] = [];
  /** Lo último visto de la tarea, para notar cuerdas nuevas y fallos. */
  private seen: Task | null = null;
  private done = 0;
  private slide = 0;
  private lift = 0;
  private apart = [0, 0, 0];
  private o = new T.Object3D();

  constructor() {
    const S = this.scene, rnd = makeRng(77), o = this.o;
    S.background = new T.Color('#0f6a70');
    S.fog = new T.FogExp2('#0f6a70', 0.021);
    S.add(new T.HemisphereLight('#d9fff4', '#4f9a97', 1.15 * Math.PI));
    const sun = new T.DirectionalLight('#eafff4', 0.7 * Math.PI);
    sun.position.set(6, 20, 8);
    S.add(sun);

    // superficie vista desde abajo
    this.top = new T.Mesh(new T.PlaneGeometry(240, 240), new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { t: air.t, murk: { value: new T.Color('#0f6a70') } },
      vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float t;uniform vec3 murk;varying vec2 p;void main(){float r=length(p);float s=sin(p.x*.9+t+2.*sin(p.y*.35+t*.4))*sin(p.y*1.1-t*.8+2.*sin(p.x*.3));vec3 c=mix(vec3(.70,.96,.90),vec3(.16,.56,.57),smoothstep(0.,40.,r));c+=.28*smoothstep(.45,1.,s)*(1.-smoothstep(10.,50.,r));gl_FragColor=vec4(mix(c,murk,smoothstep(35.,95.,r)),1.);}',
    }));
    this.top.rotation.x = Math.PI / 2;
    this.lid.rotation.x = -Math.PI / 2;
    this.lid.position.y = 0.01;
    S.add(this.top, this.lid);

    const wood: T.BufferGeometry[] = [];
    for (let i = 0; i < 21; i++) wood.push(box(26, 0.22, 0.22, '#7b5535', 0, 0.55, -10 + i));
    for (let i = 0; i < 6; i++) wood.push(box(0.45, 0.5, 21, '#4f3621', -11.5 + i * 4.6, 0.2, 0));
    for (const x of [-9.2, 9.2]) for (const z of [-6.5, 6.5]) wood.push(tube(1.35, 5, '#d8662f', x, -0.35, z, 0, Math.PI / 2, 20));
    S.add(new T.Mesh(fuse(wood), painted()));

    const bed = new T.PlaneGeometry(240, 240, 70, 70);
    bed.rotateX(-Math.PI / 2);
    const b = bed.attributes.position;
    for (let i = 0; i < b.count; i++) b.setY(i, -18 + 0.7 * Math.sin(b.getX(i) * 0.2) * Math.cos(b.getZ(i) * 0.17) + rnd() * 0.25);
    bed.computeVertexNormals();
    S.add(new T.Mesh(bed, new T.MeshLambertMaterial({ color: '#8f9b78' })));

    const beam = new T.MeshBasicMaterial({ color: '#d9fff0', transparent: true, opacity: 0.045, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    for (let i = 0; i < 9; i++) {
      const m = new T.Mesh(new T.CylinderGeometry(0.5, 2.4, 19, 10, 1, true), beam);
      m.position.set(-18 + i * 4.6 + rnd() * 2, -9, -13 + rnd() * 26);
      m.rotation.z = 0.28;
      this.beams.add(m);
    }
    S.add(this.beams);

    // cuerdas de fondo, barajadas: al cosechar se van quitando salteadas
    const ropes: [number, number][] = [];
    for (let i = 0; i < 11; i++)
      for (let j = 0; j < 8; j++) {
        const x = -11 + i * 2.2, z = -8.7 + j * 2.5;
        if ((Math.abs(Math.abs(x) - 9.2) < 2.7 && Math.abs(Math.abs(z) - 6.5) < 1.5) || (j === 7 && i > 2 && i < 8)) continue;
        ropes.push([x, z]);
      }
    for (let i = ropes.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ropes[i], ropes[j]] = [ropes[j], ropes[i]]; }
    this.ropeCount = ropes.length;
    const cord = new T.MeshLambertMaterial({ color: '#cdb98a' });
    const lines = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, LEN + 0.8, 5), cord, ropes.length);
    ropes.forEach(([x, z], i) => { o.position.set(x, -LEN / 2 + 0.2, z); o.updateMatrix(); lines.setMatrixAt(i, o.matrix); });
    S.add(lines);
    const skin = new T.MeshPhongMaterial({ specular: '#7fa8c4', shininess: 42, emissive: '#080f1b' });
    this.mussels = new T.InstancedMesh(shellGeometry(6, 4), skin, ropes.length * PER);
    for (const [x, z] of ropes)
      for (let k = 0; k < PER; k++) {
        this.mussels.setColorAt(this.seeds.length, SHELLS[(this.seeds.length * 7) % 5]);
        this.seeds.push([x, -1 - ((k + rnd() * 0.8) / PER) * (LEN - 1.2), z, rnd() * 6.283, rnd() * 2.4 - 1.2, 0.75 + rnd() * 0.5]);
      }
    this.mussels.frustumCulled = false;
    S.add(this.mussels);

    // la cuerda protagonista, y su gemela para cuando hay grúa grande
    this.hero = new T.InstancedMesh(shellGeometry(10, 7), skin, HERO);
    for (let i = 0; i < HERO; i++) {
      this.hero.setColorAt(i, HERO_SHELLS[(i * 7) % 5]);
      this.heroSeeds.push([0, TOP - ((i + rnd() * 0.8) / HERO) * (LEN - 1.2), 0, i * 2.4 + rnd(), rnd() * 2 - 1, 0.75 + rnd() * 0.5]);
      this.luck.push(rnd());
    }
    const twin = new T.InstancedMesh(this.hero.geometry, skin, HERO);
    twin.instanceMatrix = this.hero.instanceMatrix;
    twin.instanceColor = this.hero.instanceColor;
    [this.hero, twin].forEach((m, i) => {
      m.frustumCulled = false;
      const line = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, LEN + 1, 7), cord);
      line.position.y = -LEN / 2 + 0.2;
      this.heroes[i].add(line, m);
      this.heroes[i].position.set(i * 1.5, 0, 9.4);
      S.add(this.heroes[i]);
    });
    this.net = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 1, 9, 26, true), new T.MeshBasicMaterial({ color: '#f5f1e6', wireframe: true, transparent: true, opacity: 0.4 }));
    this.heroes[0].add(this.net);
    for (const k of [1, 2]) {
      const m = new T.Mesh(new T.TorusGeometry(0.55, 0.05, 8, 28), new T.MeshBasicMaterial({ color: '#43e6a0', fog: false }));
      m.rotation.x = Math.PI / 2;
      m.position.y = TOP - (k / 3) * (LEN - 1.2);
      this.rings.push(m);
      this.heroes[0].add(m);
    }
    this.blade = new T.Mesh(fuse([box(0.75, 0.05, 0.3, '#e9eef0', 0.62, 0, 0), box(0.4, 0.13, 0.13, '#d8662f', 1.15, 0, 0)]), painted({ emissive: '#445a5e' }));
    this.heroes[0].add(this.blade);
    this.drops = new T.InstancedMesh(this.hero.geometry, new T.MeshPhongMaterial({ color: '#1f2b47', specular: '#7fa8c4', shininess: 50 }), 60);
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    S.add(this.drops);

    // peces y plancton
    const fin = new T.SphereGeometry(1, 10, 8), f = fin.attributes.position;
    for (let i = 0; i < f.count; i++) {
      const x = f.getX(i);
      let y = f.getY(i) * 0.45, z = f.getZ(i) * 0.16;
      if (x < -0.6) { y *= 1 + (-0.6 - x) * 4.2; z *= 0.4; }
      f.setXYZ(i, x < -0.9 ? x - 0.3 : x, y, z);
    }
    fin.computeVertexNormals();
    this.shoal = Array.from({ length: 34 }, (_, i) => [13 + rnd() * 7 + (i % 2) * 3, -3 - rnd() * 11, i < 20 ? i * 0.075 : rnd() * 6.28, 0.34 + rnd() * 0.2, 0.1 + (i % 2) * 0.025]);
    this.fish = new T.InstancedMesh(fin, new T.MeshPhongMaterial({ color: '#7fa3ad', specular: '#ffffff', shininess: 60 }), this.shoal.length);
    this.fish.frustumCulled = false;
    const pv: number[] = [], pg = new T.BufferGeometry();
    for (let i = 0; i < 700; i++) pv.push((rnd() - 0.5) * 50, -rnd() * 17, (rnd() - 0.5) * 50);
    pg.setAttribute('position', new T.Float32BufferAttribute(pv, 3));
    this.dust = new T.Points(pg, new T.PointsMaterial({ color: '#d8ffe9', size: 0.07, transparent: true, opacity: 0.65 }));
    S.add(this.fish, this.dust);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Color del agua: clara, turbia con temporal o rojiza si la marea ya ha llegado. */
  private water(above: boolean, red: number, gloom: number) {
    const c = new T.Color(above ? '#cdeaf0' : '#0f6a70');
    if (!above) c.lerp(new T.Color('#5d2f1e'), red * 0.75).lerp(new T.Color('#0a3b42'), gloom * 0.6);
    const fog = this.scene.fog as T.FogExp2;
    (this.scene.background as T.Color).copy(c);
    fog.color.copy(c);
    (this.top.material as T.ShaderMaterial).uniforms.murk.value.copy(c);
    fog.density = above ? 0.013 : 0.021 + 0.018 * Math.max(red, gloom);
    this.lid.visible = above;
    this.top.visible = !above;
    this.beams.visible = !above && gloom < 0.5;
  }

  private grow(months: number) {
    if (Math.abs(months - this.grown) < 0.15) return;
    this.grown = months;
    const { o } = this, { s, r } = measure(months);
    this.seeds.forEach(([x, y, z, a, b, k], i) => {
      o.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      o.rotation.set(b, -a, b * 0.8);
      o.scale.setScalar(s * k);
      o.updateMatrix();
      this.mussels.setMatrixAt(i, o.matrix);
    });
    this.mussels.instanceMatrix.needsUpdate = true;
  }

  private swim(t: number) {
    const { o } = this;
    this.shoal.forEach(([r, y, a, s, v], i) => {
      const u = a + t * v;
      o.position.set(Math.cos(u) * r * 1.25, y + 0.4 * Math.sin(t * 0.5 + a * 5), Math.sin(u) * r * 0.6 - 8);
      o.rotation.set(0, -u - Math.PI / 2 + 0.12 * Math.sin(t * 5 + i), 0);
      o.scale.setScalar(s * 0.8);
      o.updateMatrix();
      this.fish.setMatrixAt(i, o.matrix);
    });
    this.fish.instanceMatrix.needsUpdate = true;
    this.dust.position.y = Math.sin(t * 0.2) * 0.4;
  }

  /** Mejillones de la protagonista: talla, tramos separados y cuáles se ven. */
  private dress(months: number, shown: (i: number, y: number) => boolean, swell = 1) {
    const { o } = this, { s, r } = measure(months);
    this.heroSeeds.forEach(([, y, , a, b, k], i) => {
      const third = Math.min(2, Math.floor(((TOP - y) / (LEN - 1.2)) * 3)), q = r * swell * (0.55 + 0.65 * this.luck[i]);
      o.position.set(Math.cos(a) * q + this.apart[third], y, Math.sin(a) * q);
      o.rotation.set(b, -a, b * 0.8);
      o.scale.setScalar(shown(i, y) ? s * k * 1.05 : 0.0001);
      o.updateMatrix();
      this.hero.setMatrixAt(i, o.matrix);
    });
    this.hero.instanceMatrix.needsUpdate = true;
  }

  private spill(n: number, months: number, y: number) {
    const { s } = measure(months);
    for (let i = 0; i < n; i++) this.falling.push({ x: Math.random() * 0.8 - 0.4, y: y - Math.random() * 5, z: 9.4 + Math.random() * 0.8 - 0.2, v: 0.8 + Math.random(), r: Math.random() * 6, s: s * (0.8 + Math.random() * 0.4) });
    this.falling = this.falling.slice(-60);
  }

  /** Durante sembrar, desdoblar y cosechar. */
  renderTask(renderer: T.WebGLRenderer, sim: Sim, t: UnderTask, dt: number, calm: boolean) {
    const now = air.t.value, ease = calm ? 1 : 1 - Math.exp(-9 * dt);
    const spot = t.job ? t.job.spot : t.raft!.spot, size = t.raft && t.kind !== 'sow' ? t.raft.size : t.kind === 'harvest' ? CONFIG.cycle.bestFrom : t.kind === 'split' ? 2.6 : 0;
    const months = t.kind === 'sow' ? 0.9 : realMonths(size);
    if (this.seen !== t) {
      this.seen = t;
      this.done = 0;
      this.slide = calm ? 0 : 1;
      this.lift = 0;
      this.apart = [0, 0, 0];
      this.falling = [];
    }
    this.water(false, Math.min(1, Math.max(0, air.front.value - RAFTS[spot].x + 1.2)), sim.stormy ? 1 : 0);
    this.grow(months);
    const left = t.kind === 'sow' ? 0 : t.kind === 'harvest' ? (t.raft ? t.raft.ropes / CONFIG.raft.ropes : t.left / CONFIG.jobs.ropes) : 1;
    this.mussels.count = Math.round(this.ropeCount * left * this.detail) * PER;

    const twin = t.kind === 'harvest' && !!t.raft && sim.crane && t.left > 1;
    this.heroes[1].visible = twin;
    this.net.visible = t.kind === 'sow';
    this.blade.visible = t.kind === 'split';
    for (const r of this.rings) r.visible = t.kind === 'split';

    let to = 0;
    if (t.kind === 'harvest') {
      if (t.scores.length > this.done) {
        const lost = 1 - t.scores[t.scores.length - 1];
        if (lost > 0) this.spill(Math.ceil(lost * 45), months, this.lift - 1);
        this.done = t.scores.length;
        this.slide = calm ? 0 : 1;
        this.lift = 0;
      }
      to = t.lift ? t.lift.t * (LEN - 1) : 0;
      this.lift += (to - this.lift) * (t.lift ? 1 : ease);
      this.dress(months, () => true);
    } else if (t.kind === 'sow') {
      const n = t.hits.length, tied = t.hits.filter((h) => h !== null).length;
      this.dress(months, (i, y) => {
        const h = t.hits[Math.min(n - 1, Math.floor(((TOP - y) / (LEN - 1.2)) * n))];
        return h !== null && this.luck[i] < 0.2 + 0.8 * h;
      }, 2.2);
      const long = Math.max(0.001, (tied / n) * (LEN - 1.2));
      this.net.scale.y += (long - this.net.scale.y) * ease;
      this.net.position.y = TOP - this.net.scale.y / 2;
    } else if (t.kind === 'split') {
      if (t.rope * 2 + t.cuts.length !== this.done) {
        const k = t.scores[t.scores.length - 1] ?? 1;
        if (k < 0.7) this.spill(Math.ceil((1 - k) * 14), months, TOP - (LEN / 3) * Math.max(1, t.cuts.length));
        if (!t.cuts.length) { this.slide = calm ? 0 : 1; this.apart = [0, 0, 0]; }
        this.done = t.rope * 2 + t.cuts.length;
      }
      const goal = [t.cuts.length ? -1.15 : 0, 0, t.cuts.length > 1 ? 1.15 : 0];
      goal.forEach((g, i) => (this.apart[i] += (g - this.apart[i]) * ease));
      this.dress(months, () => true, 1.5);
      this.blade.position.y = TOP - Math.min(1, Math.max(0, t.at)) * (LEN - 1.2);
    }
    this.slide += (0 - this.slide) * (calm ? 1 : 1 - Math.exp(-7 * dt));
    this.heroes.forEach((h, i) => {
      h.position.set(i * 1.5 - (twin ? 0.75 : 0) + this.slide * 7, this.lift, 9.4);
      h.rotation.z = calm ? 0 : (t.rough ? 0.06 * Math.sin(now * 2.1 + i) : 0.012 * Math.sin(now * 0.9 + i)) + this.slide * 0.12;
    });

    const { o } = this;
    this.falling = this.falling.filter((d) => d.y > -14);
    this.falling.forEach((d, i) => {
      d.y -= d.v * dt * 2.2;
      d.r += dt * 2;
      o.position.set(d.x + 0.15 * Math.sin(d.y * 2 + d.r), d.y, d.z);
      o.rotation.set(d.r, d.r * 0.7, 0);
      o.scale.setScalar(d.s);
      o.updateMatrix();
      this.drops.setMatrixAt(i, o.matrix);
    });
    this.drops.count = this.falling.length;
    this.drops.instanceMatrix.needsUpdate = true;

    this.swim(now);
    const sway = calm ? 0 : 0.35 * Math.sin(now * 0.25), close = this.camera.aspect < 0.8 ? 5 : 0;
    this.camera.position.set(-3.4 + sway, -5.4 + (calm ? 0 : 0.12 * Math.sin(now * 0.7)), 17.6 + close);
    this.camera.lookAt(0.2, -4.7, 8);
    // con mala mar baila también lo que ves, no sólo las marcas
    if (t.rough && !calm) { this.camera.rotateZ(0.05 * Math.sin(now * 1.9)); this.camera.position.y += 0.3 * Math.sin(now * 2.3); }
    renderer.render(this.scene, this.camera);
  }

  /** Arranque: `t` va de 0 a 1. */
  render(renderer: T.WebGLRenderer, t: number, calm: boolean) {
    for (const h of this.heroes) h.visible = false;
    this.mussels.count = this.ropeCount * PER;
    // en el último cuarto se ve crecer de cría a talla comercial
    this.grow(t < 0.75 ? 13 : 17 * Math.min(1, (t - 0.75) / 0.2));
    // primera frase: la batea vista desde fuera; después, inmersión
    const above = t < 0.24, dive = Math.min(1, Math.max(0, (t - 0.24) / 0.1)), a = calm ? 0.8 : 0.5 + t * 0.7;
    const r = above ? 27 : 25, y = above ? 11 : calm ? -7 : -1.5 - 5.5 * dive;
    this.water(above, 0, 0);
    this.swim(t * 24);
    this.camera.position.set(-r * Math.cos(a), y, r * Math.sin(a));
    this.camera.lookAt(0, above ? -2 : -5.5, 0);
    renderer.render(this.scene, this.camera);
    this.heroes[0].visible = true;
  }
}
