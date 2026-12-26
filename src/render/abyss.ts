import * as T from 'three';
import { painted, smooth } from './kit';

// Lo que hay donde se acaba el mapa: jirones de niebla y, si te empeñas, su inquilino. Diseño propio.

const RINGS = 34, SIDES = 9, CUPS = 13;
const SKIN = new T.Color('#7d2f3f'), BELLY = new T.Color('#d99a86');

export class Abyss {
  readonly group = new T.Group();
  private wisps: T.Mesh[] = [];
  private fog = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false, opacity: 0 });
  private arm: T.Mesh;
  private cups: T.InstancedMesh;
  private foam: T.Mesh;
  private o = new T.Object3D();

  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    // varias manchas suaves: una sola se ve como un disco
    for (const [x, y, r, a] of [[64, 66, 58, 0.5], [40, 72, 34, 0.45], [88, 70, 36, 0.45], [66, 52, 30, 0.35]]) {
      const q = g.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, `rgba(255,255,255,${a})`);
      q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 128, 128);
    }
    this.fog.map = new T.CanvasTexture(c);
    const plane = new T.PlaneGeometry(1, 1);
    for (let i = 0; i < 12; i++) {
      const m = new T.Mesh(plane, this.fog);
      m.renderOrder = 5;
      this.wisps.push(m);
      this.group.add(m);
    }
    const body = new T.BufferGeometry(), n = RINGS * SIDES, col = new Float32Array(n * 3), idx: number[] = [], k = new T.Color();
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      // la barriga, clara, mira hacia dentro del rizo
      k.copy(SKIN).lerp(BELLY, smooth(0.55, 0.95, Math.cos((j / SIDES) * 6.283))).offsetHSL(0, 0, i % 5 === 0 ? -0.04 : 0).toArray(col, (i * SIDES + j) * 3);
      if (i < RINGS - 1) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES), d = a + SIDES, e = b + SIDES; idx.push(a, d, b, b, d, e); }
    }
    body.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    body.setAttribute('color', new T.BufferAttribute(col, 3));
    body.setIndex(idx);
    this.arm = new T.Mesh(body, painted({ side: T.DoubleSide }));
    this.cups = new T.InstancedMesh(new T.TorusGeometry(1, 0.42, 5, 10), new T.MeshLambertMaterial({ color: '#f0cdb8' }), CUPS * 2);
    this.foam = new T.Mesh(new T.RingGeometry(0.75, 1.15, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#eef7f6', transparent: true, opacity: 0.6, depthWrite: false }));
    this.arm.frustumCulled = this.cups.frustumCulled = false;
    this.group.add(this.arm, this.cups, this.foam);
    this.group.visible = false;
  }

  /** `beast` es dónde sale y por qué parte va, de 0 a 1. */
  update(mist: number, haze: T.Color, boat: { x: number; z: number }, cam: T.Camera, t: number, beast: { x: number; z: number; face: number; p: number } | null, calm: boolean) {
    this.group.visible = mist > 0.02;
    if (!this.group.visible) return;
    this.fog.opacity = 0.85 * smooth(0.1, 0.9, mist);
    this.fog.color.copy(haze).lerp(WHITE, 0.35);
    this.wisps.forEach((m, i) => {
      // cada jirón vive en su casilla del mar y se repite: al avanzar, pasan de largo
      const S = 7, wrap = (v: number, c: number) => c + ((((v - c) % S) + S * 1.5) % S) - S / 2;
      const x = wrap(i * 2.63 + t * (0.1 + 0.02 * (i % 4)), boat.x), z = wrap(i * 4.17 + t * 0.03, boat.z), near = Math.hypot(x - cam.position.x, z - cam.position.z);
      m.position.set(x, 0, z);
      m.quaternion.copy(cam.quaternion);
      // ni pegados a la cámara ni encima del barco
      const s = smooth(1.3, 2.4, near) * smooth(0.5, 1.2, Math.hypot(x - boat.x, z - boat.z)) * smooth(3.5, 2.6, Math.hypot(x - boat.x, z - boat.z));
      const tall = (0.8 + 0.2 * (i % 2)) * s;
      m.scale.set((2.2 + 0.5 * (i % 3)) * s + 0.001, tall + 0.001, 1);
      // apoyado en el agua, no clavado en ella: si no, se ve el corte
      m.position.y = 0.46 * tall;
    });
    this.arm.visible = this.cups.visible = this.foam.visible = !!beast;
    if (beast) this.pose(beast, calm ? 0 : t, calm);
  }

  private pose({ x, z, face, p }: { x: number; z: number; face: number; p: number }, t: number, calm: boolean) {
    const up = smooth(0, calm ? 0.08 : 0.3, p) * smooth(1, calm ? 0.92 : 0.76, p), L = 2.15, ds = L / (RINGS - 1);
    const pos = this.arm.geometry.attributes.position as T.BufferAttribute, cf = Math.cos(face), sf = -Math.sin(face);
    // eje en un plano que mira de lado a la cámara: sube, se comba y se enrosca en la punta
    let a = 1.5, u = -0.28, v = -1.15 * (1 - up) - 0.12, side = 0;
    const o = this.o;
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1), r = 0.17 * (1 - s) ** 0.75 + 0.014, nu = -Math.sin(a), nv = Math.cos(a);
      for (let j = 0; j < SIDES; j++) {
        const q = (j / SIDES) * 6.283, c = Math.cos(q) * -r, d = Math.sin(q) * r, U = u + nu * c, V = v + nv * c, W = side + d;
        pos.setXYZ(i * SIDES + j, x + U * cf - W * sf, V, z + U * sf + W * cf);
      }
      if (i % 2 === 0 && i / 2 < CUPS) for (const e of [0, 1]) {
        const w = (e - 0.5) * r * 0.95, U = u + nu * -r * 0.9, V = v + nv * -r * 0.9, W = side + w;
        o.position.set(x + U * cf - W * sf, V, z + U * sf + W * cf);
        o.lookAt(o.position.x + nu * cf, o.position.y + nv, o.position.z + nu * sf);
        o.scale.setScalar(r * 0.26);
        o.updateMatrix();
        this.cups.setMatrixAt(i + e, o.matrix);
      }
      u += Math.cos(a) * ds;
      v += Math.sin(a) * ds;
      side += 0.012 * Math.sin(t * 0.9 + s * 5);
      a -= ds * (0.55 + 6.4 * smooth(0.34, 0.95, s) + 0.45 * Math.sin(t * 1.3 - s * 4) * (0.4 + s));
    }
    pos.needsUpdate = true;
    this.arm.geometry.computeVertexNormals();
    this.cups.instanceMatrix.needsUpdate = true;
    this.foam.position.set(x - 0.28 * cf, 0.012, z - 0.28 * sf);
    this.foam.scale.setScalar(0.24 + 0.05 * Math.sin(t * 2.2));
    (this.foam.material as T.MeshBasicMaterial).opacity = 0.6 * up;
  }
}
const WHITE = new T.Color('#ffffff');
