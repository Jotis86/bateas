import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import './ui/style.css';
import { CONFIG } from './config';
import { Keyboard } from './input';
import { View, type Pose } from './render/scene';
import { objective } from './sim/guide';
import { Sim, type SimEvent } from './sim/sim';
import { Hud } from './ui/hud';
import { holdMenu, jobMenu, portMenu, raftMenu, zoneName, type Menu, type Page } from './ui/menus';
import { INTRO, SAY, type Line } from './ui/texts';

const params = new URLSearchParams(location.search);
/** Tecla T: sólo en desarrollo o con ?debug en la dirección. */
const debug = import.meta.env.DEV || params.has('debug');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const STEP = CONFIG.time.step, CAPTION = 6, SEEN_KEY = 'bateas.obdulia';

/** Lo que Obdulia ya ha explicado: se recuerda entre partidas. */
const told = new Set<string>((() => {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]; } catch { return []; }
})());
const saveTold = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...told])); } catch { /* modo privado */ } };

const newSeed = () => Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
const pose = (): Pose => ({ x: sim.boat.x, z: sim.boat.z, heading: sim.boat.heading });

let sim = new Sim(newSeed());
let prev = pose();
let paused = false;
let speedIndex = 0;
let debugUsed = false;
let ended = false;
/** Segundos de arranque submarino; null si ya pasó. */
let intro: number | null = null;
/** Frases pendientes. Mientras haya una, el juego espera. */
let lines: string[] = [];
/** Lo que Obdulia dirá en cuanto sueltes la tarea: no te corta a media cuerda. */
let later: [Line, string][] = [];
let holdOpen = false;
let page: Page = 'main';

const view = new View(document.getElementById('view') as HTMLCanvasElement);
const hud = new Hud(debug);
const keys = new Keyboard(onKey);
document.getElementById('hud')!.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#say')) nextLine();
});
document.getElementById('view')!.addEventListener('click', () => { if (intro !== null) skipIntro(); });

const inMenu = () => ended || paused || holdOpen || (!!sim.moored && !sim.task);
const waiting = () => intro !== null || lines.length > 0 || inMenu();

function onKey(code: string) {
  if (intro !== null) {
    if (code === 'Space' || code === 'Enter' || code === 'Escape') skipIntro();
  } else if (lines.length) {
    if (code === 'Space' || code === 'Enter') nextLine();
  } else if (code === 'KeyP' && !ended) togglePause();
  else if (inMenu()) hud.menuKey(code === 'KeyB' && holdOpen ? 'Escape' : code);
  else if (code === 'KeyB' && !sim.task) { holdOpen = true; showMenu(); }
  else if (code === 'KeyT' && debug) {
    speedIndex = (speedIndex + 1) % CONFIG.debug.speeds.length;
    debugUsed = true;
  }
}

// --- Obdulia

function tell(line: Line, zone = '') {
  if (told.has(line)) return;
  if (sim.task) {
    if (!later.some(([l]) => l === line)) later.push([line, zone]);
    return;
  }
  told.add(line);
  saveTold();
  lines.push(SAY[line](zone));
  showLine();
}
function showLine() {
  if (lines.length) hud.say(lines[0], 'Espacio para seguir');
  else hud.hush();
}
function nextLine() {
  lines.shift();
  showLine();
  if (!lines.length) resume();
}
/** Al volver al juego: abre el menú que toque y olvida la tecla que aún esté pulsada. */
function resume() {
  sim.ignoreHeld();
  if (inMenu()) showMenu();
}

// --- menús

/** Al cambiar de página, la selección vuelve arriba. */
let keep0 = true;
function showMenu(keep = false) {
  const at = sim.moored;
  let menu: Menu | null = null;
  if (ended) menu = hud.endMenu(sim, debugUsed, restart);
  else if (paused) menu = pauseMenu();
  else if (holdOpen) menu = holdMenu(sim, () => { holdOpen = false; });
  else if (at && !sim.task) menu = at.kind === 'port' ? portMenu(sim, at.index, page, (p) => { page = p; keep0 = false; }) : at.kind === 'raft' ? raftMenu(sim, sim.rafts[at.index]) : jobMenu(sim, at.id);
  if (!menu) return hud.closeMenu();
  keep0 = true;
  hud.openMenu(menu, (closes) => {
    if (closes) hud.closeMenu();
    else if (!lines.length) showMenu(keep0);
    sim.ignoreHeld();
    drain();
  }, keep);
}
const pauseMenu = (): Menu => ({
  title: 'Pausa',
  text: 'El mejillón también descansa.',
  options: [
    { label: 'Seguir', detail: '', closes: true, run: togglePause },
    { label: 'Empezar otra campaña', detail: 'Pierdes la actual', closes: true, run: restart },
    { label: 'Repetir las explicaciones', detail: 'Campaña nueva, con el arranque y Obdulia desde el principio', closes: true, run: () => { told.clear(); saveTold(); restart(); } },
  ],
});
function togglePause() {
  paused = !paused;
  if (paused) showMenu();
  else {
    hud.closeMenu();
    resume();
  }
}

function restart() {
  sim = new Sim(newSeed());
  prev = pose();
  paused = ended = debugUsed = holdOpen = false;
  page = 'main';
  later = [];
  speedIndex = 0;
  lines = [];
  hud.hush();
  hud.closeMenu();
  view.reset();
  begin();
}

function begin() {
  if (told.has('intro')) return startLine();
  intro = 0;
  hud.setPlaying(false);
}
function skipIntro() {
  intro = null;
  told.add('intro');
  hud.setPlaying(true);
  hud.hush();
  startLine();
}
const startLine = () => tell('start', zoneName(sim.rafts[0].spot));

// --- sucesos de la simulación

function drain() {
  for (const e of sim.drainEvents()) {
    hud.handle(e, sim);
    explain(e);
    if (e.type === 'over') {
      ended = true;
      lines = [];
      hud.hush();
      showMenu();
    }
  }
}
function explain(e: SimEvent) {
  if (e.type === 'moored') {
    page = 'main';
    if (e.spot.kind === 'port') tell('port');
    else if (e.spot.kind === 'job') tell('job');
    else {
      const k = sim.tasksFor(sim.rafts[e.spot.index]);
      const first = (['split', 'harvest', 'sow', 'collect'] as const).find((q) => k.includes(q));
      if (first) tell(first);
    }
    if (!lines.length) showMenu();
  }
  if (e.type === 'holdFull') tell('holdFull');
  if (e.type === 'credit') tell('credit');
  if (e.type === 'taskDone' && e.task === 'sow' && !e.job) tell('sown');
  if (e.type === 'jobOpen') tell('jobs');
  if (e.type === 'offer') tell('contract');
  if (e.type === 'stormWarning') tell('storm');
  if (e.type === 'tideWarning') tell('tide');
  if (e.type === 'rejected') tell('rejected');
  if (e.type === 'month') for (const k of ['upgrades', 'crew', 'sample', 'glut'] as const) if (e.month === CONFIG.unlock[k]) tell(k);
  if (e.type === 'splitLate' || e.type === 'overripe') tell(e.type, zoneName(sim.rafts[e.raft].spot));
  if (e.type === 'bought' && e.upgrade === 'raft') tell('raft', zoneName(sim.rafts[sim.rafts.length - 1].spot));
  if (e.type === 'finalWarning') {
    // no interrumpe: con 30 s por delante, mandan las manos
    hud.toast(SAY.final(), 'bad');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !waiting()) togglePause();
});

// --- bucle

let last = performance.now(), pending = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (intro !== null) {
    intro += dt;
    const i = Math.floor(intro / CAPTION);
    if (i >= INTRO.length) skipIntro();
    else {
      view.renderUnder(intro / (CAPTION * INTRO.length), calm.matches);
      hud.say(INTRO[i], 'Espacio para saltar');
    }
    return;
  }
  if (!waiting()) {
    pending += dt * CONFIG.debug.speeds[speedIndex];
    const input = keys.read();
    while (pending >= STEP) {
      prev = pose();
      sim.step(STEP, input);
      pending -= STEP;
      if (sim.clockStopped || sim.over) pending = 0;
    }
    drain();
    if (!sim.task && !ended) {
      if (sim.rejectRisk() >= CONFIG.analysis.medium) tell('risk');
      for (const [k, zone] of later.splice(0)) tell(k, zone);
    }
  }
  // interpola entre los dos últimos pasos: sin tirones en pantallas de 120 Hz
  const a = pending / STEP, b = sim.boat, goal = objective(sim);
  const shown: Pose = {
    x: prev.x + (b.x - prev.x) * a,
    z: prev.z + (b.z - prev.z) * a,
    heading: prev.heading + (b.heading - prev.heading) * a,
  };
  const under = view.render(sim, shown, goal, dt, calm.matches);
  hud.update(sim, shown, goal, view.camera, dt, CONFIG.debug.speeds[speedIndex], debugUsed, under);
}
begin();
requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { __sim: () => sim, __view: view });
