import { CONFIG } from '../config';
import type { Topic } from '../render/year';

// Todo lo que dice Obdulia. Dos frases como mucho por intervención.
// Los datos reales están contrastados en docs/fuentes.md; lo demás son reglas del juego.

export const INTRO = [
  'Esto es una batea: una balsa de madera que flota en la ría. Yo soy Obdulia, y llevo aquí más años que los clavos.',
  'Lo bueno cuelga debajo: cuerdas de hasta 12 metros cubiertas de mejillón. Puede haber 500 en una sola batea.',
  'Come solo, filtrando el agua. De cría a plato van unos 17 meses; aquí iremos más rápido, que yo no tengo toda la vida.',
];

/** Para llamar por su nombre a quien juega, si lo ha dicho. */
const hey = (name: string) => (name ? `, ${name}` : '');

/** Cada frase recibe el polígono y el nombre; casi ninguna los usa. */
export const SAY = {
  start: (zone: string, name: string) => `Tres bateas te dejo${hey(name)}, y las tres son tu problema. Sigue la flecha hasta ${zone} y pulsa Espacio para amarrar.`,
  harvest: () => 'Mantén Espacio para izar y suelta en lo verde.',
  saved: () => 'Al amarrar, la partida se guarda sola. Cuando quieras irte, abre la pausa y dale a «Guardar y salir», que aquí no se mueve nada.',
  port: () => 'La depuradora paga más, pero lo quiere crecido. La conservera paga menos y no es tan señorita.',
  sow: () => 'A atar la cría, con una red que se deshace sola en el agua. Pulsa Espacio cuando cada nudo pase por la marca.',
  collect: () => 'Cría gratis, que se ha pegado sola. Pulsa Espacio cuando cada una pase por la marca.',
  split: () => 'Van apretados y no crecen. De una cuerda salen tres: pulsa Espacio justo en las dos marcas.',
  job: () => 'Aquí el mejillón se lo queda ella y tú te llevas el jornal. Cuanto mejor lo hagas, más paga.',
  splitLate: (zone: string) => `En ${zone} la cría sigue sin desdoblar. Crece peor y se va soltando: yo que tú corría.`,
  overripe: (zone: string, name: string) => `Lo de ${zone} lleva demasiado en el agua y se está soltando. Cosecha ya${hey(name)}, que los pulpos no pagan.`,
  credit: () => 'No te llega para la cría, así que te la fían. Se descuenta de tu próxima venta, que aquí nos conocemos todos.',
  raft: (zone: string) => `Batea nueva en ${zone}, y vacía. Vacía no da ni sombra: a sembrar.`,
  upgrades: () => 'Con lo que has vendido ya te miran bien en puerto: hay mejoras. Ninguna es obligatoria, y todas cuestan.',
  contract: () => 'La conservera firma contratos por mejillón pequeño, con prima si llegas a tiempo. Iza sólo lo que pide: las cuerdas que dejes engordarán más.',
  jobs: () => 'Las banderas blancas son vecinas que pagan por una mano. Mira qué piden y si te coge de paso, que decir que no también es trabajar.',
  storm: () => 'Viene temporal, y lo que no esté bien atado se va al fondo. Refuerza las cuerdas antes: al amarrar verás cuántas perderías en cada batea.',
  tide: () => 'Suben las microalgas con toxina: puede quedarse en nada o cerrar polígonos, empezando por la boca. Donde se cierra no se cosecha hasta que los análisis salgan limpios, y lo más gordo se va soltando.',
  risk: () => 'Llevas mejillón sospechoso, y en puerto un análisis malo tumba la bodega entera. Con la tecla B puedes tirar un lote antes de atracar.',
  rejected: (_: string, name: string) => `Análisis malo${hey(name)}: todo al contenedor. Mejor eso que mandar a medio Vigo a urgencias.`,
  crew: () => 'En puerto hay un marinero que busca barco. Te quita parte de cada faena, y sin dar conversación.',
  sample: () => 'Si un aviso de microalgas te deja en duda, toma muestra en una batea tuya. Dice si va en serio y, si cierran, los tuyos reabrirán antes.',
  glut: () => 'Hay mucho mejillón este año, y la depuradora que ya va servida paga menos. Reparte: otro puerto, la conservera o un mes de paciencia.',
  final: () => `Quedan ${CONFIG.time.finalWarning} segundos. Lo que lleves a bordo no cuenta; lo del agua, la mitad como mucho.`,
};
export type Line = keyof typeof SAY;

/** Avisos de paso, donde se acaba el mapa: se dicen sin parar el reloj. */
export const FOGGY = [
  '¿A dónde vas, a Fisterra? Que ahí se acaba el mundo, y el gasoil antes.',
  'Otra vez por aquí. La corriente ya te conoce: suelta el timón y te trae ella.',
  'Por ahí no hay mejillón, ni cobertura. La ría la tienes a popa.',
];
export const BEAST = 'Eso no lo has visto, y yo tampoco. En la cofradía, ni palabra, que nos suben el seguro.';

/** El calendario, visto por Obdulia: una vez por campaña y sin parar el reloj. */
export const CALENDAR: Record<Topic, string> = {
  sanxoan: 'San Xoán, y las playas llenas de hogueras. Si saltas, salta de día, que de noche luego no te encuentro.',
  verano: 'Samil está que no cabe una toalla más. Tú a lo tuyo, que el mejillón no veranea.',
  fiesta: 'Hoy hay verbena, y los fuegos no los pagas tú. Mira un poco y sigue, que las cuerdas no bailan solas.',
  ardora: 'Eso azul que dejas detrás es ardora, que se enciende al tocarla. No es la marea roja ni cierra nada: es para mirar.',
  orballo: 'Esto no es llover, es orballo. Si viene temporal de verdad, ya te aviso yo.',
  navidad: 'Vigo ya ha encendido la Navidad, y desde aquí se ve sin pelear por aparcar. A ver quién duerme ahora, que hasta los mejillones cierran los ojos.',
};

/** Con el dedo no hay teclas: las mismas frases, dichas para pantalla táctil. */
export function forTouch(text: string): string {
  return [[/a golpe de Espacio/g, 'a golpe de dedo'], [/Pulsa Espacio cuando/g, 'Toca cuando'], [/pulsa Espacio justo/g, 'toca justo'], [/pulsa Espacio/g, 'toca el botón'], [/Mantén Espacio/g, 'Mantén el dedo'], [/^Espacio (cuando|en|para)/g, 'Toca $1'],
    [/Con la tecla B puedes/g, 'En la bodega puedes'], [/Navega para irte/g, '']].reduce((s, [a, b]) => s.replace(a as RegExp, b as string), text).replace(/ • $/, '');
}
