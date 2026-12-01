# Banco de preguntas de las rondas en vivo

Convierte los Word del equipo académico (más la rejilla CEINFES) en
`src/lib/questionBank.json` (lo que lee el editor de ruta), en los datos de la
rejilla por pregunta (`src/lib/rejillaMatematicas.json`, `rejillaBanco*.json`) y
en las imágenes de `public/preguntas/`.

```bash
pip install pillow openpyxl             # una sola vez
python scripts/banco-preguntas/build.py # Word + rejilla → banco + imágenes
node scripts/build-temas.mjs            # banco → temas de la clase en vivo
node scripts/build-rondas.mjs           # banco → migraciones NUEVAS de rondas
node scripts/test-migraciones/run-bancos-0093.mjs   # probar la última migración
```

## Fuente (dic 2026)

`scripts/data/banco-preguntas/`: seis Word «Preguntas de dificultad media o alta»
de los productos CEINFES (simulacros GO, AR y H, Saber PRO 2026 y Pensar), todos
con el mismo formato (encabezado con ID Nebulosa, dificultad, competencia y
componente; opciones A–D; línea «Clave:»):

| Archivo | Área | Preguntas | Ids |
|---|---|---|---|
| `matematicas.docx` | Matemáticas | 229 (se omiten 144, 202 y 209) | `mt-001`…`mt-226` |
| `lectura-critica.docx` | Lectura crítica | 193 | `lc-NNN` |
| `sociales.docx` | Sociales y Ciudadanas | 227 | `sc-NNN` |
| `biologia.docx` | Biología (+ 25 de Ciencia, tecnología y sociedad) | 115 | `bi-NNN` |
| `fisica.docx` | Física | 62 | `fi-NNN` |
| `quimica.docx` | Química | 79 | `qu-NNN` |

`scripts/data/rejillas-ceinfes-2022.xlsx`: rejilla por área (hojas Matemáticas,
Lectura Crítica, Sociales y Ciudadanas y Ciencias Naturales).

## Qué hace cada paso

| Script | Qué hace |
|---|---|
| `dump.py` | Vuelca el .docx a texto: listas, tablas, imágenes y ecuaciones (OMML → texto lineal); `--marks` conserva exponentes y subíndices. |
| `matematicas.py` | Banco de Matemáticas y el **parser común** (preguntas, opciones, tablas, fórmulas → KaTeX, correcciones `FIX_TEXT`/`ENUNCIADO`). |
| `media_alta.py` | Lectura, Sociales, Biología, Física y Química con el mismo parser: cruce con la rejilla, evidencia de la guía, textos de apoyo, rondas. |
| `curate.py` | Junta todo, verifica las rondas predeterminadas (reparto de la Guía Saber 11) y escribe el JSON. |

El proceso anterior (`parse.py`, `ampliacion.py`, `guia_mapeo.py`, pistas y
correcciones a mano en `curate.py`, documentos `ciencias-naturales.docx`,
`ampliacion-2026/`…) se retiró en dic 2026 con sus bancos; está en el historial.

## Reglas

- **Cruce con la rejilla**: por el número del Word (Matemáticas, Lectura,
  Sociales) o por el ID Nebulosa (Ciencias: su hoja numera de corrido los tres
  documentos). Falla si no coinciden ID Nebulosa, clave o competencia.
  ⚠️ Excepción: en las 25 de «Ciencia, tecnología y sociedad» el Word y la
  rejilla difieren en competencia y componente; se usa el Word y el build lo avisa.
- **Dificultad real** del documento (Media → media; Difícil y Muy Difícil →
  dificil). Primera ronda = media, final = difícil (si una competencia no tiene
  suficientes de esa dificultad, se completa con la otra y se avisa).
- **Competencia** = la de la rejilla (coincide con la de la guía). La
  **evidencia** de la Guía Saber 11 la eligen `evidencia_guia` (Matemáticas) y
  `evidencia_lectura` / `evidencia_sociales` / `evidencia_ciencias`: criterio
  editorial, **a revisar por el equipo académico**.
- **Pista** = «Tarea» de la rejilla; sin tarea, `PISTAS` (Matemáticas) o
  `PISTA_GENERAL` por competencia. **Explicación** = componente · tema · qué evalúa.
- **Textos**: «Usa el texto compartido… pregunta N» → texto de apoyo
  (`mtp-`, `lcp-`, `scp-`, `bip-`… fuera de las rondas predeterminadas). Textos
  largos de una sola pregunta → texto aparte (`lct-` > 250 caracteres en
  Lectura; `sct-`, `bit-`… > 700). «Tomado de…» de una imagen → al final de la explicación.
- **Imagen con texto antes y después** → `imagePosition: 'between'` +
  `questionAfter`. Varias figuras → `![Figura N](/preguntas/…)` en el enunciado.
  Tablas en una opción → «Columna: valor; …», o fila por fila si son irregulares.
- **Imágenes de texto** (enunciados u opciones que el Word trae como imagen):
  se transcriben en `ENUNCIADO`/`FIX_TEXT` (Matemáticas) o `FIXES` (`media_alta.py`).
- **Ids nuevos, nunca reutilizados**: el análisis de ítems agrupa por id. Al
  agregar un prefijo, sumarlo a `isBankQuestionId` (`QuizCreatorModal`).
- **Rondas de Matemáticas fijas** (`RONDAS_CARGADAS`): las que cargó 0089.
- **Migraciones ya aplicadas no se reescriben**: `build-rondas.mjs` solo escribe
  0075/0078/0080/0084/0089/0092/0093 si no existen (`--force` para una base que
  no las corrió). Un cambio del banco después va en una migración NUEVA:
  - `0092`: Matemáticas «opciones en texto» (23 preguntas en su lugar) + Lectura y Sociales nuevos.
  - `0093`: Ciencias nuevos + `mt-176` en su lugar.
  Antes de regenerar, comprobar que lo ya aplicado no cambie (o cubrirlo en la migración nueva).
- Las imágenes de los bancos anteriores se conservan: las usan las rondas con
  preguntas propias del tutor que las migraciones no tocan, y el historial.
