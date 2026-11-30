# Banco de preguntas de las rondas en vivo

Convierte los Word del equipo académico en `src/lib/questionBank.json` (lo que
lee el editor de ruta) y en las imágenes de `public/preguntas/`.

```bash
pip install pillow openpyxl             # una sola vez
python scripts/banco-preguntas/build.py # Word (+ rejilla) → banco + imágenes
node scripts/build-temas.mjs            # banco → temas de la clase en vivo
node scripts/build-rondas.mjs           # banco → migraciones nuevas de rondas
node scripts/test-migraciones/run-rondas.mjs   # probar la migración antes de correrla
node scripts/test-migraciones/run-rondas-matematicas-0089.mjs   # 0089 (Matemáticas)
```

## Fuente

`scripts/data/banco-preguntas/`: `matematicas.docx`, `lectura-critica.docx`,
`ciencias-naturales.docx` (biología, química y física en un solo documento, en
dos partes) y `sociales.docx`. Las claves salen de las tablas de respuestas de
cada documento (en Matemáticas, de la línea «Clave:» de cada pregunta).
`scripts/data/rejillas-ceinfes-2022.xlsx`: rejilla CEINFES por área (hoy solo se
usa la hoja Matemáticas).

## Ampliación 2026 y Guía Saber 11

`scripts/data/banco-preguntas/ampliacion-2026/` trae 9 documentos más (245
preguntas de Lectura, Ciencias y Sociales), parseados y corregidos en
`ampliacion.py`. `guia_mapeo.py` asocia cada una de esas preguntas (las de
Matemáticas las asocia `matematicas.py`) con una evidencia de la Guía de orientación Saber
11.° 2026-1 (criterio editorial, a revisar por el equipo académico). Las rondas
predeterminadas cumplen la distribución por competencias (`equilibrar` en
`curate.py`; ver `src/lib/saberGuide.js` y CLAUDE.md §14). Una pregunta nueva sin
evidencia hace fallar el script a propósito.

## Qué hace cada paso

| Script | Qué hace |
|---|---|
| `dump.py` | Vuelca el .docx a texto: listas, tablas, imágenes y ecuaciones (OMML → texto lineal). Con `--marks` conserva exponentes y subíndices (solo Matemáticas). |
| `matematicas.py` | Banco de Matemáticas completo: Word + rejilla → preguntas, imágenes, textos de apoyo, rondas y `src/lib/rejillaMatematicas.json`. |
| `parse.py` | Separa pregunta por pregunta, opciones, clave, justificación y los textos de lectura compartidos. |
| `curate.py` | Lo editorial: correcciones de transcripción, **pistas** (las escribe el script, una por pregunta), explicaciones de Ciencias parte 1, preguntas a revisar, dificultad, tiempos y rondas predeterminadas. |

## Decisiones que conviene saber

- **Dificultad al azar (provisional).** El equipo académico aún no la definió:
  `curate.py` la asigna con semilla fija (`random.Random(2026)`), así que
  regenerar no la baraja de nuevo. Cuando llegue la real, ponerla por id en
  `curate.py` en vez del azar.
- **Preguntas corregidas respecto al Word** (en `FIX`, con un comentario cada
  una): bio-05 (“depredación” → mimetismo engañoso) y qui-10 (dos respuestas
  posibles: mercurio → hierro y datos reales del cloro). En fis-21 se quitó la
  imagen porque dibujaba la desviación al revés de la clave. Si aparece otra pregunta dudosa, `REVIEW` la deja
  en el banco con "⚠️ Revisar" y fuera de las rondas predeterminadas.
- **Ids estables** (`mat-01`, `lec-37`…): son el id de la pregunta dentro del
  módulo. Cambiar el orden del Word cambia los ids — si ya hay rondas en uso,
  agregar las preguntas nuevas al final.
- **Lectura**: cada pregunta lleva su texto copiado (`passage`), porque en el
  módulo las preguntas se eligen sueltas.
- **Matemáticas** (`matematicas.docx`, nov 2026: «Preguntas de dificultad media
  o alta», 229 preguntas de los productos CEINFES; reemplazó a todo el banco
  anterior `mate-NN`). Lo arma `matematicas.py` (ver su docstring):
  - Se **omiten la 144, la 202 y la 209** y se corre la numeración: ids
    `mt-001`…`mt-226` (la 145 del Word es `mt-144`). Prefijo nuevo a propósito:
    el análisis de ítems agrupa por id.
  - Cada pregunta se cruza con su fila de la rejilla por el número original del
    Word; el script falla si no coinciden el ID Nebulosa, la clave o la competencia.
  - Dificultad real (Media/Difícil); pista = «Tarea» de la rejilla (6 filas sin
    tarea tienen pista escrita en `PISTAS`); explicación = componente, tema y
    qué evalúa; evidencia de la guía elegida por `evidencia_guia` (editorial).
  - Correcciones en `FIX_TEXT` (fórmulas con ∑ escrito como texto, la tabla de
    aportes de la 191 que en el Word era solo un enlace) y `ENUNCIADO` (la 6 y
    la 21 traían el enunciado como imagen de texto: se transcribe).
  - π en imagen dentro del texto → «π». Imagen con texto antes y después →
    `imagePosition: 'between'` + `questionAfter`. Varias figuras → markup
    `![Figura N](/preguntas/…)` en el enunciado. Tablas dentro de una opción →
    «Columna: valor; …». Los 4 pares con «texto compartido» → `mtp-01..04`.
  - Rondas (`elegir_rondas`): primera = 10 de dificultad media, final = 10
    difíciles, 4/4/2 por competencia, repartiendo los tres componentes y sin las
    de texto compartido. Las cambia en la BD `0089_rondas_matematicas_banco_rejilla.sql`.
  - Las imágenes se publican como `public/preguntas/matematicas/mt-NNN*.jpg`; las
    de los bancos anteriores se conservan (rondas ya guardadas las usan).
- **Migraciones ya aplicadas no se reescriben**: `build-rondas.mjs` solo
  escribe 0075/0078/0080/0084/0089 si no existen (`--force` para regenerarlas). Un cambio
  del banco después de aplicarlas va en una migración nueva.
- **Ciencias Sociales** (`sociales.docx`, 49 preguntas) trae la **dificultad
  real**, la competencia y la afirmación de cada pregunta en su tabla final:
  se usan tal cual (no consume el azar, así que agregarla no cambió la
  dificultad de las otras asignaturas). La pregunta 16 venía en un solo
  párrafo y se reescribe en `FIX`. Sus rondas van en `0078_rondas_sociales.sql`
  (`node scripts/build-rondas.mjs` la genera junto con 0075).
