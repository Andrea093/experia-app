"""Banco de Matemáticas (nov 2026): «Preguntas de dificultad media o alta —
Matemáticas», 229 preguntas de los productos CEINFES (simulacros GO, AR y H,
Saber PRO 2026 y Pensar) con su rejilla «Rejillas CEINFES por área — códigos
guía 2022». Reemplaza a TODO el banco anterior de Matemáticas (mate-01..100).

    build(work, repo, save_jpg) → (preguntas, textos de apoyo, ronda1, ronda2)   (lo llama curate.py)

- El equipo académico pidió OMITIR las preguntas 144, 202 y 209 y correr la
  numeración: la 145 del Word es la mt-144, …, la 229 es la mt-226.
  ⚠️ Ids "mt-NNN", distintos de los "mate-NN"/"mat-NN" anteriores: el análisis
  de ítems agrupa por id y no debe mezclar respuestas de preguntas distintas.
- El Word se vuelca con `dump.py --marks` (exponentes y subíndices de Word:
  cm³, t²) y cada pregunta se cruza con su fila de la rejilla por el número
  ORIGINAL del Word; el script verifica que coincidan el ID Nebulosa y la clave.
- Dificultad REAL (la del documento): Media → media; Difícil → dificil.
- Competencia: la de la rejilla. La EVIDENCIA de la Guía Saber 11 (de la que
  sale la competencia en la app, §14 de CLAUDE.md) se elige dentro de esa
  competencia con `evidencia_guia` — criterio editorial, a revisar.
- Pista = la «Tarea» de la rejilla (qué tiene que hacer el estudiante).
  Explicación = componente, tema y lo que evalúa (evidencia de la rejilla).
- Todo el texto de la rejilla (eje, estándar, acción, afirmación, evidencia,
  tarea…) va a src/lib/rejillaMatematicas.json para los informes.
- Dic 2026: el equipo actualizó el Word («opciones en texto»): las opciones que
  eran imagen (28 preguntas) ahora son texto o fórmula, y ya no hay π en imagen.
  Mismos números e ids. media_alta.py reutiliza este parser.
"""
import json, os, re
from collections import Counter
from PIL import Image

DOCX = 'matematicas.docx'
TXT = 'mt.txt'
FOLDER = 'mt'
REJILLA = ('scripts', 'data', 'rejillas-ceinfes-2022.xlsx')
HOJA = 'Matemáticas'
OMITIDAS = {144, 202, 209}
PREFIJO = 'mt'

NL = chr(10)
ZWSP, NBSP = chr(0x200b), chr(0xa0)   # espacio de ancho cero y espacio duro del Word
IMG = re.compile(r'\[IMG:/?(?:word/)?media/([^\]]+?)\]')
OPT = re.compile(r'^([A-D])\.\s*(.*)$')
TEXT_SUB = re.compile(r'^[A-Za-zÁÉÍÓÚáéíóúñ,]{2,}$')

# ── OMML linealizado (dump.py) → LaTeX para KaTeX ────────────────────────────
def _balanced(s, i):
    depth = 0
    for j in range(i, len(s)):
        if s[j] == '(':
            depth += 1
        elif s[j] == ')':
            depth -= 1
            if depth == 0:
                return j
    return -1


def _tex(s):
    out, i = [], 0
    while i < len(s):
        if s.startswith('sqrt(', i):
            e = _balanced(s, i + 4)
            out.append(r'\sqrt{%s}' % _tex(s[i + 5:e]))
            i = e + 1
            continue
        if s[i] in '^_' and i + 1 < len(s) and s[i + 1] == '(':
            e = _balanced(s, i + 1)
            inner = s[i + 2:e]
            body = r'\text{%s}' % inner if TEXT_SUB.match(inner) else _tex(inner)
            out.append('%s{%s}' % (s[i], body))
            i = e + 1
            continue
        if s[i] == '(':
            e = _balanced(s, i)
            if e > 0 and s.startswith('/(', e + 1):
                e2 = _balanced(s, e + 2)
                out.append(r'\dfrac{%s}{%s}' % (_tex(s[i + 1:e]), _tex(s[e + 3:e2])))
                i = e2 + 1
                continue
        out.append(s[i])
        i += 1
    t = ''.join(out)
    t = re.sub(r'(?<![A-Za-z\\])(sin|cos|tan|lim|log|ln)(?![a-z])', r'\\\1 ', t)
    for a, b in (('∘', r'^\circ '), ('×', r'\times '), ('⋅', r'\cdot '), ('π', r'\pi '), ('θ', r'\theta '),
                 ('ω', r'\omega '), ('σ', r'\sigma '), ('α', r'\alpha '), ('β', r'\beta '), ('Δ', r'\Delta '),
                 ('→', r'\to '), ('∞', r'\infty '), ('≠', r'\neq '), ('≤', r'\leq '), ('≥', r'\geq '),
                 ('%', r'\%'), ('∑', r'\sum ')):
        t = t.replace(a, b)
    # Unidades en redonda, no en cursiva como si fueran variables.
    t = re.sub(r'(?<=[\d)]) (cm|km|kg|m)\b', r'\\text{ \1}', t)
    # «°» que el Word ya traía en superíndice: ^(∘) → ^{^\circ} → ^{\circ}.
    t = t.replace(r'^{^\circ }', r'^{\circ}')
    # 1.000 o 0,5 dentro de una fórmula: sin el {} KaTeX separa la coma.
    return re.sub(r'(\d),(\d)', r'\1{,}\2', t)


def _math(m):
    # Espacios tipográficos y guiones del Word dentro de la fórmula → ASCII.
    s = re.sub('[ - ]', ' ', m.group(1).replace(ZWSP, '')).replace('–', '-').strip()
    if not re.search(r'[\^_/]|sqrt|lim|∑', s):
        return s
    return r'\( %s \)' % _tex(s)


def clean(t):
    t = re.sub(r'⟦([^⟧]*)⟧', _math, t.replace(ZWSP, '').replace(NBSP, ' '))
    # "(4 cm)⟦^(2)·…⟧": el Word dejó la base del exponente fuera de la fórmula.
    t = re.sub(r'\(([^()]{1,12})\)\s*\\\( \^', lambda m: r'\( (%s)^' % m.group(1).replace(' cm', r'\text{ cm}'), t)
    t = re.sub(r'([a-záéíóúñ])π', r'\1 π', t)
    # Llamada de nota al pie «^(2.)» (Lectura) → superíndice.
    t = re.sub(r'\^\((\d{1,2})\.?\)', lambda m: m.group(1).translate(str.maketrans('0123456789', '⁰¹²³⁴⁵⁶⁷⁸⁹')), t)
    # Texto que el Word dejó en superíndice: «^(, porque la pendiente es positiva.)».
    t = re.sub(r'\^\(([,.;:]\s*[^()]*)\)', r'\1', t)
    # Subíndices químicos: O_(2(g)) → O₂(g); KCl_((s)) → KCl(s); H_(2) → H₂.
    t = re.sub(r'_\((\d*)(\((?:s|l|g|ac|aq)\))?\)',
               lambda m: m.group(1).translate(str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')) + (m.group(2) or ''), t)
    # V_(cono): subíndice de texto escrito fuera de una fórmula → KaTeX.
    t = re.sub(r'\b([A-Za-z])_\(([A-Za-záéíóúñ]{2,})\)', r'\\( \1_{\\text{\2}} \\)', t)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r'(?<!\\)\s+([.,;:?])(?!\d)', r'\1', t)
    return t.strip()


# ── Correcciones de transcripción (número ORIGINAL del Word) ─────────────────
# Fórmulas escritas a mano en el Word con el ∑ como texto o la media sin barra.
VAR = r'\( \operatorname{Var}(X) = \dfrac{\sum_{i=1}^{n} (x_i - \bar{X})^2}{n} \)'
DESV = lambda letra: r'\( %s = \sqrt{\dfrac{\sum_{i=1}^{N} (X_i - \bar{X})^2}{N}} \)' % letra
FIX_TEXT = [
    # (texto del volcado, reemplazo) — se aplican a enunciado y opciones.
    ('⟦Var(X)=(∑1n(x_(i)−X)^(2))/(n)⟧', VAR),
    ('⟦ω=sqrt((∑((N)/(i))(X_(i)−X)^(2))/(N))⟧', DESV(r'\omega')),
    ('⟦σ=sqrt((∑_(i)^(N)((X_(i)−X)^(2)))/(N))⟧', DESV(r'\sigma')),
    ('f(t) = 6e^(-0,4t)', r'\( f(t) = 6e^{-0{,}4t} \)'),
    ('de la nuevalínea de productos', 'de la nueva línea de productos'),
    # Pregunta 145: la π de «67,5 π cm³» es una imagen pegada al texto.
    ('67,5 [IMG:media/rId557.png]  cm³', '67,5 π cm³'),
    # Pregunta 166: la coma quedó dentro del superíndice.
    ('2^(3,)', '2³,'),
    ('se debe resolver A_(b) = 3V / h,', r'se debe resolver \( A_b = \dfrac{3V}{h} \),'),
    # Pregunta 191: la tabla de aportes no se descargó; el Word trae solo su enlace.
    ('cada uno realiza la siguiente inversión: (imagen: https://enlazaa-question-bank.s3.us-east-2.amazonaws.com/SIMG11/MAT/H11/2019/S2/G11/SIMG11_MAT_H11_2019_S2_G11_P57627_EN.PNG) ',
     'cada uno realiza la siguiente inversión:\nSocio | Inversión\nCarlos | $3.500.000\nJorge | $4.800.000\nCamilo | $6.200.000\nPedro | $7.000.000\nAlejandro | $8.500.000\n'),
]

# Enunciados que en el Word son una IMAGEN DE TEXTO: se transcriben (se leen
# mejor, se buscan y se adaptan al celular). La figura, si la hay, se conserva.
ENUNCIADO = {
    6: lambda segs: [('texto', r'Todo número racional es de la forma p/q donde p y q son números enteros, además se puede escribir como un número decimal periódico. La manera correcta de escribir en forma p/q el número decimal periódico \( 2{,}3\overline{5} \) es')],
    21: lambda segs: [('texto', 'Tenemos un cono, dentro de un cilindro que tiene la misma base y altura, como se muestra en la siguiente ilustración:'),
                      segs[1],
                      ('texto', 'Si el volumen de este cilindro es 120π cm³, entonces el volumen de la zona sombreada, comprendida entre el cilindro y el cono, es de')],
    # La imagen trae el enunciado completo con la figura y la fórmula: se deja entera.
    60: lambda segs: [('texto', 'Lee la situación y responde:')] + segs,
}


# ── Volcado → preguntas ──────────────────────────────────────────────────────
def _bloques(ls):
    starts = [i for i, l in enumerate(ls) if re.match(r'^Pregunta \d+\s*$', l)]
    out = []
    for k, s in enumerate(starts):
        e = starts[k + 1] if k + 1 < len(starts) else len(ls)
        blk = ls[s:e]
        num = int(re.match(r'^Pregunta (\d+)', blk[0]).group(1))
        ci = next(i for i, l in enumerate(blk) if l.startswith('Clave:'))
        out.append(dict(num=num, h1=blk[1], h2=blk[2], body=blk[3:ci], clave=blk[ci].split(':', 1)[1].strip()))
    return out


def _tablas(lines):
    """Junta las tablas del volcado: cada una → lista de filas (celdas)."""
    out, rows = [], None
    for l in lines:
        s = l.strip()
        if s == '<<TABLE>>':
            rows = []
        elif s == '<</TABLE>>':
            out.append(('tabla', rows))
            rows = None
        elif rows is not None:
            rows.append([re.sub(r'^[/\s]+', '', c).strip() for c in s.split(' | ')])
        else:
            out.append(('linea', l))
    return out


def _segmentos(lines):
    """Líneas → [('texto', str) | ('img', nombre)] en orden."""
    segs = []
    for kind, v in _tablas(lines):
        if kind == 'tabla':
            segs.append(('texto', '\n'.join(' | '.join(clean(c) for c in r) for r in v)))
            continue
        pos = 0
        buf = ''
        for m in IMG.finditer(v):
            buf += v[pos:m.start()]
            pos = m.end()
            if buf.strip():
                segs.append(('texto', buf))
            buf = ''
            segs.append(('img', m.group(1)))
        buf += v[pos:]
        if buf.strip():
            segs.append(('texto', buf))
    return [(k, clean(v) if k == 'texto' else v) for k, v in segs if k == 'img' or clean(v)]


def _opcion(lines):
    """Líneas de una opción → (texto, [imágenes]). Una tabla o varias líneas
    (p. ej. «Triángulo 0,3 / Cuadrado 0,7») van en una sola, separadas por «; »."""
    first = OPT.match(lines[0].strip())
    lines = [first.group(2)] + lines[1:]
    parts = []
    for kind, v in _tablas(lines):
        if kind == 'tabla':
            # Filas vacías (Ciencias: «¿qué tabla permite registrar…?» trae solo encabezados).
            v = [r for r in v if any(re.sub(r'[|\s]', '', c) for c in r)]
        if kind == 'tabla' and len(v) == 1:
            # Una sola fila: sin encabezado (Lectura: «planteamiento | idea clave») o
            # solo encabezados (Ciencias).
            parts.append(' / '.join(clean(c) for c in v[0] if re.sub(r'[|\s]', '', c)))
        elif kind == 'tabla' and len({len(r) for r in v}) > 1:
            # Encabezado de dos niveles (filas de distinto largo): fila por fila.
            parts.append(' / '.join(' | '.join(clean(c.strip('| ')) for c in r if re.sub(r'[|\s]', '', c)) for r in v))
        elif kind == 'tabla':
            head, vals = v[0], v[1:]
            parts.append(' · '.join('; '.join(f'{clean(h)}: {clean(x)}' for h, x in zip(head, r)) for r in vals))
        else:
            parts.append(v)
    imgs = [m for p in parts for m in IMG.findall(p)]
    txt = '; '.join(t for t in (clean(IMG.sub('', p)) for p in parts) if t and not re.fullmatch(r'[.,;:\s]*', t))
    if re.fullmatch(r'[.,;:\s]*', txt):
        txt = ''
    return txt, imgs


def _instruccion(l):
    # Un Word trae el salto de línea escrito como «\n» literal (Química).
    t = l.replace(ZWSP, '').replace('\\n', ' ').strip()
    return 'RESPONDE' in t and t == t.upper() and len(t) < 90


def _parse(lines, fixes=None):
    fixes = FIX_TEXT if fixes is None else fixes
    lines = [l.replace(NBSP, ' ') for l in lines]
    for a, b in fixes:
        lines = [l.replace(a, b) for l in lines]
    lines = [x for l in lines for x in l.split(NL)]  # una corrección puede traer varias líneas
    # Fuera los rótulos «Texto compartido (grupo N)» y las instrucciones en
    # mayúsculas («DE ACUERDO CON EL SIGUIENTE TEXTO RESPONDE LAS PREGUNTAS»).
    lines = [l for l in lines if not l.startswith('Texto compartido (grupo') and not _instruccion(l)]
    idx = [i for i, l in enumerate(lines) if OPT.match(l.strip())]
    letras = [OPT.match(lines[i].strip()).group(1) for i in idx]
    # Las opciones son las ÚLTIMAS A, B, C, D del bloque.
    k = max(i for i in range(len(letras) - 3) if letras[i:i + 4] == list('ABCD'))
    idx = idx[k:k + 4]
    stem = _segmentos(lines[:idx[0]])
    opts = [_opcion(lines[a:b]) for a, b in zip(idx, idx[1:] + [len(lines)])]
    return stem, opts


# ── Evidencia de la Guía Saber 11 dentro de la competencia de la rejilla ─────
# ⚠️ Criterio editorial (a revisar por el equipo académico), igual que
# media_alta.py: la competencia es la de la rejilla y no se cambia; aquí solo se
# elige cuál de sus evidencias describe mejor lo que pide la pregunta.
COMP_GUIA = {'Interpretación y representación': '1', 'Formulación y ejecución': '2', 'Razonamiento y argumentación': '3'}


def evidencia_guia(comp, texto, fila, opciones_imagen):
    c = COMP_GUIA[comp]
    t = (texto + ' ' + ' '.join(str(fila.get(k) or '') for k in ('afirmacion', 'evidencia', 'tarea'))).lower()
    propio = (texto + ' ' + str(fila.get('tarea') or '')).lower()
    if c == '1':
        t = propio
        # 1.2 transforma la representación; 1.1 lee la información presentada.
        if opciones_imagen or re.search(r'represent|traduc|gráfica que|diagrama|equivalente|expresa|convierte|fraccionaria|construye|desarrollo plano|ecuaci[oó]n (que|correspondiente)', t):
            return '1.2'
        return '1.1'
    if c == '2':
        # 2.1 diseña el plan; 2.2 ejecuta un plan dado; 2.3 resuelve.
        if re.search(r'lo primero|primer paso|estrategia|plan(ea)? |procedimiento (que|más)|qué debe hacer|se debe (hallar|calcular|realizar) primero', t):
            return '2.1'
        if re.search(r'siguiendo|aplicando (el|la) (procedimiento|fórmula)|si (la|el) .{0,40} se halla (con|desde)|desde la fórmula|con la fórmula', t):
            return '2.2'
        return '2.3'
    # 3.2 argumenta sobre un procedimiento; 3.3 valida una solución; 3.1 sustenta una afirmación.
    if re.search(r'procedimiento', t):
        return '3.2'
    if re.search(r'(es|son) (correct|incorrect|válid|adecuad)|la solución|el resultado|tiene raz[oó]n|está en lo cierto|es acertad', t):
        return '3.3'
    return '3.1'


# ── Rejilla ──────────────────────────────────────────────────────────────────
COLS = {'ID Nebulosa': 'nebulosaId', 'Prueba': 'prueba', '# Grado': 'grado', '# Nro Pregunta': 'num',
        'Respuesta': 'clave', 'Código Materia': 'materia', 'Código Competencia': 'competencia',
        'Código Componente': 'componente', 'Código Tema': 'tema', 'Texto Eje Articulador': 'eje',
        'Texto Estándar': 'estandar', 'Texto Acciones': 'accion', 'Texto Afirmaciones': 'afirmacion',
        'Texto Evidencias': 'evidencia', 'Texto Tareas': 'tarea', 'Complejidad': 'complejidad',
        'Origen de la clasificación': 'origen'}


def leer_rejilla(repo, hoja=HOJA):
    import openpyxl  # pip install openpyxl
    ws = openpyxl.load_workbook(os.path.join(repo, *REJILLA), data_only=True)[hoja]
    head = [c.value for c in ws[1]]
    assert all(h in COLS for h in head), head
    out = {}
    for r in ws.iter_rows(min_row=2, values_only=True):
        if r[0] is None:
            continue
        f = {COLS[h]: (v.strip() if isinstance(v, str) else v) for h, v in zip(head, r)}
        # Las celdas sin diligenciar llegan vacías o con un 0 suelto (CLAUDE.md §13).
        f = {k: ('' if v in (None, 0, '0') and k not in ('num', 'grado', 'nebulosaId') else v) for k, v in f.items()}
        f['tema'] = re.sub(r'\s+', ' ', f['tema'] or '').strip()
        if f['tema']:
            f['tema'] = f['tema'][0].upper() + f['tema'][1:]
        out[int(f['num'])] = f
    return out


# Pistas para las preguntas cuya fila de la rejilla no trae «Tarea» (número ORIGINAL).
PISTAS = {
    54: 'Convierte todas las medidas a la misma unidad antes de operar.',
    55: 'Convierte todas las medidas a la misma unidad antes de comparar.',
    57: 'Escribe cada medida en la misma unidad y luego compara.',
    61: 'Revisa qué unidad de medida corresponde a la magnitud que se pide.',
    180: 'Identifica qué datos da la figura y qué fórmula los relaciona con lo que se pregunta.',
    182: 'Identifica qué datos da la figura y qué fórmula los relaciona con lo que se pregunta.',
}


def _cap(s):
    s = (s or '').strip()
    return s[0].lower() + s[1:] if s else s


def _tiempo(q, pasaje=None):
    chars = len(q['question']) + len(q.get('questionAfter', '')) + sum(len(o) for o in q['options'])
    chars += sum(len(x) for x in (pasaje or {}).get('paragraphs', []))
    figura = q.get('image') or q.get('optionImages') or '![' in q['question'] or (pasaje or {}).get('images')
    t = 45 + chars / 12 + (20 if figura else 0)
    return int(min(150, max(60, round(t / 15) * 15)))


# Preguntas (número ORIGINAL) que traen un texto compartido con la siguiente.
COMPARTIDO = {75: 'mtp-01', 90: 'mtp-02', 104: 'mtp-03', 113: 'mtp-04'}


# ── Rondas predeterminadas ───────────────────────────────────────────────────
CUPO = {'1': 4, '2': 4, '3': 2}   # 10 preguntas: 34 / 43 / 23 % (saberGuide.js)

# Las rondas que ya cargó 0089 en la BD (las eligió elegir_rondas con el Word de
# nov 2026). Se fijan: con el Word de dic 2026 cambian algunos tiempos y el
# algoritmo elegiría otras, lo que obligaría a otra migración sin motivo.
# Para cambiarlas, borrar esto y escribir una migración nueva (CLAUDE.md §14).
RONDAS_CARGADAS = (
    ['mt-006', 'mt-023', 'mt-056', 'mt-083', 'mt-093', 'mt-112', 'mt-117', 'mt-141', 'mt-209', 'mt-219'],
    ['mt-003', 'mt-010', 'mt-016', 'mt-043', 'mt-055', 'mt-137', 'mt-144', 'mt-155', 'mt-198', 'mt-217'],
)


def elegir_rondas(qs):
    """Primera ronda: dificultad media; final: difícil. Cumple el reparto por
    competencia y reparte los tres componentes. Prefiere las preguntas más
    cortas (la ronda es en vivo, con tiempo)."""
    rondas = []
    for dif in ('media', 'dificil'):
        ronda, usados = [], Counter()
        for c, n in CUPO.items():
            # Sin las de texto compartido: no deben quedar partidas entre rondas.
            cand = [q for q in qs if q['difficulty'] == dif and q['evidencia'][0] == c and not q.get('passageId')]
            for _ in range(n):
                q = min((x for x in cand if x['id'] not in ronda),
                        key=lambda x: (usados[x['componente']], x['timeLimit'], x['id']))
                ronda.append(q['id'])
                usados[q['componente']] += 1
        orden = {q['id']: i for i, q in enumerate(qs)}
        rondas.append(sorted(ronda, key=orden.get))
    return rondas


# ── Todo junto ───────────────────────────────────────────────────────────────
def _abrir(work, nombre, folder=FOLDER):
    im = Image.open(os.path.join(work, 'img', folder, nombre))
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, (255, 255, 255))
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert('RGB')


def build(work, repo, save_jpg):
    with open(os.path.join(work, TXT), encoding='utf-8') as f:
        ls = [l.rstrip('\n') for l in f]
    rejilla = leer_rejilla(repo)
    bloques = _bloques(ls)
    assert len(bloques) == 229 and sorted(rejilla) == [b['num'] for b in bloques], 'el Word y la rejilla no cuadran'

    def pub(nombre, archivo):
        save_jpg(_abrir(work, archivo), f'matematicas/{nombre}')
        return f'/preguntas/matematicas/{nombre}.jpg'

    preguntas, filas, pasajes = [], {}, {}
    n = 0
    for b in bloques:
        if b['num'] in OMITIDAS:
            continue
        n += 1
        qid = f'{PREFIJO}-{n:03d}'
        fila = rejilla[b['num']]
        nid = int(re.search(r'ID Nebulosa: (\d+)', b['h1']).group(1))
        dif = re.search(r'Dificultad: (.+)$', b['h1']).group(1).strip()
        comp = re.search(r'Competencia: \d+ – ([^·]+)', b['h2']).group(1).strip()
        producto = re.search(r'Producto: [^(]*\(([^)]+)\)', b['h1'])
        assert (nid, b['clave'], comp) == (fila['nebulosaId'], fila['clave'], fila['competencia']), (b['num'], nid, fila)

        stem, opts = _parse(b['body'])
        if b['num'] in ENUNCIADO:
            stem = ENUNCIADO[b['num']](stem)
        q = {'id': qid, 'area': 'matematicas'}
        # Texto compartido: la pregunta que lo trae lo publica como texto de
        # apoyo (todo menos su último párrafo, que es la pregunta) y la que dice
        # "Usa el texto compartido presentado antes de la pregunta N" lo reutiliza.
        # Así cada una se entiende sola al elegirlas sueltas del banco.
        ref = next((re.match(r'^Usa el texto compartido presentado antes de la pregunta (\d+)\.$', v)
                    for k, v in stem if k == 'texto'), None)
        if b['num'] in COMPARTIDO:
            pid = COMPARTIDO[b['num']]
            pasajes[pid] = {'intro': 'Lee la siguiente información para responder.',
                            'paragraphs': [v for k, v in stem[:-1] if k == 'texto'],
                            'images': [{'url': pub(pid, v)} for k, v in stem[:-1] if k == 'img']}
            stem = stem[-1:]
            q['passageId'] = pid
        elif ref:
            q['passageId'] = COMPARTIDO[int(ref.group(1))]
            stem = [s for s in stem if not (s[0] == 'texto' and s[1].startswith('Usa el texto compartido'))]
        assert not any(k == 'texto' and 'texto compartido' in v.lower() for k, v in stem), b['num']
        imgs = [v for k, v in stem if k == 'img']
        textos = [v for k, v in stem if k == 'texto']
        if len(imgs) == 1:
            i = next(j for j, (k, _) in enumerate(stem) if k == 'img')
            antes = '\n'.join(v for _, v in stem[:i])
            despues = '\n'.join(v for _, v in stem[i + 1:])
            q['question'] = antes or despues
            if antes:
                q['imagePosition'] = 'between'
                if despues:
                    q['questionAfter'] = despues
            q['_img'] = imgs[0]
        else:
            # Sin imagen, o varias figuras intercaladas con el texto: van dentro
            # del enunciado con el markup ![](url) (parseRich, ui.jsx).
            q['question'] = '\n'.join(v if k == 'texto' else f'@@IMG{v}@@' for k, v in stem)
        assert q['question'] or imgs, b['num']
        q['options'] = [t for t, _ in opts]
        con_img = [bool(i) for _, i in opts]
        assert all(len(i) <= 1 for _, i in opts) and (all(con_img) or not any(con_img)), (b['num'], opts)
        assert all(t or i for t, i in opts), (b['num'], opts)
        q['correct'] = 'ABCD'.index(b['clave'])

        # Imágenes con nombre estable por id.
        if q.get('_img'):
            q['image'] = pub(qid, q.pop('_img'))
        k = 0
        def _inline(m):
            nonlocal k
            k += 1
            return f'![Figura {k}]({pub(f"{qid}-{k}", m.group(1))})'
        q['question'] = re.sub(r'@@IMG(.+?)@@', _inline, q['question'])
        if any(con_img):
            q['optionImages'] = [pub(f'{qid}-{"abcd"[j]}', i[0]) for j, (_, i) in enumerate(opts)]

        tema = fila['tema']
        comp_txt = fila['componente']
        exp = f'Componente: {comp_txt}' + (f' · Tema: {tema}' if tema else '') + '.'
        if fila['evidencia']:
            exp += f' Qué evalúa: {_cap(fila["evidencia"]).rstrip(".")}.'
        q['explanation'] = exp
        q['hint'] = f'Lo que debes hacer: {_cap(fila["tarea"])}' if fila['tarea'] else PISTAS[b['num']]
        q['difficulty'] = {'Media': 'media', 'Difícil': 'dificil', 'Muy Difícil': 'dificil'}[dif]
        q['topic'] = f'{comp_txt} — {tema}' if tema else comp_txt
        q['timeLimit'] = _tiempo(q, pasajes.get(q.get('passageId')))
        q['source'] = f'Simulacros CEINFES — {producto.group(1)}' if producto else 'Simulacros CEINFES'
        q['evidencia'] = evidencia_guia(comp, ' '.join(textos + q['options']), fila, any(con_img))
        q['componente'] = comp_txt
        q['nebulosaId'] = nid
        preguntas.append(q)
        filas[qid] = {**fila, 'numDocumento': b['num']}

    _escribir_rejilla(repo, filas)
    r1, r2 = RONDAS_CARGADAS if RONDAS_CARGADAS else elegir_rondas(preguntas)
    ids = {q['id']: q for q in preguntas}
    for r, dif in ((r1, 'media'), (r2, 'dificil')):
        assert all(ids[i]['difficulty'] == dif for i in r), r
        assert Counter(ids[i]['evidencia'][0] for i in r) == Counter(CUPO), r
    print('matemáticas', len(preguntas), Counter(q['difficulty'] for q in preguntas),
          Counter(q['evidencia'] for q in preguntas))
    for p in pasajes.values():
        if not p['images']:
            del p['images']
    return preguntas, pasajes, r1, r2


def _escribir_rejilla(repo, filas, hoja=HOJA, prefijo=PREFIJO, archivo='rejillaMatematicas.json'):
    """src/lib/rejilla<Área>.json — datos de la rejilla por pregunta, para
    los informes. Textos largos deduplicados (mismo patrón que rejillaTareas.json):
    cada pregunta apunta por índice a `textos`."""
    textos, idx = [], {}

    def ref(s):
        s = (s or '').strip()
        if not s:
            return -1
        if s not in idx:
            idx[s] = len(textos)
            textos.append(s)
        return idx[s]

    preguntas = {}
    for qid, f in filas.items():
        preguntas[qid] = {
            'n': f['numDocumento'], 'nebulosa': f['nebulosaId'], 'prueba': f['prueba'], 'grado': f['grado'],
            'materia': ref(f['materia']), 'competencia': ref(f['competencia']), 'componente': ref(f['componente']),
            'tema': ref(f['tema']), 'eje': ref(f['eje']), 'estandar': ref(f['estandar']), 'accion': ref(f['accion']),
            'afirmacion': ref(f['afirmacion']), 'evidencia': ref(f['evidencia']), 'tarea': ref(f['tarea']),
            'complejidad': f['complejidad'], 'origen': ref(f['origen']),
        }
    out = {
        '_generado': f'NO EDITAR A MANO — lo genera scripts/banco-preguntas/build.py desde scripts/data/rejillas-ceinfes-2022.xlsx (hoja {hoja}).',
        '_formato': f'Cada pregunta del banco (id {prefijo}-NNN) apunta por índice a `textos`; -1 = sin dato. `n` = número de la pregunta en el Word original.',
        'textos': textos,
        'preguntas': preguntas,
    }
    dst = os.path.join(repo, 'src', 'lib', archivo)
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
