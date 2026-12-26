# Pendiente para una versión 2

El pulido de diciembre de 2026 arregló lo que se notaba jugando: contratos con peso, muestra, marinero y grúa que compensan, encargos iguales en los retos, rangos alcanzables, avisos que hacen cola, etiquetas cortas, mala mar visible bajo el agua y el precio de cosechar pronto a la vista. Queda esto.

## Reglas

- **Vender media bodega.** Ahora se vende todo lo que acepta el comprador. Con la depuradora saturada tendría sentido repartir.
- **Tirar por la borda.** Los bots casi nunca lo hacen porque suelen llevar un solo lote. Falta ver si las personas lo usan.
- **La muestra es un seguro.** Compensa de media, pero en casi la mitad de las partidas no se recupera lo que cuesta.

## Final de campaña

- **Mejor y peor decisión** son cuentas aproximadas. No miran lo que habría pasado de otra manera: por ejemplo, no puntúan escapar a tiempo de un cierre, ni el motor o la bodega.

## Sonido

- El volumen de la ría (lluvia, puerto, grillos, campanas) está ajustado midiendo la señal, no de oído.
- No hay música, sólo efectos y ambiente. Si se añade, necesita su propio volumen.

## Técnica

- Casi todo el peso del paquete es Three.js.
- El piloto del navegador gana menos que los bots en consola, porque decide menos veces por segundo. Sirve para comprobar que todo funciona, no para medir equilibrio.

## Banderas

- Falta encontrar la norma que fija las proporciones de quince de ellas: ver [fuentes](fuentes.md).

## Sin probar en aparato de verdad

- iPhone y Android reales: tacto, zonas seguras, teclado al escribir el nombre, temperatura y fps. WebKit y Firefox se han probado con Playwright, que no sustituye a un iPhone. Firefox sólo arranca ahí con carpeta de usuario y temporal propias (`HOME`, `CFFIXED_USER_HOME` y `TMPDIR`): es cosa del entorno, no del juego.
- El menú nativo de compartir: sólo existe en páginas https.
- El sonido, con oído crítico.
- Lector de pantalla, y gente que no conozca el juego.

## Retos

- El resultado que viaja en el enlace no se puede certificar sin servidor.
