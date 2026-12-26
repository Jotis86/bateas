// Banderas frikis: diseños propios, dibujados a mano en un paño de 300 × 200. Ningún personaje, logo ni marca de nadie.

type G = CanvasRenderingContext2D;
export interface Friki { id: string; name: string; /** Vacío si se tiene desde el principio. */ how: string; draw: (g: G) => void }

const INK = '#0b2b33', SHELL = '#1f2b47', SHINE = '#8fa6d8', GOLD = '#ffb000', CREAM = '#fff4dc';
const bg = (g: G, c: string) => { g.fillStyle = c; g.fillRect(0, 0, 300, 200); };
const fill = (g: G, d: string, c: string) => { g.fillStyle = c; g.fill(new Path2D(d)); };
const line = (g: G, d: string, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); };
const dot = (g: G, x: number, y: number, r: number, c: string, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
const at = (g: G, x: number, y: number, turn: number, size: number, f: () => void) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size); f(); g.restore(); };
const text = (g: G, s: string, x: number, y: number, size: number, c: string, font = 'Overpass, sans-serif') => { g.font = `800 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = c; g.fillText(s, x, y); };
/** Mejillón tumbado, de 100 de largo, con el centro en el origen. */
const mussel = (g: G, body = SHELL, shine = SHINE) => {
  fill(g, 'M-50 2C-24-28 30-36 46-12C58 10 34 30 4 25C-22 21-42 12-50 2Z', body);
  line(g, 'M-34-2C-10-19 20-23 35-10', shine, 5);
};
const wave = (g: G, y: number, c: string) => fill(g, `M0 ${y}q19-14 37.500 0t37.500 0 37.500 0 37.500 0 37.500 0 37.500 0 37.500 0 37.500 0V200H0Z`, c);
const crown = (g: G, c = GOLD) => { fill(g, 'M-34 16L-40-18-20-2 0-28 20-2 40-18 34 16Z', c); for (const [x, y] of [[-40, -20], [0, -30], [40, -20]]) dot(g, x, y, 6, '#c62a1c'); };
const star = (g: G, x: number, y: number, r: number) => fill(g, `M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28} ${x + r} ${y} ${x + r * 0.28} ${y + r * 0.28} ${x} ${y + r} ${x - r * 0.28} ${y + r * 0.28} ${x - r} ${y} ${x - r * 0.28} ${y - r * 0.28}Z`, '#fff');

/** Batea vista de lado, a puntos: # madera, o flotador, | cuerda, ~ agua. */
const PIXELS = ['................', '................', '.......#........', '.......#a.......', '.......#aa......', '..############..', '..############..', '...oo..oo..oo...', '~~~oo~~oo~~oo~~~', '~~~|~~|~~|~~|~~~', '~~~m~~|~~m~~m~~~', '~~~m~~m~~m~~|~~~', '~~~~~~m~~~~~m~~~'];

export const FRIKIS: Friki[] = [
  { id: 'pirata', name: 'Pirata de batea', how: '', draw: (g) => {
    bg(g, '#14181a');
    // cruzados por detrás, como tibias
    for (const s of [-1, 1]) { g.save(); g.translate(150, 116); g.scale(-s, 1); g.rotate(0.5); g.scale(2.5, 1.05); mussel(g, '#4a63a8', '#c9d6f5'); g.restore(); }
    dot(g, 150, 74, 50, '#14181a', 47); fill(g, 'M118 96H182V134Q150 148 118 134Z', '#14181a');
    dot(g, 150, 74, 43, '#fff', 40);
    fill(g, 'M126 96H174V124Q150 136 126 124Z', '#fff');
    for (const s of [-1, 1]) dot(g, 150 + s * 18, 76, 11, '#14181a', 13);
    fill(g, 'M150 90l-7 12h14Z', '#14181a');
    line(g, 'M141 114v13M150 116v14M159 114v13', '#14181a', 3.500);
  } },
  { id: 'pulpo', name: 'Pulpo con parche', how: '', draw: (g) => {
    bg(g, '#0e7c86');
    line(g, 'M112 118C84 122 88 158 58 150M124 128C108 146 118 178 88 182M140 132C132 154 142 170 126 188M160 132C168 154 158 170 174 188M176 128C192 146 182 178 212 182M188 118C216 122 212 158 242 150', '#e2603a', 17);
    fill(g, 'M150 16C196 16 212 52 204 84C200 104 192 112 192 128H108C108 112 100 104 96 84C88 52 104 16 150 16Z', '#e2603a');
    line(g, 'M96 48L206 74', '#14181a', 6);
    dot(g, 126, 78, 15, '#fff'); dot(g, 129, 80, 8, '#14181a');
    fill(g, 'M156 62L198 71C198 94 186 102 176 101C164 100 155 88 156 62Z', '#14181a');
    line(g, 'M134 111Q152 122 168 109', '#7d2a14', 6);
  } },
  { id: 'gaviota', name: 'Gaviota ladrona', how: '', draw: (g) => {
    bg(g, '#58b7dc');
    fill(g, 'M52 134C74 88 128 78 164 90C168 58 190 42 214 46C240 50 246 76 234 94C222 140 172 160 118 154L46 168Z', '#fff');
    fill(g, 'M46 128C76 98 130 98 166 114C146 142 104 148 30 150Z', '#8b9aa3');
    fill(g, 'M30 150C52 148 70 146 82 144L64 132Z', '#14181a');
    fill(g, 'M236 66L276 74Q282 84 272 88L234 84Z', GOLD);
    at(g, 264, 98, 1.2, 0.5, () => mussel(g));
    fill(g, 'M184 56H242V76Q222 82 210 74Q196 82 184 74Z', '#14181a');
    dot(g, 222, 66, 5.500, '#fff'); dot(g, 224, 66, 2.600, '#14181a');
    line(g, 'M122 154v22h14M146 153v23h14', GOLD, 6);
  } },
  { id: 'pixel', name: 'Batea pixelada', how: '', draw: (g) => {
    bg(g, '#bfe6ee');
    const C: Record<string, string> = { '#': '#8a5a34', a: GOLD, o: '#f2f2ea', '|': '#d9c58b', m: SHELL, '~': '#0e7c86' }, w = 300 / 16, h = 200 / 13;
    PIXELS.forEach((row, y) => [...row].forEach((p, x) => { if (C[p]) { g.fillStyle = C[p]; g.fillRect(x * w, y * h, w + 0.6, h + 0.6); } }));
  } },
  { id: 'terminal', name: 'Terminal con cursor', how: '', draw: (g) => {
    bg(g, '#101619');
    g.fillStyle = '#26343a'; g.fillRect(0, 0, 300, 30);
    ['#ff6b57', GOLD, '#43e6a0'].forEach((c, i) => dot(g, 20 + i * 22, 15, 7, c));
    const say = (s: string, y: number, c: string) => { g.font = '700 27px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = c; g.fillText(s, 18, y); };
    say('$ izar --todo', 72, '#43e6a0');
    say('8 cuerdas: ok', 110, '#e8f3f1');
    say('$', 152, '#43e6a0');
    g.fillStyle = '#43e6a0'; g.fillRect(50, 128, 20, 32);
  } },
  { id: 'error404', name: 'Error 404', how: '', draw: (g) => {
    bg(g, '#1d5fa8');
    text(g, '4', 66, 128, 128, '#fff'); text(g, '4', 234, 128, 128, '#fff');
    at(g, 150, 84, -1.1, 1.05, () => mussel(g, SHELL, '#dfe8ff'));
    text(g, 'BATEA NO ENCONTRADA', 150, 172, 23, '#ffe2a3');
  } },
  { id: 'dado', name: 'Dado de rol', how: '', draw: (g) => {
    bg(g, '#5b1f4d');
    fill(g, 'M150 12L228 56V144L150 188L72 144V56Z', '#e2603a');
    fill(g, 'M150 12L228 56 150 46 72 56Z', '#ff9468'); fill(g, 'M72 144L150 188 228 144 150 152Z', '#a63c1c');
    fill(g, 'M150 46L208 136H92Z', '#ffb48f');
    line(g, 'M150 12L228 56V144L150 188L72 144V56ZM150 12V46M72 56L150 46 228 56M150 46L92 136H208ZM72 56L92 136 72 144M228 56L208 136 228 144M92 136L150 188 208 136', '#3d1033', 4);
    text(g, '20', 150, 122, 50, '#3d1033');
  } },
  { id: 'papel', name: 'Barco de papel', how: '', draw: (g) => {
    bg(g, '#ffcf5a');
    fill(g, 'M64 104H236L196 156H104Z', '#fff'); fill(g, 'M150 26L206 104H94Z', '#fff');
    fill(g, 'M150 26L206 104H150Z', '#d6e4e6'); fill(g, 'M64 104L104 156 124 104Z', '#d6e4e6');
    line(g, 'M64 104H236L196 156H104ZM150 26L206 104H94ZM150 26V104', INK, 4);
    wave(g, 152, '#0e7c86');
  } },
  { id: 'cafe', name: 'Café de pota', how: '', draw: (g) => {
    bg(g, '#f3e3cf');
    fill(g, 'M92 74H196L208 172H80Z', '#c62a1c'); fill(g, 'M84 62H204V80H84Z', '#8d1b10');
    fill(g, 'M92 96L46 78 56 70 92 80Z', '#8d1b10');
    line(g, 'M204 92C252 88 250 150 208 146', '#8d1b10', 13);
    dot(g, 144, 56, 9, INK);
    line(g, 'M116 40q-10-12 0-22M144 36q-10-14 0-26M172 40q-10-12 0-22', '#8a6a4c', 6);
    at(g, 145, 124, -0.35, 0.62, () => mussel(g, CREAM, '#e2603a'));
  } },
  { id: 'mejillon', name: 'Mejillón a secas', how: '', draw: (g) => { bg(g, GOLD); at(g, 150, 100, -0.5, 1.75, () => mussel(g)); } },

  // --- con logro
  { id: 'percebe', name: 'Percebe real', how: 'Acaba una campaña con 53.000 € o más', draw: (g) => {
    bg(g, '#6b3f98');
    fill(g, 'M126 96C116 128 122 160 112 200H188C178 160 184 128 174 96Z', '#3a2b2b');
    line(g, 'M128 122Q150 130 172 122M126 146Q150 154 174 146M122 170Q150 178 178 170', '#5c4444', 5);
    fill(g, 'M150 44C176 58 192 82 178 106H122C108 82 124 58 150 44Z', '#c62a1c');
    fill(g, 'M147 54C130 66 118 86 130 102H146Z', '#e8ecea'); fill(g, 'M153 54C170 66 182 86 170 102H154Z', '#cfd8d6');
    at(g, 150, 34, 0, 0.72, () => crown(g));
  } },
  { id: 'kraken', name: 'Kraken de Rande', how: 'Pasa un temporal sin perder ni una cuerda', draw: (g) => {
    bg(g, '#0f3d4a');
    dot(g, 238, 40, 20, '#ffe9b8');
    fill(g, 'M100 84H200L186 118H116Z', '#c62a1c'); fill(g, 'M128 60H160V84H128Z', '#fff'); fill(g, 'M136 66H152V76H136Z', INK);
    line(g, 'M44 190C30 120 60 60 92 62C116 64 112 92 96 88M256 190C274 130 246 70 214 70C190 70 192 100 208 98M118 196C108 150 118 128 150 128C184 128 190 150 182 196', '#7fc8a9', 19);
    for (const [x, y] of [[42, 140], [50, 108], [66, 80], [260, 142], [254, 112], [238, 86]]) dot(g, x, y, 4.500, '#0f3d4a');
    wave(g, 160, '#0a2a33');
  } },
  { id: 'gato', name: 'Gato astronauta', how: 'Acaba una campaña con 40.000 € o más', draw: (g) => {
    bg(g, '#1b1f4b');
    for (const [x, y, r] of [[34, 40, 9], [262, 34, 11], [48, 150, 7], [254, 140, 8], [84, 20, 5], [220, 82, 4]]) star(g, x, y, r);
    fill(g, 'M96 200C98 158 118 146 150 146S202 158 204 200Z', '#e8ecea'); g.fillStyle = '#c62a1c'; g.fillRect(136, 168, 28, 16);
    dot(g, 150, 88, 72, '#e8ecea'); dot(g, 150, 88, 60, '#31407e');
    fill(g, 'M108 90L106 42 136 62H164L194 42 192 90C192 122 172 132 150 132S108 122 108 90Z', '#e58a3c');
    fill(g, 'M113 56L128 65 114 76ZM187 56L172 65 186 76Z', '#ffd2b8');
    line(g, 'M150 62v14M138 64v9M162 64v9', '#a8551c', 5);
    for (const s of [-1, 1]) { dot(g, 150 + s * 20, 92, 9, '#fff', 10); dot(g, 150 + s * 19, 93, 4, '#14181a', 8); }
    fill(g, 'M143 106H157L150 114Z', '#c62a1c');
    line(g, 'M150 114Q143 123 136 117M150 114Q157 123 164 117M118 106L96 102M118 113L98 116M182 106L204 102M182 113L202 116', '#3d1c0a', 3);
    line(g, 'M108 48Q120 34 136 32', '#ffffffaa', 7);
  } },
  { id: 'ovni', name: 'Ovni sobre las Cíes', how: 'Toma una muestra durante un aviso de marea', draw: (g) => {
    bg(g, '#241b4d');
    for (const [x, y, r] of [[36, 32, 7], [252, 26, 8], [66, 82, 5], [272, 84, 6]]) star(g, x, y, r);
    fill(g, 'M128 76H172L206 168H94Z', '#c6f7a066');
    dot(g, 150, 54, 30, '#9fe0ef', 26); dot(g, 150, 68, 68, '#b9c3c9', 17); dot(g, 150, 64, 68, '#e8ecea', 14);
    for (const x of [100, 125, 150, 175, 200]) dot(g, x, 72, 5, GOLD);
    at(g, 150, 116, -0.4, 0.46, () => mussel(g, '#4a63a8', '#fff'));
    fill(g, 'M0 170L34 138 62 148 92 122 122 168 134 170 158 146 176 152 196 134 222 170 240 156 262 146 300 172V200H0Z', '#0c1230');
    wave(g, 176, '#0e7c86');
  } },
  { id: 'nomarea', name: 'Hoy no hay marea', how: 'Vive una falsa alarma de marea roja', draw: (g) => {
    bg(g, '#fff');
    g.fillStyle = '#12805a'; g.fillRect(0, 0, 300, 14); g.fillRect(0, 186, 300, 14);
    text(g, 'HOY NO', 150, 78, 62, INK); text(g, 'HAY MAREA', 150, 128, 47, '#12805a');
    line(g, 'M52 156q16-16 33 0t33 0 33 0 33 0 33 0 33 0', '#4b9fda', 9);
  } },
  { id: 'gorro', name: 'Orden del Gorro', how: 'Termina tu primera campaña', draw: (g) => {
    bg(g, '#d8662f');
    fill(g, 'M74 132C66 56 116 34 150 34S234 56 226 132Z', INK);
    line(g, 'M108 54C98 80 94 104 94 128M136 40C130 70 128 98 128 128M164 40C170 70 172 98 172 128M192 54C202 80 206 104 206 128', '#23505b', 7);
    fill(g, 'M62 120H238Q248 144 238 168H62Q52 144 62 120Z', '#1b4a55');
    line(g, 'M84 128v32M106 128v32M128 128v32M150 128v32M172 128v32M194 128v32M216 128v32', INK, 5);
    dot(g, 150, 30, 19, GOLD);
  } },
  { id: 'lata', name: 'Lata de honor', how: 'Cumple tres contratos en una campaña', draw: (g) => {
    bg(g, '#f0b7c4');
    fill(g, 'M62 70C52 38 104 14 162 20C216 26 236 44 226 62L212 74H72Z', '#aeb9be'); line(g, 'M88 56C96 36 152 28 196 46', '#e8ecea', 7);
    dot(g, 150, 158, 100, '#7e8b91', 30); g.fillStyle = '#c62a1c'; g.fillRect(50, 96, 200, 62); fill(g, 'M50 158A100 30 0 0 0 250 158Z', '#c62a1c');
    dot(g, 150, 96, 100, '#dfe6e8', 30); dot(g, 150, 98, 88, '#e58a3c', 23);
    for (const [x, y, r] of [[106, 96, 0.2], [150, 104, -0.2], [194, 96, 0.1]]) at(g, x, y, r, 0.5, () => { fill(g, 'M-50 2C-24-28 30-36 46-12C58 10 34 30 4 25C-22 21-42 12-50 2Z', '#ffb067'); line(g, 'M-34 2C-10-9 20-13 35-2', '#a8551c', 6); });
    text(g, 'MEXILLÓN', 150, 162, 30, CREAM);
  } },
  { id: 'necora', name: 'Nécora en guardia', how: 'Clava cinco tirones seguidos izando', draw: (g) => {
    bg(g, '#e9efe6');
    line(g, 'M92 128L54 146 44 176M102 146L74 168 72 190M208 128L246 146 256 176M198 146L226 168 228 190', '#7a2430', 11);
    line(g, 'M94 104C60 96 52 76 58 58M206 104C240 96 248 76 242 58', '#7a2430', 15);
    for (const s of [-1, 1]) { g.save(); g.translate(150, 0); g.scale(s, 1); fill(g, 'M74 62C62 34 80 10 104 12C94 22 94 30 98 38C104 32 112 28 120 30C122 54 104 74 74 62Z', '#a83242'); g.restore(); }
    fill(g, 'M150 78C194 78 220 98 214 126C206 154 180 168 150 168S94 154 86 126C80 98 106 78 150 78Z', '#a83242');
    fill(g, 'M90 96Q150 72 210 96L214 112Q150 88 86 112Z', '#1d5fa8'); line(g, 'M212 104L240 116M212 104L236 128', '#1d5fa8', 8);
    for (const s of [-1, 1]) { dot(g, 150 + s * 24, 120, 11, '#fff'); dot(g, 150 + s * 21, 122, 5, '#14181a'); line(g, `M${150 + s * 40} 104L${150 + s * 12} 112`, '#5a1722', 6); }
    line(g, 'M136 148Q150 140 164 148', '#5a1722', 6);
  } },
  { id: 'dj', name: 'Mejillón pinchadiscos', how: 'Siembra una batea clavando todos los nudos', draw: (g) => {
    bg(g, '#c2347f');
    for (const [x, h, c] of [[22, 46, GOLD], [46, 84, '#43e6a0'], [70, 60, '#58b7dc'], [230, 70, '#58b7dc'], [254, 96, '#43e6a0'], [278, 50, GOLD]] as const) { g.fillStyle = c; g.fillRect(x - 9, 200 - h, 18, h); }
    at(g, 150, 108, -1.571, 1.45, () => mussel(g));
    for (const s of [-1, 1]) dot(g, 150 + s * 14, 96, 9, '#fff');
    dot(g, 138, 97, 4, INK); dot(g, 166, 97, 4, INK); line(g, 'M136 122Q150 134 164 122', '#fff', 5);
    line(g, 'M106 100C98 18 202 18 194 100', '#fff', 11); g.fillStyle = GOLD;
    for (const x of [90, 186]) { g.beginPath(); g.roundRect(x, 82, 24, 44, 9); g.fill(); }
  } },
  { id: 'faro', name: 'Faro con wifi', how: 'Ten cinco bateas a la vez', draw: (g) => {
    bg(g, '#12324f');
    line(g, 'M108 66A48 48 0 0 1 108 18M88 82A76 76 0 0 1 88 2M192 66A48 48 0 0 0 192 18M212 82A76 76 0 0 0 212 2', GOLD, 9);
    fill(g, 'M130 66H170L186 172H114Z', '#fff'); fill(g, 'M127 88H173L177 112H123ZM119 136H181L185 160H115Z', '#c62a1c');
    fill(g, 'M126 58H174V68H126Z', INK); fill(g, 'M134 32H166V58H134Z', '#ffe9a8'); fill(g, 'M128 32L150 12 172 32Z', '#c62a1c');
    fill(g, 'M60 184C90 160 210 160 240 184V200H60Z', '#3f5a4a'); wave(g, 182, '#0e7c86');
  } },
  { id: 'findomundo', name: 'Fin do Mundo', how: 'Insiste donde se acaba el mapa', draw: (g) => {
    bg(g, '#20394a');
    // el sol se cae por el borde
    dot(g, 206, 92, 40, GOLD); g.fillStyle = '#e2603a'; g.fillRect(160, 100, 92, 5); g.fillRect(160, 113, 92, 6);
    fill(g, 'M0 122H214Q232 122 232 142V200H0Z', '#0e7c86');
    line(g, 'M16 140H92M120 146H196M36 162H150M10 182H70M112 180H206', '#5cc7c4', 5);
    for (const [x, h] of [[242, 34], [256, 20], [270, 38], [285, 24]]) line(g, `M${x} 132V${132 + h}`, '#5cc7c4', 5);
    // tentáculo con un barquito de papel en la punta
    line(g, 'M70 206C48 158 60 104 92 82C122 62 148 78 140 100C134 116 112 112 114 98', '#7d2f3f', 27);
    line(g, 'M70 206C48 158 60 104 92 82C122 62 148 78 140 100C134 116 112 112 114 98', '#b8485a', 19);
    for (const [x, y, r] of [[69, 178, 6], [66, 154, 5.500], [70, 130, 5], [81, 108, 4.500], [97, 93, 4]]) { dot(g, x, y, r, CREAM); dot(g, x, y, r * 0.45, '#7d2f3f'); }
    at(g, 104, 48, -0.16, 1, () => { fill(g, 'M-40-2H40L24 18H-24Z', '#fff'); fill(g, 'M-20-2L0-30 20-2Z', '#dfe6e8'); line(g, 'M-40-2H40', '#aeb9be', 3); });
    text(g, 'E DESPOIS, NADA', 190, 193, 19, CREAM);
  } },
];
