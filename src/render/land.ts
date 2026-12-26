import * as T from 'three';
import { BOUNDS, RINGS, X, Y, shore, shoreNormal } from '../sim/coast';
import { PORTS, RAFTS } from '../sim/places';
import { between, makeRng } from '../sim/rng';
import { box, fuse, painted, smooth, tint, tube } from './kit';

const noise = (x: number, y: number) => 0.5 + 0.22 * Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.5)) + 0.2 * Math.sin(y * 1.1 + 1.7 * Math.sin(x * 0.45)) + 0.1 * Math.sin(x * 2.3 + y * 1.9);
/** Altura del monte, con la fórmula de la maqueta. En el agua, 0. */
export function ground(x: number, z: number): number {
  const d = -shore(x, z);
  if (d <= 0) return 0;
  // las Cíes son estrechas y con la fórmula de la maqueta salían planas
  const isles = x < -10 && z < 6 ? smooth(0.05, 0.6, d) * (0.45 + 0.35 * Math.sin(z * 2.2)) : 0;
  return 0.1 + smooth(0.25, 3.6, d) * (0.25 + 1.7 * noise(x, z)) + smooth(0.1, 1, d) * 0.1 + isles;
}

const rnd = makeRng(77);

function hills(): T.Mesh {
  const { west, east, north, south } = BOUNDS, out = 16, cell = 0.21;
  const w = east - west + 2 * out, h = south - north + 2 * out;
  const g = new T.PlaneGeometry(w, h, Math.round(w / cell), Math.round(h / cell));
  g.rotateX(-Math.PI / 2);
  g.translate((east + west) / 2, 0, (north + south) / 2);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const y = ground(a.getX(i), a.getZ(i));
    a.setY(i, y ? y - 0.02 : -0.5);
  }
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
  const m = new T.Mesh(f, new T.MeshLambertMaterial({ vertexColors: true }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Villas de la maqueta: lon, lat, edificios, radio y altura. */
const TOWNS = [[-8.722, 42.233, 260, 1.5, 0.42], [-8.745, 42.216, 90, 1.2, 0.25], [-8.784, 42.266, 55, 0.6, 0.18], [-8.739, 42.284, 45, 0.6, 0.16], [-8.609, 42.284, 35, 0.5, 0.16], [-8.85, 42.117, 35, 0.6, 0.15], [-8.69, 42.25, 50, 0.7, 0.2],
  // junto a los muelles del juego, para que cada puerto tenga su pueblo detrás
  [-8.7785, 42.2645, 26, 0.4, 0.13], [-8.747, 42.2715, 26, 0.4, 0.13]];

function facade(): T.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#8fa9b1';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) g.fillRect(8 + x * 19, 8 + y * 15, 10, 8);
  const t = new T.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function towns(): T.Object3D {
  const all: [number, number, number][] = [];
  for (const [a, b, n, r, H] of TOWNS)
    for (let i = 0; i < n; i++) {
      const u = rnd() * 6.283, q = r * Math.sqrt(rnd()), x = X(a) + q * Math.cos(u), z = Y(b) + q * Math.sin(u);
      // delante de cada muelle no se edifica: taparía el barco
      if (PORTS.some((p) => Math.hypot(p.x - x, p.z - z) < 0.95)) continue;
      if (shore(x, z) < -0.1) all.push([x, z, H * (0.35 + rnd() * 0.9)]);
    }
  const plain = new T.MeshLambertMaterial({ color: '#ffffff' }), walls = new T.MeshLambertMaterial({ map: facade() });
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), [walls, walls, plain, plain, walls, walls], all.length);
  const low = all.filter((b) => b[2] < 0.2).length;
  const roof = new T.InstancedMesh(new T.ConeGeometry(0.76, 1, 4, 1).rotateY(Math.PI / 4), new T.MeshLambertMaterial({ color: '#c97a52', flatShading: true }), low);
  const o = new T.Object3D(), C = ['#ffffff', '#f6ead9', '#f2d3bd', '#e9eef0'].map((c) => new T.Color(c));
  let k = 0;
  all.forEach(([x, z, H], i) => {
    const w = 0.1 + rnd() * 0.08, d = 0.1 + rnd() * 0.08, y = ground(x, z);
    o.position.set(x, y + H / 2 - 0.05, z);
    o.scale.set(w, H, d);
    o.rotation.y = 0.5;
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, C[i % 4]);
    if (H >= 0.2) return;
    o.position.y = y + H - 0.05 + 0.02;
    o.scale.set(w, 0.04, d);
    o.updateMatrix();
    roof.setMatrixAt(k++, o.matrix);
  });
  m.castShadow = roof.castShadow = true;
  return new T.Group().add(m, roof);
}

/** Arbolado bajo cerca de la costa: da escala vista desde el barco. */
function trees(): T.Object3D {
  const spots: [number, number, number][] = [], { west, east, north, south } = BOUNDS;
  for (let i = 0; i < 26000 && spots.length < 3200; i++) {
    const x = between(rnd, west, east), z = between(rnd, north, south), d = -shore(x, z);
    if (d < 0.16 || d > 2.2 || Math.sin(x * 2.1 + 1.7 * Math.sin(z * 1.3)) + Math.sin(z * 2.7) < 0.35) continue;
    if (PORTS.some((p) => Math.hypot(p.x - x, p.z - z) < 1)) continue;
    if (TOWNS.some(([a, b, , r]) => Math.hypot(X(a) - x, Y(b) - z) < r * 0.95)) continue;
    spots.push([x, z, 0.055 + rnd() * 0.06]);
  }
  const g = fuse([tube(0.09, 0.5, '#6b5138', 0, 0.2, 0, 0, 0, 4), tint(new T.IcosahedronGeometry(0.42, 0), '#ffffff', 0, 0.72, 0)]);
  const m = new T.InstancedMesh(g, painted(), spots.length), o = new T.Object3D(), C = ['#4d7f52', '#5b8b55', '#426f49', '#6d9a5c'].map((c) => new T.Color(c));
  spots.forEach(([x, z, s], i) => {
    o.position.set(x, ground(x, z) - 0.025, z);
    o.scale.set(s, s * (1 + rnd() * 0.7), s);
    o.rotation.y = rnd() * 6;
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, C[i % 4]);
  });
  m.castShadow = true;
  return m;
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
  const s = land + 0.12, q = -0.52;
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

/** Costa, montes, villas, arbolado, puente y puertos. No cambia en toda la partida. */
export function makeLand(): T.Group {
  const g = new T.Group();
  const mats = [new T.MeshLambertMaterial({ color: '#8fb573' }), new T.MeshLambertMaterial({ color: '#dcc9a0' })];
  for (const ring of RINGS) {
    const m = new T.Mesh(new T.ExtrudeGeometry(new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z))), { depth: 0.11, bevelEnabled: false }), mats);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    g.add(m);
  }
  g.add(hills(), towns(), trees(), bridge(), ...PORTS.map(port));
  return g;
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
