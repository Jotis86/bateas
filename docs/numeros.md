# Números de equilibrio

Cinco bots, las mismas 200 semillas para todos (50001 a 50200), con las reglas de la fase 2B. Se repite con `npm run bots 200 "" 50001`.

## Ratos muertos

En segundos: media / peor caso de las 200 partidas. Primero en lista y luego en tabla.

- **Siempre a los 5:** sin tarea útil 11,6 / 22,9; sin tarea propia 11,6 / 24,9; entre tareas 38,8 / 71,6
- **Siempre a los 8:** sin tarea útil 11,4 / 20,8; sin tarea propia 11,4 / 20,8; entre tareas 54,4 / 88,6
- **Solo contratos:** sin tarea útil 12,0 / 41,4; sin tarea propia 14,4 / 42,8; entre tareas 37,6 / 92,1
- **A los 8 con avisos:** sin tarea útil 11,4 / 23,2; sin tarea propia 11,5 / 26,9; entre tareas 53,6 / 83,2
- **Mixto:** sin tarea útil 13,5 / 34,5; sin tarea propia 14,8 / 38,4; entre tareas 46,3 / 71,6

| Bot | Sin tarea útil | Sin tarea propia | Entre tareas |
| :-- | :-- | :-- | :-- |
| Siempre a los 5 | 11,6 / 22,9 | 11,6 / 24,9 | 38,8 / 71,6 |
| Siempre a los 8 | 11,4 / 20,8 | 11,4 / 20,8 | 54,4 / 88,6 |
| Solo contratos | 12,0 / 41,4 | 14,4 / 42,8 | 37,6 / 92,1 |
| A los 8 con avisos | 11,4 / 23,2 | 11,5 / 26,9 | 53,6 / 83,2 |
| Mixto | 13,5 / 34,5 | 14,8 / 38,4 | 46,3 / 71,6 |

- **Sin tarea útil:** no hay nada que hacer, ni tuyo ni de las vecinas.
- **Sin tarea propia:** sólo quedan jornales.
- **Entre tareas:** desde que acabas una hasta que empiezas otra, navegación incluida.

## Dinero

- **Siempre a los 5:** 28.080 €
- **Siempre a los 8:** 34.404 €
- **Solo contratos:** 32.892 €
- **A los 8 con avisos:** 46.402 €
- **Mixto:** 47.054 €

En 1.000 semillas más (60001 a 61000), el mixto gana a «A los 8 con avisos» por 875 € (± 477).
