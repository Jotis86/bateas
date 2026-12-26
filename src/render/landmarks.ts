import * as T from 'three';
import { X, Y, shore, shoreNormal } from '../sim/coast';
import { box, fuse, painted, smooth, tint, tube } from './kit';
import { SITES, coastline } from './plan';
import { SHELF, surface } from './relief';
import { air } from './sea';

type Parts = T.BufferGeometry[];
const STONE = '#cfc4ad', DARK = '#a99d86', WHITE = '#f7f4ee', TILE = '#c97a52', IRON = '#5f7480';
const cone = (r: number, h: number, color: string, x: number, y: number, z: number, sides = 4, ry = Math.PI / 4) => tint(new T.ConeGeometry(r, h, sides), color, x, y, z, 0, ry, 0);
/** Tejado a dos aguas con la cumbrera a lo largo de x. */
function gable(w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  const s = new T.Shape([new T.Vector2(-d / 2, 0), new T.Vector2(d / 2, 0), new T.Vector2(0, h)]);
  return tint(new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2), color, x, y, z);
}

/** Coloca piezas hechas en local sobre el punto más alto de su planta; los cimientos (hasta −0,15) tapan la cuesta. */
export function plant(parts: Parts, x: number, z: number, rot: number, r: number): T.BufferGeometry {
  let y = 0;
  for (let i = 0; i < 9; i++) { const a = (i * Math.PI) / 4, q = i < 8 ? r : 0; y = Math.max(y, surface(x + q * Math.cos(a), z + q * Math.sin(a))); }
  return fuse(parts).rotateY(rot).translate(x, y, z);
}
/** Giro para que +x local mire al mar. */
const seaward = (x: number, z: number) => { const [a, b] = shoreNormal(x, z); return Math.atan2(-b, a); };

/** Iglesia: nave con tejado y una o dos torres en la fachada (+x). */
function church(towers: 1 | 2, wall: string, k = 1): Parts {
  const p: Parts = [box(0.12 * k, 0.21 * k, 0.062 * k, wall, 0, -0.045 * k, 0), gable(0.126 * k, 0.03 * k, 0.072 * k, TILE, 0, 0.06 * k, 0)];
  for (const s of towers === 2 ? [-1, 1] : [0]) {
    const z = s * 0.024 * k, w = 0.024 * k;
    p.push(box(w, 0.26 * k, w, wall, 0.064 * k, -0.02 * k, z), box(w * 0.55, 0.018 * k, w * 1.04, '#5b6a70', 0.064 * k, 0.09 * k, z), box(w * 1.2, 0.006 * k, w * 1.2, DARK, 0.064 * k, 0.112 * k, z), cone(0.017 * k, 0.034 * k, towers === 2 ? DARK : TILE, 0.064 * k, 0.132 * k, z));
  }
  p.push(box(0.003 * k, 0.03 * k, 0.012 * k, '#6b5138', (towers === 2 ? 0.0605 : 0.077) * k, 0.012 * k, 0));
  return p;
}

/** Nave de puerto con tejado; la puerta mira al mar. */
const shed = (w: number, d: number, h: number, wall: string, roof: string, x: number, z: number): Parts => [
  box(d, h + 0.15, w, wall, x, (h - 0.15) / 2, z), gable(w * 1.03, 0.03, d * 1.08, roof, 0, 0, 0).rotateY(Math.PI / 2).translate(x, h, z), box(0.003, h * 0.6, w * 0.7, '#3f6d78', x + d / 2 + 0.001, h * 0.32, z)];

/** Grúa pórtico de puerto, con la pluma hacia el mar. */
function crane(color: string, x: number, z: number, h = 0.2): Parts {
  const p: Parts = [];
  for (const a of [-0.022, 0.022]) for (const b of [-0.018, 0.018]) p.push(box(0.005, h + 0.1, 0.005, color, x + a, (h - 0.1) / 2, z + b));
  p.push(box(0.05, 0.006, 0.042, color, x, h * 0.5, z), box(0.15, 0.007, 0.012, color, x + 0.035, h, z), box(0.018, 0.014, 0.016, '#f5f1e6', x - 0.01, h - 0.01, z), box(0.005, 0.045, 0.005, color, x - 0.005, h + 0.022, z), box(0.105, 0.003, 0.003, color, x + 0.045, h + 0.023, z, 0, 0, -0.42), box(0.0015, h * 0.45, 0.0015, '#4b5a5f', x + 0.09, h * 0.77, z));
  return p;
}

/** Barco en la grada: casco sin terminar y andamios. */
const slip = (x: number, z: number, L: number, color: string): Parts => [
  box(L, 0.045, 0.05, color, x, 0.04, z), box(L * 0.18, 0.045, 0.035, color, x + L * 0.5, 0.04, z, 0, Math.PI / 4), box(L, 0.012, 0.052, '#8d3a2c', x, 0.02, z), box(L * 0.2, 0.05, 0.04, WHITE, x - L * 0.32, 0.085, z),
  ...[-0.4, -0.13, 0.13, 0.4].flatMap((k) => [-1, 1].map((s) => box(0.004, 0.12, 0.004, '#c9a24a', x + k * L, 0.045, z + s * 0.034))), ...[-1, 1].map((s) => box(L * 0.84, 0.003, 0.006, '#c9a24a', x, 0.075, z + s * 0.034))];

const beam = (a: T.Vector3, b: T.Vector3, w: number, h: number, color: string) => {
  const d = b.clone().sub(a), g = new T.BoxGeometry(d.length(), h, w);
  const m = new T.Matrix4().lookAt(new T.Vector3(), d, new T.Vector3(0, 1, 0)).multiply(new T.Matrix4().makeRotationY(Math.PI / 2));
  return tint(g, color).applyMatrix4(m.setPosition(a.clone().add(b).multiplyScalar(0.5)));
};

/** Viaducto de tren de un extremo a otro: accesos de piedra y tramo central de hierro en celosía. */
function viaduct(a: [number, number], b: [number, number], stretch: number, height: number, piers: number, stonePiers: boolean, train: string): Parts {
  const p: Parts = [], cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) * stretch, ux = (b[0] - a[0]) / (L / stretch), uz = (b[1] - a[1]) / (L / stretch);
  const at = (s: number, y: number, side = 0) => new T.Vector3(cx + ux * L * s - uz * side, y, cz + uz * L * s + ux * side);
  let y = 0;
  for (let s = -0.5; s <= 0.5; s += 0.1) { const q = at(s, 0); y = Math.max(y, surface(q.x, q.z)); }
  y += height;
  const pillar = (s: number, w: number, stone: boolean) => {
    const q = at(s, 0), g = surface(q.x, q.z) - 0.05, top = y - 0.04, rot = Math.atan2(-uz, ux);
    if (stone) p.push(tint(new T.CylinderGeometry(w * 0.55, w * 0.8, top - g, 4).rotateY(Math.PI / 4), STONE, q.x, (top + g) / 2, q.z, 0, rot, 0), box(w * 1.1, 0.008, w * 1.3, DARK, q.x, top, q.z, 0, rot, 0));
    else {
      for (const i of [-1, 1]) for (const j of [-1, 1]) { const o = at(s + (i * 0.013) / L, 0, j * 0.014); p.push(beam(at(s + (i * 0.006) / L, top, j * 0.009), new T.Vector3(o.x, g, o.z), 0.006, 0.006, IRON)); }
      for (let k = g + 0.05; k < top - 0.02; k += 0.045) p.push(box(0.022, 0.003, 0.026, IRON, q.x, k, q.z, 0, rot, 0));
    }
  };
  // vano central: dos largueros y aspas
  const c = 0.33;
  for (const side of [-0.013, 0.013]) {
    p.push(beam(at(-c, y, side), at(c, y, side), 0.006, 0.008, IRON), beam(at(-c, y - 0.038, side), at(c, y - 0.038, side), 0.006, 0.008, IRON));
    const n = Math.round((2 * c * L) / 0.036);
    for (let i = 0; i < n; i++) { const s = -c + (2 * c * i) / n, e = s + (2 * c) / n; p.push(beam(at(s, y, side), at(e, y - 0.038, side), 0.004, 0.004, IRON), beam(at(s, y - 0.038, side), at(e, y, side), 0.006, 0.006, IRON)); }
  }
  p.push(beam(at(-0.5, y + 0.006), at(0.5, y + 0.006), 0.034, 0.006, '#7d8a8c'));
  for (let i = 0; i < piers; i++) pillar(-c + (2 * c * i) / (piers - 1), 0.03, stonePiers);
  for (const e of [-1, 1]) {
    for (const s of [0.4, 0.5]) pillar(e * s, 0.026, true);
    p.push(beam(at(e * c, y - 0.012), at(e * 0.51, y - 0.012), 0.03, 0.03, STONE));
  }
  // un tren parado encima, para que se entienda qué es
  if (train) for (let i = 0; i < 3; i++) p.push(beam(at(-0.1 + i * 0.1, y + 0.022), at(-0.1 + i * 0.1 + 0.092, y + 0.022), 0.02, 0.022, i ? WHITE : train), beam(at(-0.09 + i * 0.1, y + 0.026), at(-0.1 + i * 0.1 + 0.082, y + 0.026), 0.0205, 0.007, '#33566a'));
  return p;
}

/** Punto de tierra más alto a menos de `r`: los faros de monte van arriba. */
function summit(x: number, z: number, r: number): [number, number] {
  let best: [number, number] = [x, z], m = -1;
  for (let a = -r; a <= r; a += 0.04) for (let b = -r; b <= r; b += 0.04) {
    if (a * a + b * b > r * r || shore(x + a, z + b) > -0.08) continue;
    const y = surface(x + a, z + b);
    if (y > m) { m = y; best = [x + a, z + b]; }
  }
  return best;
}
export const LIGHTHOUSE = summit(X(-8.9149), Y(42.2141), 0.45);

function fortress(): Parts {
  // muralla de Monterreal: sigue el borde de la península, con almenas y torres
  const p: Parts = [], { x, z } = SITES.monterreal;
  for (const run of coastline(x, z, 0.62, 0.05)) {
    let last: T.Vector3 | null = null;
    run.forEach((q, i) => {
      if (q.z > Y(42.1222)) { last = null; return; }
      const v = new T.Vector3(q.x - q.nx * 0.045, 0, q.z - q.nz * 0.045);
      if (shore(v.x, v.z) > -0.02) { last = null; return; }
      v.y = SHELF + 0.02;
      if (last && last.distanceTo(v) < 0.16) {
        p.push(beam(last, v, 0.016, 0.075, STONE));
        for (const f of [0.25, 0.75]) { const m = last.clone().lerp(v, f); p.push(box(0.014, 0.012, 0.014, STONE, m.x, SHELF + 0.063, m.z)); }
      }
      if (i % 9 === 4) p.push(tube(0.02, 0.13, DARK, v.x, SHELF + 0.03, v.z, 0, 0, 8), tube(0.023, 0.01, STONE, v.x, SHELF + 0.1, v.z, 0, 0, 8));
      last = v;
    });
  }
  return p;
}

/** Todo lo fijo que da nombre a un sitio, fundido por zonas para que se descarte lo que no se ve. */
export function makeLandmarks(): { group: T.Group; update(boat: { x: number; z: number }): void } {
  const group = new T.Group(), S = SITES, mat = painted();
  const add = (list: Parts) => { const m = new T.Mesh(fuse(list), mat); m.castShadow = true; m.receiveShadow = true; group.add(m); };
  const at = (p: { x: number; z: number }, parts: Parts, r: number, rot = seaward(p.x, p.z)) => plant(parts, p.x, p.z, rot, r);

  // Vigo: monte do Castro con su fortaleza, iglesias y puerto
  const castle: Parts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, q = i % 2 ? 0.125 : 0.165, b = ((i + 1) * Math.PI) / 4, r = i % 2 ? 0.165 : 0.125;
    castle.push(beam(new T.Vector3(q * Math.cos(a), -0.02, q * Math.sin(a)), new T.Vector3(r * Math.cos(b), -0.02, r * Math.sin(b)), 0.018, 0.17, STONE));
    if (!(i % 2)) castle.push(tube(0.013, 0.03, DARK, q * Math.cos(a), 0.075, q * Math.sin(a), 0, 0, 6), cone(0.015, 0.016, DARK, q * Math.cos(a), 0.097, q * Math.sin(a), 6));
  }
  castle.push(box(0.1, 0.16, 0.05, STONE, 0, 0.0, 0), gable(0.104, 0.02, 0.056, TILE, 0, 0.08, 0), box(0.028, 0.2, 0.028, STONE, 0.05, 0.03, 0.02), tube(0.0015, 0.08, '#e9eef0', 0.05, 0.165, 0.02, 0, 0, 3), box(0.03, 0.016, 0.001, '#7fb8d8', 0.066, 0.195, 0.02));
  const old: Parts = [at(S.castro, castle, 0.13, 0.3), at(S.concatedral, church(2, STONE), 0.07), at(S.santiago, church(2, '#d8ccb6', 1.15), 0.08), at(S.bouzas, church(1, STONE, 0.9), 0.06)];

  const fishing: Parts = [];
  for (const [i, c] of (['#f5f1e6', '#e9eef0', '#f5f1e6'] as const).entries()) fishing.push(...shed(0.115, 0.1, 0.05, c, i % 2 ? '#8fa3a8' : TILE, -0.02, (i - 1) * 0.125));
  old.push(at(S.lonja, fishing, 0.12));
  const boxes: Parts = [], C = ['#d8662f', '#2f6fa8', '#3f8f5b', '#c62a1c', '#f3d98b', '#8fa3a8'];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 1 + ((i * 5 + j * 3) % 4); k++) boxes.push(box(0.026, 0.019, 0.05, C[(i + j * 2 + k * 3) % 6], -0.02 - j * 0.04, 0.0095 + k * 0.0195, (i - 3) * 0.057));
  boxes.push(box(0.27, 0.15, 0.45, '#b9b6ad', -0.02, -0.076, 0), ...crane('#d8662f', 0.07, -0.13, 0.23), ...crane('#d8662f', 0.07, 0.1, 0.23));
  const yards: Parts = [at(S.contenedores, boxes, 0.16)];
  yards.push(at(S.barreras, [box(0.24, 0.15, 0.4, '#b9b6ad', 0, -0.076, 0), ...shed(0.15, 0.13, 0.09, '#dfe5e6', '#8fa3a8', -0.05, -0.11), ...slip(0.0, 0.06, 0.18, '#33566a'), ...crane('#ffb000', 0.03, 0.14, 0.2), ...crane('#ffb000', 0.08, -0.03, 0.17)], 0.17));
  yards.push(at(S.vulcano, [box(0.22, 0.15, 0.34, '#b9b6ad', 0, -0.076, 0), ...shed(0.12, 0.12, 0.085, '#e6dccb', TILE, -0.04, 0.1), ...slip(0.0, -0.05, 0.16, '#8fa3a8'), ...crane('#c62a1c', 0.03, -0.125, 0.19)], 0.15));
  // explanada de coches para embarcar, en Bouzas
  const lot: Parts = [box(0.17, 0.15, 0.3, '#b9b6ad', 0, -0.076, 0)];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 5) % 6) lot.push(box(0.027, 0.011, 0.013, ['#ffffff', '#c62a1c', '#33566a', '#dfe5e6'][(i * 3 + j) % 4], (j - 1.5) * 0.036, 0.006, (i - 4) * 0.03));
  yards.push(at(S.coches, lot, 0.1));
  add(old);
  add(yards);

  // A Guía: capilla blanca con torre en lo alto
  add([at(S.guia, [tube(0.1, 0.1, STONE, 0, -0.045, 0, 0, 0, 10), ...church(1, WHITE, 0.95), tube(0.0025, 0.05, STONE, 0.085, 0.03, 0.04, 0, 0, 4), box(0.003, 0.004, 0.02, STONE, 0.085, 0.047, 0.04)], 0.06)]);
  // O Morrazo
  add([at(S.colexiata, church(1, STONE, 1.05), 0.07), at(S.carme, church(1, WHITE, 1), 0.07), at(S.tiran, church(1, STONE, 0.85), 0.06)]);
  // Redondela: el de Madrid, con pilares de piedra; el de Pontevedra, de hierro y aún en uso
  add([...viaduct([X(-8.6121), Y(42.2826)], [X(-8.6098), Y(42.2802)], 3.2, 0.27, 4, true, ''), ...viaduct([X(-8.6109), Y(42.2854)], [X(-8.6076), Y(42.2867)], 3, 0.24, 5, false, '#c62a1c')]);
  // Baiona
  const parador: Parts = [box(0.17, 0.2, 0.09, STONE, 0, -0.03, 0), gable(0.175, 0.03, 0.1, TILE, 0, 0.07, 0), box(0.04, 0.27, 0.04, STONE, 0.09, 0, 0.04), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.01, 0.012, 0.01, STONE, 0.09 + a * 0.015, 0.141, 0.04 + b * 0.015)))];
  add([...fortress(), at(S.monterreal, parador, 0.1), at(S.baiona, church(1, STONE, 1), 0.07)]);
  // Cíes: faro en lo alto
  const [fx, fz] = LIGHTHOUSE;
  add([plant([tube(0.045, 0.12, STONE, 0, -0.05, 0, 0, 0, 10), box(0.06, 0.03, 0.035, WHITE, -0.03, 0.022, 0), tint(new T.CylinderGeometry(0.012, 0.019, 0.1, 10), WHITE, 0.015, 0.06, 0), tube(0.017, 0.005, '#c62a1c', 0.015, 0.112, 0, 0, 0, 10), tube(0.009, 0.018, '#8fb9c4', 0.015, 0.123, 0, 0, 0, 8), cone(0.013, 0.014, '#c62a1c', 0.015, 0.139, 0, 8)].map((g) => g.scale(1.6, 1.6, 1.6)), fx, fz, 0.4, 0.04)]);
  const lamp = new T.Mesh(new T.OctahedronGeometry(0.014, 0), new T.MeshBasicMaterial({ color: '#ffe9ad', transparent: true, opacity: 0 }));
  lamp.position.set(fx + 0.022, surface(fx, fz) + 0.2, fz - 0.009);
  group.add(lamp);

  // Illa de San Simón y Santo Antón: están en agua navegable y no chocan, así que se desvanecen al acercarse
  const isle: Parts = [], A = { x: X(-8.6286), z: Y(42.3075) }, B = { x: X(-8.6296), z: Y(42.3095) };
  const rock = (r: number, k: number, o: { x: number; z: number }) => [tint(new T.CylinderGeometry(r, r * 1.06, 0.05, 11).scale(k, 1, 1), STONE, o.x, 0.005, o.z, 0, 1.92, 0), tint(new T.CylinderGeometry(r * 0.9, r * 0.97, 0.018, 11).scale(k, 1, 1), '#7ba765', o.x, 0.036, o.z, 0, 1.92, 0)];
  isle.push(...rock(0.06, 1.75, A), ...rock(0.042, 1.45, B), box(0.2, 0.007, 0.014, STONE, (A.x + B.x) / 2, 0.042, (A.z + B.z) / 2, 0, 1.92, 0));
  for (const f of [0.4, 0.5, 0.6]) isle.push(box(0.01, 0.05, 0.016, DARK, A.x + (B.x - A.x) * f, 0.016, A.z + (B.z - A.z) * f, 0, 1.92, 0));
  const hut = (x: number, z: number, w: number, d: number, h: number) => isle.push(box(w, h, d, WHITE, 0, h / 2, 0).rotateY(1.92).translate(x, 0.044, z), gable(w * 1.06, 0.018, d * 1.14, TILE, 0, h, 0).rotateY(1.92).translate(x, 0.044, z));
  hut(A.x + 0.012, A.z + 0.035, 0.07, 0.034, 0.035); hut(A.x - 0.005, A.z - 0.045, 0.06, 0.032, 0.04); hut(B.x, B.z, 0.05, 0.03, 0.03);
  for (const [i, [o, a, b]] of ([[A, 0.03, 0.075], [A, -0.03, 0.05], [A, 0.035, -0.01], [A, -0.035, 0.0], [A, 0.02, -0.078], [B, 0.028, 0.02], [B, -0.025, -0.02], [B, 0.01, -0.045]] as const).entries()) isle.push(tint(new T.IcosahedronGeometry(0.018 + 0.004 * (i % 3), 0), i % 2 ? '#426f49' : '#4d7f52', o.x + a, 0.07, o.z + b), tube(0.003, 0.03, '#6b5138', o.x + a, 0.05, o.z + b, 0, 0, 4));
  const ghost = painted({ transparent: true }), island = new T.Mesh(fuse(isle), ghost);
  island.castShadow = true;
  group.add(island);

  return {
    group,
    update(boat) {
      const ux = B.x - A.x, uz = B.z - A.z, f = Math.min(1, Math.max(0, ((boat.x - A.x) * ux + (boat.z - A.z) * uz) / (ux * ux + uz * uz)));
      const k = smooth(0.22, 0.6, Math.hypot(A.x + ux * f - boat.x, A.z + uz * f - boat.z));
      ghost.opacity = 0.12 + 0.88 * k;
      ghost.depthWrite = k > 0.95;
      (lamp.material as T.MeshBasicMaterial).opacity = smooth(0.3, 0.8, air.gloom.value) * (0.55 + 0.45 * Math.sin(air.t.value * 1.4));
    },
  };
}
