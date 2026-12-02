# Builds the goover site data: verified question crops, chart blocks and solution crops for every quant mistake.
import json, os, io, sys, collections, pymupdf as fitz
from PIL import Image, ImageOps

W = '/home/claude/work'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/goover'
A = json.load(open(f'{W}/analysis.json'))
S = json.load(open(f'{W}/solidx.json'))
OCR = json.load(open(f'{W}/ocr.json'))
MJ = json.load(open(f'{W}/mistakes.json'))
M = MJ['mistakes']

# Manual fix, checked by eye: in אביב 2024 chapter 1, question 17 was cancelled (printed in gray, "השאלה בוטלה"),
# so detection found 19 numbers: 1-16 then 18-20. Insert a gap so positions line up with question numbers.
OVERRIDES = {('אביב 2024', 1): {'cancelled': [17]}}

for d in ('assets/q', 'assets/c', 'assets/s'):
    os.makedirs(f'{OUT}/{d}', exist_ok=True)

_docs = {}
def doc(exam, kind):
    k = (exam, kind)
    if k not in _docs: _docs[k] = fitz.open(f"{W}/named/{exam.replace(' ', '_')}_{kind}.pdf")
    return _docs[k]

def render(d, pno, width):
    p = d[pno]; z = width / p.rect.width
    pm = p.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False)
    return Image.frombytes('RGB', (pm.width, pm.height), pm.samples)

def trim(im, pad=12):
    g = ImageOps.invert(im.convert('L')).point(lambda v: 255 if v > 40 else 0)
    bb = g.getbbox()
    if not bb: return im
    x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))

def save(im, path):
    im.save(f'{OUT}/{path}', 'WEBP', quality=72, method=6)
    return path

def stack(parts):
    w = max(p.width for p in parts); h = sum(p.height for p in parts) + 16 * (len(parts) - 1)
    out = Image.new('RGB', (w, h), 'white'); y = 0
    for p in parts: out.paste(p, ((w - p.width) // 2, y)); y += p.height + 16
    return out

QW = 1240  # width for scanned exam pages

def section(exam, ch):
    sec = next(s for s in A[exam] if s['num'] == ch)
    qs = list(sec['questions'])
    for c in OVERRIDES.get((exam, ch), {}).get('cancelled', []):
        qs.insert(c - 1, None)
    return sec, qs

def question_img(exam, sec, qs, n):
    q = qs[n - 1]
    im = render(doc(exam, 'exam'), q['page'] - 1, QW)
    H = im.height
    top = max(0, int(q['top'] * H) - 6); bot = min(H, int(q['bottom'] * H) + 6)
    return trim(im.crop((0, top, im.width, bot)))

def chart_parts(exam, sec, qs, n):
    """Chart material (intro text + chart) above the chart questions: the area above the first question on a page,
    when it is large, plus a preceding page that has no questions at all (not the chapter's first page)."""
    pages = sec['pages']
    byp = collections.defaultdict(list)
    for i, q in enumerate(qs):
        if q: byp[q['page']].append(q)
    P = qs[n - 1]['page']
    idx = pages.index(P)
    for back in range(0, 3):
        if idx - back < 0: break
        pg = pages[idx - back]
        if not byp[pg]: continue
        first = min(byp[pg], key=lambda q: q['ny'])
        if first['top'] > 0.2:
            parts = [(pg, 0.07, first['top'])]
            prev = pages[idx - back - 1] if idx - back - 1 > 0 else None  # never the chapter's first page
            if prev and not byp[prev]: parts.insert(0, (prev, 0.07, 0.965))
            return parts
        prev = pages[idx - back - 1] if idx - back - 1 > 0 else None
        if prev and not byp[prev]:
            return [(prev, 0.07, 0.965)]
    return None

def solution_parts(exam, ch, n):
    info = S[exam][str(ch)]
    qmap = {int(k): v for k, v in info['q'].items()}
    cur = qmap[n]
    nxt = [v for k, v in sorted(qmap.items()) if k > n and (v['page'], v['y']) > (cur['page'], cur['y'])]
    d = doc(exam, 'sol')
    endp, endy = (nxt[0]['page'], nxt[0]['y']) if nxt else (max(info['pages']), 812)
    parts = []
    for pg in range(cur['page'], endp + 1):
        y0 = cur['y'] - 4 if pg == cur['page'] else 62
        y1 = endy - 4 if pg == endp else 812
        if y1 - y0 > 8: parts.append((pg, y0, y1))
    return parts, None

SW = 1100
items, problems, charts = [], [], {}
for m in M:
    exam, ch, n = m['exam'], m['chapter'], m['question']
    sec, qs = section(exam, ch)
    key = sec['key']
    # 1) chapter key from the exam PDF must match the recorded correct answer
    if not key or n > len(key) or key[n - 1] != m['correct_answer']:
        problems.append((m, 'key mismatch')); continue
    # 2) question must be located (detected count == key count after overrides)
    if len(qs) != len(key) or not qs[n - 1]:
        problems.append((m, f'question not located ({len(qs)}/{len(key)})')); continue
    # 3) solution PDF must state the same correct answer
    sol = S.get(exam, {}).get(str(ch), {}).get('q', {}).get(str(n))
    if not sol or sol['ans'] != m['correct_answer']:
        problems.append((m, 'solution not found / answer differs')); continue
    pos = n - len([c for c in OVERRIDES.get((exam, ch), {}).get('cancelled', []) if c < n])
    ocr = OCR.get(f'{exam}|{ch}|{pos}', '')
    qid = f"{m['sim']}-{ch}-{n}"
    qpath = save(question_img(exam, sec, qs, n), f'assets/q/{qid}.webp')
    chart = None
    if m['group'] == 'גרפים':
        cp = chart_parts(exam, sec, qs, n)
        if cp:
            ck = f"{m['sim']}-{ch}-p{cp[0][0]}"
            if ck not in charts:
                imgs = []
                for pg, a, b in cp:
                    im = render(doc(exam, 'exam'), pg - 1, QW); H = im.height
                    imgs.append(trim(im.crop((0, int(a * H), im.width, int(b * H)))))
                charts[ck] = save(stack(imgs), f'assets/c/{ck}.webp')
            chart = charts[ck]
        else:
            problems.append((m, 'chart block not found (question still shown)'))
    sparts, _ = solution_parts(exam, ch, n)
    simgs = []
    sd = doc(exam, 'sol')
    for pg, y0, y1 in sparts:
        im = render(sd, pg, SW); z = SW / sd[pg].rect.width
        simgs.append(trim(im.crop((0, int(y0 * z), im.width, int(y1 * z)))))
    spaths = [save(im, f'assets/s/{qid}-{i + 1}.webp') for i, im in enumerate(simgs)]
    items.append({
        'id': qid, 'sim': m['sim'], 'exam': exam, 'chapter': ch, 'question': n, 'pilot': m['pilot'],
        'group': m['group'], 'subtopic': m['subtopic'], 'difficulty': m['difficulty'],
        'myAnswer': m['my_answer'], 'correct': m['correct_answer'], 'timeSec': m['time_sec'],
        'img': qpath, 'chart': chart, 'solution': spaths, 'solPage': sparts[0][0] + 1,
        'check': {'key': True, 'solution': True, 'ocrNumber': ocr == str(n) or (len(ocr) and str(n).endswith(ocr) and len(str(n)) > len(ocr))},
    })
    print('ok', qid, exam, ch, n, 'chart' if chart else '', 'ocr', repr(ocr))

order = {'קל': 0, 'בינוני': 1, 'קשה': 2}
items.sort(key=lambda x: (order[x['difficulty']], x['sim'], x['chapter'], x['question']))
with open(f'{OUT}/data.js', 'w') as f:
    f.write('// Generated by build.py — every item here passed: PDF answer key == recorded correct answer, question located on the page, solution PDF states the same answer.\n')
    f.write('window.MISTAKES = ' + json.dumps(items, ensure_ascii=False, indent=0) + ';\n')
    f.write('window.UNVERIFIED = ' + json.dumps([{**{k: p[0][k] for k in ('exam', 'chapter', 'question', 'difficulty')}, 'reason': p[1]} for p in problems], ensure_ascii=False) + ';\n')
print('items', len(items), 'problems', len(problems))
for p in problems: print('PROBLEM', p[0]['exam'], p[0]['chapter'], p[0]['question'], p[1])
