import * as T from 'three';
import { BOUNDS, RINGS, shore } from '../sim/coast';
import { PORTS, RAFT, RAFTS, ZONES } from '../sim/places';
import type { Sim } from '../sim/sim';
import { Underwater } from './underwater';

// Vista provisional. Reutiliza el mar y los colores de la maqueta; el relieve,
// las villas y el puente llegan en la fase 3.

// La maqueta usa three r128, sin gestión de color: así los tonos salen iguales.
T.ColorManagement.enabled = false;

const SEA_VERTEX = `attribute float d;varying float D;varying vec2 p;
void main(){D=d;p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SEA_FRAGMENT = `uniform float t,f,g;varying float D;varying vec2 p;
float n(vec2 q){return sin(q.x*1.7+sin(q.y*1.3+t*.3))*sin(q.y*1.9+sin(q.x*1.1-t*.25));}
void main(){vec3 c=mix(vec3(.36,.78,.76),vec3(.07,.55,.60),smoothstep(0.,.9,D));c=mix(c,vec3(.03,.39,.47),smoothstep(.8,5.,D));
float s=sin(p.x*5.+p.y*8.+t*1.1+2.*n(p*.8))*n(p*2.3+t*.1);c+=.10*smoothstep(.55,.95,s);
c=mix(c,vec3(.9,.98,.96),.55*(1.-smoothstep(.03,.10,D+.03*sin(t*.9+p.x*3.))));
float e=p.x+1.1*n(p*.55)+.5*n(p*1.7+4.);float b=1.-smoothstep(f-2.2,f+.4,e);
c=mix(c,mix(vec3(.62,.16,.09),vec3(.80,.32,.14),.5+.5*n(p*1.4+t*.12)),b*.82);
c=mix(c,vec3(.24,.36,.41),.55*g);gl_FragColor=vec4(c,1.);}`;

const CLEAR = new T.Color('#cdeaf0'), DARK = new T.Color('#7f959d');
const WOOD = new T.Color('#8a5f3c');
const POLE = new T.BoxGeometry(0.01, 0.24, 0.01);
const CLOTH = new T.BoxGeometry(0.1, 0.065, 0.008);

export interface Pose { x: number; z: number; heading: number }

export class View {
  readonly camera = new T.PerspectiveCamera(46, 1, 0.05, 140);
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private boat = new T.Group();
  private load: T.Mesh;
  private seaTime = { value: 0 };
  /** Hasta dónde llega el agua roja, y cuánto temporal hay (0 a 1). */
  private seaFront = { value: -99 };
  private gloom = { value: 0 };
  private sky = new T.HemisphereLight('#ffffff', '#7fa58c', 0.62 * Math.PI);
  private zoneFills: T.Mesh[] = [];
  private shut = new T.MeshBasicMaterial({ color: '#c62a1c', transparent: true, opacity: 0.45, depthWrite: false });
  private rafts!: T.InstancedMesh;
  private marker!: T.Mesh;
  private open!: T.Material;
  private poles = new Map<number, { mesh: T.Group; color: string }>();
  private under = new Underwater();
  private look = new T.Vector3();
  private air = new T.Color();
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
    S.add(this.sky);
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
      this.under.resize(innerWidth / innerHeight);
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
    this.scene.add(new T.Mesh(g, new T.ShaderMaterial({ uniforms: { t: this.seaTime, f: this.seaFront, g: this.gloom }, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT })));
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
    const m = new T.MeshBasicMaterial({ color: '#dfe9ea', transparent: true, opacity: 0.22, depthWrite: false });
    for (const z of ZONES) {
      const fill = new T.Mesh(new T.PlaneGeometry(z.hw * 2, z.hh * 2), m);
      fill.rotation.set(-Math.PI / 2, 0, z.rot);
      fill.position.set(z.x, 0.012, z.z);
      this.zoneFills.push(fill);
      this.scene.add(fill);
    }
    this.open = m;
    this.rafts = new T.InstancedMesh(new T.BoxGeometry(RAFT.hw * 2, 0.025, RAFT.hh * 2), new T.MeshLambertMaterial(), RAFTS.length);
    const o = new T.Object3D();
    RAFTS.forEach((r, i) => {
      o.position.set(r.x, 0.045, r.z);
      o.rotation.y = r.rot;
      o.updateMatrix();
      this.rafts.setMatrixAt(i, o.matrix);
      this.rafts.setColorAt(i, WOOD);
    });
    this.scene.add(this.rafts);
    this.marker = new T.Mesh(new T.ConeGeometry(0.07, 0.16, 4), new T.MeshLambertMaterial({ color: '#ffb000', emissive: '#7a5200' }));
    this.marker.rotation.x = Math.PI;
    this.scene.add(this.marker);
  }

  /** Banderas sobre tus bateas y las de los encargos. */
  private flags(sim: Sim) {
    const want = new Map<number, string>();
    for (const j of sim.jobs) want.set(j.spot, '#ffffff');
    for (const r of sim.rafts) want.set(r.spot, '#d8662f');
    for (const [spot, f] of this.poles) if (want.get(spot) !== f.color) {
      this.scene.remove(f.mesh);
      this.poles.delete(spot);
      this.rafts.setColorAt(spot, WOOD);
      this.rafts.instanceColor!.needsUpdate = true;
    }
    for (const [spot, color] of want) {
      if (this.poles.has(spot)) continue;
      const mesh = new T.Group(), r = RAFTS[spot];
      const pole = new T.Mesh(POLE, new T.MeshLambertMaterial({ color: '#0b2b33' }));
      const cloth = new T.Mesh(CLOTH, new T.MeshLambertMaterial({ color }));
      pole.position.y = 0.17;
      cloth.position.set(0.055, 0.26, 0);
      mesh.add(pole, cloth);
      mesh.position.set(r.x, 0, r.z);
      this.scene.add(mesh);
      this.poles.set(spot, { mesh, color });
      this.rafts.setColorAt(spot, new T.Color(color === '#ffffff' ? '#c9a56a' : '#e08a4f'));
      this.rafts.instanceColor!.needsUpdate = true;
    }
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

  /** Escena submarina del arranque: `t` va de 0 a 1. */
  renderUnder(t: number, calm: boolean) {
    this.under.render(this.renderer, t, calm);
  }

  /** Nueva partida: la cámara salta al barco en vez de volar hasta él. */
  reset() { this.fresh = true; }

  render(sim: Sim, pose: Pose, goal: { x: number; z: number }, dt: number, calm: boolean) {
    if (!calm) this.seaTime.value += dt;
    const { x, z, heading } = pose;
    this.seaFront.value = sim.front;
    const g = (this.gloom.value += ((sim.stormy ? 1 : sim.stormComing ? 0.35 : 0) - this.gloom.value) * (this.fresh ? 1 : 1 - Math.exp(-1.5 * dt)));
    this.air.copy(CLEAR).lerp(DARK, g);
    this.scene.fog!.color.copy(this.air);
    (this.scene.background as T.Color).copy(this.air);
    this.sky.intensity = (0.62 - 0.2 * g) * Math.PI;
    this.zoneFills.forEach((q, i) => (q.material = sim.closed[i] ? this.shut : this.open));
    this.boat.position.set(x, calm ? 0 : (0.006 + 0.014 * g) * Math.sin(this.seaTime.value * 2), z);
    this.boat.rotation.set(calm ? 0 : 0.12 * g * Math.sin(this.seaTime.value * 2.3), heading, 0);
    const fill = sim.cargoFill;
    this.load.visible = fill > 0.001;
    this.load.scale.y = 0.01 + 0.07 * fill;
    this.load.position.y = 0.06 + this.load.scale.y / 2;

    this.flags(sim);
    this.marker.visible = Math.hypot(goal.x - x, goal.z - z) > 0.3;
    this.marker.position.set(goal.x, 0.52 + (calm ? 0 : 0.04 * Math.sin(this.seaTime.value * 4)), goal.z);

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
