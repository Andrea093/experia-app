"""Ampliación del banco (nov 2026): 245 preguntas de nivel alto y muy alto.

Nueve documentos, cada uno con su formato (los dos de Matemáticas —cuadernillo
y prueba diagnóstica, mate-51..100— se retiraron en nov 2026, cuando el banco
de Matemáticas pasó a matematicas.py). Se AGREGAN al final del banco: los
ids existentes, sus dificultades y las rondas predeterminadas no cambian (por
eso no hace falta migración: las nuevas se eligen desde "Elegir del banco").

    parse_all(work)  → lo llama parse.py: {'items': [...], 'passages': {...}}
    AMP_*            → lo usa curate.py: correcciones, pistas y explicaciones

Numeración: bio/fis/qui-26..55 · lec-76..100 vol. I · lec-101..125 vol. II ·
lec-126..140 vol. III · lec-141..160 infografías · soc-50..79 Sociales ·
soc-80..119 Competencias Ciudadanas.
"""
import os, re

DIR = 'ampliacion-2026'
# archivo → (volcado, carpeta de imágenes)
DOCS = {
    f'{DIR}/biologia.docx': ('amp-bi.txt', 'bi'),
    f'{DIR}/fisica.docx': ('amp-fi.txt', 'fi'),
    f'{DIR}/quimica.docx': ('amp-qu.txt', 'qu'),
    f'{DIR}/lectura-vol1.docx': ('amp-l1.txt', 'l1'),
    f'{DIR}/lectura-vol2.docx': ('amp-l2.txt', 'l2'),
    f'{DIR}/lectura-vol3.docx': ('amp-l3.txt', 'l3'),
    f'{DIR}/lectura-infografias.docx': ('amp-li.txt', 'li'),
    f'{DIR}/sociales-nivel-alto.docx': ('amp-so.txt', 'so'),
    f'{DIR}/competencias-ciudadanas.docx': ('amp-ci.txt', 'ci'),
}

IMG = re.compile(r'\[IMG:/?media/([^\]]+?)\.png\]')
OPT = re.compile(r'^\s*([A-D])[.)]\s+(.*)$', re.S)
TEXT_SUB = re.compile(r'^[A-Za-zÁÉÍÓÚáéíóúñ,]{2,}$')


# ── OMML linealizado (dump.py) → LaTeX para KaTeX ────────────────────────────
def _balanced(s, i):
    """s[i] == '(' → índice de su ')' correspondiente, o -1."""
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
                out.append(r'\frac{%s}{%s}' % (_tex(s[i + 1:e]), _tex(s[e + 3:e2])))
                i = e2 + 1
                continue
        out.append(s[i])
        i += 1
    t = ''.join(out)
    t = re.sub(r'(?<![A-Za-z\\])(sin|cos|tan)', r'\\\1 ', t)
    return (t.replace('∘', r'\circ ').replace('⟹', r'\implies ').replace('×', r'\times ')
             .replace('π', r'\pi ').replace('μ', r'\mu ').replace('ρ', r'\rho ').replace('θ', r'\theta ')
             .replace('ω', r'\omega ').replace('γ', r'\gamma ').replace('Δ', r'\Delta ').replace('α', r'\alpha ')
             .replace('%', r'\%').replace('≠', r'\neq '))


def math(m):
    s = m.group(1).replace('\u200b', '').strip()
    # Una variable suelta o una expresión sin estructura va como texto.
    if not re.search(r'[\^_/]|sqrt', s):
        return s
    return r'\( %s \)' % _tex(s)


def clean(t):
    t = re.sub(r'⟦([^⟧]*)⟧', math, t)
    t = IMG.sub('', t)
    t = re.sub(r'\[L\d/N\d+\]\s*', '', t).replace('\u200b', '')
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r'(?<!\\)\s+([.,;:?])', r'\1', t)
    return t.strip()


def lines(work, name):
    with open(os.path.join(work, name), encoding='utf-8') as f:
        return [l.rstrip('\n') for l in f]


def imgs_of(block):
    return [im for l in block for im in IMG.findall(l)]


def split_options(block):
    """Líneas de una pregunta → (enunciado, 4 opciones). Las opciones son las 4
    últimas líneas con texto, con letra o numeradas por Word."""
    txt = [(l, clean(l)) for l in block]
    txt = [(raw, c) for raw, c in txt if c]
    opts = [c for _, c in txt[-4:]]
    opts = [OPT.match(o).group(2).strip() if OPT.match(o) else o for o in opts]
    return [c for _, c in txt[:-4]], opts


def table_rows(ls, start=0):
    rows, inside = [], False
    for l in ls[start:]:
        s = l.strip()
        if s == '<<TABLE>>':
            inside, rows = True, []
        elif s == '<</TABLE>>':
            inside = False
        elif inside:
            rows.append([re.sub(r'^[/\s]+', '', c).strip() for c in s.split(' | ')])
    return rows


def letter(c):
    return 'ABCD'.index(c.strip()[0])


def level(s):
    return 'Muy alto' if 'muy' in s.lower() else 'Alto'


def item(src, num, code, label, stem, options, correct, explanation, nivel, comp='', images=(), passage=None):
    topic = f'{nivel} · {comp}' if comp else nivel
    return dict(src=src, set=3, num=num, amp=True, stem=stem, options=options, correct=correct,
                explanation=explanation, topic=topic, images=list(images), imgdir=code,
                ampPassage=passage, sourceLabel=label)


# ── Un parser por documento ──────────────────────────────────────────────────
def parse_bi(w):
    ls = lines(w, 'amp-bi.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    rows = {int(r[0]): r for r in table_rows(ls, t)[1:]}
    blocks, cur = [], None
    for l in ls[1:t]:
        if l.startswith('Competencia:'):
            cur = dict(comp=l.split('|')[0].split(':')[1].strip(), lines=[])
            blocks.append(cur)
        else:
            cur['lines'].append(l)
    out = []
    for n, b in enumerate(blocks, 1):
        stem, opts = split_options(b['lines'])
        stem[0] = re.sub(r'^\d+\.\s*', '', stem[0])
        r = rows[n]
        out.append(item('bio', n, 'bi', 'Biología — banco nivel alto', stem, opts, letter(r[1]), clean(r[3]),
                        level(r[2]), b['comp'], imgs_of(b['lines'])))
    return out, {}


def parse_fi(w):
    ls = lines(w, 'amp-fi.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    keys = {int(r[0]): r for r in table_rows(ls, t)[1:]}
    out, cur = [], None
    for l in ls[:t]:
        m = re.match(r'^Pregunta (\d+)\s+\[Competencia: (.*?) \| Dificultad: (.*?)\]', l)
        if m:
            cur = dict(n=int(m.group(1)), comp=m.group(2), niv=m.group(3), lines=[], exp='')
            out.append(cur)
        elif cur is not None:
            if re.match(r'^Respuesta Correct', l):
                continue
            if l.startswith('Justificación:'):
                cur['exp'] = clean(l.split(':', 1)[1])
            else:
                cur['lines'].append(l)
    res = []
    for b in out:
        stem, opts = split_options(b['lines'])
        res.append(item('fis', b['n'], 'fi', 'Física — banco nivel alto', stem, opts, letter(keys[b['n']][3]),
                        b['exp'], level(b['niv']), b['comp']))
    return res, {}


QU_FIX = [('el nitrógeno líquido y el hidrógeno gaseoso reaccionan', 'el nitrógeno y el hidrógeno gaseosos reaccionan'),
          ('los siguientes semicelda de reducción', 'las siguientes semiceldas de reducción'),
          ('derivantes del propano', 'derivados del propano')]


def parse_qu(w):
    ls = lines(w, 'amp-qu.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    rows = {int(r[0]): r for r in table_rows(ls, t)[1:]}
    passages, blocks, cur, pid = {}, [], None, None
    i = 0
    while i < t:
        l = ls[i]
        if l.strip() == '<<TABLE>>':
            body = ls[i + 2]  # la línea 1 es "MARCO / CONTEXTO DE EVALUACIÓN"
            parts = [p.strip() for p in body.split(' / ') if p.strip()]
            title = re.sub(r'^CONTEXTO \d+:\s*', '', parts[0])
            n = len(passages) + 1
            pid = f'qc-{n:02d}'
            paras = parts[1:]
            for a, b in QU_FIX:
                paras = [p.replace(a, b) for p in paras]
            passages[pid] = dict(intro='Lee el siguiente contexto para responder.', title=title, paragraphs=paras)
            cur = None
            i += 4
            continue
        m = re.match(r'^(\d+)\.\s+(.*)$', l)
        if m and pid:
            cur = dict(n=int(m.group(1)), pid=pid, lines=[m.group(2)])
            blocks.append(cur)
        elif cur is not None:
            cur['lines'].append(l)
        i += 1
    out = []
    for b in blocks:
        stem, opts = split_options(b['lines'])
        r = rows[b['n']]
        out.append(item('qui', b['n'], 'qu', 'Química — banco nivel alto', stem, opts, letter(r[1]), clean(r[5]),
                        level(r[4]), r[2], passage=b['pid']))
    return out, passages


LEC_FIX = [('de toda fuerza común a la persona', 'con la fuerza común a la persona'),
           ('marco identitario previa', 'marco identitario previo')]


def parse_lectura(w, fname, code, prefix, label):
    """Volúmenes I, II y III: PREGUNTA n + metadatos + tabla con el texto."""
    ls = lines(w, fname)
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    rows = {int(r[0]): r for r in table_rows(ls, t)[1:]}
    passages, by_title, out = {}, {}, []
    idx = [i for i, l in enumerate(ls[:t]) if re.match(r'^PREGUNTA \d+\s*$', l.strip())]
    for k, i in enumerate(idx):
        n = int(ls[i].split()[1])
        end = idx[k + 1] if k + 1 < len(idx) else t
        comp = re.search(r'Competencia:\s*(.*?)\s*\|', ls[i + 1]).group(1)
        a = next(j for j in range(i, end) if ls[j].strip() == '<<TABLE>>')
        z = next(j for j in range(a, end) if ls[j].strip() == '<</TABLE>>')
        title_raw = ls[a + 1].strip()
        title = re.sub(r'\s*\(Continuación\)\s*$', '', title_raw)
        title = re.sub(r'^(TEXTO \d+|INFOGRAFÍA|CARICATURA POLÍTICA):?\s*', '', title).strip()
        if title not in by_title:
            body = ' / '.join(x for x in ls[a + 2:z] if x.strip())
            for x, y in LEC_FIX:
                body = body.replace(x, y)
            images = IMG.findall(body)
            source, paras = None, []
            for p in re.split(r' / (?=Párrafo|\s*\[IMG|Fuente)', IMG.sub('', body)):
                p = p.strip(' /')
                if p.startswith('Fuente'):
                    source = clean(p.split(':', 1)[1])
                elif p:
                    paras.append(clean(p))
            pid = f'{prefix}-{len(by_title) + 1:02d}'
            by_title[title] = pid
            pas = dict(intro='Lee el siguiente texto para responder.', title=title, paragraphs=paras)
            if images:
                pas['images'] = [(code, im) for im in images]
            if source:
                pas['source'] = source
            passages[pid] = pas
        stem, opts = split_options(ls[z + 1:end])
        r = rows[n]
        out.append(item('lec', n, code, label, stem, opts, letter(r[1]), clean(r[3]), level(r[2]), comp,
                        passage=by_title[title]))
    return out, passages


COMP_LI = {'Identifica': 'Identificar', 'Comprende': 'Comprender', 'Reflexiona': 'Reflexionar'}


def parse_li(w):
    ls = lines(w, 'amp-li.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    j = next(i for i, l in enumerate(ls) if l.startswith('JUSTIFICACIÓN DE LAS RESPUESTAS'))
    rows = {int(r[0]): r for r in table_rows(ls[:j], t)[1:]}
    # Justificación + análisis de los distractores
    exp, cur, reasons = {}, None, False
    for l in ls[j:]:
        m = re.match(r'^Pregunta (\d+) ·', l)
        if m:
            cur, reasons = int(m.group(1)), False
            exp[cur] = []
        elif cur and l.startswith('Justificación:'):
            exp[cur].append(clean(l.split(':', 1)[1]))
        elif cur and l.startswith('Por qué las demás'):
            reasons = True
        elif cur and reasons and OPT.match(clean(l)):
            exp[cur].append(clean(l))
    passages, out, pid, block, n = {}, [], None, [], None

    def flush():
        if n:
            stem, opts = split_options(block)
            r = rows[n]
            out.append(item('lec', n, 'li', 'Lectura crítica — infografías', stem, opts, letter(r[2]),
                            '\n'.join(exp[n]), level(r[4]), COMP_LI[r[3].split()[0]], passage=pid))

    for l in ls[:t]:
        if l.startswith('RESPONDA LAS PREGUNTAS'):
            flush()
            n, block = None, []
            pid = f'li-{len(passages) + 1:02d}'
            passages[pid] = dict(intro='Observa la infografía para responder.', images=[])
            continue
        if pid is None:
            continue
        if IMG.search(l) and not n:
            passages[pid]['images'] = [('li', im) for im in IMG.findall(l)]
            continue
        m = re.match(r'^(\d+)\.\s+(.*)$', l)
        if m:
            flush()
            n, block = int(m.group(1)), [m.group(2)]
        elif n:
            block.append(l)
    flush()
    return out, passages


def parse_so(w):
    ls = lines(w, 'amp-so.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    # La tabla numera mal una fila ("15" donde va la 14): se leen en orden.
    rows = table_rows(ls, t)[1:]
    blocks, cur = [], None
    for l in ls[:t]:
        m = re.match(r'^Pregunta (\d+)\.\s*(.*)$', l)
        if m:
            cur = dict(n=int(m.group(1)), lines=[m.group(2)])
            blocks.append(cur)
        elif cur is not None:
            cur['lines'].append(l)
    out = []
    for b in blocks:
        stem, opts = split_options(b['lines'])
        r = rows[b['n'] - 1]
        out.append(item('soc', b['n'], 'so', 'Sociales — banco nivel alto', stem, opts, letter(r[1]), clean(r[3]),
                        level(r[2]), '', imgs_of(b['lines'])))
    return out, {}


def parse_ci(w):
    ls = lines(w, 'amp-ci.txt')
    t = next(i for i, l in enumerate(ls) if l.startswith('TABLA DE RESPUESTAS'))
    rows = {int(r[0]): r for r in table_rows(ls, t)[1:]}
    blocks, cur, waiting = [], None, True
    for l in ls[1:t]:
        s = l.strip()
        if not s:
            continue
        # Una pregunta empieza con número tras la justificación de la anterior
        # (la 14 viene tecleada como "4.": se numera por posición).
        m = re.match(r'^\d+\.\s+(.*)$', s)
        if m and waiting:
            cur = dict(n=len(blocks) + 1, lines=[m.group(1)], exp='', key=None)
            blocks.append(cur)
            waiting = False
        elif s.startswith('Justificación:') and cur:
            m2 = re.match(r'^Justificación:\s*La respuesta correcta es ([A-D])\.\s*(.*)$', s)
            cur['key'], cur['exp'] = m2.group(1), m2.group(2)
            waiting = True
        elif cur and not waiting:
            cur['lines'].append(s)
    out = []
    for b in blocks:
        r = rows[b['n']]
        assert r[1][0] == b['key'], ('ciudadanas', b['n'], r[1], b['key'])
        stem, opts = split_options(b['lines'])
        out.append(item('soc', b['n'], 'ci', 'Competencias ciudadanas — banco nivel alto', stem, opts, letter(b['key']),
                        clean(b['exp']), level(r[3]), r[2]))
    return out, {}


def parse_all(work):
    items, passages = [], {}
    # El orden fija los ids (ver el docstring): no cambiarlo.
    parts = [parse_bi(work), parse_qu(work), parse_fi(work),
             parse_lectura(work, 'amp-l1.txt', 'l1', 'la', 'Lectura crítica — banco nivel alto, vol. I'),
             parse_lectura(work, 'amp-l2.txt', 'l2', 'lb', 'Lectura crítica — banco nivel alto, vol. II'),
             parse_lectura(work, 'amp-l3.txt', 'l3', 'lc', 'Lectura crítica — banco nivel alto, vol. III'),
             parse_li(work), parse_so(work), parse_ci(work)]
    for its, pas in parts:
        items += its
        passages.update(pas)
    return dict(items=items, passages=passages)


# ── Imágenes ─────────────────────────────────────────────────────────────────
# Se retiran porque revelan la respuesta, están vacías o no corresponden al
# enunciado. La pregunta se entiende sin ellas (el enunciado se ajusta en AMP_FIX).
AMP_DROP_IMAGES = {
    'soc-69',   # matriz con texto ilegible
}


def _crop(box):
    return lambda im: im.crop(box)


def _white(box):
    def f(im):
        from PIL import ImageDraw
        im = im.copy()
        ImageDraw.Draw(im).rectangle(box, fill='white')
        return im
    return f


AMP_IMG_OPS = {
    ('bi', 'image2'): _crop((0, 0, 309, 271)),    # el pie decía "Trisomía 21"
}


# ── Correcciones ─────────────────────────────────────────────────────────────
def _rep(q, pairs, field='stem'):
    vals = list(q[field])
    for a, b in pairs:
        assert any(a in v for v in vals), (q.get('num'), a)
        vals = [v.replace(a, b) for v in vals]
    return {**q, field: vals}


AMP_FIX = {
    # ── Biología ──
    # bio-29: pregunta partida por la imagen; el pie se recortó porque decía la respuesta.
    'bio-29': lambda q: {**q, 'stem': ['La imagen muestra el cariotipo de una persona (fuente: Wellcome Collection). Con base en la observación del cariotipo, ¿cuál de las siguientes afirmaciones es correcta?']},
    # bio-31: el Word habla de una "línea punteada" que la gráfica no tiene.
    'bio-31': lambda q: _rep(q, [('La línea punteada indica el nivel basal (90 mg/dL).', 'El nivel basal es de 90 mg/dL.')]),
    # bio-33: "solo podían nacer hijos A o B" no sustenta la sospecha: el hijo es A.
    'bio-33': lambda q: _rep(q, [('solo podían nacer hijos A o B', 'solo podían nacer hijos AB u O')]),
    # bio-49: el enunciado decía 10.000 kcal y la pirámide 1.000. La clave C de la
    # tabla solo es cierta con la cifra de la imagen; su justificación se enredaba.
    'bio-49': lambda q: {**_rep(q, [('10,000 kcal', '1.000 kcal')]), 'options': ['1.000 kcal', '100 kcal', '10 kcal', '1 kcal'], 'correct': 2},

    # ── Física ──
    'fis-30': lambda q: _rep(q, [('quadruplica', 'cuadruplica')], 'options'),
    # fis-43: la clave decía "menor", pero si se suelta más alto y se calcula con
    # el h₀ de referencia, h₁ crece y el denominador no: el valor sale MAYOR.
    'fis-43': lambda q: {**_rep(q, [('superior a h0 en una de las pruebas, ¿cómo', 'superior a h0 en una de las pruebas, pero en el cálculo sigue usando h0, ¿cómo')]), 'correct': 0},
    # fis-44: ninguna opción era correcta: la orbital es la MITAD de la de escape.
    'fis-44': lambda q: {**q, 'options': [q['options'][0], 'Es la mitad de la velocidad de escape.', q['options'][2], q['options'][3]]},
    # fis-53: colgado de un resorte, en el equilibrio se anula la fuerza neta, no la elástica.
    'fis-53': lambda q: _rep(q, [('la aceleración y la fuerza elástica son nulas', 'la aceleración y la fuerza neta son nulas')], 'options'),
    'fis-54': lambda q: _rep(q, [('na onda electromagnética', 'Una onda electromagnética')]),

    # ── Química ──
    'qui-52': lambda q: _rep(q, [('quadruplica', 'cuadruplica')], 'options'),

    # ── Lectura ──
    'lec-108': lambda q: _rep(q, [('sea participe activo', 'sea partícipe activo')], 'options'),
    'lec-125': lambda q: _rep(q, [('carácter existential', 'carácter existencial')]),
    'lec-139': lambda q: _rep(q, [('Demonstrar', 'Demostrar')], 'options'),

    # ── Sociales ──
    'soc-51': lambda q: _rep(q, [('contrataren', 'contraten')], 'options'),
    'soc-52': lambda q: _rep(q, [('dentro de los fronteras', 'dentro de las fronteras')]),
    # soc-56: 1928 no es "finales del siglo XIX".
    'soc-56': lambda q: _rep(q, [('A finales del siglo XIX, la Masacre', 'A finales de la década de 1920, la Masacre')]),
    'soc-57': lambda q: _rep(q, [('por encima del dos dígitos', 'por encima de los dos dígitos')], 'options'),
    'soc-69': lambda q: {**q, 'stem': q['stem'][1:]},
    'soc-77': lambda q: _rep(q, [('soberanías regionales soberanas', 'soberanías regionales')], 'options'),

}

AMP_EXPLAIN = {
    'bio-49': 'Con una eficiencia del 10 % por nivel: 1.000 kcal (productores) → 100 kcal (consumidores primarios) → 10 kcal (consumidores secundarios). Es lo que muestra la pirámide.',
    'fis-43': 'Si la pelota se suelta desde más arriba, el rebote h₁ también es mayor. Como el cálculo sigue usando el h₀ de referencia (más pequeño que la altura real), el cociente h₁/h₀ crece y el coeficiente sale artificialmente mayor.',
    'fis-44': 'Con g/4 = GM/r², el radio orbital es r = 2R. La velocidad orbital es √(GM/2R) y la de escape √(2GM/R). Su cociente es √(1/4) = 1/2: la orbital es la mitad de la de escape.',
    'fis-53': 'En el punto de equilibrio el desplazamiento respecto al centro es cero (x = 0). Como la fuerza restauradora es F = −kx y la aceleración a = −ω²x, ambas se anulan. La energía cinética y la velocidad alcanzan ahí su valor máximo.',
    'lec-87': 'El autor critica el sesgo de confirmación y el inductivismo ingenuo, donde el investigador recopila únicamente datos empíricos que se ajusten a su hipótesis previa sin ponerla verdaderamente a prueba.',
    'lec-99': 'El mayor riesgo normativo de restringir la tolerancia a los “intolerantes” radica en la arbitrariedad de quién ostenta la facultad institucional de definir quién es “intolerante”.',
    'soc-91': 'Los actores directamente afectados por la medida son estudiantes, profesores y padres. Los proveedores de telefonía móvil tienen un interés comercial, pero no son parte del conflicto escolar ni su perspectiva es relevante para la decisión pedagógica.',
    'soc-102': 'La Sentencia C-355 de 2006 despenalizó el aborto en tres causales: violación, malformación grave del feto y riesgo para la vida o salud de la madre (la C-055 de 2022 lo amplió después hasta la semana 24). Las demás opciones no corresponden a las causales establecidas por la Corte.',
}


# ── Pistas ───────────────────────────────────────────────────────────────────
AMP_HINTS = {
    # Biología
    'bio-26': '¿Qué colores de la luz absorbe mejor la clorofila? ¿Por qué vemos verdes las plantas?',
    'bio-27': 'La variable independiente es la que el investigador cambia; la dependiente, la que mide.',
    'bio-28': 'Sigue la cadena: ¿quién se come directamente al fitoplancton?',
    'bio-29': 'Cuenta cuántos cromosomas hay en cada par. ¿Alguno tiene uno de más?',
    'bio-30': 'En un cruce de prueba, si todo saliera dominante la planta sería homocigota. ¿Salió así?',
    'bio-31': '¿Qué hormona hace que la glucosa entre a las células después de comer?',
    'bio-32': 'Un rasgo que ayuda a sobrevivir se vuelve más frecuente con las generaciones. ¿Cómo se llama ese proceso?',
    'bio-33': 'Haz el cruce: la madre aporta A o B y el padre, siempre O. ¿Qué grupos resultan?',
    'bio-34': 'Con luz, la planta hace fotosíntesis y también respira. Sin luz, ¿qué le queda?',
    'bio-35': 'Por dentro tienen los mismos huesos aunque por fuera sean distintos: ¿qué indica eso sobre su origen?',
    'bio-36': 'Los ribosomas fabrican proteínas. ¿Cuáles salen del retículo rugoso hacia el exterior de la célula?',
    'bio-37': 'La despolarización hace más positivo el interior de la neurona. ¿Qué ion entra?',
    'bio-38': '¿Para qué sirven los cloroplastos? ¿Recibe luz una raíz?',
    'bio-39': 'En el páramo hay mucha radiación solar y el aire es poco denso. ¿Contra qué protegen esos pelos?',
    'bio-40': 'Esas bacterias convierten el N₂ del aire en formas que las plantas pueden usar.',
    'bio-41': 'Para probar una hipótesis, cambia solo la variable de interés y mide un resultado.',
    'bio-42': 'Sin células beta no hay insulina. ¿Qué pasa con la glucosa que no puede entrar a las células?',
    'bio-43': 'El ventrículo derecho lleva sangre sin oxígeno y el izquierdo, sangre oxigenada. ¿Qué pasa si se comunican?',
    'bio-44': 'La auxina es la hormona que alarga las células.',
    'bio-45': 'Al principio la producción sube y luego se estabiliza: algo más empieza a limitarla.',
    'bio-46': 'Hipertónica significa más solutos afuera. El agua se mueve hacia donde hay más solutos.',
    'bio-47': 'Las enzimas tienen un pH óptimo. ¿Qué les pasa fuera de él?',
    'bio-48': 'La planta obtiene polinización y el insecto, alimento. ¿Cómo se llama esa relación?',
    'bio-49': 'Solo pasa el 10 % de la energía a cada nivel. Mira la pirámide y baja dos niveles desde los productores.',
    'bio-50': 'El estudiante cambia la luz y cuenta las semillas germinadas. ¿Cuál de las dos es el resultado medido?',
    'bio-51': 'Piensa en para qué sirve cada molécula: una guarda información por mucho tiempo y la otra cumple funciones temporales.',
    'bio-52': 'Si el neurotransmisor no puede unirse a su receptor, ¿llega la señal a la siguiente neurona?',
    'bio-53': 'Un alelo recesivo puede “esconderse” en los individuos heterocigotos.',
    'bio-54': 'El grupo control es el que no recibe el tratamiento que se quiere probar.',
    'bio-55': 'Sin descomponedores, ¿qué pasa con la materia orgánica muerta y sus nutrientes?',
    # Química
    'qui-26': 'Cuenta las moles de gas a cada lado de la ecuación. Al subir la presión, ¿hacia dónde se desplaza?',
    'qui-27': 'Busca el reactivo límite: 1 mol de N₂ necesita 3 de H₂. ¿Alcanzan las 18 moles de H₂?',
    'qui-28': 'Mira el signo de ΔH. Si la reacción libera calor, ¿qué efecto tiene calentarla?',
    'qui-29': 'Compara 1 atm con la presión del punto triple. ¿Por debajo de ella puede existir el líquido?',
    'qui-30': 'El estado supercrítico exige superar dos valores a la vez. ¿Cuáles?',
    'qui-31': '¿Qué ocurre con un gas por encima de su temperatura crítica?',
    'qui-32': 'Compara los experimentos 1 y 2: se duplica la concentración. ¿Qué le pasa a la velocidad?',
    'qui-33': 'Un catalizador abre un camino más fácil, pero no cambia la energía de reactivos ni de productos.',
    'qui-34': 'Revisa qué factores cambian respecto al experimento 4 y si cada uno acelera o frena la reacción.',
    'qui-35': 'Uno de los ácidos se disocia por completo y el otro solo en parte. ¿Cuál deja más H₃O⁺?',
    'qui-36': 'Agregas un ion que ya está en los productos. ¿Hacia dónde se desplaza el equilibrio?',
    'qui-37': 'El indicador debe cambiar de color cerca del pH del punto de equivalencia: 8,7.',
    'qui-38': 'A 40 °C, ¿cuántos gramos de KNO₃ caben en 100 g de agua? Compáralo con los 80 g disueltos.',
    'qui-39': 'Si al calentar se disuelve menos, ¿el proceso de disolución libera o absorbe calor?',
    'qui-40': 'Busca una temperatura en la que una sal siga disuelta y la otra ya no quepa.',
    'qui-41': 'El OH⁻ reemplaza al Cl en un carbono secundario. ¿Qué función orgánica resulta?',
    'qui-42': 'Los grupos alquilo donan electrones. ¿Qué carbocatión tiene más grupos alquilo?',
    'qui-43': 'Base fuerte, alcohol y calor favorecen quitar átomos en lugar de sustituirlos. ¿Qué enlace se forma?',
    'qui-44': 'Se reduce el de mayor E° y el otro se oxida. E°celda = E°cátodo − E°ánodo.',
    'qui-45': 'Los electrones van por el cable. ¿Qué pasa con las cargas que se acumulan en cada vaso?',
    'qui-46': 'En la ecuación de Nernst, Q = [Zn²⁺]/[Cu²⁺]. Si baja [Cu²⁺], ¿qué le pasa a Q y al voltaje?',
    'qui-47': 'Todas tienen 10 electrones. ¿Cuál tiene más protones atrayéndolos?',
    'qui-48': 'En un periodo, la energía de ionización tiende a crecer hacia la derecha. ¿Cuál está más a la derecha?',
    'qui-49': 'En un periodo, la electronegatividad cambia de manera continua de izquierda a derecha. ¿En qué sentido?',
    'qui-50': 'Usa PV = nRT con las 2 moles totales. La presión parcial depende de la fracción molar.',
    'qui-51': 'Ley de Graham: la velocidad es inversamente proporcional a la raíz de la masa molar.',
    'qui-52': 'La energía cinética media y la presión son proporcionales a la temperatura absoluta a volumen fijo.',
    'qui-53': 'Misma fórmula molecular. ¿Qué grupo funcional tiene cada uno?',
    'qui-54': 'Un carbono quiral está unido a cuatro grupos distintos. Revisa el carbono que lleva el OH.',
    'qui-55': '¿Qué interacción intermolecular pueden formar los alcoholes por tener OH y el éter no?',
    # Física
    'fis-26': 'Escribe la condición de deslizamiento: ¿qué le pasa a la masa cuando igualas las dos fuerzas?',
    'fis-27': 'En un ciclo la energía interna vuelve a su valor inicial. Aplica la primera ley con ΔU = 0.',
    'fis-28': 'T² = (4π²/g)·L: la pendiente es lo que multiplica a L. ¿Qué hay que cambiar para duplicarla?',
    'fis-29': 'Al tocarse dos esferas idénticas, la carga total se reparte por igual. Hazlo dos veces.',
    'fis-30': 'v = √(T/μ). Reemplaza 2T y μ/2 y simplifica.',
    'fis-31': '¿Qué le pasa a un conductor metálico cuando circula mucha corriente? ¿Y a su resistencia?',
    'fis-32': 'De subida, el aire frena junto con la gravedad. De bajada, el aire se opone a ella.',
    'fis-33': 'Cuando la fuente se acerca, los frentes de onda se apretujan delante de ella.',
    'fis-34': 'La reflexión interna total depende del ángulo crítico en la frontera núcleo-revestimiento.',
    'fis-35': 'El peso no cambia. Si el líquido es menos denso, ¿tiene que desplazar más o menos volumen?',
    'fis-36': 'Las tres fuerzas tienen igual magnitud y apuntan a ángulos de 120° entre sí. Súmalas como vectores.',
    'fis-37': 'La aceleración en el plano es a = g·sen θ. ¿El seno se duplica si se duplica el ángulo?',
    'fis-38': 'Adiabático significa Q = 0. Si el gas hace trabajo, ¿de dónde saca esa energía?',
    'fis-39': 'Un condensador descargado no se opone al principio; cargado, ya no deja pasar corriente.',
    'fis-40': '¿La velocidad del sonido en un gas depende de la temperatura?',
    'fis-41': 'Misma masa pero distinta densidad: ¿cuál desplaza más agua y recibe más empuje?',
    'fis-42': 'La fuerza magnética actúa como centrípeta: despeja R y reemplaza 2v y 2B.',
    'fis-43': 'Si la soltó más alto, rebota más alto; pero el h0 del cálculo no cambió. ¿Qué le pasa al cociente?',
    'fis-44': 'Con g/4, el radio orbital es 2R. Escribe las dos velocidades y divide una entre la otra.',
    'fis-45': 'Separación entre franjas: Δy = λL/d. ¿Qué le pasa a la longitud de onda dentro del agua?',
    'fis-46': 'Partiendo del reposo, x = ½at². Si el eje horizontal es t², ¿qué queda como pendiente?',
    'fis-47': '¿De qué soporte está más cerca la persona? Ese soporte carga más peso.',
    'fis-48': 'En un gas ideal, la energía interna solo depende de la temperatura.',
    'fis-49': 'Campo de un solenoide: B = μnI. ¿Qué conviene aumentar?',
    'fis-50': 'La velocidad horizontal no cambia y la vertical crece. ¿Qué le pasa a la tangente del ángulo?',
    'fis-51': 'Corrientes en el mismo sentido: revisa bien el motivo de cada opción, no solo si dice atractiva o repulsiva.',
    'fis-52': 'Velocidad alta y presión baja en el mismo punto de un fluido: ¿qué principio relaciona esas dos cosas?',
    'fis-53': 'En el equilibrio la aceleración es cero. ¿Dónde es máxima la velocidad en un MAS?',
    'fis-54': 'E, B y la dirección de propagación son perpendiculares entre sí.',
    'fis-55': '¿Puede una máquina real superar a la máquina ideal de Carnot?',
    # Lectura — vol. I
    'lec-76': 'Fíjate en la frase “no navega voluntariamente; es arrastrado”.',
    'lec-77': '“Dopaminérgicos” es un término de la neurociencia. ¿Es poesía o una explicación técnica?',
    'lec-78': 'El autor dice que creemos usar la técnica “cuando en rigor” ocurre lo contrario.',
    'lec-79': 'Si la técnica determina hasta nuestro pensamiento, ¿qué tan real es elegir usarla?',
    'lec-80': 'Lee el mensaje de la balanza: dice qué NO es la escasez y qué sí es.',
    'lec-81': 'El ícono acompaña la frase “Desequilibrio distributivo”. ¿Qué idea resume?',
    'lec-82': 'El autor dice “no obligados por una fuerza mayor”. Entonces, ¿de quién depende el poder?',
    'lec-83': 'Bastaría con dejar de hacer algo: ¿qué tan poco se necesita para acabar con el poder del tirano?',
    'lec-84': 'En ese lugar ni siquiera hay río. ¿Qué busca un político que promete cosas sin sentido?',
    'lec-85': 'Le señalan el absurdo y, en vez de corregirlo, promete algo aún más absurdo.',
    'lec-86': 'Busca la palabra que el texto opone a “verificabilidad”.',
    'lec-87': 'Si solo buscas lo que confirma tu idea, siempre lo encontrarás. ¿Qué método se critica?',
    'lec-88': 'Lee la última frase: “la nada era la única sustancia que le pertenecía”.',
    'lec-89': 'Mata a quienes le mostraron lo que no quería ver. ¿Qué hace el poder con esa verdad?',
    'lec-90': 'Lee el resto de la frase: ¿en qué “ciclo” quedó metido el ocio?',
    'lec-91': 'Ya no se descansa para disfrutar, sino para volver a producir. ¿Qué se pone por encima de qué?',
    'lec-92': 'El texto llama al eufemismo “instrumento de anestesia”. ¿Qué adormece?',
    'lec-93': 'Si las palabras cambian cómo vemos los hechos, ¿el lenguaje solo refleja la realidad?',
    'lec-94': 'Lee la frase destacada de la infografía: ¿qué mito quiere desmontar?',
    'lec-95': '¿Esa frase contradice los datos o resume lo que los datos muestran?',
    'lec-96': 'El pasado ya no es, el futuro aún no es y el presente pasa. ¿Qué queda?',
    'lec-97': 'Lo sé si nadie pregunta; no lo sé si debo explicarlo. ¿Qué diferencia hay entre vivirlo y definirlo?',
    'lec-98': 'Lee la última frase: ¿qué propone hacer con los intolerantes y para qué?',
    'lec-99': '¿Quién decide quién es “intolerante”? Piensa en cómo podría abusarse de ese poder.',
    'lec-100': 'Fíjate en lo que el sabio dice que pasa si quitas una ilusión sin ofrecer nada a cambio.',
    # Lectura — vol. II
    'lec-101': 'El texto aclara lo que el “fin de la historia” NO significa. ¿Qué sí significa?',
    'lec-102': 'Un buen contraargumento muestra que el modelo tiene problemas sin resolver, no solo que pasan cosas.',
    'lec-103': 'El texto dice “la única finalidad”. ¿Cuál es?',
    'lec-104': 'Paternalismo es intervenir “por tu propio bien”. Lee la última frase de Mill.',
    'lec-105': 'Beneficio en un lugar y costo en otro: ¿quién paga la tecnología limpia?',
    'lec-106': 'La ironía dice algo que parece cierto para revelar lo contrario. ¿Es “inmaterial” una mina de cobalto?',
    'lec-107': 'Rousseau pide protección y a la vez “quedar tan libre como antes”.',
    'lec-108': 'Solo te obedeces a ti mismo si participas en crear la ley que cumples.',
    'lec-109': 'Lee la última oración: ¿qué capacidad humana destruye esa memoria ilimitada?',
    'lec-110': 'Es una metáfora: nadie está en prisión. ¿Qué es lo que persigue para siempre a la persona?',
    'lec-111': 'Un papel en blanco no tiene nada escrito todavía. ¿De dónde vienen entonces las ideas?',
    'lec-112': '¿Qué escuela sostiene justo lo contrario de que todo viene de la experiencia?',
    'lec-113': 'Compara lo que cuentan los hombres (victorias, tanques) con lo que cuentan las mujeres (barro, dolor).',
    'lec-114': '¿Para quién resulta incómodo un relato sin héroes ni gloria?',
    'lec-115': 'Lee: “Todo lo que era vivido directamente se ha alejado en una representación”.',
    'lec-116': 'Piensa en las fotos y los perfiles de las redes: ¿son la vida o su representación?',
    'lec-117': 'Busca la palabra “incertidumbre” en el texto.',
    'lec-118': 'Si usan el mismo circuito que las adicciones, ¿es casualidad o un diseño pensado para eso?',
    'lec-119': 'Sancho ve molinos y don Quijote, gigantes. ¿Qué representa cada mirada?',
    'lec-120': 'Don Quijote no revisa lo que ve: descalifica a quien lo corrige. ¿Qué protege así?',
    'lec-121': 'Gigante en una cosa y enano en otra: ¿en cuáles?',
    'lec-122': 'Si el problema es que la técnica superó a la ética, ¿qué debería hacerse con la técnica?',
    'lec-123': 'Lee la primera oración: ¿qué pesa menos y qué pesa más?',
    'lec-124': 'Para debatir hay que acordar al menos algunos hechos. ¿Qué pasa si eso desaparece?',
    'lec-125': 'El manifiesto habla de “la continuación misma de la especie humana”.',
    # Lectura — vol. III
    'lec-126': 'Compara en la infografía los litros de una camiseta con el consumo diario de una persona.',
    'lec-127': '“Falsa sostenibilidad” y “enmascara”: ¿el autor elogia o denuncia?',
    'lec-128': '¿El párrafo 2 da un ejemplo, refuta el párrafo 1 o muestra lo que este provoca?',
    'lec-129': 'Sigue la línea punteada naranja del gráfico: ¿sube o baja? ¿Hasta qué valores llega?',
    'lec-130': '“Deliberado” significa hecho a propósito. ¿Quién se beneficia de que no dejes la pantalla?',
    'lec-131': 'El párrafo 3 conecta la atención con el “juicio crítico”.',
    'lec-132': 'Mira el recuadro central del esquema: ¿qué ocurre allí y qué falta?',
    'lec-133': '“Extractivismo” viene de sacar recursos de la tierra. ¿Qué se saca aquí?',
    'lec-134': 'Ponte del lado de las empresas: ¿qué dirían que se perdería si deben pagar por los datos?',
    'lec-135': 'Lee: “no para acoger al ciudadano, sino para…”.',
    'lec-136': '“Silenciosa” porque nadie te lo ordena. ¿Quién controla entonces tu comportamiento?',
    'lec-137': 'El párrafo 2 dice que la miseria se invisibiliza “en lugar de” algo.',
    'lec-138': 'Busca en el párrafo 2 de qué “se nutren” los algoritmos.',
    'lec-139': 'El prejuicio se escribe con números. ¿Qué apariencia adquiere así?',
    'lec-140': 'El texto habla de un “mito”. ¿Qué creencia sobre los algoritmos quiere desmontar?',
    # Lectura — infografías
    'lec-141': 'Pasa todo a litros: calcula el ahorro de la ducha y el de la lavadora, y compáralo con 600 L.',
    'lec-142': 'Fíjate en la palabra “hasta” y compara 200 L con el consumo normal del inodoro.',
    'lec-143': '¿El gráfico y el recuadro hablan de lo mismo? Uno trata del uso y el otro, de…',
    'lec-144': '¿Es cierto que la ducha es lo que más consume? ¿Y que eso solo resuelve todo el problema?',
    'lec-145': 'Sigue la franja de “no se separan”: se divide en dos caminos. ¿Cuál va al relleno?',
    'lec-146': 'Compara cuántos kg se pierden en cada punto de la ruta. ¿Dónde está la mayor pérdida?',
    'lec-147': 'Hay una frase en la infografía que explica el grosor de las franjas.',
    'lec-148': 'La persona ya separa sus botellas. Busca qué le pasa al plástico DESPUÉS de separarse.',
    'lec-149': 'Resta el valor de 10–12 años al de 16–18 en cada tipo de uso.',
    'lec-150': 'Revisa las barras amarillas de los tres grupos y verifica cada afirmación con los números.',
    'lec-151': 'La conclusión habla de rendimiento académico. ¿Algún dato de la infografía lo mide?',
    'lec-152': 'Lee la nota metodológica: ¿a quiénes se encuestó y a quiénes no?',
    'lec-153': 'Marca los modos con 40 minutos o menos y luego los de menos de 500 g. ¿Cuáles están en las dos listas?',
    'lec-154': 'Calcula las emisiones de las 4 personas antes y después, y réstalas.',
    'lec-155': 'Revisa la columna de costo: ¿la moto es de verdad la más barata de todas?',
    'lec-156': '¿Qué cambia en el tráfico fuera de la hora pico?',
    'lec-157': 'La infografía define “pérdida” y “desperdicio” por separado. ¿Qué etapas incluye el desperdicio?',
    'lec-158': 'Pide proporción, no cantidad: divide lo que pierde cada etapa entre lo que recibe.',
    'lec-159': 'La pirámide invertida ordena las opciones. Ya no se puede prevenir: ¿cuál sigue?',
    'lec-160': 'Suma pérdida y desperdicio; luego calcula qué parte de ese total NO viene de los hogares.',
    # Sociales — nivel alto
    'soc-50': 'Resume qué defiende cada lado: uno habla de inversión y el otro de deuda con los territorios.',
    'soc-51': 'El analista habla de un desbalance productivo: ¿qué propuesta ataca esa causa?',
    'soc-52': 'Busca cuál fenómeno de hoy sigue tratando a ciudadanos como “enemigo interno”.',
    'soc-53': '¿Es consulta o es veto? Revisa qué derecho protege el Convenio 169 de la OIT.',
    'soc-54': 'Una rama limita a otra para que el poder no se concentre. ¿Cómo se llama ese principio?',
    'soc-55': 'Busca el punto en que uno dice que la rebaja beneficia a todos y el otro, que aumenta la desigualdad.',
    'soc-56': 'La empresa era estadounidense. ¿Qué temía el gobierno colombiano de esa potencia?',
    'soc-57': 'Para reforzar la relación, el gasto tiene que llegar a quienes menos tienen.',
    'soc-58': 'Se producían bienes de consumo, pero ¿de dónde venían las máquinas para producirlos?',
    'soc-59': 'Identifica qué derecho defiende cada parte: campesinos y alcaldía.',
    'soc-60': '“Concertación e interculturalidad”: ¿qué acción incluye de verdad a las comunidades?',
    'soc-61': 'Dos partidos se reparten todo. ¿Qué les pasa a las demás fuerzas políticas?',
    'soc-62': 'Imagina a un adulto mayor enfermo haciendo fila desde las 4:00 a. m.',
    'soc-63': 'Más personas mayores y menos jóvenes: ¿quién paga las pensiones?',
    'soc-64': 'Fíjate en el título de cada declaración: “del Hombre” frente a “de la Mujer”.',
    'soc-65': 'No hay impunidad total ni castigo igual al ordinario. ¿Qué se pide a cambio de una pena menor?',
    'soc-66': 'Llega mucha gente sin planeación y sin recursos. ¿Cómo quedan esos barrios?',
    'soc-67': 'La postura B no niega el problema: dice que el castigo golpea al más débil sin resolverlo.',
    'soc-68': 'Si la ley prohíbe comerciar con otros, ¿cómo consiguen las élites lo que quieren comprar?',
    'soc-69': 'Por un lado, derechos sociales garantizados; por otro, mercado y privatización.',
    'soc-70': 'Subir las tasas encarece el crédito. ¿Qué le pasa al consumo y a los precios?',
    'soc-71': 'Si muchos campesinos pierden su tierra, ¿quién la acumula?',
    'soc-72': 'La Constitución de 1991 define un Estado laico. ¿Puede exigir una religión para adoptar?',
    'soc-73': 'Etnocentrismo: juzgar a otras culturas desde la supuesta superioridad de la propia.',
    'soc-74': 'El río y las ciénagas forman un sistema. ¿Qué rompió el muro?',
    'soc-75': 'Totalitario viene de “total”: ¿qué aspectos de la vida quiere controlar el Estado?',
    'soc-76': 'No regresividad: no se puede retroceder en derechos ya alcanzados.',
    'soc-77': 'Modelo federal extremo: ¿qué pasa con el gobierno central y con los estados?',
    'soc-78': 'Se entrenó con datos de un pasado en el que contrataban sobre todo hombres.',
    'soc-79': 'Keynes defendía que en crisis el Estado debe actuar. ¿De qué forma?',
    # Competencias ciudadanas
    'soc-80': 'No todo trato diferente es discriminación. ¿Qué examen se aplica para saberlo?',
    'soc-81': 'Ningún derecho es absoluto. Busca la opción que no dé la razón siempre a una sola parte.',
    'soc-82': 'Son menores de edad. ¿Qué dice la Constitución sobre sus derechos frente a los de los demás?',
    'soc-83': 'La jurisdicción indígena es autónoma, pero ¿tiene algún límite?',
    'soc-84': 'La pena ya se cumplió y el delito no tiene relación con el cargo. ¿Qué derechos se afectan?',
    'soc-85': 'Pasa de un primer paso a una catástrofe sin justificar la cadena. ¿Qué falacia es esa?',
    'soc-86': 'Bajaron las cifras, pero ¿fue por las políticas o por otra razón?',
    'soc-87': 'Saca una conclusión sobre todos los jóvenes a partir de sus sobrinos.',
    'soc-88': '¿El oponente responde al argumento o ataca a la persona?',
    'soc-89': 'Busca la palabra que no admite ninguna excepción.',
    'soc-90': 'Cada parte representa una dimensión. ¿Quién no está en la mesa de negociación?',
    'soc-91': 'Hay tres actores directamente afectados. ¿Cuál no tiene relación con la decisión escolar?',
    'soc-92': 'Busca una opción con dos lados: un interés individual frente a un derecho colectivo.',
    'soc-93': 'Multiperspectivismo: una solución que recoja las preocupaciones de todas las partes.',
    'soc-94': 'Son tres posturas distintas. ¿Alguna agota por sí sola el problema?',
    'soc-95': 'Buscaba ayudar en una cosa y dañó otras. ¿Qué no se analizó?',
    'soc-96': 'La gente reaccionó a la norma comprando otro carro. ¿Se previó esa reacción?',
    'soc-97': 'Aumentó la asistencia, pero no la calidad. ¿Había escuelas suficientes?',
    'soc-98': 'Busca un efecto que el gobierno NO buscaba con el aumento.',
    'soc-99': 'El problema no se resolvió: se fue al barrio de al lado.',
    'soc-100': 'Se demanda una LEY por inconstitucional. ¿Qué acción sirve para eso?',
    'soc-101': 'El ambiente sano es un derecho colectivo. ¿Qué mecanismo lo protege?',
    'soc-102': 'Recuerda la Sentencia C-355 de 2006 y sus tres causales.',
    'soc-103': 'Es un delito. ¿Qué entidad investiga delitos, y cuál responde por faltas disciplinarias o fiscales?',
    'soc-104': 'El propio nombre de uno de los mecanismos indica para qué sirve.',
    'soc-105': 'Una medida de inclusión debe ser proporcional. ¿Qué opción no es extrema?',
    'soc-106': 'Haber consultado a otras comunidades, ¿reemplaza consultar a esta?',
    'soc-107': 'Lo expulsaron por expresar una crítica. ¿Qué derechos están en juego?',
    'soc-108': 'Es un acto general de la administración. ¿Qué acción procede contra esos actos?',
    'soc-109': 'Excluir a alguien por su edad: ¿qué derecho se vulnera?',
    'soc-110': 'Castigar más no funcionó. ¿Qué otras dimensiones tiene el consumo de drogas?',
    'soc-111': 'Si las estaciones quedan lejos de la gente, ¿quién las va a usar?',
    'soc-112': 'Sembrar es solo el comienzo. ¿Qué faltó después?',
    'soc-113': 'Si no hay alternativa barata, ¿el precio cambia lo que compran los de menos ingresos?',
    'soc-114': 'Producen suficiente, pero no tienen dónde vender.',
    'soc-115': 'Se restringen derechos fundamentales. ¿El control de la Corte debe ser débil o riguroso?',
    'soc-116': '¿Qué busca el sistema penal para adolescentes: castigar o resocializar?',
    'soc-117': 'Exigir un título antes de poder informar es un control previo. ¿Es compatible con la libertad de expresión?',
    'soc-118': 'Unos quieren ampliar el voto y otros dudan de la madurez. Busca esos dos principios.',
    'soc-119': 'Contratar a un familiar antepone lo personal al interés público. ¿Qué principio protege ese interés?',
}
