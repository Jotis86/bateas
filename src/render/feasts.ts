import * as T from 'three';
import { shore } from '../sim/coast';
import { ZONES } from '../sim/places';
import { makeRng } from '../sim/rng';
import { GROUP, Glows, ghost, lightsOn } from './ghost';
import { box, fuse, painted, smooth, tint, tube } from './kit';
import { LIGHTHOUSE } from './landmarks';
import { PLAZAS, SITES, TOWNS, reach } from './plan';
import { SHELF, surface } from './relief';
import { air } from './sea';
import type { Places } from './town';
import type { Moment } from './year';

// Las luces de la noche y las fiestas del año: San Xoán, verbena con fuegos y la Navidad de Vigo.

const FESTIVE = ['#ffd98a', '#ff6a4a', '#7fd8ff', '#ffb000', '#ffffff', '#8dffb0', '#ffd98a'];
/** Orillas de la verbena, por orden de FRONTS en town.ts, y desde dónde se lanzan los fuegos. */
const PARTY = [{ front: 2, x: -2.0, z: -1.35, group: GROUP.cangas }, { front: 3, x: 1.25, z: -2.6, group: GROUP.moana }];

export class Feasts {
  readonly group = new T.Group();
  private beams: { mesh: T.Mesh; rate: number }[] = [];
  private beamMat = new T.MeshBasicMaterial({ color: '#fff0c4', vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  private flames: T.InstancedMesh;
  private fires: { x: number; y: number; z: number }[] = [];
  private pyres: T.Mesh;
  private pyreShow = ghost(painted(), [0.05, 0.12]);
  private lanterns: T.Mesh[] = [];
  private rockets: T.Points;
  private boom = { value: 0 };
  private wheel = new T.Group();
  private fair = new T.Group();
  private o = new T.Object3D();

  constructor(places: Places, lite: boolean) {
    const rnd = makeRng(2024), add = (o: T.Object3D) => { this.group.add(o); return o; };
    const G = new Glows(lite ? 1700 : 5600);
    // farolas y faroles de la verbena
    for (const [x, y, z] of places.lamps) G.put(x, y, z, '#c98a3a', 0.085, GROUP.street);
    PARTY.forEach((p) => {
      const line = places.lamps.filter((l) => l[3] === p.front), parts: T.BufferGeometry[] = [];
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], d = Math.hypot(a[0] - b[0], a[2] - b[2]);
        if (d > 0.4) continue;
        for (let k = 0; k <= 4; k++) {
          const f = k / 4, x = a[0] + (b[0] - a[0]) * f, z = a[2] + (b[2] - a[2]) * f, y = SHELF + 0.088 - 0.026 * Math.sin(f * Math.PI), c = ['#ff6a4a', '#ffd23f', '#5cc7c4', '#ff9ecb', '#8dffb0'][(i * 5 + k) % 5];
          parts.push(tint(new T.SphereGeometry(0.0062, 7, 5), c, x, y - 0.007, z));
          G.put(x, y - 0.007, z, c, 0.075, p.group, i + k);
        }
      }
      const m = new T.Mesh(fuse(parts.length ? parts : [box(0, 0, 0, '#ffffff')]), ghost(new T.MeshBasicMaterial({ vertexColors: true }), [0.05, 0.1]).mat);
      this.lanterns.push(m);
      add(m);
    });
    // balizas de los polígonos
    ZONES.forEach((z, i) => { for (const u of [-1, 1]) for (const v of [-1, 1]) { const a = u * (z.hw + 0.06), b = v * (z.hh + 0.06), c = Math.cos(z.rot), s = Math.sin(z.rot); G.put(z.x + a * c + b * s, 0.09, z.z - a * s + b * c, '#ffb000', 0.1, GROUP.beacon, i); } });

    // Navidad: Vigo entero, más la primera línea
    const city = TOWNS.filter((t) => ['O Berbés', 'Vigo', 'As Travesas', 'Bouzas', 'Coia', 'O Calvario', 'Teis'].includes(t.name));
    const homes = places.houses.filter((h) => !h.extra && city.some((t) => reach(t, h.x, h.z) < 1)), keep = lite ? 0.09 : 0.3;
    for (const h of homes) {
      if (rnd() > keep * (shore(h.x, h.z) > -0.8 ? 2.2 : 0.7)) continue;
      const c = Math.cos(h.rot), s = Math.sin(h.rot), color = FESTIVE[Math.floor(rnd() * FESTIVE.length)];
      for (const [a, b] of [[-0.52, 0.54], [0.52, 0.54], [-0.52, -0.54], [0.52, -0.54]]) { const u = a * h.w, v = b * h.d; G.put(h.x + u * c + v * s, h.top + 0.004, h.z - u * s + v * c, color, 0.075, GROUP.xmas, rnd() * 6.3); }
    }
    const front = places.lamps.filter((l) => l[3] < 2);
    for (let i = 1; i < front.length; i++) {
      const a = front[i - 1], b = front[i];
      if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.4) continue;
      for (let k = 0; k < 5; k++) { const f = k / 5; G.put(a[0] + (b[0] - a[0]) * f, SHELF + 0.09 - 0.02 * Math.sin(f * Math.PI), a[2] + (b[2] - a[2]) * f, k % 2 ? '#7fd8ff' : '#ffffff', 0.04, GROUP.xmas, i + k); }
    }
    this.buildFair(lite);

    // hogueras de San Xoán: repartidas por las playas
    let last: { x: number; z: number } | null = null;
    for (const q of places.sand) {
      const p = { x: q.x - q.nx * 0.09, z: q.z - q.nz * 0.09 };
      if (shore(p.x, p.z) > -0.05 || (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.24)) continue;
      last = p;
      this.fires.push({ ...p, y: surface(p.x, p.z) + 0.017 });
    }
    const wood: T.BufferGeometry[] = [];
    for (const f of this.fires) {
      for (let k = 0; k < 6; k++) wood.push(tint(new T.CylinderGeometry(0.002, 0.003, 0.034, 4).translate(0, 0.012, 0).rotateX(0.62).rotateY(k * 1.05).scale(1.4, 1.4, 1.4), '#5a3a22', f.x, f.y, f.z));
      // corro de gente alrededor
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + rnd() * 0.3, x = f.x + 0.064 * Math.cos(a), z = f.z + 0.064 * Math.sin(a); if (shore(x, z) < -0.02) wood.push(box(0.008, 0.024, 0.007, ['#d8662f', '#0e7c86', '#ffffff', '#ffb000'][k % 4], x, f.y + 0.012, z), tint(new T.SphereGeometry(0.0045, 6, 4), '#e9b995', x, f.y + 0.028, z)); }
      G.put(f.x, f.y + 0.03, f.z, '#ff7a22', 0.62, GROUP.fire, f.x * 9);
      G.put(f.x, f.y + 0.02, f.z, '#ffd27a', 0.2, GROUP.fire, f.z * 7);
    }
    this.pyres = new T.Mesh(fuse(wood), this.pyreShow.mat);
    add(this.pyres);
    const flame = fuse([tint(new T.ConeGeometry(0.013, 0.05, 6).translate(0, 0.025, 0), '#ff8a1f'), tint(new T.ConeGeometry(0.0075, 0.034, 6).translate(0.004, 0.017, 0.009), '#ffe08a'), tint(new T.ConeGeometry(0.007, 0.036, 5).translate(-0.007, 0.018, -0.006), '#ff5a1f')]);
    this.flames = new T.InstancedMesh(flame, new T.MeshBasicMaterial({ vertexColors: true }), this.fires.length);
    this.flames.frustumCulled = false;
    add(this.flames);
    G.flush();
    add(G.points);

    // haces de los faros: Cíes y A Guía
    const ray = new T.BufferGeometry(), v: number[] = [], c: number[] = [];
    for (const s of [-1, 1]) for (const [w, h] of [[1, 0], [0, 1]]) { v.push(0, 0, 0, s * 3.2, -0.1 + h * 0.13, w * 0.2, s * 3.2, -0.1 - h * 0.13, -w * 0.2); c.push(1, 1, 1, 0.75, 1, 1, 1, 0, 1, 1, 1, 0); }
    ray.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    ray.setAttribute('color', new T.Float32BufferAttribute(c, 4));
    const [fx, fz] = LIGHTHOUSE, guia = SITES.guia;
    for (const [x, y, z, k, rate] of [[fx + 0.022, surface(fx, fz) + 0.2, fz - 0.009, 1, 0.75], [guia.x, surface(guia.x, guia.z) + 0.13, guia.z, 0.3, -1.05]]) {
      const m = new T.Mesh(ray, this.beamMat);
      m.position.set(x, y, z);
      m.scale.setScalar(k);
      this.beams.push({ mesh: m, rate });
      add(m);
    }

    // fuegos: ráfagas de puntos que se abren y caen
    const N = lite ? 45 : 90, B = lite ? 4 : 6, dir: number[] = [], id: number[] = [];
    for (let b = 0; b < B; b++) for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - u * u) * (0.82 + rnd() * 0.18);
      dir.push(r * Math.cos(a), u, r * Math.sin(a));
      id.push(b / B, rnd());
    }
    const f = new T.BufferGeometry();
    f.setAttribute('position', new T.Float32BufferAttribute(dir, 3));
    f.setAttribute('id', new T.Float32BufferAttribute(id, 2));
    this.rockets = new T.Points(f, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: air.t, show: this.boom, sight: air.sight, px: { value: 900 } },
      vertexShader: `uniform float t,px,show;uniform vec2 sight;attribute vec2 id;varying vec4 k;
float h(float v){return fract(sin(v*127.1)*43758.5);}
void main(){float w=t*.34+id.x,n=floor(w),u=fract(w)*1.9,s=n*7.+id.x*31.;vec3 o=vec3((h(s)-.5)*.9,.62+.34*h(s+1.),(h(s+2.)-.5)*.9);
float a=clamp(u-.35,0.,1.),up=clamp(u/.35,0.,1.);vec3 p=o*vec3(up,up*(2.-up),up);p+=position*(.20+.16*h(s+3.))*(1.-exp(-4.5*a));p.y-=.16*a*a;
float burst=step(.35,u)*(1.-a)*(1.-a);float trail=(1.-step(.35,u))*step(id.y,.06);
vec3 c=h(s+4.)<.33?vec3(1.,.42,.12):h(s+4.)<.66?vec3(.25,.75,1.):vec3(1.,.25,.55);vec4 m=modelViewMatrix*vec4(p,1.);
k=vec4(mix(c,vec3(1.,.95,.8),exp(-14.*a)),show*(burst*1.3+trail)*(1.-smoothstep(sight.x*.7,sight.y,-m.z)));gl_Position=projectionMatrix*m;gl_PointSize=clamp(.03*projectionMatrix[1][1]*px*.5/max(-m.z,.1),2.,12.);}`,
      fragmentShader: 'varying vec4 k;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(k.rgb*k.a*smoothstep(1.,.2,d),1.);}',
    }));
    this.rockets.frustumCulled = false;
    add(this.rockets);
  }

  /** Noria y árbol gigante, junto al puerto de Vigo. */
  private buildFair(lite: boolean) {
    const { noria, arbol } = PLAZAS, R = 0.2, white = '#f4f7f7', mat = ghost(painted({ side: T.DoubleSide }), [0.16, 0.42], 0.5).mat;
    const ny = surface(noria.x, noria.z), legs: T.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const k of [-1, 1]) legs.push(box(0.008, 0.27, 0.008, white, k * 0.05, 0.125, s * 0.03, 0, 0, k * 0.4));
    legs.push(box(0.2, 0.012, 0.1, '#c62a1c', 0, 0.004, 0), tube(0.012, 0.09, '#ffb000', 0, 0.25, 0, Math.PI / 2, 0, 10));
    const rim: T.BufferGeometry[] = [], lights = new Glows(lite ? 60 : 130), n = 14;
    for (const z of [-0.02, 0.02]) rim.push(tint(new T.TorusGeometry(R, 0.0035, 4, 42), white, 0, 0, z), tint(new T.TorusGeometry(R * 0.55, 0.002, 4, 30), white, 0, 0, z));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, c = ['#c62a1c', '#ffb000', '#0e7c86', '#d8662f'][i % 4];
      rim.push(box(R, 0.003, 0.003, white, (R / 2) * Math.cos(a), (R / 2) * Math.sin(a), 0, 0, 0, a), box(0.028, 0.03, 0.03, c, R * Math.cos(a), R * Math.sin(a), 0));
      for (let k = 1; k <= (lite ? 4 : 8); k++) lights.put(R * (k / (lite ? 4 : 8)) * Math.cos(a), R * (k / (lite ? 4 : 8)) * Math.sin(a), 0.024, FESTIVE[(i + k) % 7], 0.055, GROUP.xmas, i * 0.45 + k * 0.7);
    }
    lights.flush();
    this.wheel.add(new T.Mesh(fuse(rim), mat), lights.points);
    this.wheel.position.y = 0.25;
    const stand = new T.Group();
    stand.add(new T.Mesh(fuse(legs), mat), this.wheel);
    stand.position.set(noria.x, ny, noria.z);
    // de cara a la ría
    stand.rotation.y = -2.36;

    const H = 0.42, tree: T.BufferGeometry[] = [box(0.09, 0.02, 0.09, '#f5f1e6', 0, 0.008, 0)], deco = new Glows(lite ? 90 : 220);
    for (let i = 0; i < 5; i++) tree.push(tint(new T.ConeGeometry(0.105 * (1 - i * 0.17), 0.14, 14, 1, true), i % 2 ? '#1f6b45' : '#237a4f', 0, 0.08 + i * 0.07, 0));
    tree.push(tint(new T.OctahedronGeometry(0.02), '#ffd23f', 0, H + 0.025, 0));
    const m = lite ? 85 : 210;
    for (let i = 0; i < m; i++) { const f = i / m, a = f * 6.283 * 9, r = 0.112 * (1 - f) + 0.004; deco.put(r * Math.cos(a), 0.025 + f * (H - 0.02), r * Math.sin(a), FESTIVE[i % 7], 0.05, GROUP.xmas, i * 1.3); }
    deco.put(0, H + 0.025, 0, '#fff0b0', 0.3, GROUP.xmas, 0);
    deco.flush();
    const big = new T.Group();
    big.add(new T.Mesh(fuse(tree), mat), deco.points);
    big.position.set(arbol.x, surface(arbol.x, arbol.z), arbol.z);
    this.fair.add(stand, big);
    this.group.add(this.fair);
  }

  setHeight(px: number) { (this.rockets.material as T.ShaderMaterial).uniforms.px.value = px; }

  update(t: number, M: Moment, show: { hogueras: number; fuegos: number }, moonlit: number, calm: boolean) {
    const on = lightsOn.value, lamps = air.lamps.value, party = M.cal === 6 ? 0 : 1;
    on[GROUP.street] = lamps;
    on[GROUP.beacon] = lamps;
    on[GROUP.xmas] = M.xmas * (0.3 + 0.7 * lamps);
    on[GROUP.cangas] = party === 0 ? show.fuegos : 0;
    on[GROUP.moana] = party === 1 ? show.fuegos : 0;
    on[GROUP.fire] = show.hogueras;
    this.lanterns.forEach((l, i) => { l.visible = party === i && show.fuegos > 0.02; });
    this.fair.visible = M.xmas > 0.02;
    this.fair.scale.y = Math.max(0.01, smooth(0, 1, M.xmas));
    if (!calm) this.wheel.rotation.z = t * 0.22;
    this.beamMat.opacity = 0.34 * lamps;
    for (const b of this.beams) { b.mesh.visible = lamps > 0.05; b.mesh.rotation.y = calm ? 0.6 : t * b.rate; }
    this.pyreShow.show.value = smooth(0, 0.3, show.hogueras);
    this.pyres.visible = this.flames.visible = show.hogueras > 0.02;
    if (this.flames.visible) {
      const o = this.o;
      this.fires.forEach((f, i) => {
        o.position.set(f.x, f.y + 0.006, f.z);
        o.rotation.set(0, i + t * 0.6, 0.12 * Math.sin(t * 5 + i));
        o.scale.set(1.5, 1.6 * show.hogueras * (0.95 + 0.22 * Math.sin(t * 9 + i * 2) + 0.12 * Math.sin(t * 15 + i)), 1.5);
        o.updateMatrix();
        this.flames.setMatrixAt(i, o.matrix);
      });
      this.flames.instanceMatrix.needsUpdate = true;
    }
    this.boom.value = calm ? 0 : show.fuegos * moonlit;
    this.rockets.visible = this.boom.value > 0.02;
    this.rockets.position.set(PARTY[party].x, 0.12, PARTY[party].z);
  }
}
