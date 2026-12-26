// Todos los números de equilibrio del juego. Unidades: segundos reales, meses
// de juego, kilos, euros y "u" (unidades del mapa; la ría mide unas 34 u de ancho).
export const CONFIG = {
  time: {
    months: 18,
    secondsPerMonth: 40,
    /** Aviso de que se acaba la campaña. */
    finalWarning: 30,
    /** Paso fijo de la simulación. */
    step: 1 / 60,
  },

  boat: {
    /** Velocidad punta en vacío, u/s: cruzar la ría lleva unos 20 s. */
    maxSpeed: 1.35,
    /** Fracción de la velocidad que queda con la bodega llena. */
    fullLoadFactor: 0.65,
    reverseFactor: 0.4,
    /** Respuesta del motor y frenada (1/s): menos = más inercia. */
    accel: 0.9,
    brakeWhenMoored: 6,
    /** Cuánto derrapa de lado (1/s): menos = más derrape. */
    lateralGrip: 2.6,
    turnRate: 2.1,
    /** Giro mínimo parado, para poder salir siempre de la costa. */
    minTurnFactor: 0.45,
    radius: 0.08,
    /** Bodega, kg: la mitad de una batea, para que haga falta un segundo viaje. */
    hold: 4500,
  },

  /** Ciclo comprimido. El real ronda los 17 meses: ver docs/fuentes.md. */
  cycle: {
    /** Se puede desdoblar desde aquí... */
    splitFrom: 2,
    /** ...y pasado esto, sin desdoblar, crece peor y se desprende. */
    splitLate: 4,
    lateGrowth: 0.6,
    lateLossPerMonth: 0.1,
    canneryFrom: 5,
    depuratorFrom: 7,
    bestFrom: 8,
    bestTo: 10,
    /** Desde bestTo se desprende esta parte cada mes. */
    overripeLossPerMonth: 0.22,
    /** Con el polígono cerrado no se puede tocar: lo que ya vale para la depuradora se desprende esto cada mes. */
    shutLossPerMonth: 0.35,
  },

  raft: {
    /** Entresaca: cada cuerda izada antes de los 7 meses deja más comida a las que quedan. Kilos de más por cuerda, y tope. */
    thinGain: 0.05,
    thinMax: 1.25,
    ropes: 8,
    ropeKg: 1100,
    /** Parte de ropeKg según la talla: [talla en meses, factor]. */
    kgCurve: [[0, 0], [5, 0.62], [7, 0.85], [8, 1], [10, 1.06]],
    seedCost: 600,
    /** Lo que se salva sembrando o desdoblando fatal (hacerlo perfecto salva todo). */
    worstSow: 0.6,
    worstSplit: 0.75,
  },

  market: {
    /** €/kg de la depuradora con la talla mínima y con la mejor. */
    depuratorMin: 0.85,
    depuratorBest: 1.1,
    /** €/kg de la conservera, a cualquier talla que acepte. */
    cannery: 0.7,
    /** Cada mes, cada comprador de cada puerto multiplica su precio por algo entre estos dos. */
    factorMin: 0.8,
    factorMax: 1.2,
    /** Depuradora servida: por tonelada vendida hace poco en ese puerto baja esto el precio, con este suelo. */
    glutPerTon: 0.05,
    glutFloor: 0.6,
    /** Meses en que se olvida la mitad de lo vendido. */
    glutHalfLife: 1,
    /** Al final, el mejillón del agua vale hasta esta parte de su precio, en proporción a la talla. */
    finalWaterFactor: 0.5,
  },

  sow: { beats: 6, interval: 0.62, lead: 1.1, perfect: 0.09, miss: 0.26 },
  /** Colectores de tus tres primeras bateas, hasta que llegan las mejoras: tandas por batea, espera entre ellas (s) y siembras que ahorra cada una. */
  collect: { beats: 5, rounds: 2, refill: 40, sowings: 0.5 },
  split: { ropes: 2, sweep: 1.9, pause: 0.45, perfect: 0.025, miss: 0.14 },
  lift: {
    riseSeconds: 1.25,
    /** Zona buena: ancho de la primera cuerda, cuánto encoge cada una seguida y mínimo. */
    goodWidth: 0.22,
    shrink: 0.88,
    minWidth: 0.09,
    goodCenterMin: 0.6,
    goodCenterMax: 0.84,
    /** Si sueltas antes de esto no pasa nada: toque accidental. */
    cancelBelow: 0.12,
    keepBest: 0.8,
    keepWorst: 0.3,
    /** Error (0 a 1) a partir del cual se salva sólo keepWorst. */
    worstError: 0.45,
    cooldown: 0.25,
    /** Con esta racha de cuerdas clavadas, el siguiente tirón sube una más. */
    combo: 2,
  },

  moor: {
    /** Distancia a la batea y al muelle para poder amarrar. */
    raftReach: 0.3,
    portReach: 0.5,
    /** Si pulsas un poco antes de llegar, o mantienes pulsado, amarras al alcanzarla. Segundos. */
    grace: 0.8,
  },

  jobs: {
    /** Cada cuánto sale un encargo de vecina, s, y cuánto espera por ti. */
    every: [40, 47],
    life: 38,
    pay: { sow: 800, split: 900, harvest: 1000 },
    /** Cuerdas que iza cada encargo de cosecha. */
    ropes: 4,
    /** Parte del jornal que cobras aunque lo hagas fatal. */
    minPay: 0.4,
    /** Variantes: cuánto suben el jornal. */
    extra: { normal: 1, rush: 1.5, heavy: 1.35, rough: 1.35 },
    rushLife: 26,
    /** Con prisa, la batea no queda más lejos que esto del puerto de Vigo, u: es igual para todo el mundo. */
    rushRange: 7,
    /** Cuerdas muy cargadas: zona verde más estrecha y suben más rápido. */
    heavyWidth: 0.7,
    heavyRise: 0.85,
  },

  /** Contratos de la conservera: mejillón pequeño, cantidad cerrada, prima si llegas a tiempo. */
  contract: {
    sizeFrom: 5,
    sizeTo: 8,
    kg: [3000, 6500],
    /** Meses de plazo, contando el actual. */
    months: [2, 4],
    /** Prima por kg al completarlo, €, además del precio normal. */
    bonus: [0.2, 1.2],
  },

  storm: {
    /** Aviso y duración, s. */
    warning: 38,
    duration: 14,
    /** Parte de las cuerdas que se sueltan sin reforzar: en la boca y en el fondo de la ría. */
    lossMouth: 0.45,
    lossInner: 0.2,
    reinforceCost: 200,
    beats: 4,
    /** Lo que protege un refuerzo hecho fatal. */
    minHold: 0.4,
    speedFactor: 0.7,
  },
  /** Mala mar: cuánto bailan las marcas de cada tarea. */
  rough: { beat: 0.16, cut: 0.06, lift: 0.06 },

  /** Mes (desde 0) en que aparece cada novedad: nunca dos en el mismo. */
  unlock: { sow: 1, split: 2, upgrades: 3, contracts: 4, jobs: 5, storm: 6, crew: 7, tide: 8, sample: 9, analysis: 10, glut: 11 },

  tide: {
    /** Episodios de verdad y falsas alarmas por partida. */
    real: [2, 3],
    falseAlarms: [1, 2],
    /** Probabilidad que se anuncia: entre estos dos valores. */
    chance: [0.3, 0.85],
    /** Aviso antes de que entre el frente, s. */
    warning: [20, 30],
    /** De la boca al fondo, s, si llega. */
    advance: [30, 40],
    hold: 5,
    /** Retirada desde el fondo hasta la boca, s. */
    retreat: 25,
    /** Cierre de cada polígono, s. Reabre siempre después de irse el agua roja. */
    closure: [45, 75],
    reopenAfter: 5,
    /** Hasta dónde llega el frente, en x del mapa: de la boca a pasar el fondo. */
    reach: [-5, 14],
    /** Cosechado menos de esto antes del cierre, puede llevar toxina, s. */
    toxicLead: 22,
    /** Separación entre avisos, s: tras uno de verdad y tras uno falso. */
    gapReal: [82, 92],
    gapFalse: [42, 50],
  },
  analysis: {
    /** Rechazo = 1 - (1 - parte contaminada)^exponente, con este tope. */
    exponent: 2,
    max: 0.95,
    /** Umbrales de riesgo medio y alto que ve quien juega. */
    medium: 0.15,
    high: 0.45,
  },
  /** `faster`: con muestra tomada en el aviso, el cierre de tus polígonos dura esta parte, sin reabrir nunca con agua roja. */
  sample: { cost: 300, seconds: 2, faster: 0.35, accuracy: 0.92 },

  start: { money: 500, ready: 8, half: 1 },

  upgrades: {
    motor: { cost: 3000, speed: 1.3 },
    hold: { cost: 4000, hold: 9000 },
    /** Precio de la cuarta, quinta y sexta batea. */
    raft: { costs: [6000, 8000, 10000] },
    /** La grúa iza varias cuerdas de cada tirón, la zona verde deja de encoger y apura mejor cada cuerda: kilos de más. */
    crane: { cost: 1500, ropes: 2, gain: 0.1 },
    /** El marinero hace parte de todas tus tareas y ensancha los aciertos de la que elijas; en puerto se le cambia gratis. */
    crew: { cost: 900, ease: 1.7, /** Una cuerda más por tirón, y estos golpes menos en lo demás. */ ropes: 1, sow: 2, split: 1, reinforce: 2 },
  },

  /** Rangos por resultado final, de menos a más. */
  ranks: [
    { min: -1e9, name: 'Turista con chaleco' },
    { min: 12000, name: 'Grumete de secano' },
    { min: 25000, name: 'Mariñeiro de domingo' },
    { min: 40000, name: 'Patrón con criterio' },
    { min: 53000, name: 'Autoridade da batea' },
    { min: 65000, name: 'Lenda da ría' },
  ],

  debug: {
    /** Multiplicadores de tiempo que recorre la tecla T. */
    speeds: [1, 3, 8],
  },
} as const;
