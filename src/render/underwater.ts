import * as T from 'three';
import { makeRng } from '../sim/rng';

/** Bajo la batea, en metros. Versión reducida de la escena de la maqueta; el resto llega en la fase 3. */
export class Underwater {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(52, 1, 0.1, 200);
  private mussels: T.InstancedMesh;
  private seeds: [number, number, number, number, number, number][] = [];
  private grown = -1;
  private top = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshBasicMaterial({ side: T.DoubleSide }));

  constructor() {
    const S = this.scene, fog = '#0f6a70', rnd = makeRng(77), o = new T.Object3D();
    S.background = new T.Color(fog);
    S.fog = new T.FogExp2(fog, 0.021);
    S.add(new T.HemisphereLight('#d9fff4', '#4f9a97', 1.15 * Math.PI));
    const sun = new T.DirectionalLight('#eafff4', 0.7 * Math.PI);
    sun.position.set(6, 20, 8);
    S.add(sun);
    const add = (g: T.BufferGeometry, color: string, x: number, y: number, z: number) => {
      const m = new T.Mesh(g, new T.MeshLambertMaterial({ color }));
      m.position.set(x, y, z);
      S.add(m);
      return m;
    };
    this.top.rotation.x = Math.PI / 2;
    S.add(this.top);
    for (let i = 0; i < 21; i++) add(new T.BoxGeometry(26, 0.22, 0.22), '#7b5535', 0, 0.55, -10 + i);
    for (let i = 0; i < 6; i++) add(new T.BoxGeometry(0.45, 0.5, 21), '#4f3621', -11.5 + i * 4.6, 0.2, 0);
    for (const x of [-9.2, 9.2]) for (const z of [-6.5, 6.5]) add(new T.CylinderGeometry(1.35, 1.35, 5, 20), '#d8662f', x, -0.35, z).rotation.z = Math.PI / 2;
    add(new T.PlaneGeometry(240, 240), '#8f9b78', 0, -18, 0).rotation.x = -Math.PI / 2;

    const ropes: [number, number][] = [], length = 11, per = 130;
    for (let i = 0; i < 11; i++)
      for (let j = 0; j < 8; j++) {
        const x = -11 + i * 2.2, z = -8.7 + j * 2.5;
        if (Math.abs(Math.abs(x) - 9.2) < 2.7 && Math.abs(Math.abs(z) - 6.5) < 1.5) continue;
        ropes.push([x, z]);
      }
    const lines = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, length + 0.8, 5), new T.MeshLambertMaterial({ color: '#cdb98a' }), ropes.length);
    ropes.forEach(([x, z], i) => { o.position.set(x, -length / 2 + 0.2, z); o.updateMatrix(); lines.setMatrixAt(i, o.matrix); });
    S.add(lines);
    const shell = new T.SphereGeometry(1, 6, 4), a = shell.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), k = 0.62 + 0.38 * x;
      a.setXYZ(i, x, a.getY(i) * 0.42 * k + 0.04 * x, a.getZ(i) * 0.6 * k);
    }
    shell.computeVertexNormals();
    this.mussels = new T.InstancedMesh(shell, new T.MeshPhongMaterial({ specular: '#7fa8c4', shininess: 50 }), ropes.length * per);
    const colors = ['#182033', '#1f2b47', '#10141f', '#2c2a3a', '#3b3034'].map((c) => new T.Color(c));
    for (const [x, z] of ropes)
      for (let k = 0; k < per; k++) {
        this.mussels.setColorAt(this.seeds.length, colors[(this.seeds.length * 7) % 5]);
        this.seeds.push([x, -1 - ((k + rnd() * 0.8) / per) * (length - 1.2), z, rnd() * 6.283, rnd() * 2.4 - 1.2, 0.75 + rnd() * 0.5]);
      }
    S.add(this.mussels);
  }

  private sky(on: boolean) {
    const c = on ? '#cdeaf0' : '#0f6a70', fog = this.scene.fog as T.FogExp2;
    (this.scene.background as T.Color).set(c);
    fog.color.set(c);
    fog.density = on ? 0.008 : 0.021;
    this.top.material.color.set(on ? '#1b8f99' : '#7fd6c9');
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Tamaño del mejillón según los meses reales, 0 a 17, como en la maqueta. */
  private grow(months: number) {
    if (Math.abs(months - this.grown) < 0.15) return;
    this.grown = months;
    const o = new T.Object3D(), q = months / 17, s = 0.05 + 0.25 * q ** 0.8, r = 0.02 + 0.19 * q;
    this.seeds.forEach(([x, y, z, a, b, k], i) => {
      o.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      o.rotation.set(b, -a, b * 0.8);
      o.scale.setScalar(s * k);
      o.updateMatrix();
      this.mussels.setMatrixAt(i, o.matrix);
    });
    this.mussels.instanceMatrix.needsUpdate = true;
  }

  render(renderer: T.WebGLRenderer, t: number, calm: boolean) {
    // en el último cuarto se ve crecer de cría a talla comercial
    this.grow(t < 0.75 ? 13 : 17 * Math.min(1, (t - 0.75) / 0.2));
    // primera frase: la batea vista desde fuera; después, inmersión
    const above = t < 0.24, dive = Math.min(1, Math.max(0, (t - 0.24) / 0.1)), a = calm ? 0.8 : 0.5 + t * 0.7;
    const r = above ? 27 : 25, y = above ? 11 : calm ? -7 : -1.5 - 5.5 * dive;
    this.sky(above);
    this.camera.position.set(-r * Math.cos(a), y, r * Math.sin(a));
    this.camera.lookAt(0, above ? -2 : -5.5, 0);
    renderer.render(this.scene, this.camera);
  }
}
