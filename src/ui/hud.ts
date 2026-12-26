import * as T from 'three';
import { CONFIG } from '../config';
import type { Pose } from '../render/scene';
import { PORTS, ZONES } from '../sim/places';
import { DURATION, basePrice, rankFor, type Sim, type SimEvent } from '../sim/sim';
import { MONTHS, eur, eurKg, months, tons } from './format';
import { Minimap } from './minimap';

const RECORD_KEY = 'bateas.record';

function readRecord(): number {
  try { return Number(localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
}
function saveRecord(v: number) {
  try { localStorage.setItem(RECORD_KEY, String(Math.round(v))); } catch { /* modo privado: sin récord */ }
}

export class Hud {
  private $: Record<string, HTMLElement> = {};
  private map = new Minimap(300);
  private labels: { el: HTMLElement; pos: T.Vector3 }[] = [];
  private v = new T.Vector3();
  private slow = 0;

  constructor(private onRestart: () => void, private debug: boolean) {
    const hud = document.getElementById('hud')!;
    hud.innerHTML = `
      <section class="box" id="top">
        <div id="clock"><span id="month"></span><span id="left"></span></div>
        <div class="bar" id="time"><i></i></div>
        <div id="money"></div>
        <div id="hold"></div>
        <div class="bar" id="fill"><i></i></div>
      </section>
      <section class="box" id="right"><table id="ports"></table></section>
      <div id="toast" aria-live="polite"></div>
      <div class="box" id="lift" hidden><span>Suelta en lo verde</span><div id="track"><div id="good"></div><div id="mark"></div></div></div>
      <div class="box" id="prompt" hidden></div>
      <div class="box" id="debug"></div>
      <div id="modal" hidden></div>`;
    hud.querySelectorAll<HTMLElement>('[id]').forEach((e) => (this.$[e.id] = e));
    this.$.right.prepend(this.map.el);
    this.$.ports.innerHTML = PORTS.map((p) => `<tr><td>${p.name}</td><td></td></tr>`).join('');

    const layer = document.getElementById('labels')!;
    const label = (x: number, y: number, z: number, cls: string) => {
      const el = document.createElement('span');
      el.className = cls;
      layer.append(el);
      this.labels.push({ el, pos: new T.Vector3(x, y, z) });
    };
    for (const z of ZONES) label(z.x, 0.3, z.z, 'lb');
    for (const p of PORTS) label(p.x, 0.5, p.z, 'lb port');
  }

  update(sim: Sim, pose: Pose, camera: T.PerspectiveCamera, dt: number, speed: number, debugUsed: boolean) {
    const $ = this.$;
    this.placeLabels(pose, camera);
    const lift = sim.lift;
    $.lift.hidden = !lift;
    if (lift) {
      $.good.style.left = `${lift.lo * 100}%`;
      $.good.style.width = `${(lift.hi - lift.lo) * 100}%`;
      $.mark.style.left = `${lift.t * 100}%`;
    }
    this.map.draw(sim, pose);

    // el texto no necesita ir a 60 fps
    this.slow -= dt;
    if (this.slow > 0) return;
    this.slow = 0.1;
    $.month.textContent = MONTHS[sim.month % 12];
    const s = Math.ceil(sim.timeLeft);
    $.left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $.top.classList.toggle('last', sim.timeLeft <= CONFIG.time.finalWarning);
    ($.time.firstElementChild as HTMLElement).style.width = `${(100 * sim.time) / DURATION}%`;
    $.money.textContent = eur(sim.money);
    $.hold.textContent = `Bodega ${tons(sim.cargoKg)} de ${CONFIG.boat.hold / 1000}`;
    ($.fill.firstElementChild as HTMLElement).style.width = `${100 * sim.cargoFill}%`;

    // sin carga: precio de la talla máxima; con carga: lo que pagarían por ella
    const loaded = sim.cargo.length > 0;
    const best = Math.max(...sim.ports.map((p) => p.factor));
    sim.ports.forEach((p, i) => {
      const row = ($.ports as HTMLTableElement).rows[i];
      row.className = p.factor === best ? 'best' : '';
      row.cells[1].textContent = loaded ? eur(sim.quote(i)) : `${eurKg(basePrice(CONFIG.mussel.maxAge) * p.factor)} el gordo`;
    });
    sim.zones.forEach((z, i) => {
      const el = this.labels[i].el, ok = sim.sellable(z);
      el.classList.toggle('no', !ok);
      el.textContent = `${z.def.name} · ${months(z.age)}${ok ? ` · ${z.ropes} cuerdas` : ', aún cría'}`;
    });
    PORTS.forEach((p, i) => (this.labels[ZONES.length + i].el.textContent = `Puerto de ${p.name}`));

    const spot = sim.spot();
    let prompt = '';
    if (spot?.kind === 'port') prompt = loaded ? `<kbd>Espacio</kbd>Vender por ${eur(sim.quote(spot.index))}` : 'Sin carga no hay trato';
    else if (spot) {
      const z = sim.zones[spot.index];
      prompt = !sim.sellable(z) ? `Todavía es cría: vuelve cuando tenga ${CONFIG.mussel.minSellAge} meses`
        : sim.cargoFill > 0.999 ? 'Bodega llena: a puerto' : '<kbd>Espacio</kbd>Mantén para izar';
    }
    $.prompt.hidden = !prompt || !!lift || sim.over;
    if ($.prompt.innerHTML !== prompt) $.prompt.innerHTML = prompt;
    $.debug.textContent = `WASD o flechas: navegar · P: pausa${this.debug ? ` · T: tiempo ×${speed}${debugUsed ? ' (sin récord)' : ''}` : ''}`;
  }

  private placeLabels(pose: Pose, camera: T.PerspectiveCamera) {
    for (const { el, pos } of this.labels) {
      const near = Math.hypot(pos.x - pose.x, pos.z - pose.z) < 7;
      this.v.copy(pos).project(camera);
      const x = ((this.v.x + 1) / 2) * innerWidth, y = ((1 - this.v.y) / 2) * innerHeight;
      const show = near && this.v.z < 1 && x > -60 && x < innerWidth + 60 && y > -20 && y < innerHeight + 20;
      el.style.visibility = show ? 'visible' : 'hidden';
      if (show) el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }

  toast(text: string, cls = '') {
    const p = document.createElement('p');
    p.textContent = text;
    p.className = cls;
    this.$.toast.append(p);
    while (this.$.toast.children.length > 2) this.$.toast.firstElementChild!.remove();
    setTimeout(() => p.remove(), 2800);
  }

  handle(e: SimEvent, sim: Sim) {
    switch (e.type) {
      case 'month': {
        const b = sim.ports.reduce((a, p) => (p.factor > a.factor ? p : a));
        return this.toast(`${MONTHS[e.month % 12]}: hoy paga mejor ${b.def.name}`);
      }
      case 'rope':
        return e.perfect ? this.toast(`¡Arriba! ${tons(e.kg)}`, 'good') : this.toast(`Se te fueron ${tons(e.lost)} al fondo`, 'bad');
      case 'overflow': return this.toast('No cabe más: el resto, para los pulpos', 'bad');
      case 'emptied': return this.toast(`${sim.zones[e.zone].def.name}, limpio. A criar otra vez`);
      case 'tooYoung': return this.toast('Eso es cría, ho. Déjalo medrar');
      case 'holdFull': return this.toast('Bodega llena. Tira para puerto');
      case 'nothingToSell': return this.toast('¿Y qué vendes, el agua?');
      case 'sold': return this.toast(`Vendido en ${PORTS[e.port].name}: ${eur(e.money)}`, 'good');
      case 'bump': return this.toast('¡Ojo a las piedras!', 'bad');
      case 'finalWarning': return this.toast(`Quedan ${CONFIG.time.finalWarning} s. Lo que siga a bordo no cuenta`, 'bad');
      case 'over': return;
    }
  }

  setPaused(on: boolean) {
    this.$.modal.hidden = !on;
    if (on) this.$.modal.innerHTML = '<div><h1>Pausa</h1><p>El mejillón también descansa. Pulsa P para seguir.</p></div>';
  }

  showEnd(sim: Sim, debugUsed: boolean) {
    const old = readRecord(), record = !debugUsed && sim.money > old;
    if (record) saveRecord(sim.money);
    const m = this.$.modal;
    m.hidden = false;
    this.$.toast.replaceChildren();
    m.innerHTML = `<div>
      <p>Fin de la campaña. Tu rango:</p><h1>${rankFor(sim.money)}</h1>
      <dl><dt>Dinero ganado</dt><dd>${eur(sim.money)}</dd>
      <dt>Mejillón vendido</dt><dd>${tons(sim.soldKg)}</dd>
      ${sim.cargoKg > 1 ? `<dt>A bordo sin vender</dt><dd>${tons(sim.cargoKg)}</dd>` : ''}
      <dt>Récord</dt><dd>${eur(record ? sim.money : old)}</dd></dl>
      ${record ? '<p>¡Récord nuevo! Hoy invitas tú.</p>' : ''}
      ${debugUsed ? '<small>Con el tiempo acelerado no se guarda récord.</small>' : ''}
      <button class="act">Otra campaña (Intro)</button></div>`;
    m.querySelector('button')!.onclick = this.onRestart;
  }

  hideModal() { this.$.modal.hidden = true; }
}
