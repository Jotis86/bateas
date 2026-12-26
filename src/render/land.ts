import * as T from 'three';
import { BOUNDS, RINGS, X, Y, shore, shoreNormal } from '../sim/coast';
import { PORTS, RAFTS } from '../sim/places';
import { between, makeRng } from '../sim/rng';
import { box, fuse, painted, tube } from './kit';
import { makeLandmarks } from './landmarks';
import { TOWNS, reach, reserved, type Spot } from './plan';
import { KNOLLS, MESH, SHELF, vertex } from './relief';
import { air } from './sea';
import { boatAt, makeTowns, type Places } from './town';

const rnd = makeRng(77);

/** Monte y prado: los dos cambian de tono con el mes. */
const slope = new T.MeshLambertMaterial({ vertexColors: true }), meadow = new T.MeshLambertMaterial({ color: '#8fb573' }), MEADOW = new T.Color('#8fb573');

function hills(): T.Object3D {
  const g = new T.PlaneGeometry(MESH.w, MESH.h, MESH.nx, MESH.nz);
  g.rotateX(-Math.PI / 2);
  g.translate(MESH.x + MESH.w / 2, 0, MESH.z + MESH.h / 2);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) a.setY(i, vertex(a.getX(i), a.getZ(i)));
  // sólo los triángulos que asoman: el resto está bajo el mar
  const ix = g.index!, keep: number[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    if (t.some((k) => a.getY(k) > 0)) keep.push(...t);
  }
  g.setIndex(keep);
  const f = g.toNonIndexed(), q = f.attributes.position, col = new Float32Array(q.count * 3);
  const A = ['#8fb573', '#7ba765', '#62935a', '#4d7f52', '#7d9270'].map((c) => new T.Color(c)), c = new T.Color();
  for (let i = 0; i < q.count; i += 3) {
    const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3;
    c.copy(A[Math.max(0, Math.min(4, Math.floor(y / 0.42)))]).offsetHSL(0, 0, (rnd() - 0.5) * 0.025);
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  f.setAttribute('color', new T.BufferAttribute(col, 3));
  f.computeVertexNormals();
  // por cuadrículas: el monte que queda a la espalda no se dibuja
  const tiles = new Map<string, number[]>(), mat = slope, out = new T.Group();
  for (let i = 0; i < q.count; i += 3) {
    const k = `${Math.floor(q.getX(i) / 7)},${Math.floor(q.getZ(i) / 7)}`;
    if (!tiles.has(k)) tiles.set(k, []);
    tiles.get(k)!.push(i);
  }
  for (const list of tiles.values()) {
    const part = new T.BufferGeometry();
    for (const n of ['position', 'normal', 'color']) {
      const from = f.attributes[n].array, to = new Float32Array(list.length * 9);
      list.forEach((i, j) => to.set(from.slice(i * 3, i * 3 + 9), j * 9));
      part.setAttribute(n, new T.BufferAttribute(to, 3));
    }
    const m = new T.Mesh(part, mat);
    m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  return out;
}

/** Arbolado bajo cerca de la costa: da escala vista desde el barco. */
function woods(max: number): Spot[] {
  const spots: Spot[] = [], { west, east, north, south } = BOUNDS;
  for (let i = 0; i < 26000 && spots.length < max; i++) {
    const x = between(rnd, west, east), z = between(rnd, north, south), d = -shore(x, z);
    if (d < 0.16 || d > 2.2 || Math.sin(x * 2.1 + 1.7 * Math.sin(z * 1.3)) + Math.sin(z * 2.7) < 0.35) continue;
    if (PORTS.some((p) => Math.hypot(p.x - x, p.z - z) < 1) || TOWNS.some((t) => reach(t, x, z) < 1) || reserved(x, z)) continue;
    spots.push({ x, z, s: 0.055 + rnd() * 0.06 });
  }
  // los dos montes de Vigo van arbolados alrededor de lo que tienen en la cima
  for (const k of KNOLLS) for (let i = 0; i < 130; i++) {
    const a = rnd() * 6.283, q = between(rnd, k.name === 'A Guía' ? 0.13 : 0.19, k.name === 'A Guía' ? 0.24 : 0.32), x = k.x + q * Math.cos(a), z = k.z + q * Math.sin(a);
    if (shore(x, z) < -0.06) spots.push({ x, z, s: 0.045 + rnd() * 0.03 });
  }
  return spots;
}

function bridge(): T.Object3D {
  const br = new T.Group(), white = '#f4f7f7', parts: T.BufferGeometry[] = [], wires: number[] = [];
  parts.push(box(2.5, 0.03, 0.13, white, 0, 0.36, 0), box(2.5, 0.006, 0.1, '#8b989c', 0, 0.378, 0));
  for (const s of [-0.45, 0.45]) {
    for (const k of [-0.06, 0.06]) parts.push(box(0.045, 0.95, 0.03, white, s, 0.46, k));
    parts.push(box(0.045, 0.03, 0.13, white, s, 0.9, 0), box(0.045, 0.03, 0.13, white, s, 0.62, 0), box(0.12, 0.05, 0.2, '#c9d3d4', s, 0.01, 0));
    for (let i = 1; i <= 5; i++) for (const e of [-1, 1]) for (const k of [-0.06, 0.06]) wires.push(s, 0.92, k, s + e * i * 0.085, 0.37, k);
  }
  for (const s of [-0.95, 0.95]) parts.push(box(0.05, 0.36, 0.09, white, s, 0.18, 0));
  const m = new T.Mesh(fuse(parts), painted());
  m.castShadow = true;
  const lg = new T.BufferGeometry();
  lg.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
  br.add(m, new T.LineSegments(lg, new T.LineBasicMaterial({ color: '#ffffff' })));
  br.position.set(X(-8.6605), 0, Y(42.2885));
  br.rotation.y = 1.1;
  return br;
}

/** Muelle: pantalán del lado de tierra, nave, grúa y baliza; el centro queda libre para atracar. */
function port(p: { x: number; z: number }): T.Object3D {
  const g = new T.Group(), [nx, nz] = shoreNormal(p.x, p.z), gap = shore(p.x, p.z), parts: T.BufferGeometry[] = [];
  // en local, +x mira a tierra
  const land = gap + 0.12;
  parts.push(box(land, 0.03, 0.07, '#c9b48e', land / 2 + 0.05, 0.045, -0.2), box(0.07, 0.03, 0.34, '#c9b48e', 0.12, 0.045, -0.3));
  for (let i = 0; i < 4; i++) parts.push(tube(0.011, 0.14, '#5f4029', 0.1 + i * (land - 0.06) / 3, 0.0, -0.165), tube(0.011, 0.14, '#5f4029', 0.1 + i * (land - 0.06) / 3, 0.0, -0.235));
  parts.push(tube(0.012, 0.15, '#f4f7f7', 0.12, 0.13, -0.44), tube(0.02, 0.035, '#c62a1c', 0.12, 0.215, -0.44), tube(0.01, 0.03, '#ffb000', 0.12, 0.245, -0.44));
  // barquitas amarradas
  for (const [z, c] of [[-0.3, '#d8662f'], [-0.38, '#0e7c86']] as const) parts.push(box(0.09, 0.02, 0.036, c, 0.21, 0.015, z), box(0.07, 0.006, 0.024, '#f5f1e6', 0.21, 0.026, z));
  // nave de la lonja en la orilla
  // se busca el primer sitio donde toda la planta pise tierra
  const c = -nx, k = nz, dry = (a: number, b: number) => shore(p.x + a * c + b * k, p.z + a * -k + b * c) < -0.025;
  let s = land + 0.12, q = -0.52;
  find: for (const v of [-0.52, 0.46, -0.6, 0.54]) for (let u = land + 0.02; u < land + 0.3; u += 0.02)
    if ([-0.08, 0.08].every((a) => [-0.15, 0, 0.15].every((b) => dry(u + a, v + b)))) { s = u; q = v; break find; }
  parts.push(box(0.13, 0.07, 0.26, '#f5f1e6', s, 0.14, q), box(0.004, 0.03, 0.2, '#0e7c86', s - 0.066, 0.13, q));
  for (const e of [-1, 1]) parts.push(box(0.082, 0.008, 0.28, '#c97a52', s + e * 0.034, 0.192, q, 0, 0, -e * 0.5));
  const m = new T.Mesh(fuse(parts), painted());
  m.castShadow = true;
  const ring = new T.Mesh(new T.RingGeometry(0.44, 0.475, 56), new T.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.75, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.014;
  g.add(m, ring);
  g.position.set(p.x, 0, p.z);
  g.rotation.y = Math.atan2(nz, -nx);
  return g;
}

export interface Land { group: T.Group; places: Places; update(eye: T.Vector3, boat: { x: number; z: number }, calm: boolean, level: number): void }

/** Costa, montes, villas, arbolado, puente y puertos. Sólo se mueven coches, barcas y gaviotas. */
export function makeLand(lite: boolean): Land {
  const g = new T.Group();
  const mats = [meadow, new T.MeshLambertMaterial({ color: '#dcc9a0' })];
  for (const ring of RINGS) {
    const m = new T.Mesh(new T.ExtrudeGeometry(new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z))), { depth: SHELF, bevelEnabled: false }), mats);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    g.add(m);
  }
  const towns = makeTowns(lite, woods(lite ? 1800 : 3200)), marks = makeLandmarks();
  g.add(hills(), towns.group, marks.group, bridge(), ...PORTS.map(port));
  return {
    group: g, places: towns.places,
    update(eye, boat, calm, level) {
      boatAt.value.set(boat.x, boat.z);
      const [r, v, b] = air.hills.value.toArray();
      slope.color.setRGB(r, v, b);
      meadow.color.copy(MEADOW).multiply(slope.color);
      towns.update(air.t.value, eye, calm, level);
      marks.update(boat);
    },
  };
}

/** Una batea: largueros, travesaños, flotadores y las cuerdas atadas. Medidas de la maqueta, con más detalle. */
export function raftGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) parts.push(box(0.2, 0.011, 0.0062, k % 2 ? '#a87448' : '#96683f', 0, 0.026, (k - 3) * 0.0232));
  for (let k = 0; k < 4; k++) parts.push(box(0.014, 0.022, 0.15, '#70492d', (k - 1.5) * 0.058, 0.01, 0));
  for (const x of [-0.062, 0.062]) for (const z of [-0.045, 0.045]) parts.push(tube(0.017, 0.05, '#f5f1e6', x, -0.004, z, 0, Math.PI / 2, 9));
  return fuse(parts);
}
export const RAFT_COUNT = RAFTS.length;
