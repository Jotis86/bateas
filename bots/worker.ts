import { CONFIG } from '../src/config';
import { TUNE, play, type Strategy } from './player';

// Juega las partidas [desde, hasta) de una estrategia y escribe el resultado en JSON.
// Para probar equilibrios sin tocar la configuración: PRUEBA='{"contract":{"bonus":[0.3,1.6]}}', BOT='{"bonus":0.9}' y SIN=crew,sample,crane.
const merge = (to: any, from: any) => { for (const k in from) if (from[k] && typeof from[k] === 'object' && !Array.isArray(from[k])) merge(to[k], from[k]); else to[k] = from[k]; };
merge(CONFIG, JSON.parse(process.env.PRUEBA ?? '{}'));
merge(TUNE, JSON.parse(process.env.BOT ?? '{}'));
const [strategy, from, to] = process.argv.slice(2);
const out = [];
for (let s = Number(from); s < Number(to); s++) out.push({ seed: s, ...play(s, strategy as Strategy, Number(process.env.SLOPPY ?? 0.05), (process.env.SIN ?? '').split(',')) });
process.stdout.write(JSON.stringify(out));
