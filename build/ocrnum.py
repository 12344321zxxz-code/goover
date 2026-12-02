# OCR the question number next to each detected question position (right gutter), to check numbering.
import json, sys, subprocess, pymupdf as fitz
from PIL import Image
A = json.load(open('/home/claude/work/analysis.json'))
W = 1654
def ocr(img):
    img.save('/tmp/n.png')
    r = subprocess.run(['tesseract', '/tmp/n.png', '-', '--psm', '7', '-c', 'tessedit_char_whitelist=0123456789.'], capture_output=True, text=True)
    return r.stdout.strip().replace('.', '').strip()
out = {}
cache = {}
for exam, secs in A.items():
    d = fitz.open(f"/home/claude/work/named/{exam.replace(' ', '_')}_exam.pdf")
    for s in secs:
        if s['domain'] != 'quant': continue
        for i, q in enumerate(s['questions']):
            key = (exam, q['page'])
            if key not in cache:
                p = d[q['page'] - 1]; z = W / p.rect.width
                pm = p.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
                cache = {key: Image.frombytes('RGB', (pm.width, pm.height), pm.samples).convert('L')}
            im = cache[key]; H = im.height
            y = q['ny'] * H
            crop = im.crop((int(W * 0.85), int(y - 0.006 * H), int(W * 0.94), int(y + 0.022 * H)))
            crop = crop.resize((crop.width * 2, crop.height * 2))
            got = ocr(crop)
            out[f"{exam}|{s['num']}|{i+1}"] = got
            if got != str(i + 1): print('MISMATCH', exam, s['num'], 'pos', i + 1, 'ocr', repr(got), 'page', q['page'])
json.dump(out, open('/home/claude/work/ocr.json', 'w'), ensure_ascii=False)
print('done', len(out))
