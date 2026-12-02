// תרגול טעויות בכמותי — כל השאלות שטעיתי בהן, קל ← בינוני ← קשה. הנתונים והתמונות נבנו מראש (build/build.py) ואומתו.
(() => {
  const ALL = window.MISTAKES || [];
  const UNVERIFIED = window.UNVERIFIED || [];
  const LEVELS = ['קל', 'בינוני', 'קשה'];
  const STORE = 'goover_v1';

  // ---------- storage (localStorage can throw: private mode, quota, disabled) ----------
  function load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
  function persist() { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* keep working in memory */ } }
  const saved = Object.assign({ marks: {}, filters: null, pos: null }, load());
  const marks = saved.marks;             // id -> 'got' | 'again'
  const answered = {};                   // id -> answer chosen in this session

  const subtopics = [...new Set(ALL.map(m => m.subtopic))].sort((a, b) => a.localeCompare(b, 'he'));
  const f = Object.assign({ levels: [...LEVELS], subtopic: '', pilot: 'all', againOnly: false }, saved.filters || {});

  let list = [];
  let idx = 0;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function applyFilters(keepId) {
    list = ALL.filter(m =>
      f.levels.includes(m.difficulty) &&
      (!f.subtopic || m.subtopic === f.subtopic) &&
      (f.pilot === 'all' || (f.pilot === 'no' ? !m.pilot : m.pilot)) &&
      (!f.againOnly || marks[m.id] === 'again'));
    const at = keepId ? list.findIndex(m => m.id === keepId) : -1;
    idx = at >= 0 ? at : 0;
    saved.filters = f; persist();
  }

  // ---------- filters ----------
  function renderFilters() {
    const el = $('#filters');
    const againCount = ALL.filter(m => marks[m.id] === 'again').length;
    el.innerHTML = `
      <div class="frow"><span class="flabel">רמה</span>
        ${LEVELS.map(l => `<label class="chip"><input type="checkbox" data-level="${l}" ${f.levels.includes(l) ? 'checked' : ''}> ${l} <small>(${ALL.filter(m => m.difficulty === l).length})</small></label>`).join('')}
      </div>
      <div class="frow"><span class="flabel">תת־תחום</span>
        <select id="fSub"><option value="">הכול</option>${subtopics.map(s => `<option ${f.subtopic === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
      </div>
      <div class="frow"><span class="flabel">פיילוט</span>
        <select id="fPilot">
          <option value="all" ${f.pilot === 'all' ? 'selected' : ''}>הכול</option>
          <option value="no" ${f.pilot === 'no' ? 'selected' : ''}>בלי פרקי פיילוט</option>
          <option value="only" ${f.pilot === 'only' ? 'selected' : ''}>רק פרקי פיילוט</option>
        </select>
      </div>
      <div class="frow">
        <label class="chip strong"><input type="checkbox" id="fAgain" ${f.againOnly ? 'checked' : ''}> רק מה שסימנתי "לחזור" <small>(${againCount})</small></label>
        <button id="resetMarks" class="ghost small">איפוס סימונים</button>
      </div>`;
    const cur = () => list[idx] && list[idx].id;
    el.querySelectorAll('[data-level]').forEach(cb => cb.onchange = () => {
      f.levels = LEVELS.filter(l => el.querySelector(`[data-level="${l}"]`).checked); applyFilters(cur()); render();
    });
    $('#fSub').onchange = (e) => { f.subtopic = e.target.value; applyFilters(cur()); render(); };
    $('#fPilot').onchange = (e) => { f.pilot = e.target.value; applyFilters(cur()); render(); };
    $('#fAgain').onchange = (e) => { f.againOnly = e.target.checked; applyFilters(cur()); render(); };
    $('#resetMarks').onclick = () => {
      if (!confirm('למחוק את כל הסימונים "הבנתי" / "לחזור"?')) return;
      Object.keys(marks).forEach(k => delete marks[k]); persist(); applyFilters(cur()); render();
    };
  }

  function renderProgress() {
    const got = ALL.filter(m => marks[m.id] === 'got').length;
    const again = ALL.filter(m => marks[m.id] === 'again').length;
    $('#progress').innerHTML = `<span class="pg-got">${got} הבנתי</span> · <span class="pg-again">${again} לחזור</span> · ${ALL.length - got - again} עוד לא סומנו`;
  }

  // ---------- question card ----------
  function render() {
    renderProgress();
    renderFilters();
    closePanel();
    const main = $('#main');
    if (!list.length) {
      main.innerHTML = `<div class="empty">אין שאלות שמתאימות למסננים.${f.againOnly ? '<br>עוד לא סימנת אף שאלה "לחזור".' : ''}</div>${unverifiedBox()}`;
      return;
    }
    const m = list[idx];
    saved.pos = m.id; persist();
    const prev = list[idx - 1];
    const sameChart = m.chart && prev && prev.chart === m.chart;
    const a = answered[m.id];
    const mark = marks[m.id];
    main.innerHTML = `
      <div class="card">
        <div class="meta">
          <span class="pos">${idx + 1} / ${list.length}</span>
          <span class="lvl lvl-${LEVELS.indexOf(m.difficulty)}">${m.difficulty}</span>
          <span>${esc(m.group)} · ${esc(m.subtopic)}</span>
          <span class="src">${esc(m.exam)} · פרק ${m.chapter} · שאלה ${m.question}${m.pilot ? ' · <b class="pilot">פיילוט</b>' : ''}</span>
          ${mark ? `<span class="markbadge ${mark}">${mark === 'got' ? 'הבנתי' : 'לחזור'}</span>` : ''}
        </div>
        ${m.chart ? `<details class="chart" ${sameChart ? '' : 'open'}>
            <summary>תרשים / טבלה לשאלה הזו${sameChart ? ' (אותו תרשים כמו בשאלה הקודמת)' : ''}</summary>
            <img src="${m.chart}" alt="התרשים והטקסט שמסביר אותו">
          </details>` : ''}
        <img class="qimg" src="${m.img}" alt="שאלה ${m.question}">
        <div class="answers">
          ${[1, 2, 3, 4].map(n => `<button class="ans ${a ? (n === m.correct ? 'right' : n === a ? 'wrong' : '') : ''}" data-a="${n}" ${a ? 'disabled' : ''}>(${n})</button>`).join('')}
        </div>
        <div class="feedback">${a ? feedback(m, a) : '<span class="hint">בחר תשובה (אפשר גם במקלדת 1–4)</span>'}</div>
        <div class="actions">
          <button id="solBtn">פתרון</button>
          <button id="gotBtn" class="${mark === 'got' ? 'on got' : ''}">הבנתי ✓</button>
          <button id="againBtn" class="${mark === 'again' ? 'on again' : ''}">לחזור ↺</button>
          ${a ? '<button id="retryBtn" class="ghost">לנסות שוב</button>' : ''}
        </div>
        <div class="nav">
          <button id="nextBtn" ${idx >= list.length - 1 ? 'disabled' : ''}>הבאה ←</button>
          <button id="prevBtn" class="ghost" ${idx <= 0 ? 'disabled' : ''}>→ הקודמת</button>
        </div>
      </div>
      ${idx === list.length - 1 ? unverifiedBox() : ''}`;
    main.querySelectorAll('.ans').forEach(b => b.onclick = () => choose(+b.dataset.a));
    $('#solBtn').onclick = () => openSolution(m);
    $('#gotBtn').onclick = () => setMark(m, 'got');
    $('#againBtn').onclick = () => setMark(m, 'again');
    const r = $('#retryBtn'); if (r) r.onclick = () => { delete answered[m.id]; render(); };
    $('#nextBtn').onclick = () => go(1);
    $('#prevBtn').onclick = () => go(-1);
    window.scrollTo({ top: 0 });
  }

  function feedback(m, a) {
    const orig = m.myAnswer == null ? 'במבחן לא ענית על השאלה' : `במבחן ענית (${m.myAnswer})`;
    const ok = a === m.correct;
    return `<div class="${ok ? 'fb-ok' : 'fb-bad'}">${ok ? '✓ נכון' : `✗ לא נכון · התשובה הנכונה: (${m.correct})`}</div>
      <div class="orig">${orig}${m.timeSec != null ? ` · זמן במבחן: ${Math.floor(m.timeSec / 60)}:${String(Math.round(m.timeSec % 60)).padStart(2, '0')}` : ''}</div>`;
  }

  function choose(a) {
    const m = list[idx];
    if (!m || answered[m.id]) return;
    answered[m.id] = a; render();
  }
  function setMark(m, v) {
    if (marks[m.id] === v) delete marks[m.id]; else marks[m.id] = v;
    persist();
    if (f.againOnly && marks[m.id] !== 'again') { applyFilters(list[idx + 1] && list[idx + 1].id); }
    render();
  }
  function go(d) { const n = idx + d; if (n >= 0 && n < list.length) { idx = n; render(); } }

  // ---------- solution panel ----------
  function openSolution(m) {
    $('#panelTitle').textContent = `פתרון · ${m.exam} · פרק ${m.chapter} · שאלה ${m.question}`;
    $('#panelBody').innerHTML = `<div class="solsrc">מתוך קובץ הפתרונות של ${esc(m.exam)}, עמוד ${m.solPage} בקובץ</div>` +
      m.solution.map(s => `<img src="${s}" alt="פתרון">`).join('');
    $('#panel').classList.remove('hidden');
    document.body.classList.add('panel-open');
    $('#panelBody').scrollTop = 0;
  }
  function closePanel() { $('#panel').classList.add('hidden'); document.body.classList.remove('panel-open'); }
  $('#panelClose').onclick = closePanel;

  function unverifiedBox() {
    if (!UNVERIFIED.length) return `<div class="verified">כל ${ALL.length} הטעויות אומתו: המפתח בקובץ המבחן, התשובה שבקובץ הפתרונות והתשובה שרשמת בגיליון זהים בכל שאלה.</div>`;
    return `<div class="unverified"><b>שאלות שלא אומתו ולכן לא מוצגות (${UNVERIFIED.length}):</b><ul>${UNVERIFIED.map(u => `<li>${esc(u.exam)} · פרק ${u.chapter} · שאלה ${u.question} (${esc(u.difficulty)}): ${esc(u.reason)}</li>`).join('')}</ul></div>`;
  }

  $('#filtersBtn').onclick = () => $('#filters').classList.toggle('hidden');
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('select, input')) return;
    if (/^[1-4]$/.test(e.key)) choose(+e.key);
    else if (e.key === 'ArrowLeft') go(1);
    else if (e.key === 'ArrowRight') go(-1);
    else if (e.key === 'Escape') closePanel();
  });

  applyFilters(saved.pos);
  render();
})();
