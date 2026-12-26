# Bateas

Tres bateas, un barco y dieciocho meses en la ría de Vigo. Juego 3D de navegador, en español y con retranca. Una campaña dura unos 15 minutos.

![Portada](docs/capturas/portada.jpg)

| Navegar | Cosechar |
| :-: | :-: |
| ![Navegar](docs/capturas/navegar.jpg) | ![Cosechar](docs/capturas/cosechar.jpg) |

| Tu barco | En el móvil | Tarjeta para compartir |
| :-: | :-: | :-: |
| ![Tu barco](docs/capturas/tu-barco.jpg) | ![En el móvil](docs/capturas/movil.jpg) | ![Tarjeta](docs/capturas/tarjeta.jpg) |

| Marea roja | Temporal |
| :-: | :-: |
| ![Marea roja](docs/capturas/marea-roja.jpg) | ![Temporal](docs/capturas/temporal.jpg) |

| Final de campaña | Las banderas |
| :-: | :-: |
| ![Final](docs/capturas/final.jpg) | ![Banderas](docs/capturas/banderas.jpg) |

![El año en la ría: verano, San Xoán, verbena, ardora, orballo y Navidad](docs/capturas/ria-viva.jpg)

> **Datos inventados.** Mareas rojas, cierres, precios y contratos son del juego. No sirve para saber si una zona está abierta. Lo que sí es real está en el Caderno, con su fuente.

## Cómo se juega

Siembra, desdobla, cosecha y vende. Obdulia te lo va contando, y siempre hay un objetivo a la vista.

| | Ordenador | Móvil |
| :-- | :-- | :-- |
| Navegar | WASD o flechas | Joystick: apoya el dedo abajo a la izquierda |
| Amarrar y trabajar | Espacio | Botón amarillo; en las tareas, toca donde quieras |
| Bodega | B | Botón de la caja |
| Pausa | P | Botón de pausa |
| Sonido, texto y movimiento | M para callar; el resto, en Opciones | En Opciones |
| Menús | Flechas y Espacio, números o ratón | Toca |

- El reloj se para en puerto, al amarrar y mientras habla Obdulia.
- Hay 42 banderas para el barco: las de las comunidades, Ceuta y Melilla, y veintiuna frikis. Once se ganan jugando.
- **El año pasa.** La campaña va de marzo a agosto del año siguiente, y cada mes tiene su día y su noche. Verano, San Xoán, verbenas, orballo y Navidad son decorado: no cambian precios, mareas ni navegación.
- **Tres volúmenes** en Opciones: efectos, mar y motor, y la ría (puerto, campanas, lluvia, grillos).
- La campaña se guarda sola en el navegador donde juegas, con un aviso pequeño cada vez. Para irte, «Guardar y salir» en la pausa; para volver, «Continuar» en la portada. Si sales a media tarea, vuelves a justo antes de empezarla.
- **Compartir** está en la pausa, en puerto y en el resumen final: X, WhatsApp, LinkedIn, descargar la imagen o copiar el enlace. El juego nunca publica nada: abre la red con el texto puesto y decides tú.
- **Reto:** desde Compartir sale un enlace para jugar la misma campaña, con los mismos precios, mareas, temporales y encargos de vecinas, navegues por donde navegues. No hay servidor, así que nadie certifica el resultado: es entre amigos.

## Arrancarlo

Hace falta Node 22.12 o posterior.

```sh
npm install
npm run dev        # http://localhost:5173
```

Desde el teléfono, en la misma wifi:

```sh
npm run movil      # abre en el teléfono la dirección «Network» que salga
```

Por wifi la página va sin https, así que el menú de compartir del teléfono no aparece: quedan descargar la imagen y copiar el enlace.

| Orden | Para qué |
| :-- | :-- |
| `npm test` | Pruebas de reglas, guardado, retos y Caderno |
| `npm run build` | Comprueba tipos y compila en `dist` |
| `npm run preview` | Sirve `dist` con las mismas cabeceras que Vercel |
| `npm run bots` | Compara cinco estrategias en 200 partidas |

Con `?seed=7` en la dirección se juega siempre la misma campaña. En desarrollo, o con `?debug`, la T acelera el tiempo; así no hay récord ni reto.

## Publicarlo en Vercel

Está preparado, pero **no publicado**. `vercel.json` lleva la compilación y las cabeceras de seguridad. La dirección pública se pone en un solo sitio, `SITE` en `src/site.ts`: la usan los retos, los botones de compartir y la imagen de vista previa. Vacía, los enlaces llevan la dirección en la que esté abierto el juego.

## Por dentro

- `src/sim`: las reglas, sin pantalla ni 3D. Con la misma semilla y las mismas órdenes sale siempre lo mismo.
- `src/render`: la ría, el barco y la escena submarina, con Three.js.
  El calendario y las sorpresas salen de `src/render/year.ts`, con un azar aparte que no toca la partida.
- `src/ui`: paneles, menús, textos, Caderno, final y tarjetas. Las banderas frikis se dibujan en `src/flagart.ts`.
- `src/config.ts`: todos los números de equilibrio.
- `src/version.ts`: versión de las reglas. Si cambian, hay que subirla para que los retos y guardados antiguos avisen; un test lo recuerda.
- `docs`: [fuentes](docs/fuentes.md), [números de equilibrio](docs/numeros.md) y [pendientes](docs/pulido.md).

## Créditos

- Costa y posición de villas y aldeas: © los colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), con licencia ODbL. Posiciones de polígonos y bateas, orientativas.
- [Three.js](https://threejs.org) (MIT) y la letra [Overpass](https://overpassfont.org) (OFL). Textos completos en [licencias.txt](public/licencias.txt).
- Banderas autonómicas: Wikimedia Commons, con autoría y licencia de cada una en [fuentes](docs/fuentes.md#banderas) y en los créditos del juego.
- Sin relación con el Consello Regulador, la Xunta ni el Intecmar.
