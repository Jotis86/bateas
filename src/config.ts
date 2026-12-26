// Todos los números de equilibrio del juego. Unidades: segundos reales, meses
// de juego, kilos, euros y "u" (unidades del mapa; la ría mide unas 34 u de ancho).
export const CONFIG = {
  time: {
    months: 12,
    secondsPerMonth: 30,
    /** Aviso de que se acaba la campaña. */
    finalWarning: 30,
    /** Paso fijo de la simulación. */
    step: 1 / 60,
  },

  boat: {
    /** Velocidad punta en vacío, u/s: cruzar la ría lleva unos 20 s. */
    maxSpeed: 1.35,
    /** Fracción de la velocidad que queda con la bodega llena. */
    fullLoadFactor: 0.6,
    /** Fracción de la velocidad entre bateas. */
    insideZoneFactor: 0.6,
    reverseFactor: 0.4,
    /** Respuesta del motor y frenada (1/s): menos = más inercia. */
    accel: 0.9,
    brakeWhenLifting: 4,
    /** Cuánto derrapa de lado (1/s): menos = más derrape. */
    lateralGrip: 2.6,
    turnRate: 2.1,
    /** Giro mínimo parado, para poder salir siempre de la costa. */
    minTurnFactor: 0.45,
    radius: 0.08,
    /** Bodega, kg. */
    hold: 12000,
  },

  mussel: {
    maxAge: 17,
    minSellAge: 8,
    ropesPerZone: 6,
    /** Kilos de una cuerda con la edad máxima. */
    ropeKgMax: 1800,
    kgExponent: 1.1,
    /** Precio base €/kg con la talla mínima y con la máxima. */
    priceMin: 0.45,
    priceMax: 1.2,
    /** Las edades iniciales se reparten entre estos dos valores. */
    startAgeMin: 1,
    startAgeMax: 14,
  },

  lift: {
    /** Distancia al borde del polígono desde la que se puede izar. */
    reach: 0.25,
    /** Segundos que tarda el marcador en llegar arriba. */
    riseSeconds: 1.25,
    /** Zona buena: ancho y límites de su centro (0 a 1). */
    goodWidth: 0.17,
    goodCenterMin: 0.6,
    goodCenterMax: 0.86,
    /** Si sueltas antes de esto no pasa nada: toque accidental. */
    cancelBelow: 0.12,
    /** Parte de la cuerda que se salva al fallar por poco y al fallar por mucho. */
    keepBest: 0.8,
    keepWorst: 0.3,
    /** Error (0 a 1) a partir del cual se salva sólo keepWorst. */
    worstError: 0.45,
    cooldown: 0.3,
  },

  port: {
    reach: 0.5,
    /** Cada mes, cada puerto multiplica el precio base por algo entre estos dos. */
    factorMin: 0.7,
    factorMax: 1.3,
  },

  /** Rangos por dinero ganado, de menos a más. */
  ranks: [
    { min: 0, name: 'Turista con chaleco' },
    { min: 15000, name: 'Grumete de secano' },
    { min: 35000, name: 'Mariñeiro de domingo' },
    { min: 60000, name: 'Patrón con criterio' },
    { min: 90000, name: 'Rei da batea' },
    { min: 125000, name: 'Lenda da ría' },
  ],

  debug: {
    /** Multiplicadores de tiempo que recorre la tecla T. */
    speeds: [1, 3, 8],
  },
} as const;
