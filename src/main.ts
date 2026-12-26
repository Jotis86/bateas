import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import './ui/style.css';
import { CONFIG } from './config';
import { Controls } from './input';
import { cleanLook, loadLook, saveLook, surprise, type Look } from './look';
import { isUnder } from './render/underwater';
import { Quality } from './render/quality';
import { View, type Pose } from './render/scene';
import { objective } from './sim/guide';
import { Sim, type SimEvent } from './sim/sim';
import { dropGame, loadGame, read, saveGame, write, type Loaded } from './store';
import { Sound } from './sound';
import { boatForm } from './ui/boatform';
import { eur } from './ui/format';
import { Hud } from './ui/hud';
import { holdMenu, jobMenu, portMenu, raftMenu, zoneName, type Menu, type Page } from './ui/menus';
import { CARDS, cardsWon, credits, discover, notebook } from './ui/notebook';
import { INTRO, SAY, type Line } from './ui/texts';

const params = new URLSearchParams(location.search);
/** Tecla T: sólo en desarrollo o con ?debug en la dirección. */
const debug = import.meta.env.DEV || params.has('debug');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const STEP = CONFIG.time.step, CAPTION = 6, SEEN_KEY = 'bateas.obdulia';

/** Lo que Obdulia ya ha explicado: se recuerda entre partidas. */
const told = new Set<string>(read<string[]>(SEEN_KEY, []));
const saveTold = () => write(SEEN_KEY, [...told]);

const newSeed = () => Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
const pose = (): Pose => ({ x: sim.boat.x, z: sim.boat.z, heading: sim.boat.heading });

/** Portada: aún no se juega. */
let cover = true;
let stored: Loaded = loadGame();
let sim = stored.kind === 'ok' ? stored.saved.sim : new Sim(newSeed());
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
/** Página abierta por encima de lo que haya (confirmar, Caderno...). */
let over: (() => Menu) | null = null;
let page: Page = 'main';

const view = new View(document.getElementById('view') as HTMLCanvasElement);
/** Tu barco, y cómo va quedando mientras lo pintas. */
let look = loadLook(), draft: Look = look;
view.setLook(look);
const sound = new Sound();
const hud = new Hud(debug);
const keys = new Controls(onKey);
keys.joystick(hud.el('stickzone'), hud.el('stick'));
keys.button(hud.el('act'), () => !waiting());
// en las tareas vale tocar en cualquier parte
keys.button(document.getElementById('view')!, () => !waiting() && !!sim.task);
hud.el('bpause').onclick = () => onKey('KeyP');
hud.el('bhold').onclick = () => onKey('KeyB');
hud.el('leave').onclick = () => keys.leave();
const quality = new Quality(View.LEVELS);
document.getElementById('hud')!.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('#say')) return;
  if (intro !== null) skipIntro();
  else nextLine();
});
document.getElementById('view')!.addEventListener('click', () => { if (intro !== null) skipIntro(); });

// arrastrar en la portada gira el barco
document.getElementById('hud')!.addEventListener('pointermove', (e) => {
  if (cover && e.buttons && (e.target as HTMLElement).id === 'modal') view.spin -= e.movementX * 0.008;
});

const inMenu = () => cover || !!over || ended || paused || holdOpen || (!!sim.moored && !sim.task);
const waiting = () => intro !== null || lines.length > 0 || inMenu();

function onKey(code: string) {
  if (code === 'KeyM') {
    sound.set({ muted: !sound.mix.muted });
    return hud.toast(sound.mix.muted ? 'Sin sonido' : 'Con sonido');
  }
  if (intro !== null) {
    if (code === 'Space' || code === 'Enter' || code === 'Escape') skipIntro();
  } else if (lines.length) {
    if (code === 'Space' || code === 'Enter') nextLine();
  } else if (code === 'KeyP' && !ended && !cover && !over) togglePause();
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
  lines.push(SAY[line](zone, look.skipper));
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
  keys.release();
  sim.ignoreHeld();
  if (inMenu()) showMenu();
}

// --- menús

/** Al cambiar de página, la selección vuelve arriba. */
let keep0 = true;
function showMenu(keep = false) {
  const at = sim.moored;
  let menu: Menu | null = null;
  if (over) menu = over();
  else if (cover) menu = coverMenu();
  else if (ended) menu = endMenu;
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
    autosave();
  }, keep);
}
/** Abre una página encima, o la cierra con null. */
function open(page: (() => Menu) | null) {
  over = page;
  keep0 = false;
}
const pauseMenu = (): Menu => ({
  title: 'Pausa',
  text: 'El mejillón también descansa.', extra: sound.control(),
  options: [
    { label: 'Seguir', detail: '', run: togglePause },
    { label: 'Caderno', detail: `${cardsWon()} de ${CARDS.length} fichas`, run: () => open(notebookMenu) },
    { label: 'Repetir las explicaciones', detail: 'Obdulia te lo vuelve a contar todo según vaya saliendo', run: () => { told.clear(); saveTold(); hud.toast('Obdulia coge aire'); } },
    { label: 'Guardar y salir a la portada', detail: 'Seguirás justo donde lo dejas', run: toCover },
  ],
  esc: 0,
});

// --- portada y guardado

function coverMenu(): Menu {
  const s = stored, ok = s.kind === 'ok' ? s.saved.sim : null, options = [];
  if (ok) options.push({ label: 'Continuar', detail: `«${look.boat}» · Mes ${ok.month + 1} de ${CONFIG.time.months} · ${eur(ok.money - ok.debt)}`, run: resumeSaved });
  options.push({ label: 'Nueva campaña', detail: ok ? 'Borra la que tienes a medias' : '18 meses, unos 15 minutos', run: () => (ok ? open(eraseMenu) : toBoat()) });
  options.push({ label: 'Caderno', detail: `${cardsWon()} de ${CARDS.length} fichas`, run: () => open(notebookMenu) });
  options.push({ label: 'Créditos', detail: 'De dónde sale cada cosa', run: () => open(creditsMenu) });
  return {
    title: 'Bateas', cls: 'coverpage', esc: -1, extra: sound.control(),
    text: 'Tres bateas, un barco y dieciocho meses en la ría de Vigo.',
    alert: s.kind === 'broken' ? 'La campaña guardada está dañada y no se puede abrir. Toca empezar otra.' : s.kind === 'old' ? 'La campaña guardada es de otra versión del juego y ya no se puede seguir. Toca empezar otra.' : undefined,
    options,
    foot: 'La campaña se guarda sola, pero sólo en este navegador. Mareas, precios y cierres son inventados: no sirve para saber si una zona está abierta. Costa: © colaboradores de OpenStreetMap.',
  };
}
const back = { label: 'Volver', detail: '', run: () => open(null) };
const notebookMenu = (): Menu => ({
  title: 'Caderno', cls: 'reading',
  text: 'Lo que vas aprendiendo, con lo real a un lado y lo que nos inventamos al otro. Se queda de una campaña a otra.',
  extra: notebook(), options: [back],
});
const creditsMenu = (): Menu => ({ title: 'Créditos', cls: 'reading', text: '', extra: credits(), options: [back] });
const eraseMenu = (): Menu => ({
  title: '¿Borrar la campaña?',
  text: 'Tienes una a medias. Si empiezas otra, esa se va al fondo y no vuelve.',
  options: [
    { label: 'No, la conservo', detail: '', run: () => open(null) },
    { label: 'Sí, empezar otra', detail: '', run: toBoat },
  ],
  esc: 0,
});

function toBoat() {
  draft = { ...look };
  open(boatMenu);
}
const boatMenu = (): Menu => ({
  title: 'Tu barco', cls: 'coverpage boatpage', text: '',
  extra: boatForm(draft, (l) => { draft = l; view.setLook(l); }),
  options: [
    { label: 'Zarpar', detail: '', run: () => { look = cleanLook(draft); saveLook(look); start(); } },
    { label: 'Sorpréndeme', detail: '', run: () => { draft = surprise(draft); view.setLook(draft); } },
    { label: 'Saltar esto', detail: '', run: () => { view.setLook(look); start(); } },
    { label: 'Volver', detail: '', run: () => { view.setLook(look); open(null); } },
  ],
});

function autosave() {
  if (cover || ended || intro !== null) return;
  if (!saveGame(sim, { debugUsed, lines, reto: null }) && !warnedSave) {
    warnedSave = true;
    hud.toast('Este navegador no deja guardar la campaña', 'bad');
  }
}
let warnedSave = false;

function toCover() {
  keep0 = false;
  paused = false;
  autosave();
  stored = ended ? { kind: 'none' } : loadGame();
  cover = true;
  hud.setCover(true);
  view.reset();
}
/** Prepara la mesa para una partida, nueva o guardada. */
function play(next: Sim) {
  sim = next;
  prev = pose();
  cover = paused = ended = debugUsed = holdOpen = false;
  over = null;
  page = 'main';
  later = [];
  lines = [];
  speedIndex = 0;
  hud.setCover(false);
  hud.hush();
  hud.closeMenu();
  view.reset();
}
function resumeSaved() {
  if (stored.kind !== 'ok') return;
  const { extra } = stored.saved;
  play(stored.saved.sim);
  debugUsed = extra.debugUsed;
  lines = extra.lines;
  showLine();
  if (!lines.length) resume();
}
function start() {
  play(new Sim(newSeed()));
  begin();
}
let endMenu: Menu;

function togglePause() {
  paused = !paused;
  if (paused) showMenu();
  else {
    hud.closeMenu();
    resume();
  }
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
const startLine = () => {
  tell('start', zoneName(sim.rafts[0].spot));
  autosave();
};

// --- sucesos de la simulación

function drain() {
  for (const e of sim.drainEvents()) {
    hud.handle(e, sim);
    explain(e);
    noise(e);
    const card = discover(e);
    if (card) hud.toast(`Ficha nueva en el Caderno: ${card.title}`, 'good');
    if (e.type === 'over') {
      ended = true;
      lines = [];
      dropGame();
      endMenu = hud.endMenu(sim, look, debugUsed, toCover);
      hud.hush();
      showMenu();
    }
  }
}
/** A cada suceso, su ruido. */
function noise(e: SimEvent) {
  switch (e.type) {
    case 'sold': case 'delivered': case 'paid': return sound.play('bell');
    case 'tideWarning': case 'tideStart': return sound.play('tide');
    case 'stormWarning': case 'storm': return sound.play('storm');
    case 'beat': case 'cut': return sound.play(e.quality > 0.4 ? 'hit' : 'miss');
    case 'rope': return sound.play(e.perfect ? 'hit' : 'splash');
    case 'bought': case 'contractDone': return sound.play('done');
    case 'rejected': case 'contractLate': return sound.play('miss');
    case 'bump': return sound.play('bump');
    case 'over': return sound.play('end');
  }
}
function explain(e: SimEvent) {
  if (e.type === 'moored' || e.type === 'month') queueMicrotask(autosave);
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
  if (!document.hidden) return;
  autosave();
  if (!waiting()) togglePause();
});
addEventListener('pagehide', autosave);

// --- bucle

let last = performance.now(), pending = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(0.1, real);
  last = now;
  if (!document.hidden && quality.feed(real)) view.setQuality(quality.level);
  document.body.classList.toggle('busy', waiting());
  document.body.classList.toggle('working', !!sim.task);
  const task = sim.task;
  sound.update({ playing: !waiting(), speed: sim.speed, storm: cover ? 0 : sim.stormy ? 1 : sim.stormComing ? 0.35 : 0, under: intro !== null ? intro > 6 : !cover && isUnder(task), lift: !waiting() && task?.kind === 'harvest' && task.lift ? task.lift.t : null }, dt);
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
  if (cover) return view.renderShow(sim, dt, calm.matches);
  if (!waiting()) {
    pending += dt * CONFIG.debug.speeds[speedIndex];
    const input = pending >= STEP ? keys.read() : null;
    while (input && pending >= STEP) {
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
hud.setCover(true);
showMenu();
requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { __sim: () => sim, __view: view, __sound: sound });
