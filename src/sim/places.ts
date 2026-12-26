import { X, Y } from './coast';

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
  code, name, x: X(lon), z: Y(lat), rot, nx, nz,
  hw: (nx * RAFT_GAP) / 2, hh: (nz * RAFT_GAP) / 2,
}));

/** Distancia al borde del polígono; 0 si estás dentro. */
export function zoneDistance(d: ZoneDef, x: number, z: number): number {
  const c = Math.cos(d.rot), s = Math.sin(d.rot), u = x - d.x, v = z - d.z;
  return Math.hypot(Math.max(0, Math.abs(u * c - v * s) - d.hw), Math.max(0, Math.abs(u * s + v * c) - d.hh));
}

export interface PortDef { name: string; x: number; z: number }

// Muelles: puntos en el agua, pegados a cada villa.
export const PORTS: PortDef[] = [
  { name: 'Vigo', x: X(-8.722), z: Y(42.243) },
  { name: 'Cangas', x: X(-8.7785), z: Y(42.2607) },
  { name: 'Moaña', x: X(-8.747), z: Y(42.2677) },
];
