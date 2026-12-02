# Index solution PDFs: for each chapter/question, where its solution starts (page, y) and the answer it states.
import pymupdf as fitz, re, json, os
NUM = re.compile(r'^\s*(\d{1,2})\s*\.\s*$')
def lines(p):
    for b in p.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            yield l['bbox'], ''.join(s['text'] for s in l['spans'])
def index(path):
    d = fitz.open(path); out = {}
    for pi, p in enumerate(d):
        hdr = ' '.join(t for bb, t in lines(p) if bb[1] < 60)
        m = re.search(r'פרק\s*(\d)', hdr)
        if not m: continue
        ch = int(m.group(1)); domain = 'quant' if 'כמותית' in hdr else 'verbal' if 'מילולית' in hdr else 'other'
        rows = []
        for bb, t in lines(p):
            if bb[1] < 60 or bb[1] > 812: continue
            r = next((r for r in rows if abs(r['y'] - bb[1]) < 5), None)
            if not r: r = {'y': bb[1], 'it': []}; rows.append(r)
            r['it'].append((bb, t))
        for r in rows:
            right = ''.join(t for bb, t in sorted(r['it'], key=lambda x: -x[0][0]) if bb[0] > 470).replace(' ', '')
            mm = re.match(r'^(\d{1,2})\.?$', right) or re.match(r'^\.?(\d{1,2})$', right)
            if not mm: continue
            txt = ' '.join(t for bb, t in r['it'])
            a = re.search(r'תשובה\s*\(?\s*(\d)', txt)
            if not a: continue
            y = min(bb[1] for bb, t in r['it'])
            out.setdefault(ch, {'domain': domain, 'q': {}})['q'][int(mm.group(1))] = {'page': pi, 'y': y, 'ans': int(a.group(1))}
        out.setdefault(ch, {'domain': domain, 'q': {}}).setdefault('pages', []).append(pi)
    return out
if __name__ == '__main__':
    res = {}
    for f in sorted(os.listdir('/home/claude/work/named')):
        if f.endswith('_sol.pdf'):
            ix = index('/home/claude/work/named/' + f); res[f[:-8].replace('_', ' ')] = ix
            print(f, {ch: (v['domain'], len(v['q']), min(v['q']) if v['q'] else None, max(v['q']) if v['q'] else None) for ch, v in ix.items()})
    json.dump(res, open('/home/claude/work/solidx.json', 'w'), ensure_ascii=False)
