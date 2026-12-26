import * as T from 'three';
import { BOUNDS, RINGS, shore } from '../sim/coast';
import { PORTS, RAFT_GAP, ZONES } from '../sim/places';
import type { Sim } from '../sim/sim';

// Fase 1: vista provisional. Reutiliza el mar y los colores de la maqueta; el
// relieve, las villas, el puente y la escena submarina llegan en la fase 3.

// La maqueta usa three r128, sin gestión de color: así los tonos salen iguales.
T.ColorManagement.enabled = false;

const SEA_VERTEX = `attribute float d;varying float D;varying vec2 p;
void main(){D=d;p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SEA_FRAGMENT = `uniform float t;varying float D;varying vec2 p;
float n(vec2 q){return sin(q.x*1.7+sin(q.y*1.3+t*.3))*sin(q.y*1.9+sin(q.x*1.1-t*.25));}
void main(){vec3 c=mix(vec3(.36,.78,.76),vec3(.07,.55,.60),smoothstep(0.,.9,D));c=mix(c,vec3(.03,.39,.47),smoothstep(.8,5.,D));
float s=sin(p.x*5.+p.y*8.+t*1.1+2.*n(p*.8))*n(p*2.3+t*.1);c+=.10*smoothstep(.55,.95,s);
c=mix(c,vec3(.9,.98,.96),.55*(1.-smoothstep(.03,.10,D+.03*sin(t*.9+p.x*3.))));gl_FragColor=vec4(c,1.);}`;

export interface Pose { x: number; z: number; heading: number }

export class View {
  readonly camera = new T.PerspectiveCamera(46, 1, 0.05, 140);
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private boat = new T.Group();
  private load: T.Mesh;
  private seaTime = { value: 0 };
  private zoneMaterials: T.MeshBasicMaterial[] = [];
  private look = new T.Vector3();
  private camHeading = 0;
  private fresh = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    const S = this.scene;
    S.background = new T.Color('#cdeaf0');
    S.fog = new T.Fog('#cdeaf0', 14, 40);
    // las luces de three moderno necesitan ×π para igualar r128
    S.add(new T.HemisphereLight('#ffffff', '#7fa58c', 0.62 * Math.PI));
    const sun = new T.DirectionalLight('#fff1d6', 0.75 * Math.PI);
    sun.position.set(-16, 20, 14);
    S.add(sun);

    this.addSea();
    this.addLand();
    this.addZones();
    this.addPorts();
    this.load = this.addBoat();

    const size = () => {
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    };
    addEventListener('resize', size);
    size();
  }

  private addSea() {
    const { west, east, north, south } = BOUNDS;
    const g = new T.PlaneGeometry(east - west, south - north, 130, 120);
    g.rotateX(-Math.PI / 2);
    g.translate((east + west) / 2, 0, (north + south) / 2);
    const a = g.attributes.position, d = new Float32Array(a.count);
    for (let i = 0; i < a.count; i++) d[i] = Math.abs(shore(a.getX(i), a.getZ(i)));
    g.setAttribute('d', new T.BufferAttribute(d, 1));
    this.scene.add(new T.Mesh(g, new T.ShaderMaterial({ uniforms: { t: this.seaTime }, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT })));
  }

  private addLand() {
    const mats = [new T.MeshLambertMaterial({ color: '#8fb573' }), new T.MeshLambertMaterial({ color: '#dcc9a0' })];
    for (const ring of RINGS) {
      const shape = new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)));
      const m = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: 0.11, bevelEnabled: false }), mats);
      m.rotation.x = -Math.PI / 2;
      this.scene.add(m);
    }
  }

  private addZones() {
    const spots: [number, number, number][] = [];
    for (const z of ZONES) {
      const g = new T.Group();
      g.position.set(z.x, 0, z.z);
      g.rotation.y = z.rot;
      const m = new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false });
      const plane = new T.PlaneGeometry(z.hw * 2 + 0.12, z.hh * 2 + 0.12);
      const fill = new T.Mesh(plane, m), edge = new T.LineSegments(new T.EdgesGeometry(plane), m);
      for (const o of [fill, edge]) o.rotation.x = -Math.PI / 2;
      fill.position.y = 0.012;
      edge.position.y = 0.02;
      g.add(fill, edge);
      this.scene.add(g);
      this.zoneMaterials.push(m);
      const c = Math.cos(z.rot), s = Math.sin(z.rot);
      for (let i = 0; i < z.nx; i++)
        for (let j = 0; j < z.nz; j++) {
          const u = (i - (z.nx - 1) / 2) * RAFT_GAP, v = (j - (z.nz - 1) / 2) * RAFT_GAP;
          const x = z.x + u * c + v * s, y = z.z - u * s + v * c;
          if (shore(x, y) > 0.12) spots.push([x, y, z.rot]);
        }
    }
    const rafts = new T.InstancedMesh(new T.BoxGeometry(0.2, 0.025, 0.15), new T.MeshLambertMaterial({ color: '#8a5f3c' }), spots.length);
    const o = new T.Object3D();
    spots.forEach(([x, z, r], i) => {
      o.position.set(x, 0.045, z);
      o.rotation.y = r;
      o.updateMatrix();
      rafts.setMatrixAt(i, o.matrix);
    });
    this.scene.add(rafts);
  }

  private addPorts() {
    for (const p of PORTS) {
      const pier = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.36, 8), new T.MeshLambertMaterial({ color: '#d8662f' }));
      pier.position.set(p.x, 0.18, p.z);
      const ring = new T.Mesh(new T.RingGeometry(0.42, 0.5, 40), new T.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.8 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.016, p.z);
      this.scene.add(pier, ring);
    }
  }

  private addBoat(): T.Mesh {
    const box = (w: number, h: number, d: number, color: string, x: number, y: number) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color }));
      m.position.set(x, y, 0);
      this.boat.add(m);
      return m;
    };
    box(0.24, 0.05, 0.1, '#0b2b33', -0.01, 0.025);
    const bow = box(0.071, 0.05, 0.071, '#0b2b33', 0.11, 0.025);
    bow.rotation.y = Math.PI / 4;
    box(0.23, 0.012, 0.09, '#f5f1e6', -0.01, 0.055);
    box(0.06, 0.07, 0.065, '#ffffff', -0.08, 0.09);
    box(0.012, 0.13, 0.012, '#d8662f', 0.0, 0.12);
    const load = box(0.1, 1, 0.075, '#1f2b47', 0.05, 0.06);
    this.scene.add(this.boat);
    return load;
  }

  /** Nueva partida: la cámara salta al barco en vez de volar hasta él. */
  reset() { this.fresh = true; }

  render(sim: Sim, pose: Pose, dt: number, calm: boolean) {
    if (!calm) this.seaTime.value += dt;
    const { x, z, heading } = pose;
    this.boat.position.set(x, calm ? 0 : 0.006 * Math.sin(this.seaTime.value * 2), z);
    this.boat.rotation.y = heading;
    const fill = sim.cargoFill;
    this.load.visible = fill > 0.001;
    this.load.scale.y = 0.01 + 0.07 * fill;
    this.load.position.y = 0.06 + this.load.scale.y / 2;

    sim.zones.forEach((q, i) => this.zoneMaterials[i].color.set(sim.sellable(q) ? '#43e6a0' : '#dfe9ea'));

    const turn = Math.atan2(Math.sin(heading - this.camHeading), Math.cos(heading - this.camHeading));
    this.camHeading += this.fresh ? turn : turn * (1 - Math.exp(-1.8 * dt));
    const fx = Math.cos(this.camHeading), fz = -Math.sin(this.camHeading);
    const back = this.camera.aspect < 0.8 ? 2.9 : 2.3;
    this.look.set(x + fx * 0.75, 0, z + fz * 0.75);
    this.camera.position.set(x - fx * back, back * 0.92, z - fz * back);
    this.camera.lookAt(this.look);
    this.fresh = false;
    this.renderer.render(this.scene, this.camera);
  }
}
