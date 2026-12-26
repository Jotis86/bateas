import * as T from 'three';
import { CONFIG } from '../config';
import { PLACES, type Pose } from '../render/scene';
import type { Look } from '../look';
import type { Objective } from '../sim/guide';
import { PORTS, RAFTS, ZONES } from '../sim/places';
import { DURATION, rankFor, type Sim, type SimEvent, type Task, type TaskKind, type Upgrade } from '../sim/sim';
import { eur, months, plain, tons } from './format';
import { NAMES, makeYear, moment, type Year } from '../render/year';
import { TASK, VARIANT, lotText, percent, raftState, zoneName, type Menu } from './menus';
import { read, write } from '../store';
import { forTouch } from './texts';
import { feat, summary } from './summary';
import { Minimap } from './minimap';
import { OBDULIA } from './obdulia';

const RECORD_KEY = 'bateas.record.v2';

const isTouch = () => document.body.classList.contains('touch');
/** Lo que dice el botón de acción en cada tarea. */
const PRESS: Record<TaskKind, string> = { sow: 'Atar', split: 'Cortar', harvest: 'Izar', sample: '', reinforce: 'Atar', collect: 'Sacar' };

const BOUGHT: Record<Upgrade, [string, string]> = { motor: ['Motor nuevo', 'Ruge que da gusto'], hold: ['Bodega grande', 'Ya cabe una batea entera'], raft: ['Batea nueva', 'Enhorabuena, más trabajo'], crane: ['Grúa montada', 'Tu espalda lo agradece'] };
const isCalm = () => document.body.classList.contains('calm');
const good = (q: number) => (q > 0.85 ? '¡Clavado!' : q > 0.4 ? 'Pasable' : 'Mal');

export class Hud {
  private $: Record<string, HTMLElement> = {};
  private map = new Minimap(300);
  private labels = new Map<string, HTMLElement>();
  private layer = document.getElementById('labels')!;
  private v = new T.Vector3();
  private slow = 0;
  private menu: Menu | null = null;
  private selected = 0;
  private onPick: (closes: boolean) => void = () => {};

  constructor(private debug: boolean) {
    const hud = document.getElementById('hud')!;
    hud.innerHTML = `
      <section class="box" id="top">
        <div id="clock"><span id="month"></span><span id="left"></span></div>
        <div id="when"><i></i><span></span></div>
        <div class="bar" id="time"><i></i></div>
        <div id="money"><span id="cash"></span><b id="gain" aria-hidden="true"></b></div>
        <div id="hold"></div>
        <div class="bar" id="fill"><i></i></div>
      </section>
      <div id="side"><section class="box" id="goal"><small>Objetivo</small><p id="goaltext"></p><span id="goalwhy"></span></section>
      <section class="box" id="alerts" hidden></section></div>
      <section class="box" id="right"><p id="legend"><b class="o"></b>Tu batea <b class="d"></b>Vecina <b class="p"></b>Puerto <i>✕</i>Cerrado</p></section>
      <div id="arrow" hidden><svg viewBox="0 0 40 40" width="44" height="44"><path d="M4 8l32 12L4 32l8-12z" fill="#ffb000" stroke="#0b2b33" stroke-width="2.5" stroke-linejoin="round"/></svg></div>
      <div id="veil"></div>
      <div id="depth"></div>
      <div id="toast" aria-live="polite"></div>
      <div id="saved" aria-hidden="true">✓ Partida guardada</div>
      <div id="verdict" aria-live="polite"></div>
      <div class="box" id="task" hidden><div id="taskhead"><b id="taskname"></b><span id="tasktip"></span></div><div id="track"></div></div>
      <div class="box" id="prompt" hidden></div>
      <div class="box" id="debug"></div>
      <div id="stickzone"><div id="stick"><i></i></div></div>
      <button id="act" type="button"></button>
      <div id="tools"><button id="bpause" type="button" aria-label="Pausa: guardar, compartir y opciones"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg><span>Pausa</span></button><button id="bhold" type="button" aria-label="Bodega"><svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/></svg></button></div>
      <button id="leave" type="button" hidden>Dejarlo</button>
      <div id="modal" hidden></div>
      <div id="stamp" aria-live="polite"></div>
      <div id="say" hidden><div class="box"><i class="face">${OBDULIA}</i><div><b>Obdulia</b><p id="line"></p><small id="next"></small></div></div></div>`;
    hud.querySelectorAll<HTMLElement>('[id]').forEach((e) => (this.$[e.id] = e));
    this.$.right.prepend(this.map.el);
  }

  el(id: string) { return this.$[id]; }

  /** Oculta el panel de juego durante el arranque. */
  setPlaying(on: boolean) { document.body.classList.toggle('intro', !on); }
  /** En la portada sólo se ven la ría y el menú. */
  setCover(on: boolean) { document.body.classList.toggle('cover', on); }

  update(sim: Sim, pose: Pose, goal: Objective, camera: T.PerspectiveCamera, dt: number, speed: number, debugUsed: boolean, under: boolean) {
    const $ = this.$;
    this.placeLabels(sim, pose, camera);
    this.placeArrow(goal, pose, camera);
    this.dive(sim, under);
    this.drawTask(sim);
    this.map.draw(sim, pose, goal);

    this.countMoney(sim, dt);

    // el texto no necesita ir a 60 fps
    this.slow -= dt;
    if (this.slow > 0) return;
    this.slow = 0.1;
    if (this.idle.length) this.nextToast();
    const s = Math.ceil(sim.timeLeft);
    $.month.textContent = `Mes ${Math.min(CONFIG.time.months, sim.month + 1)} de ${CONFIG.time.months}`;
    this.when(sim);
    $.left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $.top.classList.toggle('last', sim.timeLeft <= CONFIG.time.finalWarning);
    ($.time.firstElementChild as HTMLElement).style.width = `${(100 * sim.time) / DURATION}%`;
    $.hold.textContent = `Bodega ${tons(sim.cargoKg)} de ${plain(sim.hold / 1000)}`;
    ($.fill.firstElementChild as HTMLElement).style.width = `${100 * sim.cargoFill}%`;
    $.goaltext.textContent = goal.text;
    $.goalwhy.textContent = goal.why;
    this.drawAlerts(sim);
    const spot = sim.moored || sim.over ? null : sim.reachable();
    $.prompt.hidden = !spot;
    const t = sim.task, act = t ? PRESS[t.kind] : !spot ? '' : spot.kind === 'port' ? 'Atracar' : spot.kind === 'raft' ? 'Amarrar' : 'Hablar';
    if ($.act.textContent !== act) $.act.textContent = act;
    $.act.classList.toggle('ready', !!act);
    $.leave.hidden = !(t?.kind === 'harvest' && !t.lift);
    if (spot) {
      const what = spot.kind === 'port' ? `Atracar en ${PORTS[spot.index].name}` : spot.kind === 'raft' ? 'Amarrar en tu batea' : 'Hablar con la vecina';
      const html = `<kbd>Espacio</kbd>${what}`;
      if ($.prompt.innerHTML !== html) $.prompt.innerHTML = html;
    }
    $.debug.textContent = `WASD o flechas: navegar • B: bodega • P: pausa • M: sonido${this.debug ? ` • T: tiempo ×${speed}${debugUsed ? ' (sin récord)' : ''}` : ''}`;
  }

  /** Mes del calendario y parte del día, con un sol o una luna. */
  private when(sim: Sim) {
    if (this.yearOf !== sim.seed) { this.yearOf = sim.seed; this.year = makeYear(sim.seed); }
    const M = moment(this.year, sim.time), wet = M.rain > 0.5 && !sim.stormy, name = NAMES[M.cal], text = `${name[0].toUpperCase()}${name.slice(1)}, ${wet ? 'orballo' : M.part}`, el = this.$.when;
    if (el.lastElementChild!.textContent === text) return;
    el.lastElementChild!.textContent = text;
    el.firstElementChild!.className = wet ? 'wet' : M.part === 'noche' ? 'moon' : M.part === 'día' ? 'sun' : 'low';
  }
  private year: Year = makeYear(0);
  private yearOf = -1;

  /** El dinero corre hasta su nueva cifra, con lo que entra o sale al lado. */
  private countMoney(sim: Sim, dt: number) {
    const now = sim.money - sim.debt, $ = this.$;
    if (this.purse !== sim) { this.purse = sim; this.cash = this.shown = now; $.gain.textContent = ''; }
    if (Math.abs(now - this.cash) >= 1) {
      const d = now - this.cash;
      this.cash = now;
      $.gain.textContent = `${d > 0 ? '+' : '−'}${eur(Math.abs(d))}`;
      $.gain.className = d > 0 ? 'up' : 'down';
      this.pop($.gain, 1700);
    }
    this.shown = Math.abs(now - this.shown) < 1 || isCalm() ? now : this.shown + (now - this.shown) * (1 - Math.exp(-7 * dt));
    const text = eur(this.shown);
    if ($.cash.textContent !== text) $.cash.textContent = text;
  }
  private purse: Sim | null = null;
  private cash = 0;
  private shown = 0;

  /** Enseña un rato algo que entra de golpe; sin movimiento, sólo aparece. */
  private pop(el: HTMLElement, ms: number) {
    el.getAnimations().forEach((a) => a.cancel());
    const still = isCalm();
    return el.animate([{ opacity: 0, scale: still ? '1' : '.6' }, { opacity: 1, scale: still ? '1' : '1.12', offset: 0.09 }, { opacity: 1, scale: '1', offset: 0.17 }, { opacity: 1, scale: '1', offset: 0.8 }, { opacity: 0, scale: '1' }], { duration: ms, easing: 'ease-out' });
  }
  /** Cómo ha salido el último golpe: junto a la tarea, no arriba con los avisos. */
  private verdict(text: string, ok: boolean) {
    this.$.verdict.textContent = text;
    this.$.verdict.className = ok ? 'ok' : 'ko';
    this.pop(this.$.verdict, 950);
    if (isCalm()) return;
    if (ok) this.$.track.animate([{ boxShadow: 'inset 0 0 0 5px #12805a' }, { boxShadow: 'inset 0 0 0 0 #12805a00' }], 320);
    else this.$.task.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '6px' }, { translate: '-3px' }, { translate: '0' }], 260);
  }
  /** Lo gordo: ventas, compras, rechazos. Si llegan varios, de uno en uno. */
  private stamp(text: string, detail: string, cls: 'good' | 'bad') {
    this.stamps.push([text, detail, cls]);
    if (this.stamps.length === 1) this.nextStamp();
  }
  private stamps: [string, string, string][] = [];
  private nextStamp() {
    const [text, detail, cls] = this.stamps[0], el = this.$.stamp, big = document.createElement('b'), small = document.createElement('span');
    big.textContent = text;
    small.textContent = detail;
    el.replaceChildren(big, small);
    el.className = cls;
    const next = () => { this.stamps.shift(); if (this.stamps.length) this.nextStamp(); else this.nextToast(); };
    this.pop(el, cls === 'bad' ? 2300 : 1500).onfinish = next;
    const box = this.$.modal.firstElementChild;
    if (cls === 'bad' && box && !isCalm()) box.animate([{ translate: '0' }, { translate: '-10px' }, { translate: '9px' }, { translate: '-5px' }, { translate: '0' }], 340);
  }

  /** Lo que tiene hora: temporal, marea, contrato y carga sospechosa. */
  private drawAlerts(sim: Sim) {
    const clock = (t: number) => { const s = Math.max(0, Math.ceil(t - sim.time)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const list: [string, string][] = [], storm = sim.storm, tide = sim.tide, c = sim.contract;
    if (storm) {
      const n = sim.rafts.filter((r) => r.stage !== 'empty' && !r.reinforced).length;
      list.push(sim.stormComing ? ['bad', `Temporal en ${clock(storm.start)}. ${n ? `Sin reforzar: ${n}` : 'Todo reforzado'}`] : ['bad', 'Temporal: vas más lento']);
    }
    if (tide) {
      const n = sim.closed.filter(Boolean).length;
      if (this.isWarning(sim)) list.push(['warn', `Suben las microalgas: ${percent(sim.tideChance)} de marea roja`]);
      if (n || !this.isWarning(sim)) list.push(['bad', n ? `Marea roja: ${n} ${n === 1 ? 'polígono cerrado' : 'polígonos cerrados'}` : 'Marea roja: entra por la boca']);
    }
    if (c) list.push(['', `Contrato en ${PORTS[c.port].name}: ${tons(c.delivered + sim.contractKg())} de ${tons(c.kg)} • ${clock(c.until)}`]);
    if (sim.rejectRisk() > 0) lotText(sim).forEach((t, i) => list.push([{ low: '', medium: 'warn', high: 'bad' }[sim.riskLevel(sim.lotRisk(sim.cargo[i]))], t]));
    this.$.alerts.hidden = !list.length;
    const key = JSON.stringify(list);
    if (key === this.alertKey) return;
    this.alertKey = key;
    this.$.alerts.replaceChildren(...list.map(([cls, text]) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; return p; }));
  }
  private alertKey = '';
  private isWarning(sim: Sim) { return !!sim.tide && sim.time < sim.tide.start; }

  private drawTask(sim: Sim) {
    const $ = this.$, C = CONFIG, t: Task | null = sim.task;
    $.task.hidden = !t;
    if (!t) return;
    let tip: string, html: string;
    const wide = `transform:scaleX(${sim.ease(t.kind, t.job)})`;
    if (t.kind === 'sample') {
      tip = 'Llenando el bote…';
      html = `<div class="good" style="left:0;width:${Math.min(100, (100 * t.t) / C.sample.seconds)}%"></div>`;
    } else if (t.kind !== 'split' && t.kind !== 'harvest') {
      tip = 'Espacio cuando el nudo pase por la marca';
      html = '<div class="line" style="left:20%;' + wide + '"></div>' + t.hits.map((h, i) => {
        const x = 20 + (t.beats[i] - t.t) * 32;
        return x < -5 || x > 105 ? '' : `<i class="knot ${h === null ? '' : h > 0.4 ? 'ok' : 'ko'}" style="left:${x}%">${h === null ? '' : h > 0.4 ? '✓' : '✕'}</i>`;
      }).join('');
    } else if (t.kind === 'split') {
      tip = `Espacio en cada marca • Cuerda ${t.rope + 1} de ${C.split.ropes}`;
      const at = Math.max(0, t.at) * 100;
      html = `<div class="rope"></div>${[1, 2].map((k) => `<div class="third" style="left:${(k * 100) / 3}%;${wide}"></div>`).join('')}`
        + t.cuts.map((c, i) => `<div class="cut ${t.scores[t.rope * 2 + i] > 0.4 ? 'ok' : 'ko'}" style="left:${c * 100}%"><i>${t.scores[t.rope * 2 + i] > 0.4 ? '✓' : '✕'}</i></div>`).join('')
        + `<div class="mark" style="left:${at}%"></div>`;
    } else {
      tip = t.lift ? 'Suelta en lo verde' : `Mantén Espacio • Quedan ${t.left}${sim.pull(t) > 1 && t.left > 1 ? ` • ×${Math.min(t.left, sim.pull(t))}` : ''} • Navega para irte`;
      html = t.lift ? `<div class="good" style="left:${t.lift.lo * 100}%;width:${(t.lift.hi - t.lift.lo) * 100}%"></div><div class="mark" style="left:${t.lift.t * 100}%"></div>` : '';
    }
    $.taskname.textContent = TASK[t.kind] + (t.rough ? ' con mala mar' : '');
    $.tasktip.textContent = isTouch() ? forTouch(tip) : tip;
    $.track.innerHTML = html;
  }

  /** Entrar y salir del agua: un velo corto, y qué se está viendo. */
  private dive(sim: Sim, under: boolean) {
    const b = document.body.classList;
    if (b.contains('under') === under) return;
    b.toggle('under', under);
    this.$.veil.getAnimations().forEach((a) => a.cancel());
    if (!isCalm()) this.$.veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    const t = sim.task;
    if (!under || !t) return;
    const zone = zoneName(t.job ? t.job.spot : t.raft!.spot), size = t.kind === 'sow' ? 'cría recién atada' : t.raft ? `mejillón de ${months(t.raft.size)}` : 'mejillón de la vecina';
    this.$.depth.textContent = `Bajo la batea, ${zone}: ${size}`;
  }

  private placeLabels(sim: Sim, pose: Pose, camera: T.PerspectiveCamera) {
    const seen = new Set<string>();
    const put = (id: string, x: number, y: number, z: number, cls: string, text: string, far: number) => {
      seen.add(id);
      let el = this.labels.get(id);
      if (!el) {
        el = document.createElement('span');
        this.layer.append(el);
        this.labels.set(id, el);
      }
      if (el.className !== cls) el.className = cls;
      if (el.textContent !== text) el.textContent = text;
      this.v.set(x, y, z).project(camera);
      const sx = ((this.v.x + 1) / 2) * innerWidth, sy = ((1 - this.v.y) / 2) * innerHeight;
      const show = Math.hypot(x - pose.x, z - pose.z) < far && this.v.z < 1 && sx > -60 && sx < innerWidth + 60 && sy > -20 && sy < innerHeight + 20
        // nada a medio tapar por los paneles
        && (innerWidth <= 760 || innerHeight <= 520 || !((sx < 310 && sy < 330) || (sx > innerWidth - 400 && sy < 300)));
      el.style.visibility = show ? 'visible' : 'hidden';
      if (show) el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`;
    };
    for (const p of PLACES) put(`t${p.name}`, p.x, p.y, p.z, 'pl', p.name, 15);
    // el triángulo dice lo mismo que el color: ahí hay algo que hacer
    for (const r of sim.rafts) put(`r${r.spot}`, RAFTS[r.spot].x, 0.37, RAFTS[r.spot].z, `lb own${sim.tasksFor(r).length ? ' go' : ''}`, `${sim.closed[RAFTS[r.spot].zone] ? `✕ ${zoneName(r.spot)}: cerrado${r.stage === 'empty' ? '' : `, ${months(r.size)}`}` : `${sim.tasksFor(r).length ? '▸ ' : ''}${zoneName(r.spot)}: ${raftState(r)}`}`, 9);
    for (const j of sim.jobs) put(`j${j.id}`, RAFTS[j.spot].x, 0.38, RAFTS[j.spot].z, 'lb', [TASK[j.task], eur(j.pay), VARIANT[j.variant], `${Math.max(0, Math.ceil(j.expires - sim.time))} s`].filter(Boolean).join(' • '), 6);
    PORTS.forEach((p, i) => put(`p${i}`, p.x, 0.5, p.z, 'lb port', `Puerto de ${p.name}${sim.glut(i) > 0.03 ? ` • depuradora saturada −${percent(sim.glut(i))}` : ''}`, 7));
    for (const [id, el] of this.labels) if (!seen.has(id)) { el.remove(); this.labels.delete(id); }
  }

  /** Flecha en el borde cuando el objetivo no se ve. */
  private placeArrow(goal: Objective, pose: Pose, camera: T.PerspectiveCamera) {
    this.v.set(goal.x, 0.2, goal.z).project(camera);
    const inside = this.v.z < 1 && Math.abs(this.v.x) < 0.92 && Math.abs(this.v.y) < 0.88;
    this.$.arrow.hidden = inside;
    if (inside) return;
    // dirección en el plano del agua, girada a la cámara: vale también para lo que queda detrás
    const e = camera.matrixWorld.elements, dx = goal.x - pose.x, dz = goal.z - pose.z;
    const right = dx * e[0] + dz * e[2], l = Math.hypot(e[8], e[10]), ahead = -(dx * e[8] + dz * e[10]) / l;
    const a = Math.atan2(-ahead, right), r = Math.min(innerWidth, innerHeight) * 0.3;
    this.$.arrow.style.transform = `translate(${innerWidth / 2 + Math.cos(a) * r}px,${innerHeight * 0.55 + Math.sin(a) * r}px) translate(-50%,-50%) rotate(${a}rad)`;
  }

  /** Avisos de arriba: de uno en uno en pantalla pequeña y de dos en dos en grande; el resto espera turno. */
  toast(text: string, cls = '', idle = false, share?: () => boolean) {
    if (idle) { if (!this.idle.some(([t]) => t === text)) this.idle.push([text, share]); return this.nextToast(); }
    if (this.queue.some(([t]) => t === text)) return;
    this.queue.push([text, cls]);
    // si se acumulan, lo bueno puede esperar sentado
    if (this.queue.length > 4) this.queue.splice(Math.max(0, this.queue.findIndex(([, c]) => c !== 'bad')), 1);
    this.nextToast();
  }
  private queue: [string, string, (() => boolean)?][] = [];
  /** «Partida guardada», pequeño y en una esquina. Si aún se ve el anterior, no se repite. */
  saved() {
    const el = this.$.saved;
    if (el.getAnimations().length) return;
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 1500);
  }
  /** Noticias sin prisa: salen cuando no hay menú ni tarea que tapar. */
  private idle: [string, (() => boolean)?][] = [];
  private nextToast() {
    const room = innerWidth <= 760 || innerHeight <= 520 ? 1 : 2;
    if (!this.queue.length && this.idle.length && !this.$.toast.children.length && this.$.modal.hidden && this.$.task.hidden && this.$.say.hidden) { const [text, share] = this.idle.shift()!; this.queue.push([text, 'good idle', share]); }
    // primero el sello, luego los detalles
    while (this.queue.length && !this.stamps.length && this.$.toast.children.length < room) {
      const [text, cls, share] = this.queue.shift()!, p = document.createElement('p');
      p.textContent = text;
      p.className = cls;
      this.$.toast.append(p);
      if (!isCalm()) p.animate([{ opacity: 0, translate: '0 -12px' }, { opacity: 1, translate: '0' }], { duration: 180, easing: 'ease-out' });
      if (share) {
        // se ofrece una vez y se va sola: no para el juego
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = 'Compartir';
        b.onclick = () => { if (share()) p.remove(); };
        p.append(b);
        this.offers.set(p, [text, share, performance.now()]);
      }
      setTimeout(() => { p.remove(); this.nextToast(); }, share ? 7000 : this.queue.length ? 1700 : 2600);
    }
  }
  /** En las páginas de leer y compartir, los avisos de la partida esperan fuera. */
  private quiet(on: boolean) {
    if (on === !!this.parked) return;
    if (on) { this.parked = this.queue; this.queue = []; this.$.toast.replaceChildren(); }
    else { this.queue.unshift(...this.parked!); this.parked = null; this.nextToast(); }
  }
  private parked: [string, string, (() => boolean)?][] | null = null;
  private offers = new WeakMap<Element, [string, () => boolean, number]>();
  /** Partida nueva: nada de la anterior. */
  clear() { this.queue = []; this.parked = null; this.idle = []; this.stamps = this.stamps.slice(0, 1); this.$.toast.replaceChildren(); this.$.stamp.getAnimations().forEach((a) => a.finish()); }

  handle(e: SimEvent, sim: Sim) {
    const mine = (zone: number) => sim.rafts.some((r) => RAFTS[r.spot].zone === zone);
    switch (e.type) {
      case 'tideWarning': return this.toast(`Suben las microalgas: ${percent(e.chance)} de marea roja`, 'bad');
      case 'tideStart': return this.toast('Entra el agua roja por la boca', 'bad');
      case 'falseAlarm': return this.toast('Falsa alarma: las microalgas se van', 'good');
      case 'closed': return mine(e.zone) ? this.toast(`Cerrado ${ZONES[e.zone].name}`, 'bad') : undefined;
      case 'reopened': return mine(e.zone) ? this.toast(`Reabre ${ZONES[e.zone].name}`, 'good') : undefined;
      case 'sampled': return this.toast(e.bad ? `Muestra mala (${percent(e.chance)}). ${e.zones.length ? `Llegaría a ${e.zones.map((z) => ZONES[z].name).join(', ')}` : 'Pero no llega a tus bateas'}` : `Muestra buena: marea roja al ${percent(e.chance)}`, e.bad && e.zones.length ? 'bad' : 'good');
      case 'rejected': return this.stamp('Rechazada', `Análisis malo: ${tons(e.kg)} a la basura`, 'bad');
      case 'analysisOk': return this.toast('Análisis limpio', 'good');
      case 'dumped': return this.toast(`${tons(e.kg)} por la borda`);
      case 'stormWarning': return this.toast('Viene temporal: refuerza las cuerdas', 'bad');
      case 'stormOver': return this.toast(e.lost ? `El temporal soltó ${e.lost} cuerdas${e.saved ? ` y salvaste ${e.saved}` : ''}` : 'Ni una cuerda perdida', e.lost ? 'bad' : 'good');
      case 'offer': return this.toast('La conservera ofrece contrato en puerto');
      case 'signed': return this.toast('Firmado. Ahora hay que cumplir', 'good');
      case 'contractDone': return this.stamp(`+${eur(e.bonus)}`, 'Contrato cumplido: ahí va la prima', 'good');
      case 'contractLate': return this.toast('Contrato fuera de plazo: adiós prima', 'bad');
      case 'delivered': return this.stamp(`+${eur(e.money)}`, `Entregadas ${tons(e.kg)} al contrato`, 'good');
      case 'thinned': return this.toast('Lo que queda en la batea engordará más', 'good');
      case 'crew': return this.stamp('Marinero a bordo', `Se esmera al ${TASK[e.task].toLowerCase()}`, 'good');
      case 'beat': case 'cut': return this.verdict(good(e.quality), e.quality > 0.4);
      case 'rope': return e.perfect ? this.verdict(e.run > 1 ? `¡Clavado! ${e.run} seguidas` : `¡Clavado! ${tons(e.kg)}`, true) : this.verdict(`Se te van ${plain(Math.round(e.lost / 10) * 10)} kg al fondo`, false);
      case 'holdFull': return this.toast('Bodega llena. Tira para puerto');
      case 'taskDone': return e.task === 'harvest' || e.task === 'sample' || e.job ? undefined : this.toast(`${{ sow: 'Sembrada', split: 'Desdoblada', reinforce: 'Reforzada', collect: 'Cría a bordo' }[e.task]}, al ${Math.round(e.score * 100)} %${e.task === 'sow' ? `. A desdoblar en ${CONFIG.cycle.splitFrom} meses` : ''}`, e.score > 0.5 ? 'good' : 'bad');
      case 'paid': return this.stamp(`+${eur(e.money)}`, 'Jornal cobrado', 'good');
      case 'sold': return this.stamp(`+${eur(e.money)}`, `Vendidas ${tons(e.kg)}`, 'good');
      case 'bought': return this.stamp(...BOUGHT[e.upgrade], 'good');
      case 'bump': return this.toast('¡Ojo a las piedras!', 'bad');
    }
  }

  // --- Obdulia

  /** `passing`: lo dice sin parar el juego, así que no puede tapar los mandos. */
  say(text: string, next: string, passing = false) {
    this.$.say.hidden = false;
    this.$.say.classList.toggle('passing', passing);
    this.$.line.textContent = isTouch() ? forTouch(text) : text;
    this.$.next.textContent = isTouch() ? forTouch(next) : next;
  }
  hush() {
    this.$.say.hidden = true;
    this.nextToast();
  }

  // --- menús: flechas y Espacio, números, o ratón

  openMenu(menu: Menu, onPick: (closes: boolean) => void, keep = false) {
    this.menu = menu;
    this.$.toast.querySelectorAll('.idle').forEach((p) => {
      p.remove();
      // un menú la ha tapado antes de poder leerla: vuelve luego
      const o = this.offers.get(p);
      if (o && performance.now() - o[2] < 2500) this.idle.unshift([o[0], o[1]]);
    });
    this.onPick = onPick;
    this.quiet(/reading/.test(menu.cls ?? ''));
    if (!keep) this.selected = menu.start ?? Math.max(0, menu.options.findIndex((o) => o.run));
    this.selected = Math.min(this.selected, menu.options.length - 1);
    if (!menu.options[this.selected].run) this.move(1);
    const m = this.$.modal;
    m.hidden = false;
    m.className = menu.cls ?? '';
    m.replaceChildren();
    const box = document.createElement('div');
    const h = document.createElement('h1'), p = document.createElement('p'), list = document.createElement('div');
    h.textContent = menu.title;
    p.textContent = menu.text;
    p.hidden = !menu.text;
    list.className = 'opts';
    menu.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.disabled = !o.run;
      if (o.main) b.className = 'main';
      b.innerHTML = '<kbd></kbd><span><b></b><small></small></span>';
      b.querySelector('kbd')!.textContent = String(i + 1);
      b.querySelector('b')!.textContent = o.label;
      if (o.detail) b.querySelector('small')!.textContent = o.detail;
      else b.querySelector('small')!.remove();
      b.onclick = () => this.pick(i);
      list.append(b);
    });
    box.append(h, p);
    if (menu.alert) {
      const a = document.createElement('p');
      a.className = 'alert';
      a.textContent = menu.alert;
      box.append(a);
    }
    if (menu.extra) box.append(menu.extra);
    box.append(list);
    if (menu.foot) {
      const f = document.createElement('small');
      f.className = 'foot';
      f.textContent = menu.foot;
      box.append(f);
    }
    m.append(box);
    m.scrollTop = 0;
    this.mark();
  }
  closeMenu() {
    this.menu = null;
    this.quiet(false);
    this.$.modal.hidden = true;
  }

  menuKey(code: string) {
    if (!this.menu) return;
    if (code === 'ArrowDown' || code === 'KeyS') this.move(1);
    else if (code === 'ArrowUp' || code === 'KeyW') this.move(-1);
    else if (code === 'Space' || code === 'Enter') return this.pick(this.selected);
    else if (code === 'Escape') return this.pick(this.menu.esc ?? this.menu.options.length - 1);
    else if (/^(Digit|Numpad)[1-9]$/.test(code)) return this.pick(Number(code.slice(-1)) - 1);
    this.mark();
  }
  private move(d: number) {
    const o = this.menu!.options;
    do this.selected = (this.selected + d + o.length) % o.length; while (!o[this.selected].run);
  }
  private mark() {
    this.$.modal.querySelectorAll('.opts button').forEach((b, i) => b.classList.toggle('sel', i === this.selected));
  }
  private pick(i: number) {
    const o = this.menu?.options[i];
    if (!o?.run) return;
    this.selected = i;
    o.run();
    this.onPick(!!o.closes);
  }

  // --- final

  endMenu(sim: Sim, look: Look, debugUsed: boolean, rival: string, flags: string[], go: { again: () => void; dare: () => void; share: () => void }): Menu {
    this.clear();
    const result = sim.finalResult, old = read(RECORD_KEY, 0), record = !debugUsed && result > old;
    if (record) write(RECORD_KEY, Math.round(result));
    return {
      title: rankFor(result), text: '', cls: 'endpage', esc: -1, extra: summary({ sim, look, result, old, record, rival, flags, debugUsed }),
      options: [
        { label: 'Otra campaña', detail: '', run: go.again },
        { label: 'Retar', detail: debugUsed ? 'Con el tiempo acelerado no hay reto' : 'Que alguien juegue esta misma', run: debugUsed ? undefined : go.dare },
        { label: 'Compartir', detail: 'La tarjeta con tu barco', run: go.share, main: !!feat({ result, old, record, flags }) },
      ],
    };
  }
}
