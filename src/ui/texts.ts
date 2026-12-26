import { CONFIG } from '../config';

// Todo lo que dice Obdulia. Dos frases como mucho por intervención.
// Los datos reales están contrastados en docs/fuentes.md; lo demás son reglas del juego.

export const INTRO = [
  'Esto es una batea: una balsa de madera que flota en la ría. Yo soy Obdulia, y llevo aquí más años que los clavos.',
  'Lo bueno cuelga debajo: cuerdas de hasta 12 metros cubiertas de mejillón. Puede haber 500 en una sola batea.',
  'Nadie le echa de comer. Se alimenta filtrando el agua, y cada mejillón puede pasar hasta ocho litros por hora.',
  'De cría a plato van unos 17 meses. Aquí iremos más rápido, que yo no tengo toda la vida.',
];

/** Para llamar por su nombre a quien juega, si lo ha dicho. */
const hey = (name: string) => (name ? `, ${name}` : '');

/** Cada frase recibe el polígono y el nombre; casi ninguna los usa. */
export const SAY = {
  start: (zone: string, name: string) => `Te dejo tres bateas${hey(name)}, y las tres son tu problema. Sigue la flecha amarilla hasta ${zone} y pulsa Espacio para amarrar.`,
  harvest: () => 'Esta ya está gorda: toca cosechar. Mantén Espacio para izar cada cuerda y suelta en lo verde.',
  holdFull: () => 'No cabe ni un mejillón más. Véndelo en puerto y vuelve a por el resto.',
  port: () => 'La depuradora lo limpia en agua de mar y lo vende fresco: paga más, pero lo quiere crecido. La conservera paga menos y no es tan señorita.',
  sow: () => 'La cría se ata a la cuerda con una red fina que se deshace sola en el agua. Pulsa Espacio cuando cada nudo pase por la marca.',
  collect: () => 'De esos colectores cuelga cría que se ha pegado sola. Sácala a golpe de Espacio: la que saques no la pagas al sembrar.',
  sown: (_: string, name: string) => `Ahora a crecer${hey(name)}. En un par de meses irá apretada y habrá que desdoblar, no te despistes.`,
  split: () => 'Van tan apretados que no crecen y acaban soltándose. De una cuerda salen tres: corta justo en las dos marcas.',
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

/** Con el dedo no hay teclas: las mismas frases, dichas para pantalla táctil. */
export function forTouch(text: string): string {
  return [[/a golpe de Espacio/g, 'a golpe de dedo'], [/Pulsa Espacio cuando/g, 'Toca cuando'], [/pulsa Espacio/g, 'toca el botón'], [/Mantén Espacio/g, 'Mantén el dedo'], [/^Espacio (cuando|en|para)/g, 'Toca $1'],
    [/Con la tecla B puedes/g, 'En la bodega puedes'], [/Navega para irte/g, '']].reduce((s, [a, b]) => s.replace(a as RegExp, b as string), text).replace(/ · $/, '');
}
