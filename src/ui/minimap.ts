import { RINGS } from '../sim/coast';
import { PORTS, ZONES } from '../sim/places';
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
    g.fillStyle = '#0e7c86';
    g.fillRect(0, 0, this.land.width, this.land.height);
    g.fillStyle = '#a9c795';
    for (const ring of RINGS) {
      g.beginPath();
      for (const [x, z] of ring) g.lineTo(...this.at(x, z));
      g.fill();
    }
  }

  private at(x: number, z: number): [number, number] {
    return [(x - VIEW.west) * this.k, (z - VIEW.north) * this.k];
  }

  draw(sim: Sim, pose: Pose) {
    const { g } = this, u = this.el.width / 300;
    g.drawImage(this.land, 0, 0);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${10 * u}px Overpass, sans-serif`;
    sim.zones.forEach((q, i) => {
      const [x, y] = this.at(ZONES[i].x, ZONES[i].z), ok = sim.sellable(q);
      g.beginPath();
      g.arc(x, y, 8 * u, 0, 7);
      g.fillStyle = ok ? '#43e6a0' : '#0b2b33aa';
      g.fill();
      g.strokeStyle = ok ? '#0b2b33' : '#ffffffaa';
      g.lineWidth = u;
      g.stroke();
      g.fillStyle = ok ? '#0b2b33' : '#fff';
      g.fillText(String(Math.floor(q.age)), x, y + u);
    });
    for (const p of PORTS) {
      const [x, y] = this.at(p.x, p.z), r = 4.5 * u;
      g.fillStyle = '#ffb000';
      g.strokeStyle = '#0b2b33';
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
      g.strokeRect(x - r, y - r, 2 * r, 2 * r);
    }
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
