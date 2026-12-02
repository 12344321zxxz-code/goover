import fs from 'fs';
import { openPdf, analyze } from './lib.mjs';
const out = {};
for (const f of fs.readdirSync('/home/claude/work/named').filter(f => f.endsWith('_exam.pdf')).sort()) {
  const name = f.slice(0, -9);
  const doc = await openPdf(`/home/claude/work/named/${f}`);
  const r = await analyze(doc, `/home/claude/work/r827/${name}_exam`);
  out[name.replace('_', ' ')] = r.sections.map(({ num, domain, pilot, pages, questions, key, count, inlineOk, keyDomain }) => ({ num, domain, keyDomain, pilot, pages, questions, key, count, inlineOk }));
  for (const s of r.sections) console.log(name, s.num, s.domain, s.pilot ? 'PILOT' : '', 'q', s.questions.length + '/' + s.count, s.inlineOk ? 'OK' : 'PARTIAL');
}
fs.writeFileSync('/home/claude/work/analysis.json', JSON.stringify(out));
