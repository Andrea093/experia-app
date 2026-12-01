"""Arma el banco final de preguntas (lo llama build.py).
Uso: python curate.py <carpeta_de_trabajo> <repo>
Escribe <repo>/src/lib/questionBank.json y las imágenes en <repo>/public/preguntas/.

Desde dic 2026 las seis asignaturas son bancos «dificultad media o alta» con la
rejilla CEINFES: Matemáticas (matematicas.py) y Lectura, Sociales, Biología,
Física y Química (media_alta.py). Aquí solo se juntan, se verifican las rondas
predeterminadas y se escribe el JSON. El proceso anterior (parse.py, curate.py
con pistas y correcciones a mano, ampliacion.py, guia_mapeo.py) se retiró con
sus documentos; está en el historial de git.
"""
import json, os, sys
from collections import Counter
from PIL import Image

S, REPO = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from matematicas import build as build_matematicas
from media_alta import build as build_media_alta, COMP_DE, AREAS as MA_AREAS
import matematicas as M

AREAS = {
    'matematicas': {'label': 'Matemáticas', 'icon': '🔢'},
    'lectura':     {'label': 'Lectura crítica', 'icon': '📖'},
    'biologia':    {'label': 'Biología', 'icon': '🧬'},
    'quimica':     {'label': 'Química', 'icon': '⚗️'},
    'fisica':      {'label': 'Física', 'icon': '🧲'},
    'sociales':    {'label': 'Ciencias Sociales', 'icon': '🌎'},
}


def save_jpg(im, name):
    dst = os.path.join(REPO, 'public', 'preguntas', name + '.jpg')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if im.width > 1400:
        im = im.resize((1400, round(im.height * 1400 / im.width)), Image.LANCZOS)
    im.save(dst, 'JPEG', quality=84, optimize=True, progressive=True)


MATE_Q, MATE_P, MATE_R1, MATE_R2 = build_matematicas(S, REPO, save_jpg)
MA_Q, MA_P, MA_R = build_media_alta(S, REPO, save_jpg)
questions = MATE_Q + MA_Q
passages = {**MATE_P, **MA_P}
defaults = {'matematicas': {'r1': MATE_R1, 'r2': MATE_R2}, **MA_R}

# ── Verificación de las rondas predeterminadas ──────────────────────────────
# ⚠️ Regla de la Guía Saber 11: cada ronda de 10 cumple el reparto por
# competencia (misma cuenta que requiredDistribution en src/lib/saberGuide.js).
por_id = {q['id']: q for q in questions}
assert len(por_id) == len(questions), 'ids repetidos'
assert not [q['id'] for q in questions if not q.get('hint')], 'preguntas sin pista'
for area, r in defaults.items():
    for k in ('r1', 'r2'):
        ids = r[k]
        assert len(ids) == 10 and all(por_id[i]['area'] == area for i in ids), (area, k)
        if area == 'matematicas':
            reparto = Counter(por_id[i]['evidencia'][0] for i in ids)
            assert reparto == Counter(M.CUPO), (area, k, reparto)
        else:
            reparto = Counter(COMP_DE[area][por_id[i]['evidencia'].split('.')[0]] for i in ids)
            assert reparto == Counter(MA_AREAS[area]['cupo']), (area, k, reparto)

bank = {
    '_generado': 'NO EDITAR A MANO — lo genera scripts/banco-preguntas/build.py (ver CLAUDE.md §14).',
    'version': 1,
    'areas': AREAS,
    'passages': passages,
    'questions': questions,
    'defaults': defaults,
}
dst = os.path.join(REPO, 'src', 'lib', 'questionBank.json')
json.dump(bank, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('preguntas', len(questions), Counter(q['area'] for q in questions))
print('dificultad', Counter(q['difficulty'] for q in questions))
for a, v in defaults.items():
    print(a, 'r1', v['r1'], 'r2', v['r2'])
print('bytes', os.path.getsize(dst))
