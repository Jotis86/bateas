import * as T from 'three';
import { PORTS } from '../sim/places';
import { shore } from '../sim/coast';
import { makeRng } from '../sim/rng';
import { box, fuse, gullGeometry, painted, smooth, tint, tube } from './kit';
import { BLOCK, STREET, TOWNS, coastline, makePlan, reach, reserved, type House, type Spot } from './plan';
import { SHELF, surface } from './relief';
import { air } from './sea';

/** Dónde está el barco: los edificios que se cruzan entre él y la cámara se agachan. */
export const boatAt = air.boat;

// `iB` es pie, alero y si lleva ventanas. Vale para paredes y tejados.
const DUCK = `attribute vec3 iB;uniform vec2 boatAt;varying vec3 vL;varying vec3 vA;varying vec3 vS;
float duck(float y){vec2 c=instanceMatrix[3].xz,a=cameraPosition.xz,b=boatAt-a;float u=clamp(dot(c-a,b)/max(dot(b,b),.001),0.,1.);
float far=smoothstep(.12,.34,distance(c,a+b*u)),h=max(iB.y-iB.x,.001);return iB.x+(y-iB.x)*mix(min(1.,.13/h),1.,far);}`;
const DUCKED = `#include <begin_vertex>
vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*vS;vA=normal;
{float y=instanceMatrix[3].y+instanceMatrix[1].y*position.y;transformed.y=(duck(y)-instanceMatrix[3].y)/instanceMatrix[1].y;}`;
const WINDOWS = `#include <color_fragment>
float lit=0.;
if(vA.y>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.68,.64),.55);
else if(vB>.5){float W=abs(vA.x)>.5?vS.z:vS.x,u=(abs(vA.x)>.5?vL.z:vL.x)/W+.5,n=max(1.,floor(W/.031));
vec2 q=vec2(u*n,(vS.y*.5-vL.y)/.034),f=fract(q),w=fwidth(q);float wide=vSeed>.66?.40:.24;
vec2 e=smoothstep(vec2(.5-wide,.24)-w*.5,vec2(.5-wide,.24)+w*.5,f)*(1.-smoothstep(vec2(.5+wide,.74)-w*.5,vec2(.5+wide,.74)+w*.5,f));
float k=mix(e.x*e.y,wide,smoothstep(.45,1.1,max(w.x,w.y)));
float r=fract(sin(dot(floor(q)+vSeed*91.+vA.xz*7.,vec2(12.99,78.23)))*43758.5);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.52,.58),.74*k);lit=k*mix(step(.55,r),.45,smoothstep(.45,1.1,max(w.x,w.y)))*gloom;}`;

function walls(): T.MeshLambertMaterial {
  const m = new T.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (s) => {
    s.uniforms.boatAt = boatAt;
    s.uniforms.gloom = air.lamps;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DUCK}varying float vB;varying float vSeed;`)
      .replace('#include <begin_vertex>', `${DUCKED}\nvB=iB.z;vSeed=fract(instanceMatrix[3].x*7.31+instanceMatrix[3].z*3.17);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float gloom;varying vec3 vL;varying vec3 vA;varying vec3 vS;varying float vB;varying float vSeed;')
      .replace('#include <color_fragment>', WINDOWS)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.74,.36)*lit+diffuseColor.rgb*.14*(1.-.8*gloom);');
  };
  return m;
}
function tiles(): T.MeshLambertMaterial {
  const m = new T.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.boatAt = boatAt;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DUCK}`).replace('#include <begin_vertex>', DUCKED);
  };
  return m;
}

/** Tejado de teja a dos aguas (`hip` 0) o a cuatro. Base de 1×1 y altura 1. */
function roofGeometry(hip: number): T.BufferGeometry {
  const o = 0.55, r = 0.5 - hip, A = [-o, 0, -o], B = [o, 0, -o], C = [o, 0, o], D = [-o, 0, o], P = [-r - (hip ? 0 : 0.05), 1, 0], Q = [r + (hip ? 0 : 0.05), 1, 0];
  const tris = [D, C, Q, D, Q, P, B, A, P, B, P, Q, A, D, P, C, B, Q], g = new T.BufferGeometry(), col: number[] = [];
  g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3));
  // el hastial de los de dos aguas es pared encalada, no teja
  for (let i = 0; i < 18; i++) col.push(...(i >= 12 && !hip ? [1, 1.25, 1.4] : [1, 1, 1]));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const TILE = 6;
/** Reparte por cuadrículas del mapa, para que lo que no se ve no se dibuje. */
function tiled<V extends { x: number; z: number }>(list: V[]): V[][] {
  const m = new Map<string, V[]>();
  for (const v of list) {
    const k = `${Math.floor(v.x / TILE)},${Math.floor(v.z / TILE)}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(v);
  }
  return [...m.values()];
}

function houses(list: House[]): { all: T.Object3D[]; extra: T.Object3D[] } {
  const wall = walls(), tile = tiles(), cube = new T.BoxGeometry(1, 1, 1), gable = roofGeometry(0), hip = roofGeometry(0.27), o = new T.Object3D(), c = new T.Color();
  const all: T.Object3D[] = [], extra: T.Object3D[] = [];
  const mesh = (g: T.BufferGeometry, m: T.Material, part: House[], roof: boolean) => {
    if (!part.length) return null;
    const own = g.clone(), I = new T.InstancedMesh(own, m, part.length), b = new Float32Array(part.length * 3);
    part.forEach((h, i) => {
      const H = h.top - h.y;
      o.rotation.set(0, h.rot, 0);
      if (roof) { o.position.set(h.x, h.top - 0.002, h.z); o.scale.set(h.w, Math.min(0.05, 0.42 * h.d), h.d); }
      else { o.position.set(h.x, h.y + H / 2, h.z); o.scale.set(h.w, H, h.d); }
      o.updateMatrix();
      I.setMatrixAt(i, o.matrix);
      I.setColorAt(i, c.set(roof ? h.tile : h.wall));
      b.set([h.y, h.top, h.windows ? 1 : 0], i * 3);
    });
    own.setAttribute('iB', new T.InstancedBufferAttribute(b, 3));
    I.castShadow = true;
    return I;
  };
  for (const part of tiled(list)) {
    for (const m of [mesh(cube, wall, part.filter((h) => !h.extra), false), mesh(gable, tile, part.filter((h) => h.roof === 'gable'), true), mesh(hip, tile, part.filter((h) => h.roof === 'hip'), true)]) if (m) all.push(m);
    const e = mesh(cube, wall, part.filter((h) => h.extra), false);
    if (e) extra.push(e);
  }
  return { all, extra };
}

/** Arbolado: cambia de tono con el mes, y en otoño uno de cada tres se pone ocre. */
const grove = painted();
grove.onBeforeCompile = (s) => {
  s.uniforms.leaves = air.leaves;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float turn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nturn=step(.62,fract(instanceMatrix[3].x*13.7+instanceMatrix[3].z*9.1))*step(.45,position.y);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float leaves;varying float turn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.50,.20)*(.7+diffuseColor.g*.8),.85*leaves*turn);');
};
export function forest(spots: Spot[]): T.Object3D[] {
  const g = fuse([tube(0.09, 0.5, '#6b5138', 0, 0.2, 0, 0, 0, 4), tint(new T.IcosahedronGeometry(0.42, 0), '#ffffff', 0, 0.72, 0)]);
  const mat = grove, o = new T.Object3D(), C = ['#4d7f52', '#5b8b55', '#426f49', '#6d9a5c'].map((c) => new T.Color(c)), rnd = makeRng(5);
  return tiled(spots).map((part) => {
    const m = new T.InstancedMesh(g, mat, part.length);
    part.forEach(({ x, z, s }, i) => {
      o.position.set(x, surface(x, z) - 0.004, z);
      o.scale.set(s, s * (1 + rnd() * 0.7), s);
      o.rotation.y = rnd() * 6;
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, C[i % 4]);
    });
    m.castShadow = true;
    return m;
  });
}

/** Tela pintada sobre el terreno: triángulos sueltos con color. */
class Cloth {
  private p: number[] = [];
  private c: number[] = [];
  private k = new T.Color();
  tri(a: number[], b: number[], c: number[], color: string, shade = 0) {
    this.p.push(...a, ...b, ...c);
    this.k.set(color).offsetHSL(0, 0, shade);
    for (let i = 0; i < 3; i++) this.c.push(this.k.r, this.k.g, this.k.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: string, shade = 0) { this.tri(a, b, c, color, shade); this.tri(a, c, d, color, shade); }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, painted({ side: T.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }
}

export type Path = { x: number; y: number; z: number }[];
/** Orillas con vida: centro y radio de cada tramo, y qué lleva. */
const FRONTS = [
  { x: 2.6, z: 1.35, r: 2.15, kind: 'quay' }, { x: 4.75, z: 0.0, r: 0.62, kind: 'quay' },
  { x: -1.8, z: -1.3, r: 0.9, kind: 'walk' }, { x: 1.35, z: -2.25, r: 0.85, kind: 'walk' }, { x: 2.15, z: -3.7, r: 0.75, kind: 'walk' },
  { x: 12.1, z: -4.2, r: 0.6, kind: 'walk' }, { x: -7.15, z: 14.6, r: 0.62, kind: 'walk' },
  { x: -1.5, z: 4.3, r: 1.0, kind: 'beach' }, { x: -0.72, z: -1.25, r: 0.36, kind: 'beach' }, { x: 2.35, z: -4.15, r: 0.33, kind: 'beach' },
] as const;

export interface Sand { x: number; y: number; z: number; nx: number; nz: number; front: number }
/** Lo que la gente y las fiestas necesitan saber de las villas. */
export interface Places { sand: Sand[]; roads: Path[]; /** x, y, z y orilla. */ lamps: number[][]; houses: House[] }
export interface Life { group: T.Group; places: Places; update(t: number, eye: T.Vector3, calm: boolean, level: number): void }

export function makeTowns(lite: boolean, wild: Spot[]): Life {
  const group = new T.Group(), detail: T.Object3D[] = [], plan = makePlan(), rnd = makeRng(99);
  // en móvil sobran los áticos y una de cada tres casas de aldea; las villas conservan su silueta
  const inTown = (h: House) => TOWNS.some((t) => reach(t, h.x, h.z) < 1);
  const H = houses(lite ? plan.houses.filter((h, i) => !h.extra && (inTown(h) || i % 3)) : plan.houses);
  group.add(...H.all, ...H.extra, ...forest([...plan.trees, ...wild]));
  detail.push(...H.extra);

  // sólo se pavimenta donde hay casas: una ladera con calles y sin nadie parece una obra parada
  const lived = new Set<string>(), cell = (v: number) => Math.round(v / 0.1);
  for (const h of plan.houses) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) lived.add(`${cell(h.x) + a},${cell(h.z) + b}`);
  const cloth = new Cloth(), up = (x: number, z: number, off: number) => [x, surface(x, z) + off, z];
  // suelo urbano y calles
  for (const t of TOWNS) {
    const n = 0.085, c = Math.cos(t.rot), s = Math.sin(t.rot), at = (u: number, v: number): [number, number] => [t.x + u * c + v * s, t.z - u * s + v * c];
    const ok = (x: number, z: number) => shore(x, z) < -0.035 && reach(t, x, z) < 0.97 && lived.has(`${cell(x)},${cell(z)}`) && !(reserved(x, z) && Math.hypot(x - 2.77, z - 1.99) < 0.34);
    for (let u = -t.rx; u < t.rx; u += n) for (let v = -t.rz; v < t.rz; v += n) {
      const q = [at(u, v), at(u, v + n), at(u + n, v + n), at(u + n, v)];
      // otra villa ya lo pisa: gana la primera
      if (!q.every(([x, z]) => ok(x, z)) || TOWNS.slice(0, TOWNS.indexOf(t)).some((o) => reach(o, q[0][0], q[0][1]) < 0.95)) continue;
      const [a, b, d, e] = q.map(([x, z]) => up(x, z, 0.009));
      cloth.quad(a, b, d, e, t.style === 'city' ? '#cdc5b4' : '#d3c7a8', (rnd() - 0.5) * 0.03);
    }
    const [bw, bd] = BLOCK[t.style], pu = bw + STREET, pv = bd + STREET, w = STREET * 0.42;
    const road = (along: boolean, k: number) => {
      const L = along ? t.rx : t.rz;
      for (let q = -L; q < L; q += 0.07) {
        const P = [[q, -w], [q, w], [q + 0.07, w], [q + 0.07, -w]].map(([a, b]) => (along ? at(a, k + b) : at(k + b, a)));
        if (!P.every(([x, z]) => ok(x, z) && shore(x, z) < -0.13) || TOWNS.slice(0, TOWNS.indexOf(t)).some((o) => reach(o, P[0][0], P[0][1]) < 0.95)) continue;
        const [a, b, d, e] = P.map(([x, z]) => up(x, z, 0.015));
        cloth.quad(a, b, d, e, '#9d9a92');
      }
    };
    for (let i = -Math.ceil(t.rx / pu); i < t.rx / pu; i++) road(false, (i + 0.5) * pu);
    for (let j = -Math.ceil(t.rz / pv); j < t.rz / pv; j++) road(true, (j + 0.5) * pv);
  }

  // orillas: muelle, paseo o playa
  const sand: Sand[] = [], roads: Path[] = [], lamps: number[][] = [], moored: { x: number; z: number; rot: number }[] = [], posts: T.BufferGeometry[] = [], palms: Spot[] = [];
  for (const f of FRONTS) for (const run of coastline(f.x, f.z, f.r)) {
    const lane: Path = [];
    const strip = (from: number, to: number, y0: number | null, y1: number | null, color: string, shade = 0) => {
      for (let i = 1; i < run.length; i++) {
        const P = [[run[i - 1], from], [run[i - 1], to], [run[i], to], [run[i], from]] as const;
        const q = P.map(([p, d]) => [p.x + p.nx * d, p.z + p.nz * d]);
        if (Math.hypot(q[0][0] - q[3][0], q[0][1] - q[3][1]) > 0.14 || Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1]) > 0.14) continue;
        if (q.some(([x, z], k) => { const d = P[k][1], e = shore(x, z); return d > 0 ? e > 0.075 : d < 0 && e > d * 0.45; })) continue;
        const v = q.map(([x, z], k) => { const y = P[k][1] === from ? y0 : y1; return [x, y ?? surface(x, z) + 0.017, z]; });
        cloth.quad(v[0], v[1], v[2], v[3], color, shade ? (rnd() - 0.5) * shade : 0);
      }
    };
    if (f.kind === 'beach') {
      strip(0.07, 0.045, -0.004, 0.03, '#c9b27e', 0.02);
      strip(0.045, 0.003, 0.03, SHELF + 0.012, '#dcc795', 0.02);
      strip(0.003, -0.2, SHELF + 0.012, null, '#efe0b6', 0.02);
      strip(-0.2, -0.235, null, null, '#cfc4ae');
      run.forEach((p, i) => {
        const at = (d: number): [number, number] => [p.x - p.nx * d, p.z - p.nz * d], d = 0.05 + 0.04 * (i % 3), [x, z] = at(d);
        if (i % 5 === 2) palms.push({ x: at(0.26)[0], z: at(0.26)[1], s: 0.055 });
        if (shore(x, z) < -0.03) sand.push({ x, y: surface(x, z) + 0.017, z, nx: p.nx, nz: p.nz, front: FRONTS.indexOf(f) });
      });
      continue;
    }
    const quay = f.kind === 'quay', stone = quay ? '#c9c6bd' : '#d8cbb0';
    strip(0.022, 0.0221, -0.03, SHELF + 0.016, quay ? '#e3dfd3' : '#e0d2b0');
    strip(0.0221, -0.075, SHELF + 0.016, null, stone, 0.012);
    strip(-0.082, -0.118, null, null, '#8f8d87');
    run.forEach((p, i) => {
      const at = (d: number) => [p.x + p.nx * d, p.z + p.nz * d];
      const [lx, lz] = at(-0.02), [cx, cz] = at(-0.1), [bx, bz] = at(0.052);
      const clear = !PORTS.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.5);
      if (shore(cx, cz) < -0.06) lane.push({ x: cx, y: surface(cx, cz) + 0.018, z: cz });
      else if (lane.length) { roads.push(lane.splice(0)); }
      if (shore(lx, lz) > -0.008) return;
      if (i % 4 === 0) {
        posts.push(tube(0.0022, 0.075, '#4b5a5f', lx, SHELF + 0.05, lz, 0, 0, 4));
        lamps.push([lx, SHELF + 0.09, lz, FRONTS.indexOf(f)]);
      }
      if (quay && i % 4 === 2) posts.push(tube(0.005, 0.014, '#d8662f', ...([at(0.008)[0], SHELF + 0.022, at(0.008)[1]] as [number, number, number]), 0, 0, 6));
      if (!quay && i % 6 === 3) palms.push({ x: at(-0.055)[0], z: at(-0.055)[1], s: 0.045 });
      // barcos de casco pegado al muelle: fuera del alcance del tuyo
      const e = shore(bx, bz);
      if (clear && i % 3 === 1 && rnd() < (quay ? 0.5 : 0.75) && e > 0.043 && e < 0.066) moored.push({ x: bx, z: bz, rot: Math.atan2(-p.nx, -p.nz) + (rnd() < 0.5 ? Math.PI : 0) });
    });
    if (lane.length) roads.push(lane);
  }
  group.add(cloth.mesh());
  if (posts.length) { const m = new T.Mesh(fuse(posts), painted()); detail.push(m); group.add(m); }
  const o = new T.Object3D(), c = new T.Color(), glow = new T.MeshBasicMaterial({ color: '#f5f1e6' });
  const bulbs = new T.InstancedMesh(new T.OctahedronGeometry(0.0085, 0), glow, lamps.length);
  lamps.forEach(([x, y, z], i) => bulbs.setMatrixAt(i, o.matrix.makeTranslation(x, y, z)));
  group.add(bulbs, ...forest(palms));
  detail.push(bulbs);

  const hull = fuse([box(0.07, 0.018, 0.026, '#ffffff', 0, 0.01, 0), box(0.018, 0.014, 0.02, '#ffffff', 0.042, 0.013, 0, 0, 0.785), box(0.022, 0.018, 0.018, '#f5f1e6', -0.012, 0.027, 0), box(0.06, 0.003, 0.02, '#cbb68f', 0, 0.02, 0), tube(0.0015, 0.05, '#e9eef0', 0.012, 0.043, 0, 0, 0, 3)]);
  const boats = new T.InstancedMesh(hull, painted(), moored.length);
  moored.forEach((m, i) => {
    o.position.set(m.x, 0, m.z); o.rotation.set(0, m.rot, 0); o.scale.setScalar(1); o.updateMatrix();
    boats.setMatrixAt(i, o.matrix);
    boats.setColorAt(i, c.set(['#d8662f', '#0e7c86', '#ffffff', '#2f6fa8', '#c62a1c', '#3f8f5b', '#f3d98b'][i % 7]));
  });
  boats.castShadow = true;
  group.add(boats);

  // coches por la avenida, sólo los justos
  const long = roads.filter((r) => r.length > 12), fleet = lite ? 9 : 22;
  const wheels = new T.InstancedMesh(fuse([box(0.03, 0.009, 0.014, '#ffffff', 0, 0.007, 0), box(0.016, 0.008, 0.012, '#5b7680', -0.002, 0.015, 0)]), painted(), long.length ? fleet : 0);
  const drivers = Array.from({ length: wheels.count }, (_, i) => ({ path: long[i % long.length], at: rnd(), v: 0.05 + rnd() * 0.04 }));
  drivers.forEach((_, i) => wheels.setColorAt(i, c.set(['#ffffff', '#c62a1c', '#33566a', '#e9eef0', '#ffb000', '#7b8a8f'][i % 6])));
  wheels.frustumCulled = false;

  // gaviotas: dos alas y a dar vueltas sobre el muelle
  const gulls = new T.InstancedMesh(gullGeometry(), new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }), lite ? 6 : 14);
  gulls.frustumCulled = false;
  group.add(wheels, gulls);
  const nests = [...PORTS, PORTS[0], { x: -7.3, z: 14.2 }, { x: 12.0, z: -4.4 }, { x: 0.4, z: 2.3 }];
  const move = (t: number) => {
    drivers.forEach((d, i) => {
      const L = d.path.length - 1, q = (((d.at + (t * d.v) / (L * 0.05)) % 2) + 2) % 2, back = q > 1, s = Math.min(L - 0.001, (back ? 2 - q : q) * L), k = Math.floor(s), f = s - k, a = d.path[k], b = d.path[k + 1];
      const h = Math.atan2(-(b.z - a.z), b.x - a.x), side = back ? -0.008 : 0.008;
      o.position.set(a.x + (b.x - a.x) * f + Math.sin(h) * side, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f + Math.cos(h) * side);
      o.rotation.set(0, h + (back ? Math.PI : 0), 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      wheels.setMatrixAt(i, o.matrix);
    });
    wheels.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < gulls.count; i++) {
      const n = nests[i % nests.length], r = 0.35 + 0.09 * (i % 5), w = (0.3 + 0.04 * (i % 4)) * (i % 2 ? 1 : -1), a = t * w + i * 2.1;
      o.position.set(n.x + r * Math.cos(a), 0.42 + 0.05 * (i % 4) + 0.03 * Math.sin(t * 0.6 + i), n.z + r * Math.sin(a));
      o.rotation.set(0, -a + (w > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
      // planea y de vez en cuando aletea
      o.scale.set(0.8, 0.005 + 0.01 * Math.sin(t * 9 + i) * smooth(0.2, 0.7, Math.sin(t * 0.5 + i * 1.7)), 1);
      o.updateMatrix();
      gulls.setMatrixAt(i, o.matrix);
    }
    gulls.instanceMatrix.needsUpdate = true;
  };
  move(0);
  const day = new T.Color('#f5f1e6'), night = new T.Color('#ffd98a');
  let first = true;
  return {
    group,
    places: { sand, roads, lamps, houses: plan.houses },
    update(t, eye, calm, level) {
      glow.color.copy(day).lerp(night, air.lamps.value);
      grove.color.setRGB(...(air.hills.value.toArray() as [number, number, number]));
      gulls.visible = air.night.value < 0.6;
      if (!calm) { move(t); boats.position.y = 0.003 * Math.sin(t * 1.7); }
      // el primer fotograma hornea las sombras: ahí tiene que estar todo
      if (first) { first = false; return; }
      for (const d of detail) {
        const s = (d as T.InstancedMesh).boundingSphere;
        d.visible = level < 2 && (!s || eye.distanceTo(s.center) < s.radius + 6);
      }
      wheels.visible = level < 3;
      gulls.visible &&= level < 3;
    },
  };
}
