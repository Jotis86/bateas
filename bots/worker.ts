import { play, type Strategy } from './player';

// Juega las partidas [desde, hasta) de una estrategia y escribe el resultado en JSON.
const [strategy, from, to] = process.argv.slice(2);
const out = [];
for (let s = Number(from); s < Number(to); s++) out.push({ seed: s, ...play(s, strategy as Strategy, Number(process.env.SLOPPY ?? 0.05)) });
process.stdout.write(JSON.stringify(out));
