/* DecisionLab app: screens, saving and reports. The maths lives in methods.js. */
(function () {
  'use strict';

  var M = window.DLMethods, TEMPLATES = window.DLTemplates, C = window.DLCharts, esc = C.esc;
  var STORE = 'dl-decisions-v1';
  var main = document.getElementById('main');

  var STEPS = [
    ['options', 'Options'], ['criteria', 'Criteria'], ['data', 'Data'], ['results', 'Results'],
    ['sensitivity', 'Sensitivity'], ['uncertainty', 'Uncertainty'], ['report', 'Report']
  ];
  var MAX_ALTS = 12, MAX_CRIT = 12;

  // ---------- saving ----------
  var decisions = load();

  function load() {
    try {
      var a = JSON.parse(localStorage.getItem(STORE) || '[]');
      return Array.isArray(a) ? a.map(clean).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(decisions)); }
    catch (e) { toast('This device would not save your work. Export a file to keep it.'); }
  }
  var saveTimer = null;
  function touch(d) {
    d.updated = new Date().toISOString();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 250);
  }
  function find(id) { for (var i = 0; i < decisions.length; i++) if (decisions[i].id === id) return decisions[i]; return null; }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  // Rebuild a decision from saved or imported data, keeping only known fields.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.alternatives) || !Array.isArray(raw.criteria)) return null;
    var d = {
      id: str(raw.id, 40) || uid(),
      title: str(raw.title, 120) || 'Untitled decision',
      template: str(raw.template, 20),
      created: str(raw.created, 40) || new Date().toISOString(),
      updated: str(raw.updated, 40) || new Date().toISOString(),
      example: !!raw.example,
      alternatives: [], criteria: [], values: {},
      settings: {}, ahp: { pairs: {}, open: false }
    };
    var usedSlots = {};
    raw.alternatives.slice(0, MAX_ALTS).forEach(function (a) {
      if (!a || typeof a !== 'object') return;
      var slot = Number(a.slot);
      if (!(slot >= 1 && slot <= 8) || usedSlots[slot]) slot = 0;
      if (slot) usedSlots[slot] = true;
      d.alternatives.push({ id: str(a.id, 40) || uid(), name: str(a.name, 60) || 'Option', slot: slot });
    });
    d.alternatives.forEach(function (a) { if (!a.slot) a.slot = freeSlot(d); });
    raw.criteria.slice(0, MAX_CRIT).forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      var w = num(c.weight), u = num(c.unc);
      d.criteria.push({
        id: str(c.id, 40) || uid(), name: str(c.name, 60) || 'Criterion', unit: str(c.unit, 24),
        dir: c.dir === 'min' ? 'min' : 'max',
        weight: w == null ? 50 : Math.max(0, Math.min(100, w)),
        unc: u == null ? 10 : Math.max(0, Math.min(90, u))
      });
    });
    var rv = raw.values && typeof raw.values === 'object' ? raw.values : {};
    d.alternatives.forEach(function (a) {
      d.values[a.id] = {};
      d.criteria.forEach(function (c) { d.values[a.id][c.id] = rv[a.id] ? num(rv[a.id][c.id]) : null; });
    });
    var s = raw.settings || {};
    d.settings = {
      method: ['wsm', 'wpm', 'topsis'].indexOf(s.method) >= 0 ? s.method : 'wsm',
      norm: s.norm === 'minmax' ? 'minmax' : 'ratio',
      runs: [1000, 2000, 5000, 10000].indexOf(s.runs) >= 0 ? s.runs : 2000,
      wUnc: num(s.wUnc) == null ? 10 : Math.max(0, Math.min(90, s.wUnc)),
      seed: num(s.seed) == null ? 20261216 : Math.floor(Math.abs(s.seed)) % 4294967296,
      sens: str(s.sens, 40),
      hideExample: !!s.hideExample
    };
    var ah = raw.ahp && typeof raw.ahp === 'object' ? raw.ahp : {};
    if (ah.pairs && typeof ah.pairs === 'object') {
      Object.keys(ah.pairs).slice(0, 200).forEach(function (k) {
        var v = num(ah.pairs[k]);
        if (v && v >= 1 / 9 - 1e-9 && v <= 9 + 1e-9) d.ahp.pairs[k.slice(0, 90)] = v;
      });
    }
    d.ahp.open = !!ah.open;
    d.ahp.applied = !!ah.applied;
    return d;
  }

  function freeSlot(d) {
    for (var s = 1; s <= 8; s++) {
      var taken = d.alternatives.some(function (a) { return a.slot === s; });
      if (!taken) return s;
    }
    return 0;
  }

  function fromTemplate(t) {
    var now = new Date().toISOString();
    var d = {
      id: uid(), title: t.id === 'custom' ? 'New decision' : t.title + ' choice', template: t.id,
      created: now, updated: now, example: !!t.values,
      alternatives: [], criteria: [], values: {},
      settings: {}, ahp: { pairs: {} }
    };
    t.options.forEach(function (name, i) { d.alternatives.push({ id: uid(), name: name, slot: i + 1 }); });
    t.criteria.forEach(function (c) { d.criteria.push({ id: uid(), name: c.name, unit: c.unit, dir: c.dir, weight: c.weight, unc: 10 }); });
    d.alternatives.forEach(function (a, i) {
      d.values[a.id] = {};
      d.criteria.forEach(function (c, j) { d.values[a.id][c.id] = t.values ? t.values[i][j] : null; });
    });
    return clean(d);
  }

  // ---------- small helpers ----------
  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  function fmt(v) { return isFinite(v) ? (v * 100).toFixed(1) : '–'; }
  function pct(v) { return (Math.round(v * 1000) / 10).toString().replace(/\.0$/, '') + '%'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function listText(arr) {
    if (arr.length <= 1) return arr.join('');
    return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  }
  function sw(a) { return '<span class="swatch s' + a.slot + '" aria-hidden="true"></span>'; }
  function niceNum(v) {
    if (v == null || !isFinite(v)) return '';
    var s = String(Math.round(v * 1e6) / 1e6);
    return s;
  }
  function showNum(v) {
    if (v == null || !isFinite(v)) return '–';
    var a = Math.abs(v);
    if (a >= 1000) return v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    return niceNum(v);
  }
  function parseNum(s) {
    s = String(s).trim().replace(/[,\s₹$€£%]/g, '');
    if (s === '') return null;
    var v = Number(s);
    return isFinite(v) ? v : NaN;
  }
  function slug(s) { return (s || 'decision').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'decision'; }
  function dateText(iso) {
    try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return ''; }
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function isNarrow() { return window.innerWidth < 600; }
  function critLabel(c) { return c.unit ? c.name + ' (' + c.unit + ')' : c.name; }

  // ---------- working out results ----------
  function context(d) {
    var X = [], missing = 0;
    d.alternatives.forEach(function (a) {
      var row = [];
      d.criteria.forEach(function (c) {
        var v = d.values[a.id] ? d.values[a.id][c.id] : null;
        if (typeof v !== 'number' || !isFinite(v)) { missing++; row.push(NaN); } else row.push(v);
      });
      X.push(row);
    });
    var cx = {
      alts: d.alternatives, crit: d.criteria, X: X,
      dirs: d.criteria.map(function (c) { return c.dir; }),
      w: d.criteria.map(function (c) { return c.weight; }),
      missing: missing, opts: { norm: d.settings.norm }
    };
    cx.ready = missing === 0 && d.alternatives.length >= 2 && d.criteria.length >= 1;
    cx.wpmOk = cx.ready && M.wpmPossible(X);
    cx.method = d.settings.method === 'wpm' && !cx.wpmOk ? 'wsm' : d.settings.method;
    return cx;
  }

  function analyse(cx) {
    var r = {};
    r.wsm = M.wsm(cx.X, cx.dirs, cx.w, cx.opts);
    r.wpm = M.wpm(cx.X, cx.dirs, cx.w);
    r.topsis = M.topsis(cx.X, cx.dirs, cx.w);
    r.scores = cx.method === 'wpm' ? r.wpm.scores : cx.method === 'topsis' ? r.topsis.scores : r.wsm.scores;
    r.ranks = M.rank(r.scores);
    r.order = r.scores.map(function (v, i) { return i; }).sort(function (a, b) { return r.ranks[a] - r.ranks[b] || a - b; });
    r.pareto = M.pareto(cx.X, cx.dirs);
    r.strengths = M.strengths(cx.X, cx.dirs);
    r.w = M.normWeights(cx.w);
    return r;
  }

  function methodName(m) { return M.METHODS[m].name; }

  function headline(cx, r) {
    var first = r.order[0], second = r.order[1];
    var tie = r.order.filter(function (i) { return r.ranks[i] === 1; });
    if (tie.length > 1) {
      return { text: listText(tie.map(function (i) { return cx.alts[i].name; })) + ' are level on top.', close: true, tie: true };
    }
    var gap = (r.scores[first] - r.scores[second]) * 100;
    return {
      best: first, gap: gap, close: gap < 2,
      text: cx.alts[first].name + ' comes out best, ' + gap.toFixed(1) + ' points ahead of ' + cx.alts[second].name + '.'
    };
  }

  // Sentences that say where the best option changes as one criterion's weight changes.
  function sensSentences(s, cx) {
    var crit = cx.crit[s.k].name, names = cx.alts.map(function (a) { return a.name; });
    var seg = s.segments, here = s.segmentIndex, out = [];
    if (seg.length === 1) {
      out.push(names[seg[0].top] + ' stays the best choice whatever importance ' + crit + ' is given.');
      return out;
    }
    if (here == null) here = 0;
    var cur = seg[here];
    var lowTxt = cur.from > 0.0005 ? pct(cur.from) : '0%', highTxt = cur.to < 0.9995 ? pct(cur.to) : '100%';
    out.push(names[cur.top] + ' stays on top while ' + crit + ' has between ' + lowTxt + ' and ' + highTxt + ' of the total importance (now ' + pct(s.current) + ').');
    for (var g = here + 1; g < seg.length; g++) {
      if (g === here + 1) out.push(names[seg[g].top] + ' becomes the preferred option when ' + crit + ' gets more than ' + pct(seg[g].from) + ' of the total importance.');
      else out.push('Above ' + pct(seg[g].from) + ', ' + names[seg[g].top] + ' takes over.');
    }
    for (var b = here - 1; b >= 0; b--) {
      if (b === here - 1) out.push(names[seg[b].top] + ' becomes the preferred option when ' + crit + ' gets less than ' + pct(seg[b].to) + ' of the total importance.');
      else out.push('Below ' + pct(seg[b].to) + ', ' + names[seg[b].top] + ' takes over.');
    }
    return out;
  }

  // For every criterion: how far its weight can move before the best option changes.
  function robustness(cx) {
    var rows = [];
    cx.crit.forEach(function (c, k) {
      var s = M.sensitivity(cx.method, cx.X, cx.dirs, cx.w, k, cx.opts, 20);
      var seg = s.segments[s.segmentIndex == null ? 0 : s.segmentIndex];
      var down = s.segments.length === 1 || seg.from <= 0.0005 ? null : s.current - seg.from;
      var up = s.segments.length === 1 || seg.to >= 0.9995 ? null : seg.to - s.current;
      var room = Math.min(down == null ? Infinity : down, up == null ? Infinity : up);
      rows.push({ k: k, s: s, seg: seg, room: room });
    });
    return rows;
  }

  function runMC(d, cx) {
    var unc = cx.crit.map(function (c) { return (c.unc || 0) / 100; });
    return M.monteCarlo(cx.method, cx.X, cx.dirs, cx.w, unc, d.settings.wUnc / 100, d.settings.runs, d.settings.seed, cx.opts);
  }

  // ---------- screens ----------
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    if (parts[0] === 'd' && parts[1]) {
      var d = find(parts[1]);
      if (!d) { go('#/'); return; }
      var step = STEPS.some(function (s) { return s[0] === parts[2]; }) ? parts[2] : 'options';
      renderDecision(d, step);
    } else if (parts[0] === 'about') renderAbout();
    else renderHome();
  }

  function renderHome() {
    document.title = 'DecisionLab';
    var list = decisions.slice().sort(function (a, b) { return a.updated < b.updated ? 1 : -1; });
    var html = [];
    html.push('<section class="hero"><h1>Make choices you can explain</h1>' +
      '<p>Compare options against what matters to you, weigh each criterion, and see which choice wins, why it wins, and how sure you can be.</p>' +
      '<div class="hero-actions"><button type="button" class="primary" data-act="new" data-t="custom">New decision</button>' +
      '<button type="button" class="secondary" data-act="import">Open a decision file</button></div></section>');
    html.push('<section class="install-banner" id="install-banner" hidden><div><strong>Install DecisionLab</strong>' +
      '<p>Add it to your home screen. It works without internet.</p></div>' +
      '<button type="button" class="primary" id="install-main">Install app</button></section>');
    if (list.length) {
      html.push('<h2 class="section-title">Your decisions</h2><ul class="decision-list">');
      list.forEach(function (d) {
        var cx = context(d), best = '';
        if (cx.ready) { var r = analyse(cx); best = 'Best so far: ' + esc(cx.alts[r.order[0]].name); }
        else best = plural(cx.missing, 'value', 'values') + ' still to fill in';
        html.push('<li class="decision-card"><a href="#/d/' + esc(d.id) + '/' + (cx.ready ? 'results' : 'options') + '">' +
          '<strong>' + esc(d.title) + '</strong>' +
          '<span class="muted small">' + plural(d.alternatives.length, 'option', 'options') + ' · ' + plural(d.criteria.length, 'criterion', 'criteria') + ' · ' + esc(dateText(d.updated)) + '</span>' +
          '<span class="small">' + best + '</span></a>' +
          '<button type="button" class="icon-btn" data-act="delete" data-id="' + esc(d.id) + '" aria-label="Delete ' + esc(d.title) + '" title="Delete">✕</button></li>');
      });
      html.push('</ul>');
    }
    html.push('<h2 class="section-title">Start from a template</h2><ul class="template-grid">');
    TEMPLATES.forEach(function (t) {
      html.push('<li><button type="button" class="template" data-act="new" data-t="' + t.id + '">' +
        '<span class="t-mark" aria-hidden="true">' + esc(t.mark) + '</span><strong>' + esc(t.title) + '</strong>' +
        '<span class="muted small">' + esc(t.blurb) + '</span></button></li>');
    });
    html.push('</ul>');
    html.push('<p class="footnote">Your decisions are saved on this device only. Nothing is sent anywhere. ' +
      '<a href="#/about">How DecisionLab works</a></p>');
    main.innerHTML = html.join('');
    refreshInstall();
  }

  function renderAbout() {
    document.title = 'How it works · DecisionLab';
    main.innerHTML = '<article class="prose">' +
      '<p><a href="#/" class="back">← All decisions</a></p>' +
      '<h1>How DecisionLab works</h1>' +
      '<p>DecisionLab uses multi-criteria decision analysis. You give the options, the criteria, how important each criterion is, and the facts or ratings. DecisionLab does the arithmetic and shows how the answer depends on your choices.</p>' +
      '<h2>Getting values on one scale</h2>' +
      '<p>Criteria come in different units, so each column is first put on a 0 to 1 scale where 1 is the best value. With <strong>ratio to best</strong>, a higher-is-better value x becomes x ÷ max, and a lower-is-better value becomes min ÷ x. With <strong>min–max</strong>, the worst option gets 0 and the best gets 1. A column with zero or negative values always uses min–max.</p>' +
      '<h2>Weighted Sum Model (WSM)</h2>' +
      '<p>Score = w₁r₁ + w₂r₂ + …, where w is the share of importance and r the scaled value. Easy to read: each criterion adds points to the total.</p>' +
      '<h2>Weighted Product Model (WPM)</h2>' +
      '<p>Score = r₁^w₁ × r₂^w₂ × … A very poor value on one criterion pulls the score down more than in the sum, so it punishes weak spots. It needs every value above zero.</p>' +
      '<h2>TOPSIS</h2>' +
      '<p>Each column is divided by its length (the square root of the sum of squares) and multiplied by its weight. The ideal option takes the best value of every criterion and the anti-ideal the worst. An option’s score is its distance from the anti-ideal divided by the sum of its distances from both, so 1 would mean it is the ideal.</p>' +
      '<h2>Analytic Hierarchy Process (AHP)</h2>' +
      '<p>Instead of setting weights directly, you compare criteria two at a time on Saaty’s 1 to 9 scale. The weights are the principal eigenvector of the comparison matrix. The consistency ratio CR = CI ÷ RI, with CI = (λ<sub>max</sub> − n) ÷ (n − 1) and RI Saaty’s random index. A CR below 0.10 means the comparisons hang together.</p>' +
      '<h2>Pareto analysis</h2>' +
      '<p>An option is dominated when another is at least as good on every criterion and better on one. A dominated option is never worth choosing, whatever the weights.</p>' +
      '<h2>Sensitivity analysis</h2>' +
      '<p>One criterion’s share of importance is moved from 0% to 100% while the others keep their proportions. DecisionLab finds each point where the best option changes, to a tenth of a percent.</p>' +
      '<h2>Monte Carlo analysis</h2>' +
      '<p>Real values are rarely exact. DecisionLab repeats the calculation thousands of times, each time moving every value by a random amount within the uncertainty you set (a triangular spread, so small moves are more likely), and the weights too. It counts how often each option comes first. The random numbers come from a fixed seed, so the same settings give the same result.</p>' +
      '<p class="muted">DecisionLab finds the option that best fits the priorities you enter. It cannot know things you leave out, so treat the result as a well-argued guide.</p>' +
      '</article>';
  }

  function decisionHeader(d, step) {
    var tabs = STEPS.map(function (s, i) {
      return '<a href="#/d/' + esc(d.id) + '/' + s[0] + '" class="tab' + (s[0] === step ? ' active' : '') + '"' +
        (s[0] === step ? ' aria-current="page"' : '') + '><span class="n">' + (i + 1) + '</span>' + s[1] + '</a>';
    }).join('');
    return '<div class="dhead"><a href="#/" class="back">← All decisions</a>' +
      '<div class="title-row"><input class="title-input" data-f="title" value="' + esc(d.title) + '" aria-label="Decision name" maxlength="120">' +
      '<details class="menu"><summary aria-label="More actions">⋯</summary><div class="menu-list">' +
      '<button type="button" data-act="export">Save as a file</button>' +
      '<button type="button" data-act="duplicate">Make a copy</button>' +
      '<button type="button" data-act="delete" data-id="' + esc(d.id) + '">Delete</button></div></details></div>' +
      '<nav class="tabs" aria-label="Steps">' + tabs + '</nav></div>' +
      (d.example && !d.settings.hideExample ? '<div class="example-banner" role="note"><p>The values here are examples. Replace them with your own.</p>' +
        '<div><button type="button" class="link-btn" data-act="clear-example">Clear example values</button> ' +
        '<button type="button" class="link-btn" data-act="hide-example">Hide this</button></div></div>' : '');
  }

  function stepNav(d, step) {
    var i = STEPS.findIndex(function (s) { return s[0] === step; });
    var prev = STEPS[i - 1], next = STEPS[i + 1];
    return '<div class="step-nav">' +
      (prev ? '<a class="secondary btn" href="#/d/' + esc(d.id) + '/' + prev[0] + '">← ' + prev[1] + '</a>' : '<span></span>') +
      (next ? '<a class="primary btn" href="#/d/' + esc(d.id) + '/' + next[0] + '">' + next[1] + ' →</a>' : '<span></span>') + '</div>';
  }

  var current = { d: null, step: null };

  function renderDecision(d, step) {
    current.d = d; current.step = step;
    document.title = d.title + ' · DecisionLab';
    main.innerHTML = decisionHeader(d, step) + '<div id="step" class="step"></div>' + stepNav(d, step);
    renderStep();
    var act = main.querySelector('.tab.active');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function renderStep() {
    var el = document.getElementById('step');
    if (!el) return;
    var fn = { options: stepOptions, criteria: stepCriteria, data: stepData, results: stepResults,
      sensitivity: stepSensitivity, uncertainty: stepUncertainty, report: stepReport }[current.step];
    el.innerHTML = fn(current.d);
    if (current.step === 'sensitivity') wireSensChart();
  }

  function needData(d, cx) {
    if (d.alternatives.length < 2) return '<div class="card notice">Add at least two options first. <a href="#/d/' + esc(d.id) + '/options">Go to Options</a></div>';
    if (cx.missing) return '<div class="card notice">' + plural(cx.missing, 'value is', 'values are') + ' still empty. Fill in every cell to see results. <a href="#/d/' + esc(d.id) + '/data">Go to Data</a></div>';
    return '';
  }

  // Options
  function stepOptions(d) {
    var rows = d.alternatives.map(function (a) {
      return '<li class="row">' + sw(a) + '<input data-f="alt-name" data-id="' + esc(a.id) + '" value="' + esc(a.name) + '" aria-label="Option name" maxlength="60">' +
        '<button type="button" class="icon-btn" data-act="alt-del" data-id="' + esc(a.id) + '" aria-label="Remove ' + esc(a.name) + '"' + (d.alternatives.length <= 2 ? ' disabled' : '') + '>✕</button></li>';
    }).join('');
    return '<section class="card"><h2>What are you choosing between?</h2>' +
      '<p class="muted">Name each option. You can compare 2 to ' + MAX_ALTS + '.</p>' +
      '<ol class="rows">' + rows + '</ol>' +
      (d.alternatives.length < MAX_ALTS ? '<button type="button" class="secondary" data-act="alt-add">+ Add option</button>' : '') +
      '</section>';
  }

  // Criteria
  function stepCriteria(d) {
    var w = M.normWeights(d.criteria.map(function (c) { return c.weight; }));
    var cards = d.criteria.map(function (c, j) {
      return '<div class="crit" data-id="' + esc(c.id) + '">' +
        '<div class="crit-top"><input data-f="crit-name" data-id="' + esc(c.id) + '" value="' + esc(c.name) + '" aria-label="Criterion name" maxlength="60">' +
        '<button type="button" class="icon-btn" data-act="crit-del" data-id="' + esc(c.id) + '" aria-label="Remove ' + esc(c.name) + '"' + (d.criteria.length <= 1 ? ' disabled' : '') + '>✕</button></div>' +
        '<div class="crit-grid"><label class="unit">Unit <input data-f="crit-unit" data-id="' + esc(c.id) + '" value="' + esc(c.unit) + '" placeholder="kg, ₹, /10" maxlength="24"></label>' +
        '<div class="seg" role="group" aria-label="Which way is better for ' + esc(c.name) + '">' +
        '<button type="button" data-act="crit-dir" data-id="' + esc(c.id) + '" data-dir="max" aria-pressed="' + (c.dir === 'max') + '">Higher is better</button>' +
        '<button type="button" data-act="crit-dir" data-id="' + esc(c.id) + '" data-dir="min" aria-pressed="' + (c.dir === 'min') + '">Lower is better</button></div></div>' +
        '<div class="weight"><label for="w-' + esc(c.id) + '">Importance</label>' +
        '<input type="range" id="w-' + esc(c.id) + '" min="0" max="100" step="1" value="' + c.weight + '" data-f="crit-weight" data-id="' + esc(c.id) + '">' +
        '<output data-share="' + esc(c.id) + '">' + pct(w[j]) + '</output></div></div>';
    }).join('');
    return '<section class="card"><h2>What matters, and how much?</h2>' +
      '<p class="muted">Set how important each criterion is. The shares always add up to 100%.</p>' +
      '<div class="share-bar" id="share-bar" aria-hidden="true">' + shareBar(d) + '</div>' +
      '<div class="crits">' + cards + '</div>' +
      '<div class="btn-row">' + (d.criteria.length < MAX_CRIT ? '<button type="button" class="secondary" data-act="crit-add">+ Add criterion</button>' : '') +
      '<button type="button" class="secondary" data-act="equal">Make all equal</button></div>' +
      (d.ahp.applied ? '<p class="small muted">The importance values came from pairwise comparison. Moving a slider changes them by hand.</p>' : '') +
      '</section>' + ahpPanel(d);
  }

  function shareBar(d) {
    var w = M.normWeights(d.criteria.map(function (c) { return c.weight; }));
    return d.criteria.map(function (c, j) {
      return '<span style="flex-grow:' + (w[j] * 1000).toFixed(0) + '" title="' + esc(c.name + ': ' + pct(w[j])) + '">' + (w[j] >= 0.08 ? esc(c.name.slice(0, 14)) : '') + '</span>';
    }).join('');
  }

  // AHP pairwise comparison
  var SAATY = ['', 'equally important', 'equally to slightly more important', 'moderately more important', 'moderately to strongly more important',
    'strongly more important', 'strongly to very strongly more important', 'very strongly more important', 'very to extremely more important', 'extremely more important'];

  function pairValue(d, a, b) {
    var p = d.ahp.pairs;
    if (p[a + '|' + b]) return p[a + '|' + b];
    if (p[b + '|' + a]) return 1 / p[b + '|' + a];
    return 1;
  }
  function pairText(d, ca, cb) {
    var v = pairValue(d, ca.id, cb.id);
    if (Math.abs(v - 1) < 1e-9) return ca.name + ' and ' + cb.name + ' are equally important';
    if (v > 1) return ca.name + ' is ' + SAATY[Math.round(v)] + ' (' + Math.round(v) + '×)';
    return cb.name + ' is ' + SAATY[Math.round(1 / v)] + ' (' + Math.round(1 / v) + '×)';
  }
  function sliderPos(v) { return v >= 1 ? -(Math.round(v) - 1) : Math.round(1 / v) - 1; }

  function ahpResult(d) {
    var n = d.criteria.length, upper = [];
    for (var i = 0; i < n; i++) {
      upper.push([]);
      for (var j = 0; j < n; j++) upper[i].push(i < j ? pairValue(d, d.criteria[i].id, d.criteria[j].id) : 0);
    }
    var A = M.ahpMatrix(n, upper), res = M.ahp(A);
    // The pair that fits least with the weights.
    var worst = null, dev = 0;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) {
      var e = Math.abs(Math.log(A[a][b] * res.weights[b] / res.weights[a]));
      if (e > dev) { dev = e; worst = [a, b]; }
    }
    res.worst = worst;
    return res;
  }

  function ahpOutHtml(d) {
    var res = ahpResult(d), n = d.criteria.length;
    var rows = d.criteria.map(function (c, j) { return '<tr><td>' + esc(c.name) + '</td><td class="num">' + pct(res.weights[j]) + '</td></tr>'; }).join('');
    var verdict = n < 3 ? '<p class="small">With two criteria the comparison is always consistent.</p>' :
      res.consistent ? '<p class="ok-text">Consistent: CR = ' + res.CR.toFixed(3) + ', below 0.10.</p>' :
        '<p class="warn-text">Not consistent enough: CR = ' + res.CR.toFixed(3) + ', which is 0.10 or more. ' +
        (res.worst ? 'The comparison of ' + esc(d.criteria[res.worst[0]].name) + ' with ' + esc(d.criteria[res.worst[1]].name) + ' fits least with the rest.' : '') + '</p>';
    return '<table class="mini"><thead><tr><th>Criterion</th><th class="num">Weight</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="small muted">λ<sub>max</sub> = ' + res.lambdaMax.toFixed(3) + ' · CI = ' + res.CI.toFixed(3) + ' · RI = ' + res.RI.toFixed(2) + '</p>' + verdict +
      '<button type="button" class="primary" data-act="ahp-apply">Use these weights</button>';
  }

  function ahpPanel(d) {
    var n = d.criteria.length;
    if (n < 2) return '';
    var pairs = [];
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      var a = d.criteria[i], b = d.criteria[j], v = pairValue(d, a.id, b.id);
      pairs.push('<div class="pair"><div class="pair-labels"><span>' + esc(a.name) + '</span><span>' + esc(b.name) + '</span></div>' +
        '<input type="range" min="-8" max="8" step="1" value="' + sliderPos(v) + '" data-f="ahp" data-a="' + esc(a.id) + '" data-b="' + esc(b.id) + '" aria-label="' + esc(a.name + ' compared with ' + b.name) + '">' +
        '<p class="pair-read small" data-pair="' + esc(a.id + '|' + b.id) + '">' + esc(pairText(d, a, b)) + '</p></div>');
    }
    return '<details class="card ahp"' + (d.ahp.open ? ' open' : '') + ' data-act-toggle="ahp"><summary><h2>Set weights by comparing pairs (AHP)</h2></summary>' +
      '<p class="muted">Not sure how to split the importance? Compare the criteria two at a time. Slide towards the one that matters more.</p>' +
      '<div class="pairs">' + pairs.join('') + '</div>' +
      '<div id="ahp-out" class="ahp-out">' + ahpOutHtml(d) + '</div></details>';
  }

  // Data
  function stepData(d) {
    var head = d.criteria.map(function (c) {
      return '<th scope="col"><span>' + esc(c.name) + '</span><small>' + esc(c.unit || '') + ' ' + (c.dir === 'max' ? '↑ higher better' : '↓ lower better') + '</small></th>';
    }).join('');
    var body = d.alternatives.map(function (a) {
      return '<tr><th scope="row">' + sw(a) + esc(a.name) + '</th>' + d.criteria.map(function (c) {
        var v = d.values[a.id][c.id];
        return '<td><input class="num-in' + (v == null ? ' empty' : '') + '" type="text" inputmode="decimal" autocomplete="off" data-f="val" data-a="' + esc(a.id) + '" data-c="' + esc(c.id) + '" value="' + esc(niceNum(v)) + '" aria-label="' + esc(a.name + ', ' + c.name) + '"></td>';
      }).join('') + '</tr>';
    }).join('');
    var cx = context(d);
    return '<section class="card"><h2>Enter the facts or your ratings</h2>' +
      '<p class="muted">Use real values where you have them (price, hours, kg) and ratings out of 10 where you don’t. You can paste a block of cells from a spreadsheet.</p>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th scope="col">Option</th>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="small" id="data-status">' + dataStatus(cx) + '</p></section>';
  }
  function dataStatus(cx) {
    return cx.missing ? '<span class="warn-text">' + plural(cx.missing, 'cell is', 'cells are') + ' still empty.</span>' : '<span class="ok-text">Every cell is filled in.</span>';
  }

  // Results
  function rankBars(cx, scores, ranks, order) {
    return '<div class="ranking">' + order.map(function (i) {
      var a = cx.alts[i];
      return '<div class="rankrow"><span class="rk">' + ranks[i] + '</span><span class="nm">' + sw(a) + esc(a.name) + '</span>' +
        '<span class="bar" title="' + esc(a.name + ': ' + fmt(scores[i]) + ' of 100') + '"><span class="fill s' + a.slot + '" style="width:' + Math.max(1, scores[i] * 100).toFixed(1) + '%"></span></span>' +
        '<span class="val">' + fmt(scores[i]) + '</span></div>';
    }).join('') + '</div>';
  }

  function methodSwitch(d, cx) {
    return '<div class="controls"><div class="seg" role="group" aria-label="Method">' +
      ['wsm', 'wpm', 'topsis'].map(function (m) {
        var dis = m === 'wpm' && !cx.wpmOk;
        return '<button type="button" data-act="method" data-m="' + m + '" aria-pressed="' + (cx.method === m) + '"' + (dis ? ' disabled title="Needs every value above zero"' : '') + '>' + M.METHODS[m].short + '</button>';
      }).join('') + '</div>' +
      (cx.method === 'wsm' ? '<label class="small">Scale <select data-f="norm"><option value="ratio"' + (d.settings.norm === 'ratio' ? ' selected' : '') + '>Ratio to best</option><option value="minmax"' + (d.settings.norm === 'minmax' ? ' selected' : '') + '>Min–max</option></select></label>' : '') +
      '</div>' + (d.settings.method === 'wpm' && !cx.wpmOk ? '<p class="small warn-text">The weighted product needs every value above zero, so the weighted sum is shown.</p>' : '');
  }

  function stepResults(d) {
    var cx = context(d), miss = needData(d, cx);
    if (miss) return miss;
    var r = analyse(cx), h = headline(cx, r), html = [];
    html.push(methodSwitch(d, cx));
    html.push('<section class="card result-head"><p class="eyebrow">' + esc(methodName(cx.method)) + '</p>' +
      '<h2>' + esc(h.text) + '</h2>' +
      (h.close ? '<p class="muted">That is a close call. Check <a href="#/d/' + esc(d.id) + '/sensitivity">Sensitivity</a> and <a href="#/d/' + esc(d.id) + '/uncertainty">Uncertainty</a> before you decide.</p>' : '') +
      rankBars(cx, r.scores, r.ranks, r.order) +
      '<p class="small muted">Scores are out of 100. ' + scoreMeaning(cx.method) + '</p></section>');

    // Compare methods
    var wr = M.rank(r.wsm.scores), pr = r.wpm.ok ? M.rank(r.wpm.scores) : null, tr = M.rank(r.topsis.scores);
    var tops = [M.topIndex(r.wsm.scores), M.topIndex(r.topsis.scores)];
    if (pr) tops.push(M.topIndex(r.wpm.scores));
    var agree = tops.every(function (t) { return t === tops[0]; });
    html.push('<section class="card"><h2>Do the methods agree?</h2><p>' +
      (agree ? 'Yes. ' + (pr ? 'All three methods' : 'Both methods') + ' put ' + esc(cx.alts[tops[0]].name) + ' first.' :
        'No. The methods put different options first, which usually means the top options are close. Look at the strengths below.') + '</p>' +
      '<div class="table-wrap"><table class="mini compare"><thead><tr><th>Option</th><th class="num">WSM</th><th class="num">WPM</th><th class="num">TOPSIS</th></tr></thead><tbody>' +
      r.order.map(function (i) {
        return '<tr><td>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + '</td>' +
          '<td class="num">#' + wr[i] + ' <span class="muted">' + fmt(r.wsm.scores[i]) + '</span></td>' +
          '<td class="num">' + (pr ? '#' + pr[i] + ' <span class="muted">' + fmt(r.wpm.scores[i]) + '</span>' : '–') + '</td>' +
          '<td class="num">#' + tr[i] + ' <span class="muted">' + fmt(r.topsis.scores[i]) + '</span></td></tr>';
      }).join('') + '</tbody></table></div></section>');

    // Radar
    html.push('<section class="card"><h2>Profile of each option</h2>' +
      '<p class="muted small">Further out is better. 100 is the best value on that criterion.</p>' +
      '<div class="chart-box">' + C.radar(cx.crit.map(function (c) { return c.name; }),
        cx.alts.map(function (a, i) { return { name: a.name, slot: a.slot, values: r.wsm.R[i] }; }), { narrow: isNarrow(), label: 'Profile of each option on each criterion' }) + '</div>' +
      legend(cx.alts) + '</section>');

    // Contributions
    html.push('<section class="card"><h2>Where the points come from</h2>' +
      '<p class="muted small">Points each criterion adds to the weighted sum score' + (cx.method !== 'wsm' ? ' (shown for the weighted sum, the easiest to break down)' : '') + '. Darker cells add more.</p>' +
      contribTable(cx, r) + '</section>');

    // Strengths
    html.push('<section class="card"><h2>Strengths and weaknesses</h2><ul class="sw-list">' +
      r.order.map(function (i) {
        var s = r.strengths[i];
        var best = s.best.map(function (j) { return cx.crit[j].name; }), worst = s.worst.map(function (j) { return cx.crit[j].name; });
        return '<li>' + sw(cx.alts[i]) + '<strong>' + esc(cx.alts[i].name) + '</strong>' +
          '<span>Best on: ' + (best.length ? esc(listText(best)) : 'none') + '</span>' +
          '<span>Weakest on: ' + (worst.length ? esc(listText(worst)) : 'none') + '</span></li>';
      }).join('') + '</ul></section>');

    // Pareto
    html.push('<section class="card"><h2>Options worth considering (Pareto)</h2>' + paretoHtml(cx, r) + '</section>');
    if (r.wsm.fallback.length && cx.method === 'wsm' && d.settings.norm === 'ratio') {
      html.push('<p class="small muted">' + esc(listText(r.wsm.fallback.map(function (j) { return cx.crit[j].name; }))) + ' has values of zero or below, so it is scaled min–max.</p>');
    }
    return html.join('');
  }

  function scoreMeaning(m) {
    if (m === 'topsis') return 'TOPSIS scores show how close each option is to an ideal option that has the best value on every criterion.';
    if (m === 'wpm') return 'The weighted product multiplies the scaled values, so a weak spot costs more than in a sum.';
    return 'The weighted sum adds up each criterion’s scaled value times its share of importance.';
  }

  function legend(alts) {
    return '<ul class="legend">' + alts.map(function (a) { return '<li>' + sw(a) + esc(a.name) + '</li>'; }).join('') + '</ul>';
  }

  function contribTable(cx, r) {
    var max = 0;
    r.wsm.contrib.forEach(function (row) { row.forEach(function (v) { max = Math.max(max, v); }); });
    return '<div class="table-wrap"><table class="mini heat"><thead><tr><th>Option</th>' +
      cx.crit.map(function (c, j) { return '<th class="num">' + esc(c.name) + '<small>' + pct(r.w[j]) + '</small></th>'; }).join('') +
      '<th class="num">Total</th></tr></thead><tbody>' +
      r.order.map(function (i) {
        return '<tr><td>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + '</td>' + r.wsm.contrib[i].map(function (v) {
          var p = max > 0 ? v / max : 0;
          return '<td class="num" style="--p:' + p.toFixed(3) + '"' + (p > 0.8 ? ' data-dark="1"' : '') + '>' + fmt(v) + '</td>';
        }).join('') + '<td class="num strong">' + fmt(r.wsm.scores[i]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function paretoHtml(cx, r) {
    var nd = r.pareto.nonDominated.map(function (i) { return cx.alts[i].name; });
    var out = '<p>' + (nd.length === cx.alts.length ? 'No option is beaten on every criterion by another, so each one has a case.' :
      esc(listText(nd)) + (nd.length === 1 ? ' is' : ' are') + ' not beaten on every criterion by another option.') + '</p>';
    var dom = [];
    r.pareto.dominatedBy.forEach(function (by, i) {
      if (by.length) dom.push('<li>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + ' is at least as bad as ' + esc(listText(by.map(function (k) { return cx.alts[k].name; }))) + ' on every criterion, so there is no reason to choose it.</li>');
    });
    return out + (dom.length ? '<ul class="plain">' + dom.join('') + '</ul>' : '');
  }

  // Sensitivity
  function sensIndex(d) {
    var k = d.criteria.findIndex(function (c) { return c.id === d.settings.sens; });
    return k >= 0 ? k : 0;
  }

  var probe = null;

  function stepSensitivity(d) {
    var cx = context(d), miss = needData(d, cx);
    if (miss) return miss;
    if (d.criteria.length < 2) return '<div class="card notice">Sensitivity needs at least two criteria.</div>';
    var k = sensIndex(d);
    var s = M.sensitivity(cx.method, cx.X, cx.dirs, cx.w, k, cx.opts, 100);
    var flips = s.segments.slice(1).map(function (g) { return g.from; });
    var html = [];
    html.push('<section class="card"><h2>What if a criterion mattered more or less?</h2>' +
      '<p class="muted small">Method: ' + esc(methodName(cx.method)) + '. When you change one criterion’s share, the others keep their proportions.</p>' +
      '<label class="field">Criterion <select data-f="sens">' + cx.crit.map(function (c, j) {
        return '<option value="' + esc(c.id) + '"' + (j === k ? ' selected' : '') + '>' + esc(c.name) + ' (now ' + pct(M.normWeights(cx.w)[j]) + ')</option>';
      }).join('') + '</select></label>' +
      '<ul class="statements">' + sensSentences(s, cx).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<div class="chart-box line-box">' + C.sensitivityChart(s.grid, cx.alts, { current: s.current, flips: flips },
        { narrow: isNarrow(), xTitle: 'Share of importance given to ' + cx.crit[k].name, label: 'Score of each option as ' + cx.crit[k].name + ' gets more weight' }) +
      '<div class="tip" id="sens-tip" hidden></div></div>' + legend(cx.alts) +
      '<p class="small muted">Dashed lines mark where the best option changes.</p></section>');
    var pv = probe == null ? Math.round(s.current * 100) : probe;
    html.push('<section class="card"><h2>Try a weight</h2>' +
      '<div class="weight"><label for="probe">' + esc(cx.crit[k].name) + '</label><input type="range" id="probe" min="0" max="100" step="1" value="' + pv + '" data-f="probe"><output id="probe-val">' + pv + '%</output></div>' +
      '<div id="probe-out">' + probeOut(cx, k, pv / 100) + '</div></section>');
    // Robustness for all criteria
    var rob = robustness(cx).sort(function (a, b) { return a.room - b.room; });
    var topName = cx.alts[rob[0].s.currentTop].name;
    var weakest = rob[0];
    html.push('<section class="card"><h2>How firm is the choice?</h2><p>' +
      (isFinite(weakest.room) ? esc(topName) + ' is most sensitive to ' + esc(cx.crit[weakest.k].name) + ': a change of ' + (weakest.room * 100).toFixed(1) + ' percentage points in its share would change the best option.' :
        esc(topName) + ' stays on top whatever share any single criterion gets.') + '</p>' +
      '<p class="small muted">Range of each criterion\u2019s share over which ' + esc(topName) + ' stays on top:</p><div class="table-wrap"><table class="mini"><thead><tr><th>Criterion</th><th class="num">Now</th><th class="num">' + esc(topName) + ' stays on top from</th><th class="num">to</th></tr></thead><tbody>' +
      rob.map(function (row) {
        var single = row.s.segments.length === 1;
        return '<tr><td>' + esc(cx.crit[row.k].name) + '</td><td class="num">' + pct(row.s.current) + '</td>' +
          '<td class="num">' + (single ? '0%' : pct(row.seg.from)) + '</td><td class="num">' + (single ? '100%' : pct(row.seg.to)) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>');
    return html.join('');
  }

  function probeOut(cx, k, wk) {
    var w2 = M.reweight(cx.w, k, wk), s = M.scores(cx.method, cx.X, cx.dirs, w2, cx.opts), rk = M.rank(s);
    var order = s.map(function (v, i) { return i; }).sort(function (a, b) { return rk[a] - rk[b] || a - b; });
    return '<p class="small muted">With ' + esc(cx.crit[k].name) + ' at ' + Math.round(wk * 100) + '%, the others share the rest:</p>' + rankBars(cx, s, rk, order);
  }

  function wireSensChart() {
    var svg = main.querySelector('svg.chart.line'), tip = document.getElementById('sens-tip');
    if (!svg || !tip) return;
    var d = current.d, cx = context(d), k = sensIndex(d);
    var L = Number(svg.getAttribute('data-l')), pw = Number(svg.getAttribute('data-pw'));
    var line = svg.querySelector('.probe');
    function at(evt) {
      var rect = svg.getBoundingClientRect();
      var x = (evt.clientX - rect.left) * (Number(svg.getAttribute('data-w')) / rect.width);
      var wk = Math.max(0, Math.min(1, (x - L) / pw));
      line.setAttribute('x1', L + wk * pw); line.setAttribute('x2', L + wk * pw); line.setAttribute('visibility', 'visible');
      var s = M.scores(cx.method, cx.X, cx.dirs, M.reweight(cx.w, k, wk), cx.opts);
      var order = s.map(function (v, i) { return i; }).sort(function (a, b) { return s[b] - s[a]; });
      tip.innerHTML = '<strong>' + esc(cx.crit[k].name) + ' ' + Math.round(wk * 100) + '%</strong>' +
        order.map(function (i) { return '<span>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + ' ' + fmt(s[i]) + '</span>'; }).join('');
      tip.hidden = false;
      var left = (evt.clientX - rect.left);
      tip.style.left = Math.min(Math.max(left + 12, 0), rect.width - 170) + 'px';
    }
    svg.addEventListener('pointermove', at);
    svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointerleave', function () { tip.hidden = true; line.setAttribute('visibility', 'hidden'); });
  }

  // Uncertainty
  function stepUncertainty(d) {
    var cx = context(d), miss = needData(d, cx);
    if (miss) return miss;
    var rows = d.criteria.map(function (c) {
      return '<tr><td>' + esc(critLabel(c)) + '</td><td class="num"><span class="pm">±</span><input class="num-in short" type="text" inputmode="decimal" data-f="unc" data-id="' + esc(c.id) + '" value="' + c.unc + '" aria-label="Uncertainty of ' + esc(c.name) + ' in percent"> %</td></tr>';
    }).join('');
    return '<section class="card"><h2>How sure are you of the numbers?</h2>' +
      '<p class="muted">Prices change, ratings are guesses. Say how far each value could be off. DecisionLab reruns the decision many times with values moved at random within those limits.</p>' +
      '<div class="table-wrap"><table class="mini"><thead><tr><th>Criterion</th><th class="num">Could be off by</th></tr></thead><tbody>' + rows +
      '<tr><td>Importance shares</td><td class="num"><span class="pm">±</span><input class="num-in short" type="text" inputmode="decimal" data-f="wunc" value="' + d.settings.wUnc + '" aria-label="Uncertainty of the importance shares in percent"> %</td></tr></tbody></table></div>' +
      '<div class="btn-row"><label class="small">Runs <select data-f="runs">' + [1000, 2000, 5000, 10000].map(function (n) {
        return '<option value="' + n + '"' + (d.settings.runs === n ? ' selected' : '') + '>' + n.toLocaleString('en-IN') + '</option>';
      }).join('') + '</select></label><button type="button" class="secondary" data-act="reseed">Run again with new random numbers</button></div></section>' +
      '<div id="mc-out">' + mcHtml(d, cx) + '</div>';
  }

  function mcHtml(d, cx) {
    var t0 = performance.now(), mc = runMC(d, cx), ms = performance.now() - t0;
    var order = mc.firstProb.map(function (v, i) { return i; }).sort(function (a, b) { return mc.firstProb[b] - mc.firstProb[a] || a - b; });
    var lead = order[0], second = order[1];
    var sentence = esc(cx.alts[lead].name) + ' came out best in ' + pct(mc.firstProb[lead]) + ' of ' + mc.runs.toLocaleString('en-IN') + ' runs' +
      (mc.firstProb[second] > 0 ? ', and ' + esc(cx.alts[second].name) + ' in ' + pct(mc.firstProb[second]) + '.' : '. No other option ever came first.');
    var verdict = mc.firstProb[lead] >= 0.9 ? 'The choice holds up well against the uncertainty.' :
      mc.firstProb[lead] >= 0.6 ? 'The choice is fairly safe, but not certain.' : 'The uncertainty is large enough that the best option could easily be a different one.';
    var html = '<section class="card"><p class="eyebrow">' + esc(methodName(cx.method)) + '</p><h2>' + sentence + '</h2><p>' + verdict + '</p>' +
      '<h3>Chance of being the best choice</h3><div class="ranking">' + order.map(function (i) {
        var a = cx.alts[i];
        return '<div class="rankrow"><span class="nm">' + sw(a) + esc(a.name) + '</span><span class="bar" title="' + esc(a.name + ': ' + pct(mc.firstProb[i])) + '"><span class="fill s' + a.slot + '" style="width:' + Math.max(0.5, mc.firstProb[i] * 100).toFixed(1) + '%"></span></span><span class="val">' + pct(mc.firstProb[i]) + '</span></div>';
      }).join('') + '</div></section>';
    var m = cx.alts.length;
    html += '<section class="card"><h2>Chance of each rank</h2><div class="table-wrap"><table class="mini heat"><thead><tr><th>Option</th>' +
      cx.alts.map(function (a, r) { return '<th class="num">' + ordinal(r + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      order.map(function (i) {
        return '<tr><td>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + '</td>' + mc.rankProb[i].slice(0, m).map(function (p) {
          return '<td class="num" style="--p:' + p.toFixed(3) + '"' + (p > 0.8 ? ' data-dark="1"' : '') + '>' + (p > 0 ? pct(p) : '–') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></section>';
    var lo = 1, hi = 0;
    mc.stats.forEach(function (s) { lo = Math.min(lo, s.p5); hi = Math.max(hi, s.p95); });
    lo = Math.max(0, lo - 0.02); hi = Math.min(1, hi + 0.02);
    html += '<section class="card"><h2>Range of scores</h2><p class="muted small">The bar runs from the 5th to the 95th percentile of the score; the mark is the median.</p>' +
      '<div class="ranges">' + order.map(function (i) {
        var s = mc.stats[i], a = cx.alts[i];
        var x1 = (s.p5 - lo) / (hi - lo) * 100, x2 = (s.p95 - lo) / (hi - lo) * 100, xm = (s.p50 - lo) / (hi - lo) * 100;
        return '<div class="rangerow"><span class="nm">' + sw(a) + esc(a.name) + '</span><span class="track"><span class="span s' + a.slot + '" style="left:' + x1.toFixed(1) + '%;width:' + Math.max(0.5, x2 - x1).toFixed(1) + '%"></span><span class="med" style="left:' + xm.toFixed(1) + '%"></span></span>' +
          '<span class="val small">' + fmt(s.p5) + '–' + fmt(s.p95) + '</span></div>';
      }).join('') + '</div><p class="small muted">' + mc.runs.toLocaleString('en-IN') + ' runs in ' + Math.max(1, Math.round(ms)) + ' ms, random seed ' + d.settings.seed + '.</p></section>';
    return html;
  }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  // Report
  function reportBody(d, forFile) {
    var cx = context(d), miss = needData(d, cx);
    if (miss) return { ok: false, html: miss };
    var r = analyse(cx), h = headline(cx, r), mc = runMC(d, cx);
    var wr = M.rank(r.wsm.scores), pr = r.wpm.ok ? M.rank(r.wpm.scores) : null, tr = M.rank(r.topsis.scores);
    var rob = robustness(cx);
    var parts = [];
    parts.push('<header class="r-head"><p class="r-brand">DecisionLab decision report</p><h1>' + esc(d.title) + '</h1>' +
      '<p class="muted">' + esc(dateText(new Date().toISOString())) + ' · ' + plural(cx.alts.length, 'option', 'options') + ' · ' + plural(cx.crit.length, 'criterion', 'criteria') + ' · Method: ' + esc(methodName(cx.method)) + '</p></header>');
    parts.push('<section><h2>Summary</h2><p class="r-lead">' + esc(h.text) + '</p>' +
      '<p>' + esc(cx.alts[M.topIndex(mc.firstProb)].name) + ' came out best in ' + pct(Math.max.apply(null, mc.firstProb)) + ' of ' + mc.runs.toLocaleString('en-IN') + ' Monte Carlo runs with the stated uncertainty.</p>' +
      rankBars(cx, r.scores, r.ranks, r.order) + '</section>');
    parts.push('<section><h2>Criteria and importance</h2><table class="mini"><thead><tr><th>Criterion</th><th>Unit</th><th>Better when</th><th class="num">Share</th><th class="num">Uncertainty</th></tr></thead><tbody>' +
      cx.crit.map(function (c, j) { return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.unit || '–') + '</td><td>' + (c.dir === 'max' ? 'Higher' : 'Lower') + '</td><td class="num">' + pct(r.w[j]) + '</td><td class="num">±' + c.unc + '%</td></tr>'; }).join('') +
      '</tbody></table>' + (d.ahp.applied ? ahpReport(d) : '') + '</section>');
    parts.push('<section><h2>Data</h2><div class="table-wrap"><table class="mini"><thead><tr><th>Option</th>' + cx.crit.map(function (c) { return '<th class="num">' + esc(c.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      cx.alts.map(function (a, i) { return '<tr><td>' + sw(a) + esc(a.name) + '</td>' + cx.X[i].map(function (v) { return '<td class="num">' + esc(showNum(v)) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div>' + (d.example ? '<p class="small muted">These include example values from a template.</p>' : '') + '</section>');
    parts.push('<section><h2>Results by method</h2><table class="mini"><thead><tr><th>Option</th><th class="num">WSM</th><th class="num">WPM</th><th class="num">TOPSIS</th></tr></thead><tbody>' +
      r.order.map(function (i) {
        return '<tr><td>' + sw(cx.alts[i]) + esc(cx.alts[i].name) + '</td><td class="num">#' + wr[i] + ' (' + fmt(r.wsm.scores[i]) + ')</td><td class="num">' + (pr ? '#' + pr[i] + ' (' + fmt(r.wpm.scores[i]) + ')' : '–') + '</td><td class="num">#' + tr[i] + ' (' + fmt(r.topsis.scores[i]) + ')</td></tr>';
      }).join('') + '</tbody></table></section>');
    parts.push('<section class="r-two"><div><h2>Profile</h2><div class="chart-box">' + C.radar(cx.crit.map(function (c) { return c.name; }),
      cx.alts.map(function (a, i) { return { name: a.name, slot: a.slot, values: r.wsm.R[i] }; })) + '</div>' + legend(cx.alts) + '</div>' +
      '<div><h2>Strengths and weaknesses</h2><ul class="sw-list">' + r.order.map(function (i) {
        var s = r.strengths[i];
        return '<li>' + sw(cx.alts[i]) + '<strong>' + esc(cx.alts[i].name) + '</strong><span>Best on: ' + esc(listText(s.best.map(function (j) { return cx.crit[j].name; })) || 'none') + '</span><span>Weakest on: ' + esc(listText(s.worst.map(function (j) { return cx.crit[j].name; })) || 'none') + '</span></li>';
      }).join('') + '</ul><h2>Pareto</h2>' + paretoHtml(cx, r) + '</div></section>');
    parts.push('<section><h2>Where the points come from (weighted sum)</h2>' + contribTable(cx, r) + '</section>');
    parts.push('<section><h2>Sensitivity</h2><ul class="statements">' + rob.map(function (row) {
      return sensSentences(row.s, cx).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    }).join('') + '</ul></section>');
    parts.push('<section><h2>Uncertainty (Monte Carlo)</h2><p>' + mc.runs.toLocaleString('en-IN') + ' runs, values moved within the uncertainty shown above, importance shares within ±' + d.settings.wUnc + '%, random seed ' + d.settings.seed + '.</p>' +
      '<table class="mini"><thead><tr><th>Option</th><th class="num">Chance of being best</th><th class="num">Median score</th><th class="num">5th–95th percentile</th></tr></thead><tbody>' +
      cx.alts.map(function (a, i) { return { a: a, i: i }; }).sort(function (x, y) { return mc.firstProb[y.i] - mc.firstProb[x.i]; }).map(function (o) {
        var s = mc.stats[o.i];
        return '<tr><td>' + sw(o.a) + esc(o.a.name) + '</td><td class="num">' + pct(mc.firstProb[o.i]) + '</td><td class="num">' + fmt(s.p50) + '</td><td class="num">' + fmt(s.p5) + '–' + fmt(s.p95) + '</td></tr>';
      }).join('') + '</tbody></table></section>');
    parts.push('<footer class="r-foot"><p>' + esc(scoreMeaning(cx.method)) + ' Made with DecisionLab, which finds the option that best fits the priorities entered. It cannot weigh what was left out.</p></footer>');
    return { ok: true, html: '<article class="report">' + parts.join('') + '</article>' };
  }

  function ahpReport(d) {
    var res = ahpResult(d);
    return '<p class="small">Shares were set by pairwise comparison (AHP): λ<sub>max</sub> = ' + res.lambdaMax.toFixed(3) + ', CI = ' + res.CI.toFixed(3) + ', CR = ' + res.CR.toFixed(3) + (d.criteria.length < 3 ? '.' : res.consistent ? ' (consistent).' : ' (not consistent; CR is 0.10 or more).') + '</p>';
  }

  function stepReport(d) {
    var b = reportBody(d);
    if (!b.ok) return b.html;
    return '<div class="btn-row report-actions"><button type="button" class="primary" data-act="report-download">Download report</button>' +
      '<button type="button" class="secondary" data-act="print">Print or save as PDF</button>' +
      '<button type="button" class="secondary" data-act="export">Save decision as a file</button></div>' +
      '<p class="small muted">The report is a web page you can open on any device, email or print. The decision file lets you open this decision again in DecisionLab.</p>' +
      b.html;
  }

  // The report as a file of its own, with its styles inside.
  var reportCss = null;
  function getReportCss() {
    if (reportCss) return Promise.resolve(reportCss);
    return fetch('css/report.css').then(function (r) { return r.text(); }).then(function (t) { reportCss = t; return t; });
  }

  // ---------- events ----------
  main.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act'), d = current.d;
    if (act === 'new') {
      var tpl = TEMPLATES.find(function (x) { return x.id === t.getAttribute('data-t'); }) || TEMPLATES[TEMPLATES.length - 1];
      var nd = fromTemplate(tpl);
      decisions.push(nd); save();
      go('#/d/' + nd.id + '/' + (tpl.values ? 'results' : 'options'));
      return;
    }
    if (act === 'import') { document.getElementById('import-file').click(); return; }
    if (act === 'delete') {
      var dd = find(t.getAttribute('data-id'));
      if (dd && confirm('Delete “' + dd.title + '”? This cannot be undone. Save it as a file first if you may want it later.')) {
        decisions = decisions.filter(function (x) { return x.id !== dd.id; }); save();
        if (location.hash.indexOf('#/d/') === 0) go('#/'); else renderHome();
        toast('Decision deleted.');
      }
      return;
    }
    if (!d) return;
    if (act === 'export') {
      closeMenus();
      download(slug(d.title) + '.decisionlab.json', JSON.stringify({ app: 'DecisionLab', format: 1, exported: new Date().toISOString(), decision: d }, null, 2), 'application/json');
      toast('Decision saved as a file.');
    } else if (act === 'duplicate') {
      closeMenus();
      var copy = clean(JSON.parse(JSON.stringify(d)));
      copy.id = uid(); copy.title = (d.title + ' (copy)').slice(0, 120); copy.created = copy.updated = new Date().toISOString();
      decisions.push(copy); save();
      go('#/d/' + copy.id + '/' + current.step);
      toast('Copy made.');
    } else if (act === 'clear-example') {
      d.alternatives.forEach(function (a) { d.criteria.forEach(function (c) { d.values[a.id][c.id] = null; }); });
      d.example = false; touch(d);
      if (current.step === 'data') renderDecision(d, 'data'); else go('#/d/' + d.id + '/data');
    } else if (act === 'hide-example') {
      d.settings.hideExample = true; touch(d); renderDecision(d, current.step);
    } else if (act === 'alt-add') {
      var a = { id: uid(), name: 'Option ' + String.fromCharCode(65 + d.alternatives.length), slot: freeSlot(d) };
      d.alternatives.push(a); d.values[a.id] = {};
      d.criteria.forEach(function (c) { d.values[a.id][c.id] = null; });
      touch(d); renderStep();
      var ins = main.querySelectorAll('[data-f="alt-name"]'); if (ins.length) { ins[ins.length - 1].focus(); ins[ins.length - 1].select(); }
    } else if (act === 'alt-del') {
      if (d.alternatives.length <= 2) return;
      var id = t.getAttribute('data-id');
      d.alternatives = d.alternatives.filter(function (x) { return x.id !== id; });
      delete d.values[id]; touch(d); renderStep();
    } else if (act === 'crit-add') {
      var c = { id: uid(), name: 'Criterion ' + (d.criteria.length + 1), unit: '', dir: 'max', weight: 50, unc: 10 };
      d.criteria.push(c);
      d.alternatives.forEach(function (x) { d.values[x.id][c.id] = null; });
      d.ahp.applied = false; touch(d); renderStep();
    } else if (act === 'crit-del') {
      if (d.criteria.length <= 1) return;
      var cid = t.getAttribute('data-id');
      d.criteria = d.criteria.filter(function (x) { return x.id !== cid; });
      d.alternatives.forEach(function (x) { delete d.values[x.id][cid]; });
      if (d.settings.sens === cid) d.settings.sens = '';
      d.ahp.applied = false; touch(d); renderStep();
    } else if (act === 'crit-dir') {
      var cc = d.criteria.find(function (x) { return x.id === t.getAttribute('data-id'); });
      cc.dir = t.getAttribute('data-dir') === 'min' ? 'min' : 'max';
      touch(d);
      t.parentNode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); });
    } else if (act === 'equal') {
      d.criteria.forEach(function (x) { x.weight = 50; }); d.ahp.applied = false; touch(d); renderStep();
    } else if (act === 'ahp-apply') {
      var res = ahpResult(d);
      d.criteria.forEach(function (x, j) { x.weight = Math.round(res.weights[j] * 1000) / 10; });
      d.ahp.applied = true; touch(d); renderStep();
      toast('Weights set from your comparisons.');
    } else if (act === 'method') {
      d.settings.method = t.getAttribute('data-m'); touch(d); renderStep();
    } else if (act === 'reseed') {
      d.settings.seed = Math.floor(Math.random() * 4294967295); touch(d); refreshMC();
    } else if (act === 'report-download') {
      var b = reportBody(d);
      if (!b.ok) return;
      getReportCss().then(function (css) {
        var doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(d.title) + ' · DecisionLab report</title><style>body{margin:0;padding:16px 0;background:#f0f2f5}' + css + '</style></head><body>' + b.html + '</body></html>';
        download(slug(d.title) + '-report.html', doc, 'text/html');
        toast('Report downloaded.');
      }).catch(function () { toast('The report could not be made offline. Try again online once.'); });
    } else if (act === 'print') {
      window.print();
    }
  });

  main.addEventListener('toggle', function (e) {
    if (e.target.matches && e.target.matches('details.ahp') && current.d) { current.d.ahp.open = e.target.open; touch(current.d); }
  }, true);

  function closeMenus() { main.querySelectorAll('details.menu[open]').forEach(function (m) { m.open = false; }); }
  document.addEventListener('click', function (e) { if (!e.target.closest('details.menu')) closeMenus(); });

  var mcTimer = null;
  function refreshMC() {
    clearTimeout(mcTimer);
    mcTimer = setTimeout(function () {
      var out = document.getElementById('mc-out'), d = current.d;
      if (!out || !d) return;
      var cx = context(d);
      if (cx.ready) out.innerHTML = mcHtml(d, cx);
    }, 250);
  }

  main.addEventListener('input', function (e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'), d = current.d;
    if (!f || !d) return;
    var id = t.getAttribute('data-id');
    if (f === 'title') { d.title = t.value.slice(0, 120) || 'Untitled decision'; document.title = d.title + ' · DecisionLab'; touch(d); }
    else if (f === 'alt-name') { var a = d.alternatives.find(function (x) { return x.id === id; }); a.name = t.value.slice(0, 60); touch(d); }
    else if (f === 'crit-name') { var c = d.criteria.find(function (x) { return x.id === id; }); c.name = t.value.slice(0, 60); touch(d); }
    else if (f === 'crit-unit') { var cu = d.criteria.find(function (x) { return x.id === id; }); cu.unit = t.value.slice(0, 24); touch(d); }
    else if (f === 'crit-weight') {
      var cw = d.criteria.find(function (x) { return x.id === id; }); cw.weight = Number(t.value); d.ahp.applied = false; touch(d);
      var w = M.normWeights(d.criteria.map(function (x) { return x.weight; }));
      d.criteria.forEach(function (x, j) { var o = main.querySelector('[data-share="' + x.id + '"]'); if (o) o.textContent = pct(w[j]); });
      var bar = document.getElementById('share-bar'); if (bar) bar.innerHTML = shareBar(d);
    } else if (f === 'ahp') {
      var s = Number(t.value), v = s <= 0 ? 1 - s : 1 / (1 + s);
      var ka = t.getAttribute('data-a'), kb = t.getAttribute('data-b');
      delete d.ahp.pairs[kb + '|' + ka];
      d.ahp.pairs[ka + '|' + kb] = v; touch(d);
      var ca = d.criteria.find(function (x) { return x.id === ka; }), cb = d.criteria.find(function (x) { return x.id === kb; });
      var read = main.querySelector('[data-pair="' + ka + '|' + kb + '"]'); if (read) read.textContent = pairText(d, ca, cb);
      var out = document.getElementById('ahp-out'); if (out) out.innerHTML = ahpOutHtml(d);
    } else if (f === 'val') {
      var v2 = parseNum(t.value);
      t.classList.toggle('bad', v2 !== null && isNaN(v2));
      t.classList.toggle('empty', v2 === null);
      if (v2 === null || !isNaN(v2)) { d.values[t.getAttribute('data-a')][t.getAttribute('data-c')] = v2; touch(d); }
      var st = document.getElementById('data-status'); if (st) st.innerHTML = dataStatus(context(d));
    } else if (f === 'probe') {
      probe = Number(t.value);
      var cx = context(d), k = sensIndex(d);
      document.getElementById('probe-val').textContent = probe + '%';
      document.getElementById('probe-out').innerHTML = probeOut(cx, k, probe / 100);
    } else if (f === 'unc' || f === 'wunc') {
      var u = parseNum(t.value);
      var okU = u !== null && !isNaN(u) && u >= 0 && u <= 90;
      t.classList.toggle('bad', !okU);
      if (okU) {
        if (f === 'unc') d.criteria.find(function (x) { return x.id === id; }).unc = u; else d.settings.wUnc = u;
        touch(d); refreshMC();
      }
    }
  });

  main.addEventListener('change', function (e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'), d = current.d;
    if (!f || !d) return;
    if (f === 'norm') { d.settings.norm = t.value === 'minmax' ? 'minmax' : 'ratio'; touch(d); renderStep(); }
    else if (f === 'sens') { d.settings.sens = t.value; probe = null; touch(d); renderStep(); }
    else if (f === 'runs') { d.settings.runs = Number(t.value); touch(d); refreshMC(); }
    else if (f === 'val') { var v = parseNum(t.value); if (v !== null && !isNaN(v)) t.value = niceNum(v); }
    else if (f === 'crit-name' || f === 'alt-name') { if (!t.value.trim()) { t.value = f === 'crit-name' ? 'Criterion' : 'Option'; t.dispatchEvent(new Event('input', { bubbles: true })); } }
  });

  // Paste a block of cells copied from a spreadsheet.
  main.addEventListener('paste', function (e) {
    var t = e.target, d = current.d;
    if (!d || !t.matches || !t.matches('[data-f="val"]')) return;
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    var rows = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(function (r) { return r.split('\t'); });
    var ai = d.alternatives.findIndex(function (a) { return a.id === t.getAttribute('data-a'); });
    var ci = d.criteria.findIndex(function (c) { return c.id === t.getAttribute('data-c'); });
    var n = 0;
    rows.forEach(function (row, r) {
      row.forEach(function (cell, k) {
        var a = d.alternatives[ai + r], c = d.criteria[ci + k];
        if (!a || !c) return;
        var v = parseNum(cell);
        if (v !== null && !isNaN(v)) { d.values[a.id][c.id] = v; n++; }
      });
    });
    touch(d); renderStep();
    toast(plural(n, 'value', 'values') + ' pasted.');
  });

  // Open a decision file.
  document.getElementById('import-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2000000) { toast('That file is too large to be a decision file.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var d = clean(data && data.decision ? data.decision : data);
        if (!d || d.alternatives.length < 1) throw new Error('bad');
        if (find(d.id)) d.id = uid();
        decisions.push(d); save();
        toast('Opened “' + d.title + '”.');
        go('#/d/' + d.id + '/results');
      } catch (err) { toast('That file is not a DecisionLab decision.'); }
    };
    reader.readAsText(file);
  });

  // ---------- theme ----------
  var themeBtn = document.getElementById('theme');
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    themeBtn.textContent = t === 'light' ? 'Light' : t === 'dark' ? 'Dark' : 'Auto';
    themeBtn.setAttribute('aria-label', 'Theme: ' + themeBtn.textContent + '. Change theme');
  }
  themeBtn.addEventListener('click', function () {
    var cur = localStorage.getItem('dl-theme') || 'auto';
    var next = cur === 'auto' ? 'light' : cur === 'light' ? 'dark' : 'auto';
    try { localStorage.setItem('dl-theme', next); } catch (e) {}
    applyTheme(next);
  });
  applyTheme(localStorage.getItem('dl-theme') || 'auto');

  // ---------- install ----------
  var installPrompt = null;
  var workerReady = !('serviceWorker' in navigator);
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function isInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  function refreshInstall() {
    var can = !isInstalled() && ((installPrompt !== null && workerReady) || isIOS);
    var banner = document.getElementById('install-banner'), top = document.getElementById('install-top');
    if (banner) banner.hidden = !can;
    if (top) top.hidden = !can || !!banner;
  }
  function startInstall() {
    if (installPrompt) {
      var p = installPrompt;
      p.prompt();
      p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') installPrompt = null; refreshInstall(); });
      return;
    }
    if (isIOS) {
      var dlg = document.getElementById('ios-install');
      if (dlg && dlg.showModal) dlg.showModal(); else alert('To install: tap Share, then Add to Home Screen.');
    }
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installPrompt = e; refreshInstall(); });
  window.addEventListener('appinstalled', function () { installPrompt = null; refreshInstall(); });
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && (t.id === 'install-main' || t.id === 'install-top')) startInstall();
  });
  window.addEventListener('hashchange', function () { refreshInstall(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
    navigator.serviceWorker.ready.then(function () { workerReady = true; refreshInstall(); });
  }

  window.addEventListener('hashchange', route);
  route();
})();
