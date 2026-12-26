/* 中国近现代史纲要 · 2026秋题库 —— 应用逻辑 */
(function () {
  'use strict';

  const RAW = window.QUIZ_DATA;
  const TOPICS = RAW.topics;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const TYPE_LABEL = { single: '单选题', multi: '多选题', subjective: '主观题' };
  const TYPE_SHORT = { single: '单选', multi: '多选', subjective: '主观' };
  const BADGE_CLS = { single: 'single', multi: 'multi', subjective: 'subj' };

  /* ---------- 题库索引 ---------- */
  const QMAP = new Map();
  const TOPIC_MAP = new Map();
  TOPICS.forEach(t => {
    TOPIC_MAP.set(t.id, t);
    ['single', 'multi', 'subjective'].forEach(type => {
      t[type].forEach(item => {
        const q = { id: item.id, q: item.q, topicId: t.id, topicName: t.name, type };
        if (type === 'subjective') { q.a = item.a; if (item.note) q.note = item.note; }
        else { q.o = item.o; q.a = item.a.slice(); }
        QMAP.set(item.id, q);
      });
    });
  });
  const ALL_IDS = Array.from(QMAP.keys());
  const CHOICE_TOTAL = RAW.meta.total.single + RAW.meta.total.multi;

  /* ---------- 工具 ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function loadJSON(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function storeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 忽略存储异常 */ }
  }
  function shuffleArr(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }
  const SVG = {
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z"/></svg>',
    single: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.4 12.2 2.4 2.4 4.8-5"/></svg>',
    multi: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><path d="m13.8 17 2 2 4.2-4.4"/></svg>',
    subj: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6.5 3 3"/></svg>',
    mixed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
    wrongbook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16l-4-3H6a2 2 0 0 1-2-2V5Z"/><path d="M9 8.5h6M9 12h6"/><path d="m10.2 15.4 3.6-3.6"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
  };

  /* ---------- 状态 ---------- */
  const STATE_KEY = 'gdsh_state_v1';
  const SESSION_KEY = 'gdsh_session_v1';
  function defaultState() { return { wrong: {}, fav: {}, rec: {}, pref: { shuffle: true } }; }
  let state = loadJSON(STATE_KEY, null) || defaultState();
  state.wrong = state.wrong && typeof state.wrong === 'object' ? state.wrong : {};
  state.fav = state.fav && typeof state.fav === 'object' ? state.fav : {};
  state.rec = state.rec && typeof state.rec === 'object' ? state.rec : {};
  state.pref = Object.assign({ shuffle: true }, state.pref || {});
  Object.keys(state.wrong).forEach(id => { if (!QMAP.has(id)) delete state.wrong[id]; });
  Object.keys(state.fav).forEach(id => { if (!QMAP.has(id)) delete state.fav[id]; });
  Object.keys(state.rec).forEach(id => { if (!QMAP.has(id)) delete state.rec[id]; });

  let session = loadJSON(SESSION_KEY, null);
  if (session && (!Array.isArray(session.order) || !session.order.length || !session.order.every(id => QMAP.has(id)))) session = null;
  if (session) {
    session.answers = session.answers || {};
    session.revealed = session.revealed || {};
    session.mastered = session.mastered || {};
    if (typeof session.idx !== 'number' || session.idx < 0 || session.idx >= session.order.length) session.idx = 0;
  }
  function saveState() { storeJSON(STATE_KEY, state); }
  function saveSession() { if (session) storeJSON(SESSION_KEY, session); else { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} } }

  let renderedQid = null;
  let modalCb = null;

  /* ---------- 统计辅助 ---------- */
  function idsFor(scope, type) {
    const topics = scope === 'all' ? TOPICS : [TOPIC_MAP.get(scope)].filter(Boolean);
    const ids = [];
    if (type === 'mixed') {
      for (const t of topics) for (const ty of ['single', 'multi', 'subjective']) for (const it of t[ty]) ids.push(it.id);
    } else {
      for (const t of topics) for (const it of t[type]) ids.push(it.id);
    }
    return ids;
  }
  function countsFor(scope) {
    const c = { single: 0, multi: 0, subjective: 0, all: 0 };
    if (scope === 'all') {
      c.single = RAW.meta.total.single; c.multi = RAW.meta.total.multi; c.subjective = RAW.meta.total.subjective;
    } else {
      const t = TOPIC_MAP.get(scope);
      if (!t) return c;
      c.single = t.single.length; c.multi = t.multi.length; c.subjective = t.subjective.length;
    }
    c.all = c.single + c.multi + c.subjective;
    return c;
  }
  function topicStats(t) {
    let attempted = 0, correct = 0, answered = 0, subjDone = 0;
    const total = t.single.length + t.multi.length;
    t.single.concat(t.multi).forEach(q => {
      const r = state.rec[q.id];
      if (r && (r.c + r.w) > 0) { attempted++; correct += r.c; answered += r.c + r.w; }
    });
    t.subjective.forEach(q => { const r = state.rec[q.id]; if (r && r.z > 0) subjDone++; });
    return { attempted, total, answered, correct, subjDone, subjTotal: t.subjective.length, acc: answered ? Math.round(correct / answered * 100) : 0 };
  }
  function overallStats() {
    let attempted = 0, correct = 0, answered = 0, subjReviewed = 0;
    TOPICS.forEach(t => {
      const s = topicStats(t);
      attempted += s.attempted; correct += s.correct; answered += s.answered; subjReviewed += s.subjDone;
    });
    return {
      attempted, correct, answered, subjReviewed,
      choiceTotal: CHOICE_TOTAL, subjTotal: RAW.meta.total.subjective,
      acc: answered ? Math.round(correct / answered * 100) : 0
    };
  }

  /* ---------- 路由 ---------- */
  function currentRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/');
    return { page: parts[0] || 'home', arg: parts[1] || '' };
  }
  function go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  }
  function closeOverlay() {
    const sr = $('#sheet-root'); if (sr) sr.innerHTML = '';
    closeModal();
  }
  function closeModal() {
    const mr = $('#modal-root'); if (mr) mr.innerHTML = '';
    modalCb = null;
  }
  function openConfirm(opts) {
    modalCb = opts.onConfirm || null;
    $('#modal-root').innerHTML =
      '<div class="overlay">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
          '<h3>' + esc(opts.title) + '</h3>' +
          '<p>' + (opts.text || '') + '</p>' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn ghost sm" data-modal="cancel">' + esc(opts.cancelLabel || '取消') + '</button>' +
            '<button type="button" class="btn primary sm" data-modal="ok">' + esc(opts.confirmLabel || '确定') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 会话 ---------- */
  function sessionTitle(scope, type) {
    const typeText = { single: '单项选择', multi: '多项选择', subjective: '主观题', mixed: '综合练习' }[type] || '练习';
    if (scope === 'all') return '全部题库 · ' + typeText;
    const t = TOPIC_MAP.get(scope);
    return (t ? t.name : '') + ' · ' + typeText;
  }
  function createSession(opts) {
    const mode = opts.mode || 'practice';
    const scope = opts.scope || 'all';
    const type = opts.type || 'mixed';
    let order = opts.ids ? opts.ids.slice() : idsFor(scope, type);
    if (!order.length) { showToast('暂无可练习的题目'); return; }
    const doShuffle = opts.shuffle === undefined || opts.shuffle === null ? !!state.pref.shuffle : !!opts.shuffle;
    if (doShuffle) shuffleArr(order);
    session = {
      v: 1, mode, scope, type,
      config: opts.config !== undefined ? opts.config : { scope, type },
      title: opts.title || sessionTitle(scope, type),
      order, idx: 0, answers: {}, revealed: {}, mastered: {},
      finished: false, startedAt: Date.now(), finishedAt: null
    };
    renderedQid = null;
    saveSession();
    go('#/practice');
  }
  function startWrongAll() {
    const ids = ALL_IDS.filter(id => state.wrong[id]);
    if (!ids.length) { showToast('错题本还是空的'); return; }
    createSession({ ids, mode: 'wrong', title: '错题重练', shuffle: !!state.pref.shuffle });
  }
  function startFavAll() {
    const ids = ALL_IDS.filter(id => state.fav[id]);
    if (!ids.length) { showToast('还没有收藏题目'); return; }
    createSession({ ids, mode: 'fav', title: '收藏练习', shuffle: !!state.pref.shuffle });
  }
  function startSingle(id, mode) {
    if (!QMAP.has(id)) return;
    createSession({ ids: [id], mode, title: mode === 'wrong' ? '错题重练' : '收藏练习', shuffle: false });
  }
  function currentQ() {
    if (!session || !session.order) return null;
    return QMAP.get(session.order[session.idx]) || null;
  }
  function finishSession() {
    if (!session) return;
    session.finished = true;
    session.finishedAt = Date.now();
    renderedQid = null;
    saveSession();
    go('#/result');
  }
  function sameAnswer(sel, ans) {
    if (sel.length !== ans.length) return false;
    const a = sel.slice().sort((x, y) => x - y);
    const b = ans.slice().sort((x, y) => x - y);
    return a.every((v, i) => v === b[i]);
  }
  function finalizeChoice(q, a) {
    a.ok = sameAnswer(a.sel, q.a);
    const rec = state.rec[q.id] || (state.rec[q.id] = { c: 0, w: 0 });
    if (a.ok) rec.c++; else rec.w++;
    rec.last = a.ok ? 'c' : 'w';
    let removed = false;
    if (!a.ok) {
      const w = state.wrong[q.id] || { w: 0 };
      w.w = (w.w || 0) + 1; w.ts = Date.now();
      state.wrong[q.id] = w;
    } else if (session.mode === 'wrong' && state.wrong[q.id]) {
      delete state.wrong[q.id];
      removed = true;
    }
    saveState(); saveSession();
    if (removed) showToast('回答正确，已从错题本移除');
    else if (!a.ok) showToast('已收录到错题本');
  }
  function handleOption(i) {
    const q = currentQ();
    if (!q || q.type === 'subjective' || i < 0 || i > 3) return;
    let a = session.answers[q.id];
    if (a && a.sub) return;
    if (q.type === 'single') {
      a = { sel: [i], sub: true };
      session.answers[q.id] = a;
      finalizeChoice(q, a);
      refreshPracticeKeepScroll();
    } else {
      if (!a || !Array.isArray(a.sel)) a = session.answers[q.id] = { sel: [], sub: false };
      const k = a.sel.indexOf(i);
      if (k >= 0) a.sel.splice(k, 1); else a.sel.push(i);
      saveSession();
      refreshPracticeKeepScroll();
    }
  }
  function submitMulti() {
    const q = currentQ();
    if (!q || q.type !== 'multi') return;
    const a = session.answers[q.id];
    if (!a || a.sub || !a.sel || !a.sel.length) return;
    a.sel.sort((x, y) => x - y);
    a.sub = true;
    finalizeChoice(q, a);
    refreshPracticeKeepScroll();
  }
  function nextQuestion() {
    const q = currentQ();
    if (!q) return;
    if (q.type === 'multi') {
      const a = session.answers[q.id];
      if (a && a.sel && a.sel.length && !a.sub) { showToast('请先提交答案'); return; }
    }
    if (session.idx >= session.order.length - 1) { finishSession(); return; }
    session.idx++;
    renderedQid = null;
    saveSession();
    renderPracticeFresh();
  }
  function prevQuestion() {
    if (!session || session.idx <= 0) return;
    session.idx--;
    renderedQid = null;
    saveSession();
    renderPracticeFresh();
  }
  function gotoIndex(i) {
    if (!session || i < 0 || i >= session.order.length) return;
    session.idx = i;
    renderedQid = null;
    saveSession();
    closeOverlay();
    renderPracticeFresh();
  }
  function revealSubjective() {
    const q = currentQ();
    if (!q || q.type !== 'subjective') return;
    const first = !session.revealed[q.id];
    session.revealed[q.id] = true;
    const rec = state.rec[q.id] || (state.rec[q.id] = { c: 0, w: 0 });
    rec.z = (rec.z || 0) + 1;
    rec.last = 'z';
    saveState(); saveSession();
    refreshPracticeKeepScroll();
    if (first) {
      const box = $('.answer-box');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
  function markMastered() {
    const q = currentQ();
    if (!q || q.type !== 'subjective') return;
    session.revealed[q.id] = true;
    session.mastered[q.id] = true;
    const had = !!state.wrong[q.id];
    if (had) delete state.wrong[q.id];
    saveState(); saveSession();
    refreshPracticeKeepScroll();
    showToast(had ? '已掌握，已移出错题本' : '已标记为已掌握');
  }
  function markSubjWrong() {
    const q = currentQ();
    if (!q || q.type !== 'subjective') return;
    session.revealed[q.id] = true;
    delete session.mastered[q.id];
    const w = state.wrong[q.id] || { w: 0 };
    w.w = (w.w || 0) + 1; w.ts = Date.now();
    state.wrong[q.id] = w;
    saveState(); saveSession();
    refreshPracticeKeepScroll();
    showToast('已加入错题本');
  }
  function toggleFavCurrent() {
    const q = currentQ();
    if (!q) return;
    toggleFav(q.id, true);
  }
  function toggleFav(qid, inPractice) {
    if (state.fav[qid]) { delete state.fav[qid]; showToast('已取消收藏'); }
    else { state.fav[qid] = Date.now(); showToast('已收藏'); }
    saveState();
    const page = currentRoute().page;
    if (inPractice && page === 'practice' && session && !session.finished) refreshPracticeKeepScroll();
    else render();
  }
  function retrySession() {
    if (!session) return;
    if (session.mode === 'practice' && session.config) {
      createSession({ scope: session.config.scope, type: session.config.type });
    } else if (session.mode === 'wrong') startWrongAll();
    else startFavAll();
  }
  function retrySessionWrong() {
    if (!session) return;
    const ids = [];
    session.order.forEach(id => {
      const q = QMAP.get(id);
      if (!q || q.type === 'subjective') return;
      const a = session.answers[id];
      if (a && a.sub && !a.ok) ids.push(id);
    });
    if (!ids.length) { showToast('本次没有需要重练的错题'); return; }
    createSession({ ids, mode: 'wrong', title: '错题重练', shuffle: false });
  }

  /* ---------- 模板：首页 ---------- */
  function tplHome() {
    const T = RAW.meta.total;
    const o = overallStats();
    const wrongCount = Object.keys(state.wrong).length;
    const favCount = Object.keys(state.fav).length;
    const canResume = session && !session.finished;
    const resumeBtn = canResume
      ? '<button type="button" class="btn ghost lg" data-action="resume">继续上次练习 · ' + esc(session.title) + '</button>'
      : '<a class="btn ghost lg" href="#/all">按题型 / 专题练习</a>';

    const topicCards = TOPICS.map((t, idx) => {
      const s = topicStats(t);
      const num = String(idx + 1).padStart(2, '0');
      const pct = s.total ? Math.round(s.attempted / s.total * 100) : 0;
      return '<a class="topic-card" href="#/topic/' + t.id + '">' +
        '<div class="tc-top"><span class="tc-num">' + num + '</span><span class="tc-arrow" aria-hidden="true">→</span></div>' +
        '<div class="tc-name">' + esc(t.name) + '</div>' +
        '<div class="tc-sub">' + esc(t.sub) + '</div>' +
        '<div class="tc-meta"><span>单选 ' + t.single.length + '</span><span>多选 ' + t.multi.length + '</span><span>主观 ' + t.subjective.length + '</span></div>' +
        '<div class="tc-bottom">' +
          '<div class="prog"><i class="' + (pct >= 100 ? 'done' : '') + '" style="width:' + pct + '%"></i></div>' +
          '<div class="tc-progress">已练 <b>' + s.attempted + '</b> / ' + s.total +
            (s.answered ? ' · <span class="acc">正确率 ' + s.acc + '%</span>' : '') +
          '</div>' +
        '</div>' +
      '</a>';
    }).join('');

    return '<div class="home">' +
      '<section class="hero">' +
        '<div class="hero-kicker"><i></i>2026 秋 · 期末复习题库</div>' +
        '<h1>中国近现代史纲要</h1>' +
        '<p class="hero-sub">原题库完整收录：' + TOPICS.length + ' 个专题、' + T.single + ' 道单选题、' + T.multi + ' 道多选题、' + T.subjective + ' 道主观题。支持随机练习、即时判分、错题本与离线使用。</p>' +
        '<div class="hero-actions">' +
          '<button type="button" class="btn primary lg" data-action="start-quick">开始综合练习</button>' +
          resumeBtn +
        '</div>' +
        '<div class="hero-meta">' +
          '<span><b>' + TOPICS.length + '</b>个专题</span>' +
          '<span><b>' + (T.single + T.multi) + '</b>道选择题</span>' +
          '<span><b>' + T.subjective + '</b>道主观题</span>' +
          '<span><b>' + T.all + '</b>道题完整收录</span>' +
        '</div>' +
      '</section>' +

      '<div class="section-head"><h2>选择专题</h2><span class="muted">点击专题，按题型或综合练习</span></div>' +
      '<div class="topic-grid">' + topicCards + '</div>' +

      '<div class="section-head"><h2>学习工具</h2><span class="muted">记录自动保存在本设备</span></div>' +
      '<div class="quick-grid">' +
        '<a class="quick-card" href="#/wrong">' +
          '<span class="qc-icon red">' + SVG.wrongbook + '</span>' +
          '<span><span class="qc-title">错题本</span><span class="qc-sub" style="display:block">' + (wrongCount ? wrongCount + ' 道待复习 · 答对自动移出' : '暂无错题') + '</span></span>' +
        '</a>' +
        '<a class="quick-card" href="#/fav">' +
          '<span class="qc-icon gold">' + SVG.star + '</span>' +
          '<span><span class="qc-title">我的收藏</span><span class="qc-sub" style="display:block">' + (favCount ? favCount + ' 道已收藏' : '还没有收藏题目') + '</span></span>' +
        '</a>' +
        '<a class="quick-card" href="#/stats">' +
          '<span class="qc-icon blue">' + SVG.chart + '</span>' +
          '<span><span class="qc-title">学习统计</span><span class="qc-sub" style="display:block">' + (o.attempted ? '已练 ' + o.attempted + ' / ' + o.choiceTotal + ' · 正确率 ' + o.acc + '%' : '还没有答题记录') + '</span></span>' +
        '</a>' +
      '</div>' +
      '<p class="home-foot">题库资料：《中国近现代史纲要题库 2026 秋》（沈阳工程学院）。本页面为纯静态网页，可离线使用；答题记录、错题本与收藏保存在当前设备浏览器中。</p>' +
    '</div>';
  }

  /* ---------- 模板：开始页 ---------- */
  function tplStart(scope) {
    const isAll = scope === 'all';
    const topic = isAll ? null : TOPIC_MAP.get(scope);
    if (!isAll && !topic) return '';
    const c = countsFor(scope);
    const shuffle = !!state.pref.shuffle;
    const title = isAll ? '全部题库' : topic.name;
    const sub = isAll
      ? '8 个专题 · 共 ' + c.all + ' 题。可直接综合练习，也可以按单选、多选、主观题单独突破。'
      : topic.sub + ' · 单选 ' + c.single + ' 题、多选 ' + c.multi + ' 题、主观 ' + c.subjective + ' 题。';

    const modes = [
      { type: 'single', title: '单项选择题', desc: '四选一，点击选项立即判分', count: c.single, icon: SVG.single, tone: 'blue' },
      { type: 'multi', title: '多项选择题', desc: '不定项，选好后提交判分', count: c.multi, icon: SVG.multi, tone: 'gold' },
      { type: 'subjective', title: '主观题', desc: '先自己作答，再对照参考答案', count: c.subjective, icon: SVG.subj, tone: 'green' },
      { type: 'mixed', title: '综合练习', desc: '单选 + 多选 + 主观，完整过一遍', count: c.all, icon: SVG.mixed, tone: 'accent' }
    ].filter(m => m.count > 0).map(m =>
      '<button type="button" class="mode-card" data-action="start" data-scope="' + scope + '" data-type="' + m.type + '">' +
        '<span class="mc-top"><span class="mc-icon ' + m.tone + '">' + m.icon + '</span><span class="mc-title">' + m.title + '</span>' +
        '<span class="mc-count">' + m.count + '<small>题</small></span></span>' +
        '<span class="mc-desc">' + m.desc + '</span>' +
      '</button>'
    ).join('');

    return '<div class="start">' +
      '<a class="back-link" href="#/home">← 返回首页</a>' +
      '<div class="start-head">' +
        '<div class="start-kicker">' + (isAll ? 'ALL TOPICS' : 'TOPIC ' + String(TOPICS.indexOf(topic) + 1).padStart(2, '0')) + '</div>' +
        '<h1 class="start-title">' + esc(title) + '</h1>' +
        '<div class="start-sub">' + esc(sub) + '</div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="order-row">' +
          '<div class="order-label">出题顺序 <small>随机顺序只打乱题目先后，选项保持原样</small></div>' +
          '<div class="segmented" role="group" aria-label="出题顺序">' +
            '<button type="button" class="' + (!shuffle ? 'on' : '') + '" data-action="set-order" data-order="seq">顺序练习</button>' +
            '<button type="button" class="' + (shuffle ? 'on' : '') + '" data-action="set-order" data-order="shuffle">随机练习</button>' +
          '</div>' +
        '</div>' +
        '<div class="mode-list">' + modes + '</div>' +
        '<div class="panel-tip">练习进度与答题记录会自动保存在本设备；错题会自动收入错题本，收藏的题目可在「我的收藏」中集中练习。</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 模板：做题页 ---------- */
  function tplPractice() {
    const q = currentQ();
    if (!q) return '';
    const idx = session.idx, total = session.order.length;
    const pct = Math.round((idx + 1) / total * 100);
    const isFav = !!state.fav[q.id];
    const animate = renderedQid !== q.id;
    renderedQid = q.id;

    let body = '';
    if (q.type === 'subjective') {
      const revealed = !!session.revealed[q.id];
      const inWrong = !!state.wrong[q.id];
      const mastered = !!session.mastered[q.id];
      if (!revealed) {
        body = '<div class="subj-hint">建议先在心里组织答案，再查看参考答案对照要点。</div>' +
          '<button type="button" class="btn primary block" data-action="reveal-subj">查看参考答案</button>';
      } else {
        let actions = '';
        if (inWrong) {
          actions += '<button type="button" class="btn success" data-action="mastered">✓ 已掌握，移出错题本</button>';
        } else if (mastered) {
          actions += '<span class="mastered-chip">✓ 已标记为掌握</span>';
        } else {
          actions += '<button type="button" class="btn success" data-action="mastered">✓ 已掌握</button>' +
                     '<button type="button" class="btn ghost danger" data-action="mark-wrong">加入错题本</button>';
        }
        body = '<div class="answer-box">' +
            '<div class="answer-label">参考答案' + (q.note ? '<span class="answer-note">' + esc(q.note) + '</span>' : '') + '</div>' +
            '<div class="answer-text">' + esc(q.a) + '</div>' +
            '<div class="subj-actions">' + actions + '</div>' +
          '</div>';
      }
    } else {
      const a = session.answers[q.id];
      const submitted = !!(a && a.sub);
      const sel = a && Array.isArray(a.sel) ? a.sel : [];
      const opts = q.o.map((text, i) => {
        let cls = '';
        let mark = '';
        if (submitted) {
          const isAns = q.a.indexOf(i) >= 0;
          const isSel = sel.indexOf(i) >= 0;
          if (isAns && isSel) { cls = 'correct'; mark = '正确'; }
          else if (isAns && !isSel) { cls = 'correct missed'; mark = q.type === 'multi' ? '漏选' : '正确答案'; }
          else if (!isAns && isSel) { cls = 'wrong'; mark = '错选'; }
          cls += ' locked';
        } else if (sel.indexOf(i) >= 0) {
          cls = 'selected';
        }
        return '<button type="button" class="opt ' + cls + '" data-action="opt" data-i="' + i + '"' +
          (submitted ? ' aria-disabled="true"' : ' aria-pressed="' + (sel.indexOf(i) >= 0 ? 'true' : 'false') + '"') + '>' +
          '<span class="opt-key">' + LETTERS[i] + '</span>' +
          '<span class="opt-text">' + esc(text) + '</span>' +
          (mark ? '<span class="opt-mark">' + mark + '</span>' : '') +
        '</button>';
      }).join('');

      body = '<div class="options">' + opts + '</div>';

      if (q.type === 'multi' && !submitted) {
        const selCount = sel.length;
        body += '<div class="submit-row">' +
          '<button type="button" class="btn primary block" data-action="submit-multi"' + (selCount ? '' : ' disabled') + '>' +
            (selCount ? '提交答案（已选 ' + selCount + ' 项）' : '请选择答案后提交') +
          '</button>' +
        '</div>';
      }

      if (submitted) {
        const ansStr = q.a.map(i => LETTERS[i]).join('、');
        if (a.ok) {
          body += '<div class="q-feedback ok" role="status">' +
            '<span class="fb-icon">✓</span>' +
            '<div class="fb-body"><b>回答正确</b>' + (q.type === 'multi' ? '<div class="fb-subline">正确答案：' + ansStr + '</div>' : '') + '</div>' +
          '</div>';
        } else {
          const yours = sel.slice().sort((x, y) => x - y).map(i => LETTERS[i]).join('、') || '未作答';
          body += '<div class="q-feedback bad" role="status">' +
            '<span class="fb-icon">✕</span>' +
            '<div class="fb-body"><b>回答错误</b><div class="fb-subline">正确答案：' + ansStr +
              (q.type === 'multi' ? ' · 你的答案：' + yours : '') + '</div></div>' +
          '</div>';
        }
      }
    }

    return '<div class="practice">' +
      '<div class="p-head">' +
        '<div class="p-title-row">' +
          '<button type="button" class="btn subtle sm" data-action="exit">← 退出</button>' +
          '<div class="p-title">' + esc(session.title) + '</div>' +
          '<div class="p-count"><b>' + (idx + 1) + '</b> / ' + total + '</div>' +
        '</div>' +
        '<div class="p-progress"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      '<article class="q-card' + (animate ? '' : ' static') + '">' +
        '<div class="q-meta">' +
          '<span class="type-badge ' + BADGE_CLS[q.type] + '">' + TYPE_LABEL[q.type] + '</span>' +
          '<span class="q-topic">' + esc(q.topicName) + '</span>' +
          '<button type="button" class="fav-btn' + (isFav ? ' on' : '') + '" data-action="fav" aria-pressed="' + isFav + '">' +
            SVG.star + '<span>' + (isFav ? '已收藏' : '收藏') + '</span>' +
          '</button>' +
        '</div>' +
        '<h2 class="q-text">' + esc(q.q) + '</h2>' +
        body +
      '</article>' +
      '<div class="p-actions">' +
        '<button type="button" class="btn ghost" data-action="prev"' + (idx === 0 ? ' disabled' : '') + '>← 上一题</button>' +
        '<button type="button" class="btn ghost" data-action="open-sheet">答题卡</button>' +
        '<button type="button" class="btn primary" data-action="next">' + (idx === total - 1 ? '完成练习 ✓' : '下一题 →') + '</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 模板：结果页 ---------- */
  function tplResult() {
    if (!session) return '';
    const items = session.order.map(id => QMAP.get(id)).filter(Boolean);
    const choice = items.filter(q => q.type !== 'subjective');
    const subj = items.filter(q => q.type === 'subjective');
    let correct = 0, wrong = 0, unanswered = 0;
    const wrongQs = [];
    choice.forEach(q => {
      const a = session.answers[q.id];
      if (!a || !a.sub) unanswered++;
      else if (a.ok) correct++;
      else { wrong++; wrongQs.push(q); }
    });
    const answered = correct + wrong;
    const acc = answered ? Math.round(correct / answered * 100) : 0;
    const reviewed = subj.filter(q => session.revealed[q.id]).length;

    let ring;
    if (choice.length) {
      ring = '<div class="ring" style="--deg:' + (acc * 3.6) + 'deg"><div class="ring-inner">' +
        '<div class="ring-num">' + acc + '<small>%</small></div><div class="ring-lab">正确率</div>' +
      '</div></div>';
    } else {
      ring = '<div class="ring" style="--deg:' + (subj.length ? Math.round(reviewed / subj.length * 360) : 0) + 'deg"><div class="ring-inner">' +
        '<div class="ring-num">' + reviewed + '<small>/' + subj.length + '</small></div><div class="ring-lab">主观题已复习</div>' +
      '</div></div>';
    }

    let chips = '';
    if (choice.length) {
      chips += '<span class="r-chip ok">答对 <b>' + correct + '</b></span>' +
               '<span class="r-chip bad">答错 <b>' + wrong + '</b></span>' +
               '<span class="r-chip mute">未答 <b>' + unanswered + '</b></span>';
    }
    if (subj.length) chips += '<span class="r-chip info">主观已看 <b>' + reviewed + '</b>/' + subj.length + '</span>';

    const review = wrongQs.length ? '<div class="r-review">' +
      '<h2>本次错题回顾（' + wrongQs.length + ' 题）</h2>' +
      wrongQs.map(q => {
        const a = session.answers[q.id];
        const yours = (a && a.sel ? a.sel.slice().sort((x, y) => x - y).map(i => LETTERS[i]).join('、') : '') || '未作答';
        const ansTxt = q.a.map(i => LETTERS[i] + '. ' + q.o[i]).join('　');
        return '<div class="rv-item">' +
          '<div class="rv-meta"><span class="type-badge ' + BADGE_CLS[q.type] + '">' + TYPE_LABEL[q.type] + '</span><span>' + esc(q.topicName) + '</span></div>' +
          '<div class="rv-q">' + esc(q.q) + '</div>' +
          '<div class="rv-a"><b>正确答案：</b>' + esc(ansTxt) + '</div>' +
          '<div class="rv-yours">你的答案：' + yours + '</div>' +
        '</div>';
      }).join('') +
    '</div>' : '';

    const canRedo = wrongQs.length > 0;
    return '<div class="result">' +
      '<div class="result-card">' +
        '<div class="r-kicker">练习完成</div>' +
        '<h1>本次练习小结</h1>' +
        '<div class="r-title-sub">' + esc(session.title) + ' · 共 ' + items.length + ' 题</div>' +
        ring +
        '<div class="r-chips">' + chips + '</div>' +
        '<div class="r-actions">' +
          (canRedo ? '<button type="button" class="btn primary lg" data-action="retry-wrong">重练本次错题（' + wrongQs.length + '）</button>' : '') +
          '<button type="button" class="btn ' + (canRedo ? 'ghost' : 'primary') + ' lg" data-action="retry-session">再练一次</button>' +
          '<a class="btn ghost lg" href="#/home">返回首页</a>' +
        '</div>' +
        review +
      '</div>' +
    '</div>';
  }

  /* ---------- 模板：错题本 / 收藏 ---------- */
  function tplList(kind) {
    const isWrong = kind === 'wrong';
    let ids = ALL_IDS.filter(id => (isWrong ? state.wrong[id] : state.fav[id]));
    if (!isWrong) ids = ids.slice().sort((a, b) => (state.fav[b] || 0) - (state.fav[a] || 0));
    const title = isWrong ? '错题本' : '我的收藏';
    const sub = isWrong
      ? (ids.length ? '共 ' + ids.length + ' 道题 · 答错的题会自动收录，答对后自动移出' : '做错的题会自动收录到这里')
      : (ids.length ? '共 ' + ids.length + ' 道题 · 集中练习收藏的重点题目' : '做题时点击「收藏」，重点题目就会出现在这里');

    let headActions = '';
    if (ids.length) {
      headActions = '<div class="list-actions">' +
        '<button type="button" class="btn primary" data-action="' + (isWrong ? 'wrong-all' : 'fav-all') + '">' + (isWrong ? '开始重练' : '开始练习') + '</button>' +
        (isWrong ? '<button type="button" class="btn ghost danger" data-action="clear-wrong">清空</button>' : '') +
      '</div>';
    }

    let body;
    if (!ids.length) {
      body = '<div class="empty">' +
        '<div class="empty-seal">' + (isWrong ? '错' : '藏') + '</div>' +
        '<h3>' + (isWrong ? '错题本还是空的' : '还没有收藏题目') + '</h3>' +
        '<p>' + (isWrong ? '去刷题吧！答错的题目会自动收录到这里，在「错题重练」中答对后会自动移出。' : '刷题时点击题目右上角的「收藏」，就能把重点题目保存到这里。') + '</p>' +
        '<button type="button" class="btn primary" data-action="start-quick">开始综合练习</button>' +
      '</div>';
    } else {
      body = '<div class="wlist">' + ids.map(id => {
        const q = QMAP.get(id);
        if (!q) return '';
        const meta = '<span class="type-badge ' + BADGE_CLS[q.type] + '">' + TYPE_LABEL[q.type] + '</span>' +
          '<span>' + esc(q.topicName) + '</span>' +
          (isWrong ? '<span>· 累计答错 ' + ((state.wrong[id] && state.wrong[id].w) || 1) + ' 次</span>' : '');
        const ansLine = q.type === 'subjective'
          ? '<div class="witem-ans" style="color:var(--blue)">主观题 · 参考答案见题目</div>'
          : '<div class="witem-ans">正确答案：' + q.a.map(i => LETTERS[i]).join('、') + '</div>';
        return '<div class="witem">' +
          '<div class="witem-main">' +
            '<div class="witem-meta">' + meta + '</div>' +
            '<div class="witem-q">' + esc(q.q) + '</div>' +
            ansLine +
          '</div>' +
          '<div class="witem-actions">' +
            '<button type="button" class="btn primary sm" data-action="redo" data-id="' + id + '" data-kind="' + kind + '">' + (isWrong ? '重做' : '练习') + '</button>' +
            '<button type="button" class="btn ghost sm" data-action="' + (isWrong ? 'unwrong' : 'unfav') + '" data-id="' + id + '">' + (isWrong ? '移除' : '取消收藏') + '</button>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
    }

    return '<div class="list-page">' +
      '<div class="list-head">' +
        '<div><h1>' + title + '</h1><div class="lh-sub">' + sub + '</div></div>' +
        headActions +
      '</div>' +
      body +
    '</div>';
  }

  /* ---------- 模板：统计 ---------- */
  function tplStats() {
    const o = overallStats();
    const wrongCount = Object.keys(state.wrong).length;
    const favCount = Object.keys(state.fav).length;
    const rows = TOPICS.map(t => {
      const s = topicStats(t);
      const pct = s.total ? Math.round(s.attempted / s.total * 100) : 0;
      return '<div class="ts-row">' +
        '<div class="ts-name">' + esc(t.name) + '<small>' + esc(t.sub) + '</small></div>' +
        '<div class="prog"><i class="' + (pct >= 100 ? 'done' : '') + '" style="width:' + pct + '%"></i></div>' +
        '<div class="ts-val">已练 <b>' + s.attempted + '</b>/' + s.total + (s.answered ? ' · <span class="acc">正确率 ' + s.acc + '%</span>' : '') + '</div>' +
      '</div>';
    }).join('');

    return '<div class="stats-page">' +
      '<div class="list-head"><div><h1>学习统计</h1><div class="lh-sub">选择题按作答次数统计正确率；主观题按已查看参考答案计</div></div></div>' +
      '<div class="stats-grid">' +
        '<div class="stat-card"><div class="stat-num">' + o.attempted + '<small>/ ' + o.choiceTotal + '</small></div><div class="stat-lab">已练选择题（不重复计）</div></div>' +
        '<div class="stat-card green"><div class="stat-num">' + o.acc + '<small>%</small></div><div class="stat-lab">累计正确率（' + o.correct + ' / ' + o.answered + ' 次）</div></div>' +
        '<div class="stat-card blue"><div class="stat-num">' + o.subjReviewed + '<small>/ ' + o.subjTotal + '</small></div><div class="stat-lab">主观题已复习</div></div>' +
        '<div class="stat-card red"><div class="stat-num">' + wrongCount + '</div><div class="stat-lab">错题本待复习</div></div>' +
        '<div class="stat-card"><div class="stat-num">' + favCount + '</div><div class="stat-lab">已收藏题目</div></div>' +
      '</div>' +
      '<div class="section-head" style="margin-top:6px"><h2>各专题进度</h2><span class="muted">进度按选择题是否练过统计</span></div>' +
      '<div class="topic-stats">' + rows + '</div>' +
      '<div class="stats-foot">' +
        '<span>学习记录仅保存在当前设备浏览器（localStorage），清除浏览器数据会丢失记录。</span>' +
        '<button type="button" class="btn ghost danger sm" data-action="reset-stats">重置学习记录</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 答题卡 ---------- */
  function openSheet() {
    if (!session) return;
    const cells = session.order.map((id, i) => {
      const q = QMAP.get(id);
      if (!q) return '';
      let cls = '';
      if (i === session.idx) cls += ' current';
      if (q.type === 'subjective') {
        if (session.mastered[id]) cls += ' mastered';
        else if (session.revealed[id]) cls += ' seen';
      } else {
        const a = session.answers[id];
        if (a && a.sub) cls += a.ok ? ' ok' : ' bad';
        else if (a && a.sel && a.sel.length) cls += ' draft';
      }
      return '<button type="button" class="sheet-cell' + cls + '" data-action="jump" data-i="' + i + '">' + (i + 1) + '</button>';
    }).join('');

    $('#sheet-root').innerHTML =
      '<div class="overlay">' +
        '<div class="sheet" role="dialog" aria-modal="true" aria-label="答题卡">' +
          '<div class="sheet-head">' +
            '<h3>答题卡</h3>' +
            '<span class="sheet-sub">' + esc(session.title) + ' · ' + (session.idx + 1) + ' / ' + session.order.length + '</span>' +
          '</div>' +
          '<div class="sheet-legend">' +
            '<span><i class="legend-dot ok"></i>答对</span>' +
            '<span><i class="legend-dot bad"></i>答错</span>' +
            '<span><i class="legend-dot draft"></i>已选未提交</span>' +
            '<span><i class="legend-dot seen"></i>主观已看</span>' +
            '<span><i class="legend-dot todo"></i>未作答</span>' +
          '</div>' +
          '<div class="sheet-grid">' + cells + '</div>' +
          '<div class="sheet-foot">' +
            '<button type="button" class="btn ghost sm" data-action="finish-session">结束并查看小结</button>' +
            '<button type="button" class="btn primary sm" data-action="close-overlay">继续答题</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 渲染 ---------- */
  function renderSidebar() {
    const wrongCount = Object.keys(state.wrong).length;
    const favCount = Object.keys(state.fav).length;
    const wb = $('#nav-wrong-count'), fb = $('#nav-fav-count');
    if (wb) { wb.textContent = wrongCount; wb.hidden = !wrongCount; }
    if (fb) { fb.textContent = favCount; fb.hidden = !favCount; }
    const st = $('#side-topics');
    if (st) {
      st.innerHTML = TOPICS.map(t => {
        const s = topicStats(t);
        const done = s.total > 0 && s.attempted >= s.total;
        return '<a class="side-topic' + (done ? ' done' : '') + '" href="#/topic/' + t.id + '" data-topic="' + t.id + '">' +
          '<span class="st-name">' + esc(t.name) + '</span>' +
          '<span class="st-prog">' + s.attempted + '/' + s.total + '</span>' +
        '</a>';
      }).join('');
    }
  }
  function updateTopChip() {
    const o = overallStats();
    const chip = $('#top-chip');
    if (chip) chip.innerHTML = '已练 <b>' + o.attempted + '</b> / ' + o.choiceTotal;
  }
  function markNav(page, arg) {
    if (page === 'practice' && session && session.finished) page = 'result';
    const navKey = (page === 'home' || page === 'all' || page === 'topic' || page === 'practice' || page === 'result') ? 'home' : page;
    $$('.side-nav a[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === navKey));
    let activeTopic = null;
    if (page === 'topic') activeTopic = arg;
    else if ((page === 'practice' || page === 'result') && session && session.scope && session.scope !== 'all') activeTopic = session.scope;
    $$('.side-topic').forEach(a => a.classList.toggle('active', a.dataset.topic === activeTopic));
  }
  function closeSidebar() { const app = $('#app'); if (app) app.classList.remove('side-open'); }
  function openSidebar() { const app = $('#app'); if (app) app.classList.add('side-open'); }

  function refreshPracticeKeepScroll() {
    const v = $('#view');
    const st = v.scrollTop;
    v.innerHTML = tplPractice();
    v.scrollTop = st;
    updateTopChip();
    renderSidebar();
    markNav('practice', '');
  }
  function renderPracticeFresh() {
    const v = $('#view');
    v.innerHTML = tplPractice();
    v.scrollTop = 0;
    updateTopChip();
    renderSidebar();
    markNav('practice', '');
  }

  function render() {
    const { page, arg } = currentRoute();
    closeOverlay();
    closeSidebar();
    const view = $('#view');
    let crumb = '首页';
    let html = '';

    if (page === 'home') {
      html = tplHome(); crumb = '首页';
    } else if (page === 'all') {
      html = tplStart('all'); crumb = '全部题库';
    } else if (page === 'topic') {
      const t = TOPIC_MAP.get(arg);
      if (!t) { location.hash = '#/home'; return; }
      html = tplStart(arg); crumb = t.name;
    } else if (page === 'practice' || page === 'result') {
      if (!session) { location.hash = '#/home'; return; }
      if (page === 'result' || session.finished) {
        html = tplResult(); crumb = '练习小结';
      } else {
        renderedQid = null;
        html = tplPractice(); crumb = session.title;
      }
    } else if (page === 'wrong') {
      html = tplList('wrong'); crumb = '错题本';
    } else if (page === 'fav') {
      html = tplList('fav'); crumb = '我的收藏';
    } else if (page === 'stats') {
      html = tplStats(); crumb = '学习统计';
    } else {
      location.hash = '#/home'; return;
    }

    view.innerHTML = html;
    view.scrollTop = 0;
    const cm = $('#crumb-main'); if (cm) cm.textContent = crumb;
    updateTopChip();
    renderSidebar();
    markNav(page, arg);
  }

  /* ---------- 事件 ---------- */
  function bindEvents() {
    $('#menu-btn').addEventListener('click', openSidebar);
    $('#scrim').addEventListener('click', closeSidebar);
    $('#sidebar').addEventListener('click', e => { if (e.target.closest('a')) closeSidebar(); });

    $('#view').addEventListener('click', e => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      switch (action) {
        case 'start-quick':
          createSession({ scope: 'all', type: 'mixed' });
          break;
        case 'start':
          createSession({ scope: el.dataset.scope || 'all', type: el.dataset.type || 'mixed' });
          break;
        case 'set-order':
          state.pref.shuffle = el.dataset.order === 'shuffle';
          saveState();
          render();
          break;
        case 'resume':
          if (session && !session.finished) go('#/practice');
          else showToast('没有进行中的练习');
          break;
        case 'exit':
          go('#/home');
          break;
        case 'opt':
          handleOption(Number(el.dataset.i));
          break;
        case 'submit-multi':
          submitMulti();
          break;
        case 'next':
          nextQuestion();
          break;
        case 'prev':
          prevQuestion();
          break;
        case 'fav':
          toggleFavCurrent();
          break;
        case 'open-sheet':
          openSheet();
          break;
        case 'reveal-subj':
          revealSubjective();
          break;
        case 'mastered':
          markMastered();
          break;
        case 'mark-wrong':
          markSubjWrong();
          break;
        case 'wrong-all':
          startWrongAll();
          break;
        case 'fav-all':
          startFavAll();
          break;
        case 'redo':
          startSingle(el.dataset.id, el.dataset.kind === 'wrong' ? 'wrong' : 'fav');
          break;
        case 'unwrong':
          delete state.wrong[el.dataset.id];
          saveState(); render(); showToast('已移出错题本');
          break;
        case 'unfav':
          delete state.fav[el.dataset.id];
          saveState(); render(); showToast('已取消收藏');
          break;
        case 'clear-wrong': {
          const n = Object.keys(state.wrong).length;
          if (!n) break;
          openConfirm({
            title: '清空错题本',
            text: '确定要清空错题本中的 <b>' + n + '</b> 道题吗？清空后不可恢复。',
            confirmLabel: '清空',
            onConfirm: () => { state.wrong = {}; saveState(); render(); showToast('错题本已清空'); }
          });
          break;
        }
        case 'reset-stats':
          openConfirm({
            title: '重置学习记录',
            text: '将清除全部答题记录、错题本、收藏与统计数据，且不可恢复。确定继续吗？',
            confirmLabel: '重置',
            onConfirm: () => {
              state = defaultState(); saveState();
              session = null; saveSession();
              render(); showToast('学习记录已重置');
            }
          });
          break;
        case 'retry-session':
          retrySession();
          break;
        case 'retry-wrong':
          retrySessionWrong();
          break;
      }
    });

    $('#sheet-root').addEventListener('click', e => {
      if (e.target.classList.contains('overlay')) { closeOverlay(); return; }
      const act = e.target.closest('[data-action]');
      if (!act) return;
      const a = act.dataset.action;
      if (a === 'jump') gotoIndex(Number(act.dataset.i));
      else if (a === 'close-overlay') closeOverlay();
      else if (a === 'finish-session') { closeOverlay(); finishSession(); }
    });

    $('#modal-root').addEventListener('click', e => {
      if (e.target.classList.contains('overlay')) { closeModal(); return; }
      const b = e.target.closest('[data-modal]');
      if (!b) return;
      if (b.dataset.modal === 'cancel') { closeModal(); return; }
      const cb = modalCb;
      closeModal();
      if (cb) cb();
    });

    document.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', render);
  }

  function onKeydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const overlayOpen = ($('#sheet-root') && $('#sheet-root').children.length > 0) || ($('#modal-root') && $('#modal-root').children.length > 0);
    if (e.key === 'Escape') {
      if (overlayOpen) closeOverlay(); else closeSidebar();
      return;
    }
    if (overlayOpen) return;
    const { page } = currentRoute();
    if (page !== 'practice' || !session || session.finished) return;
    const ae = document.activeElement;
    const isControl = ae && (ae.tagName === 'BUTTON' || ae.tagName === 'A' || ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    const q = currentQ();
    if (!q) return;

    if (q.type !== 'subjective') {
      let k = -1;
      if (/^[1-4]$/.test(e.key)) k = Number(e.key) - 1;
      else if (/^[a-dA-D]$/.test(e.key)) k = e.key.toUpperCase().charCodeAt(0) - 65;
      if (k >= 0 && k < 4) { e.preventDefault(); handleOption(k); return; }
      if (e.key === 'Enter' && !isControl) {
        const a = session.answers[q.id];
        if (q.type === 'multi' && a && !a.sub && a.sel && a.sel.length) { e.preventDefault(); submitMulti(); return; }
        if (!a || a.sub || !(a.sel && a.sel.length)) { e.preventDefault(); nextQuestion(); return; }
      }
    } else if (e.key === 'Enter' && !isControl) {
      e.preventDefault();
      if (!session.revealed[q.id]) revealSubjective(); else nextQuestion();
      return;
    }
    if (!isControl && e.key === 'ArrowRight') { e.preventDefault(); nextQuestion(); }
    else if (!isControl && e.key === 'ArrowLeft') { e.preventDefault(); prevQuestion(); }
    else if (!isControl && e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFavCurrent(); }
  }

  /* ---------- 启动 ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!ok) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  function init() {
    bindEvents();
    if (!location.hash) {
      try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; }
    }
    render();
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
