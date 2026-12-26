import * as T from 'three';
import { PORTS } from '../sim/places';
import { X, Y, shore, shoreNormal } from '../sim/coast';
import { makeRng } from '../sim/rng';
import { type Glows, ghost } from './ghost';
import { box, fuse, painted, smooth, tint, tube } from './kit';
import { TRACK } from './landmarks';
import { surface } from './relief';
import { air } from './sea';
import type { Path, Places } from './town';
import { tone } from './traffic';
import type { Moment } from './year';

// Gente, playa, ropa tendida, humo, tren y coches por el puente.

/** Persona de pie, sin brazos: se pintan aparte para poder saludar. */
const person = () => fuse([box(0.0085, 0.013, 0.0065, '#5b6a70', 0, 0.0065, 0), box(0.0105, 0.014, 0.0075, '#ffffff', 0, 0.02, 0), tint(new T.SphereGeometry(0.0046, 6, 5), '#e9b995', 0, 0.0315, 0), tint(new T.SphereGeometry(0.0048, 6, 4, 0, 6.3, 0, 1.5), '#4a3426', 0, 0.0325, 0)]);
const CLOTHES = ['#d8662f', '#0e7c86', '#ffb000', '#ffffff', '#c62a1c', '#7fb0bd', '#f3d98b', '#7a4fa3'].map((c) => new T.Color(c).lerp(new T.Color('#ffffff'), 0.42));

export class Folk {
  readonly group = new T.Group();
  private o = new T.Object3D();
  private walkers: T.InstancedMesh;
  private lanes: Path[];
  private crew: T.InstancedMesh;
  private arms: T.InstancedMesh;
  private hosts: { port: number; x: number; y: number; z: number; rot: number }[] = [];
  private beach: T.Object3D[] = [];
  private beachShow = ghost(painted({ side: T.DoubleSide }), [0.05, 0.12]);
  private wash: T.Object3D;
  private smoke: T.Points;
  private haze = { value: 0 };
  private train: T.InstancedMesh;
  private cars: T.InstancedMesh;
  private bridge = new T.Vector3(X(-8.6605), 0.383, Y(42.2885));
  /** Ánimo de quien espera en cada muelle, 0 a 1. */
  private cheer = [0, 0, 0];

  constructor(places: Places, lite: boolean) {
    const rnd = makeRng(1234), o = this.o, skin = ghost(painted(), [0.04, 0.09], 0.15).mat;
    const many = (g: T.BufferGeometry, m: T.Material, n: number) => { const I = new T.InstancedMesh(g, m, n); I.frustumCulled = false; this.group.add(I); return I; };
    const paint = (I: T.InstancedMesh) => { for (let i = 0; i < I.count; i++) I.setColorAt(i, CLOTHES[i % CLOTHES.length]); };

    this.lanes = places.roads.filter((r) => r.length > 8);
    this.walkers = many(person(), skin, lite ? 18 : 54);
    paint(this.walkers);

    // en cada muelle, cinco personas esperando
    PORTS.forEach((p, port) => {
      const [nx, nz] = shoreNormal(p.x, p.z);
      // al borde del muelle, tierra adentro lo justo para no caerse
      for (const b of [-0.1, -0.055, 0.0, 0.05, 0.11]) for (let a = 0.05; a < 0.9; a += 0.01) {
        const x = p.x - nx * a - nz * b, z = p.z - nz * a + nx * b;
        if (shore(x, z) > -0.022) continue;
        this.hosts.push({ port, x, y: surface(x, z) + 0.017, z, rot: rnd() * 6 });
        break;
      }
    });
    this.crew = many(person(), skin, this.hosts.length);
    paint(this.crew);
    this.arms = many(fuse([box(0.003, 0.015, 0.003, '#e9b995', 0, 0.0075, 0)]), skin, this.hosts.length * 2);

    // playa: sombrillas, toallas y bañistas
    const parts: T.BufferGeometry[] = [], C = ['#d8662f', '#0e7c86', '#ffb000', '#ffffff', '#c62a1c', '#2f6fa8'];
    places.sand.forEach((q, i) => {
      for (let row = 0; row < (lite ? 2 : 3); row++) {
        const d = 0.02 + row * 0.055 + rnd() * 0.02, u = (rnd() - 0.5) * 0.04, x = q.x - q.nx * d - q.nz * u, z = q.z - q.nz * d + q.nx * u;
        if (shore(x, z) > -0.03 || rnd() < 0.16) continue;
        const y = surface(x, z) + 0.017, c = C[Math.floor(rnd() * 6)], tx = x + 0.014, tz = z + 0.012;
        if ((i + row) % 2) parts.push(tube(0.0012, 0.032, '#f7f4ee', x, y + 0.016, z, 0, 0, 3), tint(new T.ConeGeometry(0.0185, 0.011, 8), c, x, y + 0.036, z));
        parts.push(box(0.011, 0.0012, 0.024, C[Math.floor(rnd() * 6)], tx, y + 0.001, tz, 0, rnd() * 3, 0));
        // unos tumbados y otros de pie, mirando el agua
        if (rnd() < 0.5) parts.push(box(0.006, 0.004, 0.017, '#e0a67f', tx, y + 0.004, tz), tint(new T.SphereGeometry(0.0036, 5, 4), '#4a3426', tx, y + 0.005, tz + 0.012));
        else parts.push(box(0.006, 0.022, 0.0055, '#e0a67f', x - 0.016, y + 0.011, z), box(0.0066, 0.006, 0.0062, c, x - 0.016, y + 0.012, z), tint(new T.SphereGeometry(0.0042, 5, 4), '#4a3426', x - 0.016, y + 0.0255, z));
      }
      // y alguno en remojo
      if (i % 3 === 0) { const x = q.x + q.nx * 0.085, z = q.z + q.nz * 0.085; if (shore(x, z) > 0.01) parts.push(tint(new T.SphereGeometry(0.0045, 5, 4), '#7a4b32', x, 0.006, z)); }
    });
    if (parts.length) { const m = new T.Mesh(fuse(parts), this.beachShow.mat); this.beach.push(m); this.group.add(m); }

    // ropa tendida en las casas bajas que dan al agua
    const cloths: T.BufferGeometry[] = [], near = places.houses.filter((h) => !h.extra && h.roof !== 'flat' && shore(h.x, h.z) > -0.75 && h.top - surface(h.x, h.z) < 0.1);
    let hung = 0;
    for (const h of near) {
      if (hung >= (lite ? 30 : 90) || rnd() < 0.55) continue;
      const [nx, nz] = shoreNormal(h.x, h.z), c = Math.cos(h.rot), s = Math.sin(h.rot);
      // la fachada que más mira al mar
      const v = nx * s + nz * c > 0 ? 1 : -1, w = h.w * 0.78, x0 = h.x + v * s * (h.d / 2 + 0.011), z0 = h.z + v * c * (h.d / 2 + 0.011), y = h.top - 0.012;
      cloths.push(box(w, 0.0012, 0.0012, '#f7f4ee', x0, y, z0, 0, h.rot, 0));
      for (let k = 0; k < 4; k++) { const u = (k - 1.5) * w * 0.25; cloths.push(box(0.009 + rnd() * 0.004, 0.012 + rnd() * 0.007, 0.001, ['#ffffff', '#d8662f', '#7fb0bd', '#ffffff', '#f3d98b', '#c62a1c'][Math.floor(rnd() * 6)], x0 + u * c, y - 0.008, z0 - u * s, 0, h.rot, 0)); }
      hung++;
    }
    this.wash = new T.Mesh(fuse(cloths.length ? cloths : [box(0, 0, 0, '#ffffff')]), ghost(painted({ side: T.DoubleSide }), [0.05, 0.12]).mat);
    this.group.add(this.wash);

    // humo: bocanadas que suben y se deshacen, todo en el sombreador
    const base: number[] = [], seed: number[] = [], homes = places.houses.filter((h) => !h.extra && h.roof !== 'flat' && shore(h.x, h.z) > -1.6);
    const every = Math.max(1, Math.floor(homes.length / (lite ? 45 : 130)));
    homes.forEach((h, i) => { if (i % every === 0) for (let k = 0; k < 6; k++) { base.push(h.x, h.top + 0.022, h.z); seed.push(k / 6 + (i % 17) / 17, i % 7); } });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(base, 3));
    g.setAttribute('q', new T.Float32BufferAttribute(seed, 2));
    this.smoke = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: air.t, haze: air.haze, sight: air.sight, show: this.haze, px: { value: 900 }, night: air.night },
      vertexShader: `uniform float t,px;uniform vec2 sight;attribute vec2 q;varying float a;
void main(){float u=fract(t*.11+q.x);vec3 p=position+vec3(.2*u*u+.012*sin(t*.7+q.y+u*5.),.24*u,.05*u*sin(q.y+t*.2));vec4 m=modelViewMatrix*vec4(p,1.);
a=smoothstep(0.,.12,u)*(1.-u)*(1.-smoothstep(sight.x*.6,sight.y*.6,-m.z));gl_Position=projectionMatrix*m;gl_PointSize=clamp((.03+.075*u)*projectionMatrix[1][1]*px/max(-m.z,.1),1.,60.);}`,
      fragmentShader: 'uniform float show,night;uniform vec3 haze;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.93),haze*1.25,.35+.4*night),.62*show*a*smoothstep(1.,.1,d));}',
    }));
    this.smoke.frustumCulled = false;
    this.group.add(this.smoke);

    // tren de tres coches y tráfico del puente
    this.train = many(fuse([box(0.115, 0.024, 0.021, '#ffffff', 0, 0.014, 0), box(0.108, 0.008, 0.0216, '#33566a', 0, 0.018, 0), box(0.116, 0.004, 0.0214, '#d8662f', 0, 0.006, 0)]), painted(), 3);
    this.cars = many(fuse([box(0.03, 0.009, 0.014, '#ffffff', 0, 0.007, 0), box(0.016, 0.008, 0.012, '#5b7680', -0.002, 0.015, 0)]), painted(), lite ? 8 : 18);
    for (let i = 0; i < this.cars.count; i++) this.cars.setColorAt(i, new T.Color(['#ffffff', '#c62a1c', '#33566a', '#e9eef0', '#ffb000', '#7b8a8f'][i % 6]));
    o.scale.setScalar(1);
  }

  setHeight(px: number) { (this.smoke.material as T.ShaderMaterial).uniforms.px.value = px; }

  /** `docked`: puerto donde acabas de amarrar, o null. */
  update(t: number, dt: number, M: Moment, docked: number | null, boat: { x: number; z: number }, glow: Glows, calm: boolean, level: number) {
    const o = this.o, lamps = air.lamps.value;
    const put = (I: T.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, s = 1, rz = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.setScalar(s); o.updateMatrix(); I.setMatrixAt(i, o.matrix); };
    // con temporal o de madrugada, a casa casi todo el mundo
    const out = Math.round(this.walkers.count * Math.max(0.12, (1 - 0.75 * smooth(0.6, 1, M.night)) * (1 - 0.6 * M.rain)) * (1 - 0.9 * smooth(0.5, 1, air.gloom.value)));
    this.walkers.visible = level < 3;
    for (let i = 0; i < this.walkers.count; i++) {
      const lane = this.lanes[i % this.lanes.length], L = lane.length - 1, q = ((i * 0.377 + (t * (0.016 + 0.004 * (i % 4))) / (L * 0.05)) % 2 + 2) % 2, back = q > 1, s = Math.min(L - 0.001, (back ? 2 - q : q) * L), k = Math.floor(s), f = s - k, a = lane[k], b = lane[k + 1];
      const h = Math.atan2(-(b.z - a.z), b.x - a.x), side = 0.026 + 0.006 * (i % 3), hop = calm ? 0 : 0.0018 * Math.abs(Math.sin(t * 6 + i));
      put(this.walkers, i, a.x + (b.x - a.x) * f + Math.sin(h) * side, a.y + (b.y - a.y) * f + hop, a.z + (b.z - a.z) * f + Math.cos(h) * side, h + (back ? Math.PI : 0), i < out ? 1.2 : 0);
    }
    this.walkers.instanceMatrix.needsUpdate = true;

    this.hosts.forEach((p, i) => {
      const e = (this.cheer[p.port] += ((docked === p.port ? 1 : 0) - this.cheer[p.port]) * (1 - Math.exp(-1.2 * dt))), face = Math.atan2(-(boat.z - p.z), boat.x - p.x), h = p.rot + Math.atan2(Math.sin(face - p.rot), Math.cos(face - p.rot)) * smooth(0, 0.4, e);
      const jump = calm ? 0 : 0.006 * smooth(0.3, 0.8, e) * Math.abs(Math.sin(t * 5 + i * 1.3)), up = smooth(0.15, 0.6, e), sway = calm ? 0.35 : 0.35 + 0.45 * Math.sin(t * 8 + i);
      put(this.crew, i, p.x, p.y + jump, p.z, h, 1.25);
      for (const s of [0, 1]) {
        const k = s ? 1 : -1, z = 0.008 * k, high = s ? up : up * (i % 2);
        o.position.set(p.x + Math.sin(h) * z, p.y + jump + 0.031, p.z + Math.cos(h) * z);
        // caídos junto al cuerpo, o arriba y agitándose
        o.rotation.set(k * (Math.PI - 0.18) * (1 - high) + k * high * sway, h, 0, 'YXZ');
        o.scale.setScalar(1.25);
        o.updateMatrix();
        this.arms.setMatrixAt(i * 2 + s, o.matrix);
      }
    });
    this.crew.instanceMatrix.needsUpdate = this.arms.instanceMatrix.needsUpdate = true;

    this.beachShow.show.value = smooth(0.1, 0.8, M.beach) * (1 - smooth(0.15, 0.6, M.night)) * (1 - Math.min(1, air.gloom.value * 1.6));
    for (const b of this.beach) b.visible = this.beachShow.show.value > 0.02;
    this.wash.visible = level < 2 && M.rain < 0.3 && air.gloom.value < 0.5;
    this.haze.value = M.hearth * (1 - 0.7 * air.gloom.value);
    this.smoke.visible = this.haze.value > 0.03 && level < 3;

    // tren: cruza el viaducto y tarda en volver
    const [A, B] = TRACK, L = A.distanceTo(B), h = Math.atan2(-(B.z - A.z), B.x - A.x), way = 7, q = (t * 0.32) % (2 * way), s0 = q < way ? q - 0.4 : 2 * way - q - 0.4;
    this.train.visible = s0 > -0.4 && s0 < L + 0.4;
    for (let i = 0; i < 3; i++) {
      const s = s0 + (i - 1) * 0.12, u = s / L, k = smooth(-0.02, 0.05, u) * smooth(1.02, 0.95, u);
      put(this.train, i, A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u, A.z + (B.z - A.z) * u, h, k);
      if (k > 0.5 && lamps > 0.05) for (const e of [-0.03, 0.03]) glow.put(A.x + (B.x - A.x) * ((s + e) / L), A.y + 0.02, A.z + (B.z - A.z) * ((s + e) / L), tone('#ffe2a0', lamps), 0.045);
    }
    this.train.instanceMatrix.needsUpdate = true;
    const c = Math.cos(1.1), n = -Math.sin(1.1);
    for (let i = 0; i < this.cars.count; i++) {
      const dir = i % 2 ? 1 : -1, u = (((t * (0.17 + 0.02 * (i % 4)) + i * 0.61) % 2.44) - 1.22) * dir, v = dir * 0.024, x = this.bridge.x + c * u - n * v, z = this.bridge.z + n * u + c * v;
      put(this.cars, i, x, this.bridge.y, z, 1.1 + (dir > 0 ? 0 : Math.PI), smooth(1.22, 1.16, Math.abs(u)));
      if (lamps > 0.05) { glow.put(x + c * dir * 0.018, this.bridge.y + 0.008, z + n * dir * 0.018, tone('#fff1c8', lamps), 0.032); glow.put(x - c * dir * 0.018, this.bridge.y + 0.008, z - n * dir * 0.018, tone('#ff4a36', lamps), 0.024); }
    }
    this.cars.instanceMatrix.needsUpdate = true;
  }
}
