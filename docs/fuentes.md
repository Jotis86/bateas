# Fuentes

Consultadas el 26-12-2026. Sólo figura lo que se ha abierto y leído en el documento original.
Regla: lo que no se pueda comprobar no lo afirma Obdulia ni el Caderno.

## Datos reales que usa el juego

| Lo que se dice | Lo que dice la fuente | Fuente |
|---|---|---|
| Una batea es una balsa de madera que flota y de la que cuelgan cuerdas | Flotadores que soportan un emparrillado de madera de eucalipto, más o menos rectangular, al que se atan las cuerdas | [1], [2] |
| Cuerdas de hasta 12 m, 500 como máximo por batea | Máximo de 500 cuerdas de engorde, 12 m de longitud máxima y 6.000 m en total | [3] |
| Nadie le echa de comer; filtra hasta 8 litros por hora | No se usa pienso; filtra fitoplancton, hasta ocho litros de agua por hora | [2] |
| De cría a plato, unos 17 meses | Media de unos 17 meses: 5 de semilla y 12 de desdoble, con mucha variación | [1] |
| La cría se ata con una red fina que se deshace | La semilla, de 1-2 cm, se sujeta con una red fina biodegradable hasta que se agarra con el biso | [2] |
| La cría se pega sola a los colectores | La semilla se saca de las rocas o de colectores (restos de redes o cuerdas) que se cuelgan en las bateas entre marzo y mayo | [1] |
| Sin desdoblar crecen despacio y se sueltan | En cuerdas muy cargadas el crecimiento se hace muy lento; el desdoble evita desprendimientos | [1], [2] |
| De una cuerda salen tres | Entre 2 y 4 cuerdas de desdoble por cada una de semilla, 3 de media | [1] |
| La depuradora lo limpia en agua de mar y lo vende fresco | Debe depurarse con agua de mar de las rías y pasar por un centro de depuración o expedición | [1] |

## Simplificado o inventado para el juego

- **Plazos.** El desdoble real llega a los 4-6 meses [2] y la cosecha, un año después. En el juego: desdoble en los meses 2-3 y mejor momento a los 8-9.
- **Calendario.** En la realidad la semilla se coloca sobre todo de noviembre a marzo y se desdobla de junio a octubre [1]. En el juego se puede hacer en cualquier mes.
- **Cantidades.** Ocho cuerdas por batea y kilos inventados. Una cuerda real da entre 100 y 200 kg [1].
- **Compradores.** Los precios, las tallas mínimas y que la conservera pague menos son reglas del juego: no se han contrastado.
- **Vecinas, jornales, fiado y mejoras.** Inventados. Obdulia también.
- **Mapa.** La costa es de OpenStreetMap. La posición de los polígonos es orientativa y cinco se han corrido un poco para que el barco pase: Redondela A, Redondela C, Vigo A, Cangas C y Cangas E.

## Fase 2B: imprevistos

| En el juego | Lo publicado | Fuente |
| --- | --- | --- |
| Las microalgas con toxina cierran polígonos, y se reabren con análisis limpios | El Intecmar vigila las biotoxinas por zonas y con ese control se establecen cierres y reaperturas | [4], [5] |
| La boca se cierra más que el fondo | Entre 1998 y 2020, los polígonos más exteriores de cada ría tuvieron más días de cierre | [5] |
| Un aviso no es una certeza | La norma distingue un estado con especies tóxicas en el agua y sin toxicidad en el mejillón | [6] |

**Inventado:** los porcentajes, tiempos y alcance de cada marea; que la muestra la tome quien juega (la toma el sistema oficial de control) y que adelante la reapertura; que el mejillón crecido se desprenda durante un cierre; el análisis de la carga en puerto y su probabilidad; que las primeras mareas no dejen toxina a bordo; las cuerdas que suelta un temporal y que en la boca se pierdan más; los contratos, las primas y la depuradora que se satura; y la entresaca (que las cuerdas que quedan engorden más). El agua roja es un recurso visual: ni toda marea tóxica se ve ni toda agua teñida es tóxica, pero esto último **no se ha contrastado** y no debe decirse en el juego sin fuente.

El juego no sirve para saber si una zona está abierta. La ría de Vigo-Baiona tiene 13 polígonos y 498 bateas [2]; el mapa usa 12.

## Fase 3A: aspecto

- **Barco.** El casco verde o rojo con franja blanca, los neumáticos de defensa, los trajes naranjas y la grúa que coloca e iza las cuerdas salen de las fotos y el texto de [7]. Las proporciones están simplificadas.
- **Cuerdas colectoras.** Que la cría se recoja también en cuerdas colectoras aparece en [7]. Cuánta sale y cuánto ahorra es inventado.
- **Relieve, villas y puente.** Siguen la maqueta: montes generados, no topografía real. Las Cíes se han levantado para que se reconozcan.
- **Bajo el agua.** Tamaños y colores de la maqueta, exagerados para que se vean. Las manchas que preceden a la marea son un recurso visual, no una señal real.

## Caderno

Las doce fichas (`src/ui/notebook.ts`) usan sólo lo que figura arriba, cada una con su enlace. Un test comprueba que toda fuente citada en el juego está en este documento. No hay ficha de temporales, vecinas ni conservera porque no se ha contrastado nada sobre ellos.

## Referencias

1. Consello Regulador, *Pliego de condiciones DOP Mexillón de Galicia (2006V2020)*: https://mexillondegalicia.org/wp-content/uploads/2024/12/PLIEGO-DE-CONDICIONES-2006V2020.pdf
2. Consello Regulador, *About Galicia Mussel*: https://mexillondegalicia.org/en/about-galicia-mussel/
3. Xunta de Galicia, *Decreto 174/2002* (DOG 97, 22-05-2002), artículo 35: https://www.xunta.gal/dog/Publicados/2002/20020522/Anuncio8072_es.html
   No se ha comprobado si hay cambios posteriores.
4. Xunta de Galicia, reapertura de polígonos en la ría de Vigo: https://www.xunta.gal/es/notas-de-prensa/-/nova/019269/mar-autoriza-reapertura-los-primeros-poligonos-bateeros-mejillon-ria-vigo
5. Xunta de Galicia, *Galicia realiza 10.000 análisis anuales de biotoxinas*: https://www.xunta.gal/es/hemeroteca/-/nova/130476/galicia-realiza-10-000-analisis-anuales-biotoxinas-que-garantizan-venta-consumo
6. Xunta de Galicia, *Orden de 14 de noviembre de 1995* (DOG 221, 17-11-1995), planes A y B: https://www.xunta.gal/dog/Publicados/1995/19951117/AnuncioAB56_es.html
   No se ha comprobado si sigue vigente.
7. ISSGA (Xunta de Galicia), *Folla de prevención 6* (marzo de 2009): https://issga.xunta.gal/sites/default/files/biblioteca/documentos/folla-de-prevencion-6.pdf
