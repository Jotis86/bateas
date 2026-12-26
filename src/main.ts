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
import { decodeReto, encodeReto, retoInHash, sameRules, who, type Reto } from './reto';
import { Sim, type SimEvent } from './sim/sim';
import { dropGame, loadGame, read, saveGame, write, type Loaded } from './store';
import { calm, settingsPanel } from './settings';
import { Sound } from './sound';
import { boatForm } from './ui/boatform';
import { eur } from './ui/format';
import { Hud } from './ui/hud';
import { holdMenu, jobMenu, portMenu, raftMenu, zoneName, type Menu, type Option, type Page } from './ui/menus';
import { CARDS, cardsWon, credits, discover, notebook } from './ui/notebook';
import { dare, sharePanel } from './ui/share';
import { earn, hasFlag } from './logros';
import { flagDef } from './flags';
import { Lookout } from './sim/edge';
import { makeYear, remark, type Topic, type Year } from './render/year';
import { BEAST, CALENDAR, FOGGY, INTRO, SAY, type Line } from './ui/texts';

const params = new URLSearchParams(location.search);
/** Tecla T: sólo en desarrollo o con ?debug en la dirección. */
const debug = import.meta.env.DEV || params.has('debug');
const STEP = CONFIG.time.step, CAPTION = 5.5, SEEN_KEY = 'bateas.obdulia';

/** Lo que Obdulia ya ha explicado: se recuerda entre partidas. */
const told = new Set<string>(read<string[]>(SEEN_KEY, []));
const saveTold = () => write(SEEN_KEY, [...told]);

const newSeed = () => Number(params.get('seed')) >>> 0 || Math.floor(Math.random() * 2 ** 31);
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
/** Campaña que se juega contra alguien, y reto recién llegado por enlace. */
let rival: Reto | null = null;
let incoming: Reto | 'bad' | null = null;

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
  else if (lines.length) nextLine();
  else aside(null);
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

/** Frase de paso: se lee navegando y se va sola. */
let asideLeft = 0;
function aside(text: string | null, seconds = 6.5) {
  asideLeft = text ? seconds : 0;
  if (text) hud.say(text, 'El reloj sigue corriendo', true);
  else if (!lines.length) hud.hush();
}

// --- el fin del mapa

let lookout = new Lookout(), fogVisits = 0;
/** Segundos que dura lo que asoma, y cuándo se da por visto. */
const OMEN = 9, SEEN = 0.8;
let omen: number | null = null, met = false;
/** Último gas dado, para saber si alguien insiste. */
let throttle = 0;
function watchEdge(dt: number) {
  if (asideLeft > 0 && (asideLeft -= dt) <= 0) aside(null);
  if (sim.over) return;
  const e = lookout.watch(sim.boat.x, sim.boat.z, throttle, dt);
  if (e === 'fog') aside(FOGGY[Math.min(fogVisits++, FOGGY.length - 1)]);
  // el guiño, sólo hasta que se gana su bandera
  if (e === 'deep' && omen === null && !met && !hasFlag('findomundo')) { omen = 0; met = true; aside(null); sound.play('beast'); }
  if (omen === null) return;
  const before = omen;
  omen += dt / OMEN;
  if (before < SEEN && omen >= SEEN) { aside(BEAST); if (!debugUsed) win(earn({ type: 'worldEnd' }, sim)); }
  if (omen >= 1) omen = null;
}
// --- el calendario

let year: Year = makeYear(0);
let remarked = new Set<Topic>(), lull = 0;
/** Obdulia comenta la época cuando no hay nada más importante que decir. */
function watchCalendar(dt: number) {
  lull = sim.task || sim.moored || sim.storm || sim.tide || asideLeft > 0 || omen !== null ? 0 : lull + dt;
  if (lull < 1.5) return;
  const r = remark(year, sim.time);
  if (!r || remarked.has(r)) return;
  remarked.add(r);
  aside(CALENDAR[r]);
}
function win(ids: string[]) {
  for (const id of ids) {
    wonNow.push(id);
    hud.toast(`Bandera ganada: ${flagDef(id).name}`, 'good', true, () => offerFlag(id));
    sound.play('flag');
  }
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
  else if (at && !sim.task) menu = at.kind === 'port' ? portMenu(sim, at.index, page, (p) => { page = p; keep0 = false; }, () => open(() => shareMenu())) : at.kind === 'raft' ? raftMenu(sim, sim.rafts[at.index]) : jobMenu(sim, at.id);
  if (!menu) return hud.closeMenu();
  keep0 = true;
  hud.openMenu(menu, (closes) => {
    if (closes) hud.closeMenu();
    else if (!lines.length) showMenu(keep0);
    sim.ignoreHeld();
    drain();
    // mirando la pausa u otra página no cambia nada que guardar
    if (!paused && !over) autosave();
  }, keep);
}
/** Abre una página encima, o la cierra con null. */
function open(page: (() => Menu) | null) {
  over = page;
  keep0 = false;
}
const pauseMenu = (): Menu => ({
  title: 'Pausa',
  text: rival ? `Reto: ${who(rival.look)} ${rival.month < CONFIG.time.months ? 'iba por' : 'acabó con'} ${eur(rival.result)}.` : 'El mejillón también descansa.',
  options: [
    { label: 'Seguir', detail: '', run: togglePause },
    { label: 'Guardar y salir', detail: 'A la portada. Seguirás justo donde lo dejas', run: toCover },
    { label: 'Compartir', detail: 'Tu barco y cómo vas, con un reto', run: () => open(() => shareMenu()) },
    { label: 'Caderno', detail: `${cardsWon()} de ${CARDS.length} fichas`, run: () => open(notebookMenu) },
    { label: 'Opciones', detail: 'Texto, sonido y movimiento', run: () => open(optionsMenu) },
    { label: 'Repetir las explicaciones', detail: 'Obdulia te lo vuelve a contar todo según vaya saliendo', run: () => { told.clear(); saveTold(); hud.toast('Obdulia coge aire'); } },
  ],
  esc: 0,
});

// --- portada y guardado

function coverMenu(): Menu {
  const s = stored, ok = s.kind === 'ok' ? s.saved.sim : null, options: Option[] = [];
  if (ok) options.push({ label: 'Continuar', detail: `«${look.boat}» • Mes ${ok.month + 1} de ${CONFIG.time.months} • ${eur(ok.money - ok.debt)}`, run: resumeSaved, main: true });
  options.push({ label: 'Nueva campaña', detail: ok ? 'Borra la que tienes a medias' : '18 meses, unos 15 minutos', run: () => (ok ? open(eraseMenu) : toBoat()) });
  if (incoming) return retoMenu(!!ok);
  options.push({ label: 'Caderno', detail: `${cardsWon()} de ${CARDS.length} fichas`, run: () => open(notebookMenu) });
  options.push({ label: 'Opciones', detail: 'Texto, sonido y movimiento', run: () => open(optionsMenu) });
  options.push({ label: 'Créditos', detail: 'De dónde sale cada cosa', run: () => open(creditsMenu) });
  return {
    title: 'Bateas', cls: 'coverpage', esc: -1,
    text: 'Tres bateas, un barco y dieciocho meses en la ría de Vigo.',
    alert: s.kind === 'broken' ? 'La campaña guardada está dañada y no se puede abrir. Toca empezar otra.' : s.kind === 'old' ? 'La campaña guardada es de otra versión del juego y ya no se puede seguir. Toca empezar otra.' : undefined,
    options,
    foot: 'La campaña se guarda sola, pero sólo en este navegador. Mareas, precios y cierres son inventados: no sirve para saber si una zona está abierta. Costa: © colaboradores de OpenStreetMap.',
  };
}
/** Lo que enseña la portada si has llegado con un reto. */
function retoMenu(busy: boolean): Menu {
  const r = incoming!, home = { label: 'Ir a la portada', detail: '', run: () => { incoming = null; keep0 = false; } };
  if (r === 'bad') return { title: 'Reto roto', cls: 'coverpage', text: 'El enlace está cortado o alguien lo ha tocado. Pide que te lo manden otra vez.', options: [home], esc: 0 };
  const done = r.month >= CONFIG.time.months, n = who(r.look);
  return {
    title: 'Te retan', cls: 'coverpage reto', esc: -1,
    text: done ? `${n}, a bordo del «${r.look.boat}», acabó con ${eur(r.result)}. Te toca la misma campaña: mismos precios, mareas, temporales y encargos.` : `${n}, a bordo del «${r.look.boat}», iba por ${eur(r.result)} en el mes ${r.month + 1}. Te toca la misma campaña: mismos precios, mareas, temporales y encargos.`,
    alert: sameRules(r) ? undefined : 'Este reto es de otra versión del juego. Puedes jugar la campaña, pero no será igual y la comparación no vale.',
    options: [
      { label: 'Aceptar el reto', detail: busy ? 'Borra la campaña que tienes a medias' : '', run: () => { rivalNext = r; if (busy) open(eraseMenu); else toBoat(); } },
      { label: 'Ahora no', detail: busy ? 'Conservas tu campaña' : '', run: home.run },
    ],
  };
}
let rivalNext: Reto | null = null;
/** Mira si la dirección trae un reto, y la limpia para que recargar no lo repita. */
function readHash() {
  const code = retoInHash(location.hash);
  if (code === null) return;
  history.replaceState(null, '', location.pathname + location.search);
  incoming = decodeReto(code) ?? 'bad';
  if (!cover) { if (ended) { cover = true; hud.setCover(true); stored = { kind: 'none' }; } else toCover(); }
  over = null;
  lines = [];
  hud.hush();
  showMenu();
}
addEventListener('hashchange', readHash);
/** Cómo quedas frente a quien te retó. */
function versus(result: number): string {
  if (!rival) return '';
  const n = who(rival.look), d = Math.round(result) - rival.result;
  if (!sameRules(rival)) return `${n} hizo ${eur(rival.result)}, pero con otra versión del juego: no se puede comparar.`;
  if (rival.month < CONFIG.time.months) return `${n} iba por ${eur(rival.result)} en el mes ${rival.month + 1} cuando te retó. Pregunta cómo acabó.`;
  return d > 0 ? `Reto ganado: le sacas ${eur(d)} a ${n}. Que se note lo justo.` : d < 0 ? `Reto perdido: ${n} te saca ${eur(-d)}. El mar es muy suyo.` : `Empate exacto con ${n}. Eso no pasa ni en las novelas.`;
}
/** A mitad o al final. Con el tiempo acelerado no hay reto: no sería justo. */
const shareMenu = (flag?: string): Menu => ({
  title: 'Compartir', cls: 'reading', text: debugUsed ? 'Con el tiempo acelerado se comparte la tarjeta, pero no el reto.' : '',
  extra: sharePanel(sim, look, (l, w, h, s) => view.photo(sim, l, w, h, s === 'tall'), !debugUsed, (t, c) => hud.toast(t, c), flag),
  options: [back],
});
/** Desde el aviso de una bandera, en plena faena: el juego espera mientras tanto. */
function offerFlag(id: string): boolean {
  if (waiting()) return false;
  keys.release();
  open(() => shareMenu(id));
  showMenu();
  return true;
}

const back = { label: 'Volver', detail: '', run: () => open(null) };
const notebookMenu = (): Menu => ({
  title: 'Caderno', cls: 'reading',
  text: 'Lo que vas aprendiendo, con lo real a un lado y lo que nos inventamos al otro. Se queda de una campaña a otra.',
  extra: notebook(), options: [back],
});
const optionsMenu = (): Menu => ({ title: 'Opciones', cls: cover ? 'coverpage' : '', text: '', extra: settingsPanel(sound.control()), options: [back] });
const creditsMenu = (): Menu => ({ title: 'Créditos', cls: 'reading', text: '', extra: credits(), options: [back] });
const eraseMenu = (): Menu => ({
  title: '¿Borrar la campaña?',
  text: 'Tienes una a medias. Si empiezas otra, esa se va al fondo y no vuelve.',
  options: [
    { label: 'No, la conservo', detail: '', run: () => { rivalNext = null; open(null); } },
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
    { label: 'Sorpréndeme', detail: '', run: () => { draft = surprise(draft, hasFlag); view.setLook(draft); } },
    { label: 'Saltar esto', detail: '', run: () => { view.setLook(look); start(); } },
    { label: 'Volver', detail: '', run: () => { rivalNext = null; view.setLook(look); open(null); } },
  ],
});

function autosave() {
  if (cover || ended || intro !== null) return;
  if (saveGame(sim, { debugUsed, lines, reto: rival ? encodeReto(rival) : null, flags: wonNow })) return hud.saved();
  if (!warnedSave) {
    warnedSave = true;
    hud.toast('Este navegador no deja guardar la campaña', 'bad');
  }
}
let warnedSave = false;
/** Banderas ganadas en esta campaña. */
let wonNow: string[] = [];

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
function play(next: Sim, against: Reto | null = null) {
  sim = next;
  rival = against;
  incoming = rivalNext = null;
  prev = pose();
  cover = paused = ended = debugUsed = holdOpen = false;
  over = null;
  page = 'main';
  later = [];
  lines = [];
  wonNow = [];
  speedIndex = fogVisits = asideLeft = 0;
  lookout = new Lookout();
  year = makeYear(sim.seed);
  remarked = new Set();
  omen = null;
  hud.setCover(false);
  hud.clear();
  hud.hush();
  hud.closeMenu();
  view.reset();
}
function resumeSaved() {
  if (stored.kind !== 'ok') return;
  const { extra } = stored.saved;
  play(stored.saved.sim, extra.reto ? decodeReto(extra.reto) : null);
  debugUsed = extra.debugUsed;
  lines = extra.lines;
  wonNow = extra.flags;
  showLine();
  if (!lines.length) resume();
}
function start() {
  const r = rivalNext;
  play(new Sim(r ? r.seed : newSeed()), r);
  begin();
}
let endMenu: Menu;

function togglePause() {
  paused = !paused;
  if (paused) { autosave(); showMenu(); }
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
    if (!debugUsed) win(earn(e, sim));
    if (card) hud.toast(`Ficha nueva en el Caderno: ${card.title}`, 'good', true);
    if (e.type === 'over') {
      ended = true;
      lines = [];
      dropGame();
      endMenu = hud.endMenu(sim, look, debugUsed, versus(sim.finalResult), wonNow, { share: () => open(() => shareMenu()), dare: () => void dare(sim, look, (t, c) => hud.toast(t, c)), again: () => { toCover(); toBoat(); } });
      hud.hush();
      showMenu();
    }
  }
}
/** A cada suceso, su ruido. */
function noise(e: SimEvent) {
  switch (e.type) {
    case 'sold': case 'delivered': case 'paid': view.cheer(); return sound.play('bell');
    case 'tideWarning': case 'tideStart': return sound.play('tide');
    case 'stormWarning': case 'storm': return sound.play('storm');
    case 'beat': case 'cut': return sound.play(e.quality > 0.4 ? 'hit' : 'miss');
    case 'rope': return sound.play(e.perfect ? 'hit' : 'splash', e.run);
    case 'bought': case 'crew': view.cheer(); return sound.play('buy');
    case 'contractDone': return sound.play('done');
    case 'rejected': return sound.play('reject');
    case 'contractLate': return sound.play('miss');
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
    tell('saved');
    if (!lines.length) showMenu();
  }
  if (e.type === 'credit') tell('credit');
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
  sound.update({ around: cover || intro !== null ? null : view.around, playing: !waiting(), speed: sim.speed, storm: cover ? 0 : sim.stormy ? 1 : sim.stormComing ? 0.35 : 0, under: intro !== null ? intro > 6 : !cover && isUnder(task), lift: !waiting() && task?.kind === 'harvest' && task.lift ? task.lift.t : null }, dt);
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
    if (input) throttle = input.throttle;
    while (input && pending >= STEP) {
      prev = pose();
      sim.step(STEP, input);
      pending -= STEP;
      if (sim.clockStopped || sim.over) pending = 0;
    }
    drain();
    watchEdge(dt * CONFIG.debug.speeds[speedIndex]);
    watchCalendar(dt);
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
  view.omen = omen;
  const under = view.render(sim, shown, goal, dt, calm.matches);
  hud.update(sim, shown, goal, view.camera, dt, CONFIG.debug.speeds[speedIndex], debugUsed, under);
}
hud.setCover(true);
showMenu();
readHash();
requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { __omen: (v: number | null) => { omen = v; }, __sim: () => sim, __view: view, __sound: sound });
