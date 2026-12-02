import pymupdf as fitz, os, sys
src, out, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
for f in sorted(os.listdir(src)):
    if not f.endswith('_exam.pdf'): continue
    d = fitz.open(os.path.join(src, f)); base = f[:-4]
    os.makedirs(os.path.join(out, base), exist_ok=True)
    for i, p in enumerate(d):
        z = width / p.rect.width
        p.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False).save(os.path.join(out, base, f'{i+1}.png'))
    print(base, len(d))
