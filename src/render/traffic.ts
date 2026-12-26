import * as T from 'three';
import { PLAIN_LOOK } from '../look';
import { shore } from '../sim/coast';
import { OWN_SPOTS, RAFTS, cellAt, open, room } from '../sim/places';
import { makeRng } from '../sim/rng';
import { bateeiro, hull } from './boat';
import { type Glows, ghost } from './ghost';
import { box, fuse, gullGeometry, painted, smooth, tint, tube } from './kit';
import { ROUTES, SAILS } from './routes';
import type { Moment } from './year';

// Quien comparte la ría contigo. Nada de esto choca: si se acerca demasiado, se deshace.

const WHITE = '#f8f6ee', INK = '#0b2b33';

/** Barco de pasaje: dos cubiertas, ventanas corridas y gente arriba. */
function ferry(stripe: string, crowd: number): T.BufferGeometry {
  const p = [hull({ ...PLAIN_LOOK, hull: '#ffffff', stripe }).scale(1.75, 1.25, 1.35)], rnd = makeRng(3);
  p.push(box(0.3, 0.05, 0.105, WHITE, -0.03, 0.075, 0), box(0.302, 0.02, 0.107, '#33566a', -0.03, 0.08, 0), box(0.31, 0.006, 0.115, stripe, -0.03, 0.103, 0), box(0.075, 0.034, 0.08, WHITE, 0.085, 0.123, 0), box(0.077, 0.014, 0.082, '#33566a', 0.085, 0.127, 0), tube(0.002, 0.07, INK, 0.07, 0.17, 0), box(0.03, 0.03, 0.022, stripe, -0.15, 0.12, 0));
  for (const z of [-0.055, 0.055]) p.push(box(0.2, 0.002, 0.002, WHITE, -0.07, 0.122, z));
  for (let i = 0; i < crowd; i++) {
    const x = -0.13 + rnd() * 0.17, z = (rnd() - 0.5) * 0.085;
    p.push(box(0.008, 0.02, 0.008, ['#d8662f', '#0e7c86', '#ffb000', '#ffffff', '#c62a1c'][i % 5], x, 0.115, z), box(0.007, 0.007, 0.007, '#e9b995', x, 0.128, z));
  }
  return fuse(p);
}
/** Crucero: pisos y pisos de balcones, sin nombre ni bandera de nadie. */
function liner(): T.BufferGeometry {
  const p = [hull({ ...PLAIN_LOOK, hull: '#ffffff', stripe: '#33566a' }).scale(5.6, 3, 2.5)];
  for (let i = 0; i < 5; i++) p.push(box(1.08 - i * 0.07, 0.045, 0.22 - i * 0.008, WHITE, -0.08 - i * 0.02, 0.17 + i * 0.05, 0), box(1.06 - i * 0.07, 0.018, 0.224 - i * 0.008, '#54788a', -0.08 - i * 0.02, 0.172 + i * 0.05, 0));
  p.push(box(0.13, 0.12, 0.09, '#d8662f', -0.42, 0.46, 0, 0, 0, 0.15), box(0.16, 0.05, 0.2, '#33566a', 0.34, 0.41, 0), tube(0.004, 0.16, WHITE, 0.2, 0.5, 0));
  return fuse(p);
}
/** Mercante de contenedores. */
function cargo(): T.BufferGeometry {
  const p = [hull({ ...PLAIN_LOOK, hull: '#33566a', stripe: '#8fa3a8' }).scale(5.2, 2.7, 2.6)], C = ['#d8662f', '#2f6fa8', '#3f8f5b', '#c62a1c', '#f3d98b', '#8fa3a8'];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2 + ((i * 3 + j) % 3); k++) p.push(box(0.09, 0.042, 0.062, C[(i * 2 + j + k * 3) % 6], -0.3 + i * 0.096, 0.14 + k * 0.043, (j - 1) * 0.066));
  p.push(box(0.12, 0.3, 0.2, WHITE, -0.47, 0.26, 0), box(0.122, 0.03, 0.23, '#33566a', -0.47, 0.38, 0), box(0.05, 0.1, 0.06, '#d8662f', -0.55, 0.44, 0));
  return fuse(p);
}
function sail(): T.BufferGeometry {
  const tri = (a: number[], b: number[], c: number[], color: string) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a, b, c].flat(), 3)); g.computeVertexNormals(); return tint(g, color); };
  return fuse([hull({ ...PLAIN_LOOK, hull: '#ffffff', stripe: '#0e7c86' }).scale(0.75, 0.7, 0.62), tube(0.0022, 0.27, '#e9eef0', 0.01, 0.16, 0, 0, 0, 4), box(0.09, 0.003, 0.003, '#e9eef0', -0.038, 0.062, 0), tri([0.006, 0.066, 0], [-0.085, 0.066, 0.012], [0.006, 0.285, 0], '#ffffff'), tri([0.018, 0.05, 0], [0.1, 0.045, 0], [0.014, 0.25, 0.008], '#fbf3e2')]);
}
/** Arroaz: lomo oscuro, barriga clara, aleta y cola. */
function dolphin(): T.BufferGeometry {
  const g = new T.SphereGeometry(1, 12, 8), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), k = x > 0.55 ? 1 - 1.5 * (x - 0.55) : 0.45 + 0.55 * smooth(-1, 0.1, x); a.setXYZ(i, x * 0.085, a.getY(i) * 0.02 * k - 0.012 * x * x, a.getZ(i) * 0.018 * k); }
  g.computeVertexNormals();
  const fin = (p: number[]) => { const f = new T.BufferGeometry(); f.setAttribute('position', new T.Float32BufferAttribute(p, 3)); f.computeVertexNormals(); return tint(f, '#3f5866'); };
  return fuse([tint(g, '#56707e'), tint(new T.SphereGeometry(1, 8, 5), '#cfdadd', 0.012, -0.009, 0).scale(1, 1, 1).translate(-0.012, 0.009, 0).scale(0.052, 0.012, 0.0135).translate(0.012, -0.0105, 0), fin([0.012, 0.014, 0, -0.018, 0.014, 0, -0.02, 0.038, 0]), fin([-0.072, -0.01, 0, -0.105, -0.014, 0.03, -0.09, -0.012, 0, -0.072, -0.01, 0, -0.09, -0.012, 0, -0.105, -0.014, -0.03]), tube(0.0045, 0.02, '#56707e', 0.088, -0.013, 0, 0, Math.PI / 2, 6)]);
}
/** Cormorán, con las alas a secar. */
function shag(): T.BufferGeometry {
  const p = [tint(new T.SphereGeometry(1, 7, 5).scale(0.0075, 0.013, 0.007), '#1c2528', 0, 0.019, 0), tube(0.0024, 0.018, '#1c2528', 0.003, 0.036, 0, 0, -0.2, 5), box(0.011, 0.0034, 0.0032, '#d9a441', 0.01, 0.045, 0), box(0.0065, 0.006, 0.005, '#1c2528', 0.0045, 0.045, 0)];
  for (const s of [-1, 1]) p.push(box(0.003, 0.016, 0.017, '#2a3639', 0, 0.026, s * 0.013, s * 0.35), box(0.003, 0.013, 0.012, '#1c2528', 0, 0.025, s * 0.026, s * -0.5));
  return fuse(p);
}
/** Estela en uve para los demás. */
function vee(): T.BufferGeometry {
  const p: number[] = [], c: number[] = [];
  for (const s of [-1, 1]) for (const [x, z, a] of [[0.12, 0.05, 0.4], [-0.75, 0.3, 0], [-0.7, 0.36, 0], [0.12, 0.05, 0.4], [-0.7, 0.36, 0], [0.17, 0.05, 0.4], [-0.12, 0, 0.6], [-0.12, 0.05, 0.6], [-0.8, 0.06, 0]]) { p.push(x, 0, z * s); c.push(0.95, 0.99, 0.98, a); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 4));
  return g;
}

interface Ship { group: T.Group; body: T.Mesh; wake: T.Mesh; size: number }
export interface Ambience { /** Distancia al barco de pasaje, y si acaba de zarpar. */ ferry: number; horn: boolean }

export class Traffic {
  readonly group = new T.Group();
  readonly ambience: Ambience = { ferry: 99, horn: false };
  private wakeMat = ghost(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }), [0.45, 1.1]).mat;
  private vee = vee();
  private ship(g: T.BufferGeometry, near: [number, number], size: number): Ship {
    const group = new T.Group(), body = new T.Mesh(g, ghost(painted(), near, 0.16).mat), wake = new T.Mesh(this.vee, this.wakeMat);
    wake.scale.set(size, 1, size * 0.8);
    wake.position.y = 0.0075;
    group.add(body, wake);
    this.group.add(group);
    return { group, body, wake, size };
  }
  private ferry = this.ship(ferry('#2f6fa8', 7), [0.45, 0.95], 1.4);
  private isles = this.ship(ferry('#ffb000', 26), [0.45, 0.95], 1.4);
  private fishers = [this.ship(bateeiro({ ...PLAIN_LOOK, hull: '#2f6fa8', stripe: '#ffffff', cabin: '#ffffff' }), [0.35, 0.8], 1), this.ship(bateeiro({ ...PLAIN_LOOK, hull: '#c62a1c', stripe: '#f3d98b', cabin: '#f5f1e6' }), [0.35, 0.8], 1)];
  private big = this.ship(liner(), [1, 2], 3.4);
  private bigs = [this.big.body.geometry, cargo()];
  private workers: { spot: number; ship: Ship; boom: T.Mesh }[] = [];
  private sails: T.InstancedMesh;
  private sailShow = ghost(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), [0.3, 0.75], 0.12);
  private gulls: T.InstancedMesh;
  private shags: T.InstancedMesh;
  private shagSpots: { spot: number; x: number; z: number; rot: number }[] = [];
  private pod: T.InstancedMesh;
  private fish: T.InstancedMesh;
  private rings: T.InstancedMesh;
  private shoal: { x: number; z: number } | null = null;
  private side = 1;
  private wasLeaving = false;
  private o = new T.Object3D();

  constructor(lite: boolean) {
    const c = new T.Color(), rnd = makeRng(41);
    // otros bateeiros, cada uno en una batea que ni es ni puede ser tuya
    const looks = [['#0e7c86', '#ffffff'], ['#3f8f5b', '#f3d98b'], ['#8d3a2c', '#ffffff']];
    [2, 56, 129].slice(0, lite ? 2 : 3).forEach((spot, i) => {
      if (OWN_SPOTS.includes(spot) || !RAFTS[spot].berth) return;
      const r = RAFTS[spot], b = r.berth!, ship = this.ship(bateeiro({ ...PLAIN_LOOK, hull: looks[i][0], stripe: looks[i][1] }), [0.4, 0.9], 1);
      const boom = new T.Mesh(fuse([box(0.07, 0.007, 0.007, '#ffb000', 0.033, 0.012, 0, 0, 0, 0.35), box(0.06, 0.0055, 0.0055, '#ffcf5a', 0.092, 0.012, 0, 0, 0, -0.42), tube(0.0009, 0.034, INK, 0.119, -0.016, 0)]), ship.body.material as T.Material);
      ship.group.position.set(b.x, 0, b.z);
      // de costado a la batea, con la grúa de su lado
      ship.group.rotation.y = Math.atan2(-(r.z - b.z), r.x - b.x) + Math.PI / 2;
      ship.wake.visible = false;
      boom.position.set(-0.04, 0.094, 0.026);
      ship.group.add(boom);
      this.workers.push({ spot, ship, boom });
    });
    const many = (g: T.BufferGeometry, m: T.Material, n: number) => { const I = new T.InstancedMesh(g, m, n); I.frustumCulled = false; this.group.add(I); return I; };
    this.sails = many(sail(), this.sailShow.mat, lite ? 4 : SAILS.length);
    this.gulls = many(gullGeometry(), ghost(new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }), [0.4, 0.8]).mat, lite ? 8 : 18);
    const perch = RAFTS.map((r, spot) => ({ r, spot })).filter(({ spot }) => !OWN_SPOTS.includes(spot) && rnd() < 0.15).slice(0, lite ? 12 : 34);
    for (const { r, spot } of perch) for (let k = 0; k < 1 + Math.floor(rnd() * 1.8); k++) this.shagSpots.push({ spot, x: r.x + (rnd() - 0.5) * 0.15, z: r.z + (rnd() - 0.5) * 0.11, rot: rnd() * 6 });
    this.shags = many(shag(), ghost(painted(), [0.1, 0.2]).mat, this.shagSpots.length);
    this.shagSpots.forEach((s, i) => { this.o.position.set(s.x, 0.03, s.z); this.o.rotation.set(0, s.rot, 0); this.o.scale.setScalar(0.95); this.o.updateMatrix(); this.shags.setMatrixAt(i, this.o.matrix); });
    this.pod = many(dolphin(), painted({ side: T.DoubleSide }), 3);
    this.fish = many(fuse([tint(new T.SphereGeometry(1, 7, 5).scale(0.016, 0.0055, 0.003), '#dfeaf0', 0, 0, 0), box(0.007, 0.009, 0.001, '#8fa9b8', -0.018, 0, 0)]), painted({ emissive: '#30404a' }), 6);
    this.rings = many(new T.RingGeometry(0.6, 1, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#f2fbf9', transparent: true, opacity: 0.55, depthWrite: false }), 9);
    for (const [i, h] of ['#ffffff', '#f3d98b', '#ffffff', '#e8a48c'].entries()) for (let k = i; k < this.sails.count; k += 4) this.sails.setColorAt(k, c.set(h));
  }

  private place(s: Ship, p: { x: number; z: number; h: number; v: number }, t: number, sea: number, glow: Glows, night: number) {
    s.group.position.set(p.x, 0.003 * s.size ** 0.3 * Math.sin(t * 1.9 + s.size), p.z);
    s.group.rotation.set(0.02 * sea * Math.sin(t * 1.5 + p.x), p.h, 0, 'YXZ');
    s.wake.visible = p.v > 0.15;
    s.wake.scale.x = s.size * (0.4 + 0.6 * p.v);
    if (night < 0.05) return;
    // tope blanco, verde a estribor y rojo a babor
    const c = Math.cos(p.h), n = -Math.sin(p.h), k = s.size;
    glow.put(p.x - c * 0.08 * k, 0.11 + 0.055 * k, p.z - n * 0.08 * k, tone('#fff1c8', night), 0.05 + 0.02 * k);
    glow.put(p.x + c * 0.07 * k - n * 0.05 * k, 0.06 * k, p.z + n * 0.07 * k + c * 0.05 * k, tone('#38e07a', night), 0.035 + 0.01 * k);
    glow.put(p.x + c * 0.07 * k + n * 0.05 * k, 0.06 * k, p.z + n * 0.07 * k - c * 0.05 * k, tone('#ff4a36', night), 0.035 + 0.01 * k);
  }

  update(t: number, M: Moment, boat: { x: number; z: number; heading: number; speed: number }, show: { arroaces: number; peces: number }, busy: Set<number>, sea: number, glow: Glows, level: number) {
    const o = this.o, lamps = Math.max(M.night, sea * 0.7), P = ROUTES.pasaje.shuttle(t + 4, 0.42, 9);
    this.place(this.ferry, P, t, sea, glow, lamps);
    this.ambience.ferry = Math.hypot(P.x - boat.x, P.z - boat.z);
    const going = P.v > 0;
    this.ambience.horn = going && !this.wasLeaving;
    this.wasLeaving = going;
    if (lamps > 0.05) for (let i = -2; i < 3; i++) glow.put(P.x + Math.cos(P.h) * i * 0.055, 0.085, P.z - Math.sin(P.h) * i * 0.055, tone('#ffd98a', lamps), 0.06);

    this.isles.group.visible = M.beach > 0.6 && M.night < 0.95;
    if (this.isles.group.visible) this.place(this.isles, ROUTES.illas.shuttle(t + 20, 0.5, 10), t, sea, glow, lamps);

    const birds: { x: number; z: number; h: number }[] = [];
    [ROUTES.mar, ROUTES.rande].forEach((r, i) => {
      const p = r.shuttle(t + 13 + i * 31, 0.36 + 0.04 * i, 8);
      this.place(this.fishers[i], p, t, sea, glow, lamps);
      birds.push(p);
    });

    const g = ROUTES.grande.shuttle(t + 40, 0.4, 26), body = this.bigs[g.trip % 2];
    if (this.big.body.geometry !== body) this.big.body.geometry = body;
    this.place(this.big, g, t, 0, glow, lamps);
    if (lamps > 0.05) for (let i = -5; i < 6; i++) if (g.trip % 2 === 0 || i < -3) glow.put(g.x + Math.cos(g.h) * i * 0.09, 0.3 + 0.05 * (i & 1), g.z - Math.sin(g.h) * i * 0.09, tone('#ffd98a', lamps), 0.09);

    for (const w of this.workers) {
      w.ship.group.visible = !busy.has(w.spot) && M.night < 0.9;
      w.boom.rotation.y = 1.45 + 0.35 * Math.sin(t * 0.9 + w.spot);
      w.ship.group.position.y = 0.003 * Math.sin(t * 2 + w.spot);
    }

    // veleros: a dar vueltas, escorados, y de noche a casa
    this.sailShow.show.value = smooth(0.25, 0.7, M.beach) * (1 - smooth(0.2, 0.7, M.night)) * (1 - Math.min(1, sea * 1.5));
    this.sails.visible = this.sailShow.show.value > 0.02;
    if (this.sails.visible) {
      for (let i = 0; i < this.sails.count; i++) {
        const [x, z, r] = SAILS[i], w = (i % 2 ? -1 : 1) * (0.14 / r), a = t * w + i * 2.3;
        o.position.set(x + r * Math.cos(a), 0, z + 0.7 * r * Math.sin(a));
        o.rotation.set(0.2 + 0.05 * Math.sin(t * 0.8 + i), Math.atan2(-0.7 * Math.cos(a) * Math.sign(w), -Math.sin(a) * Math.sign(w)), 0, 'YXZ');
        o.scale.setScalar(1.15);
        o.updateMatrix();
        this.sails.setMatrixAt(i, o.matrix);
      }
      this.sails.instanceMatrix.needsUpdate = true;
    }

    // gaviotas detrás de los pesqueros
    this.gulls.visible = level < 3 && M.night < 0.6 && sea < 0.6;
    if (this.gulls.visible) {
      for (let i = 0; i < this.gulls.count; i++) {
        const p = birds[i % birds.length], c = Math.cos(p.h), n = -Math.sin(p.h), a = t * (0.9 + 0.13 * (i % 5)) + i * 2.4, r = 0.09 + 0.035 * (i % 6), b = 0.26 + 0.035 * (i % 5);
        o.position.set(p.x - c * b + r * Math.cos(a), 0.13 + 0.025 * (i % 6) + 0.02 * Math.sin(t * 1.7 + i), p.z - n * b + r * Math.sin(a));
        o.rotation.set(0, -a - Math.PI / 2, 0);
        o.scale.set(0.75, 0.007 + 0.01 * Math.sin(t * 10 + i * 1.7), 0.8);
        o.updateMatrix();
        this.gulls.setMatrixAt(i, o.matrix);
      }
      this.gulls.instanceMatrix.needsUpdate = true;
    }
    this.shags.visible = level < 2 && sea < 0.6;
    this.fauna(t, boat, show);
  }

  /** Arroaces y peces. */
  private fauna(t: number, boat: { x: number; z: number; heading: number; speed: number }, show: { arroaces: number; peces: number }) {
    const o = this.o, c = Math.cos(boat.heading), n = -Math.sin(boat.heading), pod = show.arroaces > 0.01, shoal = show.peces > 0.01;
    this.pod.visible = pod;
    this.fish.visible = shoal;
    this.rings.visible = pod || shoal;
    if (!pod) this.side = shore(boat.x - n * 0.5, boat.z + c * 0.5) > shore(boat.x + n * 0.5, boat.z - c * 0.5) ? 1 : -1;
    if (!shoal) this.shoal = null;
    let ring = 0;
    const splash = (x: number, z: number, age: number, size: number) => {
      if (ring >= this.rings.count) return;
      o.position.set(x, 0.011, z); o.rotation.set(0, 0, 0); o.scale.setScalar(age < 0 || age > 1 ? 0 : size * (0.3 + 0.7 * age) * (1 - age * age)); o.updateMatrix();
      this.rings.setMatrixAt(ring++, o.matrix);
    };
    if (pod) {
      const lead = 0.12 + 0.12 * Math.min(1, boat.speed);
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.52 + i * 0.27) % 1, up = 0.5, f = lead + 0.15 * (i - 1) + (q - up / 2) * 0.3, s = this.side * (0.32 + 0.085 * i), x = boat.x + c * f - n * s, z = boat.z + n * f + c * s;
        const wet = open[cellAt(x, z)] && room[cellAt(x, z)] > 0.14 && show.arroaces > 0.3, y = q < up ? 0.085 * Math.sin((q / up) * Math.PI) - 0.022 : -0.09;
        o.position.set(x, wet ? y : -0.2, z);
        o.rotation.set(0, boat.heading, q < up ? 0.72 * Math.cos((q / up) * Math.PI) : 0, 'YXZ');
        o.scale.setScalar(1.4);
        o.updateMatrix();
        this.pod.setMatrixAt(i, o.matrix);
        const out = (q - up + 0.06) / 0.5;
        splash(x - c * (q - up) * 0.3, z - n * (q - up) * 0.3, wet ? out : -1, 0.085);
      }
      this.pod.instanceMatrix.needsUpdate = true;
    }
    if (shoal) {
      if (!this.shoal) {
        // delante y a un lado, donde haya agua
        for (const [f, s] of [[1.1, 0.45], [1.1, -0.45], [0.7, 0.5], [0.7, -0.5]]) { const x = boat.x + c * f - n * s, z = boat.z + n * f + c * s; if (open[cellAt(x, z)] && room[cellAt(x, z)] > 0.2) { this.shoal = { x, z }; break; } }
        this.shoal ??= { x: 0, z: 99 };
      }
      for (let i = 0; i < 6; i++) {
        const q = (t * 0.8 + i * 0.37) % 1, up = 0.5, a = i * 2.4, d = 0.03 + 0.022 * i, f = (q - up / 2) * 0.12, x = this.shoal.x + d * Math.cos(a) + f, z = this.shoal.z + d * Math.sin(a);
        o.position.set(x, q < up ? 0.06 * Math.sin((q / up) * Math.PI) : -0.1, z);
        o.rotation.set(0, 0, 1.1 * Math.cos(Math.min(1, q / up) * Math.PI));
        o.scale.setScalar(1.7);
        o.updateMatrix();
        this.fish.setMatrixAt(i, o.matrix);
        splash(x, z, (q - up) / 0.4, 0.04);
      }
      this.fish.instanceMatrix.needsUpdate = true;
    }
    while (ring < this.rings.count) splash(0, 0, -1, 0);
    this.rings.instanceMatrix.needsUpdate = true;
  }
}

const K = new T.Color();
/** Color de luz a media potencia: con sumas, más oscuro es más tenue. */
export const tone = (hex: string, k: number) => `#${K.set(hex).multiplyScalar(k).getHexString()}`;
