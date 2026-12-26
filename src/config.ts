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
  },

  raft: {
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
    /** Al final, el mejillón del agua vale hasta esta parte de su precio, en proporción a la talla. */
    finalWaterFactor: 0.5,
  },

  sow: { beats: 8, interval: 0.62, lead: 1.1, perfect: 0.09, miss: 0.26 },
  split: { ropes: 3, sweep: 1.9, pause: 0.45, perfect: 0.025, miss: 0.14 },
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
  },

  moor: {
    /** Distancia a la batea y al muelle para poder amarrar. */
    raftReach: 0.3,
    portReach: 0.5,
  },

  jobs: {
    /** Encargos de vecinas abiertos a la vez y lo que tarda en salir otro. */
    open: 3,
    respawnSeconds: 5,
    lifeMonths: 3,
    pay: { sow: 300, split: 400, harvest: 500 },
    /** Cuerdas que iza cada encargo de cosecha. */
    ropes: 4,
    /** Parte del jornal que cobras aunque lo hagas fatal. */
    minPay: 0.4,
  },

  start: { money: 500, ready: 8, half: 1 },

  upgrades: {
    motor: { cost: 3000, speed: 1.3 },
    hold: { cost: 4000, hold: 9000 },
    /** Precio de la cuarta, quinta y sexta batea. */
    raft: { costs: [6000, 8000, 10000] },
  },

  /** Rangos por resultado final, de menos a más. */
  ranks: [
    { min: -1e9, name: 'Turista con chaleco' },
    { min: 12000, name: 'Grumete de secano' },
    { min: 28000, name: 'Mariñeiro de domingo' },
    { min: 45000, name: 'Patrón con criterio' },
    { min: 65000, name: 'Autoridade da batea' },
    { min: 85000, name: 'Lenda da ría' },
  ],

  debug: {
    /** Multiplicadores de tiempo que recorre la tecla T. */
    speeds: [1, 3, 8],
  },
} as const;
