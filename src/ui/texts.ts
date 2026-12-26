import { CONFIG } from '../config';

// Todo lo que dice Obdulia. Dos frases como mucho por intervención.
// Los datos reales están contrastados en docs/fuentes.md; lo demás son reglas del juego.

export const INTRO = [
  'Esto es una batea: una balsa de madera que flota en la ría. Yo soy Obdulia, y llevo aquí más años que los clavos.',
  'Lo bueno cuelga debajo: cuerdas de hasta 12 metros cubiertas de mejillón. Puede haber 500 en una sola batea.',
  'Nadie le echa de comer. Se alimenta filtrando el agua, y cada mejillón puede pasar hasta ocho litros por hora.',
  'De cría a plato van unos 17 meses. Aquí iremos más rápido, que yo no tengo toda la vida.',
];

export const SAY = {
  start: (zone: string) => `Te dejo tres bateas, y las tres son tu problema. Sigue la flecha amarilla hasta ${zone} y pulsa Espacio para amarrar.`,
  harvest: () => 'Esta ya está gorda: toca cosechar. Mantén Espacio para izar cada cuerda y suelta en lo verde.',
  holdFull: () => 'No cabe ni un mejillón más. Véndelo en puerto y vuelve a por el resto.',
  port: () => 'La depuradora lo limpia en agua de mar y lo vende fresco: paga más, pero lo quiere crecido. La conservera paga menos y no es tan señorita.',
  sow: () => 'La cría se ata a la cuerda con una red fina que se deshace sola en el agua. Pulsa Espacio cuando cada nudo pase por la marca.',
  sown: () => `Ahora a crecer. En un par de meses irá apretada y habrá que desdoblar, no te despistes.`,
  split: () => 'Van tan apretados que no crecen y acaban soltándose. De una cuerda salen tres: corta justo en las dos marcas.',
  jobs: () => 'Las banderas blancas son vecinas que pagan por una mano. Es menos que lo tuyo, pero mirando el agua no se cobra.',
  job: () => 'Aquí el mejillón se lo queda ella y tú te llevas el jornal. Cuanto mejor lo hagas, más paga.',
  splitLate: (zone: string) => `En ${zone} la cría sigue sin desdoblar. Crece peor y se va soltando: yo que tú corría.`,
  overripe: (zone: string) => `Lo de ${zone} lleva demasiado en el agua y se está soltando. Cosecha ya, que los pulpos no pagan.`,
  credit: () => 'No te llega para la cría, así que te la fían. Se descuenta de tu próxima venta, que aquí nos conocemos todos.',
  raft: (zone: string) => `Batea nueva en ${zone}, y vacía. Vacía no da ni sombra: a sembrar.`,
  final: () => `Quedan ${CONFIG.time.finalWarning} segundos. Lo que lleves a bordo no cuenta; lo del agua, la mitad como mucho.`,
};
export type Line = keyof typeof SAY;
