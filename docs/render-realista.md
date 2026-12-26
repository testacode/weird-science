# Render realista

Cómo se ven los 18 labs desde el 2026-12-26 y cómo hacer que uno nuevo se vea igual. Las trampas están en `GOTCHAS.md`; los créditos de texturas y modelos, en `fuentes.md`.

## La idea

Cada lab es una maqueta sobre una mesada de nogal, fotografiada en un estudio. Los del espacio (luna, estaciones) flotan en negro, sin mesada. La física no cambia: todo esto vive en `escena.ts` y sus piezas, nunca en `model.ts`.

## Calidad gráfica

Hay dos niveles, a elección en la consola de cada lab (`selectorCalidad()`, guardado en localStorage como `ws-calidad`). Por defecto, Alta. Cambiarlo recarga la página.

| | Alta | Baja |
|---|---|---|
| Resolución | hasta 2× | 1× |
| Antialias del composer | 4 muestras | 2 muestras |
| Sombras y sombra de contacto (GTAO) | sí | no |
| Materiales, texturas y reflejos | iguales | iguales |

## Pasos para un lab nuevo

1. `crearEscenario(contenedor, { realista: true, bloom })`. Bloom bajo (0,06 a 0,4): el brillo no puede tapar la maqueta.
2. `iluminarEstudio(scene, renderer, { luz, alcance })`. Bajar `luz` si algo del lab brilla solo.
3. `crearMesada(grupo, { ancho, fondo })`: la tapa queda en y = 0 del grupo. Si la maqueta no mide ~11 unidades, pasar la misma `escala` a los tres.
4. `conSombra(objeto)` a todo lo macizo. Saltea solo el vidrio y lo translúcido.
5. `selectorCalidad()` en la consola, justo después de `interruptorPreguntas()`.
6. Encuadre en `scripts/posters.json` y `scripts/posters.sh <url> <slug>` para la portada.

## El kit (`src/escena/`)

| Archivo | Qué da |
|---|---|
| `estudio.ts` | luz de estudio (HDRI con tope en los focos), mesada, `conSombra` |
| `materiales.ts` | acero, latón, cobre, pintura, baquelita, `vidrioFino`, `cajaDeVidrio`, `etiqueta` (textura dibujada) |
| `pieza.ts` | `pieza(geometría, material, x, y, z)`, para instrumental de muchas partes |
| `naturaleza.ts` | `roca`, `aguaViva`, `magma`. El agua y el magma se mueven con `correr(dt)`, una vez por cuadro |
| `bocanadas.ts` | humo, nubes y vapor (o brasas, con `aditiva`) |
| `organos.ts` | carga de modelos anatómicos, `tejido` (húmedo, con `canto` para lo translúcido) y `deformable` |
| `astros.ts` | Tierra, Luna, Sol, atmósfera y estrellas |
| `ruido.ts` | ruido para shaders (`RUIDO_GLSL`) y para esculpir geometría (`ruido`) |
| `oclusion.ts` | sombra de contacto a media resolución, sobre la copia de GTAO en `src/vendor/gtao/` |

## Criterios

- **Que nada encandile:** el agua y el vidrio dejan ver lo de adentro. Se controla con `specularIntensity`, la rugosidad y olas bajas.
- **Los colores con significado no se tocan:** celeste, lima, magenta y ámbar valen lo mismo en la maqueta, el texto y el gráfico.
- **Vidrio con partículas adentro:** `vidrioFino`, no `transmission`, que las desenfoca.
- **Lo decorativo se declara** en "Qué es real y qué no" si alguien puede tomarlo por un dato.

## Rendimiento medido

En la Mac de desarrollo (1440 × 900, un navegador por vez) los labs dan 60 fps en Alta. En Baja, volcanes promedió 52 fps por un cuadro largo al cargar. Alta en una GPU modesta está sin medir.
