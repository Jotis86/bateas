import { RINGS } from '../sim/coast';
import { ISLE, PORTS, RAFTS, ZONES } from '../sim/places';
import type { Sim } from '../sim/sim';
import type { Pose } from '../render/scene';

const VIEW = { west: -12.4, east: 13.4, north: -10.8, south: 4.6 };

export class Minimap {
  readonly el = document.createElement('canvas');
  private g = this.el.getContext('2d')!;
  private land = document.createElement('canvas');
  private k: number;

  constructor(width: number) {
    const dpr = Math.min(devicePixelRatio, 2);
    const height = (width * (VIEW.south - VIEW.north)) / (VIEW.east - VIEW.west);
    for (const c of [this.el, this.land]) { c.width = width * dpr; c.height = height * dpr; }
    this.el.style.aspectRatio = `${width} / ${height}`;
    this.el.setAttribute('aria-label', 'Mapa de la ría');
    this.k = this.el.width / (VIEW.east - VIEW.west);
    const g = this.land.getContext('2d')!;
    g.fillStyle = '#a9c795';
    for (const ring of RINGS) {
      g.beginPath();
      for (const [x, z] of ring) g.lineTo(...this.at(x, z));
      g.fill();
    }
    // San Simón, algo más gorda de lo que es para que se vea
    g.strokeStyle = '#a9c795';
    g.lineWidth = 0.24 * this.k;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...this.at(ISLE.x, ISLE.z));
    g.lineTo(...this.at(ISLE.x2, ISLE.z2));
    g.stroke();
    g.fillStyle = '#ffffff40';
    for (const z of ZONES) {
      g.save();
      g.translate(...this.at(z.x, z.z));
      g.rotate(-z.rot);
      g.fillRect(-z.hw * this.k, -z.hh * this.k, 2 * z.hw * this.k, 2 * z.hh * this.k);
      g.restore();
    }
  }

  private at(x: number, z: number): [number, number] {
    return [(x - VIEW.west) * this.k, (z - VIEW.north) * this.k];
  }

  draw(sim: Sim, pose: Pose, goal: { x: number; z: number }) {
    const { g } = this, u = this.el.width / 300;
    g.fillStyle = '#0e7c86';
    g.fillRect(0, 0, this.el.width, this.el.height);
    // agua roja, hasta donde ha llegado
    const f = Math.min(this.el.width, this.at(sim.front, 0)[0]);
    if (f > 0) {
      g.fillStyle = '#c0391fa0';
      g.fillRect(0, 0, f, this.el.height);
    }
    g.drawImage(this.land, 0, 0);
    // cerrados: aspa y borde, para no depender del color
    ZONES.forEach((z, i) => {
      if (!sim.closed[i]) return;
      const w = z.hw * this.k, h = z.hh * this.k;
      g.save();
      g.translate(...this.at(z.x, z.z));
      g.rotate(-z.rot);
      g.fillStyle = '#c62a1c';
      g.fillRect(-w, -h, 2 * w, 2 * h);
      g.beginPath();
      g.rect(-w, -h, 2 * w, 2 * h);
      g.moveTo(-w, -h); g.lineTo(w, h); g.moveTo(w, -h); g.lineTo(-w, h);
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5 * u;
      g.stroke();
      g.restore();
    });
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${10 * u}px Overpass, sans-serif`;
    // encargos: rombo blanco
    for (const j of sim.jobs) {
      const [x, y] = this.at(RAFTS[j.spot].x, RAFTS[j.spot].z), r = 6 * u;
      g.beginPath();
      g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y);
      g.closePath();
      g.fillStyle = '#fff';
      g.strokeStyle = '#0b2b33';
      g.lineWidth = u;
      g.fill();
      g.stroke();
    }
    // bateas tuyas: círculo con los meses; verde si hay tarea
    for (const r of sim.rafts) {
      const [x, y] = this.at(RAFTS[r.spot].x, RAFTS[r.spot].z), ok = sim.tasksFor(r).length > 0;
      g.beginPath();
      g.arc(x, y, 8 * u, 0, 7);
      g.fillStyle = ok ? '#43e6a0' : '#0b2b33';
      g.strokeStyle = ok ? '#0b2b33' : '#fff';
      g.lineWidth = 1.5 * u;
      g.fill();
      g.stroke();
      g.fillStyle = ok ? '#0b2b33' : '#fff';
      g.fillText(r.stage === 'empty' ? '–' : String(Math.floor(r.size)), x, y + u);
    }
    for (const p of PORTS) {
      const [x, y] = this.at(p.x, p.z), r = 4.5 * u;
      g.fillStyle = '#ffb000';
      g.strokeStyle = '#0b2b33';
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
      g.strokeRect(x - r, y - r, 2 * r, 2 * r);
    }
    // depuradora saturada: cuánto baja, sobre su puerto
    PORTS.forEach((p, i) => {
      const off = sim.glut(i);
      if (off < 0.03) return;
      const [x, y] = this.at(p.x, p.z), text = `−${Math.round(off * 100)} %`, ty = y + (p.name === 'Vigo' ? 14 : -14) * u, w = g.measureText(text).width / 2 + 3 * u;
      g.fillStyle = '#0b2b33';
      g.fillRect(x - w, ty - 7 * u, 2 * w, 14 * u);
      g.fillStyle = '#ffd36b';
      g.fillText(text, x, ty + u);
    });
    const [tx, ty] = this.at(goal.x, goal.z);
    g.beginPath();
    g.arc(tx, ty, 12 * u, 0, 7);
    g.strokeStyle = '#ffb000';
    g.lineWidth = 3 * u;
    g.stroke();
    const [x, y] = this.at(pose.x, pose.z);
    g.save();
    g.translate(x, y);
    g.rotate(-pose.heading);
    g.beginPath();
    g.moveTo(9 * u, 0);
    g.lineTo(-6 * u, 5.5 * u);
    g.lineTo(-3 * u, 0);
    g.lineTo(-6 * u, -5.5 * u);
    g.closePath();
    g.fillStyle = '#fff';
    g.strokeStyle = '#0b2b33';
    g.lineWidth = 1.5 * u;
    g.fill();
    g.stroke();
    g.restore();
  }
}
