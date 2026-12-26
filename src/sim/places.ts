import { BOUNDS, X, Y, shore } from './coast';

export interface ZoneDef {
  code: string;
  name: string;
  x: number;
  z: number;
  rot: number;
  nx: number;
  nz: number;
  /** Semiejes del rectángulo del polígono. */
  hw: number;
  hh: number;
}

/** Separación entre bateas dentro de un polígono. */
export const RAFT_GAP = 0.33;

// Con las bateas sólidas, cinco polígonos de la maqueta cerraban o estrechaban el paso a Rande,
// a Moaña y al puerto de Cangas. Como su posición es orientativa, se corren lo justo para dejar canal: [dx, dz].
const NUDGE: Record<string, [number, number]> = {
  'Redondela A': [-0.2, -0.2],
  'Vigo A': [0.2, 0],
  'Cangas C': [0, 0.5],
  'Cangas E': [-0.3, 0],
  'Redondela C': [0, -0.3],
};

// Polígonos de la maqueta. Posición, giro, columnas y filas son orientativos.
export const ZONES: ZoneDef[] = (
  [
    ['VIG-I.1', 'Cangas F', -8.842, 42.2405, 0.1, 5, 3],
    ['VIG-I.2', 'Cangas G', -8.817, 42.2415, 0, 5, 3],
    ['VIG-I.3', 'Cangas H', -8.795, 42.235, 0, 5, 3],
    ['VIG-II.1', 'Cangas C', -8.774, 42.2535, 0, 5, 4],
    ['VIG-II.2', 'Cangas D', -8.752, 42.2565, 0.3, 5, 4],
    ['VIG-III.1', 'Cangas E', -8.7285, 42.2705, 0.35, 5, 4],
    ['VIG-III.2', 'Redondela A', -8.706, 42.2705, 0.1, 4, 4],
    ['VIG-IV.1', 'Redondela B', -8.684, 42.2805, 0.35, 5, 2],
    ['VIG-IV.2', 'Redondela C', -8.645, 42.298, 0.6, 4, 3],
    ['VIG-V.1.1', 'Redondela D', -8.643, 42.3135, 0.2, 5, 4],
    ['VIG-V.1.2', 'Redondela E', -8.626, 42.328, 1.4, 5, 4],
    ['VIG-V.2', 'Vigo A', -8.697, 42.2625, 0.3, 4, 2],
  ] as [string, string, number, number, number, number, number][]
).map(([code, name, lon, lat, rot, nx, nz]) => ({
  code, name, x: X(lon) + (NUDGE[name]?.[0] ?? 0), z: Y(lat) + (NUDGE[name]?.[1] ?? 0), rot, nx, nz,
  hw: (nx * RAFT_GAP) / 2, hh: (nz * RAFT_GAP) / 2,
}));

/** Medidas de una batea (ampliadas para que se vean). */
export const RAFT = { hw: 0.1, hh: 0.075 };

function rectDistance(x: number, z: number, cx: number, cz: number, rot: number, hw: number, hh: number): number {
  const c = Math.cos(rot), s = Math.sin(rot), u = x - cx, v = z - cz;
  return Math.hypot(Math.max(0, Math.abs(u * c - v * s) - hw), Math.max(0, Math.abs(u * s + v * c) - hh));
}

/** El conjunto de bateas de un polígono es macizo: el barco resbala por el borde y no se mete dentro. */
const solid: { d: { x: number; z: number; rot: number }; hw: number; hh: number; rock?: true }[] = ZONES.map((d) => ({ d, hw: ((d.nx - 1) / 2) * RAFT_GAP + RAFT.hw, hh: ((d.nz - 1) / 2) * RAFT_GAP + RAFT.hh }));

/** San Simón y Santo Antón, con su puente: no salen en la costa simplificada, así que van aparte, como un solo bloque. */
// Se corren lo justo ([este, sur]) para que se pueda pasar por los dos lados, como algunos polígonos.
const EAST = 0.12, SOUTH = 0.15;
export const ISLE = { x: X(-8.6286) + EAST, z: Y(42.3075) + SOUTH, x2: X(-8.6296) + EAST, z2: Y(42.3095) + SOUTH, rot: 1.92 };
{
  // de punta a punta: 0,111 más allá del centro de San Simón y 0,065 del de Santo Antón, como el dibujo
  const l = Math.hypot(ISLE.x2 - ISLE.x, ISLE.z2 - ISLE.z), off = (0.065 - 0.111) / 2, c = Math.cos(ISLE.rot), s = Math.sin(ISLE.rot);
  solid.push({ d: { x: (ISLE.x + ISLE.x2) / 2 + off * c, z: (ISLE.z + ISLE.z2) / 2 - off * s, rot: ISLE.rot }, hw: (l + 0.111 + 0.065) / 2, hh: 0.064, rock: true });
}

export function solidDistance(x: number, z: number): number {
  let m = Infinity;
  for (const { d, hw, hh } of solid) m = Math.min(m, rectDistance(x, z, d.x, d.z, d.rot, hw, hh));
  return m;
}

// Agua navegable: rejilla con el hueco libre hasta la costa o las bateas, y qué celdas
// están conectadas con el centro de la ría por canales donde el barco cabe con margen.
const MARGIN = 0.11;
export const WATER = { west: BOUNDS.west, north: BOUNDS.north, cell: 0.05, w: Math.floor((BOUNDS.east - BOUNDS.west) / 0.05), h: Math.floor((BOUNDS.south - BOUNDS.north) / 0.05) };
export const room = new Float32Array(WATER.w * WATER.h);
export const open = new Uint8Array(WATER.w * WATER.h);
export const cellAt = (x: number, z: number) =>
  Math.max(0, Math.min(WATER.h - 1, Math.round((z - WATER.north) / WATER.cell))) * WATER.w +
  Math.max(0, Math.min(WATER.w - 1, Math.round((x - WATER.west) / WATER.cell)));
{
  const { west, north, cell, w, h } = WATER;
  for (let k = 0; k < room.length; k++) {
    const x = west + (k % w) * cell, z = north + Math.floor(k / w) * cell;
    room[k] = Math.min(shore(x, z), solidDistance(x, z));
  }
  const queue = [cellAt(1.8, 0.6)];
  open[queue[0]] = 1;
  for (const c of queue) {
    const i = c % w, j = (c - i) / w;
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + u, J = j + v, n = J * w + I;
      if (I < 0 || J < 0 || I >= w || J >= h || open[n] || room[n] < MARGIN) continue;
      open[n] = 1;
      queue.push(n);
    }
  }
}

/** Saca un punto a `radius` de los polígonos y de San Simón. Devuelve la normal del último empujón y si fue contra roca. */
export function pushOut(p: { x: number; z: number }, radius: number): [number, number, boolean] | null {
  let normal: [number, number, boolean] | null = null;
  for (const { d, hw, hh, rock } of solid) {
    if (Math.abs(p.x - d.x) + Math.abs(p.z - d.z) > 3) continue;
    const c = Math.cos(d.rot), s = Math.sin(d.rot), dx = p.x - d.x, dz = p.z - d.z;
    const u = dx * c - dz * s, v = dx * s + dz * c;
    const qu = Math.max(-hw, Math.min(hw, u)), qv = Math.max(-hh, Math.min(hh, v));
    let nu = u - qu, nv = v - qv, l = Math.hypot(nu, nv), depth: number;
    if (l >= radius) continue;
    if (l > 1e-9) { nu /= l; nv /= l; depth = radius - l; }
    else {
      const gu = hw - Math.abs(u), gv = hh - Math.abs(v);
      [nu, nv, l] = gu < gv ? [Math.sign(u) || 1, 0, gu] : [0, Math.sign(v) || 1, gv];
      depth = radius + l;
    }
    normal = [nu * c + nv * s, -nu * s + nv * c, !!rock];
    p.x += normal[0] * depth;
    p.z += normal[1] * depth;
  }
  return normal;
}

export interface RaftSpot {
  zone: number;
  x: number;
  z: number;
  rot: number;
  /** Punto de amarre en agua abierta; null si la batea no tiene acceso. */
  berth: { x: number; z: number } | null;
}

/** Todas las bateas del mapa. Las de borde con agua libre delante tienen amarre. */
export const RAFTS: RaftSpot[] = [];
ZONES.forEach((d, zone) => {
  const c = Math.cos(d.rot), s = Math.sin(d.rot);
  const at = (u: number, v: number) => ({ x: d.x + u * c + v * s, z: d.z - u * s + v * c });
  for (let i = 0; i < d.nx; i++)
    for (let j = 0; j < d.nz; j++) {
      const u = (i - (d.nx - 1) / 2) * RAFT_GAP, v = (j - (d.nz - 1) / 2) * RAFT_GAP, p = at(u, v);
      if (shore(p.x, p.z) <= 0.12) continue;
      const sides: [number, number][] = [];
      if (i === 0) sides.push([-1, 0]);
      if (i === d.nx - 1) sides.push([1, 0]);
      if (j === 0) sides.push([0, -1]);
      if (j === d.nz - 1) sides.push([0, 1]);
      let berth: RaftSpot['berth'] = null, room = 0;
      for (const [a, b] of sides) {
        const reach = (k: number) => at(u + a * (RAFT.hw + k), v + b * (RAFT.hh + k));
        // agua libre en el amarre y también un buen trecho por fuera
        const spot = reach(0.2);
        if (!open[cellAt(spot.x, spot.z)]) continue;
        const free = Math.min(...[0.2, 0.4, 0.6, 0.8].map((k) => {
          const q = reach(k);
          return Math.min(shore(q.x, q.z), solidDistance(q.x, q.z));
        }));
        if (free > 0.17 && free > room) { room = free; berth = spot; }
      }
      RAFTS.push({ zone, ...p, rot: d.rot, berth });
    }
});

export const raftDistance = (r: RaftSpot, x: number, z: number) => rectDistance(x, z, r.x, r.z, r.rot, RAFT.hw, RAFT.hh);

export interface PortDef { name: string; x: number; z: number }

// Muelles: puntos en el agua, pegados a cada villa.
export const PORTS: PortDef[] = [
  { name: 'Vigo', x: X(-8.722), z: Y(42.243) },
  { name: 'Cangas', x: X(-8.7785), z: Y(42.2607) },
  { name: 'Moaña', x: X(-8.747), z: Y(42.2677) },
];

const zoneNamed = (n: string) => ZONES.findIndex((z) => z.name === n);
/** Tus bateas, por orden: lista, vacía, a media cría y las tres que se pueden comprar. */
export const OWN_ZONES = ['Cangas D', 'Redondela A', 'Cangas H', 'Cangas E', 'Cangas G', 'Redondela B'].map(zoneNamed);

/** Batea con amarre más cercana a un punto, para que las tuyas queden a mano desde Vigo. */
function handySpot(zone: number): number {
  let best = -1, m = Infinity;
  RAFTS.forEach((r, i) => {
    const d = Math.hypot(r.x - PORTS[0].x, r.z - PORTS[0].z);
    if (r.zone === zone && r.berth && d < m) { m = d; best = i; }
  });
  return best;
}
export const OWN_SPOTS = OWN_ZONES.map(handySpot);
