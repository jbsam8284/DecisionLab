/* DecisionLab charts: small SVG builders that return markup.
   Colours come from CSS classes s0..s8 (s0 is grey for options beyond the eighth). */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function f1(v) { return (Math.round(v * 10) / 10).toFixed(1); }

  // Radar chart. labels: criterion names. series: [{name, slot, values: 0..1 per criterion}]
  function radar(labels, series, opts) {
    opts = opts || {};
    var n = labels.length, narrow = !!opts.narrow, W = narrow ? 340 : 420, H = narrow ? 300 : 360, cx = W / 2, cy = H / 2 + 4, R = narrow ? 92 : 118;
    if (n < 3) return '<p class="muted small">A radar chart needs at least three criteria.</p>';
    function pt(i, r) {
      var a = -Math.PI / 2 + 2 * Math.PI * i / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    var out = ['<svg class="chart radar" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || 'Radar chart') + '">'];
    [0.25, 0.5, 0.75, 1].forEach(function (k) {
      var ring = [];
      for (var i = 0; i < n; i++) ring.push(pt(i, R * k).map(f1).join(','));
      out.push('<polygon class="grid" points="' + ring.join(' ') + '"/>');
    });
    for (var i = 0; i < n; i++) {
      var e = pt(i, R), l = pt(i, R + 16);
      out.push('<line class="grid" x1="' + cx + '" y1="' + cy + '" x2="' + f1(e[0]) + '" y2="' + f1(e[1]) + '"/>');
      var anchor = Math.abs(l[0] - cx) < 8 ? 'middle' : (l[0] > cx ? 'start' : 'end');
      var dy = l[1] < cy - R * 0.6 ? -2 : (l[1] > cy + R * 0.6 ? 12 : 4);
      out.push('<text class="axis-label" x="' + f1(l[0]) + '" y="' + f1(l[1] + dy) + '" text-anchor="' + anchor + '"><title>' + esc(labels[i]) + '</title>' + esc(short(labels[i], narrow ? 13 : 16)) + '</text>');
    }
    series.forEach(function (s) {
      var poly = s.values.map(function (v, j) { return pt(j, R * Math.max(0, Math.min(1, v))).map(f1).join(','); });
      out.push('<g class="series s' + s.slot + '"><polygon class="area" points="' + poly.join(' ') + '"/>');
      s.values.forEach(function (v, j) {
        var p = pt(j, R * Math.max(0, Math.min(1, v)));
        out.push('<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="4"><title>' + esc(s.name + ', ' + labels[j] + ': ' + Math.round(v * 100) + ' of 100') + '</title></circle>');
      });
      out.push('</g>');
    });
    out.push('</svg>');
    return out.join('');
  }

  // Line chart for sensitivity. x from 0 to 1 (weight), y = score 0..1 scaled to the data.
  // grid: [{wk, scores[]}], series: [{name, slot}], marks: {current, flips[], probe}
  function sensitivityChart(grid, series, marks, opts) {
    opts = opts || {};
    var narrow = !!opts.narrow, W = narrow ? 360 : 640, H = narrow ? 260 : 300, L = 38, Rp = 12, T = 14, B = 40;
    var pw = W - L - Rp, ph = H - T - B;
    var lo = Infinity, hi = -Infinity;
    grid.forEach(function (g) { g.scores.forEach(function (v) { if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    lo = Math.max(0, Math.floor(lo * 10) / 10); hi = Math.min(1, Math.ceil(hi * 10) / 10);
    if (hi - lo < 0.1) { hi = Math.min(1, lo + 0.1); lo = hi - 0.1; }
    function X(wk) { return L + wk * pw; }
    function Y(v) { return T + (1 - (v - lo) / (hi - lo)) * ph; }
    var out = ['<svg class="chart line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || 'Scores as the weight changes') + '" data-l="' + L + '" data-pw="' + pw + '" data-w="' + W + '">'];
    for (var t = 0; t <= 4; t++) {
      var v = lo + (hi - lo) * t / 4, y = Y(v);
      out.push('<line class="grid" x1="' + L + '" x2="' + (W - Rp) + '" y1="' + f1(y) + '" y2="' + f1(y) + '"/>');
      out.push('<text class="tick" x="' + (L - 6) + '" y="' + f1(y + 4) + '" text-anchor="end">' + Math.round(v * 100) + '</text>');
    }
    for (var xt = 0; xt <= 10; xt += (narrow ? 5 : 2)) {
      out.push('<text class="tick" x="' + f1(X(xt / 10)) + '" y="' + (H - B + 16) + '" text-anchor="middle">' + (xt * 10) + '%</text>');
    }
    out.push('<text class="axis-title" x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(opts.xTitle || 'Weight') + '</text>');
    (marks.flips || []).forEach(function (fx) {
      out.push('<line class="flip" x1="' + f1(X(fx)) + '" x2="' + f1(X(fx)) + '" y1="' + T + '" y2="' + (T + ph) + '"/>');
    });
    if (marks.current != null) {
      out.push('<line class="current" x1="' + f1(X(marks.current)) + '" x2="' + f1(X(marks.current)) + '" y1="' + T + '" y2="' + (T + ph) + '"/>');
      out.push('<text class="tick strong" x="' + f1(X(marks.current) + 4) + '" y="' + (T + 10) + '">now</text>');
    }
    series.forEach(function (s, i) {
      var d = grid.map(function (g, k) { return (k ? 'L' : 'M') + f1(X(g.wk)) + ' ' + f1(Y(g.scores[i])); }).join(' ');
      out.push('<path class="series-line s' + s.slot + '" d="' + d + '"><title>' + esc(s.name) + '</title></path>');
    });
    out.push('<line class="probe" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" visibility="hidden"/>');
    out.push('<rect class="hit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/>');
    out.push('</svg>');
    return out.join('');
  }

  root.DLCharts = { radar: radar, sensitivityChart: sensitivityChart, esc: esc };
})(typeof self !== 'undefined' ? self : this);
