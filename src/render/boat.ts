import * as T from 'three';
import { CONFIG } from '../config';
import { drawFlag, flagDef, loadFlag } from '../flags';
import { PLAIN_LOOK, light, type Look } from '../look';
import type { Sim } from '../sim/sim';
import { lit } from './ghost';
import { air } from './sea';
import { box, fuse, painted, tint, tube } from './kit';

const ARDORA = new T.Color('#4db4ff');
const WHITE = '#f8f6ee', INK = '#0b2b33', ORANGE = '#d8662f';

const mix = (a: string, b: string, k: number) => `#${new T.Color(a).lerp(new T.Color(b), k).getHexString()}`;

/** Casco: secciones de popa a proa, cada una con obra viva, costado y franja blanca. */
export function hull(look: Look): T.BufferGeometry {
  const HULL = look.hull, DECK = mix(HULL, '#ffffff', 0.3), STRIPE = look.stripe;
  // x, semimanga arriba, semimanga abajo, altura de la borda
  const S = [[-0.135, 0.046, 0.038, 0.05], [-0.06, 0.052, 0.045, 0.047], [0.04, 0.052, 0.042, 0.049], [0.09, 0.042, 0.026, 0.057], [0.125, 0.022, 0.009, 0.067], [0.146, 0.002, 0.001, 0.076]];
  const ring = ([x, a, b, y]: number[]) => {
    const at = (h: number) => b + (a - b) * ((h + 0.02) / (y + 0.02));
    return [-0.02, 0.008, y - 0.012, y].map((h) => [x, h, at(h)]);
  };
  const colors = ['#7a2f1c', HULL, STRIPE], out: T.BufferGeometry[] = [];
  const quad = (p: number[][], color: string) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([p[0], p[1], p[2], p[0], p[2], p[3]].flat(), 3));
    g.computeVertexNormals();
    out.push(tint(g, color));
  };
  const flip = (p: number[]) => [p[0], p[1], -p[2]];
  for (let i = 0; i < S.length - 1; i++) {
    const a = ring(S[i]), b = ring(S[i + 1]);
    for (let k = 0; k < 3; k++) {
      quad([a[k], b[k], b[k + 1], a[k + 1]], colors[k]);
      quad([flip(b[k]), flip(a[k]), flip(a[k + 1]), flip(b[k + 1])], colors[k]);
    }
    // cubierta, hundida respecto a la borda, y regala
    const d = (p: number[][], s: number) => [p[0][0], 0.034 + Math.max(0, p[3][1] - 0.05) * 0.8, s * p[3][2] * 0.9];
    quad([d(a, 1), d(b, 1), d(b, -1), d(a, -1)], DECK);
    for (const s of [1, -1]) {
      const t = (p: number[][], k: number) => [p[0][0], p[3][1], s * p[3][2] * k];
      const u = [t(a, 1), t(b, 1), t(b, 0.88), t(a, 0.88)], v = [t(a, 0.88), t(b, 0.88), d(b, s), d(a, s)];
      quad(s > 0 ? u : u.reverse(), STRIPE);
      quad(s > 0 ? v : v.reverse(), HULL);
    }
  }
  const a = ring(S[0]);
  for (let k = 0; k < 3; k++) quad([flip(a[k]), a[k], a[k + 1], flip(a[k + 1])], colors[k]);
  return fuse(out);
}

/** Casco, puente, defensas y patrona. Sirve para el tuyo y para los de los demás. */
export function bateeiro(look: Look): T.BufferGeometry {
  const parts = [hull(look)], WALL = look.cabin, ROOF = light(WALL) > 0.7 ? ORANGE : WHITE;
  // puente
  parts.push(box(0.056, 0.045, 0.062, WALL, -0.092, 0.058, 0), box(0.0575, 0.017, 0.0635, INK, -0.092, 0.071, 0), box(0.068, 0.006, 0.074, ROOF, -0.09, 0.0835, 0));
  for (const z of [-0.0318, -0.0106, 0.0106, 0.0318]) parts.push(box(0.0585, 0.018, 0.003, WALL, -0.092, 0.071, z));
  parts.push(tube(0.0018, 0.06, WHITE, -0.105, 0.116, 0), box(0.003, 0.003, 0.034, WHITE, -0.105, 0.132, 0), tube(0.0045, 0.03, INK, -0.118, 0.098, 0.022), box(0.012, 0.004, 0.012, '#c62a1c', -0.105, 0.147, 0));
  // neumáticos a los costados
  for (const s of [-1, 1]) [[-0.116, 0.052], [-0.085, 0.053], [0.066, 0.05], [0.092, 0.043]].forEach(([x, z], i) => parts.push(tint(new T.TorusGeometry(0.0095, 0.0042, 6, 12), i % 2 ? '#e8ecea' : '#30383a', x, 0.03, s * z)));
  // patrona al timón de la grúa, con traje de aguas
  parts.push(box(0.01, 0.02, 0.012, ORANGE, -0.048, 0.046, -0.026), box(0.0085, 0.008, 0.0085, '#e9b995', -0.048, 0.06, -0.026), box(0.0095, 0.004, 0.0095, INK, -0.048, 0.0655, -0.026));
  // columna de la grúa y regala de proa
  parts.push(tube(0.0065, 0.062, '#ffb000', -0.04, 0.064, 0.026), tube(0.0095, 0.008, INK, -0.04, 0.038, 0.026), tube(0.003, 0.02, INK, 0.112, 0.068, 0));
  return fuse(parts);
}

/** Barco bateeiro: puente a popa, cubierta despejada, grúa y neumáticos viejos de defensa. */
export class Boat {
  readonly group = new T.Group();
  private boom = new T.Group();
  private bigBoom: T.Mesh;
  private hook: T.Mesh;
  private sacks: T.InstancedMesh;
  private bow: T.Mesh;
  private shown = '';

  private body = new T.Mesh(new T.BufferGeometry(), lit(painted(), 0.3));
  private look: Look = PLAIN_LOOK;
  /** Nombre a cada banda y, con el puerto, a popa. */
  private side = plate(512, 112);
  private stern = plate(512, 180);
  private flag = plate(384, 256);

  /** Pinta el barco. La forma no cambia. */
  setLook(look: Look) {
    this.look = look;
    const old = this.body.geometry;
    this.body.geometry = bateeiro(look);
    old.dispose();
    this.paint();
    // la letra puede no haber cargado todavía
    void document.fonts?.load('800 60px Overpass').then(() => { if (this.look === look) this.paint(); }, () => {});
    void loadFlag(look.flag).then(() => { if (this.look === look) this.paint(); }, () => {});
  }

  private paint() {
    const { look } = this, ink = light(look.hull) > 0.6 ? INK : '#ffffff';
    const write = (p: Plate, text: string, y: number, size: number, max: number) => {
      const g = p.g;
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `800 ${size}px Overpass, sans-serif`;
      const w = g.measureText(text).width;
      if (w > max) g.font = `800 ${Math.floor((size * max) / w)}px Overpass, sans-serif`;
      g.fillText(text, p.c.width / 2, y);
    };
    for (const p of [this.side, this.stern, this.flag]) p.g.clearRect(0, 0, p.c.width, p.c.height);
    write(this.side, look.boat, 62, 92, 496);
    write(this.stern, look.boat, 66, 104, 490);
    write(this.stern, look.home, 146, 54, 400);
    if (look.flag !== 'ninguna') drawFlag(this.flag.g, look.flag, 384, 256);
    this.cloth.scale.x = flagDef(look.flag).ratio / 1.5;
    this.pole.visible = look.flag !== 'ninguna';
    for (const p of [this.side, this.stern, this.flag]) p.map.needsUpdate = true;
  }
  private pole = new T.Group();
  private cloth!: T.Mesh;

  constructor() {
    this.group.add(this.body);
    for (const s of [-1, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.112, 0.0245), this.side.mat);
      m.position.set(0, 0.0215, s * 0.0512);
      m.rotation.set(s * 0.1, s > 0 ? 0 : Math.PI, 0);
      this.group.add(m);
    }
    const back = new T.Mesh(new T.PlaneGeometry(0.077, 0.027), this.stern.mat);
    back.rotation.y = -Math.PI / 2;
    back.position.set(-0.1358, 0.0225, 0);
    this.flag.mat.side = T.DoubleSide;
    this.cloth = new T.Mesh(new T.PlaneGeometry(0.063, 0.042, 10, 1).translate(-0.0315, 0, 0), this.flag.mat);
    this.cloth.geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(66).fill(1), 3));
    this.flag.mat.vertexColors = true;
    this.cloth.frustumCulled = false;
    this.wave(0.6);
    this.cloth.position.set(0, 0.068, 0);
    this.pole.add(new T.Mesh(tube(0.0013, 0.1, WHITE, 0, 0.042, 0), painted()), this.cloth);
    this.pole.position.set(-0.131, 0.045, -0.03);
    this.group.add(back, this.pole);
    this.setLook(PLAIN_LOOK);

    // pluma articulada; con la mejora se ve la grande
    this.boom.add(new T.Mesh(fuse([box(0.07, 0.007, 0.007, '#ffb000', 0.033, 0.012, 0, 0, 0, 0.35), box(0.06, 0.0055, 0.0055, '#ffcf5a', 0.092, 0.012, 0, 0, 0, -0.42)]), painted()));
    this.bigBoom = new T.Mesh(fuse([box(0.05, 0.012, 0.012, ORANGE, 0.03, 0.013, 0, 0, 0, 0.35), box(0.07, 0.009, 0.009, ORANGE, 0.1, 0.008, 0, 0, 0, -0.42), box(0.006, 0.006, 0.05, INK, 0.12, -0.004, 0)]), painted());
    this.hook = new T.Mesh(fuse([tube(0.0009, 0.034, INK, 0.119, -0.016, 0), box(0.006, 0.006, 0.006, INK, 0.119, -0.034, 0)]), painted());
    this.boom.add(this.bigBoom, this.hook);
    this.boom.position.set(-0.04, 0.094, 0.026);
    this.group.add(this.boom);

    // sacas de mejillón
    const sack = fuse([tint(new T.CylinderGeometry(0.0125, 0.011, 0.019, 8), '#f2ead8', 0, 0.0095, 0), tint(new T.SphereGeometry(0.0118, 8, 5, 0, 6.3, 0, 1.6), '#1f2b47', 0, 0.0172, 0).scale(1, 1, 1), box(0.0255, 0.0025, 0.004, '#0e7c86', 0, 0.013, 0)]);
    this.sacks = new T.InstancedMesh(sack, painted(), 14);
    this.sacks.frustumCulled = false;
    this.group.add(this.sacks);

    // sombra y bigote de proa
    const shade = new T.Mesh(new T.CircleGeometry(1, 28), new T.MeshBasicMaterial({ color: '#04303a', transparent: true, opacity: 0.3, depthWrite: false }));
    shade.rotation.x = -Math.PI / 2;
    shade.scale.set(0.165, 0.074, 1);
    shade.position.set(0.012, 0.007, 0.012);
    const v = new T.Shape([new T.Vector2(0.15, 0), new T.Vector2(0.02, 0.095), new T.Vector2(-0.03, 0.09), new T.Vector2(0.09, 0.012), new T.Vector2(0.09, -0.012), new T.Vector2(-0.03, -0.09), new T.Vector2(0.02, -0.095)]);
    this.bow = new T.Mesh(new T.ShapeGeometry(v), new T.MeshBasicMaterial({ color: '#f2fbf9', transparent: true, depthWrite: false }));
    this.bow.rotation.x = -Math.PI / 2;
    this.bow.position.y = 0.009;
    this.group.add(shade, this.bow);
  }

  update(sim: Sim, speed: number, t: number, calm: boolean) {
    const key = `${Math.round(sim.cargoFill * 100)}|${sim.crane}`;
    if (key !== this.shown) {
      this.shown = key;
      this.load(sim.cargoFill);
      this.bigBoom.visible = sim.crane;
      (this.boom.children[0] as T.Mesh).visible = !sim.crane;
    }
    const busy = sim.task && (sim.task.kind === 'reinforce' || sim.task.kind === 'collect' || sim.task.kind === 'sample');
    const to = busy ? 1.25 + (calm ? 0 : 0.3 * Math.sin(t * 2.2)) : 0.12;
    this.boom.rotation.y += (to - this.boom.rotation.y) * 0.08;
    if (!calm) {
      this.cloth.rotation.y = 0.22 * Math.sin(t * 1.7);
      this.wave(t);
    }
    const k = Math.min(1, speed / CONFIG.boat.maxSpeed);
    this.bow.visible = k > 0.08;
    (this.bow.material as T.MeshBasicMaterial).opacity = 0.75 * k;
    (this.bow.material as T.MeshBasicMaterial).color.set('#f2fbf9').multiplyScalar(1 - 0.42 * air.night.value).lerp(ARDORA, air.ardora.value);
    this.bow.scale.set(0.9 + 0.2 * k, 0.6 + 0.5 * k, 1);
  }

  /** El paño ondea: quieto en el asta y más vivo en la punta, con sus pliegues en sombra. */
  private wave(t: number) {
    const p = this.cloth.geometry.attributes.position as T.BufferAttribute, c = this.cloth.geometry.attributes.color as T.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = -p.getX(i) / 0.063, a = u * 7 - t * 6.5 + (p.getY(i) > 0 ? 0.35 : 0), shade = 1 - 0.2 * Math.min(1, u * 2.5) * (0.5 + 0.5 * Math.cos(a));
      p.setZ(i, 0.0075 * u * Math.sin(a));
      c.setXYZ(i, shade, shade, shade);
    }
    p.needsUpdate = c.needsUpdate = true;
  }

  private load(fill: number) {
    const o = new T.Object3D(), n = fill <= 0.001 ? 0 : Math.max(1, Math.round(fill * 14));
    for (let i = 0; i < 14; i++) {
      const low = i < 10, k = low ? i : i - 10;
      o.position.set((low ? 0.006 : 0.018) + Math.floor(k / 2) * 0.0225, low ? 0.034 : 0.0535, (k % 2 ? 1 : -1) * (low ? 0.0165 : 0.0135));
      o.rotation.y = i * 1.7;
      o.updateMatrix();
      this.sacks.setMatrixAt(i, o.matrix);
    }
    this.sacks.count = n;
    this.sacks.instanceMatrix.needsUpdate = true;
  }
}

interface Plate { c: HTMLCanvasElement; g: CanvasRenderingContext2D; map: T.CanvasTexture; mat: T.MeshBasicMaterial }
/** Rótulo pintado sobre el casco. */
function plate(w: number, h: number): Plate {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), map = new T.CanvasTexture(c);
  map.anisotropy = 8;
  return { c, g: c.getContext('2d')!, map, mat: new T.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }) };
}

/** Estela: cinta que se abre y se apaga por detrás del barco. */
export class Wake {
  readonly mesh: T.Mesh;
  private pts: { x: number; z: number; nx: number; nz: number; t: number; s: number }[] = [];
  private pos: T.BufferAttribute;
  private info: T.BufferAttribute;
  private static readonly N = 90;
  private static readonly LIFE = 3.6;

  constructor() {
    const { N } = Wake, g = new T.BufferGeometry(), ix: number[] = [], side = new Float32Array(N * 2);
    this.pos = new T.BufferAttribute(new Float32Array(N * 6), 3).setUsage(T.DynamicDrawUsage);
    this.info = new T.BufferAttribute(new Float32Array(N * 4), 2).setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < N; i++) {
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      if (i < N - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setIndex(ix);
    g.setAttribute('position', this.pos);
    g.setAttribute('info', this.info);
    g.setAttribute('side', new T.BufferAttribute(side, 1));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: air.t, night: air.night, ardora: air.ardora },
      vertexShader: 'attribute vec2 info;attribute float side;varying vec2 i;varying float s;varying vec2 p;void main(){i=info;s=side;p=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float t,night,ardora;varying vec2 i;varying float s;varying vec2 p;
void main(){float a=i.x,e=abs(s);float churn=.55+.45*sin(p.x*61.+3.*sin(p.y*47.+t*2.))*sin(p.y*53.-t*1.5);
float edge=smoothstep(.62,.86,e)*(1.-smoothstep(.9,1.,e));float mid=(1.-smoothstep(.0,.5,e))*pow(1.-a,2.5);
float foam=i.y*(edge*.75*pow(1.-a,1.2)*(.6+.4*churn)+mid*churn*.85);
// ardora: azul que se apaga despacio, con chispas
float spark=smoothstep(.93,1.,sin(p.x*173.+t*2.)*sin(p.y*191.-t*1.7));float blue=i.y*pow(1.-a,1.1)*(edge+.55*(1.-e)*(.5+.5*churn)+spark);
gl_FragColor=mix(vec4(vec3(.95,.99,.98)*(1.-.42*night),foam),vec4(mix(vec3(.05,.42,1.),vec3(.62,.93,1.),clamp(.75*edge*churn+spark+mid*.5,0.,1.)),min(1.,blue*1.15)),ardora);}`,
    }));
    this.mesh.frustumCulled = false;
  }

  clear() { this.pts = []; }

  update(x: number, z: number, heading: number, speed: number, now: number) {
    const { N, LIFE } = Wake, c = Math.cos(heading), s = -Math.sin(heading), sx = x - c * 0.1, sz = z - s * 0.1, last = this.pts[0];
    if (last && Math.hypot(sx - last.x, sz - last.z) > 1) this.pts = [];
    if (!last || Math.hypot(sx - last.x, sz - last.z) > 0.045) this.pts.unshift({ x: sx, z: sz, nx: -s, nz: c, t: now, s: Math.min(1, speed / 0.9) });
    while (this.pts.length && (now - this.pts[this.pts.length - 1].t > LIFE || this.pts.length > N - 1)) this.pts.pop();
    // la punta va siempre pegada a la popa
    const l = [{ x: sx, z: sz, nx: -s, nz: c, t: now, s: Math.min(1, speed / 0.9) }, ...this.pts];
    for (let i = 0; i < N; i++) {
      const q = l[Math.min(i, l.length - 1)], a = Math.min(1, (now - q.t) / LIFE), w = 0.04 + 0.3 * a ** 0.75;
      this.pos.setXYZ(i * 2, q.x - q.nx * w, 0.008, q.z - q.nz * w);
      this.pos.setXYZ(i * 2 + 1, q.x + q.nx * w, 0.008, q.z + q.nz * w);
      this.info.setXY(i * 2, a, q.s);
      this.info.setXY(i * 2 + 1, a, q.s);
    }
    this.pos.needsUpdate = this.info.needsUpdate = true;
  }
}
