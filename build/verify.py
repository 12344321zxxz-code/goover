import json, collections
A = json.load(open('/home/claude/work/analysis.json'))
M = json.load(open('/home/claude/work/mistakes.json'))['mistakes']
by = collections.defaultdict(list)
for m in M: by[(m['exam'], m['chapter'])].append(m)
def match(sec, ms):
    return sec and sec['key'] and all(m['question'] <= len(sec['key']) and sec['key'][m['question']-1] == m['correct_answer'] for m in ms)
res = []
for (exam, ch), ms in sorted(by.items(), key=lambda x: (x[0][0], x[0][1])):
    secs = A.get(exam)
    if secs is None: res.append((exam, ch, len(ms), 'NO PDF', None)); continue
    direct = next((s for s in secs if s['num'] == ch), None)
    if direct and direct['domain'] == 'quant' and bool(direct['pilot']) == ms[0]['pilot'] and match(direct, ms):
        res.append((exam, ch, len(ms), 'direct', ch)); continue
    quant = [s for s in secs if s['domain'] == 'quant']
    if ms[0]['pilot']:
        cand = [s for s in quant if s['pilot']]
    else:
        nonp = [s for s in quant if not s['pilot']]
        o = ms[0]['quant_chapter_order']
        cand = [nonp[o-1]] if o and len(nonp) >= o else []
    if len(cand) == 1 and match(cand[0], ms) and len(ms) >= 2:
        res.append((exam, ch, len(ms), 'by-order', cand[0]['num']))
    else:
        why = 'direct mismatch' + (f"; by-order cand {[c['num'] for c in cand]} " + ('match but only 1 mistake' if len(cand)==1 and match(cand[0], ms) else 'mismatch'))
        res.append((exam, ch, len(ms), 'FAIL: ' + why, None))
for r in res: print(*r)
print('verified mistakes:', sum(r[2] for r in res if r[4]), '/', len(M))
