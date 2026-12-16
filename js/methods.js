/* DecisionLab decision methods.
   Pure maths, no page code, so it can be tested on its own.
   X is the data table: X[i][j] = value of option i on criterion j.
   dirs[j] is 'max' (higher is better) or 'min' (lower is better).
   w is the list of weights; it is scaled to add up to 1 before use. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DLMethods = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS = 1e-12;

  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }

  // Scale weights to add up to 1. All zero means equal weights.
  function normWeights(raw) {
    var w = raw.map(function (v) { return (isFinite(v) && v > 0) ? Number(v) : 0; });
    var s = sum(w);
    if (s <= EPS) return w.map(function () { return 1 / w.length; });
    return w.map(function (v) { return v / s; });
  }

  function column(X, j) { return X.map(function (row) { return row[j]; }); }

  // Min-max: worst option 0, best option 1. A column where every option is equal gives 1.
  function minmaxNorm(X, dirs) {
    var m = X.length, n = dirs.length, R = X.map(function () { return new Array(n); });
    for (var j = 0; j < n; j++) {
      var col = column(X, j), lo = Math.min.apply(null, col), hi = Math.max.apply(null, col);
      for (var i = 0; i < m; i++) {
        if (hi - lo <= EPS) R[i][j] = 1;
        else R[i][j] = dirs[j] === 'min' ? (hi - X[i][j]) / (hi - lo) : (X[i][j] - lo) / (hi - lo);
      }
    }
    return R;
  }

  // Ratio to best: higher-is-better x/max, lower-is-better min/x. Best option gets 1.
  // A column with a value of zero or below cannot be divided this way, so it uses min-max.
  function ratioNorm(X, dirs) {
    var m = X.length, n = dirs.length, R = X.map(function () { return new Array(n); });
    var fallback = [];
    var mm = null;
    for (var j = 0; j < n; j++) {
      var col = column(X, j), lo = Math.min.apply(null, col), hi = Math.max.apply(null, col);
      if (lo <= 0) {
        if (!mm) mm = minmaxNorm(X, dirs);
        fallback.push(j);
        for (var a = 0; a < m; a++) R[a][j] = mm[a][j];
        continue;
      }
      for (var i = 0; i < m; i++) R[i][j] = dirs[j] === 'min' ? lo / X[i][j] : X[i][j] / hi;
    }
    return { R: R, fallback: fallback };
  }

  function normalize(X, dirs, mode) {
    if (mode === 'minmax') return { R: minmaxNorm(X, dirs), fallback: [] };
    return ratioNorm(X, dirs);
  }

  // Weighted Sum Model. Score = sum of weight x normalised value, between 0 and 1.
  function wsm(X, dirs, wRaw, opts) {
    var w = normWeights(wRaw), nr = normalize(X, dirs, (opts && opts.norm) || 'ratio');
    var contrib = nr.R.map(function (row) { return row.map(function (r, j) { return w[j] * r; }); });
    return { scores: contrib.map(sum), contrib: contrib, R: nr.R, fallback: nr.fallback, w: w };
  }

  function wpmPossible(X) {
    for (var i = 0; i < X.length; i++) for (var j = 0; j < X[i].length; j++) if (!(X[i][j] > 0)) return false;
    return true;
  }

  // Weighted Product Model. Score = product of (ratio to best) ^ weight, between 0 and 1.
  // Needs every value above zero.
  function wpm(X, dirs, wRaw) {
    var w = normWeights(wRaw);
    if (!wpmPossible(X)) return { ok: false, scores: X.map(function () { return NaN; }), w: w };
    var R = ratioNorm(X, dirs).R;
    var scores = R.map(function (row) {
      var p = 1;
      for (var j = 0; j < row.length; j++) p *= Math.pow(row[j], w[j]);
      return p;
    });
    return { ok: true, scores: scores, R: R, w: w };
  }

  // TOPSIS with vector normalisation. Score = closeness to the ideal option, between 0 and 1.
  function topsis(X, dirs, wRaw) {
    var w = normWeights(wRaw), m = X.length, n = dirs.length;
    var V = X.map(function () { return new Array(n); });
    var ideal = new Array(n), anti = new Array(n);
    for (var j = 0; j < n; j++) {
      var col = column(X, j), norm = Math.sqrt(sum(col.map(function (v) { return v * v; })));
      for (var i = 0; i < m; i++) V[i][j] = norm > EPS ? w[j] * X[i][j] / norm : 0;
      var vc = column(V, j), hi = Math.max.apply(null, vc), lo = Math.min.apply(null, vc);
      ideal[j] = dirs[j] === 'min' ? lo : hi;
      anti[j] = dirs[j] === 'min' ? hi : lo;
    }
    var dPlus = [], dMinus = [], scores = [];
    for (var a = 0; a < m; a++) {
      var sp = 0, sm = 0;
      for (var b = 0; b < n; b++) {
        sp += Math.pow(V[a][b] - ideal[b], 2);
        sm += Math.pow(V[a][b] - anti[b], 2);
      }
      sp = Math.sqrt(sp); sm = Math.sqrt(sm);
      dPlus.push(sp); dMinus.push(sm);
      scores.push(sp + sm > EPS ? sm / (sp + sm) : 0.5);
    }
    return { scores: scores, dPlus: dPlus, dMinus: dMinus, V: V, ideal: ideal, anti: anti, w: w };
  }

  var METHODS = {
    wsm: { name: 'Weighted Sum (WSM)', short: 'WSM' },
    wpm: { name: 'Weighted Product (WPM)', short: 'WPM' },
    topsis: { name: 'TOPSIS', short: 'TOPSIS' }
  };

  function scores(method, X, dirs, w, opts) {
    if (method === 'wpm') return wpm(X, dirs, w).scores;
    if (method === 'topsis') return topsis(X, dirs, w).scores;
    return wsm(X, dirs, w, opts).scores;
  }

  // Rank 1 is best. Equal scores share a rank.
  function rank(s) {
    var order = s.map(function (v, i) { return i; }).sort(function (a, b) { return s[b] - s[a] || a - b; });
    var r = new Array(s.length);
    for (var k = 0; k < order.length; k++) {
      var i = order[k];
      if (k > 0 && Math.abs(s[i] - s[order[k - 1]]) < 1e-9) r[i] = r[order[k - 1]];
      else r[i] = k + 1;
    }
    return r;
  }

  function topIndex(s) {
    var best = 0;
    for (var i = 1; i < s.length; i++) if (s[i] > s[best] + 1e-12) best = i;
    return best;
  }

  // Saaty's random consistency index, for matrices of size 1 to 15.
  var RI = [0, 0, 0, 0.58, 0.90, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49, 1.51, 1.48, 1.56, 1.57, 1.59];

  // AHP: weights from a pairwise comparison matrix A, where A[i][j] says how much more
  // important criterion i is than j (1 to 9, or 1/9 to 1). Uses the principal eigenvector.
  function ahp(A) {
    var n = A.length;
    if (n === 0) return { weights: [], lambdaMax: 0, CI: 0, RI: 0, CR: 0, consistent: true };
    if (n === 1) return { weights: [1], lambdaMax: 1, CI: 0, RI: 0, CR: 0, consistent: true };
    var v = new Array(n).fill(1 / n);
    for (var it = 0; it < 1000; it++) {
      var nv = new Array(n).fill(0);
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) nv[i] += A[i][j] * v[j];
      var s = sum(nv);
      nv = nv.map(function (x) { return x / s; });
      var diff = 0;
      for (var k = 0; k < n; k++) diff = Math.max(diff, Math.abs(nv[k] - v[k]));
      v = nv;
      if (diff < 1e-13) break;
    }
    // lambda max = average of (A v)_i / v_i
    var lam = 0;
    for (var a = 0; a < n; a++) {
      var av = 0;
      for (var b = 0; b < n; b++) av += A[a][b] * v[b];
      lam += av / v[a];
    }
    lam /= n;
    var CI = (lam - n) / (n - 1);
    var ri = RI[Math.min(n, RI.length - 1)];
    var CR = ri > 0 ? CI / ri : 0;
    if (Math.abs(CR) < 1e-12) CR = 0;
    return { weights: v, lambdaMax: lam, CI: CI, RI: ri, CR: CR, consistent: CR < 0.1 };
  }

  // Build a full reciprocal matrix from the upper triangle: upper[i][j] for i < j.
  function ahpMatrix(n, upper) {
    var A = [];
    for (var i = 0; i < n; i++) {
      A.push([]);
      for (var j = 0; j < n; j++) {
        if (i === j) A[i].push(1);
        else if (i < j) A[i].push(upper[i] && upper[i][j] > 0 ? upper[i][j] : 1);
        else A[i].push(1 / (upper[j] && upper[j][i] > 0 ? upper[j][i] : 1));
      }
    }
    return A;
  }

  // Option a dominates b when a is at least as good on every criterion and better on one.
  function dominates(X, dirs, a, b) {
    var better = false;
    for (var j = 0; j < dirs.length; j++) {
      var x = X[a][j], y = X[b][j];
      var ab = dirs[j] === 'min' ? y - x : x - y; // positive: a better
      if (ab < -1e-12) return false;
      if (ab > 1e-12) better = true;
    }
    return better;
  }

  function pareto(X, dirs) {
    var m = X.length, dominatedBy = [], nonDominated = [];
    for (var a = 0; a < m; a++) {
      dominatedBy.push([]);
      for (var b = 0; b < m; b++) if (a !== b && dominates(X, dirs, b, a)) dominatedBy[a].push(b);
      if (dominatedBy[a].length === 0) nonDominated.push(a);
    }
    return { nonDominated: nonDominated, dominatedBy: dominatedBy };
  }

  // Give criterion k the weight wk (0 to 1); the others keep their proportions and share the rest.
  function reweight(wRaw, k, wk) {
    var w = normWeights(wRaw), n = w.length, rest = 1 - w[k], out = new Array(n);
    for (var j = 0; j < n; j++) {
      if (j === k) out[j] = wk;
      else out[j] = rest > EPS ? w[j] * (1 - wk) / rest : (1 - wk) / (n - 1);
    }
    return out;
  }

  // Sweep criterion k's weight from 0 to 1 and find where the top option changes.
  function sensitivity(method, X, dirs, wRaw, k, opts, steps) {
    steps = steps || 200;
    var w = normWeights(wRaw);
    function topAt(wk) { return topIndex(scores(method, X, dirs, reweight(w, k, wk), opts)); }
    var grid = [];
    for (var s = 0; s <= steps; s++) {
      var wk = s / steps;
      grid.push({ wk: wk, scores: scores(method, X, dirs, reweight(w, k, wk), opts) });
    }
    // Find changes on a fine scan, then pin each one down by halving the interval.
    var fine = 2000, segments = [], prevTop = topAt(0), start = 0;
    for (var f = 1; f <= fine; f++) {
      var x = f / fine, t = topAt(x);
      if (t !== prevTop) {
        var lo = (f - 1) / fine, hi = x;
        for (var it = 0; it < 40; it++) {
          var mid = (lo + hi) / 2;
          if (topAt(mid) === prevTop) lo = mid; else hi = mid;
        }
        segments.push({ from: start, to: hi, top: prevTop });
        start = hi; prevTop = t;
      }
    }
    segments.push({ from: start, to: 1, top: prevTop });
    var current = w[k], currentTop = topAt(current), here = null;
    for (var g = 0; g < segments.length; g++) {
      if (current >= segments[g].from - 1e-12 && current <= segments[g].to + 1e-12 && segments[g].top === currentTop) { here = g; break; }
    }
    return { k: k, current: current, currentTop: currentTop, grid: grid, segments: segments, segmentIndex: here };
  }

  // Random numbers that repeat for the same seed.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function percentile(sorted, p) {
    if (!sorted.length) return NaN;
    var idx = (sorted.length - 1) * p, lo = Math.floor(idx), hi = Math.ceil(idx);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  }

  // Monte Carlo: every value moves at random by up to +/- unc[j] (a fraction) of itself,
  // and every weight by up to +/- wUnc. Spread is triangular: small moves are more likely.
  function monteCarlo(method, X, dirs, wRaw, unc, wUnc, runs, seed, opts) {
    var rnd = mulberry32(seed || 1), m = X.length, n = dirs.length;
    var w0 = normWeights(wRaw);
    var firstCount = new Array(m).fill(0);
    var rankCounts = X.map(function () { return new Array(m).fill(0); });
    var all = X.map(function () { return []; });
    function tri() { return rnd() + rnd() - 1; }
    for (var r = 0; r < runs; r++) {
      var Xr = X.map(function (row) {
        return row.map(function (v, j) { var u = Math.min(Math.max(unc[j] || 0, 0), 0.9); return v * (1 + u * tri()); });
      });
      var wr = w0.map(function (v) { var u = Math.min(Math.max(wUnc || 0, 0), 0.9); return v * (1 + u * tri()); });
      var s = scores(method, Xr, dirs, wr, opts);
      var rk = rank(s);
      for (var i = 0; i < m; i++) {
        rankCounts[i][rk[i] - 1]++;
        all[i].push(s[i]);
      }
      // Shared first place is split between the options that share it.
      var firsts = [];
      for (var a = 0; a < m; a++) if (rk[a] === 1) firsts.push(a);
      for (var b = 0; b < firsts.length; b++) firstCount[firsts[b]] += 1 / firsts.length;
    }
    var stats = all.map(function (arr) {
      var s = arr.slice().sort(function (a, b) { return a - b; });
      return { p5: percentile(s, 0.05), p50: percentile(s, 0.5), p95: percentile(s, 0.95), mean: sum(s) / s.length };
    });
    return {
      runs: runs,
      firstProb: firstCount.map(function (c) { return c / runs; }),
      rankProb: rankCounts.map(function (row) { return row.map(function (c) { return c / runs; }); }),
      stats: stats
    };
  }

  // Where each option is best and worst (ties included). Skips criteria where all are equal.
  function strengths(X, dirs) {
    var m = X.length, n = dirs.length, out = X.map(function () { return { best: [], worst: [] }; });
    for (var j = 0; j < n; j++) {
      var col = column(X, j), hi = Math.max.apply(null, col), lo = Math.min.apply(null, col);
      if (hi - lo <= EPS) continue;
      var bestV = dirs[j] === 'min' ? lo : hi, worstV = dirs[j] === 'min' ? hi : lo;
      for (var i = 0; i < m; i++) {
        if (Math.abs(X[i][j] - bestV) <= EPS) out[i].best.push(j);
        else if (Math.abs(X[i][j] - worstV) <= EPS) out[i].worst.push(j);
      }
    }
    return out;
  }

  return {
    METHODS: METHODS, RI: RI,
    normWeights: normWeights, minmaxNorm: minmaxNorm, ratioNorm: ratioNorm, normalize: normalize,
    wsm: wsm, wpm: wpm, wpmPossible: wpmPossible, topsis: topsis, scores: scores, rank: rank, topIndex: topIndex,
    ahp: ahp, ahpMatrix: ahpMatrix, dominates: dominates, pareto: pareto,
    reweight: reweight, sensitivity: sensitivity, mulberry32: mulberry32, monteCarlo: monteCarlo,
    strengths: strengths
  };
});
