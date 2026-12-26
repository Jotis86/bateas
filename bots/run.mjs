// npm run bots [partidas] [estrategias] [primera semilla]: compara estrategias con las mismas semillas, en varios procesos.
import { execFile } from 'node:child_process';
import { constants, setPriority } from 'node:os';
import { promisify } from 'node:util';
import { build } from 'vite';

// despacio y sin calentar el ordenador: dos procesos y la prioridad más baja (la heredan los hijos). PROCESOS=4 para ir más rápido
setPriority(constants.priority.PRIORITY_LOW);
const run = promisify(execFile), WORKERS = Math.max(1, Number(process.env.PROCESOS) || 2), N = Number(process.argv[2] ?? 200), CHUNK = 25;
const LABEL = { cinco: 'Siempre a los 5', ocho: 'Siempre a los 8', contratos: 'Solo contratos', avisos: 'A los 8 con avisos', mixto: 'Mixto' };
const names = (process.argv[3] || Object.keys(LABEL).join()).split(',');
const FIRST = Number(process.argv[4] ?? 1);
const outDir = `node_modules/.bots${process.env.TAG ?? ''}`;
await build({ configFile: false, logLevel: 'error', build: { ssr: 'bots/worker.ts', outDir, emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'worker.mjs' } } } });

const jobs = names.flatMap((n) => Array.from({ length: Math.ceil(N / CHUNK) }, (_, i) => [n, FIRST + i * CHUNK, FIRST + Math.min(N, (i + 1) * CHUNK)]));
const all = Object.fromEntries(names.map((n) => [n, []]));
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let j; (j = jobs.shift()); ) {
    const { stdout } = await run(process.execPath, [`${outDir}/worker.mjs`, ...j.map(String)], { maxBuffer: 1e8 });
    all[j[0]].push(...JSON.parse(stdout));
  }
}));
for (const n of names) all[n].sort((a, b) => a.seed - b.seed);

const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, col = (n, k) => all[n].map((r) => r[k]);
const table = (keys, f) => console.table(Object.fromEntries(names.map((n) => [LABEL[n], Object.fromEntries(keys.map((k) => [k, f(n, k)]))])));
console.log(`Medias de ${N} partidas por estrategia, semillas ${FIRST} a ${FIRST + N - 1}`);
table(['result', 'harvests', 'age', 'ageSd', 'ageRange', 'canneryShare', 'jobShare', 'contracts', 'sales'], (n, k) => +mean(col(n, k)).toFixed(k === 'result' ? 0 : 2));
table(['jobs', 'jobsOffered', 'rejected', 'analysed', 'samples', 'dumpedTons', 'ropesLost', 'rafts', 'tons'], (n, k) => +mean(col(n, k)).toFixed(2));
const pair = (n, k) => `${mean(col(n, k)).toFixed(1).replace('.', ',')} / ${Math.max(...col(n, k)).toFixed(1).replace('.', ',')}`;
console.log('Ratos muertos en segundos (media / peor caso). En líneas sueltas, para que no se pierda ninguna fila:');
for (const n of names) console.log(`- ${LABEL[n]}: sin tarea útil ${pair(n, 'idle')}; sin tarea propia ${pair(n, 'ownIdle')}; entre tareas ${pair(n, 'gap')}`);
if (all.mixto) {
  const m = all.mixto, others = names.filter((n) => n !== 'mixto');
  for (const n of others) {
    const d = m.map((r, i) => r.result - all[n][i].result), a = mean(d), se = Math.sqrt(mean(d.map((x) => (x - a) ** 2)) / N);
    console.log(`mixto menos ${n}: ${Math.round(a)} € de media (± ${Math.round(1.96 * se)})`);
  }
  console.log(`encargos ofrecidos al mixto: de ${Math.min(...col('mixto', 'jobsOffered'))} a ${Math.max(...col('mixto', 'jobsOffered'))}; hechos: de ${Math.min(...col('mixto', 'jobs'))} a ${Math.max(...col('mixto', 'jobs'))}`);
  console.log(`jornales, peor partida del mixto: ${Math.round(100 * Math.max(...col('mixto', 'jobShare')))} % de ingresos`);
  for (const n of others) console.log(`mixto gana a ${n}: ${m.filter((r, i) => r.result > all[n][i].result).length} de ${N}`);
  if (others.length) console.log(`mixto es el mejor de todos: ${m.filter((r, i) => others.every((n) => r.result > all[n][i].result)).length} de ${N}`);
  console.log(`partidas del mixto con 2 meses o más entre su cosecha más joven y la más vieja: ${m.filter((r) => r.ageRange >= 2).length} de ${N}`);
  const an = m.reduce((a, r) => a + r.analysed, 0);
  console.log(`cargas analizadas que se rechazan (mixto): ${an ? Math.round((100 * m.reduce((a, r) => a + r.rejected, 0)) / an) : 0} %; sobre todas las ventas: ${((100 * m.reduce((a, r) => a + r.rejected, 0)) / m.reduce((a, r) => a + r.sales + r.rejected, 0)).toFixed(1)} %`);
}
