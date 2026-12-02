// Loads the original functions from psicometri/app.js (unchanged) and runs them in Node.
import fs from 'fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const APP = '/home/claude/12344321zxxz-code/psicometri/app.js';
const src = fs.readFileSync(APP, 'utf8');
function grab(name) {
  const start = src.indexOf((src.includes(`async function ${name}(`) ? 'async ' : '') + `function ${name}(`);
  if (start < 0) throw new Error('missing ' + name);
  // find end: next line starting with "}" at column 0
  const end = src.indexOf('\n}\n', start);
  return src.slice(start, end + 2);
}
const code = ['pageText', 'classify', 'parseKey', 'detectQuestions'].map(grab).join('\n');
export const { pageText, classify, parseKey, detectQuestions } = new Function(code + '\nreturn { pageText, classify, parseKey, detectQuestions };')();

export async function openPdf(path) {
  const data = new Uint8Array(fs.readFileSync(path));
  return pdfjs.getDocument({ data, verbosity: 0 }).promise;
}
export async function renderPageCanvas(doc, pageNum, width) {
  const page = await doc.getPage(pageNum);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / v1.width });
  const c = createCanvas(Math.round(vp.width), Math.round(vp.height));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}

// Same steps as analyzeExam() in app.js (text classification, sections, key, question detection).
// Page images are pre-rendered by render.py (pymupdf) at width 827, because pdf.js text rendering fails under @napi-rs/canvas.
async function pageImage(dir, pn) {
  const im = await loadImage(fs.readFileSync(`${dir}/${pn}.png`));
  const c = createCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0);
  return c;
}
export async function analyze(doc, imgDir) {
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const t = await pageText(await doc.getPage(p));
    pages.push({ n: p, t, c: classify(t) });
  }
  const secMap = new Map();
  for (const p of pages) {
    if (p.c.kind !== 'section' || p.c.blank) continue;
    if (!secMap.has(p.c.num)) secMap.set(p.c.num, { num: p.c.num, domain: p.c.domain, pages: [] });
    secMap.get(p.c.num).pages.push(p.n);
  }
  const sections = [...secMap.values()].sort((a, b) => a.num - b.num);
  const keyBlocks = parseKey(pages.filter(p => p.c.kind === 'key').map(p => p.t));
  for (const s of sections) {
    s.questions = [];
    for (const pn of s.pages) {
      const c = await pageImage(imgDir, pn);
      const W = c.width, H = c.height;
      const img = c.getContext('2d').getImageData(0, 0, W, H);
      const { nums, seps } = detectQuestions(img, W, H);
      nums.forEach((ny, i) => {
        const next = i + 1 < nums.length ? nums[i + 1] : Math.floor(0.965 * H);
        const above = seps.filter(sp => sp.e < ny && (i === 0 || sp.s > nums[i - 1]));
        const top = above.length ? above[above.length - 1].e : ny - 0.012 * H;
        const below = seps.filter(sp => sp.s > ny && sp.s < next);
        const bottom = below.length ? below[0].s : next - 0.006 * H;
        s.questions.push({ page: pn, ny: ny / H, top: Math.max(0, top / H), bottom: Math.min(1, bottom / H), seps: seps.map(x => [x.s / H, x.e / H]) });
      });
    }
    const kb = keyBlocks.find(k => k.num === s.num);
    s.key = kb ? kb.key : null;
    s.pilot = kb ? kb.pilot : false;
    s.keyDomain = kb ? kb.domain : null;
    s.count = s.key ? s.key.length : s.questions.length;
    s.inlineOk = s.questions.length === s.count && s.count > 0;
  }
  return { pages, sections, keyBlocks };
}
