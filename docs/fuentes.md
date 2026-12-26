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
- **Relieve y puente.** Siguen la maqueta: montes generados, no topografía real. Las Cíes, el monte do Castro y A Guía se han levantado para que se reconozcan.
- **Villas.** Ver el apartado siguiente.
- **Bajo el agua.** Tamaños y colores de la maqueta, exagerados para que se vean. Las manchas que preceden a la marea son un recurso visual, no una señal real.

## Ciudades y pueblos

Posiciones consultadas el 26-12-2026 en OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL) a través de Overpass; el número es el del elemento y se abre en `openstreetmap.org/node/…` o `/way/…`. La costa del juego está simplificada a 100 m, así que lo que caía en el agua o en el borde se ha corrido a tierra lo justo (`ashore` en `src/render/plan.ts`).

| Sitio | Longitud, latitud | Elemento |
| :-- | :-- | :-- |
| Monte do Castro, fortaleza | −8.7264, 42.2321 | nodo 14170005790 |
| O Berbés (barrio) | −8.7289, 42.2375 | nodo 11227405548 |
| Concatedral de Santa María | −8.7260, 42.2393 | vía 331603083 |
| Igrexa de Santiago de Vigo | −8.7180, 42.2368 | vía 186353302 |
| A Guía, capilla | −8.7018, 42.2555 | vía 714793887 |
| Bouzas; San Miguel de Bouzas | −8.7543, 42.2240; −8.7534, 42.2265 | nodo 2476531682; vía 136230046 |
| Astillero de Bouzas; astillero de Teis | −8.7447, 42.2269; −8.7044, 42.2506 | vías 197443593 y 497652408 |
| Terminal de contenedores; terminal ro-ro | −8.7088, 42.2473; −8.7521, 42.2304 | relaciones 13456267 y 13473990 |
| Praia de Samil | −8.7777, 42.2112 | vía 31771769 |
| Cangas; colexiata; praia de Rodeira | −8.7796, 42.2647; −8.7848, 42.2644; −8.7711, 42.2614 | nodo 247711726; vías 177595689 y 107686353 |
| Moaña; Virxe do Carme; San Xoán de Tirán; praia | −8.7357, 42.2817; −8.7350, 42.2854; −8.7478, 42.2693; −8.7337, 42.2847 | nodo 1263362733; vías 293206281 y 282419062; nodo 11556241958 |
| Redondela, viaducto de Madrid | de −8.6121, 42.2826 a −8.6098, 42.2802 | vía 163436310 |
| Redondela, viaducto de Pontevedra | de −8.6109, 42.2854 a −8.6076, 42.2867 | vía 30650357 |
| Baiona; colexiata; Monterreal (Monte do Boi) | −8.8502, 42.1195; −8.8505, 42.1180; −8.8493, 42.1249 | nodo 276090989; vías 164368369 y 46484854 |
| Illa de San Simón; Santo Antón | −8.6286, 42.3075; −8.6296, 42.3095 | nodos 1657925199 y 1657925198 |
| Faro de Cíes (Monte Faro) | −8.9149, 42.2141 | vía 423821606 |
| Aldeas | 293 lugares, en `src/render/hamlets.ts` | `place=hamlet` y `village` |

**Cómo son.** El viaducto de Madrid, de 1876, tiene un tramo central metálico sobre cuatro pilares de piedra y ya no se usa [8]. El de Pontevedra, de 1884, tiene pilares metálicos en el centro, accesos de sillería y sigue en servicio [9], [10]. Un puente une San Simón y Santo Antón [11].

**Inventado o cambiado:**

- Casas, calles, alturas, colores, árboles, coches, barcos, grúas y gaviotas son decorado: ningún edificio copia uno real, salvo por su sitio y su tipo.
- Las iglesias, la fortaleza, la capilla, los astilleros y el faro son formas genéricas, no maquetas fieles.
- Los viaductos se dibujan unas tres veces más largos y mucho más altos de la cuenta, para que asomen sobre los tejados. El número de pilares del de Pontevedra es inventado.
- El faro de Cíes va en el punto más alto a menos de 500 m de su posición, porque el relieve no es el real.
- **San Simón es maciza, pero simplificada.** No está en la costa del juego, así que va aparte: las dos islas y el puente son un solo bloque, y por debajo del puente no se pasa. Está corrida unos 200 m al sureste para que quepa el barco por los dos lados.
- El pueblo pegado al muelle de Moaña está en Tirán, donde el juego tiene el puerto; el centro de Moaña queda más al fondo, en su sitio.

## La ría viva

Todo este apartado es decorado y no sale de ninguna fuente. No cambia reglas, precios ni mareas.

- **Calendario.** Que la campaña empiece en marzo, y que cada mes tenga un solo día con su noche, es cosa del juego. El tiempo que hace cada mes es orientativo, no datos de clima.
- **Fiestas.** Hogueras, verbena, fuegos, noria y árbol no copian ninguno real. Tampoco sus fechas exactas ni sus sitios.
- **Tráfico.** Las rutas del barco de pasaje, los pesqueros, el crucero y el mercante son inventadas, sin horarios ni navieras.
- **Faros.** El ritmo y el alcance de los haces son inventados: no sirven para navegar. El de A Guía también es decorado.
- **Tren.** Pasa sólo por el viaducto que sigue en servicio. El modelo es genérico.
- **Ardora.** La estela azul es un recurso visual. En el juego no tiene relación con la marea roja ni avisa de nada.
- **Arroaces, cormoranes y peces.** Tamaños exagerados para que se vean; dónde y cuándo salen es azar.

## Caderno

Las doce fichas (`src/ui/notebook.ts`) usan sólo lo que figura arriba, cada una con su enlace. Un test comprueba que toda fuente citada en el juego está en este documento. No hay ficha de temporales, vecinas ni conservera porque no se ha contrastado nada sobre ellos.

## Banderas

Consultadas el 26-12-2026. Cada bandera autonómica se ha comparado con lo que dice su estatuto en el BOE: colores, orden de las franjas y figuras. Las imágenes son de Wikimedia Commons, pasadas de SVG a WebP de 240 px de alto; las que llevan licencia CC BY-SA conservan esa misma licencia.

| Bandera | Norma leída | Archivo | Autoría | Licencia |
| :-- | :-- | :-- | :-- | :-- |
| Andalucía | [BOE-A-2007-5825](https://www.boe.es/buscar/act.php?id=BOE-A-2007-5825) | [Flag of Andalucía.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Andaluc%C3%ADa.svg) | Miguillen | CC BY-SA 4.0 |
| Aragón | [BOE-A-2007-8444](https://www.boe.es/buscar/act.php?id=BOE-A-2007-8444) | [Flag of Aragon.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Aragon.svg) | Willtron | CC BY-SA 3.0 |
| Asturias | [BOE-A-1982-634](https://www.boe.es/buscar/act.php?id=BOE-A-1982-634) | [Flag of Asturias.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Asturias.svg) | Banderas | Dominio público |
| Canarias | [BOE-A-2018-15138](https://www.boe.es/buscar/act.php?id=BOE-A-2018-15138) | [Flag of the Canary Islands.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Canary_Islands.svg) | Zirland | Dominio público |
| Cantabria | [BOE-A-1982-635](https://www.boe.es/buscar/act.php?id=BOE-A-1982-635) | [Flag of Cantabria (Official).svg](https://commons.wikimedia.org/wiki/File:Flag_of_Cantabria_%28Official%29.svg) | Miguillen | CC BY-SA 2.5 |
| Castilla-La Mancha | [BOE-A-1982-20820](https://www.boe.es/buscar/act.php?id=BOE-A-1982-20820) | [Flag of Castile-La Mancha.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Castile-La_Mancha.svg) | Xinese-v | Dominio público |
| Castilla y León | [BOE-A-2007-20635](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20635) | [Flag of Castile and León.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Castile_and_Le%C3%B3n.svg) | Rastrojo | CC BY 3.0 |
| Cataluña | [BOE-A-2006-13087](https://www.boe.es/buscar/act.php?id=BOE-A-2006-13087) | [Flag of Catalonia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Catalonia.svg) | Motoroil | Dominio público |
| Ceuta | [BOE-A-1995-6358](https://www.boe.es/buscar/act.php?id=BOE-A-1995-6358) | [Flag of Ceuta.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Ceuta.svg) | Ulaidh | CC BY-SA 4.0 |
| Comunitat Valenciana | [BOE-A-1982-17235](https://www.boe.es/buscar/act.php?id=BOE-A-1982-17235) | [Flag of the Valencian Community (2x3).svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Valencian_Community_%282x3%29.svg) | Mutxamel | Dominio público |
| Extremadura | [BOE-A-2011-1638](https://www.boe.es/buscar/act.php?id=BOE-A-2011-1638) | [Flag of Extremadura, Spain (with coat of arms).svg](https://commons.wikimedia.org/wiki/File:Flag_of_Extremadura,_Spain_%28with_coat_of_arms%29.svg) | BetacommandBot (subida) | Dominio público |
| Galicia | [BOE-A-1981-9564](https://www.boe.es/buscar/act.php?id=BOE-A-1981-9564) | [Flag of Galicia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Galicia.svg) | Pedro A. Gracia Fajardo | Dominio público |
| Illes Balears | [BOE-A-2007-4233](https://www.boe.es/buscar/act.php?id=BOE-A-2007-4233) | [Flag of the Balearic Islands.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Balearic_Islands.svg) | Xavier Conde Rueda, Open Clip Art | CC0 |
| La Rioja | [BOE-A-1982-15030](https://www.boe.es/buscar/act.php?id=BOE-A-1982-15030) | [Flag of La Rioja (with coat of arms).svg](https://commons.wikimedia.org/wiki/File:Flag_of_La_Rioja_%28with_coat_of_arms%29.svg) | jynus | CC BY 2.5 |
| Madrid | [BOE-A-1983-6317](https://www.boe.es/buscar/act.php?id=BOE-A-1983-6317) | [Flag of the Community of Madrid.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Community_of_Madrid.svg) | Wikimedia Commons, varios | CC0 |
| Melilla | [BOE-A-1995-6359](https://www.boe.es/buscar/act.php?id=BOE-A-1995-6359) | [Flag of Melilla.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Melilla.svg) | SanchoPanzaXXI | CC BY-SA 3.0 |
| Murcia | [BOE-A-1982-15031](https://www.boe.es/buscar/act.php?id=BOE-A-1982-15031) | [Flag of the Region of Murcia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Region_of_Murcia.svg) | Open Clip Art | CC0 |
| Navarra | [BOE-A-1982-20824](https://www.boe.es/buscar/act.php?id=BOE-A-1982-20824) | [Flag of Navarre.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Navarre.svg) | Miguillen | Dominio público |
| País Vasco | [BOE-A-1979-30177](https://www.boe.es/buscar/act.php?id=BOE-A-1979-30177) | [Flag of the Basque Country.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Basque_Country.svg) | Daniele Schirmo (Frankie688) | CC BY-SA 2.5 |

**Dos archivos corregidos** para que cumplan la norma:

- **Aragón:** el archivo traía el escudo hacia el asta. El Estatuto y la [Ley 2/1984](https://www.boe.es/buscar/act.php?id=BOE-A-1984-10265) dicen que va en el centro.
- **Castilla-La Mancha:** el archivo era 3:2. El Estatuto la describe como dos cuadrados iguales, así que aquí es 2:1.

**Proporciones.** Comprobadas en su ley: Galicia ([Ley 5/1984](https://www.boe.es/buscar/act.php?id=BOE-A-1985-5019)), Asturias ([Ley 4/1990](https://www.boe.es/buscar/act.php?id=BOE-A-1991-3217)), Aragón y Castilla-La Mancha. Las demás son las del archivo: **no se ha encontrado la norma que las fija**. Tampoco la de los tonos exactos ni, en varias, la posición del escudo (Extremadura lo lleva hacia el asta en el archivo). En la Comunitat Valenciana hay versiones 3:2 y 2:1; se usa la 3:2.

**Escudos.** Van enteros, sin simplificar. En el barco apenas se distinguen; en el selector y en la tarjeta, sí.

**Frikis.** Las veintiuna son diseños originales dibujados en `src/flagart.ts`. España y arcoíris son franjas dibujadas en `src/flags.ts`; la de España va sin escudo.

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
8. Páxinas Galegas, *Viaducto de Madrid*: https://paxinasgalegas.es/fiestas/viaducto-de-madrid-redondela-21551.html
9. Páxinas Galegas, *Viaducto de Pontevedra*: https://www.paxinasgalegas.es/fiestas/viaducto-de-pontevedra-redondela-21597.html
10. Turismo Rías Baixas, *Viaductos de Redondela*: https://turismoriasbaixas.com/gl/node/3271
11. Wikipedia, *Island of San Simón*: https://en.wikipedia.org/wiki/Island_of_San_Sim%C3%B3n
