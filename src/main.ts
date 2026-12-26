import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import './ui/style.css';
import { CONFIG } from './config';
import { Keyboard } from './input';
import { View, type Pose } from './render/scene';
import { Sim } from './sim/sim';
import { Hud } from './ui/hud';

const params = new URLSearchParams(location.search);
/** Tecla T: sólo en desarrollo o con ?debug en la dirección. */
const debug = import.meta.env.DEV || params.has('debug');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const STEP = CONFIG.time.step;

const newSeed = () => Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
const pose = (): Pose => ({ x: sim.boat.x, z: sim.boat.z, heading: sim.boat.heading });

let sim = new Sim(newSeed());
let prev = pose();
let paused = false;
let speedIndex = 0;
let debugUsed = false;
let ended = false;

const view = new View(document.getElementById('view') as HTMLCanvasElement);
const hud = new Hud(restart, debug);
const keys = new Keyboard((code) => {
  if (ended) {
    if (code === 'Enter') restart();
    return;
  }
  if (code === 'KeyP') setPaused(!paused);
  if (code === 'KeyT' && debug) {
    speedIndex = (speedIndex + 1) % CONFIG.debug.speeds.length;
    debugUsed = true;
  }
});

function setPaused(on: boolean) {
  paused = on;
  hud.setPaused(on);
}

function restart() {
  sim = new Sim(newSeed());
  prev = pose();
  paused = ended = debugUsed = false;
  speedIndex = 0;
  hud.hideModal();
  view.reset();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !ended) setPaused(true);
});

let last = performance.now(), pending = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && !ended) {
    pending += dt * CONFIG.debug.speeds[speedIndex];
    const input = keys.read();
    while (pending >= STEP) {
      prev = pose();
      sim.step(STEP, input);
      pending -= STEP;
    }
    for (const e of sim.drainEvents()) hud.handle(e, sim);
    if (sim.over) {
      ended = true;
      hud.showEnd(sim, debugUsed);
    }
  }
  // interpola entre los dos últimos pasos: sin tirones en pantallas de 120 Hz
  const a = pending / STEP, b = sim.boat;
  const shown: Pose = {
    x: prev.x + (b.x - prev.x) * a,
    z: prev.z + (b.z - prev.z) * a,
    heading: prev.heading + (b.heading - prev.heading) * a,
  };
  view.render(sim, shown, paused ? 0 : dt, calm.matches);
  hud.update(sim, shown, view.camera, dt, CONFIG.debug.speeds[speedIndex], debugUsed);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { __sim: () => sim });
