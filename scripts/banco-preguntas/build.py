"""Regenera el banco de preguntas de las rondas en vivo desde los Word.

    python scripts/banco-preguntas/build.py
    node scripts/build-temas.mjs
    node scripts/build-rondas.mjs          # y luego la migración

Lee los .docx de scripts/data/banco-preguntas/ (más la rejilla
scripts/data/rejillas-ceinfes-2022.xlsx), escribe src/lib/questionBank.json,
src/lib/rejillaMatematicas.json, src/lib/rejillaBanco*.json y las imágenes en
public/preguntas/. Requiere Python 3 con Pillow y openpyxl
(pip install pillow openpyxl).
"""
import os, subprocess, sys, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(REPO, 'scripts', 'data', 'banco-preguntas')
# docx → (texto volcado, carpeta de imágenes). Todos con el formato «Preguntas
# de dificultad media o alta» (matematicas.py y media_alta.py).
DOCS = {
    'matematicas.docx': ('mt.txt', 'mt'),
    'lectura-critica.docx': ('lc.txt', 'lc'),
    'sociales.docx': ('sc.txt', 'sc'),
    'biologia.docx': ('bi.txt', 'bi'),
    'fisica.docx': ('fi.txt', 'fi'),
    'quimica.docx': ('qu.txt', 'qu'),
}

work = tempfile.mkdtemp(prefix='banco-preguntas-')
for docx, (txt, folder) in DOCS.items():
    path = os.path.join(SRC, docx)
    # --marks: conserva exponentes y subíndices de Word (cm³, t², H₂O).
    subprocess.run([sys.executable, os.path.join(HERE, 'dump.py'), path, os.path.join(work, txt), '--marks'], check=True)
    z = zipfile.ZipFile(path)
    os.makedirs(os.path.join(work, 'img', folder), exist_ok=True)
    for n in z.namelist():
        if (n.startswith('word/media/') or n.startswith('media/')) and os.path.basename(n):
            open(os.path.join(work, 'img', folder, os.path.basename(n)), 'wb').write(z.read(n))

subprocess.run([sys.executable, os.path.join(HERE, 'curate.py'), work, REPO], check=True)
print('Listo. Ahora: node scripts/build-temas.mjs && node scripts/build-rondas.mjs')
