"""Bancos «media o alta» con rejilla de Lectura crítica, Sociales y Ciudadanas
y Ciencias Naturales (Biología, Física y Química) — dic 2026.

«Preguntas de dificultad media o alta» de los productos CEINFES (simulacros GO,
AR y H, Saber PRO 2026 y Pensar), con su hoja de la rejilla «Rejillas CEINFES
por área — códigos guía 2022». Reemplazan a TODO el banco anterior de esas
áreas (lec-, soc-, bio-, fis-, qui-NN: documentos base y ampliación 2026).
Mismo formato y mismo parser que Matemáticas (matematicas.py); aquí va solo
lo propio de cada área.

    build(work, repo, save_jpg) → (preguntas, textos de apoyo, rondas)   (lo llama curate.py)

- Ids nuevos a propósito, con el número del Word: "lc-NNN" (Lectura), "sc-NNN"
  (Sociales), "bi-NNN", "fi-NNN", "qu-NNN" (Ciencias). El análisis de ítems
  agrupa por id y no debe mezclar respuestas con las del banco anterior.
- Cada pregunta se cruza con su fila de la rejilla: por el número del Word en
  Lectura y Sociales; por el ID Nebulosa en Ciencias (su hoja numera de corrido
  los tres documentos). El script falla si no coinciden el ID Nebulosa, la
  clave o la competencia.
- Biología incluye las 25 de «Ciencia, tecnología y sociedad» (así viene el Word).
- Dificultad REAL (Media → media; Difícil y Muy Difícil → dificil).
- Competencia: la de la rejilla (coincide una a una con la de la Guía Saber 11).
  La EVIDENCIA de la guía se elige dentro de esa competencia con
  `evidencia_lectura` / `evidencia_sociales` — criterio editorial, a revisar.
- Pista = la «Tarea» de la rejilla; si la fila no la trae, una pista general
  de la competencia (PISTA_GENERAL). Explicación = componente, tema y qué evalúa.
- Textos compartidos («Usa el texto compartido presentado antes de la pregunta
  N»): se publican como texto de apoyo (lcp-/scp-NNN, con el número de la
  pregunta que lo trae) y quedan fuera de las rondas predeterminadas, para no
  partir un texto entre rondas. En Lectura, además, el texto de cada pregunta
  suelta va como texto de apoyo propio (lct-NNN): se lee aparte en el celular.
"""
import os, re
from collections import Counter

import matematicas as M

AREAS = {
    'lectura': dict(txt='lc.txt', folder='lc', hoja='Lectura Crítica', prefijo='lc', total=193,
                    carpeta='lectura', archivo='rejillaBancoLectura.json', texto_aparte=250,
                    comp={'Identifica y entiende los contenidos explícitos de un texto': 'local',
                          'Comprende cómo se articulan las partes de un texto para darle un sentido global': 'global',
                          'Reflexiona a partir de un texto y evalúa su contenido': 'reflexion'},
                    # saberGuide.js: 25 / 42 / 33 % → 3 / 4 / 3 en 10 (mayor residuo).
                    cupo={'local': 3, 'global': 4, 'reflexion': 3}),
    'sociales': dict(txt='sc.txt', folder='sc', hoja='Sociales y Ciudadanas', prefijo='sc', total=227,
                     carpeta='sociales', archivo='rejillaBancoSociales.json', texto_aparte=700,
                     comp={'Pensamiento social': 'social',
                           'Interpretación y análisis de perspectivas': 'perspectivas',
                           'Pensamiento reflexivo y sistémico': 'reflexivo'},
                     # 30 / 40 / 30 % → 3 / 4 / 3.
                     cupo={'social': 3, 'perspectivas': 4, 'reflexivo': 3}),
}
_CIE_COMP = {'Uso comprensivo del conocimiento científico': 'uso', 'Explicación de fenómenos': 'explicacion', 'Indagación': 'indagacion'}
for _area, _pre, _txt, _n, _nombre in (('biologia', 'bi', 'bi.txt', 115, 'Biologia'),
                                       ('fisica', 'fi', 'fi.txt', 62, 'Fisica'),
                                       ('quimica', 'qu', 'qu.txt', 79, 'Quimica')):
    # 30 / 30 / 40 % → 3 / 3 / 4.
    AREAS[_area] = dict(txt=_txt, folder=_pre, hoja='Ciencias Naturales', prefijo=_pre, total=_n, cruce='nebulosa',
                        carpeta='ciencias', archivo=f'rejillaBanco{_nombre}.json', texto_aparte=700,
                        comp=_CIE_COMP, cupo={'explicacion': 3, 'uso': 3, 'indagacion': 4})
# Competencia de cada evidencia (primer número = afirmación), como en saberGuide.js.
_CIE_DE = {'1': 'explicacion', '2': 'explicacion', '3': 'explicacion', '4': 'uso', '5': 'uso',
           '6': 'indagacion', '7': 'indagacion', '8': 'indagacion', '9': 'indagacion'}
COMP_DE = {
    'lectura': {'1': 'local', '2': 'global', '3': 'reflexion'},
    'sociales': {'1': 'social', '2': 'social', '3': 'perspectivas', '4': 'perspectivas', '5': 'reflexivo', '6': 'reflexivo'},
    'biologia': _CIE_DE, 'fisica': _CIE_DE, 'quimica': _CIE_DE,
}

# Pistas para las filas de la rejilla sin «Tarea» (propuesta editorial, a revisar).
PISTA_GENERAL = {
    'local': 'Vuelve al texto y ubica exactamente la parte de la que habla la pregunta antes de mirar las opciones.',
    'global': 'Piensa qué papel cumple esa parte dentro de todo el texto y cómo se relaciona con lo que viene antes y después.',
    'reflexion': 'No te quedes en lo que dice el texto: pregúntate qué intención tiene el autor y si sus razones sostienen lo que afirma.',
    'social': 'Identifica qué concepto, institución o mecanismo describe la situación antes de mirar las opciones.',
    'perspectivas': 'Identifica quién habla en cada caso y qué intereses o puntos de vista defiende.',
    'reflexivo': 'Piensa en las distintas dimensiones del problema (económica, política, social, ambiental) y en los efectos de cada opción.',
    'uso': 'Identifica qué concepto científico está detrás de la situación antes de mirar las opciones.',
    'explicacion': 'Pregúntate por qué ocurre el fenómeno: busca la causa y el efecto antes de elegir.',
    'indagacion': 'Fíjate en qué se midió, qué cambió y qué se puede concluir solo con esos datos.',
}


# ── Evidencia de la Guía Saber 11 dentro de la competencia de la rejilla ─────
# ⚠️ Criterio editorial (a revisar por el equipo académico): la competencia es
# la de la rejilla y no se cambia; aquí solo se elige la evidencia que mejor
# describe lo que pide la pregunta (su texto, la «Tarea» y el componente).
def _hay(pat, t):
    return re.search(pat, t) is not None


def evidencia_lectura(comp, pregunta, fila, opciones_imagen):
    t = (pregunta + ' ' + str(fila.get('tarea') or '')).lower()
    cpt = fila.get('componente') or ''
    if comp == 'local':
        # 1.2 eventos y personajes narrados; 1.1 significado de elementos locales.
        if _hay(r'personaje|narrad|sucede|suceso|acontec|ocurre|ocurri|aconteci|evento|hecho que|lo que hace|lo que hizo', t):
            return '1.2'
        return '1.1'
    if comp == 'global':
        if opciones_imagen or _hay(r'gráfic|tabla|infograf|esquema|diagrama|caricatura|cómic|historieta|viñeta|imagen', t):
            return '2.5'
        if cpt == 'Dimensión enunciativa' or _hay(r'\bvoz\b|voces|narrador|enunciador|hablante|quien habla|interlocutor|diálogo', t):
            return '2.2'
        if _hay(r'estructura|función|párrafo|introducci|conclusi|título|secuencia|organiza|parte del texto', t):
            return '2.1'
        if cpt == 'Dimensión relacional intertextual' or _hay(r'relaci[oó]n entre|conector|se refiere|alude|expresi[oó]n .{0,40}(indica|introduce|cumple)|anterior', t):
            return '2.3'
        return '2.4'
    # Reflexión: el componente dice qué tipo de reflexión pide.
    por_cpt = {'Dimensión relacional intertextual': '3.2', 'Dimensión sociocultural': '3.5',
               'Dimensión valorativa': '3.3', 'Dimensión enunciativa': '3.4'}
    if cpt in por_cpt:
        return por_cpt[cpt]
    if _hay(r'estrateg|recurso|ironía|irónic|tono|persuad|convenc', t):
        return '3.4'
    return '3.1'


def evidencia_sociales(comp, pregunta, fila, opciones_imagen):
    t = (pregunta + ' ' + str(fila.get('tarea') or '')).lower()
    cpt = fila.get('componente') or ''
    if comp == 'social':
        if _hay(r'tutela|acción popular|acción de cumplimiento|derecho de petición|plebiscito|referendo|consulta popular|revocatoria|cabildo|iniciativa popular|mecanismo', t):
            return '1.4'
        if _hay(r'\brama|congreso|senado|cámara de representantes|presidente de la república|corte constitucional|corte suprema|fiscal|procurad|contralor|defensor del pueblo|registradur|organismo', t):
            return '1.3'
        if _hay(r'constituci|estado social de derecho|derechos? fundamental|derecho a la|derecho al', t):
            return '1.2'
        if cpt == 'El tiempo y las culturas':
            return '2.1' if _hay(r'siglo|década|época|periodo|período|cronol|ubica', t) else '2.2'
        if cpt.startswith('El espacio, el territorio'):
            return '2.3'
        return '1.1'
    if comp == 'perspectivas':
        if _hay(r'prejuicio|estereotip|intenci[oó]n|sesgo|discrimina|generaliza', t):
            return '3.3'
        if _hay(r'fuente', t) and _hay(r'argument|sustent|apoyar|confiab|limitaci|válid', t):
            return '3.2'
        if _hay(r'fuente|documento|discurso|carta|caricatura|fragmento', t) and _hay(r'contexto|época|periodo|período|siglo', t):
            return '3.1'
        if _hay(r'conflicto|soluci[oó]n|propuesta|acuerdo|mediaci|diálogo|dialog', t):
            return '4.3'
        if _hay(r'cosmovisi|ideolog|creencia|religi|valores|\brol', t):
            return '4.2'
        return '4.1'
    if _hay(r'efecto|consecuencia|impacto|medida|intervenci|implementa|aplicar|si se ', t):
        return '6.2'
    if _hay(r'modelo|teoría|enfoque', t):
        return '5.1'
    return '6.1'


def evidencia_ciencias(area, comp, pregunta, fila, opciones_imagen):
    """Ciencias: las evidencias de Uso y Explicación son propias de cada materia
    (circuitos y ondas → Física; reacciones y mezclas → Química; ecosistemas y
    organismos → Biología); las de Indagación son comunes."""
    t = (pregunta + ' ' + str(fila.get('tarea') or '')).lower()
    cpt = fila.get('componente') or ''
    cts = fila.get('materia') == 'Ciencia, tecnología y sociedad'
    if comp == 'indagacion':
        for pat, ev in ((r'qué pregunta|pregunta (de investigación|que se)', '6.1'),
                        (r'suficiente|pertinente|válid', '7.2'),
                        (r'comunica|informe|reporte', '7.1'),
                        (r'predic|esperaría|ocurrirá|sucederá|se espera', '7.4'),
                        (r'instrumento', '9.3'),
                        (r'registr|clasific', '9.4'),
                        (r'diseñ|experimento|montaje|procedimiento|grupo control|variable', '9.2'),
                        (r'gráfica que represent|tabla que represent|representa(n)? (mejor|correctamente) los datos', '8.2'),
                        (r'hipótesis|posible explicación|explicaci[oó]n (posible|más)', '9.1'),
                        (r'evidencia', '6.2'),
                        (r'conclu|se (puede|podría) (afirmar|concluir|deducir|inferir)', '7.3'),
                        (r'gráfic|tabla|datos|diagrama', '8.1')):
            if _hay(pat, t):
                return ev
        return '7.3'
    if cts:
        if comp == 'uso':
            return '5.7'
        if _hay(r'salud|enfermedad|vacuna|higiene|nutrici', t):
            return '1.1'
        if _hay(r'uso (correcto|seguro|adecuado)|artefacto|aparato|precauci', t):
            return '1.3'
        return '1.2'
    if area == 'fisica':
        if comp == 'uso':
            if _hay(r'circuito|resistenci|corriente|voltaje|bombill', t):
                return '4.1'
            if cpt == 'Eventos ondulatorios' or _hay(r'onda|sonido|frecuencia|longitud de onda|luz', t):
                return '5.1'
            if _hay(r'energía', t):
                return '5.2' if _hay(r'transforma|convierte', t) else '4.3'
            if _hay(r'fuerza|tensión|fricción|normal|peso', t):
                return '5.3'
            return '4.2'
        if _hay(r'modelo', t):
            return '3.1'
        if _hay(r'circuito|resistenci|corriente|voltaje', t):
            return '2.4'
        if cpt == 'Termodinámica' or _hay(r'calor|temperatura|térmic', t):
            return '2.6'
        if cpt == 'Eventos ondulatorios' or _hay(r'onda|sonido|frecuencia', t):
            return '2.7'
        return '2.5'
    if area == 'quimica':
        if comp == 'uso':
            if _hay(r'reacci|ecuaci|mol\b|moles|estequiom|balance|masa', t):
                return '4.6'
            if _hay(r'\bion|iones|enlace|electr|átomo|molécula|periódic', t):
                return '4.8'
            if _hay(r'elemento|compuesto|propiedad', t):
                return '5.6'
            return '4.7' if 'mezclas' in cpt else '4.8'
        if _hay(r'modelo', t):
            return '3.2'
        if _hay(r'reacci|ecuaci|mol\b|moles|estequiom|masa', t):
            return '2.1'
        if _hay(r'solub|disoluci|soluci[oó]n|gas|fase|separa|evapora|destila', t):
            return '2.3'
        return '2.2' if 'sustancias' in cpt else '2.3'
    # Biología
    eco = cpt == 'Ecosistémico'
    if comp == 'uso':
        return ('5.4' if eco else '5.5') if _hay(r'característic|identific', t) else ('4.5' if eco else '4.4')
    if _hay(r'modelo', t):
        return '3.3'
    if _hay(r'salud|enfermedad|vacuna', t):
        return '1.1'
    return '2.8' if eco else '2.9'


EVIDENCIA = {'lectura': evidencia_lectura, 'sociales': evidencia_sociales}
for _a in ('biologia', 'fisica', 'quimica'):
    EVIDENCIA[_a] = (lambda a: lambda *x: evidencia_ciencias(a, *x))(_a)


# ── Correcciones del Word (texto del volcado → reemplazo), por área ──────────
FIXES = {
    'biologia': [
        # Pregunta 16: las opciones C y D seguían como imagen de texto; A y B ya eran texto.
        ('[IMG:media/rId95.png]', 'Glóbulos rojos en el medio 1 con concentración más alta de iones en la solución. → '
         'Glóbulos rojos en el medio 2 con concentración más alta de iones en la célula. → '
         'Glóbulos rojos en el medio 3 con igual concentración de iones en la solución y en la célula.'),
        ('[IMG:media/rId98.png]', 'Glóbulos rojos en el medio 1 con concentración más alta de iones en la célula. → '
         'Glóbulos rojos en el medio 2 con concentración más alta de iones en la solución. → '
         'Glóbulos rojos en el medio 3 con concentración más alta de iones en la célula.'),
    ],
    'fisica': [
        # Pregunta 9: el enunciado entero era una imagen de texto.
        ('[IMG:media/rId58.png]', 'Un grupo de investigación encuentra que la intensidad I de una onda de sonido disminuye '
         'a medida que se aleja de la fuente según la ecuación I = k·x⁻², donde k es una constante y x se mide en metros; '
         'a un metro de distancia la intensidad de la onda es 100 W/m², la distancia a la cual la onda tendrá una '
         'intensidad de 6,25 W/m² es de'),
    ],
    'quimica': [
        # Pregunta 74: el enunciado entero era una imagen de texto.
        ('[IMG:media/rId365.png]', 'Al analizar una muestra se determinó que estaba compuesta en gran porcentaje por ⁵⁶₂₆Fe³⁺ '
         'y otro tanto por ⁵⁶₂₆Fe²⁺. Si la distribución del ⁵⁶₂₆Fe es [₁₈Ar] 4s² 3d⁶, es correcto afirmar que la '
         'configuración del ⁵⁶₂₆Fe³⁺ y ⁵⁶₂₆Fe²⁺ presentan, respectivamente'),
    ],
}


# ── Texto de apoyo ───────────────────────────────────────────────────────────
FUENTE = re.compile(r'^(Tomado|Adaptado|Fuente|Recuperado|Extraído)\b', re.I)

# Imágenes decorativas que se quitan (dic 2026): la portada del libro en
# «El rastro de tu sangre en la nieve» (textos de lc-001 a lc-003).
SIN_IMAGEN = {'lct-001', 'lct-002', 'lct-003'}


def _pasaje(stem, pub, pid):
    """Segmentos del texto (todo menos la pregunta) → texto de apoyo."""
    textos = [v for k, v in stem if k == 'texto']
    imgs = [] if pid in SIN_IMAGEN else [v for k, v in stem if k == 'img']
    fuente = [x for x in textos if FUENTE.match(x)]
    parrafos = [x for x in textos if not FUENTE.match(x)]
    p = {'intro': 'Lee el siguiente texto y responde.' if parrafos else 'Observa la siguiente imagen y responde.'}
    if parrafos:
        p['paragraphs'] = parrafos
    if imgs:
        p['images'] = [{'url': pub(pid if len(imgs) == 1 else f'{pid}-{k + 1}', v)} for k, v in enumerate(imgs)]
    if fuente:
        p['source'] = ' '.join(fuente)
    return p


def _tiempo(q, pasaje=None):
    chars = len(q['question']) + len(q.get('questionAfter', '')) + sum(len(o) for o in q['options'])
    chars += sum(len(x) for x in (pasaje or {}).get('paragraphs', []))
    figura = q.get('image') or q.get('optionImages') or '![' in q['question'] or (pasaje or {}).get('images')
    t = 45 + chars / 14 + (20 if figura else 0)
    return int(min(180, max(60, round(t / 15) * 15)))


# ── Rondas predeterminadas ───────────────────────────────────────────────────
def elegir_rondas(area, qs, compartidos):
    """Primera ronda: dificultad media; final: difícil. Cumple el reparto por
    competencia, reparte los componentes y prefiere las más cortas. Sin las de
    texto compartido (no deben quedar partidas entre rondas)."""
    cfg, comp_de = AREAS[area], COMP_DE[area]
    orden = {q['id']: i for i, q in enumerate(qs)}
    out = {}
    for r, dif in (('r1', 'media'), ('r2', 'dificil')):
        ronda, usados = [], Counter()
        for c, n in cfg['cupo'].items():
            libres = [q for q in qs if comp_de[q['evidencia'].split('.')[0]] == c and q.get('passageId') not in compartidos]
            cand = [q for q in libres if q['difficulty'] == dif]
            if len(cand) < n:
                # Pocas de esa dificultad en la competencia: se completa con la otra.
                print(f'  ⚠️ {area} {r}: {c} solo tiene {len(cand)} de dificultad {dif}; se completa con la otra')
                cand += [q for q in libres if q['difficulty'] != dif and q['id'] not in sum(out.values(), [])][:n - len(cand)]
            assert len(cand) >= n, (area, dif, c, len(cand))
            for _ in range(n):
                q = min((x for x in cand if x['id'] not in ronda),
                        key=lambda x: (usados[x['componente']], x['timeLimit'], x['id']))
                ronda.append(q['id'])
                usados[q['componente']] += 1
        out[r] = sorted(ronda, key=orden.get)
    return out


# ── Todo junto ───────────────────────────────────────────────────────────────
def _limpiar(ls):
    # "[IMG:…] delete": basura de la exportación pegada a una imagen (Lectura, pregunta 1).
    return [re.sub(r'(\[IMG:[^\]]+\])\s*delete\s*$', r'\1', l) for l in ls]


def _area(area, work, repo, save_jpg):
    cfg = AREAS[area]
    with open(os.path.join(work, cfg['txt']), encoding='utf-8') as f:
        ls = _limpiar([l.rstrip('\n') for l in f])
    rejilla = M.leer_rejilla(repo, cfg['hoja'])
    bloques = M._bloques(ls)
    nid_de = lambda b: int(re.search(r'ID Nebulosa: (\d+)', b['h1']).group(1))
    if cfg.get('cruce') == 'nebulosa':
        # Ciencias: una hoja para los tres documentos, numerada de corrido.
        rejilla = {f['nebulosaId']: f for f in rejilla.values()}
        assert len(bloques) == cfg['total'] and all(nid_de(b) in rejilla for b in bloques), f'{area}: el Word y la rejilla no cuadran'
    else:
        assert len(bloques) == cfg['total'] and sorted(rejilla) == [b['num'] for b in bloques], f'{area}: el Word y la rejilla no cuadran'

    def pub(nombre, archivo):
        save_jpg(M._abrir(work, archivo, cfg['folder']), f"{cfg['carpeta']}/{nombre}")
        return f"/preguntas/{cfg['carpeta']}/{nombre}.jpg"

    ref_re = re.compile(r'^Usa el texto compartido presentado antes de la pregunta (\d+)\.$')
    # Preguntas que traen un texto que otra reutiliza.
    con_seguidoras = {int(m.group(1)) for b in bloques for l in b['body'] for m in [ref_re.match(l.strip())] if m}
    pre = cfg['prefijo']
    preguntas, pasajes, filas, compartidos = [], {}, {}, set()
    for b in bloques:
        qid = f"{pre}-{b['num']:03d}"
        nid = nid_de(b)
        fila = rejilla[nid if cfg.get('cruce') == 'nebulosa' else b['num']]
        dif = re.search(r'Dificultad: (.+)$', b['h1']).group(1).strip()
        comp = re.search(r'Competencia: \d+ – ([^·]+)', b['h2']).group(1).strip()
        producto = re.search(r'Producto: [^(]*\(([^)]+)\)', b['h1'])
        if comp != fila['competencia'] and fila.get('materia') == 'Ciencia, tecnología y sociedad':
            # Las 25 de «Ciencia, tecnología y sociedad»: el Word dice «Biología ·
            # Indagación · Organísmico» y la rejilla otra competencia y componente.
            # Se sigue el Word (las revisadas preguntan por la investigación, lo
            # que en la guía es Indagación) y se avisan, para que lo revise el equipo.
            cpt_doc = re.search(r'Componente: \d+ – (.+)$', b['h2']).group(1).strip()
            print(f"  ⚠️ {qid}: rejilla «{fila['competencia']} / {fila['componente']}» ≠ Word «{comp} / {cpt_doc}»: se usa el Word")
            fila = {**fila, 'competencia': comp, 'componente': cpt_doc}
        assert (nid, b['clave'], comp) == (fila['nebulosaId'], fila['clave'], fila['competencia']), (area, b['num'], nid, fila)
        ckey = cfg['comp'][comp]

        stem, opts = M._parse(b['body'], fixes=FIXES.get(area, []))
        q = {'id': qid, 'area': area}
        ref = next((ref_re.match(v) for k, v in stem if k == 'texto' and ref_re.match(v)), None)
        if ref:
            # Reutiliza el texto de la pregunta N (publicado cuando se procesó N).
            q['passageId'] = f"{pre}p-{int(ref.group(1)):03d}"
            stem = [s for s in stem if not (s[0] == 'texto' and ref_re.match(s[1]))]
        elif len(stem) > 1 and stem[-1][0] == 'texto' and (
                b['num'] in con_seguidoras or sum(len(v) for k, v in stem[:-1] if k == 'texto') > cfg['texto_aparte']):
            pid = f"{pre}p-{b['num']:03d}" if b['num'] in con_seguidoras else f"{pre}t-{b['num']:03d}"
            pasajes[pid] = _pasaje(stem[:-1], pub, pid)
            stem = stem[-1:]
            q['passageId'] = pid
        if b['num'] in con_seguidoras:
            assert q.get('passageId') == f"{pre}p-{b['num']:03d}", (area, b['num'], 'el texto compartido no quedó como texto de apoyo')
            compartidos.add(q['passageId'])
        assert not any(k == 'texto' and 'texto compartido' in v.lower() for k, v in stem), (area, b['num'])
        # «Tomado de https://…» de una imagen o caricatura: no va en el
        # enunciado (quedaría antes de la pregunta); se cita en la explicación.
        fuentes = [v for k, v in stem if k == 'texto' and FUENTE.match(v)]
        stem = [s for s in stem if not (s[0] == 'texto' and FUENTE.match(s[1]))]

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
            q['image'] = pub(qid, imgs[0])
        else:
            k = 0
            partes = []
            for kind, v in stem:
                if kind == 'texto':
                    partes.append(v)
                else:
                    k += 1
                    partes.append(f'![Figura {k}]({pub(f"{qid}-{k}", v)})')
            q['question'] = '\n'.join(partes)
        assert q['question'], (area, b['num'])
        q['options'] = [t for t, _ in opts]
        con_img = [bool(i) for _, i in opts]
        assert all(len(i) <= 1 for _, i in opts) and (all(con_img) or not any(con_img)), (area, b['num'], opts)
        assert all(t or i for t, i in opts), (area, b['num'], opts)
        if any(con_img):
            q['optionImages'] = [pub(f'{qid}-{"abcd"[j]}', i[0]) for j, (_, i) in enumerate(opts)]
        q['correct'] = 'ABCD'.index(b['clave'])

        tema, comp_txt = fila['tema'], fila['componente']
        exp = f'Componente: {comp_txt}' + (f' · Tema: {tema}' if tema else '') + '.'
        if fila['evidencia']:
            exp += f' Qué evalúa: {M._cap(fila["evidencia"]).rstrip(".")}.'
        if fuentes:
            exp += ' Fuente: ' + ' '.join(fuentes).rstrip('.') + '.'
        q['explanation'] = exp
        q['hint'] = f'Lo que debes hacer: {M._cap(fila["tarea"])}' if fila['tarea'] else PISTA_GENERAL[ckey]
        q['difficulty'] = {'Media': 'media', 'Difícil': 'dificil', 'Muy Difícil': 'dificil'}[dif]
        q['topic'] = f'{comp_txt} — {tema}' if tema else comp_txt
        q['timeLimit'] = _tiempo(q, pasajes.get(q.get('passageId')))
        q['source'] = f'Simulacros CEINFES — {producto.group(1)}' if producto else 'Simulacros CEINFES'
        q['evidencia'] = EVIDENCIA[area](ckey, ' '.join(textos + q['options']), fila, any(con_img))
        assert COMP_DE[area][q['evidencia'].split('.')[0]] == ckey, (area, b['num'], q['evidencia'], ckey)
        q['componente'] = comp_txt
        q['nebulosaId'] = nid
        preguntas.append(q)
        filas[qid] = {**fila, 'numDocumento': b['num']}

    # Un texto reutilizado debe existir (la pregunta que lo trae va antes).
    faltan = {q['passageId'] for q in preguntas if q.get('passageId') and q['passageId'] not in pasajes}
    assert not faltan, (area, faltan)
    M._escribir_rejilla(repo, filas, hoja=cfg['hoja'], prefijo=pre, archivo=cfg['archivo'])
    rondas = elegir_rondas(area, preguntas, compartidos)
    print(area, len(preguntas), 'textos', len(pasajes), 'compartidos', len(compartidos),
          Counter(q['difficulty'] for q in preguntas), sorted(Counter(q['evidencia'] for q in preguntas).items()))
    return preguntas, pasajes, rondas


def build(work, repo, save_jpg):
    preguntas, pasajes, rondas = [], {}, {}
    for area in AREAS:
        qs, ps, rs = _area(area, work, repo, save_jpg)
        preguntas += qs
        pasajes.update(ps)
        rondas[area] = rs
    return preguntas, pasajes, rondas
