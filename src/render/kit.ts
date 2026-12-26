import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Geometría de un solo color, lista para fundirse con otras. */
export function tint(g: T.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g, n = f.attributes.position.count, c = new T.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  for (const k of Object.keys(f.attributes)) if (k !== 'position' && k !== 'normal') f.deleteAttribute(k);
  f.setAttribute('color', new T.BufferAttribute(a, 3));
  f.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)));
  f.translate(x, y, z);
  return f;
}
export const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => tint(new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
export const tube = (r: number, h: number, color: string, x = 0, y = 0, z = 0, rx = 0, rz = 0, sides = 8) => tint(new T.CylinderGeometry(r, r, h, sides), color, x, y, z, rx, 0, rz);
export const fuse = (list: T.BufferGeometry[]) => mergeGeometries(list)!;
export const painted = (extra: T.MeshLambertMaterialParameters = {}) => new T.MeshLambertMaterial({ vertexColors: true, ...extra });

/** Mejillón: media almendra alargada, como en la maqueta. */
export function shellGeometry(w: number, h: number) {
  const g = new T.SphereGeometry(1, w, h), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), k = 0.62 + 0.38 * x;
    a.setXYZ(i, x, a.getY(i) * 0.42 * k + 0.04 * x, a.getZ(i) * 0.6 * k);
  }
  g.computeVertexNormals();
  return g;
}
export const SHELLS = ['#182033', '#1f2b47', '#10141f', '#2c2a3a', '#3b3034'].map((c) => new T.Color(c));
export const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Gaviota: dos alas y un cuerpo mínimo. */
export function gullGeometry(): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0.006, 0, 0, -0.008, 0, 0, -0.002, 1, 0.03, 0.006, 0, 0, -0.002, 1, -0.03, -0.008, 0, 0, 0.014, 0, 0, -0.012, 0, 0.004, -0.012, 0, -0.004], 3));
  return g.scale(1, 1, 0.8);
}
